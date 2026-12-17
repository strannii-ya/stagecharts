'use strict';
const {loadSet, saveSong}=require('../songs.js');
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
