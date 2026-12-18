'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click,notices}=require('./host.cjs');

const labels={
  en:{
    commands:{open:'Open song or setlist',folder:'Open folder in playing order',
      'new-set':'Create setlist from folder',edit:'Create or edit chord chart'},
    ribbon:'Stagecharts · Open on stage',stage:'Open on stage',edit:'Edit',set:'Open setlist'
  },
  ru:{
    commands:{open:'Открыть песню или сет-лист',folder:'Играть папку по порядку',
      'new-set':'Создать сет-лист из папки',edit:'Создать или изменить цифровку'},
    ribbon:'Цифровки · Открыть на сцене',stage:'На сцену',edit:'Изменить',set:'Играть сет'
  }
};

async function start(t,language,saved,app){
  const plugin=loadPlugin(process.env.PLUGIN_DIR,language);
  if(app) plugin.app=app;
  if(saved) plugin.saved.push(structuredClone(saved));
  t.after(()=>{if(!plugin.stopped) plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  return plugin;
}

for(const [locale,expected] of [['en','en'],['de','en'],['ru-RU','ru'],['RU_ru','ru']]){
  test('Obsidian '+locale+' selects '+expected+' command names and keeps command IDs',async t=>{
    const plugin=await start(t,locale);
    const commands=Object.fromEntries(Object.entries(plugin.commands).map(([id,c])=>[id,c.name]));
    assert.deepEqual(commands,labels[expected].commands);
    assert.equal(plugin.ribbons[0].title,labels[expected].ribbon);
    assert.equal(plugin.saved.length,0);
  });
}

test('Obsidian language takes precedence over Moment, then document language, then English',async t=>{
  const html=document.documentElement;
  const original=html.lang;
  t.after(()=>{if(original===undefined) delete html.lang;else html.lang=original;});
  const check=async (language,expected)=>{
    const plugin=await start(t,language);
    assert.equal(plugin.commands.open.name,labels[expected].commands.open);
  };
  html.lang='ru-RU';
  await check({getLanguage:()=>'de',moment:{locale:()=>'ru'}},'en');
  await check({getLanguage:undefined,moment:{locale:()=>'en'}},'en');
  await check({getLanguage:undefined},'ru');
  html.lang='en';
  await check({getLanguage:undefined,moment:{locale:()=>'ru-RU'}},'ru');
  await check({getLanguage:()=>'',moment:{locale:()=>'ru'}},'ru');
  html.lang='';
  await check({getLanguage:undefined},'en');
});

for(const language of ['ru','en']){
  test(language+' Reading view localizes the native chart, legacy chart and setlist actions',async t=>{
    const plugin=await start(t,language);
    const {vault}=plugin.app;
    const text='[Куплет]\nAm | G\n!Quiet!';
    const chart=vault.add('Песня.md','~~~stagecharts\n'+text+'\n~~~');
    const legacy=vault.add('Legacy.md','~~~chords\nC | G\n~~~');
    const list=vault.add('Night.md','---\nstagecharts: setlist\n---\n1. [[Песня]]');
    const ctx=(file,lineStart)=>({sourcePath:file.path,getSectionInfo:()=>({text:file.text,lineStart})});
    const el=document.body.createDiv();
    await plugin.fences.stagecharts(text,el,ctx(chart,0));
    const {stage,edit,set}=labels[language];
    assert.deepEqual(el.querySelectorAll('.stc-inline-actions button').map(b=>b.textContent),[stage,edit]);
    assert.equal(el.querySelector('.sc-title').textContent,'Куплет');
    assert.equal(el.querySelector('.sc-cue').textContent,'Quiet');
    for(const [file,tag,line,action] of [[legacy,'pre',0,stage],[list,'ol',3,set]]){
      const wrapper=document.body.createDiv();
      wrapper.createEl(tag);
      for(const run of plugin.processors) await run(wrapper,ctx(file,line));
      assert.equal(wrapper.querySelector('.stc-launch').textContent,action);
    }
    assert.equal(vault.writes.length,0);
  });
}

test('changing UI language across launches preserves saved shifts, preferences and both Markdown files',async t=>{
  const source='---\nkey: C\n---\n## Дуэт\n~~~stagecharts\n[Куплет]\nC | F\n!Стоп!\n~~~';
  const order='1. [[Песня#Дуэт|Encore]]';
  const ru=await start(t,'ru-RU',{partColors:{verse:'mint'},cols:6});
  const {vault,workspace}=ru.app;
  const song=vault.add('Live/Песня.md',source);
  const set=vault.add('Live/Сет-лист.md',order);
  workspace.show(set);
  await ru.runCommand('open');
  for(const name of ['Тональность и вид','Выше на полтона','Выше на полтона','Развернуть','Готово']) await click(name);
  await ru.jobs;
  const saved=structuredClone(ru.saved.at(-1));
  assert.deepEqual(Object.values(saved.shifts),[2]);
  assert.ok(saved.expanded);
  ru.unload();
  const en=await start(t,'en',saved,ru.app);
  await en.runCommand('open');
  const find=s=>en.active.contentEl.querySelector(s);
  assert.equal(find('.stc-song').textContent,'Encore');
  assert.equal(find('.stc-paper .sc-chord').textContent,'D');
  assert.equal(find('.stc-paper .sc-title').textContent,'Куплет');
  assert.equal(find('.stc-paper .sc-part').getAttribute('data-stc-color'),'mint');
  await click('Key and appearance');
  await click('Done');
  await en.jobs;
  assert.deepEqual(en.saved.at(-1),saved);
  assert.equal(song.text,source);
  assert.equal(set.text,order);
  assert.equal(vault.writes.length,0);
  assert.deepEqual(notices,[]);
});
