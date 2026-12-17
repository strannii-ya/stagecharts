'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,btn,click}=require('./host.cjs');

test('bar alignment previews and persists independently of line length and repeat signs',async t=>{
  const p=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{p.unload();document.body.replaceChildren();});
  const source='[Куплет]\n|: Em G | D :|\nC';
  const text='~~~stagecharts\n'+source+'\n~~~';
  const file=p.app.vault.add('Song.md',text);
  p.app.workspace.show(file);
  await p.onload();await p.runCommand('open');
  const inline=document.body.createDiv();
  await p.fences.stagecharts(source,inline,{sourcePath:file.path,addChild(){}});
  const score=parent=>modals.at(-1).contentEl.querySelector(parent+' .sc-score');
  const align=el=>el.getAttribute('data-stc-align');
  assert.equal(align(score('.stc-paper')),'center');
  await click('Тональность и вид');
  for(const [label,value] of [['Слева','left'],['По центру','center'],['Слева','left']]){
    await click(label);
    assert.equal(btn(label).getAttribute('aria-pressed'),'true');
    assert.equal(align(score('.stc-spacing-preview')),value);
    const sheet=score('.stc-paper');
    assert.equal(align(sheet),value);
    assert.deepEqual(sheet.querySelectorAll('.sc-row').map(r=>r.children.length),[2,1]);
    assert.equal(sheet.querySelectorAll('.sc-start .sc-chord').length,2);
    assert.equal(sheet.querySelector('.sc-end').textContent,'D');
  }
  await click('Готово');await p.jobs;
  assert.equal(p.saved.at(-1).chordAlign,'left');
  assert.equal(align(inline.querySelector('.sc-score')),'left');
  await click('Выйти');await p.runCommand('open');
  assert.equal(align(score('.stc-paper')),'left');
  await click('Редактировать');
  assert.equal(align(score('.be-chart')),'left');
  await click('Текст');
  assert.equal(align(score('.stce-preview')),'left');
  assert.equal(file.text,text);
  assert.equal(p.app.vault.writes.length,0);
});
