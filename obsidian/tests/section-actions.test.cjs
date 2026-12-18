'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click,btn,notices}=require('./host.cjs');

const chart=source=>'---\nkey: Em\n---\n# Song\n~~~stagecharts\n'+source+'\n~~~\nПосле песни\n';
const section=(n,name)=>'Изменить часть '+n+' · '+name;
const press=async(...buttons)=>{for(const button of buttons) await click(button);};
async function start(t,source,tail=''){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',chart(source)+tail);
  workspace.show(file);
  await plugin.onload();await plugin.runCommand('edit');
  const root=plugin.active.contentEl;
  const get=selector=>root.querySelector(selector);
  const all=selector=>root.querySelectorAll(selector);
  const titles=()=>all('.be-chart .sc-title').map(el=>el.textContent);
  const pending=()=>all('.stc-parts .stc-color-label').map(el=>el.textContent);
  const warning=()=>get('.stc-part-error').textContent;
  return {plugin,vault,file,get,all,titles,pending,warning};
}

test('Form duplicates written bars, cues and endings after the original, without stealing a return or editing another chart',async t=>{
  const verse='[Куплет] x2 тише\n|: Em | C | 1: D :| 2: G\n!Стоп!';
  const tail='\n## Другой вариант\n~~~chords\nDm | C\n~~~\n';
  const source='!Вступает бас!\n'+verse+'\n\n[Куплет 2]\n[Кода]\nG';
  const {file,vault,titles,pending,warning,get}=await start(t,source,tail);
  await press('Форма',section(1,'Куплет'),'Создать копию');
  assert.deepEqual(pending(),['1 · Куплет ×2','2 · Куплет 3 ×2','3 · Куплет 2 ×2','4 · Кода']);
  assert.equal(get('.stc-part-origin').textContent,'↩ № 1');
  assert.equal(warning(),'');
  assert.deepEqual(titles(),['Куплет','Куплет 2','Кода']);
  await click('Готово');
  assert.deepEqual(titles(),['Куплет','Куплет 3','Куплет 2','Кода']);
  await click('Отменить правку');
  assert.deepEqual(titles(),['Куплет','Куплет 2','Кода']);
  await click('Вернуть правку');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,chart(source.replace(verse,verse+'\n\n'+verse.replace('[Куплет]','[Куплет 3]')))+tail);
});

test('cancelling a batch of multiple copies, moves and deletions leaves both the draft and history unchanged',async t=>{
  const source='Куплет:\nAm | C\nПрипев:\nG';
  const {get,pending,file,vault}=await start(t,source);
  await press('Текст','Форма',section(1,'Куплет'),'Создать копию',section(2,'Куплет 2'),'Создать копию');
  assert.deepEqual(pending(),['1 · Куплет','2 · Куплет 2','3 · Куплет 3','4 · Припев']);
  await press('Переместить вверх · 4 · Припев',section(2,'Куплет 2'),'Удалить часть','Удалить');
  assert.deepEqual(pending(),['1 · Куплет','2 · Припев','3 · Куплет 3']);
  await click('Отмена');
  assert.equal(get('textarea').value,source);
  assert(btn('Отменить правку').disabled);
  await click('Сохранить');
  assert.equal(file.text,chart(source));
  assert.equal(vault.writes.length,0);
});

test('tapping a compact heading edits exactly that section, preserving the original plain syntax and anonymous lead-in',async t=>{
  const source='C | G\n!Стоп!\nКуплет:\nAm\nПрипев:\nF';
  const {all,get,file}=await start(t,source);
  await click(all('.sc-title')[1]);
  assert.equal(get('.stc-part-field input').value,'Припев');
  await press('Создать копию','Готово','Сохранить');
  assert.equal(file.text,chart(source+'\nПрипев 2:\nF'));
});

test('a chart without headings has no implicit destructive action until a first heading is made',async t=>{
  const source='C | G\n!Стоп!\nAm';
  const {get,file,vault}=await start(t,source);
  await click('Форма');
  assert.equal(get('.stc-part-copy'),null);
  assert.equal(get('.stc-part-remove'),null);
  get('.stc-part-field input').value='A';
  await press('Применить','Форма',section(1,'A'),'Создать копию','Готово','Сохранить');
  assert.equal(file.text,chart('[A]\n'+source+'\n[A 2]\n'+source));
  assert.equal(vault.writes.length,1);
});

test('unapplied changes to the selected part are never silently discarded by copy or delete',async t=>{
  const source='[A]\nG';
  const {get,warning,file,vault}=await start(t,source);
  await press('Форма',section(1,'A'));
  get('.stc-part-field input').value='B';
  for(const action of ['Создать копию','Удалить часть']){
    await click(action);
    assert.match(warning(),/примените/i);
    assert.equal(get('.stc-part-field input').value,'B');
  }
  await press('Отмена','Сохранить');
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,chart(source));
});

