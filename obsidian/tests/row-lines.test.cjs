'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,btn,click}=require('./host.cjs');

const source='[Куплет]\nEm | C | G | D\nAm C | B7\n[Припев]\nF | C\nG | Am';
const toggle='Линии между строками';
const score=parent=>modals.at(-1).contentEl.querySelector(parent+' .sc-score');
const lines=el=>el.getAttribute('data-stc-lines');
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

test('row lines default off and preview independently of section colors and spacing',async t=>{
  const p=await open(t,{partColors:{verse:'mint'},rowGap:0});
  const check=color=>{
    assert.equal(btn(toggle).getAttribute('aria-checked'),String(!!color));
    assert.equal(lines(preview()),color);
    assert.equal(lines(paper()),color);
    assert.equal(paper().style.getPropertyValue('--sc-row-gap'),'0px');
    assert.deepEqual(paper().querySelectorAll('.sc-part').map(part=>part.getAttribute('data-stc-color')),['mint','rose']);
  };
  await click('Тональность и вид');
  assert.equal(btn(toggle).getAttribute('role'),'switch');
  check(null);
  await click(toggle);check('light');
  const palette=()=>modals.at(-1).contentEl.querySelectorAll('button')
    .filter(b=>b.getAttribute('aria-label')?.startsWith('Цвет линии · '));
  assert.equal(palette().length,3);
  assert.equal(btn('Цвет линии · Светло-серый').getAttribute('aria-pressed'),'true');
  for(const [color,label] of [['dark','Тёмно-серый'],['light','Светло-серый'],['contrast','Чёрный / белый']]){
    const choice='Цвет линии · '+label;
    await click(choice);
    for(const theme of ['Светлая','Тёмная']){
      await click(theme);check(color);
      assert.deepEqual(palette().filter(b=>b.getAttribute('aria-pressed')==='true'),[btn(choice)]);
    }
  }
  await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).rowLines,true);
  assert.equal(p.saved.at(-1).rowLineColor,'contrast');
  assert.deepEqual(p.saved.at(-1).partColors,{verse:'mint'});
  assert.equal(p.app.vault.writes.length,0);
});

test('saved row lines work without section colors and remember their shade while disabled',async t=>{
  const p=await open(t,{rowLines:true,rowLineColor:'dark',colorsEnabled:false});
  const inline=document.body.createDiv();
  await p.fences.stagecharts(source,inline,{sourcePath:'Song.md',addChild(){}});
  assert.equal(lines(inline.querySelector('.sc-score')),'dark');
  assert.equal(lines(paper()),'dark');
  assert.equal(paper().querySelector('.sc-part').getAttribute('data-stc-color'),null);
  await click('Скрыть управление');
  assert.equal(lines(paper()),'dark');
  await click('Показать управление');
  await click('Тональность и вид');await click(toggle);
  assert.equal(lines(preview()),null);
  assert.equal(lines(paper()),null);
  await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).rowLines,false);
  assert.equal(p.saved.at(-1).rowLineColor,'dark');
  assert.equal(lines(inline.querySelector('.sc-score')),null);
  await click('Выйти');await p.runCommand('open');
  assert.equal(lines(paper()),null);
  await click('Тональность и вид');await click(toggle);
  assert.equal(lines(preview()),'dark');
  assert.equal(btn('Цвет линии · Тёмно-серый').getAttribute('aria-pressed'),'true');
  await click('Готово');await p.jobs;
  await click('Редактировать');
  assert.equal(lines(score('.be-chart')),'dark');
  await click('Текст');
  assert.equal(lines(score('.stce-preview')),'dark');
  assert.equal(p.app.vault.writes.length,0);
});

test('an unknown saved line color falls back to light gray',async t=>{
  const p=await open(t,{rowLines:true,rowLineColor:'rose'});
  assert.equal(lines(paper()),'light');
  await click('Тональность и вид');
  assert.equal(lines(preview()),'light');
  assert.equal(btn('Цвет линии · Светло-серый').getAttribute('aria-pressed'),'true');
  await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).rowLineColor,'light');
});
