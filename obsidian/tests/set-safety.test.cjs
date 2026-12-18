'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {App,document,loadPlugin,btn,click}=require('./host.cjs');
const {loadSet}=require('../songs');
const {canEditList,playlistDraft}=require('../playlists');
const chart=chord=>'~~~chords\n'+chord+'\n~~~';
const grouped='## Сет 1\n1. [[A]]\n   - объявить солиста\n2. [[B]]\n## Сет 2\n1. [[C]]';

function songs(app){
  for(const name of ['A','B','C']) app.vault.add(name+'.md',chart(name));
}

test('grouped, annotated and nested sets play in order but cannot be rewritten by row',async()=>{
  for(const text of [
    grouped,
    '[[A]]\n## Антракт\n[[B]]\n[[C]]',
    '[[A]]\r\n[[B]]\r\n%% вступление %%\r\n[[C]]',
    '- [[A]]\n  - [[B]]\n- [[C]]',
    '1. [[A]]\n2. [[B]]\n3. [[C]]\n\n   - На бис',
    '1. [[A]]\n2. [[B]]\n3. [[C]]\r\n\tСвет',
    '[[A]]\n[[B]]\n[[C]] %%\nСнять бас\n%%',
    '[[A]]\n[[B]]\n[[C]] <!--\nВернуть бас\n-->',
  ]){
    const app=new App();
    songs(app);
    const file=app.vault.add('Playlist.md',text);
    const set=await loadSet(app,file);
    assert.deepEqual(set.tracks.map(track=>track.title),['A','B','C']);
    assert.equal(canEditList(set),false);
    assert.throws(()=>playlistDraft(app,set),/Obsidian/);
    assert.equal(file.text,text);
    assert.equal(app.vault.writes.length,0);
  }
});

test('flat lists with gaps retain row notes, blank lines, preamble and suffix',async()=>{
  const app=new App();
  songs(app);
  const file=app.vault.add('Setlist.md','# Вечер\r\n01) [[A]] — ровно\r\n\r\n02) [[B]]\r\n\r\nКонец');
  const set=await loadSet(app,file);
  assert.ok(canEditList(set));
  const draft=playlistDraft(app,set);
  const stale=playlistDraft(app,set);
  await draft.save([...draft.items].reverse());
  assert.equal(file.text,'# Вечер\r\n01) [[B]]\r\n\r\n02) [[A]] — ровно\r\n\r\nКонец');
  await assert.rejects(stale.save(stale.items),/изменился/);
  assert.equal(app.vault.writes.length,1);
});

test('new sets require a real, unambiguous anchor for a specific arrangement',async()=>{
  for(const text of [
    chart('A')+'\n'+chart('Em'),
    chart('')+'\n## Тональность C#\n'+chart('C#'),
    '## Концерт\n'+chart('')+'\n## Концерт\n'+chart('Bm'),
  ]){
    const app=new App();
    app.vault.add('A.md',text);
    const set=await loadSet(app,app.vault.getRoot(),'new-set');
    set.tracks[0].block=1;
    const draft=playlistDraft(app,set);
    await assert.rejects(draft.save(draft.items,'Сегодня'),/уникальный заголовок/);
    assert.equal(app.vault.getFileByPath('Сегодня.md'),null);
  }
});

