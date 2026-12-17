'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {document}=require('./dom.cjs');
require('../../score.js');
const {Score}=globalThis;

function renderRows(source,options){
  const host=document.createElement('div');
  Score.render(host,source,options);
  return host.querySelectorAll('.sc-row');
}
const columnsOf=row=>Number(row.style.getPropertyValue('--sc-n'));
const fitOf=row=>row.querySelector('.sc-notes').style.getPropertyValue('--sc-fit');

test('every row keeps the full grid and an identical chord fits the same width',()=>{
  for (const columns of [2,3,4,6,8]) {
    const lines=Array.from({length:columns},(_,i)=>Array(i+1).fill('Dm7/A').join(' | '));
    const rows=renderRows(lines.join('\n'),{columns});
    assert.equal(rows.length,columns);
    rows.forEach((row,i)=>{
      assert.equal(columnsOf(row),columns);
      assert.equal(row.children.length,i+1);
      assert.ok(fitOf(row));
      assert.equal(fitOf(row),fitOf(rows.at(-1)));
    });
  }
});

test('wrapped rows and paired voltas keep their columns and no extra editor targets',()=>{
  const input='[Verse] x2\nC | Dm | G | Am | Em\n1: F\n2: G';
  const edits=[];
  const rows=renderRows(input,{columns:4,onBar:b=>edits.push(b)});
  assert.deepEqual(rows.map(row=>row.children.length),[4,1,2]);
  assert.deepEqual(rows.map(columnsOf),[4,4,4]);
  assert.equal(rows[2].querySelectorAll('.sc-volta').length,2);
  const buttons=rows.flatMap(row=>row.querySelectorAll('button.sc-bar'));
  buttons.forEach(button=>button.click());
  assert.deepEqual(edits,Score.bars(input));
});

test('a short final row of an expanded repeat begins on the same grid',()=>{
  const input='[Chorus]\n|: Em | C :| Em';
  const rows=renderRows(input,{columns:4,expanded:true});
  assert.deepEqual(rows.map(row=>row.children.length),[4,1]);
  assert.deepEqual(rows.map(columnsOf),[4,4]);
  assert.equal(fitOf(rows[1]),fitOf(rows[0]));
});
