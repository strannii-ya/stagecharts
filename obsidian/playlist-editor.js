'use strict';
const {setIcon}=require('obsidian');
const {control,element}=require('./palette');
const {t}=require('./i18n');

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

function mountPlaylistEditor(panel,{items,choices,byReference,onSave,onCancel,onPick,name,folder}){
  // The same chart can occur more than once, with distinct captions or arrangements.
  const draft=items.slice();
  const top=element(panel,'div','panel-top');
  const cancelLabel=t('Отмена','Cancel');
  const cancel=control(top,'plain',cancelLabel,()=>{if(!dismiss()) onCancel();});
  setIcon(cancel,'x');
  const creating=typeof name==='string';
  const title=creating?t('Новый сет-лист','New setlist'):t('Править сет-лист','Edit setlist');
  const heading=element(top,'strong','panel-h',title);
  const saveLabel=t('Сохранить','Save');
  const save=control(top,'done',saveLabel,()=>{
    if(!save.disabled) run(()=>onSave(draft.slice(),filename?.value));
  });
  save.textContent=saveLabel;
  function validate(){save.disabled=!draft.length || (creating && !filename.value.trim());}
  let file,filename;
  if(creating){
    file=element(panel,'div','playlist-file');
    if(folder) element(file,'span','hint',t('Папка','Folder')+' · '+folder);
    filename=element(file,'input','filter');
    filename.type='text';filename.value=name;filename.autocomplete='off';
    filename.placeholder=t('Название сет-листа','Setlist name');
    filename.setAttribute('aria-label',filename.placeholder);
    filename.oninput=()=>{alert.textContent='';validate();};
  }
  const alert=element(panel,'div','warning');
  alert.setAttribute('role','alert');
  const search=element(panel,'input','filter');
  search.type='search';search.placeholder=t('Песня, исполнитель или [[ссылка]]','Song, artist or [[link]]');
  search.setAttribute('aria-label',t('Поиск песни','Search songs'));
  const list=element(panel,'div','entries');
  const addLabel=t('Добавить песню','Add song');
  const add=control(panel,'source',addLabel,()=>{if(!drag && !busy) picker(true);});
  setIcon(add,'plus');element(add,'span','label',addLabel);
  const fields=[...panel.children];
  const shade=element(panel,'div','shade');
  shade.hidden=true;
  const dialog=element(shade,'div','panel');
  dialog.classList.add('stc-playlist-confirm');
  dialog.setAttribute('role','alertdialog');
  dialog.setAttribute('aria-modal','true');
  const question=t('Закрыть без сохранения?','Discard changes?');
  dialog.setAttribute('aria-label',question);
  element(dialog,'strong','panel-h',question);
  element(dialog,'p','hint',t('Изменения в сет-листе будут потеряны.','You’ll lose your changes to this setlist.'));
  const stayLabel=t('Продолжить правку','Keep editing');
  const stay=control(dialog,'primary',stayLabel,resume);
  stay.textContent=stayLabel;
  const discardLabel=t('Не сохранять','Discard');
  control(dialog,'discard',discardLabel,onCancel).textContent=discardLabel;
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
    if(!draft.length) element(list,'div','hint',t('Добавьте хотя бы одну песню.','Add at least one song.'));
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
        const actionLabel=step<0?t('Переместить вверх','Move up'):t('Переместить вниз','Move down');
        const b=control(row,'playlist-'+direction,actionLabel+label,()=>move(i,i+step));
        b.disabled=!draft[i+step];
        setIcon(b,'arrow-'+direction);
      }
      const remove=control(row,'playlist-remove',t('Убрать из сет-листа','Remove from setlist')+label,()=>{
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
    heading.textContent=active?addLabel:title;
    cancel.setAttribute('aria-label',active?t('Назад к сет-листу','Back to setlist'):cancelLabel);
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
    const text=search.value.trim(), query=normalize(text);
    const direct=byReference?.(text);
    const results=direct?[direct]:choices.filter(c=>normalize([c.title,c.artist,c.path].join(' ')).includes(query));
    if(!results.length){
      element(list,'div','hint',t('Совпадений нет','No matches'));
      if(byReference) element(list,'div','hint',t('Для песни из другой папки вставьте [[Папка/Песня]] или путь от корня хранилища.',
        'For a song in another folder, paste [[Folder/Song]] or the path from the vault root.'));
    }
    function show(start){
      for(const choice of results.slice(start,start+50)){
        const b=control(list,'entry',t('Добавить','Add')+' · '+choice.path,()=>run(async()=>{
          const item=await onPick(choice);
          draft.push(item);picker(false);
          list.scrollTop=list.scrollHeight;
        }));
        const name=element(b,'span','track',choice.title);
        element(name,'span','sample',choice.path+(choice.link?.heading?'#'+choice.link.heading:''));
      }
      if(start+50<results.length){
        const moreLabel=t('Показать ещё','Show more');
        const more=control(list,'source',moreLabel,()=>{more.remove();show(start+50);});
        more.textContent=moreLabel;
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
