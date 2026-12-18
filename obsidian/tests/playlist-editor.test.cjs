'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {document,obsidian,btn,click,tick}=require('./host.cjs');
function load(name){
  if(name==='obsidian') return obsidian;
  const mod={exports:{}};
  new Function('module','require',fs.readFileSync(require.resolve('../'+name),'utf8'))(mod,load);
  return mod.exports;
}
const {mountPlaylistEditor}=load('./playlist-editor');
function fixture(t,overrides={}){
  const panel=document.body.createDiv();
  t.after(()=>document.body.replaceChildren());
  const items=Object.freeze([{title:'Снег'},{title:'Тучи'},{title:'На бис',arrangement:2}]);
  const choices=[{title:'Полёт',path:'Демо/Полёт.md'},{title:'Полёт',path:'Группа/Полёт.md'}];
  const saves=[];
  const dismiss=mountPlaylistEditor(panel,{items,choices,onSave:entries=>saves.push(entries),
    onCancel(){panel.remove();},onPick:choice=>choice,...overrides});
  const titles=()=>panel.querySelectorAll('.stc-playlist-row .stc-track').map(t=>t.textContent);
  return {panel,items,choices,saves,dismiss,titles};
}

test('playlist draft keeps exact entry objects through reordering, removal, search and repeated picks',async t=>{
  const {items,choices,panel,saves,titles}=fixture(t);
  assert(btn('Переместить вверх · 1 · Снег').disabled);
  assert(btn('Переместить вниз · 3 · На бис').disabled);
  await click('Переместить вверх · 3 · На бис');
  await click('Убрать из сет-листа · 1 · Снег');
  assert.deepEqual(titles(),['На бис','Тучи']);
  for(let i=0;i<2;i++){
    await click('Добавить песню');
    const input=panel.querySelector('input');
    input.value='ГРУППА/полет';input.dispatchEvent({type:'input'});
    assert.equal(panel.querySelectorAll('.stc-entry').length,1);
    await click('Добавить · Группа/Полёт.md');
  }
  assert.equal(saves.length,0);
  await click('Сохранить');
  assert.equal(saves[0].length,4);
  [items[2],items[1],choices[1],choices[1]].forEach((item,i)=>assert.equal(saves[0][i],item));
});

test('cancel and empty-state validation never save the draft, back leaves the picker first',async t=>{
  const {panel,dismiss,saves}=fixture(t,{items:[{title:'Снег'}]});
  await click('Убрать из сет-листа · 1 · Снег');
  assert(btn('Сохранить').disabled);
  await click('Добавить песню');
  assert.equal(dismiss(),true);assert(panel.querySelector('input').hidden);
  assert.equal(dismiss(),false);
  await click('Отмена');
  assert(!panel.isConnected);assert.equal(saves.length,0);
});

test('creation preserves a custom playlist name while adding songs, and rejects a blank name',async t=>{
  let saved;
  const {panel}=fixture(t,{name:'Сет-лист',folder:'Группа',onSave:(entries,name)=>{saved={entries,name};}});
  assert.equal(panel.querySelector('.stc-panel-h').textContent,'Новый сет-лист');
  assert.match(panel.textContent,/Группа/);
  const input=panel.querySelector('.stc-playlist-file input');
  assert.equal(input.getAttribute('aria-label'),'Название сет-листа');
  assert.equal(input.value,'Сет-лист');
  input.value=' ';input.dispatchEvent({type:'input'});
  assert(btn('Сохранить').disabled);
  input.value='Концерт';input.dispatchEvent({type:'input'});
  await click('Добавить песню');
  assert(input.parentElement.hidden);
  await click('Добавить · Группа/Полёт.md');
  assert(!input.parentElement.hidden);
  await click('Сохранить');
  assert.equal(saved.name,'Концерт');
  assert.equal(saved.entries.length,4);
});

test('failed picks or concurrent saves leave an editable draft and show the error',async t=>{
  let reject,calls=0;
  const {panel,dismiss,titles}=fixture(t,{onPick:async()=>{throw Error('Нет аккордов');},
    onSave:()=>{calls++;return new Promise((_,fail)=>{reject=fail;});}});
  await click('Добавить песню');await click('Добавить · Демо/Полёт.md');
  assert.match(panel.textContent,/Нет аккордов/);
  await click('Назад к сет-листу');
  await click('Переместить вниз · 1 · Снег');
  const save=btn('Сохранить');
  save.click();save.click();
  assert(dismiss());assert.equal(calls,1);
  reject(Error('Заметка изменилась'));await tick();
  assert.match(panel.textContent,/Заметка изменилась/);
  assert.deepEqual(titles(),['Тучи','Снег','На бис']);
  assert.equal(panel.inert,false);
});

test('a captured pointer drag changes position only on drop, not on cancellation',async t=>{
  const {panel,titles}=fixture(t);
  const rect=(top,height)=>({top,bottom:top+height,height});
  panel.querySelector('.stc-entries').getBoundingClientRect=()=>rect(0,500);
  panel.querySelectorAll('.stc-playlist-row').forEach((row,i)=>row.getBoundingClientRect=()=>rect(60+50*i,50));
  const grip=panel.querySelector('.stc-playlist-grip');
  grip.setPointerCapture=id=>assert.equal(id,17);
  const pointer=(type,clientY)=>grip.dispatchEvent({type:'pointer'+type,pointerId:17,button:0,clientY});
  for(const end of ['cancel','up']){
    pointer('down',85);pointer('move',190);
    assert.deepEqual(titles(),['Снег','Тучи','На бис']);
    assert.equal(grip.parentElement.style.transform,'translateY(100px)');
    pointer(end,190);
    if(end==='cancel') assert.equal(grip.parentElement.style.transform,'');
  }
  assert.deepEqual(titles(),['Тучи','На бис','Снег']);
});
