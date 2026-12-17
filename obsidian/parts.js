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
  // Original indices identify repeat targets. Slots refer to the source at
  // the last join or split so moving a row back restores its exact spelling.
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
  function join(i){
    try{
      const next=Score.joinSection(source,i,!details[i].joined);
      details=Score.sectionLayout(next);
      source=grouped=next;
      order.forEach((part,index)=>{part.slot=index;});
      selected=i;
      list(0);
    }catch(e){error.textContent=e.message;}
  }
  function move(rows,index,step){
    try{
      const target=index+step;
      const moved=rows.slice();
      [moved[index],moved[target]]=[rows[target],rows[index]];
      const indices=moved.flat();
      const nextOrder=indices.map(i=>order[i]);
      const next=Score.reorderSections(grouped,nextOrder.map(part=>part.slot));
      details=Score.sectionLayout(next);
      source=next;order=nextOrder;
      selected=indices.indexOf(rows[index][0]);
      list(step);
    }catch(e){error.textContent=e.message;}
  }
  function list(delta){
    const scroll=body.scrollTop;
    page('Форма');
    if(source!==original) top.prepend(action('Отмена',cancelPage,'plain'));
    const finish=source===original ? action('Закрыть',cancelPage)
      : action('Готово',()=>close({source},selected));
    const rows=[];
    for(const [i,part] of details.entries()){
      if(!part.joined || !part.empty || !details[i-1]?.empty) rows.push([]);
      rows.at(-1).push(i);
    }
    const canLink=details.some((part,i)=>part.empty && details[i-1]?.empty);
    element(body,'div','color-copy',canLink
      ? 'Цепочка справа соединяет строку со следующей. Цепочка между названиями разделяет их.'
      : 'Нажмите на название, чтобы изменить часть.');
    let focus;
    function link(parent,i){
      const {name,joined}=details[i];
      const label=(joined?'Разделить':'В одну строку')+' · '+details[i-1].name+' и '+name;
      const b=control(parent,'part-join',label,()=>join(i));
      b.title=label;
      b.setAttribute('aria-pressed',String(joined));
      setIcon(b,joined?'link-2':'link');
      if(selected===i && delta===0) focus=b;
    }
    for(const [r,indices] of rows.entries()){
      const first=indices[0], next=indices.at(-1)+1;
      const row=element(body,'div','part-row');
      const members=element(row,'div','part-members');
      const chain=indices.length>1;
      if(chain) members.classList.add('stc-part-chain');
      if(indices.includes(selected)) row.classList.add('stc-part-active');
      for(const i of indices){
        if(i!==first) link(members,i);
        const {name,times}=details[i], label=(i+1)+' · '+name;
        const b=control(members,'color-row','Изменить часть '+label,()=>form(i));
        tint(b,groupColor(prefs,groupFor(name)));
        element(b,'span','color-label',(chain?name:label)+(times>1?' ×'+times:''));
        if(!chain) symbol(b,'pencil');
        if(selected===i) focus??=b;
      }
      if(details[next]?.empty && details[next-1].empty) link(row,next);
      const label=(first+1)+' · '+indices.map(i=>details[i].name).join(' → ');
      if(details.length>1) for(const step of [-1,1]){
        const direction=step<0?'вверх':'вниз';
        const b=control(row,'part-move','Переместить '+direction+' · '+label,()=>move(rows,r,step));
        b.title='Переместить '+direction;
        setIcon(b,step<0?'arrow-up':'arrow-down');
        b.disabled=!rows[r+step];
        if(selected===first && step===delta && !b.disabled) focus=b;
      }
    }
    // A return resolves to a preceding definition. Warn before committing if
    // the new order would silently change the music in expanded mode.
    const affected=details.find((part,i)=>initial[order[i].original].ref!==order[part.ref]?.original);
    if(affected) error.textContent='Проверьте повтор «'+affected.name+'». После перестановки '+
      (affected.ref==null?'перед ним нет части с нужными аккордами.':'он ссылается на часть № '+(affected.ref+1)+'.');
    body.scrollTop=scroll;
    (focus||finish).focus({preventScroll:true});
    focus?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function formActions(submit){
    const cancel=action('Отмена',cancelPage,'plain');
    const apply=action('Применить',submit);
    top.prepend(cancel);
    panel.onkeydown=e=>{
      if(e.isComposing || e.key!=='Enter' || !e.target.matches('input')) return;
      e.preventDefault();e.stopPropagation();submit();
    };
    return apply;
  }
  function field(label,value,placeholder){
    const row=element(body,'label','part-field');
    element(row,'span','option-label',label);
    const input=element(row,'input','filter');
    input.type='text';input.value=value;input.placeholder=placeholder;
    input.setAttribute('aria-label',label);input.autocomplete='off';
    return input;
  }
  function cueForm(id){
    page('Пометка');
    panel.classList.add('stc-cue-edit');
    const value=Score.cues(source)[id];
    const submit=()=>apply(input.value);
    formActions(submit);
    const input=field('Пометка',value,'Текст пометки');
    function apply(text){
      try{
        const next=Score.editCue(source,id,text);
        close({source:next},text.trim()?index:undefined);
      }catch(e){error.textContent=e.message;}
    }
    const remove=control(body,'cue-remove','Удалить пометку',()=>apply(''));
    remove.textContent='Удалить пометку';
    input.focus({preventScroll:true});
    input.setSelectionRange(0,value.length);
  }
  function form(i){
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',times:1};
    page(adding?'Новая часть':'Часть '+(i+1));
    if(source!==original) cancelPage=()=>list();
    const apply=formActions(submit);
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
    apply.focus({preventScroll:true});
  }
  if(Number.isInteger(index?.cue)) cueForm(index.cue);
  else if(!details.length) form(0);
  else if(Number.isInteger(index) && details[index]) form(index);
  else list();
  return ()=>cancelPage();
}

module.exports={openParts,decorateEditor};
