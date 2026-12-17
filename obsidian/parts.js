'use strict';

const {Score}=require('./core');
const {setIcon}=require('obsidian');
const {decorate,identifySections,groupFor,groupColor,sectionColor,tint,swatches}=require('./appearance');
const {colorGrid,element,control,symbol}=require('./palette');

function decorateEditor(score,{prefs,context},sectionColors,open){
  decorate(score,{...prefs,sectionColors},context,section=>open(section.number-1),true);
  for (const title of score.querySelectorAll('.sc-title')){
    const icon=element(title,'span','part-pencil');
    icon.setAttribute('aria-hidden','true');
    setIcon(icon,'pencil');
  }
}

// Re-key overrides in one pass so names shared with a later verse or a
// shorthand reference cannot cause two occurrences to exchange colors.
function moveColors(previous,before,after,index,choice){
  const next={...previous};
  for(const s of before) delete next[s.id];
  after.forEach((s,i)=>{
    const value=i===index?choice:previous?.[before[i]?.id];
    if(value) next[s.id]=value;
    else delete next[s.id];
  });
  const keys=Object.keys(next);
  if(keys.length===Object.keys(previous||{}).length && keys.every(k=>next[k]===previous[k])) return previous;
  return keys.length?next:undefined;
}

function openParts(root,{prefs,context},state,index,done){
  const {source,sectionColors}=state;
  const details=Score.sections(source);
  const identify=items=>identifySections(items.map(item=>item.name),context);
  const sections=identify(details);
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
    element(body,'div','color-copy','Выберите часть, чтобы изменить название, повторы, пометку или цвет.');
    for(const s of sections){
      const i=s.number-1, times=details[i].times;
      const color=sectionColor({...prefs,sectionColors},s);
      const b=control(body,'color-row','Изменить часть '+s.number+' · '+s.name,()=>form(i));
      tint(b,color);
      element(b,'span','color-label',s.number+' · '+s.name+(times>1?' ×'+times:''));
      element(b,'span','color-name',swatches[color]);
      symbol(b,'pencil');
    }
  }
  function form(i){
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',times:1};
    const original=sectionColors?.[sections[i]?.id];
    let choice=original;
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
    const heading=element(body,'div','part-color-head');
    element(heading,'strong','option-label','Цвет части');
    const reset=control(heading,'part-reset','Как во всех песнях',()=>choose(undefined));
    reset.textContent='Как во всех песнях';
    if(prefs.colorsEnabled===false)
      element(body,'div','color-copy','Цвет сохранится. Для показа включите подсветку в «Тональность и вид → Цвета частей».');
    const select=colorGrid(body,choose);
    function choose(value){
      choice=value;
      reset.disabled=!choice;
      select(choice||groupColor(prefs,groupFor(name.value)));
    }
    name.oninput=()=>choose(choice);
    choose(choice);
    function submit(){
      try{
        if(!name.value.trim()) throw Error('Введите название части.');
        const base=adding?'[Часть]\n'+source:source;
        const next=Score.editSection(base,i,{name:name.value,times:times.value,cue:cue.value});
        const updated=identify(Score.sections(next));
        const colors=moveColors(sectionColors,sections,updated,i,choice);
        close({source:next,sectionColors:colors},i);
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
