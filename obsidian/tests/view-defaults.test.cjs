'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,btn,click}=require('./host.cjs');

const source='[Куплет] Тише\nEm | C | G | D/F#\nAm C | B7';
const standard={size:25,textSize:14,titleSize:14,rowGap:3,chordFont:'menlo',
  rowLineTransparency:93,colorsEnabled:true,chordAlign:'left',cols:4};
const root=()=>modals.at(-1).contentEl;
const find=selector=>root().querySelector(selector);
const sheet=()=>find('.stc-paper .sc-score');
async function open(t,saved){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  if(saved) plugin.saved.push(saved);
  const file=plugin.app.vault.add('Song.md','---\nkey: Em\n---\n~~~stagecharts\n'+source+'\n~~~');
  plugin.app.workspace.show(file);
  await plugin.onload();
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts(source,inline,{sourcePath:file.path,addChild(){}});
  await plugin.runCommand('open');
  t.after(()=>{
    plugin.unload();document.body.replaceChildren();
    assert.equal(plugin.app.vault.writes.length,0);
  });
  return {plugin,inline};
}
function verify(sheet,prefs=standard){
  const css=name=>sheet.style.getPropertyValue(name);
  assert.equal(css('--sc-fs'),prefs.size+'px');
  assert.equal(css('--sc-text-size'),prefs.textSize+'px');
  assert.equal(css('--sc-title-size'),prefs.titleSize+'px');
  assert.equal(css('--sc-row-gap'),prefs.rowGap+'px');
  assert.equal(sheet.getAttribute('data-stc-font'),prefs.chordFont);
  assert.equal(sheet.getAttribute('data-stc-align'),prefs.chordAlign);
  assert.equal(sheet.querySelector('.sc-row').style.getPropertyValue('--sc-n'),String(prefs.cols));
  assert.equal(sheet.hasAttribute('data-stc-monochrome'),!prefs.colorsEnabled);
  if(prefs.rowLineTransparency===100) assert(!sheet.hasAttribute('data-stc-lines'));
  else assert.equal(css('--stc-line-opacity'),String((100-prefs.rowLineTransparency)/100));
}
function checkControls(){
  assert.deepEqual(root().querySelectorAll('.stc-type-option .stc-value').map(el=>el.textContent),
    ['14 px','14 px','25 px','3 px']);
  assert.equal(find('.stc-chord-font').value,'menlo');
  assert.equal(find('.stc-line-slider').value,'93');
  assert.equal(find('.stc-line-value').textContent,'93%');
  assert.equal(btn('Раскраска частей').getAttribute('aria-checked'),'true');
  for(const name of ['Слева','4']) assert.equal(btn(name).getAttribute('aria-pressed'),'true');
}

test('standard view matches the phone settings in the reader, inline, preview, fullscreen and both editors',async t=>{
  const {plugin,inline}=await open(t);
  verify(sheet());verify(inline.querySelector('.sc-score'));
  assert.equal(root().dataset.theme,'auto');
  assert.equal(sheet().querySelector('.sc-part').getAttribute('data-stc-color'),'sky');
  assert.equal(plugin.saved.length,0);
  await click('Тональность и вид');checkControls();verify(find('.stc-spacing-preview .sc-score'));
  await click('Готово');await click('Скрыть управление');verify(sheet());
  await click('Показать управление');await click('Редактировать');
  verify(find('.be-chart .sc-score'));await click('Текст');verify(find('.stce-preview .sc-score'));
});

test('upgrading preserves preferences and the standard-view action leaves keys, theme and palette intact',async t=>{
  const saved={size:32,textSize:22,titleSize:23,rowGap:0,chordFont:'system',rowLineTransparency:100,
    colorsEnabled:false,chordAlign:'center',cols:6,theme:'dark',partColors:{verse:'mint'}};
  const {plugin,inline}=await open(t,saved);
  verify(sheet(),saved);verify(inline.querySelector('.sc-score'),saved);
  await click('Тональность и вид');await click('Выше на полтона');await click('Развернуть');
  await click('Вернуть стандартный вид');
  checkControls();verify(sheet());verify(find('.stc-spacing-preview .sc-score'));
  for(const name of ['Тёмная','Развернуть']) assert.equal(btn(name).getAttribute('aria-pressed'),'true');
  assert.equal(sheet().querySelector('.sc-chord').textContent,'Fm');
  assert.equal(sheet().querySelector('.sc-part').getAttribute('data-stc-color'),'mint');
  assert.equal(plugin.saved.length,1);
  await click('Готово');await plugin.jobs;
  const data=plugin.saved.at(-1);
  for(const [k,v] of Object.entries(standard)) assert.equal(data[k],v,k);
  assert.equal(data.theme,'dark');
  assert.deepEqual(data.partColors,saved.partColors);
  assert.deepEqual(Object.values(data.shifts),[1]);
  verify(inline.querySelector('.sc-score'));
  await click('Выйти');await plugin.runCommand('open');verify(sheet());
});
