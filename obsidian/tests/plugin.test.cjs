'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadPlugin,modals,notices,obsidian,window,document,btn,click,tick,buttons,shown}=require('./host.cjs');
const demo=String.raw`---
title: "Demo Alpha"
key: Em
another: unchanged
---
[[note]]
~~~chords
[Verse] x2
Em | C x3
1: G | D/F#
2: Am | B7
[Chorus]
|: C | Am :| G | D
!Стоп!
~~~
Audio ![[local.mp3]]
`;
const chord2='---\nkey: G\n---\n~~~stagecharts\n[Bridge]\nG | D\n~~~\n';
const set='1. [[Songs/01 Demo|Opening]]\n2. [[Songs/02 Bridge]]\n3. [[Songs/01 Demo|Encore]]\n';
const top=()=>modals.at(-1)?.contentEl;
const $=s=>top()?.querySelector(s);
const $$=s=>top()?.querySelectorAll(s)||[];
const first=()=>$('.sc-bar .sc-chord')?.textContent;
const checkButtons=()=>JSON.stringify(buttons());
const wait=async(steps=4)=>{for(let i=0;i<steps;i++)await tick()};
const source=path.resolve(__dirname,'../..');
const load=(name,resolve)=>{const m={exports:{}};new Function('module','require',fs.readFileSync(path.join(source,name),'utf8'))(m,resolve);return m.exports};
function standalone(){
  const core={};
  for(const file of ['score.js','bars.js'])new Function('globalThis',fs.readFileSync(path.join(source,file),'utf8').replaceAll('window.scrollBy(0,','chart.scrollBy(0,'))(core);
  const api=load('obsidian/editor.js',name=>name==='obsidian'?obsidian:core);
  return {...api,...core};
}
function clean(){
  for(const modal of [...modals].reverse())obsidian.Modal.prototype.close.call(modal);
  document.body.replaceChildren();
  notices.length=0;
  document.activeElement=document.body;
}
test.afterEach(()=>{clean()});
test('standalone editor: bar replacement, undo/redo, visual/text switches, key picker and callback',async()=>{
  const {mountEditor}=standalone();
  const source='[Verse]\nEm | C | D/F# | %';
  let saved;const modal=new obsidian.Modal({});modal.open();
  const ui=mountEditor(top(),{title:'Alpha',source,key:'Em',onSave:(...a)=>saved=a,onCancel:()=>modal.close()});
  assert.equal(first(),'Em');
  await click('Такт Em');
  await click('B',$('.be-keys'));await click('m',$('.be-keys'));
  assert.equal(first(),'Bm');
  await click('Текст');
  assert.equal($('textarea').value,source.replace('Em','Bm'));
  await click('Отменить правку');
  assert.equal($('textarea').value,source.replace('Em','B'));
  await click('Вернуть правку');
  assert.equal($('textarea').value,source.replace('Em','Bm'));
  $('select').value='Bm';$('select').dispatchEvent({type:'change'});
  await click('Такты');await click('Сохранить');
  assert.deepEqual(saved,[source.replace('Em','Bm'),'Bm']);
  ui.cancel();assert(shown($('.stce-overlay')));await click('Продолжить правку');assert(!shown($('.stce-overlay')));
  ui.cancel();await click('Не сохранять');assert(!top());
});
test('standalone editor: repeat selection and bar counts',async()=>{
  const {mountEditor,Score}=standalone();
  const source='[Chorus]\nAm | C | D/F# | G\nF | C\nG | D';
  let saved;new obsidian.Modal({}).open();
  mountEditor(top(),{title:'Beta',source,key:'Am',onSave:s=>saved=s,onCancel:()=>{}});
  await click('Такт Am');await click('Реприза');await click($$('.sc-bar')[3]);await click('Поставить');
  await click('Сохранить');
  assert.deepEqual(Score.expand(saved),['Am','C','D/F#','G','Am','C','D/F#','G','F','C','G','D']);
});
const full=(process.argv.includes('--editor')?test.skip:test);
async function fixture(name,mode='preview',line=0,extra=''){
  const p=loadPlugin(process.env.PLUGIN_DIR);const {vault,workspace}=p.app;
  const a=vault.add('Songs/01 Demo.md',demo+extra), b=vault.add('Songs/02 Bridge.md',chord2), s=vault.add('Set.md',set), alt=vault.add('Other.md',set), empty=vault.add('Draft.md','Intro\n');
  const file={a,b,s,alt,empty}[name];const view=workspace.show(file,mode,line);
  await p.onload();await wait();
  return {p,vault,workspace,file,a,b,s,alt,empty,view};
}
async function ribbon(p){
  assert(p.ribbons.length>0);await p.ribbons[0].cb({target:document.body});await wait();
  assert(top(),'No modal. Notices '+JSON.stringify(notices));if(process.env.DEBUG_QA)console.log('after ribbon',top().textContent.slice(0,150),buttons());
}
full('stage, folder and editor launch with the read-only Modal.doc in Obsidian',async()=>{
  const {p}=await fixture('a');
  for(const name of ['open','folder','edit']){
    await p.runCommand(name);
    assert.deepEqual(notices,[]);
    const modal=modals.at(-1);
    assert.equal(modal.doc,modal.contentEl.ownerDocument);
    assert(!Object.hasOwn(modal,'doc'));
    assert(name==='edit'?$('.stc-editor'):$('.stc-stage'));
    modal.close();
    assert.equal(modals.length,0);
  }
  p.unload();
});
full('plugin load: only Obsidian import, no global leaks, commands and independent stagecharts fence',async()=>{
  const {p}=await fixture('a');
  assert.equal(global.Score,undefined);assert.equal(global.BarEditor,undefined);
  assert(p.commands.open&&p.commands.edit,JSON.stringify(Object.keys(p.commands)));
  assert(!p.fences.chords);assert(p.fences.stagecharts);
  const el=document.body.createDiv();
  await p.fences.stagecharts('Em | C',el,{sourcePath:'Songs/01 Demo.md',getSectionInfo:()=>({lineStart:7}),addChild:()=>{}});
  assert.equal(el.querySelector('.sc-chord').textContent,'Em');p.unload();
});
full('plugin ribbon: read stage, glyphs and close without writing',async()=>{
  const {p,vault}=await fixture('a');
  await ribbon(p);
  assert.equal(first(),'Em');assert($$('.sc-volta').length>=2);assert($$('.sc-start').length>=1);
  assert(top().textContent.includes('Стоп'));
  await click('Выйти');assert.equal(modals.length,0);assert.equal(vault.writes.length,0);p.unload();
});
full('plugin set: ribbon, arrows, key transposition and set-specific state',async()=>{
  const {p,vault,workspace,s,a,alt}=await fixture('s');
  await ribbon(p);assert.equal(first(),'Em',checkButtons());
  await click('Следующая песня');assert.equal(first(),'G');
  await click('Предыдущая песня');assert.equal(first(),'Em');
  await click('Тональность и вид');await click('Выше на полтона');await click('Выше на полтона');
  assert(/F[♯#]m/.test(top().textContent),top().textContent);
  await click('Готово');assert.equal(first(),'F♯m');
  assert.equal(vault.writes.length,0);assert.equal(a.text,demo);assert.equal(s.text,set);
  await click('Выйти');workspace.show(alt);await p.runCommand('open');assert.equal(first(),'Em');
  await click('Выйти');workspace.show(s);await p.runCommand('open');assert.equal(first(),'F♯m');
  p.unload();
});
full('plugin edit command: live editor patch is a single undoable edit and preserves note',async()=>{
  const {p,vault,view}=await fixture('a','source',8);
  await p.runCommand('edit');
  assert.equal(first(),'Em',checkButtons());
  await click('Текст');
  $('textarea').value=$('textarea').value.replace('Em | C','Bm | C');$('textarea').dispatchEvent({type:'input'});
  await click('Сохранить');await wait();
  assert.equal(vault.writes.length,0);assert.equal(view.editor.transactions.length,1);
  assert.equal(view.editor.buffer,demo.replace('Em | C','Bm | C'));p.unload();
});
full('plugin edit inside set: vault patch preserves note and refreshes repeated linked charts',async()=>{
  const {p,vault,a,s}=await fixture('s');
  await p.runCommand('open');await click('Редактировать');
  await click('Такт Em');await click('D',$('.be-keys'));await click('m',$('.be-keys'));
  await click('Сохранить');await wait();
  assert.equal(a.text,demo.replace('Em | C','Dm | C'));assert.equal(s.text,set);assert.equal(vault.writes.length,1);
  assert.equal(first(),'Dm');
  await click('Следующая песня');await click('Следующая песня');assert.equal(first(),'Dm');p.unload();
});
full('stale edit resisted, recovery text preserved, cancel confirms and discards',async()=>{
  const {p,vault,a}=await fixture('a');await p.runCommand('edit');await click('Текст');
  $('textarea').value='Am | D';$('textarea').dispatchEvent({type:'input'});
  a.text+='external change';await click('Сохранить');await wait();
  assert.equal(vault.writes.length,0);assert.equal(a.text,demo+'external change');assert.equal($('textarea').value,'Am | D');
  assert(/изменилась|сохранить/.test($('.stce-error').textContent),$('.stce-error').textContent);
  await click('Закрыть редактор');await click('Не сохранять');assert(!$('.stc-editor'));p.unload();
});
full('new note: append stagecharts with a key, existing text unchanged',async()=>{
  const {p,vault,empty}=await fixture('empty');await p.runCommand('edit');await click('Текст');
  $('textarea').value='Dm | G';$('textarea').dispatchEvent({type:'input'});$('select').value='Dm';$('select').dispatchEvent({type:'change'});
  await click('Сохранить');await wait();assert.equal(vault.writes.length,1);
  assert.equal(empty.text,'---\nkey: "Dm"\n---\n\nIntro\n\n\x60\x60\x60stagecharts\nDm | G\n\x60\x60\x60\n');p.unload();
});
full('left/right keys, scroll and touch navigation, focus mode, queue filter and Enter',async()=>{
  const {p}=await fixture('s');await ribbon(p);
  const modal=modals.at(-1);
  modal.scope.key('ArrowRight');assert.equal(first(),'G');
  modal.scope.key('ArrowLeft');assert.equal(first(),'Em');
  function gesture(dx,dy,scroll=0) {
    const el=$('.stc-reader');
    el.dispatchEvent({type:'touchstart',touches:[{clientX:200,clientY:100}]});
    el.scrollTop+=scroll;
    el.dispatchEvent({type:'touchend',changedTouches:[{clientX:200+dx,clientY:100+dy}]});
  }
  gesture(-102,140);assert.equal(first(),'Em');
  gesture(-102,4,50);assert.equal(first(),'Em');
  gesture(-102,4);assert.equal(first(),'G');
  gesture(98,5);assert.equal(first(),'Em');
  await click('Скрыть управление');assert(!$('.stc-edit-action'));gesture(-85,1);assert.equal(first(),'G');
  modal.close();assert($('.stc-edit-action'));
  await click('Сет-лист');
  assert.equal($$('.stc-entry').filter(shown).length,3);
  $('.stc-filter').value='ENCORE';$('.stc-filter').dispatchEvent({type:'input'});
  assert.equal($$('.stc-entry').filter(shown).length,1);
  $('.stc-filter').dispatchEvent({type:'keydown',key:'Enter'});assert.equal(first(),'Em');assert.equal($('.stc-counter').textContent,'3 / 3');
  assert(btn('Следующая песня').disabled);
  p.unload();assert(!top());
});
full('settings gear stays icon-only and the options panel tracks the transposed key',async()=>{
  const {p}=await fixture('a');await ribbon(p);
  function gear(){
    const button=btn('Тональность и вид');
    assert.equal(button,$('.stc-header .stc-settings'));
    assert.equal(button.dataset.icon,'settings');
    assert.equal(button.textContent,'');
    assert.equal($('.stc-header').textContent,'Demo Alpha');
    return button;
  }
  await click(gear());
  assert.equal($('.stc-options .stc-value').textContent,'Em');
  await click('Выше на полтона');
  assert.equal($('.stc-options .stc-value').textContent,'Fm');
  assert.match($('.stc-options .stc-sample').textContent,/Em.*\+1/);
  await click('Готово');gear();
  await click('Скрыть управление');
  assert(!$('.stc-header .stc-settings'));assert(!$('.stc-header .stc-keytext'));
  assert.equal($('.stc-header .stc-song-title').textContent,'Demo Alpha');
  assert.equal($('.stc-header .stc-counter').textContent,'1/2');
  await click('Показать управление');await click(gear());
  assert.equal($('.stc-options .stc-value').textContent,'Fm');
  p.unload();
});
full('section headings keep the repeat count on the title line and move cues below it',async()=>{
  const {p,a}=await fixture('a');
  a.text=demo.replace('[Verse] x2','[Verse] x2 тише').replace('!Стоп!','!Стоп!\n[Verse] x3 !Вместе!');
  await ribbon(p);
  function check(container){
    for(const [selector,count,text] of [['.sc-part','×2','тише'],['.sc-visit','×3','Вместе']]){
      const [heading,cue]=container.querySelector(selector).children;
      assert(heading.matches('.sc-heading'));
      assert.equal(heading.querySelector('.sc-title').textContent,'Verse');
      assert.equal(heading.querySelector('.sc-repeat').textContent,count);
      assert(!heading.querySelector('.sc-cue'));
      assert(cue.matches('.sc-cue'));assert.equal(cue.textContent,text);
    }
    assert(container.querySelector('.sc-visit .sc-cue').matches('.sc-warning'));
  }
  check($('.stc-paper'));
  await click('Тональность и вид');
  assert($('.stc-spacing-preview .sc-part').children[1].matches('.sc-cue'));
  await click('Готово');await click('Редактировать');check($('.be-chart'));
  await click('Текст');check($('.stce-preview'));
  p.unload();
});
full('stage options: expand repetitions, set columns and font size, reset transposition and persist',async()=>{
  const {p}=await fixture('a');await ribbon(p);
  const n=$$('.sc-bar').length;
  await click('Тональность и вид');
  await click('Выше на полтона');assert.equal(first(),'Fm');
  await click('Сбросить');assert.equal(first(),'Em');
  await click('Тёмная');assert.equal(top().dataset.theme,'dark');
  await click('Развернуть');assert($$('.sc-bar').length>n);
  await click('2');await click('Увеличить аккорды');await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).size,26);assert.equal(p.saved.at(-1).theme,'dark');assert.equal(p.saved.at(-1).cols,2);assert.deepEqual(p.saved.at(-1).shifts,{});
  await click('Выйти');p.unload();
});
full('block selection and preserving other blocks after changes to a secondary arrangement',async()=>{
  const extra='\n## Acoustic\n~~~stagecharts\nF | C\n~~~\n';
  const {p,a}=await fixture('a','preview',0,extra);await ribbon(p);
  assert.equal(first(),'Em');await click('Выбрать блок');await click('Acoustic');
  assert.equal(first(),'F');await click('Редактировать');assert($('select').disabled);
  await click('Текст');$('textarea').value='F | Cmaj7';$('textarea').dispatchEvent({type:'input'});await click('Сохранить');
  assert.equal(a.text,demo+extra.replace('F | C','F | Cmaj7'));
  await click('Выбрать блок');await click('Основная');assert.equal(first(),'Em');p.unload();
});
full('missing links show warnings and remain in the set, then open next valid song',async()=>{
  const {p,s}=await fixture('s');s.text='1. [[Unresolved]]\n'+s.text;
  await p.runCommand('open');assert($('.stc-warning'));assert.equal($$('.stc-entry').length,4);
  await click('Готово');assert($('.stc-empty'));assert(!$('.stc-edit-action'));await click('Следующая песня');
  assert.equal(first(),'Em');p.unload();
});
full('folder command opens ordered tracklist, source action opens correct note',async()=>{
 const {p,workspace,b}=await fixture('a');await p.runCommand('folder');
 assert.equal($('.stc-counter').textContent,'1 / 2');await click('Следующая песня');
 assert.equal(first(),'G');await click('Тональность и вид');await click('Открыть заметку');assert(!top());
 assert.equal(workspace.getActiveFile(),b);p.unload();
});
full('inline stagecharts edit button targets correct block and refuses stale inline copy',async()=>{
 const extra='\n## Acoustic\n~~~stagecharts\nF | C\n~~~\n';
 const {p,a}=await fixture('a','preview',0,extra);
 const el=document.body.createDiv();
 await p.fences.stagecharts('F | C\n',el,{sourcePath:a.path,getSectionInfo:()=>({lineStart:18})});
 await click('Изменить',el);
 assert.equal(first(),'F');await click('Закрыть редактор');assert(!top());
 a.text=demo+extra.replace('F | C','F | D');
 await click('Изменить',el);assert(!top());assert(notices.length);p.unload();
});
full('wake lock requested when available and released on plugin unload',async()=>{
 const navigator=window.navigator;let releases=0,requests=0;
 window.navigator={wakeLock:{async request(mode){assert.equal(mode,'screen');requests++;return {released:false,async release(){releases++}}}}};
 try{
  const {p}=await fixture('a');await ribbon(p);assert.equal(requests,1);
  p.unload();await wait();assert.equal(releases,1);assert(!top());
  document.dispatchEvent({type:'visibilitychange'});await wait();assert.equal(requests,1);
 }finally{window.navigator=navigator}
});

