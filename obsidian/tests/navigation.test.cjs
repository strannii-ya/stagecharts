'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,btn,click}=require('./host.cjs');

// Swap the reader window's animation clock, leaving the host event loop alone.
let frame,pending;
test.beforeEach(t=>{
  const win=document.defaultView,callbacks=new Map();
  let time=1000,id=0;
  t.mock.method(win,'requestAnimationFrame',fn=>{callbacks.set(++id,fn);return id;});
  t.mock.method(win,'cancelAnimationFrame',key=>{callbacks.delete(key);});
  pending=()=>callbacks.size;
  frame=(ms=0)=>{
    time+=ms;
    for(const [key,fn] of [...callbacks]) if(callbacks.delete(key)) fn(time);
  };
});
function settle(){
  frame();frame(400);
  assert.equal(pending(),0);
}
const stage=()=>modals.at(-1);
const find=selector=>stage().contentEl.querySelector(selector);
const reader=()=>find('.stc-reader');
const screen=(height=600,length=3000)=>{
  const view=reader();
  view.clientHeight=height;view.scrollHeight=length;
  view.getBoundingClientRect=()=>({top:80,height,bottom:80+height});
  return view;
};
async function open(set=false,saved){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  if(saved) plugin.saved.push(saved);
  const {vault,workspace}=plugin.app;
  const chart='~~~stagecharts\n[Куплет]\n'+'Em | C | D | G\n'.repeat(60)+'~~~';
  const single=vault.add('One.md',chart);
  vault.add('Two.md',chart);
  workspace.show(set?vault.add('Songs.md','1. [[One]]\n2. [[Two]]'):single);
  await plugin.onload();await plugin.runCommand('open');
  return plugin;
}
test.afterEach(()=>{
  if(stage())stage().plugin.unload();
  document.body.replaceChildren();
});
const point=(y,x=175)=>({clientX:x,clientY:y});
function tap(el,y,dx=0,dy=0){
  el.dispatchEvent({type:'touchstart',touches:[point(y)]});
  el.dispatchEvent({type:'touchend',touches:[],changedTouches:[point(y+dy,175+dx)]});
}
const mouse=(el,y)=>el.dispatchEvent({type:'click',button:0,clientY:y,clientX:120});

test('the two halves turn one overlapping page only in focus mode, with no synthetic double click',async()=>{
  await open();
  tap(screen(),600);mouse(reader(),600);settle();
  assert.equal(reader().scrollTop,0);
  await click('Скрыть управление');
  const view=screen(),chord=find('.sc-chord');
  tap(chord,646);mouse(chord,646);
  assert.equal(pending(),1);
  assert.equal(view.scrollTop,0);
  frame();frame(100);
  const first=view.scrollTop;
  frame(100);
  assert(first>0 && first<view.scrollTop && view.scrollTop<480);
  frame(200);
  assert.equal(view.scrollTop,480);
  assert.equal(pending(),0);
  tap(chord,430,4,2);settle();assert.equal(view.scrollTop,960);
  tap(chord,120);settle();assert.equal(view.scrollTop,480);
  tap(find('.stc-song'),55);settle();assert.equal(view.scrollTop,0);
  tap(chord,120);settle();assert.equal(view.scrollTop,0);
  view.scrollTop=2300;tap(chord,485);settle();assert.equal(view.scrollTop,2400);
  tap(chord,485);settle();assert.equal(view.scrollTop,2400);
  await click('Показать управление');
  tap(screen(),140);settle();assert.equal(reader().scrollTop,2400);
});

test('desktop clicks use the current reader size and stop at both ends',async()=>{
  await open();await click('Скрыть управление');
  const view=screen();
  mouse(view,640);settle();assert.equal(view.scrollTop,480);
  mouse(view,150);settle();assert.equal(view.scrollTop,0);
  screen(240,1100);mouse(view,270);settle();
  assert.equal(view.scrollTop,192);
  mouse(view,90);settle();assert.equal(view.scrollTop,0);
  screen(750,750);mouse(view,660);settle();assert.equal(view.scrollTop,0);
});

