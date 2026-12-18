'use strict';
const {setIcon}=require('obsidian');
const {control,element}=require('./palette');

// Keep the handle under the pointer, including when scrolling past the edge
// of the list. Only the drop mutates the draft, so cancellation needs no undo.
function dragRow(list,from,event,finish){
  const grip=event.currentTarget, win=list.ownerDocument.defaultView;
  const rows=Array.from(list.children), rects=rows.map(row=>row.getBoundingClientRect());
  const bounds=list.getBoundingClientRect(), start=list.scrollTop, origin=rects[from];
  const edge=Math.min(42,bounds.height/4);
  // A transform below the last row would increase scrollHeight on every frame.
  const min=rects[0].top-origin.top, max=rects.at(-1).bottom-origin.bottom;
  let y=event.clientY, to=from, frame;
  function preview(){
    const distance=y-event.clientY+list.scrollTop-start;
    const offset=Math.max(min,Math.min(max,distance));
    const center=origin.top+origin.height/2+distance;
    to=from;
    while(to>0 && center<=rects[to-1].top+rects[to-1].height/2) to--;
    while(to<rows.length-1 && center>=rects[to+1].top+rects[to+1].height/2) to++;
    rows.forEach((row,i)=>{
      const shift=i===from?offset:i>=to && i<from?origin.height:i<=to && i>from?-origin.height:0;
      row.style.transform=shift?'translateY('+shift+'px)':'';
    });
    const speed=y<bounds.top+edge?-8:y>bounds.bottom-edge?8:0;
    if(speed && frame==null && (speed<0?list.scrollTop>0:list.scrollTop+list.clientHeight<list.scrollHeight)){
      frame=win.requestAnimationFrame(()=>{
        frame=null;
        if(!list.isConnected) return;
        list.scrollTop+=speed;
        preview();
      });
    }
  }
  function stop(commit){
    if(frame!=null) win.cancelAnimationFrame(frame);
    grip.onpointerup=grip.onpointermove=grip.onpointercancel=grip.onlostpointercapture=null;
    if(grip.hasPointerCapture?.(event.pointerId)) grip.releasePointerCapture(event.pointerId);
    rows[from].classList.remove('stc-dragging');
    for(const row of rows) row.style.transform='';
    finish(commit?to:from);
  }
  grip.setPointerCapture(event.pointerId);
  rows[from].classList.add('stc-dragging');
  grip.onpointermove=e=>{if(e.pointerId===event.pointerId){y=e.clientY;preview();}};
  grip.onpointerup=e=>{if(e.pointerId===event.pointerId){y=e.clientY;preview();stop(true);}};
  grip.onpointercancel=grip.onlostpointercapture=e=>{if(e.pointerId===event.pointerId) stop(false);};
  return ()=>stop(false);
}

