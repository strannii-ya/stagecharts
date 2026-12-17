'use strict';
const {loadSet, folderNeighbors, saveSong}=require('../songs.js');
const {parseNote}=require('../notation.js');
const {App}=require('./host.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const raw='---\nkey: Em\n---\n### Main\n~~~chords\nEm | C\n~~~\n\n## Acoustic\n~~~stagecharts\nDm | G\n~~~\n![[audio.mp3]]';
const make=()=>{const app=new App(),{vault,workspace}=app;
const song=vault.add('Live/10 A.md',raw);
const set=vault.add('Live/Set.md','1. [[10 A#Acoustic|Slow]]\n2. [[Missing]]\n3. [[../Other/B]]\n4. [[10 A]]');
const outside=vault.add('Other/B.md','~~~chords\nF\n~~~');
const first=vault.add('Live/2 C.md','~~~chords\nG\n~~~');
vault.add('Live/notes.md','No chart');
return {app,vault,workspace,song,set,outside,first}};
test('load a real-shaped set with heading, alias, unresolved link, sibling via relative path, repeated file',async()=>{
 const {app,vault,workspace,song,set,outside}=make();
 const data=await loadSet(app,set);
 const t=data.tracks;
 assert.equal(t.length,4);assert.equal(t[0].title,'Slow');assert.equal(t[0].block,1);
 assert(t[1].error);assert.equal(t[2].song.file,outside);assert.equal(t[3].song,t[0].song);assert.equal(t[3].block,0);
 await saveSong(app,t[0].song,t[0].block,'Fm | G','Ab');
 assert.equal(song.text,raw.replace('Dm | G','Fm | G'));
 assert.equal(t[3].song.note.key,'Em');
 await saveSong(app,t[3].song,t[3].block,'Em | B7','F#m');
 assert.equal(song.text,raw.replace('Dm | G','Fm | G').replace('Em | C','Em | B7').replace('key: Em','key: "F#m"'));
});
test('folder load uses numerical order and skips noncharts, set files and subfolders',async()=>{
 const {app,song,first}=make();app.vault.add('Live/inner/A.md',raw);
 const data=await loadSet(app,song.parent,'folder');
 assert.deepEqual(data.tracks.map(t=>t.song.file),[first,song]);
});
test('neighbors preserve the selected arrangement, skip unusable files and sort by filename',async()=>{
 const {app,vault,song,first}=make();
 const current=(await loadSet(app,song,'single',9)).tracks[0];
 const last=vault.add('Live/11 End.md','~~~chords\n  \n~~~\n'+raw);
 const unreadable=vault.add('Live/3 locked.md',raw);
 const heavy=vault.add('Live/7 huge.md',raw);heavy.stat.size=3*1024*1024;
 const nested=vault.add('Live/Sub/5.md',raw);
 vault.add('Live/4 blank.md','~~~chords\n  \n~~~');
 const read=vault.read.bind(vault),reads=[];
 vault.read=async file=>{
   reads.push(file);
   if(file===unreadable) throw Error('unavailable');
   return read(file);
 };
 const tracks=await folderNeighbors(app,current);
 assert.deepEqual(tracks.map(t=>t.song.file),[first,song,last]);
 assert.equal(tracks[1],current);
 assert.deepEqual(tracks.map(t=>t.block),[0,1,1]);
 for(const file of [song,heavy,nested]) assert(!reads.includes(file));
 assert.equal(vault.writes.length,0);
});
test('neighbors include unsaved charts and protect subsequent changes in the editor',async()=>{
 const {app,vault,song,workspace}=make();
 const sibling=vault.add('Live/15 Work.md','Draft');
 const {editor}=workspace.show(sibling,'source');
 editor.buffer=raw;
 const current=(await loadSet(app,song)).tracks[0];
 const tracks=await folderNeighbors(app,current);
 const neighbor=tracks.find(t=>t.song.file===sibling);
 assert.equal(neighbor.song.note.blocks[0].source,'Em | C');
 editor.buffer+='\nNew edits';
 await assert.rejects(saveSong(app,neighbor.song,0,'Fm','Em'),/изменилась/);
 assert.equal(vault.writes.length,0);
});
test('neighbors stop scheduling reads on close and keep only the current track',async()=>{
 const {app,vault,song}=make();
 const current=(await loadSet(app,song)).tracks[0];
 for(let i=11;i<41;i++) vault.add('Live/'+i+'.md',raw);
 const read=vault.read.bind(vault);
 let count=0,closed=false;
 vault.read=async file=>{count++;return read(file)};
 assert.deepEqual(await folderNeighbors(app,current,()=>true),[current]);
 assert.equal(count,0);
 const pending=folderNeighbors(app,current,()=>closed);
 closed=true;
 assert.deepEqual(await pending,[current]);
 assert.ok(count>0 && count<=8);
});
test('unflushed live source read and patched without wholesale replacement',async()=>{
 const {app,song,vault,workspace}=make();
 const {editor}=workspace.show(song,'source',9);editor.buffer+='\nPending editor changes';
 const item=(await loadSet(app,song,'edit',9)).tracks[0];
 assert.equal(item.block,1);
 await saveSong(app,item.song,item.block,'Dm | A','');
 assert.equal(editor.buffer,raw.replace('Dm | G','Dm | A')+'\nPending editor changes');
 assert.equal(editor.transactions.length,1);assert.equal(editor.transactions[0].insert,'A');
 assert.equal(vault.writes.length,0);
});
test('concurrent note, editor or atomic disk changes block save',async()=>{
 for(const kind of ['disk','source','process','deleted','replaced']){
   const {app,song,vault,workspace}=make();let view;
   if(kind==='source')view=workspace.show(song,'source');
   const item=(await loadSet(app,song)).tracks[0];
   if(kind==='source')view.editor.buffer+='changed externally';
   if(kind==='disk')song.text+='other disk change';
   if(kind==='deleted')vault.files.delete(song.path);
   if(kind==='replaced')vault.add(song.path,raw);
   if(kind==='process'){const proc=vault.process.bind(vault);vault.process=(file,cb)=>{file.text+='change during process';return proc(file,cb)}}
   await assert.rejects(saveSong(app,item.song,0,'G','Em'),/изменилась/,kind);
   assert.equal(vault.writes.length,0);
 }
});
test('CRLF preserved on disk',async()=>{
 const {app,song}=make();song.text=raw.replaceAll('\n','\r\n'); const item=(await loadSet(app,song)).tracks[0];
 await saveSong(app,item.song,0,'G\nC','Em');assert.equal(song.text,raw.replace('Em | C','G\nC').replaceAll('\n','\r\n'));
});
