'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { document } = require('../obsidian/tests/dom.cjs');
require('../score.js');
require('../bars.js');
const { BarEditor, Score } = globalThis;
const left = 'Переместить такт влево', right = 'Переместить такт вправо';

function edit(source, index) {
  const host = document.createElement('div'), changes = [];
  BarEditor.mount(host,{text:source,scrollInChart:true,layout:{onCue(){}},onChange(text) {
    source = text;
    changes.push(text);
  }});
  function button(label) {
    const el = host.querySelectorAll('button').find(b=>(b.getAttribute('aria-label')||b.textContent)===label);
    assert.ok(el,'Missing button '+label+' in '+host.textContent);
    return el;
  }
  function tap(...actions) {
    for (const action of actions) {
      const el = button(action);
      assert.equal(el.disabled,false,action);
      el.click();
    }
  }
  host.querySelectorAll('.sc-notes')[index].click();
  tap('Такт');
  return {
    tap, button, changes, get source() { return source; },
    get warning() { return host.querySelector('.be-error').textContent; },
    get selected() { return host.querySelectorAll('.sc-bar').findIndex(el=>el.classList.contains('sc-selected')); }
  };
}

test('left/right follow the selection and swap full bars across rows without moving standalone cues',()=>{
  const initial='[A]\r\nC | F#m7/A G   !тихо! %c\r\n!Стоп!\r\n  D !раз! | E';
  const chart=edit(initial,1);
  chart.tap(right);
  assert.equal(chart.source,'[A]\r\nC | D !раз! %c\r\n!Стоп!\r\n  F#m7/A G   !тихо! | E',chart.warning);
  assert.equal(chart.selected,2);
  chart.tap(right);
  assert.equal(chart.source,'[A]\r\nC | D !раз! %c\r\n!Стоп!\r\n  E | F#m7/A G   !тихо!');
  assert.equal(chart.selected,3);
  assert.ok(chart.button(right).disabled);
  chart.tap(left,left);
  assert.equal(chart.source,initial);
  assert.equal(chart.changes.length,4);
  chart.tap(left);
  assert.equal(chart.selected,0);
  assert.ok(chart.button(left).disabled);
});

test('identical bars still advance the selection, with no empty history entries',()=>{
  const chart=edit('C | C | D',0);
  chart.tap(right);
  assert.equal(chart.selected,1);
  assert.deepEqual(chart.changes,[]);
  chart.tap(right);
  assert.equal(chart.source,'C | D | C');
  const only=edit('Am',0);
  assert.ok(only.button(left).disabled && only.button(right).disabled);
});

test('the repeat, alternate endings, count and accents keep their respective positions',()=>{
  const chart=edit('A |: C | 1,2: D > !тише! :| x3 3: E',2);
  chart.tap(right);
  assert.equal(chart.source,'A |: C | 1,2: E :| x3 3: D > !тише!',chart.warning);
  assert.deepEqual(Score.expand(chart.source),['A','C','E','C','E','C','D >']);
  chart.tap(left,left,left);
  assert.equal(chart.source,'D > !тише! |: A | 1,2: C :| x3 3: E');
});

test('crossing a section boundary requires confirmation in either direction',()=>{
  const original='[Verse]\nD | C\n[Break] -> [Chorus]\nG | E';
  const chart=edit(original,1);
  chart.tap(right);
  assert.match(chart.warning,/разных частей/);
  assert.deepEqual(chart.changes,[]);
  chart.tap('Отмена');
  assert.equal(chart.selected,1);
  chart.tap(right,'Переместить');
  assert.equal(chart.source,'[Verse]\nD | G\n[Break] -> [Chorus]\nC | E');
  assert.equal(chart.selected,2);
  chart.tap(left,'Переместить');
  assert.equal(chart.source,original);
});

test('a changed % or 𝄎 requires confirmation, including later returns and alternative endings',()=>{
  for(const [source,index] of [
    ['C | D | % | E',0],
    ['A | C | 𝄎 | E',1],
    ['|: C | D | 1: E :| 2: %',0],
    ['[A]\nC | D | E\n[A] 1-2\n[B]\n%',0]
  ]){
    const chart=edit(source,index);
    chart.tap(right);
    assert.equal(chart.source,source);
    assert.match(chart.warning,/знаком повтора/,source);
    chart.tap('Переместить');
    assert.notDeepEqual(Score.repeatValues(chart.source),Score.repeatValues(source));
  }
  const unrelated=edit('C | D | E | %',0);
  unrelated.tap(right);
  assert.equal(unrelated.source,'D | C | E | %');
});

test('a leading % or a cue that would turn into a repeat marker is rejected',()=>{
  const percent=edit('C | % | G',1);
  percent.tap(left);
  assert.match(percent.warning,/предыдущий такт/);
  assert.deepEqual(percent.changes,[]);
  const cue=edit('C x2 | G',0);
  cue.tap(right);
  assert.match(cue.warning,/разметка/);
  assert.deepEqual(cue.changes,[]);
});