full('direct Reading view buttons work when the ribbon is hidden',async()=>{
  const {p,vault,a}=await fixture('a');
  const list=vault.add('Show — Треклист.md','# Test\n\n'+set);
  const process=(file,lineStart)=>{
    const el=document.body.createDiv();
    const ctx={sourcePath:file.path,getSectionInfo:()=>({text:file.text,lineStart})};
    const original=el.createDiv('original');
    original.textContent='keep this';
    original.appendChild(document.createElement(file.text.includes('~~~')?'pre':'ol'));
    for(let i=0;i<2;i++) for(const processor of p.processors) processor(el,ctx);
    assert.equal(el.querySelector('.original').textContent,'keep this');
    return el;
  };
  const song=process(a,6);
  assert.equal(song.querySelectorAll('.stc-launch').length,1);
  await click('На сцену',song);
  assert.equal(first(),'Em');
  await click('Выйти');
  const setEl=process(list,2);
  assert.equal(setEl.querySelectorAll('.stc-launch').length,1);
  assert.equal(process(list,3).querySelector('.stc-launch'),null);
  await click('Играть сет',setEl);
  assert.equal($('.stc-counter').textContent,'1 / 3');
  await click('Следующая песня');
  assert.equal(first(),'G');
  await click('Выйти');
  assert.equal(process(vault.add('References.md',set),0).querySelector('.stc-launch'),null);
  assert.equal(process(vault.add('Charts.md',chord2),3).querySelector('.stc-launch'),null);
  assert.equal(vault.writes.length,0);
  p.unload();
});
