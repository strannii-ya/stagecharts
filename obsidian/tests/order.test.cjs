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
  await click('Форма');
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

test('link icons join empty neighbours, a single pair of arrows moves the whole chain, inner links split it',async t=>{
  const prefix='[A]\nD C | G\n',suffix='\n[B]\nF';
  const {root,file,vault}=await open(t,prefix+'[Verse 2]\n[Chorus] x2\n[Intro]'+suffix);
  const rows=()=>root.querySelectorAll('.stc-part-row');
  const links=()=>root.querySelectorAll('.stc-part-join');
  const chain=()=>root.querySelectorAll('.sc-chain .sc-title').map(el=>el.textContent);
  await click('Форма');
  assert.equal(rows().length,5);
  assert.deepEqual(links().map(el=>el.getAttribute('aria-label')),['В одну строку · Verse 2 и Chorus','В одну строку · Chorus и Intro']);
  for(const [i,link] of links().entries()){
    const row=rows()[i+1];
    assert.equal(row.children[1],link);
    assert.equal(link.textContent,'');
    assert.equal(link.dataset.icon,'link');
    assert.deepEqual(row.children.slice(-2).map(el=>el.dataset.icon),['arrow-up','arrow-down']);
  }
  await click(links()[0]);
  assert.equal(rows().length,4);
  const pair=rows()[1].querySelector('.stc-part-chain');
  assert.equal(pair.children[1],links()[0]);
  assert.equal(links()[0].getAttribute('aria-pressed'),'true');
  assert.equal(links()[0].textContent,'');
  assert.equal(links()[0].dataset.icon,'link-2');
  assert.equal(links()[1].parentElement,rows()[1]);
  await click(links()[1]);
  assert.equal(rows().length,3);
  assert.equal(rows()[1].querySelectorAll('.stc-part-move').length,2);
  assert.deepEqual(rows()[1].querySelectorAll('.stc-color-row').map(el=>el.getAttribute('data-stc-color')),['sky','rose','mint']);
  assert.deepEqual(rows()[1].querySelectorAll('.stc-color-label').map(el=>el.textContent),['Verse 2','Chorus ×2','Intro']);
  await click('Переместить вниз · 2 · Verse 2 → Chorus → Intro');
  assert(btn('Переместить вниз · 3 · Verse 2 → Chorus → Intro').disabled);
  await click('Готово');
  assert.deepEqual(chain(),['Verse 2','Chorus','Intro']);
  await click('Форма');await click('Разделить · Chorus и Intro');
  assert.equal(rows().length,4);
  assert.equal(rows()[2].querySelectorAll('.stc-color-row').length,2);
  assert.equal(rows()[3].querySelectorAll('.stc-color-row').length,1);
  await click('Готово');
  assert.deepEqual(chain(),['Verse 2','Chorus']);
  await click('Отменить правку');
  assert.deepEqual(chain(),['Verse 2','Chorus','Intro']);
  await click('Вернуть правку');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note(prefix+suffix.trim()+'\n[Verse 2] -> [Chorus] x2\n[Intro]'));
});

test('two existing chains merge, split in the middle and swap rows without losing individual edits',async t=>{
  const {root,file}=await open(t,'[Verse] -> [Bridge]\n[Intro] -> [Chorus]');
  await click('Форма');
  await click('В одну строку · Bridge и Intro');
  assert.equal(root.querySelectorAll('.stc-part-row').length,1);
  assert.equal(root.querySelectorAll('.stc-part-chain .stc-part-join').length,3);
  assert(root.querySelectorAll('.stc-part-move').every(el=>el.disabled));
  await click('Разделить · Bridge и Intro');
  await click('Переместить вверх · 3 · Intro → Chorus');
  await click('Изменить часть 2 · Chorus');
  const field=root.querySelectorAll('.stc-part-field input').find(el=>el.getAttribute('aria-label')==='Название части');
  assert.equal(field.value,'Chorus');
  field.value='Chorus 2';
  await click('Применить');
  await click('Сохранить');
  assert.equal(file.text,note('[Intro] -> [Chorus 2]\n[Verse] -> [Bridge]'));
});

test('moving a return ahead of its definition warns, and cancel leaves the text buffer unchanged',async t=>{
  const source='[Verse 1]\nG | B7\n[Verse 2]\n[Chorus]';
  const {root,vault}=await open(t,source);
  await click('Текст');await click('Форма');
  const warning=()=>root.querySelector('.stc-part-error').textContent;
  await click('Переместить вверх · 2 · Verse 2');
  assert.match(warning(),/повтор.*Verse 2/);
  await click('Переместить вниз · 1 · Verse 2');
  assert.equal(warning(),'');
  await click('В одну строку · Verse 2 и Chorus');
  await click('Отмена');
  assert.equal(root.querySelector('.stce-input').value,source);
  assert(btn('Отменить правку').disabled);
  await click('Сохранить');assert.equal(vault.writes.length,0);
});

test('moving music across a whole chain leaves the chain together',async t=>{
  const chain='[VERSE 2] -> [CHORUS] -> [INTRO]';
  const {root,file}=await open(t,chain+'\n[Bridge]\nD C | G');
  await click('Форма');
  await click('Переместить вверх · 4 · Bridge');
  await click('Готово');
  assert.equal(root.querySelectorAll('.sc-chain .sc-title').length,3);
  assert.equal(root.querySelector('.sc-part .sc-title').textContent,'Bridge');
  await click('Сохранить');
  assert.equal(file.text,note('[Bridge]\nD C | G\n'+chain));
});

test('an arrow in the source cannot drag a part containing chords into an empty group',async t=>{
  const {root}=await open(t,'[A] -> [B] -> [C]\nD | G');
  await click('Форма');
  const rows=root.querySelectorAll('.stc-part-row');
  assert.deepEqual(rows.map(row=>row.querySelectorAll('.stc-color-row').length),[2,1]);
  assert.equal(root.querySelectorAll('.stc-part-join').length,1);
  await click('Переместить вверх · 3 · C');
  await click('Готово');
  assert.deepEqual(root.querySelectorAll('.sc-chain .sc-title').map(el=>el.textContent),['A','B']);
  assert.equal(root.querySelector('.sc-part .sc-title').textContent,'C');
});
