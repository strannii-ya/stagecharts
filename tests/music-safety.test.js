'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {document}=require('../obsidian/tests/dom.cjs');
require('../score.js');
const {bars,cues,editCue,editSection,sectionLayout,expand,transpose,warnings,endingConflict,render}=globalThis.Score;

function draw(source,options={}){
  const host=document.createElement('div');
  render(host,source,options);
  return host;
}

test('bar data separates the chord, its attached instruction and the numeric ending',()=>{
  const s='🎸\r\nA |: C | 1,2:  F#m/G#   !тише!  :| x3 3: G';
  const [,,bar,final]=bars(s);
  assert.equal(s.slice(bar.start,bar.end),'F#m/G#');
  assert.equal(s.slice(bar.cueStart,bar.cueEnd),'!тише!');
  assert.equal(s.slice(bar.ending.start,bar.ending.end),'1,2:');
  assert.deepEqual(bar.ending.passes,[1,2]);
  assert.equal(bar.minPasses,3);
  assert.equal(bar.localVolta,true);
  assert.equal(final.volta,'3');
  assert.equal(final.voltaFirst,true);
  assert.equal(bars('C|1:D|E|2:F')[2].volta,'1');
  assert.equal(bars('C|1:D|E|2:F')[2].ending,undefined);
  assert.equal(bars('C|1:D|E|2:F')[2].localVolta,false);
});

test('empty, duplicate, orphaned or overlapping endings are reported per repeat',()=>{
  for (const s of ['C | 2: D','C | 1: 2: D','C | 1: D | 1: E','|: C | 1,2: D :| 2: E','C | 1: D | 2:']){
    assert.equal(endingConflict(s),true,s);
    assert.match(warnings(s)[0],/вольт/);
  }
  assert.equal(endingConflict('|: A | 1: B :| 2: C\n|: E | 1: D :| 2: G'),false);
  assert.throws(()=>editSection('[A]\nC | 1,2: D | 3: E',0,{times:2}),/вольт/);
});

test('unmatched repeat signs cannot create an unbounded tree',()=>{
  const source='C '+':| '.repeat(2500);
  assert.match(warnings(source)[0],/вложенных реприз/);
  assert.equal(expand(source).length,4096);
});

test('instructions across endings survive edit, deletion and expansion without changing any chord',()=>{
  const base='A |: C | 1: F :|\n2: G\n3: D\nAm';
  const expected=['A','C','F','C','G','C','D','Am'];
  for(const source of [base,base.replace('\n2:','\n!Стоп!\n2:'),base.replace('\n3:','\n!Стоп!\n3:')]){
    assert.deepEqual(expand(source),expected);
    for (const replacement of ['Вместе','C','[Бридж]','']){
      if(cues(source).length) assert.deepEqual(expand(editCue(source,0,replacement)),expected);
    }
  }
  const host=draw('|: C | 1: F :|\n!Стоп!\n2: G\n!Дальше!\nAm',{expanded:true});
  assert.deepEqual(host.querySelectorAll('.sc-chord,.sc-cue').map(el=>el.textContent),['C','F','C','Стоп','G','Дальше','Am']);
});

test('an explicit single pass overrides a repeated definition and can revert to inheritance',()=>{
  for (const ending of ['[Куплет] x3','[Куплет · × 3]','Куплет х3:','[Бис] x3 как Куплет','[Куплет]']){
    const source='[Куплет] x2\nC\n'+ending;
    const once=editSection(source,1,{times:1});
    assert.deepEqual(expand(once),['C','C','C']);
    assert.equal(sectionLayout(once)[1].inherited,false);
    assert.equal(sectionLayout(once)[1].effectiveTimes,1);
    const inherited=editSection(once,1,{inherit:true});
    assert.deepEqual(expand(inherited),['C','C','C','C']);
    assert.equal(sectionLayout(inherited)[1].inherited,true);
    assert.equal(sectionLayout(inherited)[1].effectiveTimes,2);
    assert.equal(editSection(inherited,1,{inherit:true,editableCue:''}),inherited);
    assert.deepEqual(draw(once).querySelectorAll('.sc-repeat').map(el=>el.textContent),['×2','×1']);
  }
  const chain='[A] x2\nAm\n[B] как A -> [A] x1';
  assert.deepEqual(expand(chain),Array(5).fill('Am'));
});

