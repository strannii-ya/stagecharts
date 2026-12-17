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
async function open(set=false){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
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
  assert(first>0 && first<view.scrollTop && view.scrollTop<540);
  frame(200);
  assert.equal(view.scrollTop,540);
  assert.equal(pending(),0);
  tap(chord,430,4,2);settle();assert.equal(view.scrollTop,1080);
  tap(chord,120);settle();assert.equal(view.scrollTop,540);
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
  mouse(view,640);settle();assert.equal(view.scrollTop,540);
  mouse(view,150);settle();assert.equal(view.scrollTop,0);
  screen(240,1100);mouse(view,270);settle();
  assert(view.scrollTop>=192 && view.scrollTop<216);
  mouse(view,90);settle();assert.equal(view.scrollTop,0);
  screen(750,750);mouse(view,660);settle();assert.equal(view.scrollTop,0);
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

test('swiping a set changes songs without paging, and queue and exit controls stay independent',async()=>{
  await open(true);await click('Скрыть управление');
  tap(screen(),520,-112,7);
  assert.equal(stage().idx,1);
  const view=screen();
  mouse(view,520);settle();assert.equal(view.scrollTop,0);
  tap(view,520);settle();assert.equal(view.scrollTop,540);
  tap(btn('Сет-лист'),709);await click('Сет-лист');
  assert(find('.stc-setlist'));assert.equal(view.scrollTop,540);
  tap(view,160);settle();assert.equal(view.scrollTop,540);
  await click('Готово');tap(btn('Показать управление'),709);
  assert.equal(view.scrollTop,540);
  tap(view,160,103,0);settle();assert.equal(stage().idx,0);assert.equal(reader().scrollTop,0);
});

test('a reverse tap starts at the visible position and replaces the previous animation',async()=>{
  await open();await click('Скрыть управление');
  const view=screen();
  view.scrollTop=800;
  tap(view,600);frame();frame(180);
  const middle=view.scrollTop;
  assert(middle>800 && middle<1340);
  tap(view,120);
  assert.equal(view.scrollTop,middle);
  assert.equal(pending(),1);
  frame();frame(120);
  assert(view.scrollTop<middle && view.scrollTop>middle-540);
  frame(280);assert.equal(view.scrollTop,middle-540);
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
  await open(true);await click('Скрыть управление');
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
  tap(view,600);assert.equal(view.scrollTop,540);
  tap(view,120);assert.equal(view.scrollTop,0);
  assert.equal(pending(),0);
});
