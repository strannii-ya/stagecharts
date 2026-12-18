'use strict';
const {Plugin, Notice, setIcon, MarkdownRenderChild} = require('obsidian');
const {Score} = require('./core');
const {isMarkdown,loadSet} = require('./songs');
const {Stage} = require('./stage');
const {parseNote,setProperty}=require('./notation');
const {decorate,viewSettings}=require('./appearance');

module.exports = class Stagecharts extends Plugin {
  async onload(){
    const saved=(await this.loadData()) || {};
    this.data={...saved,...viewSettings(saved,document.body.classList.contains('theme-dark'))};
    delete this.data.rowLines;
    delete this.data.rowLineColor;
    this.jobs = Promise.resolve();
    this.active = null;
    this.request = 0;
    this.inlineCharts=new Set();
    const current = (mode='open') => {
      const file=this.app.workspace.getActiveFile();
      const editor=this.app.workspace.activeEditor;
      const line=editor?.file===file ? editor.editor?.getCursor()?.line : undefined;
      return this.launch(mode==='folder' || mode==='new-set'?file?.parent:file,mode,line);
    };
    this.addRibbonIcon('music','Цифровки · Открыть на сцене',()=>current());
    this.addCommand({id:'open',name:'Открыть песню или сет-лист',icon:'music',callback:()=>current()});
    this.addCommand({id:'folder',name:'Играть папку по порядку',icon:'list-music',callback:()=>current('folder')});
    this.addCommand({id:'new-set',name:'Создать сет-лист из папки',icon:'list-plus',callback:()=>current('new-set')});
    this.addCommand({id:'edit',name:'Создать или изменить цифровку',icon:'pencil',callback:()=>current('edit')});
    this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>{
      const folder = Array.isArray(file.children);
      if (!folder && !isMarkdown(file)) return;
      menu.addItem(item=>item.setIcon(folder?'list-music':'music')
        .setTitle(folder?'Цифровки · Играть папку':'Цифровки · Открыть на сцене')
        .onClick(()=>this.launch(file,folder?'folder':'open')));
      if(folder) menu.addItem(item=>item.setIcon('list-plus')
        .setTitle('Цифровки · Создать сет-лист из папки')
        .onClick(()=>this.launch(file,'new-set')));
    }));
    // Reading view can launch a legacy chart or a named set even if Ribbon is hidden.
    // Leave the actual code block and its renderer (e.g. Chord Sheets) untouched.
    this.registerMarkdownPostProcessor((el,ctx)=>{
      if (!ctx.sourcePath || el.querySelector('.stc-launch, .stc-inline')) return;
      if (!el.querySelector('pre, .block-language-chords, .block-language-chord, .block-language-chordsheet, .block-language-chordsheets, ol, ul, a.internal-link')) return;
      const info=ctx.getSectionInfo?.(el);
      if (!info || typeof info.text!=='string') return;
      const line=info.lineStart;
      const rows=info.text.split('\n');
      const first=rows[line]||'';
      const chart=/^\s*(?:\x60{3,}|~{3,})\s*(?:chords?|chordsheets?)(?:\s|$)/i.test(first);
      if (!chart) {
        // Metadata may still be indexing after an edit. Use the same source
        // parser as playback, and only add one button at the first song.
        if(!/^\s*(?:(?:[-*+]|\d+[.)]?)\s*)?\[/.test(first)) return;
        const note=parseNote(info.text,ctx.sourcePath.split('/').pop());
        if (note.blocks.length || !(note.isSetList || setProperty(ctx.frontmatter?.stagecharts)) ||
            note.listRows[0]?.line!==line) return;
      }
      const file=this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      if (!isMarkdown(file)) return;
      const b=el.ownerDocument.createElement('button');
      b.type='button';
      b.className='stc-launch';
      const sym=el.ownerDocument.createElement('span');
      setIcon(sym,chart?'music':'list-music');
      b.append(sym,chart?'На сцену':'Играть сет');
      b.onclick=event=>{
        event.preventDefault();
        event.stopPropagation();
        return this.launch(file,chart?'single':'open',line);
      };
      el.prepend(b);
    },1000);
    // Leave chords and chordsheet to the user's existing plug-ins.
    this.registerMarkdownCodeBlockProcessor('stagecharts',(source,el,ctx)=>{
      const wrap=el.ownerDocument.createElement('div');
      wrap.className='stc-root stc-inline';
      const host=el.ownerDocument.createElement('div');
      const bar=el.ownerDocument.createElement('div');
      bar.className='stc-inline-actions';
      wrap.append(host,bar);el.appendChild(wrap);
      const file=this.app.vault.getAbstractFileByPath(ctx.sourcePath);
      const meta=file?this.app.metadataCache.getFileCache?.(file)?.frontmatter:null;
      const launch=(mode,initial)=>this.launch(file,mode,ctx.getSectionInfo?.(el)?.lineStart,source,initial);
      const paint=()=>{
        wrap.dataset.theme=this.data.theme||'auto';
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
      for (const [icon,label,mode] of [['play','На сцену','single'],['pencil','Изменить','edit']]){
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
  async launch(file,mode='open',line,inlineSource,initial){
    if (this.active) return;
    if (!file) return new Notice('Откройте заметку с песней или треклистом. Папку можно запустить через её меню.');
    const request=++this.request;
    try {
      const set=await loadSet(this.app,file,mode,line);
      if (request!==this.request) return;
      if (inlineSource!==undefined) {
        const t=set.tracks[set.startIndex??0], blocks=t.song.note.blocks;
        const matches=blocks.map((b,i)=>b.source.trim()===inlineSource.trim()?i:-1).filter(i=>i!==-1);
        if (matches.length===1) t.block=matches[0];
        else if (line===undefined || !matches.includes(t.block))
          throw Error('Откройте редактор из заметки и выберите нужный блок.');
      }
      set.initial=initial;
      this.active=new Stage(this,set);
      this.active.open();
    } catch(error) {
      if (this.active) this.active.shutdown();
      new Notice('Цифровки · '+error.message,6500);
    }
  }
  persist(){
    for (const refresh of this.inlineCharts) refresh();
    const snapshot=JSON.parse(JSON.stringify(this.data));
    this.jobs=this.jobs.then(()=>this.saveData(snapshot)).catch(()=>{
      new Notice('Не удалось сохранить настройки «Цифровок». Заметки не затронуты.');
    });
  }
  onunload(){
    ++this.request;
    this.active?.shutdown();
    this.inlineCharts.clear();
  }
};
