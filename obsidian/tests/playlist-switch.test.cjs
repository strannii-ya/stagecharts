'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,modals,click,tick,shown}=require('./host.cjs');

const chart=chord=>'~~~stagecharts\n'+chord+'\n~~~';
const root=()=>modals.at(-1).contentEl;
const find=selector=>root().querySelector(selector);
function selector(){
  const select=find('.stc-setlist select.stc-playlist-select');
  assert(select && shown(select),'queue must stay open with a visible playlist selector');
  assert.equal(select.getAttribute('aria-label'),'Список песен');
  assert(!select.disabled);
  return select;
}
async function choose(path){
  const select=selector();
  assert([...select.options].some(o=>o.value===path),'missing playlist option '+path);
  select.value=path;
  select.dispatchEvent({type:'change'});
  await tick();await tick();
  assert.equal(selector().value,path);
}
function check(titles,index,chord){
  const rows=root().querySelectorAll('.stc-setlist .stc-entry').filter(shown);
  assert.deepEqual(rows.map(r=>r.querySelector('.stc-track').textContent),titles);
  assert.deepEqual(rows.map(r=>r.getAttribute('aria-current')==='true'),titles.map((_,i)=>i===index));
  assert.equal(find('.stc-header .stc-song').textContent,titles[index]);
  assert.equal(find('.stc-paper .sc-chord').textContent,chord);
  assert.equal(find('.stc-footer .stc-counter').textContent,(index+1)+' / '+titles.length);
}
async function fixture(t,start='default'){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace,metadataCache}=plugin.app;
  t.after(()=>{
    plugin.unload();
    document.body.replaceChildren();
    assert.equal(vault.writes.length,0);
  });
  const song=vault.add('Live/1 Снег.md',chart('C'));
  vault.add('Live/10 Море.md',chart('G'));
  vault.add('Live/2 Тучи.md',chart('D'));
  const main=vault.add('Live/Сет-лист.md','1. [[10 Море|Открытие]]\n2. [[2 Тучи]]');
  const morning=vault.add('Live/Утро.md','---\nstagecharts: setlist\n---\n- [[1 Снег]]\n- [[10 Море|Финал]]');
  const evening=vault.add('Live/Вечер.md','---\nstagecharts: playlist\n---\n[[2 Тучи]]\n[[1 Снег]]');
  vault.add('Live/Планы.md','- [[1 Снег]]\n- [[2 Тучи]]');
  vault.add('Live/README.md','Адрес площадки и время сбора');
  vault.add('Live/Архив/Сет-лист.md','[[1 Снег]]');
  vault.add('Live/Архив/Концерт.md','---\nstagecharts: setlist\n---\n[[1 Снег]]');
  vault.add('Live/Архив/4 Соло.md',chart('F'));
  metadataCache.getFileCache=file=>{
    const kind=file.text.match(/^---\nstagecharts: (\w+)\n---/)?.[1];
    return kind?{frontmatter:{stagecharts:kind}}:{};
  };
  workspace.show(start==='default'?main:song);
  await plugin.onload();await plugin.runCommand('open');await tick();
  await click(find('.stc-footer .stc-queue'));await tick();
  return {main,morning,evening};
}

test('queue offers all songs and only the concerts in the current folder',async t=>{
  const {main,morning,evening}=await fixture(t);
  const select=selector();
  assert.equal(select.value,main.path);
  const options=[...select.options];
  assert.deepEqual(options.map(o=>o.value).sort(),['',main.path,morning.path,evening.path].sort());
  assert.equal(options.find(o=>o.value==='').textContent,'Все песни в папке');
  check(['Открытие','Тучи'],0,'G');
});

test('changing concerts follows the same file under a new alias, or the first song if absent',async t=>{
  const {morning,evening}=await fixture(t);
  await choose(morning.path);check(['Снег','Финал'],1,'G');
  await choose(evening.path);check(['Тучи','Снег'],0,'D');
  await click('Снег',find('.stc-setlist'));
  assert(!find('.stc-setlist'));
  assert.equal(find('.stc-paper .sc-chord').textContent,'C');
  await click(find('.stc-footer .stc-queue'));await tick();
  assert.equal(selector().value,evening.path);
  check(['Тучи','Снег'],1,'C');
});

