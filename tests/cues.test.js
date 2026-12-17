'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../score.js');
const {cues,editCue,expand,sections}=globalThis.Score;

test('cue edits preserve original ranges, CRLF, whitespace, warnings and repeated music',()=>{
  const chart='[A] x2 тише\r\n|: D   !тише! | G :|\r\n   !! тише !!  %t \r\nEm | тише | D\r\n[A]';
  assert.deepEqual(cues(chart),Array(4).fill('тише'));
  const fragments=['x2 тише','D   !тише!','!! тише !!','Em | тише'];
  for(const [i,fragment] of fragments.entries()){
    assert.equal(editCue(chart,i,'тише'),chart);
    const next=editCue(chart,i,'ещё раз');
    assert.equal(next,chart.replace(fragment,fragment.replace('тише','ещё раз')));
    assert.deepEqual(expand(next),expand(chart));
  }
  assert.equal(editCue(chart,3,''),chart.replace('Em | тише | D','Em | D'));
  assert.equal(editCue(chart,1,''),chart.replace('D   !тише!','D'));
});

test('plain instructions that resemble music or a heading stay text',()=>{
  const source='[Verse]\nC | D\nтихо\nA | B7';
  for(const value of ['C','[Припев]','Verse 2 -> Chorus','Intro','|: D :|']){
    const next=editCue(source,0,value);
    assert.deepEqual(cues(next),[value]);
    assert.deepEqual(sections(next),sections(source));
    assert.deepEqual(expand(next),expand(source));
  }
  assert.equal(editCue('подсказка %c\nG',0,'Dm'),'Dm %t\nG');
  assert.equal(editCue('подсказка\n[Verse]\nG',0,''),'[Verse]\nG');
  assert.equal(editCue('D | C\r\nпауза',0,''),'D | C');
  for(const text of ['C | G','x2','строка\n[Verse]']) assert.throws(()=>editCue('Em тихо',0,text));
  assert.throws(()=>editCue('Em',0,'пауза'));
});