test('a reference and a range stay separate from an editable heading instruction',()=>{
  const source='[A]\nC | G | F\n[Бис] как A, 1-2, !тише!';
  assert.deepEqual(cues(source),['тише']);
  assert.equal(editCue(source,0,'соло'),source.replace('тише','соло'));
  const plain=editCue(source,0,'');
  assert.equal(plain,source.replace(', !тише!',''));
  assert.deepEqual(cues(plain),[]);
  assert.deepEqual(expand(plain),expand(source));
  assert.equal(sectionLayout(plain)[1].editableCue,'');
  assert.equal(editSection(plain,1,{editableCue:'!тише!'}),source);
  assert.throws(()=>editSection('[A]\nC | G\n[A]',1,{editableCue:'1-1'}),/повтор/);
  const host=draw(source,{onCue(){}});
  assert.deepEqual(host.querySelectorAll('.sc-cue').map(el=>el.getAttribute('role')),[null,'button']);
});

test('repeat signs remember only bars actually played, across slices and skipped introductions',()=>{
  for(const symbol of ['%','𝄎']){
    assert.deepEqual(expand('[A]\nC | G | F\n[A] 1-2\n[B]\n'+symbol+' | Em'),['C','G','F','C','G','G','Em']);
    assert.deepEqual(expand('[A]\nC | '+symbol+' | F\n[B]\nG\n[A] -1'),['C','C','F','G','G','F']);
    assert.deepEqual(expand('[A]\nC | D\n[B]\nG\n[A] 3-4\n[C]\n'+symbol),['C','D','G','G']);
  }
});

test('common chord spellings transpose both root and bass without touching text',()=>{
  for(const suffix of ['Maj7','mMaj7','△','∆7','Δ9','MAJ7','Min7','ø7','6/9','Add9','Sus4']){
    const source='C'+suffix+'/E | Dm | G7';
    assert.equal(transpose(source,2,'C'),'D'+suffix+'/F# | Em | A7');
    assert.deepEqual(warnings(source),[]);
  }
  const plain='Bass enters | Dm\nСтоп | F\nCMaj7 | G %t';
  assert.equal(transpose(plain,2),plain);
  assert.deepEqual(warnings(plain),[]);
});

test('unrecognized music is preserved with a warning, known adjacent measures still transpose',()=>{
  for(const bad of ['C?7','X7','D/','Сm','C'+('/99'.repeat(23))+'?']){
    const source='[A]\n'+bad+' | Dm | '+bad+' | G7';
    assert.equal(transpose(source,2,'C'),'[A]\n'+bad+' | Em | '+bad+' | A7');
    assert.match(warnings(source)[0],/Строка 2/);
    assert.equal(draw(source,{semitones:2}).querySelectorAll('.sc-warning').length,1);
  }
});

test('only a standalone key caption follows the stage key, the original remains editable',()=>{
  const source='Тональность Em %t\r\nKey: Em · 4/4 %t\r\nEm | D/F#\r\nТональность Em на бис %t\r\n!Играть в Em!';
  const expected='Тональность F#m %t\r\nKey: F#m · 4/4 %t\r\nF#m | E/G#\r\nТональность Em на бис %t\r\n!Играть в Em!';
  assert.equal(transpose(source,2,'Em'),expected);
  assert.equal(draw(source,{semitones:2,key:'Em'}).querySelector('.sc-cue').textContent,'Тональность F#m');
  assert.equal(cues(source)[0],'Тональность Em');
  assert.equal(editCue(source,0,'Тональность Am'),source.replace('Тональность Em','Тональность Am'));
});
