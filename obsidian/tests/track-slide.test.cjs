'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,click}=require('./host.cjs');
const {El}=require('./dom.cjs');

async function open(t,{folder=false,reduced=false}={}){
  const animations=[];
  const previous=Object.getOwnPropertyDescriptor(El.prototype,'animate');
  El.prototype.animate=function(frames,options){
    const animation={page:this,frames,options,cancelled:false,cancel(){this.cancelled=true;}};
    animations.push(animation);
    return animation;
  };
  t.after(()=>{
    if(previous) Object.defineProperty(El.prototype,'animate',previous);
    else delete El.prototype.animate;
  });
  if(reduced) t.mock.method(document.defaultView,'matchMedia',q=>({matches:q==='(prefers-reduced-motion: reduce)'}));
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const {vault,workspace}=plugin.app;
  const tracks=['Am','Dm','G'].map((chord,i)=>vault.add('Live/'+(i+1)+'.md','~~~stagecharts\n'+(chord+' | C\n').repeat(60)+'~~~'));
  workspace.show(folder?tracks[0]:vault.add('Set.md','1. [[Live/1]]\n2. [[Live/2]]\n3. [[Live/3]]'));
  await plugin.onload();await plugin.runCommand('open');
  assert.equal(animations.length,0);
  return {stage:modals.at(-1),animations};
}

function swipe(view,dx){
  view.dispatchEvent({type:'touchstart',touches:[{clientX:180,clientY:240}]});
  view.dispatchEvent({type:'touchend',touches:[],changedTouches:[{clientX:180+dx,clientY:244}]});
}
const pages=stage=>stage.contentEl.querySelectorAll('.stc-page');
const firstChord=stage=>stage.view.querySelector('.sc-chord').textContent;
function checkSlide(stage,animations,old,direction){
  const pair=animations.slice(-2);
  const enter=pair.find(a=>a.page.contains(stage.view));
  const exit=pair.find(a=>a.page.contains(old));
  assert.equal(pages(stage).length,2);
  assert(enter && exit && enter!==exit);
  assert(enter.page.isConnected && exit.page.isConnected);
  assert(exit.page.inert && !enter.page.inert);
  assert.equal(exit.page.getAttribute('aria-hidden'),'true');
  assert.equal(stage.view.scrollTop,0);
  for(const [a,from,to] of [[enter,100*direction,0],[exit,0,-100*direction]]){
    assert.deepEqual(a.frames.map(f=>f.transform),['translateX('+from+'%)','translateX('+to+'%)']);
    assert.equal(a.options.duration,260);
    assert(!a.cancelled);
  }
  return enter;
}

test('fullscreen swipes slide the current scroll position out and the next chart in from the right',async t=>{
  const {stage,animations}=await open(t,{folder:true});
  await click('Скрыть управление');
  const old=stage.view;old.scrollTop=367;
  swipe(old,-125);
  assert.equal(stage.idx,1);assert.equal(firstChord(stage),'Dm');
  const enter=checkSlide(stage,animations,old,1);
  const counter=page=>page.querySelector('.stc-header .stc-counter').textContent;
  assert.equal(counter(enter.page),'2/3');
  assert.equal(counter(animations.find(a=>a.page.contains(old)).page),'1/3');
  assert.equal(old.scrollTop,367);
  enter.onfinish();
  assert(!old.isConnected);
  assert.equal(pages(stage).length,1);
  const second=stage.view;second.scrollTop=118;
  swipe(second,125);
  assert.equal(stage.idx,0);assert.equal(firstChord(stage),'Am');
  const back=checkSlide(stage,animations,second,-1);
  assert.equal(counter(back.page),'1/3');
  assert.equal(second.scrollTop,118);
  back.onfinish();
  assert(!second.isConnected);
  assert.equal(pages(stage).length,1);
  swipe(stage.view,125);
  assert.equal(animations.length,4);
});

test('rapid next, next and back replace unfinished slides, and closing cancels both pages',async t=>{
  const {stage,animations}=await open(t);
  const first=stage.view;
  await click('Следующая песня');
  checkSlide(stage,animations,first,1);
  const second=stage.view;
  stage.scope.key('ArrowRight');
  assert.equal(stage.idx,2);assert.equal(firstChord(stage),'G');
  assert.equal(animations.length,4);
  assert(animations.slice(0,2).every(a=>a.cancelled));
  assert(!first.isConnected);
  checkSlide(stage,animations,second,1);
  const third=stage.view;
  stage.scope.key('ArrowLeft');
  assert.equal(stage.idx,1);assert.equal(firstChord(stage),'Dm');
  assert.equal(animations.length,6);
  assert(animations.slice(0,4).every(a=>a.cancelled));
  assert(!second.isConnected);
  checkSlide(stage,animations,third,-1);
  stage.close();
  assert(animations.every(a=>a.cancelled && !a.page.isConnected));
});

test('reduced motion still switches songs instantly via buttons, keys and swipes',async t=>{
  const {stage,animations}=await open(t,{reduced:true});
  stage.view.scrollTop=220;
  await click('Следующая песня');
  assert.equal(firstChord(stage),'Dm');assert.equal(stage.view.scrollTop,0);
  stage.scope.key('ArrowLeft');assert.equal(firstChord(stage),'Am');
  swipe(stage.view,-112);assert.equal(firstChord(stage),'Dm');
  assert.equal(pages(stage).length,1);
  assert.equal(animations.length,0);
});
