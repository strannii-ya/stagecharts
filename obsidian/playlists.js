'use strict';
const {parseNote}=require('./notation');
const {readSong,saveNote,linked,entry,defaultLists,playable,isMarkdown}=require('./songs');
const {t}=require('./i18n');

const localPath=(folder,name)=>(folder.path==='/'?'':folder.path+'/')+name+'.md';
const conflict=()=>Error(t('Сет-лист изменился. Откройте его заново перед сохранением.',
  'The setlist has changed. Reopen it before saving.'));
const invalid=()=>Error(t('Не удалось сохранить ссылки. Проверьте разметку сет-листа в Obsidian.',
  'Could not save the links. Check the setlist formatting in Obsidian.'));

function suggestedName(folder){
  const names=new Set(folder.children.map(f=>f.name.toLowerCase()));
  const base=t('Сет-лист','Setlist');
  const suggestion=n=>n===1?base:base+' '+n;
  let n=defaultLists(folder).length?2:1;
  while(names.has(suggestion(n).toLowerCase()+'.md')) n++;
  return suggestion(n);
}
function newTarget(app,folder,value){
  const basename=value.trim().replace(/\.md$/i,'').trim();
  if(!basename || /^[.]/.test(basename) || /[\\/:*?"<>|\r\n]/.test(basename))
    throw Error(t('Введите название файла без пути и специальных символов.',
      'Enter a file name without a path or special characters.'));
  const path=localPath(folder,basename);
  if(app.vault.getAbstractFileByPath(path) || folder.children.some(f=>f.name.toLowerCase()===basename.toLowerCase()+'.md'))
    throw Error(t('Такая заметка уже есть. Выберите другое название.',
      'A note with that name already exists. Choose another name.'));
  return {basename,path,parent:folder};
}
function wiki(app,track,target){
  const {song,block}=track, {file,note}=song;
  let anchor='';
  if(note.blocks.length>1){
    // Pin even the first named arrangement: a new one may be inserted above it.
    // An unnamed arrangement can be linked only if it is the default on reopen.
    const heading=note.blocks[block]?.heading;
    if(heading && !/[\[\]#|\r\n]/.test(heading) && entry(song,{heading}).block===block)
      anchor='#'+heading;
    else if(heading || entry(song).block!==block)
      throw Error(t('Дайте варианту песни «'+file.basename+'» уникальный заголовок без символов #, |, [ и ].',
        'Give this arrangement of “'+file.basename+'” a unique heading without #, |, [ or ].'));
  }
  // Short links within one folder, fully qualified paths elsewhere. Never
  // silently pick the other arrangement if two songs have the same basename.
  const name=file.parent===target.parent?file.basename:file.path.replace(/\.md$/i,'');
  for(const ref of [name,file.path]){
    if(!/[\[\]#|\r\n]/.test(ref) && linked(app,{target:ref},target)===file) return '[['+ref+anchor+']]';
  }
  throw Error(t('Не удалось однозначно сослаться на «'+file.basename+'». Проверьте имя файла или добавьте ссылку вручную в Obsidian.',
    'Could not create a unique link to “'+file.basename+'”. Check the file name or add the link manually in Obsidian.'));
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
  if(set.kind!=='set') return false;
  const {text,note:{listRows:rows}}=set.source;
  if(!rows.length || rows.length!==set.tracks.length) return false;
  // Row editing swaps the bodies inside fixed numbering slots. Section
  // boundaries and nested notes have no unambiguous owner in that model.
  const indent=rows[0].prefix.match(/^[ \t]*/)[0];
  for(const [i,row] of rows.entries()){
    if(row.links.length!==1 || row.prefix.match(/^[ \t]*/)[0]!==indent) return false;
    if(i && text.slice(rows[i-1].end,row.start).trim()) return false;
    // Removing the last row must not expose the body of a multiline comment.
    if(/%%|<!--/.test(row.body) && parseNote(row.body+'\n[[next]]').listRows.length!==2) return false;
  }
  // The final song can have children too, even after a blank line.
  const after=text.slice(rows.at(-1).end).replace(/^(?:[ \t]*[\r\n])+/, '');
  return !/^[ \t]+\S/.test(after);
}

// The stage owns the current track objects. Aliases, repeated references, live
// chart edits and the active arrangement survive a reorder without a reload.
function playlistDraft(app,set){
  const existing=set.kind==='set'?set.source:null;
  const folder=set.kind==='folder'?set.target:set.target.parent;
  if(existing && !canEditList(set)) throw Error(t('Откройте список в Obsidian, чтобы сохранить разделы и пометки.',
    'Edit this setlist in Obsidian to keep its sections and notes intact.'));
  const rows=existing?.note.listRows;
  const originals=new Map(set.tracks.map((t,i)=>[t,rows?.[i]]));
  const initial=existing?set.tracks:set.tracks.flatMap(track=>{
    if(!track.song) return [];
    const {blocks}=track.song.note;
    if(playable(blocks[track.block])) return [track];
    const fallback=entry(track.song);
    return fallback.error?[]:[fallback];
  });
  const songs=new Map(set.tracks.filter(t=>t.song).map(t=>[t.song.file,t.song]));
  // Only siblings and songs already linked by this set belong in the picker.
  // In particular, do not descend into folders or index the rest of the vault.
  const choices=[];
  for(const file of new Set([...folder.children,...songs.keys()])){
    if(!isMarkdown(file) || file===existing?.file) continue;
    const meta=app.metadataCache.getFileCache?.(file);
    if(!songs.has(file) && meta?.sections && !meta.sections.some(s=>s.type==='code' || s.type==='callout' || s.type==='blockquote')) continue;
    const song=songs.get(file), {title,artist}=meta?.frontmatter || {};
    choices.push({file,path:file.path,title:song?.title || (typeof title==='string' && title) || file.basename,
      artist:song?.note.artist || (typeof artist==='string'?artist:'')});
  }
  const collator=new Intl.Collator('ru',{numeric:true,sensitivity:'base'});
  choices.sort((a,b)=>Number(b.file.parent===folder)-Number(a.file.parent===folder) || collator.compare(a.title,b.title));

  // An explicit reference can reach a song elsewhere. Resolve just that
  // target, and defer reading its contents until the user picks it.
  function byReference(text){
    let file,link;
    if(/^\[\[[^\[\]\r\n]+\]\]$/.test(text)){
      [link]=parseNote(text).links;
      if(!link) return;
      file=linked(app,link,existing?.file || {parent:folder,path:localPath(folder,'Setlist')});
    }else if(text.includes('/') && !/[\[\]\r\n]/.test(text)){
      // An unqualified name (even Song.md) is a local search. Use /Song.md
      // to explicitly select a file at the top level of the vault.
      const path=text.replace(/^\//,'');
      file=app.vault.getAbstractFileByPath(/\.md$/i.test(path)?path:path+'.md');
    }
    if(!isMarkdown(file) || file===existing?.file) return;
    return {file,path:file.path,title:link?.alias || songs.get(file)?.title || file.basename,
      link,body:link?text:undefined};
  }
  async function onPick({file,link,body}){
    if(!songs.has(file)) songs.set(file,await readSong(app,file));
    const selected=entry(songs.get(file),link);
    if(selected.error) throw Error(selected.error);
    if(body) originals.set(selected,{body});
    return selected;
  }
  async function save(items,name){
    if(!items.length) throw Error(t('Добавьте хотя бы одну песню.','Add at least one song.'));
    if(existing && (existing.note.listRows!==rows || !canEditList(set))) throw conflict();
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
  return {items:initial,choices,byReference,onPick,save,
    name:existing?undefined:suggestedName(folder),folder:folder.path};
}
module.exports={playlistDraft,canEditList};
