'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadPlugin,modals,document,btn,click,notices}=require('./host.cjs');
const {swatches,groupFor,groupColor,chooseColor,gap,typography}=require('../appearance');
const demo=['[Интро]','Am','[Verse 1]','Am | F | G | Am','G | C','[Припев]','C | G | Am | F','[Припев]','[Сигнал]','C | G'].join('\n');
const file='~~~stagecharts\n'+demo+'\n~~~';
const root=()=>modals.at(-1)?.contentEl;
const find=s=>root().querySelector(s);
const all=s=>root().querySelectorAll(s);
const color=el=>el.getAttribute('data-stc-color');
const colors=()=>all('.stc-paper .sc-part,.stc-paper .sc-visit').map(color);
const rowGap=(el=find('.sc-score'))=>el.style.getPropertyValue('--sc-row-gap');
const preview=()=>find('.stc-spacing-preview .sc-score');
const metrics=score=>['fs','text-size','title-size','row-gap'].map(
  key=>score.style.getPropertyValue('--sc-'+key));
async function load(kind='song',data={}){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  plugin.saved.push(data);
  const {vault,workspace}=plugin.app;
  const a=vault.add('One.md',file), b=vault.add('Two.md',file);
  const s=vault.add('Set.md','1. [[One]]\n2. [[Two]]');
  workspace.show(kind==='set'?s:a);
  await plugin.onload();
  await plugin.runCommand('open');
  assert.deepEqual(notices,[]);
  return {plugin,vault,a,b};
}
test.afterEach(()=>{
  if (root()) modals.at(-1).plugin.unload();
  document.body.replaceChildren();notices.length=0;
});

test('Russian and English headings group by musical section, including numbered references',()=>{
  const palette={
    sky:['Куплет','КУПЛЕТ 2','Verse/2','Verse3','A1','А2'],
    rose:['ПРИПЕВ','Припев 3','Chorus 2','Chorus: solo','B3'],
    lilac:['Pre-Chorus','prechorus 2','пред-припев','Предприпев 1','Прехорус'],
    mint:['Вступление','ИНТРО','Intro 1'], peach:['Бридж','Bridge'],
    leaf:['Проигрыш','Interlude','Instrumental'],sand:['solo','Бас соло интровое'],
    mist:['Кода','outro','Break'],off:['Новый фрагмент','ПРИПЕВКА','Soloist']
  };
  for (const [value,names] of Object.entries(palette))
    for (const name of names) assert.equal(groupFor(name).color,value,name);
  assert.notEqual(groupFor('A1').id,groupFor('Verse').id);
  assert.equal(groupFor('A1').id,groupFor('A2').id);
  assert.deepEqual([undefined,0,-1,'bad',6,100].map(gap),[3,0,0,3,6,20]);
  const prefs={};
  chooseColor(prefs,groupFor('Припев'),'leaf');
  assert.equal(groupColor(prefs,groupFor('Chorus 2')),'leaf');
  chooseColor(prefs,groupFor('Chorus'),'invalid');
  assert.equal(groupColor(prefs,groupFor('Припев')),'rose');
  chooseColor(prefs,groupFor('Любая часть'),'rose');
  assert.equal(groupColor(prefs,groupFor('Любая часть')),'off');
  assert.deepEqual(prefs,{});
});

