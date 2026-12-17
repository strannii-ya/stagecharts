'use strict';
const {parseNote,replaceBlock} = require('./notation');
const collator = new Intl.Collator('ru', {numeric:true,sensitivity:'base'});
const canonical = value => String(value || '').normalize('NFC').toLowerCase().trim();
const isMarkdown = file => file && file.extension?.toLowerCase() === 'md';
const clean = name => name.replace(/^\d{1,3}[.)]?\s+(?=\S)/,'');
const conflict = () => new Error('Заметка изменилась. Скопируйте правки из «Текста» и откройте цифровку заново.');
function sourceEditor(app,file){
  for (const leaf of app.workspace.getLeavesOfType('markdown')) {
    const view = leaf.view;
    if (view?.file?.path === file.path && view.getMode?.() === 'source' && view.editor) return view.editor;
  }
  return null;
}
async function readSong(app,file){
  if (!isMarkdown(file)) throw Error('Нужна заметка Markdown.');
  if (file.stat?.size > 2*1024*1024) throw Error('Заметка больше 2 МБ.');
  const disk = await app.vault.read(file);
  const editor = sourceEditor(app,file);
  const text = editor ? editor.getValue() : disk;
  const note = parseNote(text,file.basename);
  return {file,text,disk,note,title:clean(note.title || file.basename)};
}
function linked(app,link,source){
  let path = link.target;
  const adapted = app.metadataCache.getFirstLinkpathDest(path,source.path);
  if (isMarkdown(adapted)) return adapted;
  // During indexing, resolve only exact paths. A basename guess could open the wrong song.
  if (!path.endsWith('.md')) path+='.md';
  for (const prefix of [source.parent?.path,'']) {
    const parts = [];
    for (const token of ((prefix||'')+'/'+path).split('/')) {
      if (token === '..') parts.pop();
      else if(token && token!=='.') parts.push(token);
    }
    const file = app.vault.getAbstractFileByPath(parts.join('/'));
    if (isMarkdown(file)) return file;
  }
  return null;
}
function choice(note,heading,line){
  if (heading) {
    const match = note.blocks.findIndex(b=>canonical(b.label) === canonical(heading) || canonical(b.heading) === canonical(heading));
    if (match >= 0) return match;
  }
  if (Number.isInteger(line)) {
    const i = note.blocks.findIndex(b=>b.line <= line && line <= b.line + b.source.split('\n').length+1);
    if (i>=0) return i;
  }
  return 0;
}
function entry(song,link={},line){
  const {note} = song;
  const block=choice(note,link.heading,line);
  return {song,block,title:link.alias||song.title,
    error:!note.blocks.length?'В заметке нет блока с аккордами.':''};
}
const batchSize=8;
const folderFiles=folder=>folder.children.filter(isMarkdown)
  .sort((a,b)=>collator.compare(a.basename,b.basename));

// Keep the open entry intact, including its selected arrangement and live edits.
// Unlike an explicit set, a broken sibling should never interrupt a performance.
async function folderNeighbors(app,current,cancelled=()=>false){
  const active=current.song?.file, folder=active?.parent;
  if (!Array.isArray(folder?.children) || cancelled()) return [current];
  const files=folderFiles(folder);
  const tracks=[];
  for(let i=0;i<files.length;i+=batchSize){
    if(cancelled()) return [current];
    const batch=await Promise.all(files.slice(i,i+batchSize).map(async file=>{
      if(file.path===active.path) return current;
      if(cancelled()) return null;
      try {
        const song=await readSong(app,file);
        const block=song.note.blocks.findIndex(b=>b.source.trim());
        if(block<0 || file.parent!==folder) return null;
        return {...entry(song),block};
      } catch {
        return null;
      }
    }));
    tracks.push(...batch.filter(Boolean));
  }
  return cancelled() || active.parent!==folder || !tracks.includes(current) ? [current] : tracks;
}
async function loadSet(app,target,mode='open',line){
  const isFolder = Array.isArray(target.children);
  const origin = isFolder ? null : await readSong(app,target);
  const meta = {target,mode,line, id:(isFolder?'folder:':'note:')+target.path,
    title:isFolder ? target.name||'Все песни' : origin.title};
  if (origin && (mode==='edit' || mode==='single' || origin.note.blocks.length || !origin.note.links.length)){
    return {...meta,kind:'single',tracks:[entry(origin,{},line)]};
  }
  const items = isFolder ? folderFiles(target).map(file=>({file})) :
    origin.note.links.map(link=>({link,file:linked(app,link,target)}));
  const cache = new Map(), tracks=[];
  // Preload for stage use. Preserve order and repeated links, including missing songs.
  for(let i=0;i<items.length;i+=batchSize){
    const batch=await Promise.all(items.slice(i,i+batchSize).map(async({link,file})=>{
      if (!file) return {title:link.alias||link.target.split('/').pop(), error:'Ссылка не найдена. Проверьте путь и загрузку файла.'};
      try {
        if (!cache.has(file.path)) cache.set(file.path,readSong(app,file));
        const song=await cache.get(file.path);
        if (isFolder && !song.note.blocks.length) return null;
        return entry(song,link);
      } catch(error) {
        return {title:link?.alias||file.basename,error:'Не удалось открыть заметку. '+error.message};
      }
    }));
    tracks.push(...batch.filter(Boolean));
  }
  if (!tracks.length) throw Error('В этой папке нет заметок с цифровками. Откройте папку с песнями или заметку с треклистом.');
  return {...meta,kind:isFolder?'folder':'set',tracks};
}
// One undo step in a live note, without replacing the entire editor buffer.
function updateEditor(editor,oldText,next){
  let start=0, end=oldText.length, tail=next.length;
  while (start<end && start<tail && oldText[start]===next[start]) start++;
  while (end>start && tail>start && oldText[end-1]===next[tail-1]) { end--; tail--; }
  editor.replaceRange(next.slice(start,tail),editor.offsetToPos(start),editor.offsetToPos(end));
}
async function saveSong(app,song,block,source,key){
  const {file,text,note,disk}=song;
  const next=replaceBlock(text,note,block,source,block===0?key:note.key);
  if (next===text) return;
  if (app.vault.getAbstractFileByPath(file.path)!==file) throw conflict();
  const latest=await app.vault.read(file);
  const editor=sourceEditor(app,file);
  const equivalent = (a,b) => a===b || a.replace(/\r\n/g,'\n')===b.replace(/\r\n/g,'\n');
  if (editor) {
    if (editor.getValue()!==text || (!equivalent(latest,text) && latest!==disk)) throw conflict();
    updateEditor(editor,text,next);
  } else {
    await app.vault.process(file,current=>{
      if (!equivalent(current,text)) throw conflict();
      return current.includes('\r\n') ? next.replace(/\r?\n/g,'\r\n') : next;
    });
  }
  song.text=next;
  song.disk=editor?latest:next;
  song.note=parseNote(next,file.basename);
  song.title=clean(song.note.title||file.basename);
}
module.exports = {isMarkdown,loadSet,folderNeighbors,saveSong};
