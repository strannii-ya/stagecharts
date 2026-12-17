'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click}=require('./host.cjs');

const chain='[VERSE 2] -> [CHORUS] -> [INTRO]';
const note=source=>'# Song\n~~~stagecharts\n'+source+'\n~~~\nПосле песни\n';
async function open(t,source,prefs={}){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  plugin.saved.push(prefs);
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',note(source));
  workspace.show(file);
  await plugin.onload();await plugin.runCommand('open');
  return {plugin,vault,file,root:plugin.active.contentEl};
}
function checkChain(root,names,colors){
  const rows=root.querySelectorAll('.sc-chain');
  assert.equal(rows.length,1);
  const parts=rows[0].querySelectorAll('.sc-visit');
  assert.deepEqual(parts.map(p=>p.querySelector('.sc-heading .sc-title').textContent),names);
  assert.deepEqual(parts.map(p=>p.getAttribute('data-stc-color')),colors);
  assert.deepEqual(rows[0].querySelectorAll('.sc-arrow').map(el=>el.textContent),['→','→']);
  assert.equal(rows[0].querySelector('.sc-bar'),null);
}

test('plain chains use the same palette inline and on stage, including the monochrome switch',async t=>{
  const source='VERSE 2 -> CHORUS -> INTRO';
  const {plugin,file,root,vault}=await open(t,source,{partColors:{verse:'lilac'}});
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts(source,inline,{sourcePath:file.path,addChild(){}});
  const names=['VERSE 2','CHORUS','INTRO'];
  for(const view of [root,inline]) checkChain(view,names,['lilac','rose','mint']);
  await click('Тональность и вид');await click('Раскраска частей');await click('Готово');
  await plugin.jobs;await click('Скрыть управление');
  for(const view of [root,inline]) checkChain(view,names,[null,null,null]);
  assert.equal(root.querySelector('.sc-chain [role="button"]'),null);
  assert.equal(vault.writes.length,0);
});

test('tapping the middle of a chain edits only that heading and its count, with undo and save',async t=>{
  const source='[VERSE 1]\nEm | G\n'+chain+'\n[OUTRO]\nC';
  const {root,file,vault}=await open(t,source);
  const middle=root.querySelectorAll('.sc-chain .sc-title')[1];
  assert.equal(middle.getAttribute('aria-label'),'Изменить часть 3 · CHORUS');
  await click(middle);
  const name=root.querySelectorAll('.stc-parts input').find(el=>el.getAttribute('aria-label')==='Название части');
  assert.equal(name.value,'CHORUS');
  name.value='BRIDGE';name.dispatchEvent({type:'input'});
  await click('Больше проходов части');await click('Применить');
  const changed=()=>{
    checkChain(root,['VERSE 2','BRIDGE','INTRO'],['sky','peach','mint']);
    assert.equal(root.querySelectorAll('.sc-chain .sc-visit')[1].querySelector('.sc-repeat').textContent,'×2');
  };
  changed();
  await click('Отменить правку');
  checkChain(root,['VERSE 2','CHORUS','INTRO'],['sky','rose','mint']);
  assert.equal(root.querySelector('.sc-chain .sc-repeat'),null);
  await click('Вернуть правку');changed();
  assert.equal(vault.writes.length,0);
  await click('Сохранить');changed();
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,note(source.replace('[CHORUS]','[BRIDGE] x2')));
});

test('expansion plays each return in order and never squeezes music into a chain',async t=>{
  const source='[INTRO]\nD\n[VERSE 1]\nEm | G\n[CHORUS]\nC\n'+chain.replace('[CHORUS]','[CHORUS] x2');
  const {root,vault}=await open(t,source);
  checkChain(root,['VERSE 2','CHORUS','INTRO'],['sky','rose','mint']);
  await click('Тональность и вид');await click('Развернуть');await click('Готово');
  assert.equal(root.querySelector('.sc-chain'),null);
  const music=root.querySelectorAll('.sc-part').map(p=>p.querySelectorAll('.sc-chord').map(c=>c.textContent));
  assert.deepEqual(music,[['D'],['Em','G'],['C'],['Em','G'],['C','C'],['D']]);
  await click('Тональность и вид');await click('Знаки');await click('Готово');
  checkChain(root,['VERSE 2','CHORUS','INTRO'],['sky','rose','mint']);
  assert.equal(vault.writes.length,0);
});

test('quick-add accepts arrow text or preset taps and lets a single empty part skip the chord keyboard',async t=>{
  const {root,file,vault}=await open(t,'[A]\nD C');
  await click('Редактировать');
  await click('+ Часть');await click('Бридж');await click('Без аккордов');
  assert.equal(root.querySelector('.be-keys'),null);
  await click('+ Часть');await click('Куплет');await click('→ Ещё часть');await click('Припев');
  await click('→ Ещё часть');await click('Интро');await click('Добавить');
  checkChain(root,['Куплет','Припев','Интро'],['sky','rose','mint']);
  assert.equal(root.querySelector('.be-keys'),null);
  await click('Отменить правку');
  await click('+ Часть');
  const field=root.querySelector('.be-input');
  field.value='VERSE 2 -> ';await click('Добавить');
  assert.match(root.querySelector('.be-error').textContent,/стрелки/);
  field.value='VERSE 2 -> CHORUS -> INTRO';await click('Добавить');
  checkChain(root,['VERSE 2','CHORUS','INTRO'],['sky','rose','mint']);
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note('[A]\nD C\n\n[Бридж]\n\n'+chain));
});

test('the text editor arrow combines the headings around the cursor',async t=>{
  const {root,file}=await open(t,'[Verse][Intro]');
  await click('Редактировать');await click('Текст');
  root.querySelector('.stce-input').setSelectionRange(7,7);
  await click('→');
  assert.equal(root.querySelector('.stce-input').value,'[Verse] -> [Intro]');
  assert.equal(root.querySelectorAll('.stce-preview .sc-chain .sc-title').length,2);
  await click('Сохранить');
  assert.equal(file.text,note('[Verse] -> [Intro]'));
});