test('section ink and warnings remain legible on paper, title tags, editor selections and controls',()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
  function tokens(text,theme){
    const selector=theme==='light'?'.stc-root {':'[data-theme="'+theme+'"]';
    const at=text.indexOf(selector);
    assert.notEqual(at,-1,selector);
    const start=text.indexOf('{',at);
    text=text.slice(start,text.indexOf('}',start));
    return Object.fromEntries([...text.matchAll(/--([\w-]+):\s*#([\da-f]{6});/ig)].map(m=>[m[1],m[2]]));
  }
  function lum(hex){
    const vals=hex.match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return vals[0]*.2126+vals[1]*.7152+vals[2]*.0722;
  }
  const palettes=read('palette.css'), schemes=read('stage.css');
  for (const theme of ['light','dark','contrast']){
    const t=tokens(palettes,theme), scheme=tokens(schemes,theme);
    const other=tokens(palettes,theme==='light'?'dark':'light');
    if(theme==='contrast'){
      assert.equal(scheme.paper,'000000');
      assert.equal(scheme.bg,'000000');
      assert.equal(scheme.ink,'ffffff');
    }else if(theme==='dark') assert.equal(scheme.paper,'101816');
    for (const id of Object.keys(swatches)){
      const surfaces=[scheme.paper,scheme.panel,scheme.bg,scheme.soft];
      const inks=id==='off' ? [scheme.ink,scheme.accent,scheme.muted,scheme.warn]
        : [scheme.ink,t[id+'-fg'],t['section-muted'],t['section-warn']];
      if(id!=='off'){
        for(const suffix of ['-bg','-fg']) assert.notEqual(other[id+suffix],t[id+suffix]);
        surfaces.push(t[id+'-bg']);
      }
      for (const surface of surfaces) for(const token of inks){
        const bg=lum(surface), fg=lum(token), ratio=(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
        assert.ok(ratio>=4.5,[theme,id,token,surface,ratio].join(' '));
      }
    }
  }
});

test('an unknown saved theme falls back to Auto in the reader and inline charts',async()=>{
  const {plugin,a}=await load('song',{theme:'unknown'});
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts(demo,inline,{sourcePath:a.path,addChild(){}});
  assert.equal(root().dataset.theme,'auto');
  assert.equal(inline.firstElementChild.dataset.theme,'auto');
  await click('Тональность и вид');
  assert.equal(btn('Авто').getAttribute('aria-pressed'),'true');
});

test('Contrast previews independently of Dark and survives layout reset, reload and editing',async()=>{
  const {plugin,a,vault}=await load('song',{theme:'dark',partColors:{verse:'peach'}});
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts(demo,inline,{sourcePath:a.path,addChild(){}});
  assert.equal(inline.firstElementChild.dataset.theme,'dark');
  await click('Тональность и вид');
  const themes={Авто:'auto',Светлая:'light',Тёмная:'dark',Контрастная:'contrast'};
  for(const name of ['Контрастная','Тёмная','Светлая','Авто','Контрастная']){
    await click(name);
    assert.equal(root().dataset.theme,themes[name]);
    for(const label of Object.keys(themes)) assert.equal(btn(label).getAttribute('aria-pressed'),String(label===name));
    assert.equal(color(preview().querySelector('.sc-part')),'peach');
  }
  await click('Вернуть стандартный вид');
  assert.equal(btn('Контрастная').getAttribute('aria-pressed'),'true');
  await click('Готово');await plugin.jobs;
  assert.equal(inline.firstElementChild.dataset.theme,'contrast');
  const saved=plugin.saved.at(-1);
  assert.equal(saved.theme,'contrast');
  assert.deepEqual(saved.partColors,{verse:'peach'});
  await click('Выйти');plugin.unload();
  const next=await load('song',saved);
  assert.equal(root().dataset.theme,'contrast');
  for(const action of ['Скрыть управление','Показать управление','Редактировать','Текст']){
    await click(action);
    assert.equal(root().dataset.theme,'contrast');
  }
  assert.equal(vault.writes.length+next.vault.writes.length,0);
});

test('immediate row spacing preview, limits, persistent settings and both editors',async()=>{
  const {plugin,vault}=await load();
  assert.equal(rowGap(),'3px');
  await click('Тональность и вид');
  for(let i=0;i<3;i++) await click('Уменьшить интервал');
  assert.equal(rowGap(),'0px');assert(btn('Уменьшить интервал').disabled);
  assert.equal(rowGap(preview()),'0px');
  for(let i=0;i<20;i++) await click('Увеличить интервал');
  assert.equal(rowGap(),'20px');assert(btn('Увеличить интервал').disabled);
  assert.equal(rowGap(preview()),'20px');
  await click('3');await click('Тёмная');
  assert.deepEqual(preview().querySelectorAll('.sc-row').map(row=>row.children.length),[3,2]);
  assert.equal(preview().querySelector('.sc-row').style.getPropertyValue('--sc-n'),'3');
  await click('Готово');await plugin.jobs;
  const saved=plugin.saved.at(-1);
  assert.equal(saved.rowGap,20);
  assert.equal(saved.cols,3); assert.equal(saved.theme,'dark');
  await click('Выйти');plugin.unload();
  const next=await load('song',saved);
  assert.equal(rowGap(),'20px'); assert.equal(root().dataset.theme,'dark');
  await click('Редактировать');
  assert.equal(rowGap(),'20px');
  assert.equal(Number(find('.sc-row').style.getPropertyValue('--sc-n')),3);
  assert.equal(color(find('.sc-part')),'mint');
  await click('Текст');
  assert.equal(rowGap(),'20px');assert.equal(color(find('.sc-part')),'mint');
  assert.equal(vault.writes.length+next.vault.writes.length,0);
});

test('typography validates old, malformed and out-of-range preferences independently',()=>{
  assert.deepEqual(typography({size:31,rowGap:0}),{size:31,textSize:14,titleSize:14,rowGap:0});
  assert.deepEqual(typography({size:100,textSize:-1,titleSize:50,rowGap:2}),
    {size:44,textSize:10,titleSize:36,rowGap:2});
  assert.deepEqual(typography({size:0,textSize:'24',titleSize:NaN}),
    {size:16,textSize:14,titleSize:14,rowGap:3});
});

test('independent chord, cue and heading sizes reach the real preview, reading view and both editors',async()=>{
  const {plugin,a,vault}=await load();
  const inline=document.body.createDiv();
  await plugin.fences.stagecharts(demo,inline,{sourcePath:a.path,addChild(){}});
  const check=(...values)=>{
    const sizes=values.map(n=>n+'px');
    assert.deepEqual(metrics(find('.stc-paper .sc-score')),sizes);
    assert.deepEqual(metrics(preview()),sizes);
  };
  await click('Тональность и вид');
  assert(preview().querySelector('.sc-title'));
  assert(preview().querySelector('.sc-cue'));
  assert(preview().querySelector('.sc-chord'));
  check(25,14,14,3);
  await click('Увеличить аккорды');check(26,14,14,3);
  await click('Уменьшить текст');check(26,13,14,3);
  await click('Увеличить названия частей');check(26,13,15,3);
  await click('Увеличить интервал');check(26,13,15,4);
  await click('Тёмная');await click('6');check(26,13,15,4);
  assert.equal(preview().querySelector('.sc-row').children.length,6);
  await click('Готово');await plugin.jobs;
  const saved=plugin.saved.at(-1), expected=['26px','13px','15px','4px'];
  assert.deepEqual([saved.size,saved.textSize,saved.titleSize,saved.rowGap],[26,13,15,4]);
  assert.deepEqual(metrics(inline.querySelector('.sc-score')),expected);
  await click('Выйти');plugin.unload();
  const next=await load('song',saved);
  assert.deepEqual(metrics(find('.stc-paper .sc-score')),expected);
  await click('Редактировать');
  assert.deepEqual(metrics(find('.be-chart .sc-score')),expected);
  await click('Текст');
  assert.deepEqual(metrics(find('.stce-preview .sc-score')),expected);
  assert.equal(vault.writes.length+next.vault.writes.length,0);
});

test('only recognized groups use the global palette across songs and repeats',async()=>{
  const sectionColors={[JSON.stringify(['One.md',0,'припев',2])]:'lilac'};
  const {plugin,a,b,vault}=await load('set',{sectionColors,partColors:{'name/сигнал':'peach'}});
  assert.deepEqual(colors(),['mint','sky','rose','rose',null]);
  await click('Тональность и вид'); await click('Цвета частей');
  assert(!find('.stc-color-scope'));
  assert(!find('.stc-colors').textContent.includes('Сигнал'));
  await click('Выбрать цвет · Припев');await click('Мятный');
  assert.deepEqual(colors(),['mint','sky','mint','mint',null]);
  await click('Назад к списку частей');await click('Готово');
  await click('Следующая песня');
  assert.deepEqual(colors(),['mint','sky','mint','mint',null]);
  await click('Предыдущая песня');await click('Тональность и вид');await click('Тёмная');await click('Готово');
  assert.deepEqual(colors(),['mint','sky','mint','mint',null]);
  await click('Выйти');await plugin.jobs;plugin.unload();
  const saved=plugin.saved.at(-1);
  assert.deepEqual(saved.sectionColors,sectionColors);
  assert.deepEqual(saved.partColors,{chorus:'mint','name/сигнал':'peach'});
  const next=await load('song',saved);
  assert.deepEqual(colors(),['mint','sky','mint','mint',null]);
  await click('Тональность и вид');await click('Цвета частей');await click('Выбрать цвет · Припев');
  await click('Вернуть стандартный цвет');await click('Готово');
  assert.deepEqual(colors(),['mint','sky','rose','rose',null]);
  assert.equal(a.text,file);assert.equal(b.text,file);assert.equal(vault.writes.length+next.vault.writes.length,0);
});

test('direct color switch previews, persists, restores the palette and never changes line opacity',async()=>{
  const {plugin,vault}=await load('song',{partColors:{verse:'peach'},rowLineTransparency:65});
  const toggle='Раскраска частей';
  await click('Тональность и вид');
  assert.equal(btn(toggle).getAttribute('role'),'switch');
  assert.equal(btn(toggle).getAttribute('aria-checked'),'true');
  await click(toggle);
  assert.equal(btn(toggle).getAttribute('aria-checked'),'false');
  assert(find('.stc-open-colors').hidden);
  assert.deepEqual(colors(),[null,null,null,null,null]);
  assert(preview().hasAttribute('data-stc-monochrome'));
  assert.equal(color(preview().querySelector('.sc-part')),null);
  assert.equal(preview().style.getPropertyValue('--stc-line-opacity'),'0.35');
  await click('Готово');await plugin.jobs;
  const saved=plugin.saved.at(-1);
  assert.equal(saved.colorsEnabled,false);
  assert.deepEqual(saved.partColors,{verse:'peach'});
  await click('Выйти');plugin.unload();
  const next=await load('song',saved);
  await click('Скрыть управление');
  assert.deepEqual(colors(),[null,null,null,null,null]);
  await click('Показать управление');
  await click('Тональность и вид');await click(toggle);
  assert(!preview().hasAttribute('data-stc-monochrome'));
  assert.equal(color(preview().querySelector('.sc-part')),'peach');
  assert(!find('.stc-open-colors').hidden);
  await click('Готово');
  assert.deepEqual(colors(),['mint','peach','rose','rose',null]);
  assert.equal(vault.writes.length+next.vault.writes.length,0);
});

test('single song and set keep the full-screen toggle in the last slot of the same footer',async()=>{
  for(const kind of ['song','set']){
    const {plugin}=await load(kind);
    const footer=()=>find('.stc-footer');
    find('.stc-reader').scrollTop=85;
    assert.equal(footer().lastElementChild,btn('Скрыть управление'));
    await click('Скрыть управление');
    assert.equal(footer().lastElementChild,btn('Показать управление'));
    assert.equal(footer().children.length,1);
    assert.equal(find('.stc-reader').scrollTop,85);
    assert(!find('.stc-header .stc-maximize'));
    assert(!find('.sc-title').hasAttribute('role'));
    if (kind==='set'){
      modals.at(-1).scope.key('ArrowRight');
      assert.equal(find('.stc-header .stc-counter').textContent,'2/2');
      assert.equal(footer().lastElementChild,btn('Показать управление'));
      assert.equal(footer().children.length,1);
    }
    await click('Показать управление');
    assert.equal(footer().lastElementChild,btn('Скрыть управление'));
    assert.equal(find('.sc-title').getAttribute('role'),'button');
    plugin.unload();
  }
});
test('reading view refreshes without modifying other Markdown renderers, including global type color',async()=>{
  const {plugin,a}=await load();
  const el=document.body.createDiv();let child;
  await plugin.fences.stagecharts(demo,el,{sourcePath:a.path,getSectionInfo:()=>({lineStart:0,text:a.text}),addChild(c){child=c;}});
  assert.equal(rowGap(el.querySelector('.sc-score')),'3px');
  await click('Тональность и вид');await click('Цвета частей');await click('Выбрать цвет · Интро');
  await click('Без цвета');await click('Готово');
  assert.equal(color(el.querySelector('.sc-part')),null);
  await click('Тональность и вид');await click('Увеличить интервал');await click('Светлая');await click('Готово');
  assert.equal(rowGap(el.querySelector('.sc-score')),'4px');
  assert.equal(el.firstElementChild.dataset.theme,'light');
  child.unload();
  assert.equal(plugin.inlineCharts.size,0);
});
