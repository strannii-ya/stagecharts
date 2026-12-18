'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,click,btn}=require('./host.cjs');
const {parseNote}=require('../notation');
const {loadSet}=require('../songs');
const {playlistDraft}=require('../playlists');
const chart=s=>'~~~chords\n'+s+'\n~~~';
const live=()=>modals.at(-1);
const find=s=>live().contentEl.querySelector(s);
const position=()=>find('.stc-counter')?.textContent;
const nameField=()=>find('.stc-playlist-file input');
const song=()=>find('.stc-song').textContent;
const edit=async()=>{await click('Сет-лист');await click('Править сет-лист');};
function search(text){
  const field=find('.stc-playlist-editor').querySelectorAll('input').find(input=>input.type==='search');
  field.value=text;
  field.dispatchEvent({type:'input'});
}

async function fixture(t){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const snow=vault.add('Live/01 Снег.md',chart('C'));
  const clouds=vault.add('Live/10 Тучи.md',chart('D'));
  const other=vault.add('Демо/01 Снег.md',chart('B'));
  vault.add('Live/Заметки.md','Не забыть кабель.');
  const created=[];
  vault.create=async (path,text)=>{
    assert(!vault.getAbstractFileByPath(path));
    const file=vault.add(path,text);created.push(file);return file;
  };
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  workspace.show(snow);
  await plugin.onload();
  return {plugin,app:plugin.app,vault,workspace,snow,clouds,other,created};
}

test('create, reorder, remove, repeat and reopen a named concert even with a different default',async t=>{
  const {plugin,vault,workspace,created,other}=await fixture(t);
  const original=vault.add('Live/Playlist.md','[[01 Снег]]');
  await plugin.runCommand('new-set');
  assert.equal(nameField().value,'Сет-лист 2');
  assert.equal(live().contentEl.querySelectorAll('.stc-playlist-row').length,2);
  nameField().value='Концерт';
  await click('Переместить вверх · 2 · Тучи');
  await click('Добавить песню');
  assert(!find('.stc-entries').textContent.includes('Демо/01 Снег.md'));
  search('Демо/01 Снег');
  await click('Добавить · Демо/01 Снег.md');
  await click('Добавить песню');
  await click('Добавить · Live/10 Тучи.md');
  await click('Убрать из сет-листа · 2 · Снег');
  assert(!created.length);
  await click('Сохранить');
  assert.equal(created[0].path,'Live/Концерт.md');
  assert.equal(created[0].text,'---\nstagecharts: setlist\n---\n\n1. [[10 Тучи]]\n2. [[Демо/01 Снег]]\n3. [[10 Тучи]]\n');
  assert.equal(position(),'1 / 3');assert.equal(song(),'Тучи');
  await click('Следующая песня');
  assert.equal(live().track.song.file,other);
  await click('Выйти');
  workspace.show(created[0]);
  await plugin.runCommand('open');
  assert.equal(position(),'1 / 3');assert.equal(song(),'Тучи');
  await click('Следующая песня');
  assert.equal(live().track.song.file,other);
  assert.equal(original.text,'[[01 Снег]]');assert.equal(vault.writes.length,0);
});

test('create from the current folder queue without overwriting files or writing on cancel',async t=>{
  const {plugin,vault,created}=await fixture(t);
  await plugin.runCommand('new-set');
  await click('Отмена');
  assert(!live());assert(!created.length);
  await plugin.runCommand('open');
  await click('Следующая песня');
  await click('Песни в папке');
  await click('Создать сет-лист');
  for(const value of ['../outside','Заметки.md','01 Снег']){
    nameField().value=value;
    await click('Сохранить');
    assert(find('.stc-warning').textContent);assert(!created.length);
  }
  nameField().value='Сет-лист';
  await click('Сохранить');
  assert.equal(created[0].path,'Live/Сет-лист.md');
  assert.equal(song(),'Тучи');assert.equal(position(),'2 / 2');
  assert.equal(vault.getFileByPath('Live/Заметки.md').text,'Не забыть кабель.');
  assert(!vault.writes.length);
});

