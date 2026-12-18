'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {parseNote,replaceBlock} = require('../notation');
const {loadSet,readSong,saveSong} = require('../songs');
const {App} = require('./host.cjs');
const chart = '~~~stagecharts\nC\n~~~';
const song = yaml => '---\n' + yaml + '\n---\n' + chart;

test('D3: unsupported YAML allows chord-only changes, never a partial property edit', () => {
  for (const yaml of [
    'key: A\n  minor', 'title: Song\nstagecharts-key: D\n\n  мажор',
    '{title: Demo, artist: ABBA}', '# comment\n  title: Demo\n  artist: Example',
    '- key: A', '[title, artist]', 'plain text'
  ]) {
    const raw = song(yaml);
    const note = parseNote(raw);
    assert.throws(() => replaceBlock(raw,note,0,'D','G'), /Properties/, yaml);
    assert.equal(replaceBlock(raw,note,0,'D'),raw.replace('\nC\n','\nD\n'));
  }
  assert.equal(parseNote(song('key: A\n  minor')).key,'Am');
});

test('D3: validate both YAML documents using the host parser, reject unrelated changes or parse errors', () => {
  const raw = song('Key: D # keep\ntags: [live, show]').replaceAll('\n','\r\n');
  const expected = raw.replace('Key: D','Key: "F#m"').replace('\r\nC\r\n','\r\nD\r\n');
  const mod = {exports:{}};
  const calls = [];
  let mode = 'unchanged';
  function parseYaml(text) {
    calls.push(text);
    const updated = text.includes('"F#m"');
    if (mode === 'old invalid' && !updated || mode === 'new invalid' && updated) throw Error('Bad YAML');
    return {Key:updated?'F#m':'D',tags:['live',updated && mode==='changed'?'different':'show']};
  }
  const src = fs.readFileSync(require.resolve('../notation'),'utf8');
  new Function('module','require',src)(mod,id => {
    if(id==='./i18n') return require('../i18n');
    assert.equal(id,'obsidian'); return {parseYaml};
  });
  const note = mod.exports.parseNote(raw);
  const save = () => mod.exports.replaceBlock(raw,note,0,'D','F#m');
  assert.equal(save(),expected);
  assert.deepEqual(calls,[raw,expected].map(t=>t.split('---\r\n')[1]));
  for (mode of ['old invalid','new invalid','changed']) assert.throws(save,/Properties/);
});

test('D4: an unclosed chart cannot overwrite the rest of the file, even with mutable UI state', async () => {
  const app = new App();
  const raw = '# Title\n~~~~chords\nC\n\n## Contacts\nJohn';
  const file = app.vault.add('Demo.md',raw);
  const current = await readSong(app,file);
  assert.equal(current.note.blocks[0].unclosed,true);
  assert.equal(current.note.blocks[0].endLine,5);
  current.note.blocks[0].unclosed = false;
  await assert.rejects(saveSong(app,current,0,'D',''), /строке 2.*не закрыт.*~~~~/);
  assert.equal(file.text,raw);
  assert.equal(app.vault.writes.length,0);
  assert.throws(()=>replaceBlock(raw,current.note,0,current.note.blocks[0].source,'Am'),/не закрыт/);
});

test('D4: terminating the quote still safely ends its chart', () => {
  const raw = '> > ~~~chords\n> > C\n> Another paragraph\n# Outside\n' + chart;
  const note = parseNote(raw);
  assert.equal(note.blocks[0].unclosed,false);
  assert.deepEqual(note.blocks.map(b => [b.line,b.endLine]),[[0,1],[4,6]]);
  assert.equal(replaceBlock(raw,note,0,'F\nG'), raw.replace('> > C','> > F\n> > G'));
  assert.equal(parseNote('> ~~~chords\n> C').blocks[0].unclosed,true);
});

test('S5: distinct encoded filename and heading, decode once and ignore invalid escapes', () => {
  const raw = '[Live](<Songs/Song%20C%23.md#D%23%20version>)\n[Old](Song%2523.md)\n[Bad](Song%Q.md)\n[[Song%23#Live]]';
  assert.deepEqual(parseNote(raw).links,[
    {target:'Songs/Song C#.md', alias:'Live', heading:'D# version'},
    {target:'Song%23.md', alias:'Old', heading:''},
    {target:'Song%23', alias:'', heading:'Live'}
  ]);
});

test('S5: a cache that treats # as a heading cannot redirect the song', async () => {
  const app = new App();
  const natural = app.vault.add('Songs/Song C.md',chart);
  const sharp = app.vault.add('Songs/Song C#.md',chart.replace('\nC\n','\nC#\n'));
  const list = app.vault.add('Songs/Playlist.md','[C sharp](Song%20C%23.md)');
  app.metadataCache.getFirstLinkpathDest = () => natural;
  const [track] = (await loadSet(app,list)).tracks;
  assert.equal(track.song.file,sharp);
  const missing = app.vault.add('Songs/Setlist.md','[Sharp](Missing%23.md)');
  assert.ok((await loadSet(app,missing)).tracks[0].error);
});

test('Stable block labels distinguish real headings and key captions from generated labels', () => {
  const raw = [chart,'## Live',chart,'F#m — drop D',chart,chart].join('\n');
  assert.deepEqual(parseNote(raw).blocks.map(b => b.explicitLabel),[false,true,true,false]);
});
