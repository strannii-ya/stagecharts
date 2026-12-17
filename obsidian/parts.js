'use strict';

const {Score}=require('./core');
const {setIcon}=require('obsidian');
const {decorate,groupFor,groupColor,tint}=require('./appearance');
const {element,control,symbol}=require('./palette');

function decorateEditor(score,prefs,open){
  decorate(score,prefs,open);
  for (const title of score.querySelectorAll('.sc-title')){
    const icon=element(title,'span','part-pencil');
    icon.setAttribute('aria-hidden','true');
    setIcon(icon,'pencil');
  }
}

function openParts(root,prefs,source,index,done){
  const details=Score.sections(source);
  const shade=element(root,'div','shade');
  const panel=element(shade,'div','panel');
  panel.classList.add('stc-colors','stc-parts');
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  const top=element(panel,'div','panel-top');
  const body=element(panel,'div','options-body');
  function close(patch,edited){
    shade.remove();
    done(patch,edited);
  }
  function page(title){
    top.replaceChildren();body.replaceChildren();body.scrollTop=0;
    panel.setAttribute('aria-label',title);
    element(top,'strong','panel-h',title);
  }
  function action(label,fn,cls='done'){
    const b=control(top,cls,label,fn);
    b.textContent=label;
    return b;
  }
  function list(){
    page('Части');
    action('Закрыть',()=>close()).focus({preventScroll:true});
    element(body,'div','color-copy','Выберите часть, чтобы изменить название, число проходов или пометку.');
    for(const [i,{name,times}] of details.entries()){
      const label=(i+1)+' · '+name;
      const b=control(body,'color-row','Изменить часть '+label,()=>form(i));
      tint(b,groupColor(prefs,groupFor(name)));
      element(b,'span','color-label',label+(times>1?' ×'+times:''));
      symbol(b,'pencil');
    }
  }
  function form(i){
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',times:1};
    page(adding?'Новая часть':'Часть '+(i+1));
    const cancel=action('Отмена',()=>close(),'plain');
    const apply=action('Применить',submit);
    top.prepend(cancel);
    const field=(label,value,placeholder)=>{
      const row=element(body,'label','part-field');
      element(row,'span','option-label',label);
      const input=element(row,'input','filter');
      input.type='text';input.value=value;input.placeholder=placeholder;
      input.setAttribute('aria-label',label);input.autocomplete='off';
      return input;
    };
    const name=field('Название части',part.name,'Например, Куплет');
    const row=element(body,'div','option');
    element(row,'span','option-label','Число проходов');
    const adjust=element(row,'div','adjust');
    const less=control(adjust,'decrease','Меньше проходов части',()=>step(-1));
    setIcon(less,'minus');
    const times=element(adjust,'input','part-times');
    times.type='text';times.inputMode='numeric';times.maxLength=2;
    times.setAttribute('aria-label','Число проходов части');
    times.value=String(part.times);
    const more=control(adjust,'increase','Больше проходов части',()=>step(1));
    setIcon(more,'plus');
    function step(n){
      times.value=String(Math.max(1,Math.min(99,(parseInt(times.value,10)||0)+n)));
      limits();
    }
    function limits(){less.disabled=Number(times.value)<=1;more.disabled=Number(times.value)>=99;}
    limits();times.oninput=limits;
    const cue=field('Пометка',part.cue,'Например, тише');
    const error=element(panel,'div','part-error');
    error.setAttribute('role','alert');
    function submit(){
      try{
        if(!name.value.trim()) throw Error('Введите название части.');
        const base=adding?'[Часть]\n'+source:source;
        const next=Score.editSection(base,i,{name:name.value,times:times.value,cue:cue.value});
        close({source:next},i);
      }catch(e){error.textContent=e.message;}
    }
    panel.onkeydown=e=>{
      if(e.isComposing || e.key!=='Enter' || !e.target.matches('input')) return;
      e.preventDefault();e.stopPropagation();submit();
    };
    apply.focus({preventScroll:true});
  }
  if(!details.length) form(0);
  else if(Number.isInteger(index) && details[index]) form(index);
  else list();
  return ()=>close();
}

module.exports={openParts,decorateEditor};
