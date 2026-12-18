'use strict';
const {Modal,Notice,setIcon} = require('obsidian');
const {t}=require('./i18n');
const {Score} = require('./core');
const {saveSong,folderNeighbors,loadSet,playlistFiles,arrangement,trackError,playable} = require('./songs');
const {Transpositions}=require('./transposition');
const {playlistDraft,canEditList}=require('./playlists');
const {mountPlaylistEditor}=require('./playlist-editor');
const {mountEditor} = require('./editor');
const {themes,viewSettings,applyRowLines,decorate,groups,groupColor,tint} = require('./appearance');
const {palettePanel,control} = require('./palette');
const {fontPicker} = require('./fonts');

const pretty = s => s.replace('#','♯').replace('b','♭');
const delta = n => n>0?'+'+n:String(n).replace('-','−');
const clamp=(n,min,max,def)=>Number.isInteger(n)?Math.min(max,Math.max(min,n)):def;
const pageStep=n=>clamp(n,50,100,80);
// A set-list alias may shorten the title while the file still names the artist.
function trackHeading(track){
  const pair=/^(.+?)\s+[—–-]\s+(.+)$/;
  const {title,song}=track;
  const parts=title.match(pair);
  const artist=song?.note.artist;
  if(artist) return {artist,title:parts && parts[1]===artist ? parts[2] : title};
  if(parts) return {artist:parts[1],title:parts[2]};
  const original=song?.title.match(pair) || song?.file.basename.replace(/^\d{1,3}[.)]?\s+/,'').match(pair);
  return {artist:original?.[1],title};
}
function add(parent,tag,cls,text) {
  const el=parent.ownerDocument.createElement(tag);
  if (cls) el.className='stc-'+cls;
  if (text!==undefined) el.textContent=text;
  parent.appendChild(el);return el;
}
const box=(parent,cls,text)=>add(parent,'div',cls,text);
function button(parent,label,icon,action,style='',visible=false) {
  const b=add(parent,'button','button');
  b.type='button';
  if (style) b.classList.add(...style.split(' ').map(k=>'stc-'+k));
  b.setAttribute('aria-label',label);
  b.title=label;
  if (icon) setIcon(b,icon);
  if (!icon || visible) add(b,'span','label',label);
  b.onclick=action;
  return b;
}
// Listen on the chart and its title without placing a tap overlay over the
// scrollable area. Native vertical scrolling and pinch zoom remain available.
function navigation(stage,view,player) {
  let start=null;
  const ignored=e=>player.done || player.view!==view || player.overlay || player.editing ||
    e.target.closest?.('button,a,input,select,textarea,[role="button"],.stc-footer');
  const interrupt=()=>player.stopPageTurn();
  stage.addEventListener('wheel',interrupt,{passive:true});
  stage.addEventListener('pointerdown',interrupt,{passive:true});
  view.addEventListener('keydown',interrupt);
  stage.addEventListener('touchstart',e=>{
    interrupt();
    start=null;
    if (ignored(e) || e.touches.length!==1) return;
    const touch=e.touches[0];
    start={x:touch.clientX,y:touch.clientY,time:Date.now(),top:view.scrollTop,tap:true,
      inChart:view.contains(e.target) || e.target===player.pages};
  },{passive:true});
  stage.addEventListener('touchmove',e=>{
    if (!start) return;
    if (e.touches.length!==1) {start=null;return;}
    const touch=e.touches[0];
    if (Math.hypot(touch.clientX-start.x,touch.clientY-start.y)>10) start.tap=false;
  },{passive:true});
  // A swipe may replace the whole view before WebKit dispatches its click.
  const endTouch=()=>{start=null;player.suppressClickUntil=Date.now()+650;};
  stage.addEventListener('touchcancel',endTouch,{passive:true});
  stage.addEventListener('touchend',e=>{
    const p=start;endTouch();
    if (!p || ignored(e) || e.touches?.length || !e.changedTouches.length) return;
    const elapsed=Date.now()-p.time,scroll=Math.abs(view.scrollTop-p.top);
    const dx=e.changedTouches[0].clientX-p.x,dy=e.changedTouches[0].clientY-p.y;
    if (p.inChart && elapsed<=800 && scroll<=10 && Math.abs(dx)>65 && Math.abs(dx)>1.65*Math.abs(dy)) {
      player.go(dx<0?1:-1);
    } else if (p.tap && elapsed<400 && scroll<=2 && Math.hypot(dx,dy)<=10) player.turnPage(p.y);
  },{passive:true});
  stage.addEventListener('click',e=>{
    if (ignored(e) || e.defaultPrevented || e.button>0 || Date.now()<player.suppressClickUntil) return;
    player.turnPage(e.clientY);
  });
}

