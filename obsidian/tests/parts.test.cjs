'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {loadPlugin,modals,document,click,notices,tick}=require('./host.cjs');

const demo='[Куплет] x2 тише\nEm | C | D | G\n[Припев]\n|: C | G :| Am | F\n[Куплет]';
const note=source=>'# Песня\n~~~chords\n'+source+'\n~~~\nПосле песни\n';
const modal=()=>modals.at(-1);
const root=()=>modal().contentEl;
const get=selector=>root().querySelector(selector);
const all=selector=>root().querySelectorAll(selector);
const shades=()=>all('.sc-part,.sc-visit').map(block=>block.getAttribute('data-stc-color'));
const names=()=>all('.sc-title').map(title=>title.textContent);
const input=name=>all('.stc-parts input').find(el=>el.getAttribute('aria-label')===name);
const listShades=()=>all('.stc-parts .stc-color-row').map(row=>row.getAttribute('data-stc-color'));
function type(el,text){el.value=text;el.dispatchEvent({type:'input'});}
async function start(source=demo,prefs={}){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  plugin.saved.push(prefs);
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',note(source));workspace.show(file);
  await plugin.onload();await plugin.runCommand('open');
  assert.deepEqual(notices,[]);
  return {file,plugin,vault};
}
test.afterEach(()=>{
  if(modal()) modal().plugin.unload();
  document.body.replaceChildren();notices.length=0;
});

test('Form edits the heading, count and cue and recolors the linked return on undo and redo',async()=>{
  const {file,plugin,vault}=await start();
  await click('Редактировать');
  assert.equal(all('.stc-part-pencil').length,3);
  await click('Форма');
  assert.equal(get('.stc-parts .stc-panel-h').textContent,'Форма');
  assert.deepEqual(listShades(),['sky','rose','sky']);
  assert.equal(get('.stc-color-name'),null);
  await click('Изменить часть 1 · Куплет');
  assert.equal(input('Название части').value,'Куплет');
  assert.equal(input('Пометка').value,'тише');
  assert.equal(input('Число проходов части').value,'2');
  assert.equal(get('.stc-color-grid'),null);
  assert.equal(get('.stc-part-reset'),null);
  type(input('Название части'),'Бридж');
  type(input('Пометка'),'играть вместе');
  await click('Больше проходов части');
  await click('Применить');
  assert.equal(get('.stc-parts'),null);
  assert.deepEqual(names(),['Бридж','Припев','Бридж']);
  assert.deepEqual(shades(),['peach','rose','peach']);
  assert.equal(file.text,note(demo));
  assert.equal(plugin.saved.length,1);
  await click('Отменить правку');
  assert.deepEqual(shades(),['sky','rose','sky']);
  await click('Вернуть правку');
  assert.deepEqual(shades(),['peach','rose','peach']);
  await click('Сохранить');await plugin.jobs;
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,note(demo.replaceAll('Куплет','Бридж').replace('x2 тише','x3 играть вместе')));
  assert.deepEqual(shades(),['peach','rose','peach']);
  assert.equal(plugin.saved.length,1);
  assert.equal(plugin.data.sectionColors,undefined);
});

test('automatic colors follow the local editor draft and leave a discarded or unchanged note intact',async()=>{
  const {plugin,vault,file}=await start(demo,{partColors:{verse:'mint'}});
  await click('Редактировать');
  all('.sc-title')[2].click();
  type(input('Название части'),'Сигнал');await click('Применить');
  assert.deepEqual(shades(),['mint','rose',null]);
  await click('Форма');
  assert.deepEqual(listShades(),['mint','rose',null]);
  await click('Закрыть');
  await click('Закрыть редактор');await click('Не сохранять');
  assert.deepEqual(shades(),['mint','rose','mint']);
  assert.equal(plugin.saved.length,1);
  await click('Редактировать');await click('Текст');
  type(get('.stce-input'),demo.replace('Припев','Solo'));
  assert.deepEqual(shades(),['mint','sand','mint']);
  await click('Отменить правку');
  assert.deepEqual(shades(),['mint','rose','mint']);
  await click('Форма');
  await click('Изменить часть 3 · Куплет');
  await click('Применить');await click('Сохранить');await plugin.jobs;
  assert.equal(vault.writes.length,0); assert.equal(file.text,note(demo));
  assert.equal(plugin.saved.length,1);
});

