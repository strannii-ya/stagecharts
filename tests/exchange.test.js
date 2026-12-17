// node --test tests/exchange.test.js (Node 24+)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { deflateRawSync, crc32 } = require('node:zlib');
require('../exchange.js');
require('../score.js');

const file = (name, text) => new File([text], name);
const ticks = '\x60\x60\x60';
const chart = body => ticks + 'chords\n' + body + '\n' + ticks + '\n';
const names = (library, set) => set.ids.map(id => library.songs.find(s => s.id === id).title);

test('markdown round trip preserves YAML, callouts, text and optional chords fence', async () => {
  const raw = '---\ntitle: "Группа — Лето"\ntags: [тест]\n---\n\n' + chart('Am | G %c') +
    '\n> [!example]- Альтернатива\n> ' + chart('Em | D').trim().replaceAll('\n', '\n> ') + '\n';
  const { songs, warnings } = await Exchange.read([file('01 Название.md',raw), file('02 Зима.txt','Dm | A')]);
  assert.deepEqual(warnings, []);
  assert.equal(songs[0].title, 'Лето');
  assert.equal(songs[0].artist, 'Группа');
  assert.equal(songs[0].body, 'Am | G %c');
  assert.equal(Exchange.markdown(songs[0]), raw);
  assert.equal(Exchange.markdown({ ...songs[0], body:'C | F' }), raw.replace('Am | G %c','C | F'));
  assert.equal(songs[1].title, 'Зима');
  assert.equal(Exchange.markdown(songs[1]), 'Dm | A');
});

test('Markdown stores the original key, independent of display transposition', async () => {
  assert.equal(Exchange.readKey('---\nkey: "B♭"\n---\n'), 'Bb');
  assert.equal(Exchange.readKey(undefined), '');
  const song = {title:'Лето', artist:'Трио', body:'Bb | F', key:'Bb', semitones:3};
  const text = Exchange.markdown(song);
  assert.match(text, /^key: "Bb"$/m);
  const [parsed] = (await Exchange.read([file('Лето.md',text)])).songs;
  assert.equal(parsed.key, 'Bb');
  assert.equal(parsed.body, song.body);
  const annotated = '---\nkey: F#m  # original\ntags: [тест]\n---\n' + chart('F#m');
  const [minor] = (await Exchange.read([file('Ночь.md',annotated)])).songs;
  assert.equal(minor.key, 'F#m');
  assert.equal(Exchange.markdown({...minor, key:'Bb'}), annotated.replace('key: F#m','key: "Bb"'));
  const plain = (await Exchange.read([file('День.md','Am | E')])).songs[0];
  const keyed = Exchange.markdown({...plain, key:'Am'});
  const [added] = (await Exchange.read([file('День.md',keyed)])).songs;
  assert.equal(added.key, 'Am');
  const removed = Exchange.markdown({...added, key:''});
  const [cleared] = (await Exchange.read([file('День.md',removed)])).songs;
  assert.equal(cleared.key, '');
  assert.equal(cleared.body,plain.body);
});

test('unrelated YAML key and nested metadata survive key edits', async () => {
  const raw = '---\nkey: "catalog-4"\nextra:\n  key: Dm\n---\n' + chart('Bb');
  const [song] = (await Exchange.read([file('Тема.md',raw)])).songs;
  assert.equal(song.key, '');
  assert.equal(Exchange.markdown(song),raw);
  const updated = Exchange.markdown({...song, key:'F#m'});
  assert.equal(updated, raw.replace('---\n','---\nstagecharts-key: "F#m"\n'));
  const [again] = (await Exchange.read([file('Тема.md',updated)])).songs;
  assert.equal(again.key,'F#m');
  assert.equal(Exchange.markdown({...again, key:''}), raw);
});

test('wikilinks respect folder, duplicate occurrences, NFC and a missing close fence', async () => {
  const a = await Exchange.read([
    file('Проект/01 Рай.md', ticks + 'chords\nAm | D7'),
    file('Проект/Архив/01 Рай.md', chart('C | F')),
    file('Библиотека/День.md', chart('Dm | G')),
    file('Проект/Список.md', '# Сцена\n1. [[Папка/Библиотека/День|Первая]]\n2. [[01 Рай]]\n3. [[Библиотека/День]]')
  ]);
  assert.deepEqual(a.warnings, []);
  assert.equal(a.sets.length, 1);
  assert.equal(a.sets[0].title, 'Сцена');
  assert.deepEqual(names(a,a.sets[0]), ['День','Рай','День']);
  assert.equal(a.sets[0].ids[1], a.songs[0].id);
  assert.equal(Exchange.markdown(a.songs[0]), chart('Am | D7'));
});

test('one file containing several charts becomes an ordered set', async () => {
  const a = await Exchange.read([file('Вечер.md','#### 01 Море\n\n' + chart('G | C') + '#### 02 Ветер\n' + chart('Dm | E'))]);
  assert.deepEqual(names(a,a.sets[0]), ['Море','Ветер']);
});

test('lossless archive restoration ignores human-readable mirrors', async () => {
  const library = {
    songs:[{id:'one',title:'Тест',artist:'Группа',body:'[Куплет]\nAm | F',key:'Am',semitones:-2, fontSize:25},
      {id:'legacy',title:'Пример',body:'Am'}],
    sets:[{id:'s',title:'Концерт',ids:['one','one']}]
  };
  const zip = await Exchange.archive(library);
  assert.equal(zip.type,'application/zip');
  const result = await Exchange.read([file('backup.zip',zip)]);
  assert.deepEqual(result, {...library,warnings:[]});
  const json = JSON.stringify({format:'stagecharts',version:1,...library});
  assert.deepEqual(await Exchange.read([file('backup.json',json)]), result);
  const broken = await Exchange.read([file('broken.zip', zip.slice(0,zip.size-8))]);
  assert.equal(broken.songs.length,0);
  assert.equal(broken.warnings.length,1);
});

// Independently construct a compressed ZIP, including malicious and hidden paths.
function deflated(entries) {
  const contents = [], directory = [];
  let offset = 0;
  for (const [path, content] of entries) {
    const name = Buffer.from(path), raw = Buffer.from(content), data = deflateRawSync(raw);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20,4);
    local.writeUInt16LE(2048,6);
    local.writeUInt16LE(8,8);
    local.writeUInt32LE(crc32(raw),14);
    local.writeUInt32LE(data.length,18);
    local.writeUInt32LE(raw.length,22);
    local.writeUInt16LE(name.length,26);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20,4);
    local.copy(central,6,4);
    central.writeUInt32LE(offset,42);
    contents.push(local,name,data);
    directory.push(central,name);
    offset += local.length + name.length + data.length;
  }
  const end = Buffer.alloc(22), index = Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length,8);
  end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(index.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...contents,index,end]);
}
test('DEFLATE ZIP uses numeric track order and discards unsafe paths',async () => {
  const zip = deflated([['Весна/10 Вальс.md',chart('Dm | A')],['Весна/2 Блюз.md',chart('C7 | F7')],
    ['../other.md','C'],['.obsidian/prefs.txt','C'],['__MACOSX/._hidden.md','C']]);
  const a = await Exchange.read([file('concert.zip',zip)]);
  assert.deepEqual(a.warnings,[]);
  assert.equal(a.songs.length,2);
  assert.deepEqual(names(a,a.sets[0]), ['Блюз','Вальс']);
});
