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

test('a pending end slot keeps the return directive separate from its editable instructions',async t=>{
  const src='[A] x2\nC | G\n[Бис] как A, 1-2\n!Стоп!\n!Конец!';
  const {get,all,file,vault}=await setup(t,src);
  const cues=()=>all('.be-chart [data-cue-index]').map(el=>el.textContent);
  assert.deepEqual(cues(),['Стоп','Конец']);
  await click('+ Такт');
  assert.ok(get('.sc-insertion'));
  assert.deepEqual(cues(),['Стоп','Конец']);
  assert.equal(get('.sc-insertion').closest('.sc-part').querySelector('.sc-repeat').textContent,'×2');
  await click(get('.be-chart [data-cue-index="0"]'));
  const field=get('.stc-parts .stc-filter');
  assert.equal(field.value,'Стоп');
  assert.equal(get('.stce-target').textContent,'Стоп');
  field.value='Тише';
  await press('Применить','Сохранить');
  assert.equal(vault.writes.length,1);
  assert.equal(file.text,note(src.replace('Стоп','Тише')));
});

test('tapping the only cue after previewing and clearing an added chord still opens that cue',async t=>{
  const src='[A]\nC\n[Бис] как A\n!Стоп!';
  const {get,all,file,vault}=await setup(t,src);
  await click('+ Такт');
  await click('D',get('.be-keys'));
  await click('Стереть символ');
  await click(all('.be-chart .sc-cue').find(el=>el.textContent==='Стоп'));
  assert.equal(get('.stc-parts .stc-filter').value,'Стоп');
  await press('Отмена','Сохранить');
  assert.equal(file.text,note(src));
  assert.equal(vault.writes.length,0);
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

test('Form highlights the pending copy in its new position and restores the bar pad on cancel',async t=>{
  const src='[Куплет]\nC | D\n[Припев]\nEm | G';
  const {get,all,file,vault}=await setup(t,src);
  const marker=()=>get('.stce-target .sc-title')?.textContent;
  await press('Такт D','Такт');
  get('.be-chart').scrollTop=123;
  await press('Форма','Изменить часть 1 · Куплет');
  assert.ok(get('.stc-editor.stce-locating'));
  assert.equal(marker(),'Куплет');
  await click('Создать копию');
  assert.equal(marker(),'Куплет 2');
  await click('Переместить вниз · 2 · Куплет 2');
  assert.deepEqual(all('.stce-form-preview .sc-title').map(el=>el.textContent),['Куплет','Припев','Куплет 2']);
  assert.equal(marker(),'Куплет 2');
  assert.equal(all('.stce-target').length,1);
  await click('Отмена');
  assert.equal(get('.stce-form-preview'),null);
  assert.equal(get('.stce-locating'),null);
  assert.equal(get('.be-chart').scrollTop,123);
  assert.equal(get('.sc-selected').textContent,'D');
  await press('Готово','Сохранить');
  assert.equal(file.text,note(src));
  assert.equal(vault.writes.length,0);
});

test('the preview in text mode points at the surviving section after a deletion, then commits once',async t=>{
  const {get,file,vault}=await setup(t,'[A]\nC\n[B]\nG\n[C]\nAm');
  await press('Текст','Форма','Изменить часть 2 · B','Удалить часть','Удалить');
  assert.equal(get('.stce-form-preview .stce-target .sc-title').textContent,'C');
  assert.equal(get('textarea').value,'[A]\nC\n[B]\nG\n[C]\nAm');
  await click('Готово');
  assert.equal(get('.stce-form-preview'),null);
  assert.equal(get('.stce-preview .stce-target .sc-title').textContent,'C');
  assert.equal(get('textarea').value,'[A]\nC\n[C]\nAm');
  assert.equal(vault.writes.length,0);
  await click('Сохранить');
  assert.equal(file.text,note('[A]\nC\n[C]\nAm'));
  assert.equal(vault.writes.length,1);
});

test('the highlighted cue stays visible as the available height changes, and observation ends on close',async t=>{
  const win=document.defaultView;
  let resize,stopped=false,observed;
  win.ResizeObserver=class {
    constructor(fn){resize=fn;}
    observe(el){observed=el;}
    disconnect(){stopped=true;}
  };
  t.after(()=>{delete win.ResizeObserver;});
  const {get,file}=await setup(t,'[A]\nC\n!Стоп!');
  await click(get('.be-chart .sc-cue'));
  assert.equal(observed,get('.stce-work'));
  const target=get('.stce-target');
  let centered=false;
  target.scrollIntoView=opts=>{centered=opts.block==='center';};
  resize();
  assert.ok(centered);
  assert.equal(target.textContent,'Стоп');
  await click('Отмена');
  assert.ok(stopped);
  assert.equal(get('.stce-target'),null);
  assert.equal(get('.stce-locating'),null);
  assert.equal(file.text,note('[A]\nC\n!Стоп!'));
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