test('tapping a heading opens its form directly and old per-song colors are ignored and preserved',async()=>{
  const id=JSON.stringify(['Song.md',0,'куплет',2]);
  const {file,plugin}=await start(demo,{sectionColors:{[id]:'mint'}});
  assert.deepEqual(shades(),['sky','rose','sky']);
  all('.sc-title')[0].click();
  assert.equal(input('Название части').value,'Куплет');
  assert.equal(input('Пометка').value,'тише');
  assert.equal(get('.stc-color-grid'),null);
  assert.deepEqual(shades(),['sky','rose','sky']);
  type(input('Название части'),'Интерлюдия');await click('Применить');
  assert.deepEqual(shades(),['leaf','rose','leaf']);
  await click('Сохранить');await plugin.jobs;
  const updated=demo.replaceAll('Куплет','Интерлюдия');
  assert.equal(file.text,note(updated));
  assert.deepEqual(shades(),['leaf','rose','leaf']);
  assert.deepEqual(plugin.data.sectionColors,{[id]:'mint'});
  assert.equal(plugin.saved.length,1);
  plugin.unload();notices.length=0;
  await start(updated,plugin.saved.at(-1));
  assert.deepEqual(shades(),['leaf','rose','leaf']);
});

test('disabled colors still allow heading edits, with validation, Escape and safe save failure',async()=>{
  const {plugin,file,vault}=await start(demo,{colorsEnabled:false});
  assert.deepEqual(shades(),[null,null,null]);
  get('.sc-title').click();
  type(input('Название части'),'[Куплет]');await click('Применить');
  assert.match(get('.stc-part-error').textContent,/скобок/);
  modal().close();assert(get('.stc-editor'));assert(!get('.stc-parts'));
  await click('Форма');assert.deepEqual(listShades(),[null,null,null]);
  await click('Закрыть');
  get('.sc-title').dispatchEvent({type:'keydown',key:'Enter'});
  type(input('Название части'),'Вступление');await click('Применить');
  assert.deepEqual(shades(),[null,null,null]);
  file.text+='изменено';
  await click('Сохранить');await tick();await plugin.jobs;
  assert.match(get('.stce-error').textContent,/изменилась/);
  assert.equal(vault.writes.length,0);assert.equal(plugin.saved.length,1);
  assert.equal(plugin.data.sectionColors,undefined);
});

test('a chart without sections can acquire its first heading without losing any measures',async()=>{
  const {file}=await start('Am | C\nG | F');
  await click('Редактировать');await click('Форма');
  type(input('Название части'),'INTRO');await click('Применить');
  assert.deepEqual(names(),['INTRO']);assert.deepEqual(shades(),['mint']);
  await click('Сохранить');assert.equal(file.text,note('[INTRO]\nAm | C\nG | F'));
});

test('older plain labels are selectable, keep the old style and stop cross-section repeats',async()=>{
  const source='Куплет:\nEm | G\nПоследний припев:\nD | B7';
  const {file}=await start(source);
  assert.deepEqual(shades(),['sky','rose']);
  await click('Редактировать');
  await click('Такт Em');await click('Реприза');await click('Такт D');
  assert.match(get('.be-error').textContent,/одной части/);
  await click('Отмена');await click('Форма');await click('Изменить часть 2 · Последний припев');
  type(input('Название части'),'Кода');await click('Применить');await click('Сохранить');
  assert.equal(file.text,note(source.replace('Последний припев','Кода')));
  assert.deepEqual(shades(),['sky','mist']);
});
