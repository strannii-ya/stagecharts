'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,notices,modals,document,click,tick}=require('./host.cjs');

const chart=source=>'~~~stagecharts\n'+source+'\n~~~';
const variants='## A\n'+chart('Em')+'\n## B\n'+chart('Em');
const find=selector=>modals.at(-1)?.contentEl.querySelector(selector);
function type(selector,value){
  const field=find(selector);
  field.value=value;
  field.dispatchEvent({type:'input'});
}
async function setup(t,text=variants){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const file=vault.add('Live/Song.md',text);
  workspace.show(file);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  const inline=(source,getSectionInfo)=>{
    const el=document.body.createDiv();
    plugin.fences.stagecharts(source,el,{sourcePath:file.path,getSectionInfo});
    return el;
  };
  return {plugin,file,vault,workspace,inline};
}

test('inline buttons retain the source and position seen when the chart was rendered',async t=>{
  const {plugin,file,vault,inline}=await setup(t);
  let reads=0;
  const read=vault.read.bind(vault);
  vault.read=f=>{reads++;return read(f);};
  const el=inline('Em\n',()=>({lineStart:5,text:file.text}));
  assert.equal(reads,0);
  for(const current of [
    '## A\n'+chart('Em')+'\n## B\n'+chart('Am'),
    variants.replace('## B','## C'),
    'Another heading\n'+variants,
  ]){
    file.text=current;
    for(const action of ['Изменить','На сцену']){
      await click(action,el);
      assert.equal(plugin.active,null);
      assert.match(notices.at(-1),/Предпросмотр/);
    }
    assert.equal(vault.writes.length,0);
  }
  file.text=variants.replace(/\n/g,'\r\n');
  const wrong=inline('Em\n',()=>({lineStart:4,text:file.text}));
  await click('Изменить',wrong);
  assert.equal(plugin.active,null);
  await click('Изменить',el);
  assert.equal(plugin.active.block.heading,'B');
  await click('Текст');type('textarea','G');await click('Сохранить');
  assert.equal(file.text,('## A\n'+chart('Em')+'\n## B\n'+chart('G')).replace(/\n/g,'\r\n'));
});

test('an embedded view with no section info refuses ambiguous or stale charts',async t=>{
  const {file,inline,plugin,vault}=await setup(t);
  const ambiguous=inline('Em\n');
  await click('Изменить',ambiguous);
  assert.equal(plugin.active,null);
  file.text=chart('Em');
  const stale=inline('Em\n');
  await tick();
  file.text='## Other\n'+chart('Em');
  await click('Изменить',stale);
  assert.equal(plugin.active,null);
  assert.equal(vault.writes.length,0);
});

test('a chart immediately after a blank fence still opens its own editor',async t=>{
  const {inline,file,plugin}=await setup(t,'~~~stagecharts\n~~~\n'+chart('G'));
  const el=inline('G\n',()=>({lineStart:2,text:file.text}));
  await click('Изменить',el);
  assert.equal(plugin.active?.track.block,1);
  assert.equal(find('.be-chart .sc-chord')?.textContent,'G');
});

test('editing a marked set via the chart command never appends a new chart',async t=>{
  const {plugin,vault,workspace}=await setup(t);
  for(const [name,text] of [['Playlist',''],['Gig','---\nstagecharts: setlist\n---\n[[Song]]']]){
    const list=vault.add('Live/'+name+'.md',text);
    workspace.show(list);
    await plugin.runCommand('edit');
    assert.equal(plugin.active,null);
    assert.match(notices.at(-1),/сет-лист/i);
    assert.equal(list.text,text);
    assert.equal(vault.writes.length,0);
  }
});

test('an older failed launch cannot close the new editor or report a stale error',async t=>{
  const {plugin,file,vault}=await setup(t);
  const other=vault.add('Other/A.md',chart('G'));
  let reject;
  const read=vault.read.bind(vault);
  vault.read=f=>f===other ? new Promise((_,fail)=>{reject=fail;}) : read(f);
  const slow=plugin.launch(other);
  await plugin.launch(file,'edit');
  await click('Текст');type('textarea','G | F | Am');
  reject(Error('stale failure'));
  await slow;
  assert.equal(find('textarea')?.value,'G | F | Am');
  assert.deepEqual(notices,[]);
});

test('unloading cancels pending reads and prevents clicks on an old rendered chart',async t=>{
  const {plugin,file,vault,inline}=await setup(t);
  const el=inline('Em\n',()=>({lineStart:5,text:file.text}));
  let reject;
  vault.read=()=>new Promise((_,fail)=>{reject=fail;});
  const slow=plugin.launch(file);
  plugin.unload();
  reject(Error('unloaded'));
  await slow;
  vault.read=async()=>file.text;
  await click('На сцену',el);
  assert.equal(plugin.active,null);
  assert.deepEqual(notices,[]);
});

test('saving an inline cue preserves the default set, alias, next song and transposition',async t=>{
  const raw='C | F\n!Тише!\nG | C';
  const {plugin,file,vault,inline}=await setup(t,chart(raw));
  vault.add('Live/T.md',chart('D'));
  vault.add('Live/Z.md',chart('G'));
  vault.add('Live/Сет-лист.md','1. [[Song|Начало]]\n2. [[Z]]');
  const el=inline(raw+'\n',()=>({lineStart:0,text:file.text}));
  await click('На сцену',el);
  for(const button of ['Тональность и вид','Выше на полтона','Выше на полтона','Готово']) await click(button);
  await plugin.jobs;
  const check=()=>{
    assert.equal(find('.stc-paper .sc-chord')?.textContent,'D');
    assert.equal(find('.stc-counter').textContent,'1 / 2');
    assert.equal(find('.stc-song').textContent,'Начало');
    assert.match(find('.stc-next').textContent,/Z/);
  };
  check();
  await click('Выйти');
  await click(el.querySelector('.sc-cue'));
  type('.stc-cue-edit input','Громче');
  await click('Применить');await click('Сохранить');
  assert.equal(file.text,chart(raw.replace('Тише','Громче')));
  check();
  await click('Выйти');await plugin.runCommand('open');
  check();
});

test('the same text in two different notes does not share a Reading view launch button',async t=>{
  const {plugin,file,vault}=await setup(t,'[[A]]\n\n[[B]]');
  const list=vault.add('Live/Playlist.md',file.text);
  const section=(file,lineStart)=>{
    const el=document.body.createDiv();
    el.createEl('a',{cls:'internal-link'});
    plugin.processors[0](el,{sourcePath:file.path,getSectionInfo:()=>({text:file.text,lineStart})});
    return el.querySelector('.stc-launch');
  };
  assert.ok(section(list,0));
  assert.equal(section(list,2),null);
  assert.equal(section(file,0),null);
  list.text='Вступление\n\n'+list.text;
  assert.equal(section(list,0),null);
  assert.ok(section(list,2));
});
