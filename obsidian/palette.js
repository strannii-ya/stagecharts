'use strict';
const {t}=require('./i18n');

const {groups,groupFor,swatches,tint,groupColor,chooseColor}=require('./appearance');
const {setIcon}=require('obsidian');

function element(parent,tag,cls,label){
  const el=parent.ownerDocument.createElement(tag);
  el.className='stc-'+cls;
  if(label!==undefined) el.textContent=label;
  parent.appendChild(el);
  return el;
}
function control(parent,cls,name,action){
  const b=element(parent,'button','button');
  b.type='button'; b.classList.add('stc-'+cls);b.setAttribute('aria-label',name);
  b.onclick=action;return b;
}
function symbol(el,icon){
  const span=element(el,'span','color-icon');setIcon(span,icon);
}

function colorGrid(body,set){
  const grid=element(body,'div','color-grid');
  const choices=[];
  for(const [id,label] of Object.entries(swatches)){
    const option=control(grid,'color-tile',label,()=>set(id));
    tint(option,id);
    element(option,'span','tile-label',label);
    symbol(option,'check');
    if (id==='off') option.classList.add('stc-unpainted');
    choices.push([option,id]);
  }
  return color=>{
    for(const [b,id] of choices) b.setAttribute('aria-pressed',String(color===id));
  };
}
function palettePanel(panel,{prefs,titles,preview}){
  const heading=panel.querySelector('.stc-panel-h');
  const top=panel.querySelector('.stc-panel-top');
  const back=control(top,'color-back',t('Назад к списку частей','Back to sections'),()=>list(true));
  setIcon(back,'chevron-left');
  top.prepend(back);
  const body=element(panel,'div','options-body');
  let scroll=0;
  const types=new Map(groups.map(g=>[g.id,g]));
  // Include conventional letter labels only when used in the current chart.
  for (const title of titles){
    const type=groupFor(title.textContent);
    if(type.id && !types.has(type.id)) types.set(type.id,type);
  }
  function list(restore=false){
    back.hidden=true;
    heading.textContent=t('Цвета частей','Section colors');
    body.replaceChildren();
    element(body,'div','color-copy',t('Цвет определяется по названию части во всех песнях. Например, «Куплет 2» и «Verse» получат один цвет.','Colors apply to all songs. For example, Verse and Verse 2 share a color.'));
    for (const item of types.values()){
      const color=groupColor(prefs,item);
      const b=control(body,'color-row',t('Выбрать цвет · ','Choose color · ')+item.label,()=>{scroll=body.scrollTop;picker(item);});
      tint(b,color);
      element(b,'span','color-label',item.label);
      element(b,'span','color-name',swatches[color]);
      symbol(b,'chevron-right');
    }
    body.scrollTop=restore?scroll:0;
  }
  function picker(item){
    back.hidden=false;
    heading.textContent=t('Цвет части','Section color');
    body.replaceChildren();
    const sample=element(body,'div','color-sample');
    element(sample,'div','color-part',item.label);
    const measures=element(sample,'div','color-bars');
    for(const text of ['Em','C','G','D/F♯']) element(measures,'span','color-chord',text);
    element(body,'div','color-copy',t('Для всех песен','Applies to all songs'));
    const selectColor=colorGrid(body,set);
    const label=t('Вернуть стандартный цвет','Restore default color');
    const reset=control(body,'reset-color',label,()=>set(null));
    reset.textContent=label;
    function draw(){
      const color=groupColor(prefs,item);
      tint(sample,color);
      selectColor(color);
      reset.disabled=!Object.hasOwn(prefs.partColors||{},item.id);
    }
    function set(value){
      chooseColor(prefs,item,value);
      draw();preview();
    }
    draw(); body.scrollTop=0;
  }
  list();
}
module.exports={palettePanel,element,control,symbol};
