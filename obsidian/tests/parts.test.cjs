'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {loadPlugin,modals,document,btn,click,notices,tick}=require('./host.cjs');

const demo='[Куплет] x2 тише\nEm | C | D | G\n[Припев]\n|: C | G :| Am | F\n[Куплет]';
const note=source=>'# Песня\n~~~chords\n'+source+'\n~~~\nПосле песни\n';
const modal=()=>modals.at(-1);
const root=()=>modal().contentEl;
const get=selector=>root().querySelector(selector);
const all=selector=>root().querySelectorAll(selector);
const shades=()=>all('.sc-part,.sc-visit').map(block=>block.getAttribute('data-stc-color'));
const names=()=>all('.sc-title').map(title=>title.textContent);
const input=name=>all('.stc-parts input').find(el=>el.getAttribute('aria-label')===name);
const pressed=label=>btn(label).getAttribute('aria-pressed')==='true';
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

test('Parts button opens the list and edits the right heading, count, cue, color and its shorthand return',async()=>{
  const {file,plugin,vault}=await start();
  await click('Редактировать');
  assert.equal(all('.stc-part-pencil').length,3);
  await click('Части');await click('Изменить часть 1 · Куплет');
  assert.equal(input('Название части').value,'Куплет');
  assert.equal(input('Пометка').value,'тише');
  assert.equal(input('Число проходов части').value,'2');
  assert(pressed('Голубой'));
  type(input('Название части'),'Бридж');
  assert(pressed('Персиковый'));
  type(input('Пометка'),'играть вместе');
  await click('Больше проходов части');
  await click('Фисташковый');
  await click('Применить');
  assert.equal(get('.stc-parts'),null);
  assert.deepEqual(names(),['Бридж','Припев','Бридж']);
  assert.deepEqual(shades(),['leaf','rose','peach']);
  assert.equal(file.text,note(demo));
  assert.equal(plugin.saved.length,1);
  await click('Отменить правку');
  assert.deepEqual(shades(),['sky','rose','sky']);
  await click('Вернуть правку');
  assert.deepEqual(shades(),['leaf','rose','peach']);
  await click('Сохранить');await plugin.jobs;
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,note(demo.replaceAll('Куплет','Бридж').replace('x2 тише','x3 играть вместе')));
  assert.deepEqual(shades(),['leaf','rose','peach']);
  assert.deepEqual(Object.values(plugin.saved.at(-1).sectionColors),['leaf']);
});

test('editing color alone is local until save and does not write the Markdown note',async()=>{
  const {plugin,vault,file}=await start();
  await click('Редактировать');
  all('.sc-title')[2].click();
  await click('Сиреневый');await click('Применить');
  assert.deepEqual(shades(),['sky','rose','lilac']);
  await click('Закрыть редактор');await click('Не сохранять');
  assert.deepEqual(shades(),['sky','rose','sky']);
  assert.equal(plugin.saved.length,1);
  await click('Редактировать');await click('Текст');await click('Части');
  await click('Изменить часть 3 · Куплет');
  await click('Сиреневый');await click('Применить');await click('Сохранить');await plugin.jobs;
  assert.equal(vault.writes.length,0); assert.equal(file.text,note(demo));
  const prefs=plugin.saved.at(-1);plugin.unload();notices.length=0;
  const next=await start(demo,prefs);
  assert.deepEqual(shades(),['sky','rose','lilac']);
  await click('Редактировать');all('.sc-title')[2].click();
  await click('Как во всех песнях');await click('Применить');await click('Сохранить');
  assert.deepEqual(shades(),['sky','rose','sky']);
  assert.equal(next.vault.writes.length,0);
});

test('quick color menu can enter the same form, per-occurrence choices survive a linked rename',async()=>{
  const {file,plugin}=await start();
  all('.sc-title')[2].click();await click('Мятный');await click('Готово');
  all('.sc-title')[0].click();await click('Изменить часть');
  assert.equal(input('Название части').value,'Куплет');
  type(input('Название части'),'Интерлюдия');await click('Применить');
  assert.deepEqual(shades(),['leaf','rose','mint']);
  await click('Сохранить');await plugin.jobs;
  assert.equal(file.text,note(demo.replaceAll('Куплет','Интерлюдия')));
  assert.deepEqual(shades(),['leaf','rose','mint']);
  assert.deepEqual(Object.keys(plugin.saved.at(-1).sectionColors),
    [JSON.stringify(['Song.md',0,'интерлюдия',2])]);
});

test('disabled colors still allow heading edits, with validation, Escape and safe save failure',async()=>{
  const {plugin,file,vault}=await start(demo,{colorsEnabled:false});
  assert.equal(get('.sc-title').getAttribute('role'),null);
  await click('Редактировать');get('.sc-title').click();
  type(input('Название части'),'[Куплет]');await click('Применить');
  assert.match(get('.stc-part-error').textContent,/скобок/);
  modal().close();assert(get('.stc-editor'));assert(!get('.stc-parts'));
  get('.sc-title').dispatchEvent({type:'keydown',key:'Enter'});
  type(input('Название части'),'Вступление');await click('Сиреневый');
  await click('Применить');file.text+='изменено';
  await click('Сохранить');await tick();await plugin.jobs;
  assert.match(get('.stce-error').textContent,/изменилась/);
  assert.equal(vault.writes.length,0);assert.equal(plugin.saved.length,1);
  assert.equal(plugin.data.sectionColors,undefined);
});

test('a chart without sections can acquire its first heading without losing any measures',async()=>{
  const {file}=await start('Am | C\nG | F');
  await click('Редактировать');await click('Части');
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
  await click('Отмена');await click('Части');await click('Изменить часть 2 · Последний припев');
  type(input('Название части'),'Кода');await click('Розовый');await click('Применить');await click('Сохранить');
  assert.equal(file.text,note(source.replace('Последний припев','Кода')));
  assert.deepEqual(shades(),['sky','rose']);
});
