'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,notices,click,btn}=require('./host.cjs');

const chart=s=>'~~~stagecharts\n'+s+'\n~~~';
async function setup(t){
  const plugin=loadPlugin(process.env.PLUGIN_DIR,'en');
  const {vault}=plugin.app;
  vault.create=async(path,text)=>{
    assert(!vault.getAbstractFileByPath(path));
    return vault.add(path,text);
  };
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  return {plugin,vault,get:s=>plugin.active.contentEl.querySelector(s)};
}

test('English setlist creation keeps Russian song names, headings and paths intact',async t=>{
  const {plugin,vault,get}=await setup(t);
  const song=vault.add('Группа/01 Осень.md','## Живьём\n'+chart('C')+'\n## Дома\n'+chart('Am'));
  vault.add('Демо/Ёлка.md',chart('G'));
  const other=vault.add('Группа/Сет-лист.md','[[01 Осень]]');
  vault.add('Группа/Setlist 2.md','[[01 Осень]]');
  await plugin.launch(song.parent,'new-set');
  assert.equal(get('.stc-panel-h').textContent,'New setlist');
  assert.equal(get('.stc-playlist-file .stc-hint').textContent,'Folder · Группа');
  const name=get('.stc-playlist-file input');
  assert.equal(name.value,'Setlist 3');
  assert.equal(name.getAttribute('aria-label'),'Setlist name');
  name.value='Сет-лист';
  await click('Save');
  assert.match(get('.stc-warning').textContent,/already exists/);
  name.value='Encore';
  await click('Add song');
  const search=get('.stc-playlist-editor').querySelectorAll('input').find(input=>input.type==='search');
  assert.equal(search.getAttribute('aria-label'),'Search songs');
  search.value='не найдено';search.dispatchEvent({type:'input'});
  assert.equal(get('.stc-entries .stc-hint').textContent,'No matches');
  search.value='елка';search.dispatchEvent({type:'input'});
  assert.equal(get('.stc-entry'),null);
  assert.match(get('.stc-entries').textContent,/another folder/);
  search.value='[[Демо/Ёлка]]';search.dispatchEvent({type:'input'});
  await click('Add · Демо/Ёлка.md');
  await click('Move up · 2 · Ёлка');
  assert.ok(btn('Move down · 1 · Ёлка'));
  await click('Save');
  assert.equal(vault.getFileByPath('Группа/Encore.md').text,
    '---\nstagecharts: setlist\n---\n\n1. [[Демо/Ёлка]]\n2. [[01 Осень#Живьём]]\n');
  assert.equal(other.text,'[[01 Осень]]');
});

test('English setlist editing labels, validation and dismissal preserve a Russian alias',async t=>{
  const {plugin,vault,get}=await setup(t);
  vault.add('Снег.md',chart('Am'));
  const list=vault.add('Сет-лист.md','[[Снег|На бис]]');
  await plugin.launch(list);
  await click('Setlist');await click('Edit setlist');
  assert.equal(get('.stc-panel-h').textContent,'Edit setlist');
  await click('Remove from setlist · 1 · На бис');
  assert.equal(get('.stc-entries .stc-hint').textContent,'Add at least one song.');
  assert.ok(btn('Save').disabled);
  await click('Add song');await click('Back to setlist');
  plugin.active.close();
  assert.equal(get('.stc-playlist-confirm').getAttribute('aria-label'),'Discard changes?');
  assert.equal(document.activeElement,btn('Keep editing'));
  await click('Discard');
  assert.equal(list.text,'[[Снег|На бис]]');
  assert.equal(vault.writes.length,0);
});

test('English diagnostics distinguish missing files and arrangements without translating the chart',async t=>{
  const {plugin,vault}=await setup(t);
  const file=vault.add('Снег.md',chart('[Куплет]\nAm')+'\n'+chart('C'));
  const list=vault.add('Плейлист.md','[[Снег]]\n[[Снег#Дуэт]]\n[[Туман]]');
  await plugin.launch(list);
  const [main,mismatch,missing]=plugin.active.set.tracks;
  assert.deepEqual(main.song.note.blocks.map(b=>b.label),['Main','Arrangement 2']);
  assert.equal(main.song.note.blocks[0].source,'[Куплет]\nAm');
  assert.match(mismatch.error,/heading “Дуэт” is missing/);
  assert.match(missing.error,/Song not found/);
  assert.equal(file.text,chart('[Куплет]\nAm')+'\n'+chart('C'));
  assert.equal(vault.writes.length,0);
});
