'use strict';

const {groups,swatches,lineColors,tint,groupColor,sectionColor,chooseColor}=require('./appearance');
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
function rowLinePicker(body,prefs,preview){
  const row=element(body,'div','option');
  const title='Линии между строками';
  element(row,'span','option-label',title);
  const toggle=control(row,'color-switch',title,()=>{
    prefs.rowLines=!prefs.rowLines;
    draw();preview();
  });
  toggle.setAttribute('role','switch');
  const strip=element(row,'div','line-palette');
  strip.setAttribute('role','group');
  strip.setAttribute('aria-label','Цвет линии');
  const label=element(strip,'span','option-label','Цвет линии');
  const hint=element(label,'span','sample');
  const choices=[];
  for(const [id,name] of Object.entries(lineColors)){
    const b=control(strip,'line-chip','Цвет линии · '+name,()=>{
      prefs.rowLineColor=id;
      draw();preview();
    });
    b.title=name;
    b.setAttribute('data-stc-lines',id);
    symbol(b,'check');
    choices.push([b,id]);
  }
  function draw(){
    toggle.setAttribute('aria-checked',String(prefs.rowLines));
    strip.hidden=!prefs.rowLines;
    hint.textContent=lineColors[prefs.rowLineColor];
    for(const [b,id] of choices) b.setAttribute('aria-pressed',String(id===prefs.rowLineColor));
  }
  draw();
}
function palettePanel(panel,{prefs,sections,selected,preview,editPart}){
  const heading=panel.querySelector('.stc-panel-h');
  const top=panel.querySelector('.stc-panel-top');
  const back=control(top,'color-back','Назад к списку частей',()=>list(true));
  setIcon(back,'chevron-left');
  top.prepend(back);
  const body=element(panel,'div','options-body');
  let scope=selected?'song':'all', scroll=0;
  const types=new Map(groups.map(g=>[g.id,g]));
  for(const s of sections) if(!types.has(s.group.id)) types.set(s.group.id,s.group);
  const current=item=>scope==='all'?groupColor(prefs,item):sectionColor(prefs,item);
  const caption=item=>scope==='all'?item.label:item.number+' · '+item.name;
  function list(restore=false){
    back.hidden=true;
    heading.textContent='Цвета частей';
    body.replaceChildren();
    const master=element(body,'div','option');
    element(master,'span','option-label','Подсветка частей');
    const on=prefs.colorsEnabled!==false;
    const toggle=control(master,'color-switch','Подсветка частей',()=>{
      prefs.colorsEnabled=!on; preview(); list();
    });
    toggle.setAttribute('role','switch');toggle.setAttribute('aria-checked',String(on));
    if(!on) return;
    if(sections.length){
      const switcher=element(body,'div','choices');
      switcher.classList.add('stc-color-scope');
      for(const [id,label] of [['all','Все песни'],['song','Эта песня']]){
        const b=control(switcher,'scope',label,()=>{scope=id;list();});
        b.textContent=label;b.setAttribute('aria-pressed',String(scope===id));
      }
    }
    element(body,'div','color-copy',scope==='all'
      ?'Одинаковые части во всех песнях получат один цвет.'
      :'Можно выбрать свой цвет для каждого появления части.');
    for (const item of scope==='all'?types.values():sections){
      const color=current(item);
      const b=control(body,'color-row','Выбрать цвет · '+caption(item),()=>{scroll=body.scrollTop;picker(item);});
      tint(b,color);
      element(b,'span','color-label',caption(item));
      element(b,'span','color-name',swatches[color]);
      symbol(b,'chevron-right');
    }
    body.scrollTop=restore?scroll:0;
  }
  function picker(item){
    back.hidden=false;
    heading.textContent='Цвет части';
    body.replaceChildren();
    const sample=element(body,'div','color-sample');
    element(sample,'div','color-part',caption(item));
    const measures=element(sample,'div','color-bars');
    for(const text of ['Em','C','G','D/F♯']) element(measures,'span','color-chord',text);
    if(scope==='song' && editPart){
      const edit=control(body,'edit-part','Изменить часть',()=>editPart(item));
      symbol(edit,'pencil');
      element(edit,'span','label','Изменить часть');
    }
    const description=scope==='all'?'Для всех песен':'Только для этой части в песне';
    element(body,'div','color-copy',description);
    const selectColor=colorGrid(body,set);
    const label=scope==='all'?'Вернуть стандартный цвет':'Как во всех песнях';
    const reset=control(body,'reset-color',label,()=>set(null));
    reset.textContent=label;
    function draw(){
      const color=current(item);
      tint(sample,color);
      selectColor(color);
      reset.disabled=!Object.hasOwn((scope==='all'?prefs.partColors:prefs.sectionColors)||{},item.id);
    }
    function set(value){
      chooseColor(prefs,scope,item.id,value);
      draw();preview();
    }
    draw(); body.scrollTop=0;
  }
  if(selected) picker(selected);
  else list();
}
module.exports={palettePanel,rowLinePicker,colorGrid,element,control,symbol};
