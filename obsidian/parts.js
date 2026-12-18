'use strict';

const {t}=require('./i18n');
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
  const missing=value=>value==='%' || value==='𝄎';
  const describe=value=>missing(value)?'нет предыдущего такта':'«'+value+'»';
  const from=before[index], to=after[index];
  return t('Проверьте знак повтора такта (%) в части № '+number+' «'+name+'». До правки — '+describe(from)+', после — '+describe(to)+'.',
    'Check the repeat sign (%) in section '+number+' “'+name+'”. '+
    (missing(to)?'It used to repeat “'+from+'”. There is no preceding bar now.':
      missing(from)?'It now repeats “'+to+'”.':'It changes from “'+from+'” to “'+to+'”.'));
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
    page(t('Форма','Form'));
    reveal?.(selected,source);
    if(source!==original) top.prepend(action(t('Отмена','Cancel'),cancelPage,'plain'));
    const finish=source===original ? action(t('Закрыть','Close'),cancelPage)
      : action(t('Готово','Done'),()=>close({source},selected));
    const rows=[];
    for(const [i,part] of details.entries()){
      if(!part.joined || !part.empty || !details[i-1]?.empty) rows.push([]);
      rows.at(-1).push(i);
    }
    const canLink=details.some((part,i)=>part.empty && details[i-1]?.empty);
    element(body,'div','color-copy',t('Нажмите на название, чтобы изменить, скопировать или удалить часть.','Tap a section name to edit, copy or delete it.')+
      (canLink?t(' Цепочка справа соединяет строки, между названиями разделяет их.',' Tap the link on the right to join rows. Tap the link between names to split them.'):''));
    let focus;
    function link(parent,i){
      const {name,joined}=details[i];
      const label=(joined?t('Разделить','Split'):t('В одну строку','Join on one line'))+' · '+details[i-1].name+t(' и ',' and ')+name;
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
        const b=control(members,'color-row',t('Изменить часть ','Edit section ')+label,()=>form(i));
        tint(b,groupColor(prefs,groupFor(name)));
        element(b,'span','color-label',(chain?name:label)+(times>1?' ×'+times:''));
        if (ref!=null) {
          const origin=element(b,'span','part-origin',t('↩ № ','↩ ')+(ref+1));
          origin.title=t('Аккорды из части «'+details[ref].name+'»','Chords from “'+details[ref].name+'”');
        }
        if(!chain) symbol(b,'pencil');
        if(selected===i) focus??=b;
      }
      if(details[next]?.empty && details[next-1].empty) link(row,next);
      const label=(first+1)+' · '+indices.map(i=>details[i].name).join(' → ');
      if(details.length>1) for(const step of [-1,1]){
        const direction=step<0?t('Переместить вверх','Move up'):t('Переместить вниз','Move down');
        const b=control(row,'part-move',direction+' · '+label,()=>move(rows,r,step));
        b.title=direction;
        setIcon(b,step<0?'arrow-up':'arrow-down');
        b.disabled=!rows[r+step];
        if(selected===first && step===delta && !b.disabled) focus=b;
      }
    }
    // A return resolves to a preceding definition. Warn before committing if
    // the new order would silently change the music in expanded mode.
    const affected=details.find((part,i)=>order[i].ref!==order[part.ref]?.original);
    if(affected) error.textContent=t('Проверьте повтор «'+affected.name+'». Теперь '+
      (affected.ref==null?'перед ним нет части с нужными аккордами.':'он ссылается на часть № '+(affected.ref+1)+'.'),
      'Check the repeat of “'+affected.name+'”. '+
      (affected.ref==null?'No earlier section supplies its chords.':'It now uses the chords from section '+(affected.ref+1)+'.'));
    repeats=source===original?initialRepeats:Score.sectionRepeatValues(source);
    const changed=repeats.map((values,i)=>repeatWarning(i+1,details[i].name,order[i].repeats,values));
    error.textContent=[error.textContent,...changed].filter(Boolean).join(' ');
    body.scrollTop=scroll;
    (focus||finish).focus({preventScroll:true});
    focus?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function formActions(submit){
    const cancel=action(t('Отмена','Cancel'),cancelPage,'plain');
    const apply=action(t('Применить','Apply'),submit);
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
    page(t('Пометка','Cue'));
    panel.classList.add('stc-cue-edit');
    const value=Score.cues(source)[id];
    const submit=()=>apply(input.value);
    formActions(submit);
    const input=field(t('Пометка','Cue'),value,t('Текст пометки','Cue text'));
    function apply(text){
      try{
        const next=Score.editCue(source,id,text);
        close({source:next},text.trim()?index:undefined);
      }catch(e){error.textContent=e.message;}
    }
    const removeLabel=t('Удалить пометку','Delete cue');
    const remove=control(body,'cue-remove',removeLabel,()=>apply(''));
    remove.textContent=removeLabel;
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
    page(t('Удалить часть?','Delete section?'));
    panel.setAttribute('role','alertdialog');
    cancelPage=()=>form(i);
    const stay=action(t('Отмена','Cancel'),cancelPage,'plain');
    top.prepend(stay);
    element(body,'div','part-delete-title',t('№ ','Section ')+(i+1)+' · '+part.name);
    element(body,'div','color-copy',!next.trim()?t('Цифровка останется пустой. Текст заметки за её пределами сохранится.','This will leave the chart empty. The rest of the note will stay intact.'):
      part.empty?t('Из формы исчезнет только этот заголовок с его пометками.','Only this heading and its cues will be removed.'):
      t('Вместе с частью удалятся её аккорды, повторы и пометки.','This also deletes the chords, repeats and cues in this section.'));
    for(const [j,other] of details.entries()){
      if(other.ref!==i) continue;
      const ref=after[j-1].ref;
      element(body,'div','warning',t(
        'Повтор № '+(j+1)+' «'+other.name+'» '+
          (ref===undefined?'останется без аккордов.':'будет брать аккорды из части № '+(ref+1)+' «'+after[ref].name+'».'),
        'Section '+(j+1)+' “'+other.name+'” '+
          (ref===undefined?'will lose its chords.':'will use the chords from section '+(ref+1)+' “'+after[ref].name+'”.')
      ));
    }
    for(const [j,values] of Score.sectionRepeatValues(next).entries()){
      const before=j<i?j:j+1;
      const message=repeatWarning(before+1,after[j].name,repeats[before],values);
      if(message) element(body,'div','warning',message);
    }
    const removeLabel=t('Удалить','Delete');
    const remove=control(body,'part-remove',removeLabel,()=>splice(next,i,false));
    remove.textContent=removeLabel;
    stay.focus({preventScroll:true});
  }
  function form(i){
    reveal?.(i,source);
    const adding=!details.length;
    const part=details[i]||{name:'',cue:'',editableCue:'',effectiveTimes:1,times:1};
    page(adding?t('Новая часть','New section'):t('Часть ','Section ')+(i+1));
    if(source!==original) cancelPage=()=>list();
    const apply=formActions(submit);
    const name=field(t('Название части','Section name'),part.name,t('Например, Куплет','e.g. Verse'));
    const target=details[part.ref];
    let inherit=part.inherited, inheritButton;
    if(target){
      element(body,'div','color-copy',t('Аккорды из части № '+(part.ref+1)+' «'+target.name+'».',
        'Chords from section '+(part.ref+1)+' “'+target.name+'”.'));
    }
    const row=element(body,'div','option');
    element(row,'span','option-label',t('Число проходов','Passes'));
    const adjust=element(row,'div','adjust');
    const less=control(adjust,'decrease',t('Меньше проходов части','Decrease section passes'),()=>step(-1));
    setIcon(less,'minus');
    const times=element(adjust,'input','part-times');
    times.type='text';times.inputMode='numeric';times.maxLength=2;
    times.setAttribute('aria-label',t('Число проходов части','Section passes'));
    times.value=String(part.effectiveTimes);
    const more=control(adjust,'increase',t('Больше проходов части','Increase section passes'),()=>step(1));
    setIcon(more,'plus');
    if (target) {
      inheritButton=control(body,'part-inherit',t('Число проходов как в исходной части','Use the same number of passes as the original section'),()=>{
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
        inheritButton.textContent=(inherit?'✓ ':'')+t('Как в части № ','Match section ')+(part.ref+1)+' · ×'+target.effectiveTimes;
      }
    }
    limits();times.oninput=manual;
    const cue=field(t('Пометка','Cue'),part.editableCue,t('Например, тише','e.g. Play softly'));
    if(!adding){
      const actions=element(body,'div','part-actions');
      const run=copy=>{
        if(name.value!==part.name || cue.value!==part.editableCue || inherit!==part.inherited ||
           times.value!==String(part.effectiveTimes)){
          error.textContent=t('Сначала примените или отмените изменения в полях части.','Apply or cancel your changes to this section first.');
          return;
        }
        try{
          if(copy) splice(Score.copySection(source,i),i,true);
          else confirmDelete(i);
        }catch(e){error.textContent=e.message;}
      };
      const copyLabel=t('Создать копию','Copy section'), removeLabel=t('Удалить часть','Delete section');
      const copy=control(actions,'part-copy',copyLabel,()=>run(true));
      symbol(copy,'copy');element(copy,'span','label',copyLabel);
      const remove=control(actions,'part-remove',removeLabel,()=>run(false));
      symbol(remove,'trash-2');element(remove,'span','label',removeLabel);
    }
    function submit(){
      try{
        if(!name.value.trim()) throw Error(t('Введите название части.','Enter a section name.'));
        const base=adding?t('[Часть]\n','[Section]\n')+source:source;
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
