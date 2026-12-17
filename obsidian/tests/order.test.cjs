'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,btn,click}=require('./host.cjs');

const note=source=>'---\nkey: Em\n---\n# Song\n~~~stagecharts\n'+source+'\n~~~\n## Ещё вариант\n~~~chords\nG | C\n~~~\n';
async function open(t,source){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',note(source));
  workspace.show(file);
  await plugin.onload();await plugin.runCommand('open');
  await click('Редактировать');
  const root=plugin.active.contentEl;
  return {file,vault,root,names:()=>root.querySelectorAll('.sc-title').map(el=>el.textContent)};
}

test('reordering moves entire sections, including endings and cues, in a single undoable draft',async t=>{
  const verse='[Куплет] x2 тише\n|: Em | C | 1: D :| 2: G\n!Стоп!';
  const chorus='Припев:\nAm | B7 x3';
  const chart=(a,b)=>'!Вступает бас!\n'+a+'\n\n'+b+'\n[Кода]\nEm';
  const {file,vault,names}=await open(t,chart(verse,chorus));
  await click('Части');
  assert(btn('Переместить вверх · 1 · Куплет').disabled);
  assert(btn('Переместить вниз · 3 · Кода').disabled);
  await click('Переместить вниз · 1 · Куплет');
  await click('Переместить вниз · 2 · Куплет');
  await click('Переместить вверх · 3 · Куплет');
  await click('Готово');
  assert.deepEqual(names(),['Припев','Куплет','Кода']);
  await click('Отменить правку');
  assert.deepEqual(names(),['Куплет','Припев','Кода']);
  await click('Вернуть правку');
  assert.deepEqual(names(),['Припев','Куплет','Кода']);
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note(chart(chorus,verse)));
  assert.equal(vault.writes.length,1);
});

test('only adjacent empty parts can join, swap in one row and split at a chosen arrow',async t=>{
  const prefix='[A]\nD C | G\n',suffix='\n[B]\nF';
  const {root,file,vault}=await open(t,prefix+'[Verse 2]\n[Chorus] x2\n[Intro]'+suffix);
  const links=()=>root.querySelectorAll('.stc-part-join').map(el=>el.getAttribute('aria-label'));
  const chain=()=>root.querySelectorAll('.sc-chain .sc-title').map(el=>el.textContent);
  await click('Части');
  assert.deepEqual(links(),['В одну строку · Verse 2 и Chorus','В одну строку · Chorus и Intro']);
  await click(links()[0]);await click(links()[1]);
  await click('Переместить вверх · 4 · Intro');
  await click('Готово');
  assert.deepEqual(chain(),['Verse 2','Intro','Chorus']);
  await click('Части');await click('Разделить · Intro и Chorus');await click('Готово');
  assert.deepEqual(chain(),['Verse 2','Intro']);
  await click('Отменить правку');
  assert.deepEqual(chain(),['Verse 2','Intro','Chorus']);
  await click('Вернуть правку');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note(prefix+'[Verse 2] -> [Intro]\n[Chorus] x2'+suffix));
});

test('moving a return ahead of its definition warns, and cancel leaves the text buffer unchanged',async t=>{
  const source='[Verse 1]\nG | B7\n[Verse 2]\n[Chorus]';
  const {root,vault}=await open(t,source);
  await click('Текст');await click('Части');
  const warning=()=>root.querySelector('.stc-part-error').textContent;
  await click('Переместить вверх · 2 · Verse 2');
  assert.match(warning(),/повтор.*Verse 2/);
  await click('Переместить вниз · 1 · Verse 2');
  assert.equal(warning(),'');
  await click('В одну строку');
  await click('Отмена');
  assert.equal(root.querySelector('.stce-input').value,source);
  assert(btn('Отменить правку').disabled);
  await click('Сохранить');assert.equal(vault.writes.length,0);
});

test('moving music across a whole chain leaves the chain together',async t=>{
  const chain='[VERSE 2] -> [CHORUS] -> [INTRO]';
  const {root,file}=await open(t,chain+'\n[Bridge]\nD C | G');
  await click('Части');
  for(const n of [4,3,2]) await click('Переместить вверх · '+n+' · Bridge');
  await click('Готово');
  assert.equal(root.querySelectorAll('.sc-chain .sc-title').length,3);
  assert.equal(root.querySelector('.sc-part .sc-title').textContent,'Bridge');
  await click('Сохранить');
  assert.equal(file.text,note('[Bridge]\nD C | G\n'+chain));
});