test('deleting the only section requires confirmation, supports Escape and Undo, and writes only the cleared chart',async t=>{
  const source='[Кода]\nC | G\n!Стоп!';
  const tail='\n## Проба\n~~~chords\nEm\n~~~\n';
  const {plugin,get,titles,file,vault}=await start(t,source,tail);
  await press('Форма',section(1,'Кода'),'Удалить часть');
  assert.equal(get('.stc-parts').getAttribute('role'),'alertdialog');
  assert.match(get('.stc-parts').textContent,/останется пустой/);
  assert.equal(document.activeElement,btn('Отмена'));
  plugin.active.close();
  assert.equal(get('.stc-parts').getAttribute('role'),'dialog');
  await press('Удалить часть','Отмена','Удалить часть','Удалить');
  assert.deepEqual(titles(),[]);
  assert.equal(get('.stc-parts'),null);
  await click('Отменить правку');
  assert.deepEqual(titles(),['Кода']);
  await click('Вернуть правку');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,chart('')+tail);
});

test('empty-save permission from a confirmed deletion is revoked after new music is entered',async t=>{
  const source='[A]\nC';
  const {get,file,vault}=await start(t,source);
  await press('Форма',section(1,'A'),'Удалить часть','Удалить','Текст');
  const input=get('textarea');
  for(const value of ['Am','']){
    input.value=value;input.dispatchEvent({type:'input'});
  }
  await click('Сохранить');
  assert.match(get('.stce-error').textContent,/Добавьте/);
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,chart(source));
});

test('deleting a definition previews every affected return before removing any written music',async t=>{
  const source='[A]\nC | G\n[A] x2\n[Бис] как A, 1-2, громко\n[Кода]\nAm';
  const {get,file,vault,warning}=await start(t,source);
  await press('Форма',section(1,'A'),'Удалить часть');
  assert.match(get('.stc-parts').textContent,/Повтор № 2 «A» останется без аккордов/);
  assert.match(get('.stc-parts').textContent,/Повтор № 3 «Бис» останется без аккордов/);
  assert.equal(vault.writes.length,0);
  await click('Удалить');
  assert.match(warning(),/Проверьте повтор.*нет части/);
  await press('Готово','Сохранить');
  assert.equal(file.text,chart(source.slice(source.indexOf('[A] x2'))));
});

test('delete confirmation discloses a return switching to an earlier numbered definition',async t=>{
  const source='[Куплет 1]\nG\n[Куплет 2]\nD\n[Бис] как Куплет 2';
  const {get,warning,file}=await start(t,source);
  await press('Форма',section(2,'Куплет 2'),'Удалить часть');
  assert.match(get('.stc-parts').textContent,/«Бис».*№ 1 «Куплет 1»/);
  await click('Удалить');
  assert.match(warning(),/«Бис».*часть № 1/);
  await press('Готово','Сохранить');
  assert.equal(file.text,chart('[Куплет 1]\nG\n[Бис] как Куплет 2'));
});

test('copying a return keeps its count and range, deleting one occurrence keeps the other and its definition',async t=>{
  const source='[A] x3\nC | F | G\n[Бис] x1 как A, 2-3, тихо\n[Кода]\nG';
  const {all,pending,file,warning}=await start(t,source);
  await press('Форма',section(2,'Бис'),'Создать копию');
  assert.deepEqual(pending(),['1 · A ×3','2 · Бис','3 · Бис','4 · Кода']);
  assert.deepEqual(all('.stc-part-origin').map(el=>el.textContent),['↩ № 1','↩ № 1']);
  assert.equal(warning(),'');
  await press('Готово','Форма',section(2,'Бис'),'Удалить часть','Удалить','Готово','Отменить правку','Сохранить');
  assert.equal(file.text,chart(source.replace('[Кода]','[Бис] x1 как A, 2-3, тихо\n[Кода]')));
});

test('copying and deleting different members of a chain retains one connected row and correct arrows',async t=>{
  const source='[A]\nC\n[Куплет] -> [Припев] -> [Кода]\n[B]\nG';
  const {get,all,file}=await start(t,source);
  await press('Форма',section(3,'Припев'),'Создать копию');
  assert.equal(all('.stc-part-row').length,3);
  assert.equal(all('.stc-part-chain .stc-color-row').length,4);
  await press(section(2,'Куплет'),'Удалить часть','Удалить',section(4,'Кода'),'Удалить часть','Удалить');
  assert.equal(all('.stc-part-row').length,3);
  assert.equal(get('.stc-part-chain').querySelectorAll('.stc-part-join').length,1);
  await press('Готово','Сохранить');
  assert.equal(file.text,chart('[A]\nC\n[Припев] -> [Припев]\n[B]\nG'));
});

test('external edits still block saving a confirmed deletion while keeping a recoverable editor',async t=>{
  const source='[A]\nEm';
  const {file,get,vault,titles}=await start(t,source);
  await press('Форма',section(1,'A'),'Удалить часть','Удалить');
  file.text+='Другие правки\n';
  await click('Сохранить');
  assert.match(get('.stce-error').textContent,/изменилась/);
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,chart(source)+'Другие правки\n');
  await click('Отменить правку');
  assert.deepEqual(titles(),['A']);
});