test('set creation pins named arrangements, skips unsafe charts and reopens the same default block',async()=>{
  const app=new App();
  const first=app.vault.add('A.md','## Живьём\n'+chart('Am')+'\n## Дома\n'+chart('C'));
  app.vault.add('B.md',chart('')+'\n'+chart('Bm'));
  const broken=app.vault.add('C.md','~~~chords\nE\nНедописанная заметка');
  app.vault.create=async(path,text)=>app.vault.add(path,text);
  const set=await loadSet(app,app.vault.getRoot(),'new-set');
  const draft=playlistDraft(app,set);
  assert.deepEqual(draft.items.map(t=>t.title),['A','B']);
  await assert.rejects(draft.onPick({file:broken}),/закрыт/);
  const saved=await draft.save(draft.items,'Живой звук');
  assert.match(saved.target.text,/1\. \[\[A#Живьём\]\]\n2\. \[\[B\]\]/);
  first.text='## Студия\n'+chart('C#')+'\n'+first.text;
  const reopened=await loadSet(app,saved.target);
  assert.deepEqual(reopened.tracks.map(t=>t.block),[1,1]);
});

async function fixture(t,text='[[A]]\n[[B]]'){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  songs(plugin.app);
  const file=plugin.app.vault.add('Сет-лист.md',text);
  await plugin.onload();
  await plugin.launch(file);
  await click('Сет-лист');
  return {plugin,file,stage:plugin.active};
}

test('the queue routes a complex set to its Markdown source',async t=>{
  const {stage}=await fixture(t,grouped);
  assert.ok(btn('Открыть список'));
  assert.ok(!stage.overlay.querySelectorAll('button').some(b=>b.getAttribute('aria-label')==='Править сет-лист'));
});

test('the add-song picker also searches artist metadata',async t=>{
  const {stage,plugin}=await fixture(t);
  plugin.app.metadataCache.getFileCache=file=>file.basename==='C'?{frontmatter:{artist:'Ёлка'}}:{};
  await click('Править сет-лист');
  await click('Добавить песню');
  const input=stage.overlay.querySelector('input[type=search]') || stage.overlay.querySelector('.stc-filter');
  input.value='елка';
  input.dispatchEvent({type:'input'});
  assert.equal(stage.overlay.querySelectorAll('.stc-entry').length,1);
  await click('Добавить · C.md');
  assert.equal(stage.overlay.querySelectorAll('.stc-playlist-row').length,3);
});

test('Escape and backdrop protect reordered set, picker goes back first and saving still works',async t=>{
  const {stage,file}=await fixture(t);
  await click('Править сет-лист');
  await click('Переместить вверх · 2 · B');
  await click('Добавить песню');
  stage.close();
  assert.ok(btn('Добавить песню'));
  stage.close();
  assert.ok(document.activeElement===btn('Продолжить правку'));
  assert.equal(file.text,'[[A]]\n[[B]]');
  stage.close();
  assert.ok(btn('Сохранить'));
  stage.overlay.click();
  await click('Продолжить правку');
  assert.equal(stage.overlay.querySelector('.stc-playlist-row .stc-track').textContent,'B');
  await click('Сохранить');
  assert.equal(file.text,'[[B]]\n[[A]]');
});

test('explicit discard keeps the original set, restoring original order needs no prompt',async t=>{
  const {stage,file,plugin}=await fixture(t);
  await click('Править сет-лист');
  await click('Убрать из сет-листа · 2 · B');
  stage.overlay.click();
  await click('Не сохранять');
  assert.equal(file.text,'[[A]]\n[[B]]');
  assert.equal(plugin.app.vault.writes.length,0);
  await click('Править сет-лист');
  await click('Переместить вверх · 2 · B');
  await click('Переместить вниз · 1 · B');
  stage.close();
  assert.ok(!stage.overlay);
});

test('changing only the name of a new set is also an unsaved change',async t=>{
  const {stage,plugin}=await fixture(t);
  stage.close();stage.close();
  await plugin.launch(plugin.app.vault.getRoot(),'new-set');
  const input=plugin.active.overlay.querySelector('.stc-playlist-file input');
  input.value='Вечер';
  input.dispatchEvent({type:'input'});
  plugin.active.close();
  await click('Продолжить правку');
  assert.equal(input.value,'Вечер');
  plugin.active.close();
  await click('Не сохранять');
  assert.ok(!plugin.active);
  assert.equal(plugin.app.vault.getFileByPath('Вечер.md'),null);
});