function mountPlaylistEditor(panel,{items,choices,onSave,onCancel,onPick,name,folder}){
  // The same chart can occur more than once, with distinct captions or arrangements.
  const draft=items.slice();
  const top=element(panel,'div','panel-top');
  const cancel=control(top,'plain','Отмена',()=>{if(!dismiss()) onCancel();});
  setIcon(cancel,'x');
  const creating=typeof name==='string';
  const title=creating?'Новый сет-лист':'Править сет-лист';
  const heading=element(top,'strong','panel-h',title);
  const save=control(top,'done','Сохранить',()=>{
    if(!save.disabled) run(()=>onSave(draft.slice(),filename?.value));
  });
  save.textContent='Сохранить';
  function validate(){save.disabled=!draft.length || (creating && !filename.value.trim());}
  let file,filename;
  if(creating){
    file=element(panel,'div','playlist-file');
    if(folder) element(file,'span','hint','Папка · '+folder);
    filename=element(file,'input','filter');
    filename.type='text';filename.value=name;filename.autocomplete='off';
    filename.placeholder='Название сет-листа';
    filename.setAttribute('aria-label',filename.placeholder);
    filename.oninput=()=>{alert.textContent='';validate();};
  }
  const alert=element(panel,'div','warning');
  alert.setAttribute('role','alert');
  const search=element(panel,'input','filter');
  search.type='search';search.placeholder='Песня, исполнитель или путь';
  search.setAttribute('aria-label','Поиск песни');
  const list=element(panel,'div','entries');
  const add=control(panel,'source','Добавить песню',()=>{if(!drag && !busy) picker(true);});
  setIcon(add,'plus');element(add,'span','label','Добавить песню');
  const fields=[...panel.children];
  const shade=element(panel,'div','shade');
  shade.hidden=true;
  const dialog=element(shade,'div','panel');
  dialog.classList.add('stc-playlist-confirm');
  dialog.setAttribute('role','alertdialog');
  dialog.setAttribute('aria-modal','true');
  dialog.setAttribute('aria-label','Закрыть без сохранения?');
  element(dialog,'strong','panel-h','Закрыть без сохранения?');
  element(dialog,'p','hint','Изменения в сет-листе будут потеряны.');
  const stay=control(dialog,'primary','Продолжить правку',resume);
  stay.textContent='Продолжить правку';
  control(dialog,'discard','Не сохранять',onCancel).textContent='Не сохранять';
  shade.onclick=e=>{if(e.target===shade) resume();};
  let busy=false,drag,scroll=0,previousFocus;
  function resume(){
    shade.hidden=true;
    for(const field of fields) field.inert=false;
    (panel.contains(previousFocus)?previousFocus:cancel).focus({preventScroll:true});
  }
  function dismiss(implicit=false){
    if(busy) return true;
    if(!shade.hidden){resume();return true;}
    if(drag){drag();return true;}
    if(!search.hidden){picker(false);return true;}
    // Escape or the backdrop may be accidental. Compare entry identity:
    // repeated performances of a song may have different notes and aliases.
    if(implicit && (filename?.value!==name || draft.length!==items.length ||
      draft.some((item,i)=>item!==items[i]))){
      previousFocus=panel.ownerDocument.activeElement;
      for(const field of fields) field.inert=true;
      shade.hidden=false;
      stay.focus({preventScroll:true});
      return true;
    }
    return false;
  }
  async function run(action){
    if(drag || busy) return;
    const saving=search.hidden;
    busy=panel.inert=true;
    alert.textContent='';
    try{await action();}
    catch(error){alert.textContent=error.message;}
    finally{
      busy=panel.inert=false;
      if(panel.isConnected) (saving?save:search.hidden?add:search).focus({preventScroll:true});
    }
  }
  function move(from,to){
    if(from===to || busy || drag) return;
    draft.splice(to,0,draft.splice(from,1)[0]);
    draw(to,to<from?'up':'down');
  }
  function draw(selected,action){
    const saved=list.scrollTop;
    list.replaceChildren();
    alert.textContent='';
    validate();
    if(!draft.length) element(list,'div','hint','Добавьте хотя бы одну песню.');
    draft.forEach(({title},i)=>{
      const row=element(list,'div','playlist-row');
      const handle=element(row,'span','playlist-grip');
      handle.setAttribute('aria-hidden','true');
      setIcon(handle,'grip-vertical');
      handle.onpointerdown=e=>{
        if(drag || busy || e.button!==0 || draft.length<2) return;
        e.preventDefault();
        drag=dragRow(list,i,e,to=>{drag=null;move(i,to);});
      };
      element(row,'span','row-no',String(i+1));
      element(row,'span','track',title);
      const label=' · '+(i+1)+' · '+title;
      for(const step of [-1,1]){
        const direction=step<0?'up':'down';
        const b=control(row,'playlist-'+direction,'Переместить '+(step<0?'вверх':'вниз')+label,()=>move(i,i+step));
        b.disabled=!draft[i+step];
        setIcon(b,'arrow-'+direction);
      }
      const remove=control(row,'playlist-remove','Убрать из сет-листа'+label,()=>{
        if(drag || busy) return;
        draft.splice(i,1);draw(Math.min(i,draft.length-1),'remove');
      });
      setIcon(remove,'minus');
    });
    list.scrollTop=saved;
    const row=list.children[selected];
    if(row && draft.length){
      const target=row.querySelector('.stc-playlist-'+action);
      (target.disabled?row.querySelector('button:not(:disabled)'):target)?.focus({preventScroll:true});
      row.scrollIntoView({block:'nearest'});
    } else if(!draft.length) add.focus();
  }
  function picker(active){
    alert.textContent='';
    search.hidden=!active;
    if(file) file.hidden=active;
    add.hidden=save.hidden=active;
    heading.textContent=active?'Добавить песню':title;
    cancel.setAttribute('aria-label',active?'Назад к сет-листу':'Отмена');
    setIcon(cancel,active?'chevron-left':'x');
    if(active){
      scroll=list.scrollTop;search.value='';search.oninput();search.focus();
    }else{
      draw();list.scrollTop=scroll;add.focus({preventScroll:true});
    }
  }
  const normalize=text=>text.normalize('NFC').toLowerCase().replace(/ё/g,'е');
  search.oninput=()=>{
    list.replaceChildren();list.scrollTop=0;
    alert.textContent='';
    const query=normalize(search.value.trim());
    const results=choices.filter(c=>normalize([c.title,c.artist,c.path].join(' ')).includes(query));
    if(!results.length) element(list,'div','hint','Совпадений нет');
    function show(start){
      for(const choice of results.slice(start,start+50)){
        const b=control(list,'entry','Добавить · '+choice.path,()=>run(async()=>{
          const item=await onPick(choice);
          draft.push(item);picker(false);
          list.scrollTop=list.scrollHeight;
        }));
        const name=element(b,'span','track',choice.title);
        element(name,'span','sample',choice.path);
      }
      if(start+50<results.length){
        const more=control(list,'source','Показать ещё',()=>{more.remove();show(start+50);});
        more.textContent='Показать ещё';
      }
    }
    show(0);
  };
  search.hidden=true;
  draw();
  (draft.length?cancel:add).focus({preventScroll:true});
  return dismiss;
}

module.exports={mountPlaylistEditor};
