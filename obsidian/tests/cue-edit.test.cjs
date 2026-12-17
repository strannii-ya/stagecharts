'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click,tick}=require('./host.cjs');

const note=source=>'---\nkey: Em\n---\n# Песня\n~~~stagecharts\n'+source+'\n~~~\nПосле песни\n';
async function open(t,source){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const {vault,workspace}=plugin.app;
  const file=vault.add('Song.md',note(source));
  workspace.show(file);
  await plugin.onload();await plugin.runCommand('open');
  const root=plugin.active.contentEl;
  const find=selector=>root.querySelector(selector);
  const cues=()=>root.querySelectorAll('.sc-cue');
  const labels=()=>cues().map(el=>el.textContent);
  async function tap(index,value){
    const el=cues()[index];
    assert.equal(el.getAttribute('role'),'button');
    await click(el);
    const input=find('.stc-cue-edit input[aria-label="Пометка"]');
    assert(input);
    assert.equal(input.value,el.textContent);
    if(value!==undefined){
      input.value=value;input.dispatchEvent({type:'input'});
    }
  }
  return {file,vault,find,cues,labels,tap};
}

test('tapping a repeated cue in the middle of a chart edits just that occurrence in the draft',async t=>{
  const source='[Куплет]\nEm | G\n!Тише!\n|: C | D :| x3\n  !Тише!  \nAm | B7';
  const {file,vault,find,labels,tap}=await open(t,source);
  await tap(1,'Вместе');await click('Применить');
  assert(find('.be-chart'));assert(!find('.stc-cue-edit'));
  assert.deepEqual(labels(),['Тише','Вместе']);
  await tap(0,'Заменить');await click('Отмена');
  assert.deepEqual(labels(),['Тише','Вместе']);
  await click('Отменить правку');assert.deepEqual(labels(),['Тише','Тише']);
  await click('Вернуть правку');assert.deepEqual(labels(),['Тише','Вместе']);
  assert.equal(file.text,note(source));assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note(source.replace('  !Тише!  ','  !Вместе!  ')));
  assert.equal(vault.writes.length,1);
});

test('header, bar and separate line cues open independently without invoking the chord pad',async t=>{
  const source='[Куплет] x2 плавно\nD тише | C\nПрипев %t\nAm | B7';
  const {file,vault,find,labels,tap}=await open(t,source);
  await click('Редактировать');
  assert.deepEqual(labels(),['плавно','тише','Припев']);
  await tap(1,'громче');await click('Применить');
  assert.equal(find('.be-keys'),null);
  await tap(0,'мягко');await click('Применить');
  await tap(2,'Бридж');await click('Применить');
  assert.deepEqual(labels(),['мягко','громче','Бридж']);
  await tap(2);await click('Удалить пометку');
  assert.deepEqual(labels(),['мягко','громче']);
  await click('Отменить правку');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note('[Куплет] x2 мягко\nD громче | C\nБридж %t\nAm | B7'));
});

test('an expanded repeat points to the original cue and fullscreen taps stay read-only',async t=>{
  const source='[Куплет] x2\nEm | G\n!Вход!\nC | D\n[Припев]\nAm\n!Вход!\nB7';
  const {file,find,cues,labels,tap}=await open(t,source);
  await click('Скрыть управление');
  assert.equal(cues()[0].getAttribute('role'),null);
  await click(cues()[0]);assert(!find('.stc-editor'));
  await click('Показать управление');
  await click('Тональность и вид');await click('Развернуть');await click('Готово');
  assert.deepEqual(labels(),['Вход','Вход','Вход']);
  await tap(1,'Бас');await click('Применить');await click('Сохранить');
  assert.equal(file.text,note(source.replace('!Вход!','!Бас!')));
  assert.deepEqual(labels(),['Бас','Бас','Вход']);
});

test('saving a cue after an external edit preserves both the file and the recoverable draft',async t=>{
  const source='[Verse]\nD | C\n!Стоп!\nG | D';
  const {file,vault,find,labels,tap}=await open(t,source);
  await tap(0,'Пауза');await click('Применить');
  const external=file.text+'Другая правка\n';
  file.text=external;
  await click('Сохранить');await tick();
  assert.match(find('.stce-error').textContent,/изменилась/);
  assert.deepEqual(labels(),['Пауза']);
  assert.equal(file.text,external);assert.equal(vault.writes.length,0);
});

test('inline tap targets the original chart variant and Enter applies a text-preview change',async t=>{
  const p=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{p.unload();document.body.replaceChildren();});
  const {vault,workspace}=p.app;
  const source='[Вступление]\nD | A\nТише\nBm | G';
  const file=vault.add('Live.md',note('G\nТише\nC')+'\n~~~stagecharts\n'+source+'\n~~~');
  const original=file.text;
  workspace.show(file);
  await p.onload();
  const el=document.body.createDiv();
  await p.fences.stagecharts(source+'\n',el,{sourcePath:file.path,addChild(){}});
  await click(el.querySelector('.sc-cue'));await tick();
  const root=p.active.contentEl;
  const field=()=>root.querySelector('.stc-cue-edit input');
  assert.equal(field().value,'Тише');
  assert.equal(document.activeElement,field());
  await click('Отмена');await click('Текст');
  root.querySelector('.stce-preview .sc-cue').dispatchEvent({type:'keydown',key:'Enter'});
  field().value='Громче';
  field().dispatchEvent({type:'keydown',key:'Enter'});
  assert.equal(root.querySelector('.stce-input').value,source.replace('Тише','Громче'));
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,original.replace(source,source.replace('Тише','Громче')));
});

test('a chord with a caption still opens the chord pad without touching the caption',async t=>{
  const {find,tap,file}=await open(t,'[A]\nD тише | G');
  await click('Редактировать');
  await click('Такт D');await click('C',find('.be-keys'));
  assert(find('.be-keys'));
  await tap(0,'ещё тише');await click('Применить');
  await click('Сохранить');
  assert.equal(file.text,note('[A]\nC ещё тише | G'));
});
