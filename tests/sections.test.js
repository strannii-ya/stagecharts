'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../score.js');
const {sections,editSection,expand}=globalThis.Score;

test('only visible headings have editor indices and a no-op preserves every byte',()=>{
  const raw='---\n[Skip]\n---\nEm | G\n[Caption] %t\n[ · пусто]\n[ Intro ] 2×, тихо  %c\nC\n[Куплет · х 3] бас\n[Куплет]\n';
  const parts=sections(raw);
  assert.deepEqual(parts,[
    {name:'Intro',times:2,cue:'тихо'},
    {name:'Куплет',times:3,cue:'бас'},
    {name:'Куплет',times:1,cue:''}
  ]);
  parts.forEach((part,index)=>assert.equal(editSection(raw,index,part),raw));
  assert.equal(editSection(raw,1,{times:'99',cue:'!Стоп!'}),raw.replace('х 3] бас','х 99] !Стоп!'));
});

test('edits preserve header syntax, repeats in the bars, whitespace, comments and CRLF',()=>{
  const raw='🎸\r\n   [ Verse  ]   2х,  один   %c \r\n |: F#m | C# :| x3\r\n[Другой · × 2 · тихо]\r\nA | B\r\n';
  assert.equal(editSection(raw,0,{name:'Куплет',times:4,cue:'все'}),
    raw.replace('Verse  ]   2х,  один','Куплет  ]   4х,  все'));
  assert.equal(editSection(raw,1,{times:1}),raw.replace('× 2 · ',''));
  assert.equal(editSection(raw,1,{cue:''}),raw.replace(' · тихо',''));
  assert.equal(editSection(raw,1,{name:'Игра',times:1,cue:''}),raw.replace('Другой · × 2 · тихо','Игра'));
  const plain='[Solo]\nEm | D/F#';
  const repeated=editSection(plain,0,{times:2,cue:'!Вместе!'});
  assert.equal(repeated,'[Solo] x2 !Вместе!\nEm | D/F#');
  assert.deepEqual(expand(repeated),['Em','D/F#','Em','D/F#']);
  assert.equal(editSection(repeated,0,{times:1,cue:''}),plain);
});

test('rename follows only the matching definition, including short returns and aliases',()=>{
  const raw='[A]\nC | G\n[a] 2-2\n[Соло · как A, тихо]\n[A]\nD\n[A] ×2';
  const one=editSection(raw,0,{name:'Интро'});
  const two=editSection(raw,3,{name:'Бридж'});
  assert.equal(one,'[Интро]\nC | G\n[Интро] 2-2\n[Соло · как Интро, тихо]\n[A]\nD\n[A] ×2');
  assert.equal(two,'[A]\nC | G\n[a] 2-2\n[Соло · как A, тихо]\n[Бридж]\nD\n[Бридж] ×2');
  assert.deepEqual(expand(one),expand(raw));
  assert.deepEqual(expand(two),expand(raw));
  assert.equal(editSection(raw,4,{times:3}),raw.replace('×2','×3'));
  const numbered='[Verse 1]\nG | F\n[Verse 2 · как Verse 1]\n[Verse 3]';
  const renamed=editSection(numbered,0,{name:'Куплет'});
  assert.equal(renamed,'[Куплет]\nG | F\n[Verse 2 · как Куплет]\n[Куплет 3]');
  assert.deepEqual(expand(renamed),expand(numbered));
  assert.equal(editSection(numbered,0,{name:'Куплет 1'}),'[Куплет 1]\nG | F\n[Verse 2 · как Куплет 1]\n[Куплет 3]');
});

test('renaming a return or editing its cue keeps the original measures, including a partial repeat',()=>{
  const raw='[Куплет]\nAm | D\n[Куплет]\n[Соло] как Куплет\n[Куплет] 2-2';
  const changed=editSection(raw,1,{name:'Финал'});
  assert.equal(changed,raw.replace('[Куплет]\n[Соло]','[Финал] как Куплет\n[Соло]'));
  assert.deepEqual(expand(changed),expand(raw));
  assert.deepEqual(expand(editSection(raw,2,{cue:'тише'})),expand(raw));
  assert.deepEqual(expand(editSection(raw,3,{name:'Кода'})),expand(raw));
});

test('reject invalid fields, hidden syntax and ambiguous reference changes',()=>{
  const raw='[A]\nC\n[B]\nD\n[A]';
  for (const name of ['', ' ', '[B]', 'A · x3', 'A\nG', 'A\rD', 123, null]) {
    assert.throws(()=>editSection(raw,0,{name}),/название/);
  }
  for (const times of [0, -1, 100, 'x2', '3.5', NaN, true, null]) {
    assert.throws(()=>editSection(raw,0,{times}),/проходов/);
  }
  for (const cue of ['текст\n[A]', '\x00', 'x3', '%t', 'тихо %c']) {
    assert.throws(()=>editSection(raw,0,{cue}),/пометку/);
  }
  assert.throws(()=>editSection(raw,0,{name:'B'}),/повтор/);
  assert.throws(()=>editSection(raw,1,{name:'A'}),/повтор/);
  assert.throws(()=>editSection('[A]\nC\n[Пауза]',0,{name:'Пауза'}),/повтор/);
  assert.throws(()=>editSection(raw,3,{name:'C'}),/часть/);
});

test('plain legacy headings work with decorated names, counts, comments and references',()=>{
  const text='  Куплет:\r\nAm | D\r\nПред-припев (быстро):\r\nEm\r\nПоследний припев:\r\nC | G\r\nПроигрыш 2 x2, модуляция:\r\nB\r\nПроигрыш как куплет';
  assert.deepEqual(sections(text),[
    {name:'Куплет',times:1,cue:''},
    {name:'Пред-припев (быстро)',times:1,cue:''},
    {name:'Последний припев',times:1,cue:''},
    {name:'Проигрыш 2',times:2,cue:'модуляция'},
    {name:'Проигрыш',times:1,cue:'как куплет'}
  ]);
  assert.deepEqual(expand(text),['Am','D','Em','C','G','B','B','Am','D']);
  assert.equal(editSection(text,3,{times:3}),text.replace('x2','x3'));
  assert.equal(editSection(text,2,{name:'Кода'}),text.replace('Последний припев','Кода'));
  assert.equal(editSection(text,1,{name:'Часть A'}),text.replace('Пред-припев (быстро):','[Часть A]'));
  assert.deepEqual(expand(editSection(text,0,{name:'Строфа'})),expand(text));
  assert.deepEqual(sections('INTRO\nG | C\nКуплет/припев:\nF | G\nVerse 2:' ).map(s=>s.name),['INTRO','Куплет/припев','Verse 2']);
});

test('plain heading detection preserves free text, explicit notes, Coda symbols and repeat barlines',()=>{
  const text='Куплет начинается здесь\nКуплет: %t\nПрипев как будто | G\n!Стоп!\nCoda\n|: C | D :|\n1: G';
  assert.deepEqual(sections(text),[]);
  assert.deepEqual(globalThis.Score.bars(text).map(b=>b.text),['Coda','C','D','G']);
});
