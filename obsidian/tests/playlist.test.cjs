'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,modals,click,btn,tick}=require('./host.cjs');

const chart=chord=>'~~~stagecharts\n'+chord+'\n~~~';
const order='10. [[03 Море|Вступление]]\n20. [[01 Снег]]\n30. [[01 Снег|На бис]]';
const modal=()=>modals.at(-1);
const find=selector=>modal().contentEl.querySelector(selector);
function check(chord,position,title){
  assert.equal(find('.stc-paper .sc-chord')?.textContent,chord);
  assert.equal(find('.stc-counter')?.textContent,position);
  assert.equal(find('.stc-song').textContent,title);
}
async function fixture(t,defaultName){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const song=vault.add('Live/01 Снег.md',chart('C'));
  const extra=vault.add('Live/02 Тучи.md',chart('D'));
  vault.add('Live/03 Море.md',chart('G'));
  vault.add('Live/04 Лето.md',chart('F'));
  if(defaultName) vault.add('Live/'+defaultName+'.md',order);
  t.after(()=>{
    plugin.unload();
    document.body.replaceChildren();
    assert.equal(vault.writes.length,0);
  });
  await plugin.onload();
  return {plugin,vault,workspace,song,extra};
}

async function reading(plugin,file,lineStart,tag,frontmatter){
  const el=document.body.createDiv();
  const section=el.createEl(tag);
  const row=tag==='p'?section:section.createEl('li');
  row.createEl('a',{cls:'internal-link',text:'Ссылка'});
  const ctx={sourcePath:file.path,frontmatter,
    getSectionInfo:()=>({text:file.text,lineStart,lineEnd:lineStart})};
  // Obsidian may render the same section more than once.
  for(let i=0;i<2;i++) for(const process of plugin.processors) await process(el,ctx);
  return el;
}

for(const [kind,tag,body] of [
  ['setlist','ol',order],
  ['playlist','p','[[03 Море|Вступление]]\n[[01 Снег]]\n[[01 Снег|На бис]]']
]){
  test(kind+' property enables one Reading view action, keeps display names, repeats and source order',async t=>{
    const {plugin,vault}=await fixture(t);
    const text='---\nstagecharts: '+kind+'\n---\n\nЗвук на [[Площадка]]\n\n'+body;
    const file=vault.add('Live/Концерт 25 декабря.md',text);
    const render=(line,tag)=>reading(plugin,file,line,tag,{stagecharts:kind});
    assert.equal((await render(4,'p')).querySelector('.stc-launch'),null);
    const el=await render(6,tag);
    assert.equal(el.querySelectorAll('.stc-launch').length,1);
    assert.equal((await render(7,tag)).querySelector('.stc-launch'),null);
    await click('Играть сет',el);
    check('G','1 / 3','Вступление');
    await click('Следующая песня');check('C','2 / 3','Снег');
    await click('Следующая песня');check('C','3 / 3','На бис');
    assert(btn('Следующая песня').disabled);
    assert.equal(file.text,text);
  });
}

test('ordinary references and prose do not advertise a set',async t=>{
  const {plugin,vault}=await fixture(t);
  for(const [name,text,tag] of [
    ['Репетиция',order,'ol'],
    ['Сет-лист','См. [[Площадка]]','p'],
    ['Playlist','- Проверить [[Площадка]]','ul']
  ]){
    const file=vault.add('Live/'+name+'.md',text);
    assert.equal((await reading(plugin,file,0,tag)).querySelector('.stc-launch'),null);
  }
});

for(const name of ['Сет-лист','playlist','setlist','Плейлист']){
  test(name+' without properties works as a default set and opens with the folder',async t=>{
    const {plugin,vault,workspace,song}=await fixture(t,name);
    const file=vault.getFileByPath('Live/'+name+'.md');
    const el=await reading(plugin,file,0,'ol');
    assert(btn('Играть сет',el));
    workspace.show(song);
    await plugin.runCommand('folder');
    check('G','1 / 3','Вступление');
    await click('Следующая песня');check('C','2 / 3','Снег');
  });
}