test('copy then remove within Form is a text-exact no-op with indents, blank lines and mixed arrows',async t=>{
  const source='[A]\nC\n\n  [Verse] -> [Chorus] → [Intro]\n\n[B]\nG';
  const {get,file,vault,pending}=await start(t,source);
  await press('Текст','Форма');
  const initial=pending();
  for(const [i,title,copy] of [[1,'A','A 2'],[3,'Chorus','Chorus']]){
    await press(section(i,title),'Создать копию',section(i+1,copy),'Удалить часть','Удалить');
    assert.deepEqual(pending(),initial);
  }
  await click('Закрыть');
  assert.equal(get('textarea').value,source);
  assert(btn('Отменить правку').disabled);
  await click('Сохранить');
  assert.equal(vault.writes.length,0);
  assert.equal(file.text,chart(source));
});

test('copying a chain member whose preceding neighbour has a cue uses its own outgoing arrow',async t=>{
  const source='[Verse]\n!Тихо!\n-> [Chorus] → [Outro]';
  const {file}=await start(t,source);
  await press('Форма',section(2,'Chorus'),'Создать копию','Готово','Сохранить');
  assert.equal(file.text,chart('[Verse]\n!Тихо!\n-> [Chorus] → [Chorus] → [Outro]'));
});

test('a copied part losing all its bars in the same draft cannot turn into an unnoticed return',async t=>{
  const {get,all,vault}=await start(t,'[A]\nC');
  await press('Форма',section(1,'A'),'Создать копию','Готово');
  await click(all('.be-chart .sc-bar')[1]);
  await press('Такт','Удалить','Сохранить');
  assert.equal(get('.stce-overlay').hidden,false);
  assert.match(get('.stce-dialog').textContent,/A 2.*повторяет/);
  assert.equal(vault.writes.length,0);
});

test('confirming deletion of one of two identically named definitions does not ask twice',async t=>{
  const {file,vault}=await start(t,'[A]\nG\n[A]\nD\n[A]');
  await press('Форма',section(2,'A'),'Удалить часть','Удалить','Готово','Сохранить');
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,chart('[A]\nG\n[A]'));
});

test('deletion previews a changed % in the surviving part before confirmation, and cancellation clears it',async t=>{
  const source='[A]\nC\n[B]\nF\n[C]\n% | G';
  const {get,warning,vault,file}=await start(t,source);
  const changed=/%.*«C».*«F».*«C»/;
  await press('Форма',section(2,'B'),'Удалить часть');
  assert.match(get('.stc-parts').textContent,/%.*№ 3 «C»/);
  assert.match(get('.stc-parts').textContent,changed);
  assert.equal(vault.writes.length,0);
  await press('Отмена','Удалить часть','Удалить');
  assert.match(warning(),/%.*№ 2 «C»/);
  assert.match(warning(),changed);
  await press('Отмена','Форма');
  assert.equal(warning(),'');
  await press('Закрыть','Сохранить');
  assert.equal(file.text,chart(source));
  assert.equal(vault.writes.length,0);
});

test('copy compares the performed % with its own source section, leaving relative notation intact',async t=>{
  const source='[A]\nC\n[B]\n% | G';
  const {warning,file}=await start(t,source);
  await press('Форма',section(2,'B'),'Создать копию');
  assert.match(warning(),/%.*«B 2».*«C».*«G»/);
  await press('Готово','Сохранить');
  assert.equal(file.text,chart(source+'\n[B 2]\n% | G'));
});

test('a sign in a sliced return follows the previous played bar after reordering and warns only while changed',async t=>{
  const source='C\n[A]\nEm | 𝄎 | D\n[B]\nG\n[Бис] как A, 2-3';
  const {warning}=await start(t,source);
  await press('Форма','Переместить вверх · 3 · Бис');
  assert.match(warning(),/%.*«Бис».*«G».*«D»/);
  await click('Переместить вниз · 2 · Бис');
  assert.equal(warning(),'');
});

test('deleting the only preceding measure warns about an orphaned repeat sign',async t=>{
  const {get}=await start(t,'[A]\nC\n[B]\n𝄎 | D');
  await press('Форма',section(1,'A'),'Удалить часть');
  assert.match(get('.stc-parts').textContent,/%.*«B».*«C».*нет предыдущего такта/);
});

test('internal % signs keep their own chords across moves, copies and removals without false warnings',async t=>{
  const {get,warning}=await start(t,'[A]\nC | %\n[B]\nG | 𝄎\n[C]\nG | %');
  await press('Форма','Переместить вверх · 2 · B');
  assert.equal(warning(),'');
  await press(section(2,'A'),'Создать копию');
  assert.equal(warning(),'');
  await press(section(1,'B'),'Удалить часть');
  assert.doesNotMatch(get('.stc-parts').textContent,/%/);
  await click('Удалить');
  assert.equal(warning(),'');
});
