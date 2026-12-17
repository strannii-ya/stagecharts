'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,btn,buttons,click,tick}=require('./host.cjs');

const chart=chords=>'~~~stagecharts\n'+chords+'\n~~~\n';
const modal=()=>modals.at(-1);
const find=selector=>modal().contentEl.querySelector(selector);
const chord=()=>find('.stc-paper .sc-chord').textContent;
const position=()=>find('.stc-counter').textContent;
const footer=()=>find('.stc-footer');
const previous='Предыдущая песня',next='Следующая песня',folder='Песни в папке';

async function fixture(t){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const {vault,workspace}=plugin.app;
  const last=vault.add('Live/10 Gamma.md',chart('G'));
  const first=vault.add('Live/1 Alpha.md',chart('F'));
  const middle=vault.add('Live/2 Beta.md',chart('C')+'\n## Acoustic\n'+chart('Am'));
  vault.add('Live/3 Notes.md','Подготовить сцену');
  vault.add('Live/4 Extras/Other.md',chart('E'));
  const set=vault.add('Live/Set.md','1. [[10 Gamma]]\n2. [[1 Alpha]]\n3. [[10 Gamma]]');
  workspace.show(middle);
  await plugin.onload();
  return {plugin,vault,workspace,first,middle,last,set};
}

test('opening a song starts at its folder position, skips noncharts and stops at both ends',async t=>{
  const {plugin,workspace,last,vault}=await fixture(t);
  await plugin.runCommand('open');await tick();
  assert.equal(chord(),'C');assert.equal(position(),'2 / 3');
  assert(!buttons(footer()).some(s=>s.includes('Открыть заметку')));
  assert.match(btn(folder,footer()).querySelector('.stc-next').textContent,/Gamma/);
  await click(previous,footer());
  assert.equal(chord(),'F');assert.equal(position(),'1 / 3');
  assert(btn(previous).disabled);
  modal().scope.key('ArrowLeft');assert.equal(chord(),'F');
  await click(folder,footer());
  await click('Gamma');
  assert.equal(chord(),'G');assert.equal(position(),'3 / 3');
  assert(btn(next).disabled);
  modal().scope.key('ArrowRight');assert.equal(chord(),'G');
  await click('Тональность и вид');await click('Открыть заметку');
  assert(!modal());assert.equal(workspace.getActiveFile(),last);
  assert.equal(vault.writes.length,0);
});

test('transposing a neighbour is remembered when opening that note directly, independent of the starting song',async t=>{
  const {plugin,workspace,last,vault}=await fixture(t);
  await plugin.runCommand('open');await tick();
  await click(next,footer());assert.equal(chord(),'G');
  await click('Тональность и вид');
  await click('Выше на полтона');await click('Выше на полтона');
  await click('Готово');await plugin.jobs;
  assert.equal(chord(),'A');
  await click(previous);assert.equal(chord(),'C');
  await click('Выйти');workspace.show(last);
  await plugin.runCommand('open');await tick();
  assert.equal(position(),'3 / 3');assert.equal(chord(),'A');
  await click(previous);assert.equal(chord(),'C');
  assert.equal(vault.writes.length,0);
});

test('inline stage launch keeps the clicked arrangement when folder neighbours load and on return',async t=>{
  const {plugin,middle}=await fixture(t);
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts('Am\n',inline,{
    sourcePath:middle.path,getSectionInfo:()=>({lineStart:5,text:middle.text}),addChild(){}
  });
  await click('На сцену',inline);await tick();
  assert.equal(chord(),'Am');assert.equal(position(),'2 / 3');
  await click(previous);assert.equal(chord(),'F');
  await click(next);assert.equal(chord(),'Am');
});

test('a lone chart has no active neighbours and keeps source access in settings',async t=>{
  const {plugin,vault,workspace}=await fixture(t);
  const only=vault.add('Solo/Only.md',chart('B7'));
  vault.add('Solo/Notes.md','No music');
  workspace.show(only);
  await plugin.runCommand('open');await tick();
  assert.equal(chord(),'B7');
  assert(!buttons(footer()).some(s=>s.includes('Открыть заметку')));
  for(const name of [previous,next]){
    const step=footer().querySelectorAll('button').find(b=>b.getAttribute('aria-label')===name);
    assert(!step || step.disabled);
  }
  await click('Тональность и вид');await click('Открыть заметку');
  assert(!modal());assert.equal(workspace.getActiveFile(),only);
});

test('an explicit set in the same folder keeps its order and repeated songs',async t=>{
  const {plugin,workspace,set}=await fixture(t);
  workspace.show(set);
  await plugin.runCommand('open');await tick();
  assert(btn('Сет-лист',footer()));
  assert.equal(position(),'1 / 3');assert.equal(chord(),'G');
  await click(next);assert.equal(chord(),'F');
  await click(next);assert.equal(chord(),'G');
  assert.equal(position(),'3 / 3');assert(btn(next).disabled);
});

test('folder navigation in focus mode uses swipes while keeping only the exit button',async t=>{
  const {plugin}=await fixture(t);
  await plugin.runCommand('open');await tick();
  await click('Скрыть управление');
  const swipe=(x,y)=>{
    const view=find('.stc-reader');
    view.dispatchEvent({type:'touchstart',touches:[{clientX:x,clientY:240}]});
    view.dispatchEvent({type:'touchend',touches:[],changedTouches:[{clientX:y,clientY:249}]});
  };
  assert.equal(footer().querySelectorAll('button').length,1);
  swipe(260,50);assert.equal(chord(),'G');
  swipe(260,50);assert.equal(chord(),'G');
  swipe(50,260);assert.equal(chord(),'C');
  await click('Показать управление');
  assert.equal(position(),'2 / 3');
});

test('delayed folder scan leaves an open chart and settings intact and stops after closing',async t=>{
  const {plugin,vault,first}=await fixture(t);
  const read=vault.read.bind(vault);
  let unblock;
  vault.read=file=>file===first?new Promise(resolve=>{unblock=()=>resolve(read(file));}):read(file);
  await plugin.runCommand('open');
  assert.equal(chord(),'C');
  const view=find('.stc-reader');view.scrollTop=122;
  await click('Тональность и вид');
  const panel=find('.stc-options');
  unblock();await tick();
  assert.equal(find('.stc-options'),panel);
  assert.equal(find('.stc-reader'),view);assert.equal(view.scrollTop,122);
  await click('Готово');assert.equal(position(),'2 / 3');
  await click('Выйти');
  await plugin.runCommand('open');
  const closed=modal();
  await click('Выйти');unblock();await tick();
  assert(!modal());
  assert.equal(closed.set.tracks.length,1);
});
