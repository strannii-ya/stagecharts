'use strict';
const {parseNote}=require('./notation');
const {readSong,saveNote,linked,entry,defaultLists}=require('./songs');

const localPath=(folder,name)=>(folder.path==='/'?'':folder.path+'/')+name+'.md';
const conflict=()=>Error('Сет-лист изменился. Откройте его заново перед сохранением.');
const invalid=()=>Error('Не удалось сохранить ссылки. Проверьте разметку сет-листа в Obsidian.');

function suggestedName(folder){
  const names=new Set(folder.children.map(f=>f.name.toLowerCase()));
  let n=defaultLists(folder).length?2:1;
  while(names.has((n===1?'сет-лист':'сет-лист '+n)+'.md')) n++;
  return n===1?'Сет-лист':'Сет-лист '+n;
}
function newTarget(app,folder,value){
  const basename=value.trim().replace(/\.md$/i,'').trim();
  if(!basename || /^[.]/.test(basename) || /[\\/:*?"<>|\r\n]/.test(basename))
    throw Error('Введите название файла без пути и специальных символов.');
  const path=localPath(folder,basename);
  if(app.vault.getAbstractFileByPath(path) || folder.children.some(f=>f.name.toLowerCase()===basename.toLowerCase()+'.md'))
    throw Error('Такая заметка уже есть. Выберите другое название.');
  return {basename,path,parent:folder};
}
function wiki(app,track,target){
  const {song,block}=track, {file,note}=song;
  let anchor='';
  if(block>0){
    const selected=note.blocks[block];
    const match=[selected.heading,selected.label].find(heading=>
      heading && !/[\[\]|\r\n]/.test(heading) && entry(song,{heading}).block===block);
    if(!match) throw Error('Дайте варианту песни «'+file.basename+'» уникальный заголовок.');
    anchor='#'+match;
  }
  // Short links within one folder, fully qualified paths elsewhere. Never
  // silently pick the other arrangement if two songs have the same basename.
  const name=file.parent===target.parent?file.basename:file.path.replace(/\.md$/i,'');
  for(const ref of [name,file.path]){
    if(!/[\[\]#|\r\n]/.test(ref) && linked(app,{target:ref},target)===file) return '[['+ref+anchor+']]';
  }
  throw Error('Не удалось однозначно сослаться на «'+file.basename+'». Проверьте имя файла.');
}
function replaceRows(source,bodies){
  const {text,note:{listRows:rows}}=source;
  if(!rows.length) throw invalid();
  let next='',pos=0;
  for(const [i,row] of rows.entries()){
    next+=text.slice(pos,row.start);
    if(i<bodies.length) next+=row.prefix+bodies[i];
    pos=row.end+(i<bodies.length?0:row.eol.length);
  }
  const last=rows.at(-1), eol=last.eol || text.match(/\r\n?|\n/)?.[0] || '\n';
  for(let i=rows.length;i<bodies.length;i++){
    const prefix=last.prefix.replace(/\d+/,digits=>{
      const n=String(Number(digits)+i-rows.length+1);
      return digits.startsWith('0')?n.padStart(digits.length,'0'):n;
    });
    next+=eol+prefix+bodies[i];
  }
  return next+text.slice(pos);
}

function canEditList(set){
  return set.kind==='set' && set.source.note.listRows.length===set.tracks.length;
}

// The stage owns the current track objects. Aliases, repeated references, live
// chart edits and the active arrangement survive a reorder without a reload.
function playlistDraft(app,set){
  const existing=set.kind==='set'?set.source:null;
  const folder=set.kind==='folder'?set.target:set.target.parent;
  if(existing && !canEditList(set)) throw invalid();
  const rows=existing?.note.listRows;
  const originals=new Map(set.tracks.map((t,i)=>[t,rows?.[i]]));
  const initial=existing?set.tracks:set.tracks.flatMap(track=>{
    if(!track.song) return [];
    const {blocks}=track.song.note;
    if(blocks[track.block]?.source.trim()) return [track];
    const block=blocks.findIndex(b=>b.source.trim());
    return block<0?[]:[{...track,block}];
  });
  const songs=new Map(set.tracks.filter(t=>t.song).map(t=>[t.song.file,t.song]));
  const choices=[];
  for(const file of app.vault.getMarkdownFiles()){
    if(file===existing?.file) continue;
    const meta=app.metadataCache.getFileCache?.(file);
    if(!songs.has(file) && meta?.sections && !meta.sections.some(s=>s.type==='code' || s.type==='callout' || s.type==='blockquote')) continue;
    choices.push({file,title:songs.get(file)?.title || meta?.frontmatter?.title?.toString() || file.basename,path:file.path});
  }
  const collator=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
  choices.sort((a,b)=>Number(b.file.parent===folder)-Number(a.file.parent===folder) || collator.compare(a.title,b.title));

  async function onPick({file}){
    if(!songs.has(file)) songs.set(file,await readSong(app,file));
    const song=songs.get(file), block=song.note.blocks.findIndex(b=>b.source.trim());
    if(block<0) throw Error('В этой заметке нет цифровки. Выберите песню с аккордами.');
    return {...entry(song),block};
  }
  async function save(items,name){
    if(!items.length) throw Error('Добавьте хотя бы одну песню.');
    const target=existing?.file || newTarget(app,folder,name);
    const bodies=items.map(t=>originals.get(t)?.body ?? wiki(app,t,target));
    const next=existing ? replaceRows(existing,bodies) :
      '---\nstagecharts: setlist\n---\n\n'+bodies.map((body,i)=>(i+1)+'. '+body+'\n').join('');
    const note=parseNote(next,target.basename);
    if(note.blocks.length || note.listRows.length!==items.length ||
       (!note.isSetList && note.links.length!==items.length) ||
       note.listRows.some((row,i)=>row.links.length!==1 || row.body!==bodies[i] ||
         (items[i].song && linked(app,row.links[0],target)!==items[i].song.file))) throw invalid();
    let source=existing;
    if(existing) await saveNote(app,existing,next,conflict);
    else {
      const file=await app.vault.create(target.path,next);
      source={file,disk:next,text:next,note,title:note.title};
    }
    return {target:source.file,id:'note:'+source.file.path,title:source.title,source,tracks:items,
      kind:'set',mode:'open',fromSong:set.fromSong};
  }
  return {items:initial,choices,onPick,save,
    name:existing?undefined:suggestedName(folder),folder:folder.path};
}
module.exports={playlistDraft,canEditList};
