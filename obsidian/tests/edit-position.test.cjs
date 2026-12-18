'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,notices,click,tick,btn}=require('./host.cjs');
const note=s=>'~~~stagecharts\n'+s+'\n~~~';
const press=async(...steps)=>{for (const step of steps) await click(step);};

async function setup(t,source,mode='edit'){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {workspace,vault}=plugin.app;
  const file=vault.add('01 Тест.md',note(source));
  workspace.show(file);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  if(mode) await plugin.runCommand(mode);
  const get=s=>plugin.active?.contentEl.querySelector(s);
  const all=s=>plugin.active.contentEl.querySelectorAll(s);
  const selected=()=>all('.be-chart .sc-selected').map(b=>b.textContent);
  const chords=()=>all('.be-chart .sc-bar').map(b=>b.querySelector('.sc-notes').textContent);
  return {plugin,vault,workspace,file,get,all,selected,chords};
}

test('unselected plus appends a new line and the dashed insertion cell never enters the saved document',async t=>{
  const {get,file,vault,selected}=await setup(t,'[Куплет]\nAm | C\n[Кода]\nG');
  assert.match(get('.be-tray .be-sub').textContent,/в конце «Кода»/);
  assert.match(btn('+ Такт').textContent,/конец/);
  await click('Добавить такт в конце');
  const slot=get('.sc-insertion');
  assert.equal(slot.closest('.sc-part').querySelector('.sc-title').textContent,'Кода');
  assert.equal(slot.parentElement.children.length,1);
  assert.deepEqual(selected(),['+']);
  assert.equal(get('.be-chart').textContent.includes('N.C.'),false);
  await press('Готово','+ Такт','Сохранить');
  assert.equal(vault.writes.length,0);
  await press('Редактировать','+ Такт');
  await click('B',get('.be-keys'));
  await click('Сохранить');
  assert.equal(file.text,note('[Куплет]\nAm | C\n[Кода]\nG\nB'));
});

test('right insertion highlights a real position after the cue and wraps like the final chord',async t=>{
  const {get,file,chords,selected}=await setup(t,'Am | C | D | G !стоп! | B');
  await press('Такт G','Такт');
  assert.match(get('.sc-selected.be-add-after').textContent,/стоп/);
  await click('+ Такт справа');
  assert.deepEqual(chords(),['Am','C','D','G','+','B']);
  assert.equal(get('.sc-insertion').parentElement.firstElementChild,get('.sc-insertion'));
  await click('F',get('.be-keys'));
  assert.deepEqual(chords(),['Am','C','D','G','F','B']);
  assert.deepEqual(selected(),['F']);
  await press('Готово','Сохранить');
  assert.equal(file.text,note('Am | C | D | G !стоп! | F | B'));
});

test('abandoning an empty insert selects the original visible bar after it and never shifts a cue',async t=>{
  const {get,file,chords,selected}=await setup(t,'C | D !стоп! | G');
  await press('Такт C','Новый такт справа');
  assert.deepEqual(chords(),['C','+','D','G']);
  await click('Такт D');
  assert.equal(get('.be-input').value,'D');
  assert.deepEqual(chords(),['C','D','G']);
  assert.equal(selected().length,1);
  await click('A',get('.be-keys'));await click('Сохранить');
  assert.equal(file.text,note('C | A !стоп! | G'));
});

test('an empty score, a new cue, a new part and a return clearly identify the target',async t=>{
  const {get,file,vault}=await setup(t,'');
  await click('+ Такт');
  assert.ok(get('.sc-insertion'));
  await press('Готово','+ Пометка');
  assert.match(get('.be-prompt-target').textContent,/пометка/);
  await press('Отменить','+ Часть');
  assert.match(get('.be-prompt-target').textContent,/часть/);
  await press('Отменить','Текст');
  const input=get('textarea');
  input.value='[Куплет]\nC\n[Куплет]';input.dispatchEvent({type:'input'});
  await click('Такты');
  assert.match(get('.be-tray .be-sub').textContent,/заменит возврат/);
  await click('+ Такт');
  assert.match(get('.be-return-hint').textContent,/Куплет/);
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,note(''));
});

test('the active location follows movement, repeat selection, undo and the current cue or section',async t=>{
  const {get,file,all,selected}=await setup(t,'[A]\nC | D | G\n!Вместе!\n[B]\nAm');
  await press('Такт D','Такт','Переместить такт вправо');
  assert.deepEqual(selected(),['D']);assert.match(get('.be-move-caption').textContent,/3.*D/);
  await press('Отменить правку','Вернуть правку','Такт C','Реприза','Такт D');
  assert.deepEqual(selected(),['C','G','D']);
  await press('Отмена','Такт G');
  await click(all('.be-chart .sc-title')[1]);
  assert.equal(get('.stce-target .sc-title').textContent,'B');
  await click('Отмена');await click(get('.be-chart .sc-cue'));
  assert.equal(get('.stce-target').textContent,'Вместе');
  await press('Отмена','Сохранить');
  assert.equal(file.text,note('[A]\nC | G | D\n!Вместе!\n[B]\nAm'));
});

test('closing via the top left X opens the actual song from a different folder, not the alias',async t=>{
  const {plugin,workspace,vault,file}=await setup(t,'C',null);
  const other=vault.add('Песни/02 Тест.md',note('G'));
  const list=vault.add('Playlist.md','[[01 Тест]]\n[[Песни/02 Тест|Финал]]');
  workspace.show(list);
  await plugin.runCommand('open');
  await press('Следующая песня','Выйти');
  assert.equal(plugin.active,null);
  assert.equal(workspace.getActiveFile(),other);
  assert.equal(vault.writes.length,0);
  workspace.show(file);await plugin.runCommand('open');
  let opened=0;workspace.getLeaf=()=>{opened++;throw Error('unexpected new tab');};
  await click('Выйти');
  assert.equal(opened,0);
});

test('closing after folder navigation reuses an existing tab and preserves its unsaved source',async t=>{
  const {plugin,workspace,vault,file}=await setup(t,'C',null);
  const other=vault.add('02 Тест.md',note('G'));
  const draft=workspace.show(other,'source');
  draft.editor.buffer=note('Am');
  const leaf=workspace.activeLeaf;
  workspace.show(file);
  let revealed;
  workspace.revealLeaf=async next=>{revealed=next;};
  workspace.setActiveLeaf=next=>{workspace.activeLeaf=next;};
  await plugin.runCommand('open');await tick();
  await press('Следующая песня','Выйти');
  assert.equal(revealed,leaf);assert.equal(workspace.getActiveFile(),other);
  assert.equal(draft.editor.buffer,note('Am'));assert.equal(other.text,note('G'));
  assert.equal(vault.writes.length,0);
});
