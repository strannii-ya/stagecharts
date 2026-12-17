'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {parseNote, replaceBlock} = require('../notation.js');
const LF = (...lines) => lines.join('\n');
const CRLF = (...lines) => lines.join('\r\n');
const chart = '~~~chords\nAm | E\n~~~';

test('YAML, single-quoted title, inline accidentals and untouched surroundings', () => {
  const before = CRLF('\uFEFF---',"title: 'The Band''s Song'     # comment",'key: F#m # keep',
    'other:', '  key: D', '---', '[[Lyrics]]', '', '~~~chords', '');
  const after = CRLF('', '~~~', '%% private %%', '![Audio](clip.mp3)');
  const raw = before + CRLF('','[Verse] x2','\tA | C#m  ', '') + after;
  const note = parseNote(raw, 'File');
  assert.equal(note.title,"The Band's Song");
  assert.equal(note.key,'F#m');
  assert.equal(note.blocks.length,1);
  assert.equal(note.blocks[0].source,'\n[Verse] x2\n\tA | C#m  \n');
  assert.equal(note.blocks[0].line,8);
  assert.equal(replaceBlock(raw,note,0,note.blocks[0].source,'F♯m'),raw);
  assert.equal(replaceBlock(raw,note,0,'G | Bb\nBbm | D7','C#m'),
    before.replace('F#m','"C#m"') + CRLF('G | Bb','Bbm | D7') + after);
});

test('nested callout alternatives retain their own key, blanks and quote depth', () => {
  const before = LF('---','key: Bb','---',chart,'','> [!info]- Alternatives','>','> > Fm — оригинал','> >','> > ```chordsheet','> > Fm | C7','> >','');
  const after = LF('','> > ```','> >','> after','untouched');
  const raw = before + '> > Gm7b5 | C7' + after;
  const note = parseNote(raw,'03 Sample');
  assert.equal(note.title,'Sample');
  assert.deepEqual(note.blocks.map(b=>b.key),['Bb','Fm']);
  assert.equal(note.blocks[1].label,'Fm — оригинал');
  assert.equal(note.blocks[1].source,'Fm | C7\n\nGm7b5 | C7');
  assert.equal(replaceBlock(raw,note,1,'Fm | C7\n\nDb | Eb\nF | G'), before + '> > Db | Eb\n> > F | G' + after);
});

test('set list keeps aliases, headings, repetitions and markdown links in order', () => {
  const raw = LF('---','source: "[[Not a song]]"','---','# Show',
    '1. [[Subfolder/One#A|First]]','- [[Two]]','1) [[Subfolder/One]]','[Name](Other%20song.md#Intro)',
    '<!-- [[hidden]] -->', '%% [[hidden]]','[[hidden]] %%','`[[inline code]]`','![[clip.mp3]]',
    '~~~js','[[not a song]]','```chords','```','~~~','[Web](https://example.com)', '\\[[escaped]]', '# [[Encore]]');
  const note = parseNote(raw,'Set');
  assert.equal(note.blocks.length,0);
  assert.deepEqual(note.links,[
    {target:'Subfolder/One', alias:'First', heading:'A'}, {target:'Two', alias:'', heading:''},
    {target:'Subfolder/One', alias:'', heading:''}, {target:'Other song.md', alias:'Name', heading:'Intro'},
    {target:'Encore',alias:'',heading:''}
  ]);
});

test('inline set with several headings, distinct fence types, unclosed final chart', () => {
  const raw = LF('#### 1 First','',chart,'2. Second','```stagecharts','[[not a song]]','```','3. Third','~~~chord','Bb');
  const note = parseNote(raw);
  assert.deepEqual(note.blocks.map(b=>b.label),['First','Second','Third']);
  assert.equal(note.blocks[0].heading,'1 First');
  assert.deepEqual(note.blocks.map(b=>b.closed),[true,true,false]);
  assert.deepEqual(note.links,[]);
  assert.equal(replaceBlock(raw,note,2,'G | C'),raw.slice(0,-2)+'G | C');
  assert.equal(parseNote(replaceBlock(raw,note,2,'G | C\n')).blocks[2].source,'G | C\n');
});

test('unambiguous key hints work, first chord and conflicting hints are not guesses', () => {
  assert.equal(parseNote(chart).key,'');
  assert.equal(parseNote('Тональность: F♯m\n'+chart).key,'F#m');
  const raw = '~~~chords\nТональность Ebm · 4/4 %t\nC\n~~~';
  assert.equal(parseNote(raw).key,'Ebm');
  assert.equal(parseNote('Key: Dm\n'+raw).key,'');
  const note = parseNote(raw);
  const cleared = replaceBlock(raw,note,0,note.blocks[0].source,'');
  assert.equal(parseNote(cleared).key,'');
  assert.ok(cleared.endsWith(raw));
});

test('unrelated YAML fields are preserved and duplicate destinations fail safely', () => {
  const raw = LF('---','key:', '  table: [1, 2]', '---', chart);
  assert.equal(replaceBlock(raw,parseNote(raw),0,'Am | E','G'), '---\nstagecharts-key: "G"\n'+raw.slice(4));
  const duplicate = LF('---','key: Dm','key: Gm','---',chart);
  assert.throws(()=>replaceBlock(duplicate,parseNote(duplicate),0,'Am | E','A'), /key/);
  const used = LF('---','key: [1]','stagecharts-key: [2]','---',chart);
  assert.throws(()=>replaceBlock(used,parseNote(used),0,'Am | E','A'), /key/);
});

test('appending a chart preserves prose and creates a safe fenced region', () => {
  const raw = CRLF('\uFEFFDraft','','notes and [[lyrics]]');
  const expected = CRLF('\uFEFF---','key: "F#"','---','','Draft','','notes and [[lyrics]]','','```stagecharts','F# | D#m','B | C#','```','');
  assert.equal(replaceBlock(raw,parseNote(raw),0,'F# | D#m\nB | C#','F#'),expected);
  assert.equal(replaceBlock('',parseNote(''),0,'C',''),'```stagecharts\nC\n```\n');
  const empty = '~~~chords\n~~~';
  assert.equal(replaceBlock(empty,parseNote(empty),0,'A'), '~~~chords\nA\n~~~');
});

test('stale source, wrong index, ambiguous fences and invalid input never produce patches', () => {
  const note = parseNote(chart);
  assert.throws(()=>replaceBlock(chart+'!',note,0,'C'), /изменилась/);
  assert.throws(()=>replaceBlock(chart,note,1,'C'));
  assert.throws(()=>replaceBlock(chart,note,0,'C\n~~~\nprose'));
  assert.throws(()=>replaceBlock(chart,note,0,'C','not-a-key'));
  assert.throws(()=>replaceBlock(chart,note,0,'C\0'));
  const unfinished = '~~~javascript\nlet a=1;';
  assert.throws(()=>replaceBlock(unfinished,parseNote(unfinished),0,'C'));
  const broken = '---\nkey: Dm\n'+chart;
  assert.throws(()=>replaceBlock(broken,parseNote(broken),0,'C'));
});
