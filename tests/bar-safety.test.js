'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { document } = require('../obsidian/tests/dom.cjs');
require('../score.js');
require('../bars.js');
const { Score, BarEditor } = globalThis;

// Run the same tap handlers as the plugin, independent of Obsidian and the vault.
function editor(text) {
  const host = document.createElement('div');
  let source = text;
  const changes = [];
  BarEditor.mount(host, { text, scrollInChart: true, onChange(s) {
    source = s;
    changes.push(s);
  } });
  function tap(...actions) {
    for (const label of actions) {
      const button = typeof label === 'number'
        ? host.querySelectorAll('.sc-notes')[label]
        : host.querySelectorAll('button').find(b => (b.getAttribute('aria-label') || b.textContent) === label);
      assert.ok(button && !button.disabled, 'Missing button ' + label + ' in ' + host.textContent);
      button.click();
    }
  }
  return {
    tap, changes, get source() { return source; },
    get warning() { return host.querySelector('.be-error').textContent; }
  };
}

test('a cue stays attached across insertion, replacement, duplication, accent and repeat edits', () => {
  const original = '🎵 Вход\r\nC | D  !тихо! | G %c\r\n[Кода]\r\nAm';
  for (const [actions, replacement] of [
    [['Новый такт справа', 'E', 'Готово'], 'D  !тихо! | E'],
    [['F', 'Готово'], 'F  !тихо!'],
    [['Такт', 'Дублировать'], 'D  !тихо! | D  !тихо!'],
    [['Такт', 'Акцент >'], 'D >  !тихо!']
  ]) {
    const chart = editor(original);
    chart.tap(1, ...actions);
    assert.equal(chart.source, original.replace('D  !тихо!',replacement),chart.warning);
    assert.equal(chart.changes.length,1);
  }
  const chart = editor(original);
  chart.tap(1, 'Реприза', 'Поставить');
  assert.equal(chart.source, original.replace('| D  !тихо! |', '|: D  !тихо! :|'),chart.warning);
  assert.deepEqual(Score.expand(chart.source), ['C','D','D','G','Am']);
  chart.tap(1, 'Реприза', 'Больше проходов', 'Изменить');
  assert.match(chart.source, /D  !тихо! :\| x3/);
  chart.tap(1, 'Реприза', 'Снять');
  assert.equal(chart.source,original);
});

test('deleting an annotated bar requires confirmation and removes only its own cue', () => {
  for (const [source,index,expected] of [
    ['C !раз! | D !два! | G !три!',0,'D !два! | G !три!'],
    ['C !раз! | D !два! | G !три!',1,'C !раз! | G !три!'],
    ['C !раз! | D !два! | G !три!',2,'C !раз! | D !два!'],
    ['C\r\n  D !два! %c\r\nG',1,'C\r\nG']
  ]) {
    const chart = editor(source);
    chart.tap(index, 'Такт', 'Удалить');
    assert.equal(chart.changes.length,0);
    assert.match(chart.warning,/пометка/);
    chart.tap('Отмена');
    assert.equal(chart.source,source);
    chart.tap('Удалить','Удалить с пометкой');
    assert.equal(chart.source,expected,chart.warning);
    assert.equal(chart.changes.length,1);
  }
});

test('simple alternate endings can be added, removed and recreated in a local repeat', () => {
  const chart = editor('A |: C | D :| E');
  chart.tap(2,'Такт','1-ю вольту',3,'Такт','2-ю вольту');
  assert.equal(chart.source,'A |: C | 1: D :| 2: E',chart.warning);
  assert.deepEqual(Score.expand(chart.source),['A','C','D','C','E']);
  chart.tap(3,'Такт','Снять 2-ю вольту',2,'Такт','Снять 1-ю вольту');
  assert.equal(chart.source,'A |: C | D :| E',chart.warning);
  chart.tap(1,'Реприза',2,'Снять');
  assert.equal(chart.source,'A | C | D | E',chart.warning);
});

test('unsafe volta and repeat actions preserve the source and report why', () => {
  for (const [source,actions] of [
    ['C | 1,2: D | 3: E',[1,'Такт','1-ю вольту']],
    ['C | 1,2: D | 3: E',[2,'Такт','2-ю вольту']],
    ['C | 1: D | 2: E',[1,'Такт','Удалить']],
    ['C | 1: D | 2: E',[2,'Такт','1-ю вольту']],
    ['C | 1: D | E',[2,'Такт','1-ю вольту']],
    ['A |: C | D :| E',[3,'Такт','2-ю вольту']],
    ['A |: C | 1: D :| 2: E',[2,'Такт','Снять 1-ю вольту']],
    ['A | B |: C | 1: D :| 2: E',[2,'Реприза',3,'Снять']],
    ['A | B |: C | 1: D :|\n!Стоп!\n2: E',[3,'Реприза',2,'Снять']],
    ['A |: C | 1,2: D :| x3 3: E',[1,'Реприза',2,'Меньше проходов','Изменить']],
    ['C | 1: D | 2: E | 3: F x3',[0,'Реприза',3,'Меньше проходов','Изменить']],
    ['[Куплет] x2\nC | D\nE в первый раз\nF во второй раз',[2,'Такт','2-ю вольту']]
  ]) {
    const chart = editor(source);
    chart.tap(...actions);
    assert.deepEqual(chart.changes,[],source);
    assert.match(chart.warning,/вольт|проход/i,source);
  }
});

test('a row repeat can be edited as a whole but not silently shortened', () => {
  for (const suffix of ['x 3', '3х', '×3 %c', 'x3 %c\r\nF', '| x3']) {
    const original = 'C | D | E !тихо! ' + suffix;
    const chart = editor(original);
    chart.tap(1,'Реприза',2,'Поставить');
    assert.equal(chart.source,original);
    assert.match(chart.warning,/повтор/);
    chart.tap('Отмена',0,'Реприза',2,'Больше проходов','Изменить');
    assert.equal(chart.source,original.replace('3','4'),chart.warning);
  }
});

test('compact and doubled separators survive repeat count changes and removal', () => {
  for (const [source,result] of [
    ['A|:C|D:|E','A|C|D| E'],
    ['A | |: C | D :| | E','A | C | D | E'],
    ['A || |: C | D :| || E','A || C | D || E']
  ]) {
    const chart = editor(source);
    chart.tap(1,'Реприза',2,'Больше проходов','Изменить');
    assert.deepEqual(Score.expand(chart.source),['A','C','D','C','D','C','D','E'],chart.warning);
    chart.tap(1,'Реприза',2,'Снять');
    assert.equal(chart.source,result,chart.warning);
  }
});