test('opening a song starts at its first occurrence in the default list, including fullscreen navigation',async t=>{
  const {plugin,workspace,song}=await fixture(t,'playlist');
  workspace.show(song);
  await plugin.runCommand('open');await tick();
  check('C','2 / 3','Снег');
  await click('Скрыть управление');check('C','2/3','Снег');
  modal().scope.key('ArrowLeft');check('G','1/3','Вступление');
  modal().scope.key('ArrowRight');modal().scope.key('ArrowRight');
  check('C','3/3','На бис');
});

test('a song missing from the default set keeps numeric folder navigation',async t=>{
  const {plugin,workspace,extra}=await fixture(t,'Сет-лист');
  workspace.show(extra);
  await plugin.runCommand('open');await tick();
  check('D','2 / 4','Тучи');
  await click('Следующая песня');check('G','3 / 4','Море');
});

test('an explicitly opened alternate set overrides the folder default and can refer to other folders',async t=>{
  const {plugin,vault,workspace}=await fixture(t,'setlist');
  vault.add('Other/01 Снег.md',chart('B'));
  const file=vault.add('Live/Второй концерт.md',
    '---\nstagecharts: playlist\n---\n- [[Other/01 Снег|Другая версия]]\n- [[01 Снег]]');
  workspace.show(file);
  await plugin.runCommand('open');await tick();
  check('B','1 / 2','Другая версия');
  await click('Следующая песня');check('C','2 / 2','Снег');
});

test('several concerts with properties leave the numeric order of the songs in their folder intact',async t=>{
  const {plugin,vault,workspace,song}=await fixture(t);
  vault.add('Live/Утро.md','---\nstagecharts: setlist\n---\n'+order);
  vault.add('Live/Вечер.md','---\nstagecharts: playlist\n---\n[[04 Лето]]\n[[01 Снег]]');
  workspace.show(song);
  for(const command of ['open','folder']){
    await plugin.runCommand(command);await tick();
    check('C','1 / 4','Снег');
    await click('Следующая песня');check('D','2 / 4','Тучи');
    await click('Выйти');
  }
});

test('two reserved names disable automatic selection but both lists remain playable',async t=>{
  const {plugin,vault,workspace,song}=await fixture(t,'Сет-лист');
  const first=vault.getFileByPath('Live/Сет-лист.md');
  const second=vault.add('Live/Playlist.md','1. [[04 Лето]]\n2. [[01 Снег]]');
  workspace.show(song);
  for(const command of ['open','folder']){
    await plugin.runCommand(command);await tick();
    check('C','1 / 4','Снег');
    await click('Выйти');
  }
  workspace.show(first);await plugin.runCommand('open');
  check('G','1 / 3','Вступление');await click('Выйти');
  workspace.show(second);await plugin.runCommand('open');
  check('F','1 / 2','Лето');
});

test('direct launch follows the reserved list arrangement and shares its transposition only with that concert',async t=>{
  const {plugin,vault,workspace,song}=await fixture(t);
  song.text+='\n\n## Акустика\n'+chart('Am');
  const list=vault.add('Live/Сет-лист.md','1. [[03 Море]]\n2. [[01 Снег#Акустика|Дуэт]]');
  const other=vault.add('Live/Летний концерт.md',
    '---\nstagecharts: playlist\n---\n- [[01 Снег#Акустика]]\n- [[04 Лето]]');
  const open=async file=>{workspace.show(file);await plugin.runCommand('open');await tick();};
  await open(song);check('Am','2 / 2','Дуэт');
  await click('Тональность и вид');
  await click('Выше на полтона');await click('Выше на полтона');
  await click('Готово');await plugin.jobs;check('Bm','2 / 2','Дуэт');
  await click('Выйти');await open(other);check('Am','1 / 2','Снег');
  await click('Выйти');await open(list);await click('Следующая песня');
  check('Bm','2 / 2','Дуэт');
});

test('inline launch targets the chosen block of a later track without changing its encore',async t=>{
  const {plugin,song}=await fixture(t,'playlist');
  song.text+='\n\n## Акустика\n'+chart('Am');
  const el=document.body.createDiv();
  await plugin.fences.stagecharts('Am\n',el,{
    sourcePath:song.path,getSectionInfo:()=>({lineStart:5,text:song.text})
  });
  await click('На сцену',el);check('Am','2 / 3','Снег');
  await click('Следующая песня');check('C','3 / 3','На бис');
  await click('Предыдущая песня');check('Am','2 / 3','Снег');
});