// On changing concerts, follow the arrangement even when it has moved
// within the note. Scroll is only meaningful when the same music remains.
function matchTrack(current,next){
  const song=current.song, old=song?.note.blocks[current.block];
  const candidates=next.tracks.filter(track=>song && track.song?.file===song.file);
  if(!candidates.length) return {index:0,same:false};
  const note=candidates[0].song.note;
  const id=old && arrangement(song.note,current.block);
  const block=id ? note.blocks.findIndex((_,i)=>arrangement(note,i)===id) :
    old && song.text===candidates[0].song.text ? current.block : -1;
  if(next.kind==='folder' && playable(note.blocks[block])) candidates[0].block=block;
  const match=candidates.find(track=>!track.error && track.block===block);
  const selected=match || candidates.find(track=>!track.error) || candidates[0];
  return {index:next.tracks.indexOf(selected),same:!!match && old.source===note.blocks[block].source};
}

class Stage extends Modal {
  constructor(plugin,set){
    super(plugin.app);
    this.plugin=plugin;
    this.set=set;
    this.initialList=set.kind==='set'?set.target:null;
    this.idx=set.startIndex??0;
    this.root=this.contentEl;
    const d=plugin.data;
    Object.assign(this,viewSettings(d));
    this.pageStep=pageStep(d.pageStep);
    this.fullScreenNav=d.fullScreenNav===true;
    this.suppressClickUntil=0;
    this.pageFrame=null;
    this.theme=d.theme;
    this.expanded=d.expanded===true;
    this.transpositions=new Transpositions(d);
    this.focusMode=false;
    this.overlay=null;
    this.editing=null;
    this.done=false;
    this.onVisibility=()=>this.contentEl.ownerDocument.hidden?this.stopPageTurn():this.keepAwake();
    this.scope.register([], 'ArrowRight',event=>this.arrow(event,1));
    this.scope.register([], 'ArrowLeft',event=>this.arrow(event,-1));
    this.modalEl.classList.add('stc-modal');
    this.containerEl.classList.add('stc-container');
    this.root.classList.add('stc-root','stc-full');
    this.modalEl.setAttribute('aria-label',t('Цифровки','Stagecharts'));
  }
  onOpen(){
    this.root.dataset.theme=this.theme;
    this.contentEl.ownerDocument.addEventListener('visibilitychange',this.onVisibility);
    this.keepAwake();
    if (this.set.mode==='new-set') {
      // Standalone drafts can start in an empty folder of concert notes.
      this.main=box(this.root,'stage');
      this.editPlaylist();
      return;
    }
    this.render();
    const missing=this.set.tracks.filter(track=>track.error).length;
    if (this.set.mode==='edit') {this.firstEdit=true;this.edit(this.set.initial);}
    else if (missing && !this.set.fromSong && this.set.tracks.length>1) this.queue();
    if (this.set.kind==='single') this.connectFolder();
  }
  async connectFolder(){
    const current=this.track, set=this.set;
    const cancelled=()=>this.done || this.set!==set;
    const tracks=await folderNeighbors(this.app,current,cancelled);
    if(cancelled()) return;
    this.folderReady=true;
    this.idx=tracks.indexOf(current);
    this.set.tracks=tracks;
    // Leave the active arrangement, reader position and any open dialog intact.
    if(this.focusMode) this.updateHeaderCounter();
    if(!this.editing && (!this.focusMode || this.fullScreenNav)) this.drawFooter();
  }
  async keepAwake(){
    const doc=this.contentEl.ownerDocument;
    const api=doc.defaultView?.navigator?.wakeLock;
    if (!api || this.waiting || this.done || doc.hidden || (this.lock && !this.lock.released)) return;
    this.waiting=true;
    try {
      const lock=await api.request('screen');
      if (this.done || doc.hidden) await lock.release();
      else this.lock=lock;
    } catch { /* Embedded iOS WebViews may not expose a usable screen lock. */ }
    finally { this.waiting=false; }
  }
  close(){
    if (this.editing) return this.editing.cancel();
    if (this.overlay) return this.dismissSheet();
    if (this.focusMode) return this.setFocusMode(false);
    this.shutdown();
  }
  shutdown(){
    if (this.done) return;
    this.done=true;super.close();
  }
  onClose(){
    this.stopPageTurn();
    this.done=true;
    this.contentEl.ownerDocument.removeEventListener('visibilitychange',this.onVisibility);
    if (this.lock) this.lock.release().catch(()=>{});
    this.root.replaceChildren();
    if (this.plugin.active===this) this.plugin.active=null;
  }
  stopPageTurn(){
    this.finishSlide?.();
    if (this.pageFrame===null) return;
    this.contentEl.ownerDocument.defaultView.cancelAnimationFrame(this.pageFrame);
    this.pageFrame=null;
  }
  turnPage(y){
    if (!this.focusMode || !Number.isFinite(y)) return;
    this.stopPageTurn();
    const view=this.view, win=view.ownerDocument.defaultView;
    const h=view.clientHeight, max=view.scrollHeight-h;
    if (h<=0 || max<=0) return;
    const direction=y<view.getBoundingClientRect().top+h/2?-1:1;
    const step=Math.round(h*this.pageStep/100);
    const from=Math.max(0,Math.min(max,view.scrollTop));
    const to=Math.max(0,Math.min(max,from+direction*step));
    if (from===to) return;
    if (!win?.requestAnimationFrame || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      view.scrollTop=to;
      return;
    }
    // A short remaining distance should take less time than a full page.
    const duration=160+240*Math.abs(to-from)/step;
    let began;
    const tick=now=>{
      this.pageFrame=null;
      if (!view.isConnected || view!==this.view || view.clientHeight!==h) return;
      began??=now;
      const progress=Math.min(1,(now-began)/duration);
      const eased=progress*progress*(3-2*progress);
      view.scrollTop=progress===1?to:from+(to-from)*eased;
      if(progress<1) this.pageFrame=win.requestAnimationFrame(tick);
    };
    this.pageFrame=win.requestAnimationFrame(tick);
  }
  arrow(e,step){
    if(this.overlay || this.editing || e?.target?.matches?.('input,textarea,select')) return;
    this.go(step);
    return false;
  }
  get track(){return this.set.tracks[this.idx];}
  get block(){return this.track.song?.note.blocks[this.track.block];}
  get canEdit(){
    const track=this.track;
    return !this.focusMode && track.song && !track.song.note.isSetList && track.block>=0 && !this.block?.unclosed;
  }
  shift(track=this.track){
    return this.transpositions.get(this.set,track);
  }
  keyLabel(track=this.track){
    const original=track.song?.note.blocks[track.block]?.key;
    const shift=this.shift(track);
    const key=pretty(Score.transposeKey(original,shift));
    return [key,shift?delta(shift):''].filter(Boolean).join(' ');
  }
  go(step){
    if(this.editing || this.overlay) return;
    this.jump(this.idx+step);
  }
  jump(index){
    if (index<0 || index>=this.set.tracks.length) return;
    this.hideSheet();
    const direction=Math.sign(index-this.idx);
    if(!direction) return;
    const previous=this.page, reader=this.view, top=reader.scrollTop;
    this.idx=index;
    this.render();
    const win=this.root.ownerDocument.defaultView;
    if(!this.page.animate || win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    // Both pages share one viewport. Keep the footer fixed and only the new
    // page interactive. Restore the departing reader after reattaching it.
    previous.inert=true;
    previous.setAttribute('aria-hidden','true');
    this.pages.appendChild(previous);
    reader.scrollTop=top;
    const frames=(from,to)=>[from,to].map(x=>({transform:'translateX('+x+'%)'}));
    const timing={duration:260,easing:'cubic-bezier(.22,.7,.25,1)',fill:'both'};
    let outgoing,incoming;
    const finish=()=>{
      if(this.finishSlide!==finish) return;
      this.finishSlide=null;
      previous.remove();
      outgoing?.cancel();
      incoming?.cancel();
    };
    this.finishSlide=finish;
    try {
      outgoing=previous.animate(frames(0,-100*direction),timing);
      incoming=this.page.animate(frames(100*direction,0),timing);
      incoming.onfinish=incoming.oncancel=finish;
    } catch { finish(); }
  }
  get queueTitle(){
    return this.set.kind==='set'?t('Сет-лист','Setlist'):t('Песни в папке','Songs in folder');
  }
  get appearance(){
    return {...viewSettings(this),theme:this.theme,expanded:this.expanded};
  }
  paint(holder){
    const prefs={...this.plugin.data,...this.appearance};
    const edit=this.focusMode?null:index=>this.edit(index);
    Score.render(holder,this.block.source,{
      fontSize:this.size,columns:this.cols,expanded:this.expanded,
      key:this.block.key,semitones:this.shift(),
      onCue:edit && (cue=>edit({cue})),
      decorate:score=>decorate(score,prefs,edit)
    });
  }
  render(scroll=0){
    this.stopPageTurn();
    const track=this.track;
    this.root.replaceChildren();
    this.root.dataset.theme=this.theme;
    const stage=this.main=box(this.root,'stage');
    stage.classList.toggle('stc-focus',this.focusMode);
    this.pages=box(stage,'pages');
    const page=this.page=box(this.pages,'page');
    const header=box(page,'header');
    if (!this.focusMode) button(header,t('Выйти','Close chart'),'x',()=>{
      const file=track.song?.file || this.set.source?.file;
      return file ? this.openSource(file) : this.close();
    });
    const label=box(header,'song-title');
    label.setAttribute('aria-live','polite');
    const {artist,title}=trackHeading(track);
    if(artist) add(label,'span','artist',artist).title=artist;
    add(label,'strong','song',title).title=title;
    if(this.focusMode && this.shift()) box(header,'live-key',this.keyLabel(track));
    if (this.focusMode) {
      this.headerCounter=add(header,'button','counter');
      this.headerCounter.type='button';
      this.headerCounter.classList.add('stc-button');
      this.headerCounter.title=t('Список песен','Song list');
      this.headerCounter.onclick=()=>this.queue();
      this.headerCounter.setAttribute('aria-haspopup','dialog');
      this.updateHeaderCounter();
    } else {
      this.headerCounter=null;
      if (this.canEdit) button(header,t('Редактировать','Edit chart'),'pencil',()=>this.edit(),'edit-action');
      button(header,t('Тональность и вид','Key and appearance'),'settings',()=>this.options(),'settings');
    }
    const view=this.view=box(page,'reader');view.tabIndex=0;
    navigation(stage,view,this);
    const score=box(view,'score');
    if (this.block && track.song.note.blocks.length>1) {
      const title=this.block.label+' · '+(track.block+1)+'/'+track.song.note.blocks.length;
      if (!this.focusMode) {
        const choice=button(score,t('Выбрать блок','Choose arrangement'),'layers',()=>this.variants(),'version');
        add(choice,'span','label',title);
      }
      else box(score,'version-text',title);
    }
    if (track.error || !this.block?.source.trim()) {
      const empty=box(score,'empty');
      box(empty,'empty-h',track.error||t('Пока нет аккордов','No chords yet'));
      if(this.canEdit) button(empty,t('Добавить цифровку','Add chart'),'plus',()=>this.edit(),'primary',true);
      else if(!this.focusMode){
        if(track.block<0 && this.set.kind==='set')
          button(empty,t('Открыть список','Open setlist note'),'file-text',()=>this.openSource(this.set.target),'primary',true);
        else if(track.song) button(empty,t('Открыть заметку','Open note'),'file-text',()=>this.openSource(),'primary',true);
      }
    } else {
      this.paint(box(score,'paper'));
    }
    this.footer=box(stage,'footer');
    this.drawFooter();
    view.scrollTop=scroll;
  }
  updateHeaderCounter(){
    const position=this.idx+1, total=this.set.tracks.length;
    this.headerCounter.textContent=position+'/'+total;
    this.headerCounter.disabled=this.set.kind==='single' && !this.folderReady;
    this.headerCounter.setAttribute('aria-label',t('Список песен · '+position+' из '+total,'Song list · '+position+' of '+total));
  }
  drawFooter(){
    const footer=this.footer, n=this.set.tracks.length;
    const minimal=this.focusMode && (!this.fullScreenNav || n<=1);
    this.main.classList.toggle('stc-focus-minimal',minimal);
    footer.replaceChildren();
    if (!minimal && n>1){
      button(footer,t('Предыдущая песня','Previous song'),'chevron-left',()=>this.go(-1),'step').disabled=!this.idx;
      const q=button(footer,this.queueTitle,'list-music',()=>this.queue(),'queue');
      if(!this.focusMode) add(q,'span','counter',(this.idx+1)+' / '+n);
      const next=this.set.tracks[this.idx+1];
      const end=this.set.kind==='set'?t('Конец сета','End of set'):t('Конец папки','End of folder');
      add(q,'span','next',next?t('Далее · ','Next · ')+next.title:end).title=next?.title||end;
      button(footer,t('Следующая песня','Next song'),'chevron-right',()=>this.go(1),'step').disabled=this.idx===n-1;
    } else if(!minimal) {
      if(this.set.kind!=='single' || this.folderReady) button(footer,this.queueTitle,'list-music',()=>this.queue(),'queue',true);
      else box(footer,'fill');
    }
    const toggle=button(footer,this.focusMode?t('Показать управление','Exit full screen'):t('Скрыть управление','Full screen'),
      this.focusMode?'minimize':'maximize',()=>this.setFocusMode(!this.focusMode),'maximize');
    toggle.setAttribute('aria-pressed',String(this.focusMode));
  }
  setFocusMode(active){
    const top=this.view.scrollTop;
    this.focusMode=active;this.render(top);
  }
  sheet(title,kind,commit){
    this.stopPageTurn();
    this.hideSheet();
    this.returnFocus=this.contentEl.ownerDocument.activeElement;
    this.onSheetDone=commit;
    const shadow=this.overlay=box(this.root,'shade');
    shadow.onclick=e=>{if(e.target===shadow) this.dismissSheet();};
    this.main.inert=true;
    const panel=box(shadow,'panel');
    panel.classList.add('stc-'+kind);
    panel.setAttribute('role','dialog'); panel.setAttribute('aria-label',title);
    if(kind==='playlist-editor') return panel;
    const top=box(panel,'panel-top');
    add(top,'strong','panel-h',title);
    button(top,t('Готово','Done'),null,()=>this.hideSheet(),'done').focus({preventScroll:true});
    return panel;
  }
  dismissSheet(){
    if(this.dismissEditor?.(true)) return;
    if(this.dismissEditor && this.set.mode==='new-set') return this.shutdown();
    this.hideSheet();
  }
  hideSheet(){
    if (!this.overlay) return;
    this.dismissEditor=null;
    this.overlay.remove();this.overlay=null;
    this.main.inert=false;
    if(this.returnFocus?.isConnected) this.returnFocus.focus({preventScroll:true});
    this.returnFocus=null;
    const callback=this.onSheetDone;
    this.onSheetDone=null;
    if(callback) callback();
  }
  async playlistSelector(summary,known){
    const panel=summary.parentElement, set=this.set;
    const folder=set.kind==='folder'?set.target:set.target.parent;
    const closed=()=>this.done || !panel.isConnected || this.set!==set;
    const files=known || await playlistFiles(this.app,folder,set.kind==='set'?set.target:this.initialList,closed);
    if(closed() || !files.length) return;
    const selected=set.kind==='set'?set.target.path:'';
    const select=add(summary,'select','playlist-select');
    select.setAttribute('aria-label',t('Список песен','Song list'));
    add(select,'option',null,t('Все песни в папке','All songs in folder')).value='';
    for(const file of files) add(select,'option',null,file.basename).value=file.path;
    select.value=selected;
    summary.querySelector('.stc-subhead').hidden=true;
    summary.classList.add('stc-can-switch');
    summary.prepend(select);
    select.onchange=async()=>{
      if(select.disabled || select.value===selected) return;
      const file=files.find(f=>f.path===select.value);
      select.disabled=true;
      try {
        if(select.value && !file) throw Error(t('Список переименован. Откройте его заново.','This setlist was renamed. Open it again.'));
        const next=await loadSet(this.app,file || folder,file?'select-set':'all');
        if(closed()) return;
        if(file && next.kind!=='set') throw Error(t('В этой заметке больше нет сет-листа.','This note no longer contains a setlist.'));
        const {index,same}=matchTrack(this.track,next);
        const top=same?this.view.scrollTop:0;
        this.hideSheet();
        this.set=next;this.idx=index;
        this.render(top);
        this.queue(files);
      } catch(error){
        if(closed()) return;
        select.value=selected;
        select.disabled=false;
        new Notice(t('Цифровки · ','Stagecharts · ')+error.message);
      }
    };
  }
  queue(known){
    const panel=this.sheet(this.queueTitle,'setlist');
    const title=this.set.kind==='single' ? this.track.song.file.parent?.name || t('Корень хранилища','Vault root') : this.set.title;
    const summary=box(panel,'set-summary');
    box(summary,'subhead',title+' · '+this.set.tracks.length);
    if(!this.focusMode){
      if(this.set.kind!=='set') button(summary,t('Создать сет-лист','Create setlist'),'list-plus',()=>this.editPlaylist(),'set-action',true);
      else if(canEditList(this.set)) button(summary,t('Править сет-лист','Edit setlist'),'pencil',()=>this.editPlaylist(),'set-action',true);
      else button(summary,t('Открыть список','Open setlist note'),'file-text',()=>this.openSource(this.set.target),'set-action',true);
    }
    this.playlistSelector(summary,known);
    const missing=this.set.tracks.filter(track=>track.error).length;
    if (missing) box(panel,'warning',t(
      'Нет цифровок · '+missing+'. Проверьте отмеченные позиции до выхода на сцену.',
      'Missing charts · '+missing+'. Check the marked songs before the show.'
    ));
    const input=add(panel,'input','filter');
    input.type='search';input.placeholder=t('Найти песню или исполнителя','Search by song or artist');
    input.setAttribute('aria-label',input.placeholder);
    const list=box(panel,'entries');
    const search=value=>value.normalize('NFC').toLowerCase().replaceAll('ё','е').trim();
    const terms=this.set.tracks.map(track=>search([track.title,track.song?.title,track.song?.file.basename,
      track.song?.note.artist,track.song?.note.blocks[track.block]?.label,track.heading].filter(Boolean).join(' ')));
    const rows=this.set.tracks.map((track,i)=>{
      const b=button(list,track.title,null,()=>this.jump(i),'entry');
      b.replaceChildren();
      b.setAttribute('aria-current',String(i===this.idx));
      add(b,'span','row-no',String(i+1).padStart(2,'0'));
      const label=add(b,'span','track',track.title);
      if (track.error) add(label,'span','warning',track.error);
      if (this.keyLabel(track)) add(b,'span','track-key',this.keyLabel(track));
      return b;
    });
    const nothing=box(list,'subhead',t('Совпадений нет','No matches'));nothing.hidden=true;
    input.oninput=()=>{
      const query=search(input.value), words=query.split(/\s+/);
      rows.forEach((r,i)=>r.hidden=!(words.every(word=>terms[i].includes(word))||(/^\d+$/.test(query) && Number(query)===i+1)));
      nothing.hidden=rows.some(r=>!r.hidden);
    };
    input.onkeydown=e=>{if(e.key==='Enter') rows.find(r=>!r.hidden)?.click();};
    rows[this.idx].scrollIntoView({block:'nearest'});
  }
  editPlaylist(){
    const draft=playlistDraft(this.app,this.set);
    const panel=this.sheet(draft.name?t('Новый сет-лист','New setlist'):t('Править сет-лист','Edit setlist'),'playlist-editor');
    this.dismissEditor=mountPlaylistEditor(panel,{
      ...draft,
      onCancel:()=>this.set.mode==='new-set'?this.shutdown():this.queue(),
      onSave:async(items,name)=>{
        const set=await draft.save(items,name);
        if(this.done) return;
        const start=this.set.mode==='new-set'?0:items.indexOf(this.track);
        const scroll=this.view && items[start]===this.track?this.view.scrollTop:0;
        this.idx=start<0?Math.min(this.idx,items.length-1):start;
        this.set=set;
        this.hideSheet();
        this.render(scroll);
        new Notice(t('Сет-лист сохранён в «'+set.target.name+'»','Setlist saved to “'+set.target.name+'”'));
      }
    });
  }
  variants(){
    const panel=this.sheet(t('Блоки в заметке','Arrangements in this note'),'variants');
    const list=box(panel,'entries');
    this.track.song.note.blocks.forEach((b,i)=>{
      const btn=button(list,b.label,null,()=>{
        this.hideSheet(); this.track.block=i;
        this.track.error=trackError(this.track);
        this.render();
      },'entry');
      btn.setAttribute('aria-current',String(i===this.track.block));
      btn.replaceChildren();
      add(btn,'span','row-no',String(i+1));
      const label=add(btn,'span','track',b.label);
      add(label,'span','sample',b.source.trim().split('\n').slice(0,2).join(' · '));
      if(b.key) add(btn,'span','track-key',pretty(b.key));
    });
  }
  colors(){
    const panel=this.sheet(t('Цвета частей','Section colors'),'colors',()=>{
      this.plugin.persist();
      this.render(this.view.scrollTop);
    });
    palettePanel(panel,{prefs:this.plugin.data,titles:this.view.querySelectorAll('.sc-title'),
      preview:()=>{
        const paper=this.view.querySelector('.stc-paper');
        if (paper) this.paint(paper);
      }});
  }
  options(){
    const original=this.block?.key||'';
    const panel=this.sheet(t('Тональность и вид','Key and appearance'),'options',()=>{
      Object.assign(this.plugin.data,this.appearance,{pageStep:this.pageStep,fullScreenNav:this.fullScreenNav});
      this.plugin.persist();
      this.render(this.view.scrollTop);
    });
    const body=box(panel,'options-body');
    const preview=()=>{
      const paper=this.view.querySelector('.stc-paper');
      if (paper) this.paint(paper);
      showSpacing();
      this.root.dataset.theme=this.theme;
    };
    const stepper=(label,lower,higher,get,min,max,change,display)=>{
      const row=box(body,'option');
      const caption=box(row,'option-label',label);
      const ctrls=box(row,'adjust');
      const update=step=>{change(get()+step);draw();preview();};
      const left=button(ctrls,lower,'minus',()=>update(-1));
      const value=add(ctrls,'strong','value');
      const right=button(ctrls,higher,'plus',()=>update(1));
      const draw=()=>{
        const n=get();value.textContent=display(n);left.disabled=n<=min;right.disabled=n>=max;
      };
      draw();return {caption,draw};
    };
    if(playable(this.block)){
      const setShift=n=>{
        this.transpositions.set(this.set,this.track,n);
        if (info) info.textContent=hint(n);
      };
      const hint=n=>{
        const amount=delta(n)+t(' пт',Math.abs(n)===1?' semitone':' semitones');
        return original?t('Исходная ','Original key ')+pretty(original)+' · '+amount
          :amount+t(' · задайте тональность в редакторе',' · Set the key in the editor');
      };
      let info;
      const trans=stepper(original?t('Тональность','Key'):t('Транспозиция','Transpose'),t('Ниже на полтона','Down one semitone'),t('Выше на полтона','Up one semitone'),()=>this.shift(),-12,12,setShift,n=>pretty(Score.transposeKey(original,n))||delta(n));
      info=add(trans.caption,'span','sample',hint(this.shift()));
      const reset=box(body,'reset');
      const temporary=arrangement(this.track.song.note,this.track.block)===null;
      box(reset,'hint',temporary?t('До закрытия сета. Для сохранения дайте варианту уникальный заголовок.','Temporary. Give this arrangement a unique heading to save its key.'):
        this.set.kind==='set'?t('Только для этой песни в сете','Only for this song in this setlist'):t('Для песни вне сет-листов','For this song outside setlists'));
      button(reset,t('Сбросить','Reset'),null,()=>{setShift(0);trans.draw();preview();},'plain');
    }
    const redraw=[];
    const adjust=(field,label,what,min,max)=>{
      const {caption,draw}=stepper(label,t('Уменьшить ','Decrease ')+what,t('Увеличить ','Increase ')+what,()=>this[field],min,max,
        n=>this[field]=n,n=>n+' px');
      caption.parentElement.classList.add('stc-type-option');
      redraw.push(draw);
    };
    adjust('textSize',t('Размер текста','Text size'),t('текст','text size'),10,36);
    adjust('titleSize',t('Размер названий частей','Section title size'),t('названия частей','section title size'),10,36);
    adjust('size',t('Размер аккордов','Chord size'),t('аккорды','chord size'),16,44);
    adjust('rowGap',t('Межстрочный интервал','Row spacing'),t('интервал','row spacing'),0,20);
    const font=fontPicker(body,this,preview);
    const range=(name,title,min,value,hint)=>{
      const row=add(body,'label','option');
      row.classList.add('stc-range-control');
      const label=add(row,'span','option-label',title);
      if(hint) add(label,'span','sample',hint);
      const amount=add(row,'span',name+'-value');
      amount.classList.add('stc-range-value');
      const slider=add(row,'input',name+'-slider');
      slider.classList.add('stc-range-slider');
      slider.type='range';slider.min=String(min);slider.max='100';slider.step='1';
      slider.setAttribute('aria-label',title);
      slider.value=String(value);
      return {amount,slider};
    };
    const {amount,slider}=range('line',t('Прозрачность линий','Line transparency'),0,this.rowLineTransparency);
    const showAmount=()=>{
      const percent=this.rowLineTransparency;
      amount.textContent=percent===100?t('100% · выкл.','100% · off'):percent+'%';
      slider.setAttribute('aria-valuetext',percent===100?t('100%, линии скрыты','100%, lines hidden'):percent+'%');
    };
    showAmount();
    slider.oninput=()=>{
      this.rowLineTransparency=Number(slider.value);
      showAmount();
      // Reuse both scores so dragging never rebuilds or measures the song.
      for(const score of this.root.querySelectorAll('.sc-score')) applyRowLines(score,this.rowLineTransparency);
    };
    const sample=box(body,'spacing-preview');
    sample.setAttribute('aria-hidden','true');
    const showSpacing=()=>{
      const prefs={...this.plugin.data,...this.appearance};
      const line=['Em','C','G',this.cols===4?'D/F#':'D','Em','C','G','D'].slice(0,this.cols);
      const end=[this.cols<=4?'Am C':'Am','B7'].slice(0,this.cols-1);
      const example=[t('[Куплет] Тише','[Verse] Softly'),line.join(' | '),end.join(' | ')].join('\n');
      Score.render(sample,example,{fontSize:this.size,columns:this.cols,
        decorate:score=>decorate(score,prefs)});
    };
    showSpacing();
    const switchRow=(field,label,hint,change)=>{
      const row=add(body,'label','option');
      const caption=add(row,'span','option-label',label);
      add(caption,'span','sample',hint);
      const toggle=control(row,'switch',label,()=>{
        this[field]=!this[field];
        refresh();
        change?.();
      });
      toggle.setAttribute('role','switch');
      const refresh=()=>toggle.setAttribute('aria-checked',String(this[field]));
      refresh();redraw.push(refresh);
    };
    switchRow('colorsEnabled',t('Раскраска частей','Color sections'),t('По названию во всех песнях','By name across all songs'),()=>{
      showPalette();
      preview();
    });
    const palette=button(body,t('Цвета частей','Section colors'),'palette',()=>this.colors(),'open-colors',true);
    const samples=box(palette,'swatches');
    const palettePrefs={partColors:this.plugin.data.partColors};
    for(const group of groups.slice(0,5)) tint(add(samples,'span','swatch'),groupColor(palettePrefs,group));
    setIcon(add(palette,'span','color-icon'),'chevron-right');
    const showPalette=()=>{palette.hidden=!this.colorsEnabled;};
    showPalette();redraw.push(showPalette);
    const segments=(caption,choices,get,change)=>{
      const row=box(body,'option');
      box(row,'option-label',caption);
      const strip=box(row,'choices');
      strip.setAttribute('role','group');strip.setAttribute('aria-label',caption);
      const bs=choices.map(([value,name])=>button(strip,name,null,()=>{change(value);refresh();preview();}));
      function refresh(){bs.forEach((b,i)=>b.setAttribute('aria-pressed',String(choices[i][0]===get())));}
      refresh();redraw.push(refresh);
      return strip;
    };
    segments(t('Аккорды в такте','Chord alignment'),[['center',t('По центру','Center')],['left',t('Слева','Left')]],()=>this.chordAlign,value=>this.chordAlign=value);
    segments(t('Тактов в строке','Bars per row'),[2,3,4,6,8].map(n=>[n,String(n)]),()=>this.cols,n=>this.cols=n);
    segments(t('Повторы','Repeats'),[[false,t('Знаки','Repeat signs')],[true,t('Развернуть','Expand')]],()=>this.expanded,n=>this.expanded=n);
    segments(t('Тема','Theme'),themes,()=>this.theme,n=>this.theme=n).classList.add('stc-theme-choices');
    const page=range('page',t('Шаг перелистывания','Page turn distance'),50,this.pageStep,t('По тапу в полноэкранном режиме','Tap to turn pages in full screen'));
    const showStep=()=>{
      page.amount.textContent=this.pageStep+'%';
      page.slider.setAttribute('aria-valuetext',this.pageStep+t('% экрана','% of the screen'));
    };
    showStep();
    page.slider.oninput=()=>{
      this.pageStep=pageStep(Number(page.slider.value));
      showStep();
    };
    switchRow('fullScreenNav',t('Навигация в полном экране','Full-screen navigation'),
      t('Стрелки и название следующей песни','Show arrows and the next song title'));
    const resetView=button(body,t('Вернуть стандартный вид','Restore default layout'),'rotate-ccw',()=>{
      Object.assign(this,viewSettings());
      font.value=this.chordFont;
      slider.value=String(this.rowLineTransparency);
      showAmount();
      for(const draw of redraw) draw();
      preview();
      sample.scrollIntoView({block:'nearest'});
    },'reset-view',true);
    resetView.title=t('Размеры, шрифт, интервал, линии, раскраска и такты','Reset sizes, font, spacing, lines, section coloring and bar layout');
    if (this.track.song) button(body,t('Открыть заметку','Open note'),'file-text',()=>{this.hideSheet();this.openSource();},'source',true);
  }
  async openSource(file=this.track.song?.file){
    if (!file || this.done || this.editing) return;
    this.shutdown();
    const {workspace,vault}=this.app;
    if(file===workspace.getActiveFile()) return;
    try {
      if(vault.getAbstractFileByPath(file.path)!==file) throw Error();
      const existing=workspace.getLeavesOfType('markdown').find(leaf=>leaf.view?.file===file);
      if(existing && workspace.revealLeaf && workspace.setActiveLeaf){
        await workspace.revealLeaf(existing);
        workspace.setActiveLeaf(existing,{focus:true});
      }else await workspace.getLeaf(false).openFile(file);
    } catch {new Notice(t('Не удалось открыть заметку «'+file.basename+'».','Could not open the note “'+file.basename+'”.'));}
  }
  edit(initial){
    const track=this.track;
    if (!this.canEdit || this.editing) return;
    this.stopPageTurn();
    const b=this.block;
    const pos=this.view.scrollTop;
    const back=()=>{this.firstEdit=false;this.editing=null;this.render(pos);};
    this.root.replaceChildren();
    const originalKey=b?.key??track.song.note.key??'';
    const prefs=this.plugin.data;
    this.editing=mountEditor(this.root,{
      source:b?.source||'',
      title:(this.shift()?t('Оригинал · показ ','Original · stage ')+delta(this.shift())+' · ':'')+track.title+(track.song.note.blocks.length>1?' · '+b.label:''),
      key:originalKey,keyLocked:track.block>0,
      layout:{columns:this.cols,fontSize:this.size},
      parts:{prefs,initial},
      onCancel:()=>this.set.mode==='edit' && this.firstEdit ? this.shutdown() : back(),
      onSave:async(source,key)=>{
        if(source!==b?.source || key!==originalKey) await saveSong(this.app,track.song,track.block,source,key);
        if(this.done) return;
        for (const copy of this.set.tracks) if (copy.song===track.song) copy.error=trackError(copy);
        back();
        new Notice(t('Цифровка сохранена','Chart saved'));
      }
    });
  }
}
module.exports={Stage};
