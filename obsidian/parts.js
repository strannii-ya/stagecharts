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
  const original=source, initial=Score.sectionLayout(source);
  // Keep the last explicit grouping while the user moves a part across a
  // chain. Temporarily separating two neighbours must not sever their link.
  let order=initial.map((_,i)=>({original:i,slot:i}));
  let grouped=source, details=initial, selected, cancelPage;
  const shade=element(root,'div','shade');
  const panel=element(shade,'div','panel');
  panel.classList.add('stc-colors','stc-parts');
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-modal','true');
  const top=element(panel,'div','panel-top');
  const body=element(panel,'div','options-body');
  const error=element(panel,'div','part-error');
  error.setAttribute('role','alert');
  function close(patch,edited){
    shade.remove();
    done(patch,edited);
  }
  function page(title){
    top.replaceChildren();body.replaceChildren();body.scrollTop=0;
    panel.onkeydown=null;error.textContent='';
    cancelPage=()=>close();
    panel.setAttribute('aria-label',title);
    element(top,'strong','panel-h',title);
  }
  function action(label,fn,cls='done'){
    const b=control(top,cls,label,fn);
    b.textContent=label;
    return b;
  }
  function arrange(i,delta){
    try{
      const target=i+delta;
      const moved=order.slice();
      [moved[i],moved[target]]=[order[target],order[i]];
      const next=delta ? Score.reorderSections(grouped,moved.map(part=>part.slot))
        : Score.joinSection(source,i,!details[i].joined);
      details=Score.sectionLayout(next);
      order=moved;source=next;selected=target;
      if(!delta){
        grouped=source;
        order.forEach((part,index)=>{part.slot=index;});
      }
      list(delta);
    }catch(e){error.textContent=e.message;}
  }
  function list(delta){
    const scroll=body.scrollTop;
    page('Части');
    if(source!==original) top.prepend(action('Отмена',cancelPage,'plain'));
    const finish=source===original ? action('Закрыть',cancelPage)
      : action('Готово',()=>close({source},selected));
    element(body,'div','color-copy',details.length>1
      ? 'Стрелки меняют порядок частей. Нажмите на название, чтобы изменить его или добавить пометку.'
      : 'Нажмите на название, чтобы изменить часть.');
    let focus;
    for(const [i,{name,times,empty,joined}] of details.entries()){
      const label=(i+1)+' · '+name;
      if(joined || (empty && details[i-1]?.empty)){
        const pair=element(body,'div','part-link');
        const text=joined?'Разделить':'В одну строку';
        const link=control(pair,'part-join',text+' · '+details[i-1].name+' и '+name,()=>arrange(i,0));
        setIcon(link,joined?'unlink':'link');
        element(link,'span','label',text);
        link.setAttribute('aria-pressed',String(joined));
        if(selected===i && delta===0) focus=link;
      }
      const row=element(body,'div','part-row');
      const b=control(row,'color-row','Изменить часть '+label,()=>form(i));
      tint(b,groupColor(prefs,groupFor(name)));
      element(b,'span','color-label',label+(times>1?' ×'+times:''));
      symbol(b,'pencil');
      if(selected===i) {
        row.classList.add('stc-part-active');
        focus??=b;
      }
      if(details.length>1) for(const step of [-1,1]){
        const direction=step<0?'вверх':'вниз';
        const move=control(row,'part-move','Переместить '+direction+' · '+label,()=>arrange(i,step));
        move.title='Переместить '+direction;
        setIcon(move,step<0?'arrow-up':'arrow-down');
        move.disabled=!details[i+step];
        if(selected===i && step===delta && !move.disabled) focus=move;
      }
    }
    // A return resolves to a preceding definition. Warn before committing if
    // the new order would silently change the music in expanded mode.
    const affected=details.find((part,i)=>initial[order[i].original].ref!==order[part.ref]?.original);
    if(affected) error.textContent='Проверьте повтор «'+affected.name+'». После перестановки '+
      (affected.ref==null?'перед ним нет части с нужными аккордами.':'он ссылается на часть № '+(affected.ref+1)+'.');
    body.scrollTop=scroll;
    (focus||finish).focus({preventScroll:true});
    focus?.scrollIntoView({block:'nearest'});
  }
  function form(i){
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',times:1};
    page(adding?'Новая часть':'Часть '+(i+1));
    if(source!==original) cancelPage=()=>list();
    const cancel=action('Отмена',cancelPage,'plain');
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
  return ()=>cancelPage();
}

module.exports={openParts,decorateEditor};
