'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadPlugin,modals,document,click,tick}=require('./host.cjs');

const chart='~~~stagecharts\nEm | G\n~~~';
const modal=()=>modals.at(-1);
async function open(t,files){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const notes=files.map(([name,text=chart])=>vault.add('Live/'+name+'.md',text));
  t.after(()=>{
    plugin.unload();document.body.replaceChildren();
    assert.equal(vault.writes.length,0);
    assert.deepEqual(notes.map(f=>f.text),files.map(([,text=chart])=>text));
  });
  workspace.show(notes[0]);
  await plugin.onload();await plugin.runCommand('open');await tick();
}
function check(artist,title){
  const header=modal().contentEl.querySelector('.stc-header');
  const names=header.querySelectorAll('.stc-artist');
  assert.equal(names.length,artist?1:0);
  if(artist){
    assert.equal(names[0].textContent,artist);
    assert(!names[0].hidden);
  }
  assert.equal(header.querySelector('.stc-song').textContent,title);
}

test('focus mode keeps the artist visible and updates both fields on folder navigation',async t=>{
  await open(t,[['01 Бэнд — Рассвет'],['02 Duo – Ночь'],['03 Группа-1 - Где-то'],['04 Рок-н-ролл']]);
  check('Бэнд','Рассвет');
  await click('Скрыть управление');
  check('Бэнд','Рассвет');
  // The artist used to be present in the DOM but hidden by the focus stylesheet.
  const dir=process.env.PLUGIN_DIR||path.resolve(__dirname,'../build/stagecharts');
  const css=fs.readFileSync(path.join(dir,'styles.css'),'utf8');
  assert.doesNotMatch(css,/\.stc-focus\s+\.stc-artist\s*\{[^}]*display\s*:\s*none/);
  modal().scope.key('ArrowRight');check('Duo','Ночь');
  modal().scope.key('ArrowRight');check('Группа-1','Где-то');
  modal().scope.key('ArrowRight');check(null,'Рок-н-ролл');
  modal().scope.key('ArrowLeft');check('Группа-1','Где-то');
  await click('Показать управление');check('Группа-1','Где-то');
});

test('a short set-list alias keeps the original artist and a full alias never duplicates it',async t=>{
  await open(t,[
    ['Set','1. [[Duo — Song|Short]]\n2. [[Duo — Song|Duo — Encore]]'],
    ['Duo — Song']
  ]);
  await click('Скрыть управление');check('Duo','Short');
  await click('Следующая песня');check('Duo','Encore');
});

test('separate artist and title fields work in focus mode with or without a repeated artist prefix',async t=>{
  await open(t,[
    ['01 One','---\nartist: "The Band"\ntitle: "One"\n---\n'+chart],
    ['02 Two','---\nartist: The Band\ntitle: The Band — Two\n---\n'+chart]
  ]);
  await click('Скрыть управление');check('The Band','One');
  modal().scope.key('ArrowRight');check('The Band','Two');
});