test('playlist edit preserves unrelated YAML, prose, numbering, headings, aliases, CRLF and active song',async t=>{
  const {plugin,vault,workspace,snow}=await fixture(t);
  snow.text+='\n## Дубль\n'+chart('F');
  const before='\uFEFF---\r\nstagecharts: "PlayList" # live\r\ntags: [show]\r\n---\r\n\r\nЗвук на [[Площадка]]\r\n\r\n';
  const first='[[01 Снег#Дубль|Старт]] — тихо', second='[Конец](10%20Тучи.md)';
  const after='\r\n\r\n%% [[Черновик]] %%\r\nДалее антракт.';
  const list=vault.add('Live/Сегодня.md',before+'01) '+first+'\r\n02) '+second+after);
  workspace.show(list);
  await plugin.runCommand('open');
  assert.equal(song(),'Старт');
  assert.equal(find('.sc-chord').textContent,'F');
  await edit();
  await click('Переместить вниз · 1 · Старт');
  await click('Сохранить');
  assert.equal(list.text,before+'01) '+second+'\r\n02) '+first+after);
  assert.equal(position(),'2 / 2');assert.equal(song(),'Старт');
  assert.equal(find('.sc-chord').textContent,'F');
  await edit();
  await click('Добавить песню');await click('Добавить · Live/01 Снег.md');
  await click('Сохранить');
  assert.equal(list.text,before+'01) '+second+'\r\n02) '+first+'\r\n03) [[01 Снег]]'+after);
  await click('Следующая песня');
  assert.equal(find('.sc-chord').textContent,'C');
  assert.equal(live().set.tracks[1].song,live().set.tracks[2].song);
  await edit();
  await click('Убрать из сет-листа · 3 · Снег');
  await click('Убрать из сет-листа · 1 · Конец');
  await click('Сохранить');
  assert.equal(list.text,before+'01) '+first+after);
  assert(btn('Сет-лист'));
  assert.deepEqual(vault.writes.map(x=>x.p),[list.path,list.path,list.path]);
});

test('reorder in source is one undoable transaction, subsequent external edits are protected',async t=>{
  const {plugin,vault,workspace}=await fixture(t);
  const list=vault.add('Live/Playlist.md','- [[01 Снег]]\n- [[10 Тучи]]');
  const {editor}=workspace.show(list,'source');
  editor.buffer+='\n\nНе потерять эту запись.';
  await plugin.runCommand('open');await edit();
  await click('Переместить вниз · 1 · Снег');
  await click('Сохранить');
  assert.equal(editor.buffer,'- [[10 Тучи]]\n- [[01 Снег]]\n\nНе потерять эту запись.');
  assert.equal(editor.transactions.length,1);
  await edit();
  await click('Переместить вверх · 2 · Снег');
  editor.buffer+='!';
  await click('Сохранить');
  assert.match(find('.stc-warning').textContent,/изменился/);
  assert.equal(editor.transactions.length,1);
  await click('Отмена');await click('Готово');
  assert.equal(position(),'2 / 2');assert(!vault.writes.length);
});

test('new list in vault root, collisions and stale changes during atomic save',async t=>{
  const {app,vault}=await fixture(t);
  vault.add('Корень.md',chart('Am'));
  const folder=await loadSet(app,vault.getRoot(),'new-set');
  const draft=playlistDraft(app,folder);
  const set=await draft.save(draft.items,'Праздник');
  assert.equal(set.target.path,'Праздник.md');
  assert.deepEqual(parseNote(set.target.text).links.map(x=>x.target),['Корень']);
  await assert.rejects(draft.save(draft.items,'Праздник.md'),/уже есть/);
  const edit=playlistDraft(app,set);
  const process=vault.process.bind(vault);
  vault.process=(file,cb)=>{file.text+='\nИзменения';return process(file,cb);};
  await assert.rejects(edit.save([edit.items[0],edit.items[0]]),/изменился/);
  assert(set.target.text.endsWith('Изменения'));
  assert.equal(vault.writes.length,0);
});

test('a folder just for concerts can start empty and reference charts elsewhere',async t=>{
  const {plugin,vault,created}=await fixture(t);
  const folder=vault.ensure('Концерты');
  await plugin.launch(folder,'new-set');
  assert(btn('Сохранить').disabled);
  nameField().value='Летний вечер';
  await click('Добавить песню');
  assert(!find('.stc-entry'));
  assert.match(find('.stc-entries').textContent,/\[\[Папка\/Песня\]\]/);
  search('Live/10 Тучи.md');
  await click('Добавить · Live/10 Тучи.md');
  await click('Сохранить');
  assert.equal(song(),'Тучи');
  assert.equal(created[0].path,'Концерты/Летний вечер.md');
  assert.match(created[0].text,/1\. \[\[Live\/10 Тучи\]\]/);
  await edit();
  await click('Отмена');await click('Готово');
  assert.equal(song(),'Тучи');
});

