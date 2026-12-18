'use strict';
const {t}=require('./i18n');
const {Plugin, Notice, setIcon, MarkdownRenderChild} = require('obsidian');
const {Score} = require('./core');
const {isMarkdown,loadSet,readSong} = require('./songs');
const {Stage} = require('./stage');
const {parseNote,setName}=require('./notation');
const {decorate,viewSettings,validTheme}=require('./appearance');

const stale=()=>Error(t('Предпросмотр устарел или блок не удалось определить. Откройте заметку заново и выберите нужную цифровку.','The preview is out of date or the chart could not be identified. Reopen the note and select the chart again.'));
const normalized=text=>text.replace(/\r\n?/g,'\n');
function renders(block,source){
  return block?.language==='stagecharts' && (block.source===source || block.source+'\n'===source);
}

module.exports = class Stagecharts extends Plugin {
  async onload(){
    this.stopped=false;
    this.request=(this.request??0)+1;
    this.inlineCharts=new Set();
    const loading=this.request;
    const saved=(await this.loadData()) || {};
    if (loading!==this.request) return;
    this.data={...saved,theme:validTheme(saved.theme),...viewSettings(saved,document.body.classList.contains('theme-dark'))};
    delete this.data.rowLines;
    delete this.data.rowLineColor;
    this.jobs = Promise.resolve();
    this.active = null;
    const current = (mode='open') => {
      const file=this.app.workspace.getActiveFile();
      const editor=this.app.workspace.activeEditor;
      const line=editor?.file===file ? editor.editor?.getCursor()?.line : undefined;
      return this.launch(mode==='folder' || mode==='new-set'?file?.parent:file,mode,line);
    };
    this.addRibbonIcon('music',t('Цифровки · Открыть на сцене','Stagecharts · Open on stage'),()=>current());
    this.addCommand({id:'open',name:t('Открыть песню или сет-лист','Open song or setlist'),icon:'music',callback:()=>current()});
    this.addCommand({id:'folder',name:t('Играть папку по порядку','Open folder in playing order'),icon:'list-music',callback:()=>current('folder')});
    this.addCommand({id:'new-set',name:t('Создать сет-лист из папки','Create setlist from folder'),icon:'list-plus',callback:()=>current('new-set')});
    this.addCommand({id:'edit',name:t('Создать или изменить цифровку','Create or edit chord chart'),icon:'pencil',callback:()=>current('edit')});
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>{
      const folder = Array.isArray(file.children);
      if (!folder && !isMarkdown(file)) return;
      menu.addItem(item=>item.setIcon(folder?'list-music':'music')
        .setTitle(folder?t('Цифровки · Играть папку','Stagecharts · Open folder in playing order'):t('Цифровки · Открыть на сцене','Stagecharts · Open on stage'))
        .onClick(()=>this.launch(file,folder?'folder':'open')));
      if(folder) menu.addItem(item=>item.setIcon('list-plus')
        .setTitle(t('Цифровки · Создать сет-лист из папки','Stagecharts · Create setlist from folder'))
        .onClick(()=>this.launch(file,'new-set')));
    }));
    // Reading view can launch a legacy chart or a named set even if Ribbon is hidden.
    // Leave the actual code block and its renderer (e.g. Chord Sheets) untouched.
    let reading;
    this.registerMarkdownPostProcessor((el,ctx)=>{
      if (!ctx.sourcePath || el.querySelector('.stc-launch, .stc-inline')) return;
      const code=el.querySelector('pre, .block-language-chords, .block-language-chord, .block-language-chordsheet, .block-language-chordsheets');
      if (!code && !el.querySelector('ol, ul, a.internal-link')) return;
      const info=ctx.getSectionInfo?.(el);
      if (typeof info?.text!=='string' || !Number.isInteger(info.lineStart)) return;
      const {text,lineStart:line}=info;
      const file=this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      if (!isMarkdown(file)) return;
      // Obsidian invokes this per section. Ignore ordinary references, and
      // index at most one version of the note for the rest of this render.
      if (!code && !setName(file.basename) && !/^\uFEFF?---[ \t]*[\r\n]/.test(text)) return;
      if (reading?.text!==text || reading.path!==ctx.sourcePath) {
        const note=parseNote(text,file.basename);
        reading={text,path:ctx.sourcePath,
          charts:new Set(note.blocks.filter(b=>b.language!=='stagecharts').map(b=>b.line)),
          first:note.isSetList ? note.listRows[0]?.line : undefined};
      }
      const chart=reading.charts.has(line);
      if (!chart && reading.first!==line) return;
      const b=el.ownerDocument.createElement('button');
      b.type='button';
      b.className='stc-launch';
      const sym=el.ownerDocument.createElement('span');
      setIcon(sym,chart?'music':'list-music');
      b.append(sym,chart?t('На сцену','Open on stage'):t('Играть сет','Open setlist'));
      b.onclick=event=>{
        event.preventDefault();
        event.stopPropagation();
        return this.launch(file,chart?'single':'open',line,{text});
      };
      el.prepend(b);
    },1000);
    // Leave chords and chordsheet to the user's existing plug-ins.
    const pendingReads=new WeakMap();
    this.registerMarkdownCodeBlockProcessor('stagecharts',(source,el,ctx)=>{
      const wrap=el.ownerDocument.createElement('div');
      wrap.className='stc-root stc-inline';
      const host=el.ownerDocument.createElement('div');
      const bar=el.ownerDocument.createElement('div');
      bar.className='stc-inline-actions';
      wrap.append(host,bar);el.appendChild(wrap);
      const file=this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      const meta=file?this.app.metadataCache.getFileCache?.(file)?.frontmatter:null;
      // Capture the section now. Asking for the line again on tap can point
      // at an entirely different arrangement after the source was edited.
      const info=ctx.getSectionInfo?.(el), line=info?.lineStart;
      let text=info?.text;
      if (typeof text!=='string' && file) {
        // Some embedded views have no section info. Share simultaneous reads.
        if (!pendingReads.has(file)) pendingReads.set(file,readSong(this.app,file)
          .then(song=>song.text,()=>null).finally(()=>pendingReads.delete(file)));
        text=pendingReads.get(file);
      }
      const origin={text,source:normalized(source)};
      const launch=(mode,initial)=>this.launch(file,mode,line,origin,initial);
      const paint=()=>{
        wrap.dataset.theme=this.data.theme;
        Score.render(host,source,{fontSize:this.data.size,columns:this.data.cols,key:meta?.key||'',
          onCue:file?cue=>launch('edit',{cue}):null,
          decorate:score=>decorate(score,this.data)});
      };
      paint();
      if(ctx.addChild){
        const child=new MarkdownRenderChild(wrap);
        child.register(()=>this.inlineCharts.delete(paint));
        ctx.addChild(child);
        this.inlineCharts.add(paint);
      }
      for (const [icon,label,mode] of [['play',t('На сцену','Open on stage'),'single'],['pencil',t('Изменить','Edit'),'edit']]){
        const b=el.ownerDocument.createElement('button');
        b.type='button'; b.className='stc-button';
        const sym=el.ownerDocument.createElement('span');
        setIcon(sym,icon);b.append(sym,label);
        b.onclick=async event=>{
          event.stopPropagation();
          await launch(mode);
        };
        bar.appendChild(b);
      }
    });
  }
  async launch(file,mode='open',line,origin,initial){
    if (this.active || this.stopped) return;
    if (!file) return new Notice(t('Откройте заметку с песней или треклистом. Папку можно запустить через её меню.','Open a song or setlist note first. You can also launch a folder from its context menu.'));
    const request=++this.request;
    let stage;
    try {
      let snapshot;
      if (origin) {
        snapshot=await origin.text;
        if (request!==this.request) return;
        if (typeof snapshot!=='string') throw stale();
        if (!Number.isInteger(line)) {
          const matches=parseNote(snapshot).blocks.filter(b=>renders(b,origin.source));
          if (matches.length!==1) throw stale();
          line=matches[0].line;
        }
      }
      const set=await loadSet(this.app,file,mode,line);
      if (request!==this.request) return;
      if (origin) {
        const track=set.tracks[set.startIndex??0];
        const song=mode==='open' ? set.source : track.song;
        if (song?.file!==file || (snapshot!==song.text && normalized(snapshot)!==normalized(song.text))) throw stale();
        if (mode!=='open') {
          const block=song.note.blocks[track.block];
          if (block?.line!==line || (origin.source!==undefined && !renders(block,origin.source))) throw stale();
        }
      }
      set.initial=initial;
      stage=new Stage(this,set);
      this.active=stage;
      stage.open();
    } catch(error) {
      if (request!==this.request) return;
      if (stage && this.active===stage) {
        stage.shutdown();
        this.active=null;
      }
      new Notice(t('Цифровки · ','Stagecharts · ')+error.message,6500);
    }
  }
  persist(){
    for (const refresh of this.inlineCharts) refresh();
    const snapshot=JSON.parse(JSON.stringify(this.data));
    this.jobs=this.jobs.then(()=>this.saveData(snapshot)).catch(()=>{
      new Notice(t('Не удалось сохранить настройки «Цифровок». Заметки не затронуты.','Stagecharts could not save your settings. Your notes are unchanged.'));
    });
  }
  onunload(){
    this.stopped=true;
    ++this.request;
    this.active?.shutdown();
    this.inlineCharts.clear();
  }
};