test('page step uses 50–100% of the current viewport and persists independently of the standard view',async()=>{
  const plugin=await open();
  const slider=()=>find('input.stc-page-slider');
  for(const [before,percent] of [[80,50],[50,100],[100,73]]){
    await click('Тональность и вид');
    const control=slider(),song=find('.stc-paper .sc-score'),saveCount=plugin.saved.length;
    assert.equal(control.getAttribute('aria-label'),'Шаг перелистывания');
    assert.deepEqual([control.type,control.min,control.max,control.step],['range','50','100','1']);
    assert.equal(control.value,String(before));
    control.value=String(percent);control.dispatchEvent({type:'input'});
    assert.equal(find('.stc-page-value').textContent,percent+'%');
    assert.equal(control.getAttribute('aria-valuetext'),percent+'% экрана');
    assert.equal(find('.stc-paper .sc-score'),song);
    assert.equal(plugin.saved.length,saveCount);
    await click('Вернуть стандартный вид');
    assert.equal(slider().value,String(percent));
    await click('Готово');await plugin.jobs;
    assert.equal(plugin.saved.at(-1).pageStep,percent);
    await click('Скрыть управление');
    const view=screen(591);
    tap(view,600);settle();
    assert.equal(view.scrollTop,Math.round(591*percent/100));
    tap(view,100);settle();
    assert.equal(view.scrollTop,0);
    await click('Показать управление');
  }
  const data=plugin.saved.at(-1);
  assert.equal(plugin.app.vault.writes.length,0);
  plugin.unload();
  await open(true,data);await click('Скрыть управление');
  stage().scope.key('ArrowRight');assert.equal(stage().idx,1);
  tap(screen(),600);settle();assert.equal(reader().scrollTop,438);
});

test('the full-screen navigation bar is opt-in and persists independently of layout settings',async()=>{
  const label='Навигация в полном экране';
  const plugin=await open(true,{theme:'contrast',fullScreenNav:'true'});
  const next=()=>find('.stc-footer .stc-next');
  assert.equal(next().textContent,'Далее · Two');
  await click('Скрыть управление');
  assert.equal(next(),null);
  await click('Показать управление');await click('Тональность и вид');
  assert.equal(btn(label).getAttribute('role'),'switch');
  assert.equal(btn(label).getAttribute('aria-checked'),'false');
  await click(label);await click('Вернуть стандартный вид');
  assert.equal(btn(label).getAttribute('aria-checked'),'true');
  assert.equal(plugin.saved.length,1);
  await click('Готово');await plugin.jobs;
  const saved=plugin.saved.at(-1);
  assert.equal(saved.fullScreenNav,true);
  await click('Скрыть управление');
  assert.equal(next().textContent,'Далее · Two');
  assert(btn('Предыдущая песня').disabled);
  await click('Следующая песня');
  assert.equal(next().textContent,'Конец сета');
  assert(btn('Следующая песня').disabled);
  await click('Предыдущая песня');
  assert.equal(next().textContent,'Далее · Two');
  plugin.unload();
  const reopened=await open(true,saved);
  await click('Скрыть управление');
  assert.equal(next().textContent,'Далее · Two');
  await click('Показать управление');await click('Тональность и вид');
  assert.equal(btn(label).getAttribute('aria-checked'),'true');
  await click(label);await click('Готово');await reopened.jobs;
  assert.equal(reopened.saved.at(-1).fullScreenNav,false);
  assert.equal(next().textContent,'Далее · Two');
  await click('Скрыть управление');
  assert.equal(next(),null);
  assert.equal(plugin.app.vault.writes.length+reopened.app.vault.writes.length,0);
});

test('invalid stored page steps clamp to limits or fall back to 80%',async()=>{
  for(const [pageStep,expected] of [[0,50],[999,100],[null,80],['90',80],[60.5,80]]){
    const plugin=await open(false,{pageStep});
    await click('Тональность и вид');
    assert.equal(find('.stc-page-slider').value,String(expected));
    await click('Готово');await click('Скрыть управление');
    tap(screen(),600);settle();assert.equal(reader().scrollTop,6*expected);
    plugin.unload();
  }
});