test('the picker looks only at siblings and the songs explicitly linked by this set',async t=>{
  const {app,vault,snow,clouds,other}=await fixture(t);
  const list=vault.add('Live/!Лотте.md','---\nstagecharts: setlist\n---\n[[Демо/01 Снег|На бис]]\n[[01 Снег]]\n[[Демо/01 Снег]]');
  const tucked=vault.add('Live/Архив/Огонь.md',chart('E'));
  const top=vault.add('01 Снег.md',chart('G'));
  vault.add('Демо/Черновик.md',chart('F'));
  vault.add('Live/cover.png','');
  vault.getMarkdownFiles=()=>assert.fail('The picker must not scan the vault');
  const checked=[],read=[];
  app.metadataCache.getFileCache=file=>{
    checked.push(file);
    return {sections:[{type:file.basename==='Заметки'?'paragraph':'code'}]};
  };
  const readFile=vault.read.bind(vault);
  vault.read=file=>{read.push(file);return readFile(file);};
  const draft=playlistDraft(app,await loadSet(app,list));
  assert.deepEqual(draft.choices.map(c=>c.file.path).sort(),[snow.path,clouds.path,other.path].sort());
  assert.deepEqual(checked,[snow,clouds,vault.getFileByPath('Live/Заметки.md'),other]);
  assert.deepEqual(read,[list,other,snow]);
  assert.equal(draft.byReference('01 Снег.md'),undefined);
  assert.equal(draft.byReference('/01 Снег.md').file,top);
  assert.equal(draft.byReference('[[01 Снег]]').file,snow);
  for(const query of ['Огонь','Черновик','Live/Архив','Демо/Чер','[[Черновик','Live/cover.png','[[!Лотте]]','[[https://example.com]]']){
    assert.equal(draft.byReference(query),undefined);
  }
  const pick=draft.byReference('Live/Архив/Огонь');
  assert.equal(pick.file,tucked);
  assert.equal(draft.byReference('[[Архив/Огонь]]').file,tucked);
  assert.deepEqual(read,[list,other,snow]);
  const added=await draft.onPick(pick);
  assert.deepEqual(read,[list,other,snow,tucked]);
  const source=list.text;
  await draft.save([...draft.items,added]);
  assert.equal(list.text,source+'\n[[Live/Архив/Огонь]]');
  assert.deepEqual((await loadSet(app,list)).tracks.map(t=>t.song.file),[other,snow,other,tucked]);
});

test('pasting a wikilink to another folder keeps the chosen arrangement and alias',async t=>{
  const {plugin,app,vault,other,created}=await fixture(t);
  other.text+='\n## Акустика\n'+chart('D');
  const folder=vault.ensure('Вечер');
  await plugin.launch(folder,'new-set');
  await click('Добавить песню');
  search('[[Демо/01 Снег#Ошибка]]');
  await click('Добавить · Демо/01 Снег.md');
  assert.match(find('.stc-warning').textContent,/не найден/);
  const link='[[Демо/01 Снег#Акустика|На бис]]';
  search(link);
  assert.match(find('.stc-entry').textContent,/Акустика/);
  await click('Добавить · Демо/01 Снег.md');
  await click('Сохранить');
  assert.equal(created[0].text,'---\nstagecharts: setlist\n---\n\n1. '+link+'\n');
  const [track]=(await loadSet(app,created[0])).tracks;
  assert.equal(track.title,'На бис');
  assert.equal(track.song.file,other);
  assert.equal(track.block,1);
});

test('new links keep a selected arrangement and exclude unreadable folder items',async t=>{
  const {app,snow,vault}=await fixture(t);
  snow.text+='\n## Акустика\n'+chart('Am');
  vault.add('Live/3 Empty.md',chart(''));
  vault.add('Live/4 Alt.md',chart('')+'\n## Рок\n'+chart('G'));
  vault.add('Live/6 Offline.md',chart('Em')).stat.size=3*1024*1024;
  const set=await loadSet(app,snow.parent,'folder');
  set.tracks[0].block=1;
  const draft=playlistDraft(app,set);
  assert.equal(draft.items.length,3);
  const saved=await draft.save(draft.items,'Концерт');
  assert.match(saved.source.text,/\[\[01 Снег#Акустика\]\]/);
  assert.match(saved.source.text,/\[\[4 Alt#Рок\]\]/);
  const reopened=await loadSet(app,saved.target);
  assert.deepEqual(reopened.tracks.map(t=>t.block),[1,1,0]);
});

test('legacy lines with several songs still play without offering a destructive row edit',async t=>{
  const {plugin,vault,workspace}=await fixture(t);
  const text='1. [[10 Тучи]] → [[01 Снег]]';
  const list=vault.add('Live/Сет-лист.md',text);
  workspace.show(list);
  await plugin.runCommand('open');
  assert.equal(position(),'1 / 2');assert.equal(song(),'Тучи');
  await click('Следующая песня');assert.equal(song(),'Снег');
  await click('Сет-лист');
  assert(btn('Открыть список'));
  assert.equal(list.text,text);assert(!vault.writes.length);
});
