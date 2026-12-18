'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {loadPlugin,document,modals,click,btn,notices} = require('./host.cjs');

const note = source => '# Song\n~~~stagecharts\n'+source+'\n~~~\nПосле песни\n';
const find = selector => modals.at(-1)?.contentEl.querySelector(selector);
const press = async (...actions) => { for (const action of actions) await click(action); };
const keys = async (...names) => { for (const name of names) await click(name,find('.be-keys')); };
const type = (selector,value) => {
  const field = find(selector);
  field.value = value;
  field.dispatchEvent({type:'input'});
};
async function edit(t,source='C | D | G') {
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',note(source));
  workspace.show(file);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  await plugin.runCommand('edit');
  assert(find('.stc-editor'));
  return {file,vault};
}

test('a slash draft is never saved as its prefix and Undo works on the very first edit',async t=>{
  const {file,vault}=await edit(t);
  await click('Такт D');
  await keys('F','♯','/');
  for(const button of ['Готово',find('.be-x'),'Текст','Форма','Сохранить']){
    await click(button);
    assert.equal(find('.be-input').value,'F#/');
    assert.match(find('.be-error').textContent,/такт/);
    assert.equal(vault.writes.length,0);
  }
  await press('Закрыть редактор','Продолжить правку');
  assert.equal(find('.be-input').value,'F#/');
  await click('Отменить правку');
  assert.equal(find('.be-input'),null);
  assert(btn('Отменить правку').disabled);
  await press('Текст','Сохранить');
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,note('C | D | G'));
});

test('discarding an incomplete insert keeps the previous finished edit and any cue attached to it',async t=>{
  const {file}=await edit(t,'C | D !тихо! | G');
  await click('Такт D');await keys('A','m');
  await click('Новый такт справа');
  type('.be-input','Bm');
  type('.be-input','Bm/');
  await press('Отменить правку','Сохранить');
  assert.equal(file.text,note('C | Am !тихо! | G'));
});

test('selecting a bar after a length-changing preview or insertion targets the visible bar',async t=>{
  const {file}=await edit(t);
  await click('Такт C');await keys('F','♯','m');
  await press('Такт D','Новый такт справа');await keys('A','m');
  await click('Такт G');await keys('E','7');
  await press(find('.be-x'),'Сохранить');
  assert.equal(file.text,note('F#m | D | Am | E7'));
});

test('changing a repeat count requires Apply or Cancel before saving or leaving the tray',async t=>{
  const {file,vault}=await edit(t,'|: C | G :|');
  await press('Такт C','Реприза','Такт G','Больше проходов');
  for(const button of ['Сохранить','Текст','Форма','Аккорды']){
    await click(button);
    assert.match(find('.be-error').textContent,/Изменить/);
    assert.equal(find('.be-count').textContent,'×3');
    assert.equal(vault.writes.length,0);
  }
  await press('Закрыть редактор','Продолжить правку','Изменить','Сохранить');
  assert.equal(file.text,note('|: C | G :| x3'));
});

test('a selected range can be cancelled and an unfinished repeat can be undone',async t=>{
  const {file,vault}=await edit(t);
  await press('Такт C','Реприза','Такт G','Сохранить');
  assert.match(find('.be-error').textContent,/Поставить/);
  await press('Отмена','Такт C','Реприза','Больше проходов','Такт D');
  assert.equal(find('.be-count').textContent,'×3');
  await press('Отменить правку','Сохранить');
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,note('C | D | G'));
});

test('Form shows inherited repeat counts and can explicitly set a single pass',async t=>{
  const source='[Куплет] x2\nC\n[Куплет]';
  const {file}=await edit(t,source);
  await press('Форма','Изменить часть 2 · Куплет');
  assert.match(find('.stc-options-body').textContent,/№ 1 «Куплет»/);
  assert.equal(find('.stc-part-times').value,'2');
  assert.equal(find('.stc-part-inherit').getAttribute('aria-checked'),'true');
  await click('Меньше проходов части');
  assert.equal(find('.stc-part-inherit').getAttribute('aria-checked'),'false');
  await press('Применить','Форма','Изменить часть 2 · Куплет');
  assert.equal(find('.stc-part-times').value,'1');
  await press('Применить','Сохранить');
  assert.equal(file.text,note(source+' x1'));
});

test('Form restores inheritance, independently of source and without changing unrelated aliases',async t=>{
  const source='[A] x2\nC | F | G\n[Бис] x1 как A, 2-3, тихо';
  const {file}=await edit(t,source);
  await press('Форма','Изменить часть 2 · Бис');
  assert.equal(find('input[aria-label="Пометка"]').value,'тихо');
  await click('Число проходов как в исходной части');
  assert.equal(find('.stc-part-times').value,'2');
  type('input[aria-label="Пометка"]','');
  await press('Применить','Сохранить');
  assert.equal(file.text,note('[A] x2\nC | F | G\n[Бис] как A, 2-3'));
});

test('removing the only bar of a second verse warns before it can become a return',async t=>{
  const source='[Куплет 1]\nAm | C | F | G\n[Куплет 2]\nD';
  const {file,vault}=await edit(t,source);
  await press('Такт D','Такт','Удалить');
  assert.match(find('.stce-error').textContent,/Куплет 2.*повторяет.*Куплет 1/);
  await click('Сохранить');
  assert.equal(find('.stce-overlay').hidden,false);
  assert.match(find('.stce-dialog').textContent,/Куплет 2.*повторяет.*Куплет 1/);
  assert.equal(vault.writes.length,0);
  await press('Продолжить правку','Отменить правку','Сохранить');
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,note(source));
});

test('a deliberate new return can be confirmed in text mode, even with identical titles',async t=>{
  const source='[Куплет]\nAm | C\n[Куплет]\nD';
  const {file,vault}=await edit(t,source);
  await click('Текст');
  type('textarea',source.slice(0,-2));
  await click('Сохранить');
  assert.equal(vault.writes.length,0);
  await click('Сохранить с повтором');
  assert.equal(file.text,note(source.slice(0,-2)));
  assert.equal(vault.writes.length,1);
});

test('text mode reports a chord that would remain untransposed and clears the warning after repair',async t=>{
  await edit(t);
  await click('Текст');
  type('textarea','C | F#/ | G');
  assert.match(find('.stce-error').textContent,/F#\//);
  type('textarea','C | F#\/A | G');
  assert.equal(find('.stce-error').textContent,'');
});
