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

// Compare the same occurrence of the same part, not the flat list of %
// signs: copying an independent part or reordering two should stay silent.
function repeatWarning(number,name,before,after){
  if(!before?.length || before.length!==after?.length) return '';
  const index=before.findIndex((value,i)=>value!==after[i]);
  if(index<0) return '';
  const describe=value=>value==='%' || value==='𝄎'?'нет предыдущего такта':'«'+value+'»';
  return 'Проверьте знак повтора такта (%) в части № '+number+' «'+name+'». До правки — '+
    describe(before[index])+', после — '+describe(after[index])+'.';
}

function openParts(root,prefs,source,index,done,reveal){
  const original=source, initial=Score.sectionLayout(source);
  const initialRepeats=Score.sectionRepeatValues(source);
  let repeats=initialRepeats;
  // Original indices identify repeat targets. Slots refer to the source at
  // the last join or split so moving a row back restores its exact spelling.
  let order=initial.map((part,i)=>({original:i,ref:part.ref,slot:i,repeats:repeats[i]}));
  let nextId=initial.length;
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
    panel.setAttribute('role','dialog');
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
    reveal?.(selected,source);
    if(source!==original) top.prepend(action('Отмена',cancelPage,'plain'));
    const finish=source===original ? action('Закрыть',cancelPage)
      : action('Готово',()=>close({source},selected));
    const rows=[];
    for(const [i,part] of details.entries()){
      if(!part.joined || !part.empty || !details[i-1]?.empty) rows.push([]);
      rows.at(-1).push(i);
    }
    const canLink=details.some((part,i)=>part.empty && details[i-1]?.empty);
    element(body,'div','color-copy','Нажмите на название, чтобы изменить, скопировать или удалить часть.'+
      (canLink?' Цепочка справа соединяет строки, между названиями разделяет их.':''));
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
        const {name,effectiveTimes:times,ref}=details[i], label=(i+1)+' · '+name;
        const b=control(members,'color-row','Изменить часть '+label,()=>form(i));
        tint(b,groupColor(prefs,groupFor(name)));
        element(b,'span','color-label',(chain?name:label)+(times>1?' ×'+times:''));
        if (ref!=null) {
          const origin=element(b,'span','part-origin','↩ № '+(ref+1));
          origin.title='Аккорды из части «'+details[ref].name+'»';
        }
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
    const affected=details.find((part,i)=>order[i].ref!==order[part.ref]?.original);
    if(affected) error.textContent='Проверьте повтор «'+affected.name+'». Теперь '+
      (affected.ref==null?'перед ним нет части с нужными аккордами.':'он ссылается на часть № '+(affected.ref+1)+'.');
    repeats=source===original?initialRepeats:Score.sectionRepeatValues(source);
    const changed=repeats.map((values,i)=>repeatWarning(i+1,details[i].name,order[i].repeats,values));
    error.textContent=[error.textContent,...changed].filter(Boolean).join(' ');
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
  // Keep these actions in the same draft as joins and reorders. Neither
  // the note nor the editor history changes until the user accepts the form.
  function splice(next,i,copy){
    details=Score.sectionLayout(next);
    if(copy){
      const ref=order[details[i+1].ref]?.original;
      order.splice(i+1,0,{original:nextId++,ref,repeats:repeats[i]});
    }else order.splice(i,1);
    order.forEach((part,index)=>{part.slot=index;});
    source=grouped=next;
    selected=copy?i+1:Math.min(i,details.length-1);
    if(!details.length) return close({source,allowEmpty:!source.trim()});
    list();
  }
  function confirmDelete(i){
    const next=Score.deleteSection(source,i);
    const after=Score.sectionLayout(next);
    const part=details[i];
    page('Удалить часть?');
    panel.setAttribute('role','alertdialog');
    cancelPage=()=>form(i);
    const stay=action('Отмена',cancelPage,'plain');
    top.prepend(stay);
    element(body,'div','part-delete-title','№ '+(i+1)+' · '+part.name);
    element(body,'div','color-copy',!next.trim()?'Цифровка останется пустой. Текст заметки за её пределами сохранится.':
      part.empty?'Из формы исчезнет только этот заголовок с его пометками.':
      'Вместе с частью удалятся её аккорды, повторы и пометки.');
    for(const [j,other] of details.entries()){
      if(other.ref!==i) continue;
      const ref=after[j-1].ref;
      element(body,'div','warning','Повтор № '+(j+1)+' «'+other.name+'» '+
        (ref===undefined?'останется без аккордов.':'будет брать аккорды из части № '+(ref+1)+' «'+after[ref].name+'».'));
    }
    for(const [j,values] of Score.sectionRepeatValues(next).entries()){
      const before=j<i?j:j+1;
      const message=repeatWarning(before+1,after[j].name,repeats[before],values);
      if(message) element(body,'div','warning',message);
    }
    const remove=control(body,'part-remove','Удалить',()=>splice(next,i,false));
    remove.textContent='Удалить';
    stay.focus({preventScroll:true});
  }
  function form(i){
    reveal?.(i,source);
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',editableCue:'',effectiveTimes:1,times:1};
    page(adding?'Новая часть':'Часть '+(i+1));
    if(source!==original) cancelPage=()=>list();
    const apply=formActions(submit);
    const name=field('Название части',part.name,'Например, Куплет');
    const target=details[part.ref];
    let inherit=part.inherited, inheritButton;
    if(target){
      element(body,'div','color-copy','Аккорды из части № '+(part.ref+1)+' «'+target.name+'».');
    }
    const row=element(body,'div','option');
    element(row,'span','option-label','Число проходов');
    const adjust=element(row,'div','adjust');
    const less=control(adjust,'decrease','Меньше проходов части',()=>step(-1));
    setIcon(less,'minus');
    const times=element(adjust,'input','part-times');
    times.type='text';times.inputMode='numeric';times.maxLength=2;
    times.setAttribute('aria-label','Число проходов части');
    times.value=String(part.effectiveTimes);
    const more=control(adjust,'increase','Больше проходов части',()=>step(1));
    setIcon(more,'plus');
    if (target) {
      inheritButton=control(body,'part-inherit','Число проходов как в исходной части',()=>{
        inherit=!inherit;
        if(inherit) times.value=String(target.effectiveTimes);
        limits();
      });
      inheritButton.setAttribute('role','switch');
    }
    function step(n){
      times.value=String(Math.max(1,Math.min(99,(parseInt(times.value,10)||0)+n)));
      manual();
    }
    function manual(){inherit=false;limits();}
    function limits(){
      less.disabled=Number(times.value)<=1;more.disabled=Number(times.value)>=99;
      if(inheritButton){
        inheritButton.setAttribute('aria-checked',String(inherit));
        inheritButton.textContent=(inherit?'✓ ':'')+'Как в части № '+(part.ref+1)+' · ×'+target.effectiveTimes;
      }
    }
    limits();times.oninput=manual;
    const cue=field('Пометка',part.editableCue,'Например, тише');
    if(!adding){
      const actions=element(body,'div','part-actions');
      const run=copy=>{
        if(name.value!==part.name || cue.value!==part.editableCue || inherit!==part.inherited ||
           times.value!==String(part.effectiveTimes)){
          error.textContent='Сначала примените или отмените изменения в полях части.';
          return;
        }
        try{
          if(copy) splice(Score.copySection(source,i),i,true);
          else confirmDelete(i);
        }catch(e){error.textContent=e.message;}
      };
      const copy=control(actions,'part-copy','Создать копию',()=>run(true));
      symbol(copy,'copy');element(copy,'span','label','Создать копию');
      const remove=control(actions,'part-remove','Удалить часть',()=>run(false));
      symbol(remove,'trash-2');element(remove,'span','label','Удалить часть');
    }
    function submit(){
      try{
        if(!name.value.trim()) throw Error('Введите название части.');
        const base=adding?'[Часть]\n'+source:source;
        const patch={name:name.value,editableCue:cue.value};
        if(target && inherit && times.value===String(target.effectiveTimes)) patch.inherit=true;
        else if(target || times.value!==String(part.effectiveTimes)) patch.times=times.value;
        const next=Score.editSection(base,i,patch);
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
