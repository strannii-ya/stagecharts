'use strict';
const {parseNote,replaceBlock,isDefaultName,setProperty,setName} = require('./notation');
const {t}=require('./i18n');
const collator = new Intl.Collator('ru', {numeric:true,sensitivity:'base'});
const canonical = value => String(value || '').normalize('NFC').toLowerCase().trim();
const isMarkdown = file => file && file.extension?.toLowerCase() === 'md';
const conflict = () => new Error(t('Заметка изменилась. Скопируйте правки из «Текста» и откройте цифровку заново.',
  'The note has changed. Copy your edits from the Text tab and reopen the chart.'));
function sourceEditor(app,file){
  for (const leaf of app.workspace.getLeavesOfType('markdown')) {
    const view = leaf.view;
    if (view?.file?.path === file.path && view.getMode?.() === 'source' && view.editor) return view.editor;
  }
  return null;
}
async function readSong(app,file){
  if (!isMarkdown(file)) throw Error(t('Нужна заметка Markdown.','Select a Markdown note.'));
  if (file.stat?.size > 2*1024*1024) throw Error(t('Заметка больше 2 МБ.','The note exceeds the 2 MB limit.'));
  const disk = await app.vault.read(file);
  const editor = sourceEditor(app,file);
  const text = editor ? editor.getValue() : disk;
  const note = parseNote(text,file.basename);
  return {file,text,disk,note,title:note.title || file.basename};
}
function linked(app,link,source){
  let path = link.target;
  // A percent-encoded sharp in a Markdown path is part of the filename.
  // A cache interpreting it as a section delimiter may return a different note.
  const adapted = !path.includes('#') && app.metadataCache.getFirstLinkpathDest(path,source.path);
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
function atLine(note,line){
  if(!Number.isInteger(line)) return -1;
  return note.blocks.findIndex(b=>b.line<=line && line<=b.endLine);
}
const playable=b=>!!b?.source.trim() && !b.unclosed;
function choice(note,heading,line){
  if (heading) {
    // Positional display names like “Вариант 2” are not Markdown anchors.
    const name=canonical(heading);
    const matches=note.blocks.filter(b=>b.explicitLabel &&
      (canonical(b.heading)===name || canonical(b.label)===name));
    return matches.length===1 ? note.blocks.indexOf(matches[0]) : -1;
  }
  const selected=atLine(note,line);
  if(selected>=0) return selected;
  return Math.max(0,note.blocks.findIndex(playable));
}
// Identify arrangements by their actual headings, never by generated labels
// or positions in the file. Ambiguous names are usable only in this session.
const arrangements=new WeakMap();
function arrangement(note,index){
  if(!note.blocks[index]) return null;
  if(!arrangements.has(note)){
    const seen=new Set(), repeated=new Set();
    const names=note.blocks.map(block=>{
      const name=block.explicitLabel ? 'heading:'+canonical(block.heading||block.label) : 'main';
      if(seen.has(name)) repeated.add(name);
      seen.add(name);
      return name;
    });
    arrangements.set(note,names.map(name=>repeated.has(name)?null:name));
  }
  return arrangements.get(note)[index];
}
function trackError(track){
  const {song:{note},block,heading}=track;
  if(note.isSetList) return t('Ссылка ведёт на другой сет-лист. Укажите песню.',
    'This link points to another setlist. Link to a song instead.');
  if(block<0) return t('Вариант «'+heading+'» не найден или заголовок повторяется. Проверьте ссылку в сет-листе.',
    'The heading “'+heading+'” is missing or appears more than once. Check the setlist link.');
  const b=note.blocks[block];
  if(!b) return t('В заметке нет блока с аккордами.','This note has no chord chart.');
  if(b.unclosed) return t('Блок в строке '+(b.line+1)+' не закрыт. Добавьте закрывающую строку в заметке.',
    'The chart starting on line '+(b.line+1)+' is missing its closing code fence. Add it in the note.');
  return b.source.trim()?'':t('Вариант «'+b.label+'» пуст.','The arrangement “'+b.label+'” is empty.');
}
function entry(song,link={},line){
  const block=choice(song.note,link.heading,line);
  const track={song,block,heading:link.heading,title:link.alias||song.title};
  track.error=trackError(track);
  return track;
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
        const track=entry(song);
        return track.error || file.parent!==folder ? null : track;
      } catch {
        return null;
      }
    }));
    tracks.push(...batch.filter(Boolean));
  }
  return cancelled() || active.parent!==folder || !tracks.includes(current) ? [current] : tracks;
}
// Only a reserved basename changes folder navigation. Other gigs are always opt-in.
function defaultLists(folder){
  return folder.children.filter(f=>isMarkdown(f) && isDefaultName(f.basename));
}
// Discover sibling concerts only while the queue is visible. An indexed
// chart or ordinary note needs no disk read. Check live text during indexing.
async function playlistFiles(app,folder,active,cancelled){
  const files=folderFiles(folder), found=[];
  for(let i=0;i<files.length && !cancelled();i+=batchSize){
    const matches=await Promise.all(files.slice(i,i+batchSize).map(async file=>{
      if(file===active) return file;
      try {
        if(file.stat?.size>2*1024*1024) return null;
        const meta=app.metadataCache.getFileCache?.(file), editor=sourceEditor(app,file);
        if(!editor && meta?.sections && !setName(file.basename) &&
           !Object.entries(meta.frontmatter||{}).some(([k,v])=>k.toLowerCase()==='stagecharts' && setProperty(v))) return null;
        const text=editor?.getValue() ?? await app.vault.cachedRead(file);
        const note=parseNote(text,file.basename);
        return note.isSetList && note.listRows.length ? file : null;
      } catch {return null;}
    }));
    found.push(...matches.filter(Boolean));
  }
  return found;
}
function playlistItems(app,source){
  const {file,note}=source;
  // Preserve manual launch of older unmarked link notes.
  const links=note.isSetList ? note.listRows.flatMap(row=>row.links) : note.links;
  return links.map(link=>({link,file:linked(app,link,file)}));
}
async function defaultSet(app,folder,current,mode,line){
  // More than one reserved filename is ambiguous. Never choose a gig by
  // accident based on the order returned by the file system.
  const lists=defaultLists(folder);
  if(lists.length!==1 || lists[0]===current?.file) return null;
  const [file]=lists;
  let source;
  try {source=await readSong(app,file);} catch {return null;}
  if(!source.note.isSetList || !source.note.listRows.length) return null;
  const items=playlistItems(app,source);
  if(current && !items.some(item=>item.file===current.file)) return null;
  const tracks=await loadTracks(app,items,false,current);
  let startIndex=0;
  if(current){
    // Prefer an explicit occurrence of this arrangement over a different
    // version of the same song. Never repair a broken anchor by guessing.
    const selected=atLine(current.note,line);
    const valid=t=>t.song===current && t.block>=0;
    startIndex=tracks.findIndex(t=>valid(t) && (selected>=0 ? t.block===selected : !t.error));
    if(startIndex<0 && selected>=0) startIndex=tracks.findIndex(t=>valid(t) && !t.error && !t.heading);
    if(startIndex<0) return null;
    if(selected>=0){
      const track=tracks[startIndex];
      track.block=selected;
      track.error=trackError(track);
    }
  }
  return {target:file,mode,line,id:'note:'+file.path,title:source.title,kind:'set',
    source,tracks,startIndex,fromSong:!!current};
}
async function loadSet(app,target,mode='open',line){
  const isFolder=Array.isArray(target.children);
  const source=isFolder ? null : await readSong(app,target);
  const meta={target,mode,line,id:(isFolder?'folder:':'note:')+target.path,
    title:isFolder ? target.name||t('Все песни','All songs') : source.title};
  if(mode==='edit' && source?.note.isSetList)
    throw Error(t('Это сет-лист. Откройте его на сцене и выберите «Сет-лист» внизу для правки списка.',
      'This is a setlist. To edit it, open it in stage view and select Setlist at the bottom.'));
  const editBlock=mode==='edit' && source && atLine(source.note,line)>=0;
  if((mode==='folder' || mode==='open' || mode==='single' || editBlock) && (isFolder || source.note.blocks.length)){
    const selected=await defaultSet(app,isFolder?target:target.parent,source,mode,line);
    if(selected) return selected;
  }
  if(source && (mode==='edit' || mode==='single' || source.note.blocks.length ||
     (!source.note.isSetList && !source.note.links.length))){
    return {...meta,kind:'single',tracks:[entry(source,{},line)]};
  }
  const items=isFolder ? folderFiles(target).map(file=>({file})) : playlistItems(app,source);
  const tracks=await loadTracks(app,items,isFolder);
  if(!tracks.length && mode!=='new-set') throw Error(isFolder
    ?t('В этой папке нет заметок с цифровками.','This folder has no chord charts.')
    :t('Добавьте в сет-лист ссылки на песни, каждую с новой строки.','Add links to songs in your setlist, one per line.'));
  return {...meta,kind:isFolder?'folder':'set',tracks,source};
}
async function loadTracks(app,items,isFolder,current){
  const cache=new Map(), tracks=[];
  if(current) cache.set(current.file.path,current);
  // Preload for stage use. Preserve order and repeated links, including missing songs.
  for(let i=0;i<items.length;i+=batchSize){
    const batch=await Promise.all(items.slice(i,i+batchSize).map(async({link,file})=>{
      if (!file) return {title:link.alias||link.target.split('/').pop(),
        error:t('Ссылка не найдена. Проверьте путь и загрузку файла.',
          'Song not found. Check the file path and make sure the note is available on this device.')};
      try {
        if (!cache.has(file.path)) cache.set(file.path,readSong(app,file));
        const song=await cache.get(file.path);
        const track=entry(song,link);
        return isFolder && track.error ? null : track;
      } catch(error) {
        return isFolder ? null : {title:link?.alias||file.basename,
          error:t('Не удалось открыть заметку. ','Could not open the note. ')+error.message};
      }
    }));
    tracks.push(...batch.filter(Boolean));
  }
  return tracks;
}
// One undo step in a live note, without replacing the entire editor buffer.
function updateEditor(editor,oldText,next){
  let start=0, end=oldText.length, tail=next.length;
  while (start<end && start<tail && oldText[start]===next[start]) start++;
  while (end>start && tail>start && oldText[end-1]===next[tail-1]) { end--; tail--; }
  editor.replaceRange(next.slice(start,tail),editor.offsetToPos(start),editor.offsetToPos(end));
}
async function saveSong(app,song,block,source,key){
  const {text,note}=song;
  if(note.isSetList) throw Error(t('Выберите заметку с песней. Это сет-лист.','This is a setlist. Choose a song note.'));
  const next=replaceBlock(text,note,block,source,block===0?key:note.key);
  await saveNote(app,song,next);
}
async function saveNote(app,song,next,conflictError=conflict){
  const {file,text,disk}=song;
  if (next===text) return;
  if (app.vault.getAbstractFileByPath(file.path)!==file) throw conflictError();
  const latest=await app.vault.read(file);
  const editor=sourceEditor(app,file);
  const equivalent = (a,b) => a===b || a.replace(/\r\n/g,'\n')===b.replace(/\r\n/g,'\n');
  if (editor) {
    if (editor.getValue()!==text || (!equivalent(latest,text) && latest!==disk)) throw conflictError();
    updateEditor(editor,text,next);
  } else {
    await app.vault.process(file,current=>{
      if (!equivalent(current,text)) throw conflictError();
      return current.includes('\r\n') ? next.replace(/\r?\n/g,'\r\n') : next;
    });
  }
  song.text=next;
  song.disk=editor?latest:next;
  song.note=parseNote(next,file.basename);
  song.title=song.note.title||file.basename;
}
module.exports = {choice,arrangement,trackError,playable,isMarkdown,loadSet,folderNeighbors,saveSong,saveNote,readSong,linked,entry,defaultLists,playlistFiles};
