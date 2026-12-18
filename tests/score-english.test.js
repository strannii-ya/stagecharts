'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {compileFunction}=require('node:vm');
const {document}=require('../obsidian/tests/dom.cjs');

// Keep each language in its own scope, as in the Obsidian bundle.
const script=compileFunction(readFileSync(require.resolve('../score.js'),'utf8'),['globalThis','document']);
function load(stagechartsTranslate){
  const scope={stagechartsTranslate};
  script(scope,document);
  return scope.Score;
}
const ru=load(), en=load((_,english)=>english);

test('English and Russian references share one grammar and retain their cue indices',()=>{
  const chart='[Chorus] x2\r\nC | G | F\r\n[Tag] x1 as Chorus, 2-3, !Cut! -> [Бис] как Chorus, 1-2, тише';
  for(const score of [en,ru]){
    const [,tag,encore]=score.sectionLayout(chart);
    assert.equal(tag.ref,0);
    assert.equal(tag.inherited,false);
    assert.equal(encore.ref,0);
    assert.equal(encore.inherited,true);
    assert.deepEqual(score.expand(chart),['C','G','F','C','G','F','G','F','C','G']);
    assert.deepEqual(score.cues(chart),['Cut','тише']);
    assert.equal(score.editCue(chart,0,'Hold'),chart.replace('Cut','Hold'));
    assert.equal(score.editCue(chart,1,'мягче'),chart.replace('тише','мягче'));
    assert.equal(score.editSection(chart,0,{name:'Hook'}),chart.replaceAll('Chorus','Hook'));
  }
});

test('only newly generated references use the UI language',()=>{
  const chart='[Chorus] x2\nG | D | A\n[Chorus] 1-2, softer';
  for(const [score,word] of [[en,'as'],[ru,'как']]){
    const edited=score.editSection(chart,1,{name:'Tag'});
    assert.equal(edited,chart.replace('[Chorus] 1-2','[Tag] '+word+' Chorus, 1-2'));
    for(const reader of [en,ru]){
      assert.deepEqual(reader.expand(edited),score.expand(chart));
      assert.equal(reader.editSection(edited,1,{times:3}),edited.replace('[Tag]','[Tag] x3'));
      assert.equal(reader.editSection(edited,1,{name:'Last'}),edited.replace('[Tag]','[Last]'));
    }
  }
  assert.throws(()=>en.editSection('[A, B]\nG\n[A, B]',1,{name:'Tag'}),/section is repeated/);
});

test('numbered aliases survive renaming and copying without changing their target',()=>{
  const chart='[Verse]\nG\n[Tag] AS  Verse 2, 1-2';
  const renamed=en.editSection(chart,0,{name:'Hook'});
  assert.equal(renamed,chart.replaceAll('Verse','Hook'));
  const copied=en.copySection(chart,0);
  assert.equal(copied,'[Verse]\nG\n[Verse 3]\nG\n[Tag] AS  Verse 2, 1-2');
  assert.equal(en.sectionLayout(copied)[2].ref,0);
});

test('ordinary English instructions starting with as remain editable verbatim',()=>{
  const chart='[Verse] as softly as possible\nG\n[Verse] as softly as possible\n[Tag] As always';
  assert.deepEqual(en.cues(chart),['as softly as possible','as softly as possible','As always']);
  assert.deepEqual(en.expand(chart),['G','G']);
  assert.equal(en.editSection(chart,0,{name:'Hook'}),chart.replaceAll('[Verse]','[Hook]'));
  assert.equal(en.editSection(chart,1,{name:'Last'}),chart.replace('G\n[Verse]','G\n[Last] as Verse,'));
  assert.equal(en.editCue(chart,2,'as before'),chart.replace('As always','as before'));
  assert.deepEqual(en.cues('Verse, as quietly as possible\nG | A\nFirst time %t'),
    ['Verse, as quietly as possible','First time']);
});

test('notation warnings and validation messages follow the host language',()=>{
  assert.match(en.warnings('[Intro]\nC?7 | Am')[0],/^Line 2\. Unrecognized chord “C\?7”/);
  assert.match(ru.warnings('[Intro]\nC?7 | Am')[0],/^Строка 2\./);
  assert.match(en.warnings('C | 2: D')[0],/^Check the endings/);
  assert.match(en.warnings('|: '.repeat(41)+'C')[0],/^Too many nested repeats/);
  assert.throws(()=>en.editCue('[A] Hold',0,'new\nline'),/single line/);
  assert.throws(()=>en.editCue('[A] Hold',1,'Stop'),/cue could not be found/);
  assert.throws(()=>en.editSection('[A]',1,{}),/section could not be found/);
  assert.throws(()=>en.editSection('[A]',0,{name:'[B]'}),/without brackets/);
  assert.throws(()=>en.editSection('[A]',0,{times:100}),/from 1 to 99/);
  assert.throws(()=>en.editSection('[A]\nC\n1: G\n2: A',0,{times:1}),/at least 2 passes/);
});

test('interactive bars and cues have translated accessible labels, preserving the cue text',()=>{
  const host=document.createElement('div'), chart='[A]\nC !Вместе! | D';
  en.render(host,chart,{onBar:()=>{},onCue:()=>{},insertOffset:chart.length});
  assert.deepEqual(host.querySelectorAll('[aria-label]').map(el=>el.getAttribute('aria-label')),
    ['Bar C','Edit cue · Вместе','Bar D','New bar position']);
});