test('choosing all songs bypasses the reserved list and restores numeric folder order',async t=>{
  const {main}=await fixture(t);
  await choose('');check(['Снег','Тучи','Море'],2,'G');
  await click('Готово');await click('Предыдущая песня');
  await click(find('.stc-footer .stc-queue'));await tick();
  assert.equal(selector().value,'');
  check(['Снег','Тучи','Море'],1,'D');
  await choose(main.path);check(['Открытие','Тучи'],1,'D');
});

test('the queue of a song outside the default list starts on all songs and can switch to a concert',async t=>{
  const {evening}=await fixture(t,'song');
  assert.equal(selector().value,'');
  check(['Снег','Тучи','Море'],0,'C');
  await choose(evening.path);check(['Тучи','Снег'],1,'C');
});

test('fullscreen counter opens the selector and returning to the stage keeps fullscreen and scroll',async t=>{
  const {morning}=await fixture(t);
  await click('Готово');
  await click('Скрыть управление');
  find('.stc-reader').scrollTop=135;
  await click(find('.stc-header .stc-counter'));
  await choose(morning.path);
  assert.equal(find('.stc-header .stc-counter').textContent,'2/2');
  await click('Готово');
  assert.equal(find('.stc-reader').scrollTop,135);
  assert.equal(find('.stc-header .stc-song').textContent,'Финал');
  assert(find('.stc-focus'));
  assert(!find('.stc-edit-action'));
});

test('if the selector closes during a slow load, the stage does not change later',async t=>{
  const {morning,main}=await fixture(t);
  const stage=modals.at(-1),vault=stage.app.vault,read=vault.read.bind(vault);
  let release;
  vault.read=file=>file===morning?new Promise(resolve=>{release=()=>resolve(morning.text);}):read(file);
  const select=selector();
  select.value=morning.path;
  select.dispatchEvent({type:'change'});
  assert(select.disabled);
  await click('Готово');
  release();await tick();await tick();
  assert.equal(stage.set.target,main);
  assert(!find('.stc-setlist'));
  assert.equal(find('.stc-song').textContent,'Открытие');
});

test('a one-song folder can switch to a concert and back, and does not list ordinary linked notes',async t=>{
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const file=vault.add('Solo/Снег.md',chart('D'));
  const list=vault.add('Solo/Концерт.md','---\nstagecharts: playlist\n---\n[[Снег]]\n[[Снег|На бис]]');
  vault.add('Solo/Адрес.md','Площадка [[Клуб]]');
  workspace.show(file);await plugin.onload();await plugin.runCommand('open');await tick();
  await click('Песни в папке');
  assert.equal(selector().options.length,2);
  await choose(list.path);check(['Снег','На бис'],0,'D');
  await choose('');assert.equal(find('.stc-song').textContent,'Снег');
  await click('Готово');
  await click('Песни в папке');assert.equal(selector().value,'');
});

test('two !-prefixed setlists in one folder are selectable without changing the folder default',async t=>{
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  t.after(()=>{plugin.unload();document.body.replaceChildren();assert.equal(vault.writes.length,0);});
  const first=vault.add('Live/01 Вечер.md',chart('C'));
  vault.add('Live/02 Ночь.md',chart('D'));
  const header='---\nstagecharts: setlist\n---\n\n';
  const a=vault.add('Live/!Пятница.md',header+'1. [[02 Ночь]]\n2. [[01 Вечер]]');
  const b=vault.add('Live/!Суббота.md',header+'- [[01 Вечер]]\n- [[02 Ночь]]');
  vault.add('Live/!Заметки.md','stagecharts: setlist\n\n[[02 Ночь]]');
  await plugin.onload();
  workspace.show(a);
  await plugin.runCommand('open');
  await click(find('.stc-footer .stc-queue'));
  assert.deepEqual([...selector().options].map(x=>x.value).sort(),['',a.path,b.path].sort());
  assert.equal(selector().value,a.path);
  check(['Ночь','Вечер'],0,'D');
  await choose(b.path);
  check(['Вечер','Ночь'],1,'D');
  await choose(a.path);
  check(['Ночь','Вечер'],0,'D');
  await click('Готово');
  plugin.active.shutdown();
  await plugin.launch(first.parent,'folder');
  assert.equal(plugin.active.set.kind,'folder');
  assert.deepEqual(plugin.active.set.tracks.map(track=>track.title),['Вечер','Ночь']);
});