test('drags, cancelled touches, pinch, hold and manual scroll do not cause a page turn',async()=>{
  await open();await click('Скрыть управление');
  const view=screen();
  view.scrollTop=300;
  tap(view,600,0,-68);
  for(const touches of [[point(540)],[point(610),point(590)]]){
    view.dispatchEvent({type:'touchstart',touches:[point(600)]});
    view.dispatchEvent({type:'touchmove',touches});
    view.dispatchEvent({type:'touchend',touches:[],changedTouches:[point(600)]});
  }
  view.dispatchEvent({type:'touchstart',touches:[point(600)]});
  view.dispatchEvent({type:'touchcancel',touches:[]});mouse(view,600);
  const now=Date.now;
  try {
    view.dispatchEvent({type:'touchstart',touches:[point(600)]});
    Date.now=()=>now()+700;
    view.dispatchEvent({type:'touchend',touches:[],changedTouches:[point(600)]});
  }finally{Date.now=now;}
  settle();assert.equal(view.scrollTop,300);
  view.dispatchEvent({type:'touchstart',touches:[point(600)]});
  view.scrollTop=337;
  view.dispatchEvent({type:'touchend',touches:[],changedTouches:[point(600)]});
  settle();assert.equal(view.scrollTop,337);
});

for(const fullScreenNav of [false,true]) test('set swipes, taps and controls stay independent with full-screen navigation '+(fullScreenNav?'on':'off'),async()=>{
  await open(true,{fullScreenNav});await click('Скрыть управление');
  tap(screen(),520,-112,7);
  assert.equal(stage().idx,1);
  const view=screen();
  mouse(view,520);settle();assert.equal(view.scrollTop,0);
  tap(view,520);settle();assert.equal(view.scrollTop,480);
  assert.equal(!!find('.stc-footer .stc-queue'),fullScreenNav);
  assert.equal(!!find('.stc-focus-minimal'),!fullScreenNav);
  const queue=btn(fullScreenNav?'Сет-лист':'Список песен · 2 из 2');
  tap(queue,fullScreenNav?709:55);await click(queue);
  assert(find('.stc-setlist'));assert.equal(view.scrollTop,480);
  tap(view,160);settle();assert.equal(view.scrollTop,480);
  await click('Готово');tap(btn('Показать управление'),709);
  assert.equal(view.scrollTop,480);
  tap(view,160,103,0);settle();assert.equal(stage().idx,0);assert.equal(reader().scrollTop,0);
});

test('a reverse tap starts at the visible position and replaces the previous animation',async()=>{
  await open();await click('Скрыть управление');
  const view=screen();
  view.scrollTop=800;
  tap(view,600);frame();frame(180);
  const middle=view.scrollTop;
  assert(middle>800 && middle<1280);
  tap(view,120);
  assert.equal(view.scrollTop,middle);
  assert.equal(pending(),1);
  frame();frame(120);
  assert(view.scrollTop<middle && view.scrollTop>middle-480);
  frame(280);assert.equal(view.scrollTop,middle-480);
  assert.equal(pending(),0);
});

test('wheel and touch scrolling interrupt an animation without snapping to its destination',async()=>{
  await open();await click('Скрыть управление');
  const view=screen();
  tap(view,600);frame();frame(120);
  view.dispatchEvent({type:'wheel',deltaY:30});
  view.scrollTop+=30;
  const afterWheel=view.scrollTop;
  settle();assert.equal(view.scrollTop,afterWheel);
  tap(view,600);frame();frame(120);
  view.dispatchEvent({type:'touchstart',touches:[point(600)]});
  view.dispatchEvent({type:'touchmove',touches:[point(540)]});
  view.scrollTop+=60;
  const afterDrag=view.scrollTop;
  view.dispatchEvent({type:'touchend',touches:[],changedTouches:[point(540)]});
  settle();assert.equal(view.scrollTop,afterDrag);
});

test('changing songs stops an in-flight turn without moving either reader again',async()=>{
  await open(true,{fullScreenNav:true});await click('Скрыть управление');
  const old=screen();
  tap(old,600);frame();frame(150);
  const position=old.scrollTop;
  await click('Следующая песня');
  assert.equal(stage().idx,1);
  settle();assert.equal(old.scrollTop,position);assert.equal(reader().scrollTop,0);
});

test('the reduced motion preference keeps immediate paging in both directions',async t=>{
  t.mock.method(document.defaultView,'matchMedia',query=>({matches:query==='(prefers-reduced-motion: reduce)'}));
  await open();await click('Скрыть управление');
  const view=screen();
  tap(view,600);assert.equal(view.scrollTop,480);
  tap(view,120);assert.equal(view.scrollTop,0);
  assert.equal(pending(),0);
});
