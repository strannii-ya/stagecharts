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
const firstColumn=row=>Number(row.firstElementChild.style.getPropertyValue('--sc-col')||1);
const layout=rows=>rows.map(row=>[firstColumn(row),row.children.length]);
const fitOf=row=>row.querySelector('.sc-notes').style.getPropertyValue('--sc-fit');

test('every row keeps the full grid and an identical chord fits the same width',()=>{
  for (const columns of [2,3,4,6,8]) {
    const lines=Array.from({length:columns},(_,i)=>Array(i+1).fill('Dm7/A').join(' | '));
    const rows=renderRows(lines.join('\n'),{columns});
    assert.equal(rows.length,columns);
    rows.forEach((row,i)=>{
      assert.equal(columnsOf(row),columns);
      assert.equal(firstColumn(row),1);
      assert.equal(row.children.length,i+1);
      assert.ok(fitOf(row));
      assert.equal(fitOf(row),fitOf(rows.at(-1)));
    });
  }
});

test('equal first and second endings line up by bar count, even when both fit on one row',()=>{
  for(const last of ['F7 Bbm','F7 (2/4)']){
    const input='[Chorus]\n|: Bbm Ebm | Ab7 Db | Gb C | 1: F7 Db C :|\n2: '+last;
    for(const columns of [4,6,8]){
      const rows=renderRows(input,{columns});
      assert.deepEqual(layout(rows),[[1,4],[4,1]]);
      assert.deepEqual(rows.map(r=>r.querySelector('.sc-number').textContent),['1.','2.']);
    }
  }
});

test('two-bar endings keep their source offsets, buttons and selection in the editor',()=>{
  const input='|: Em | G/D | 1: Cmaj7 | B7 :| 2: Am7 | D || G';
  const bars=Score.bars(input),edits=[];
  const rows=renderRows(input,{columns:4,onBar:b=>edits.push(b),selected:[bars[4].start]});
  assert.deepEqual(layout(rows),[[1,4],[3,2],[1,1]]);
  assert.deepEqual(rows.map(row=>row.querySelectorAll('.sc-volta').length),[2,2,0]);
  const buttons=rows.flatMap(row=>row.querySelectorAll('button.sc-bar'));
  assert.deepEqual(buttons.filter(b=>b.classList.contains('sc-selected')).map(b=>b.dataset.start),[String(bars[4].start)]);
  buttons.forEach(button=>button.click());
  assert.deepEqual(edits,bars);
});

test('an ending starting in column one stays there after wrapped lines',()=>{
  const input='[Verse] x2\nC | Dm | G | Am | Em\n1: F\n2: G';
  const rows=renderRows(input,{columns:4});
  assert.deepEqual(layout(rows),[[1,4],[1,1],[1,1],[1,1]]);
  assert.deepEqual(rows.map(columnsOf),[4,4,4,4]);
});

test('a pair moves to fresh rows when the first ending would split, then the next repeat starts independently',()=>{
  const rows=renderRows('|: C | D | E | 1: G | F :| 2: Am | G\n|: C | 1: F :| 2: G',{columns:4});
  assert.deepEqual(layout(rows),[[1,3],[1,2],[1,2],[1,2],[2,1]]);
});

test('unequal, multiple, shared and unrelated endings keep the ordinary layout',()=>{
  for(const [input,expected] of [
    ['|: G | 1: C :|\n2: D | E',[[1,4]]],
    ['|: G | Am | 1: C :|\n2: D | E',[[1,3],[1,2]]],
    ['|: G | Am | 1: C | F :|\n2: D',[[1,4],[1,1]]],
    ['|: G | 1: C :| 2: D | 3: E',[[1,4]]],
    ['|: G | 1,2: C :| x3 3: D',[[1,3]]],
    ['|: C | 1: D :| || |: 2: F :|',[[1,3]]]
  ]) assert.deepEqual(layout(renderRows(input,{columns:4})),expected,input);
});

test('expanded endings follow playing order with no gaps or brackets',()=>{
  const rows=renderRows('|: G | 1: C :| 2: D',{columns:3,expanded:true});
  assert.deepEqual(layout(rows),[[1,3],[1,1]]);
  assert.deepEqual(rows.map(row=>row.textContent),['GCG','D']);
  assert.ok(rows.every(row=>!row.querySelector('.sc-volta')));
});

test('a short final row of an expanded repeat begins on the same grid',()=>{
  const input='[Chorus]\n|: Em | C :| Em';
  const rows=renderRows(input,{columns:4,expanded:true});
  assert.deepEqual(rows.map(row=>row.children.length),[4,1]);
  assert.deepEqual(rows.map(columnsOf),[4,4]);
  assert.equal(fitOf(rows[1]),fitOf(rows[0]));
});
