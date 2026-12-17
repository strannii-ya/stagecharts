'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,click}=require('./host.cjs');

const source='[Куплет]\nEm | C | G | D\nAm C | B7\n[Припев]\nF | C\nG | Am';
const root=()=>modals.at(-1).contentEl;
const score=parent=>root().querySelector(parent+' .sc-score');
const paper=()=>score('.stc-paper');
const preview=()=>score('.stc-spacing-preview');
async function open(t,data={}){
  const p=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{p.unload();document.body.replaceChildren();});
  p.saved.push(data);
  const file=p.app.vault.add('Song.md','~~~stagecharts\n'+source+'\n~~~');
  p.app.workspace.show(file);
  await p.onload();await p.runCommand('open');
  return p;
}
function slider(){
  const controls=root().querySelectorAll('input').filter(el=>(el.type||el.getAttribute('type'))==='range');
  assert.equal(controls.length,1);
  const el=controls[0];
  assert.equal(el.getAttribute('aria-label'),'Прозрачность линий');
  assert.deepEqual(['min','max','step'].map(k=>String(el[k]??el.getAttribute(k))),['0','100','1']);
  return el;
}
function checkLines(el,value){
  assert.equal(el.getAttribute('data-stc-lines'),value===100?null:'on');
  if(value!==100){
    const opacity=parseFloat(el.style.getPropertyValue('--stc-line-opacity'));
    assert.ok(Math.abs(opacity-(100-value)/100)<1e-6);
  }
}
function slide(value){
  const page=paper(), sample=preview(), control=slider();
  control.value=String(value);control.oninput();
  assert.equal(paper(),page);assert.equal(preview(),sample);
  checkLines(page,value);checkLines(sample,value);
}

test('one live transparency slider updates both charts in place without changing colors or spacing',async t=>{
  const p=await open(t,{partColors:{verse:'mint'},rowGap:0});
  await click('Тональность и вид');
  assert.equal(Number(slider().value),100);
  assert.notEqual(modals.at(-1).arrow({target:slider()},1),false);
  checkLines(paper(),100);checkLines(preview(),100);
  const labels=root().querySelectorAll('button').map(b=>b.getAttribute('aria-label')||'');
  assert.ok(!labels.some(label=>label==='Линии между строками'||label.startsWith('Цвет линии · ')));
  for(const value of [0,1,99,100,63]) slide(value);
  assert.equal(p.saved.length,1,'dragging does not write settings on each step');
  for(const theme of ['Тёмная','Светлая']){
    await click(theme);
    assert.equal(Number(slider().value),63);
    checkLines(paper(),63);checkLines(preview(),63);
    assert.equal(paper().style.getPropertyValue('--sc-row-gap'),'0px');
    assert.deepEqual(paper().querySelectorAll('.sc-part').map(part=>part.getAttribute('data-stc-color')),['mint','rose']);
  }
  await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).rowLineTransparency,63);
  assert.deepEqual(p.saved.at(-1).partColors,{verse:'mint'});
  assert.equal(p.app.vault.writes.length,0);
});

test('automatic theme migration, valid zero and corrupted line settings',()=>{
  const {lineTransparency}=require('../appearance');
  const old={theme:'auto',rowLines:true,rowLineColor:'light'};
  assert.ok(lineTransparency(old,false)>lineTransparency(old,true));
  assert.equal(lineTransparency({...old,rowLineTransparency:0},false),0);
  for(const [rowLineTransparency,expected] of [[-5,0],[120,100],[64.1,64],[null,100],['10',100]]){
    assert.equal(lineTransparency({rowLineTransparency},false),expected);
  }
});

test('saved transparency works in the inline chart, full screen and both editors with section colors off',async t=>{
  const p=await open(t,{rowLineTransparency:0,colorsEnabled:false});
  const inline=document.body.createDiv();
  await p.fences.stagecharts(source,inline,{sourcePath:'Song.md',addChild(){}});
  checkLines(inline.querySelector('.sc-score'),0);
  checkLines(paper(),0);
  assert.equal(paper().querySelector('.sc-part').getAttribute('data-stc-color'),null);
  await click('Тональность и вид');slide(42);
  await click('Готово');await p.jobs;
  checkLines(inline.querySelector('.sc-score'),42);
  await click('Выйти');await p.runCommand('open');
  checkLines(paper(),42);
  await click('Скрыть управление');
  checkLines(paper(),42);
  await click('Показать управление');
  await click('Редактировать');
  checkLines(score('.be-chart'),42);
  await click('Текст');
  checkLines(score('.stce-preview'),42);
  assert.equal(p.app.vault.writes.length,0);
});

test('legacy line settings migrate once and preserve the relative grays in each theme',async t=>{
  async function migrate(theme,rowLines,rowLineColor){
    const p=await open(t,{theme,rowLines,rowLineColor});
    await click('Тональность и вид');
    const value=Number(slider().value);
    checkLines(paper(),value);checkLines(preview(),value);
    await click('Готово');await p.jobs;
    const saved=p.saved.at(-1);
    assert.equal(saved.rowLineTransparency,value);
    assert.ok(!('rowLines' in saved || 'rowLineColor' in saved));
    await click('Выйти');
    return value;
  }
  for(const theme of ['light','dark']){
    assert.equal(await migrate(theme,false,'contrast'),100);
    assert.equal(await migrate(theme,true,'contrast'),0);
    const light=await migrate(theme,true,'light'),dark=await migrate(theme,true,'dark');
    assert.ok(light>0 && light<100 && dark>0 && dark<100);
    assert.ok(theme==='light'?light>dark:dark>light);
  }
});
