'use strict';
(() => {
const $ = s => document.querySelector(s);
const el = (tag, cls, label) => {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (label !== undefined) x.textContent = label;
  return x;
};
function box(cls,...children) {
  const x=el('div',cls); x.append(...children.filter(Boolean)); return x;
}
const glyphs = {
  add:'M5 12h14M12 5v14', close:'M6 6l12 12M6 18L18 6',
  import:'M12 15V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  options:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.3 9a2.8 2.8 0 1 1 4.2 2.5c-1 .6-1.5 1-1.5 2M12 17h.01',
  prev:'M15 5l-7 7 7 7',next:'M9 5l7 7-7 7',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',
  check:'M4 12l5 5L20 6', list:'M4 5h1M4 12h1M4 19h1M9 5h11M9 12h11M9 19h11',
  edit:'M4 16 16.8 3.2a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L8 20l-5 1zM14 6l4 4',
  expand:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  collapse:'M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6',
  more:'M5 12h.01M12 12h.01M19 12h.01',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  undo:'M9 5l-6 6 6 6M3 11h11a6 6 0 0 1 6 6v2',
  trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  tune:'M4 8h16M4 16h16M8 4 6 20M18 4l-2 16',
  music:'M9 17V5l11-2v12M9 9l11-2M9 17a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0M20 15a3.5 2.7 0 1 1-7 0 3.5 2.7 0 1 1 7 0',
  sections:'M3 4v16M7 4v16M17 4v16M21 4v16M11 9h.1M11 15h.1M13 9h.1M13 15h.1',
  duplicate:'M9 9h12v12H9zM5 15H3V3h12v2', minus:'M5 12h14',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4'
};
function icon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24'); svg.setAttribute('aria-hidden','true');
  svg.classList.add('glyph');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',glyphs[name]); if(name==='more') path.setAttribute('stroke-width',3.7);
  svg.append(path); return svg;
}
function btn(label, glyph, action, cls='') {
  const b=el('button', 'ctl '+cls); b.type='button';
  b.title=label; b.setAttribute('aria-label',label);
  if(glyph) b.append(icon(glyph));
  if(!cls.includes('icon-only')) b.append(el('span','',label));
  b.onclick=action; return b;
}
const ib=(title,g,fn,cls='')=>btn(title,g,fn,'icon-only '+cls);
function field(value,label,ph='') {
  const x=el('input','field'); x.value=value; x.placeholder=ph||label;
  x.setAttribute('aria-label',label); x.autocomplete='off'; x.maxLength=180; return x;
}
function segments(items,active,change) {
  const x=box('segments');
  items.forEach(([key,label])=>{
    const a=btn(label,null,()=>change(key)); a.setAttribute('aria-pressed',String(key===active)); x.append(a);
  });return x;
}
const main=$('#main'), side=$('#library'), dialog=$('#dialog'), filePicker=$('#files');
const id=()=>crypto.randomUUID();
const demo=[
  {id:'sample1',title:'Пример 1',key:'Em',artist:'4/4 · 108 BPM',body:`[Интро]
Em | C | G | D/F# x2

[Куплет] x2
Em | C x3
1: G | D
2: Am | B7

[Припев]
G | D/F# | Em | C x2
Am | D | G | %
Am | B7 | Em | %

[Бридж]
!Стоп на четвёртую долю!
C | G/B | Am7 | B7

[Куплет]
[Припев] гитарное соло
[Кода]
Em | C | B7 | Em`},
  {id:'sample2',title:'Пример 2',key:'C',artist:'4/4 · 84 BPM',body:`[Интро] бас со второго круга
|: Dm7 | G7 | Cmaj7 | A7
Dm7 | G7 | Cmaj7 | Cmaj7 :|

[Тема]
Fmaj7 |: Em7 | A7 :| Dm7
G7 | C | C/E | F

[Соло] x2
Dm7 | G7 | Cmaj7 | A7
Dm7 | G7 | Cmaj7 | %

[Тема]
[Финал]
F | Fm | C/E | C
!Снять по кивку!`}
];
let db,data={songs:[],sets:[],revision:0},temporary=false,view='read',song=demo[0],tab='songs',
    setId=null, position=0, search='', expanded=false,stage=false,lock=null, ready=false,
    editor=null, editSet=null, offlineVersion='', noticeTimer, dirty=false;
const prefKey='stagecharts.v1.';
function pref(key,fallback='') {try{return localStorage.getItem(prefKey+key)??fallback}catch{return fallback}}
function remember(key,v){try{localStorage.setItem(prefKey+key,v)}catch{}}
let theme=pref('theme','auto');
function applyTheme(){
  document.documentElement.dataset.theme=theme;
  $('meta[name=theme-color]').content=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
}
applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',applyTheme);
function showNotice(text,long=false){
  const n=$('#notice');
  if(dialog.open)dialog.append(n);else document.body.append(n);
  clearTimeout(noticeTimer);n.hidden=false;n.textContent=text;
  noticeTimer=setTimeout(()=>{n.hidden=true},long?5500:2700);
}
function close(){
  if(dialog.open)dialog.close();
  document.body.classList.remove('dialog-open');
  document.body.append($('#notice'));dialog.replaceChildren();
}
function modal(title,...children){
  close(); dialog.append(box('modal-head',el('h2','',title),ib('Закрыть','close',close)),...children);
  dialog.showModal();
  document.body.classList.add('dialog-open');
}
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)close()}});
dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
const line=t=>el('p','copy',t);
const confirmAction=(title,text,label,fn)=>modal(title,line(text),box('actions',btn('Отмена',null,close),btn(label,null,()=>{close();fn()},'danger')));
const clamp=(n,min,max,fallback)=>Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;
function database(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('stagecharts-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('library');
    req.onerror=()=>reject(req.error); req.onsuccess=()=>resolve(req.result);
  });
}
function loadData(){
  return new Promise((resolve,reject)=>{
    const req=db.transaction('library').objectStore('library').get('all');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
let writeQueue=Promise.resolve();
function write(update) {
  const task=writeQueue.then(async()=>{
    const draft=structuredClone(data);
    update(draft);draft.revision++;
    if(!temporary)await new Promise((resolve,reject)=>{
      const tx=db.transaction('library','readwrite'), store=tx.objectStore('library');
      const req=store.get('all');
      req.onsuccess=()=>{
        if((req.result?.revision||0)!==data.revision){
          reject(new Error('Библиотека изменилась в другой вкладке. Сохраните копию и обновите страницу.'));tx.abort();return;
        }
        store.put(draft,'all');
      };
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||new Error('Не удалось записать изменения.'));
    });
    data=draft;
    if(temporary)showNotice('Хранилище недоступно. Скачайте копию перед выходом.',true);
    return true;
  });
  writeQueue=task.catch(e=>{showNotice(e.message||'Ошибка сохранения',true);return false});
  return writeQueue;
}
const getSong=k=>data.songs.find(s=>s.id===k)||demo.find(s=>s.id===k);
const currentSet=()=>data.sets.find(s=>s.id===setId);
const isDemo=()=>demo.some(s=>s.id===song?.id);
const originalKey=s=>Score.normalizeKey(s.key??Exchange.readKey(s.source?.header||''));
const prettyKey=key=>key.replace('#','♯').replace('b','♭');
const playingKey=s=>prettyKey(Score.transposeKey(originalKey(s),s.shift));
function keyPicker(value,onChange){
  const pick=el('select','key-picker');
  pick.setAttribute('aria-label','Исходная тональность');
  pick.append(new Option('Не задана',''));
  const groups=[
    ['Мажор','C Db D Eb E F F# Gb G Ab A Bb B Cb C#'],
    ['Минор','Cm C#m Dm D#m Ebm Em Fm F#m Gm G#m Abm Am A#m Bbm Bm']
  ];
  for(const [label,keys] of groups){
    const group=el('optgroup');group.label=label;
    for(const k of keys.split(' '))group.append(new Option(prettyKey(k),k));
    pick.append(group);
  }
  if(value&&![...pick.options].some(o=>o.value===value))pick.append(new Option(prettyKey(value),value));
  pick.value=value;
  pick.onchange=()=>onChange(pick.value);
  return pick;
}
function queue(){
  const set=currentSet();
  if(set)return set.ids.map(getSong).filter(Boolean);
  return isDemo()?demo:data.songs;
}
function openSong(s,index,keepStage=false){
  if(!s)return;
  if(!keepStage)leaveStage();
  editor=editSet=null;dirty=false;song=s;expanded=false;view='read';
  position=index??Math.max(0,queue().findIndex(x=>x.id===song.id));
  remember('last',s.id);remember('set',setId||'');remember('position',position);
  paint();
}
function move(delta){
  const i=position+delta, next=queue()[i];if(next)openSong(next,i,true);
}
function leaveStage(){
  stage=false; if(lock){lock.release().catch(()=>{});lock=null}
}
async function requestWake(){
  if(!stage||lock||document.hidden)return;
  try{
    const handle=await navigator.wakeLock.request('screen');
    if(!stage){handle.release();return}
    lock=handle;handle.addEventListener('release',()=>{if(lock===handle)lock=null;updateWake()});
  }catch{showNotice('Экран может погаснуть. Проверьте автоблокировку.',true)}
  updateWake();
}
function updateWake(){
  const x=$('#wake');if(x)x.textContent=lock?'Экран включён':'Экран может погаснуть';
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){requestWake();checkOffline()}});
function startStage(){stage=true;paint();requestWake()}
function stopStage(){leaveStage();paint()}
function guard(action){
  if(dirty)confirmAction('Выйти без сохранения?','Несохранённые изменения будут потеряны.','Выйти',action);
  else action();
}
function openLibrary(){
  guard(()=>{leaveStage();view='library';editor=editSet=null;paint()});
}
function labelStatus(){
  document.querySelectorAll('.net-state').forEach(x=>{
    x.textContent=temporary?'Только до закрытия страницы':ready?'Доступно офлайн':'Офлайн-режим не проверен';
    x.classList.toggle('good',ready&&!temporary);
  });
}
function sidebar(){
  side.replaceChildren();
  const logo=el('img');logo.src='./icon.svg';logo.alt='';logo.width=32;logo.height=32;
  const brand=box('brand',logo,el('h1','','Цифровки'),box('spacer'),ib('Настройки','options',settings));
  if(song)brand.append(ib('К цифровке','close',()=>openSong(song,position),'mobile'));
  side.append(brand,segments([['songs','Песни'],['sets','Сет-листы']],tab,t=>{
    tab=t;search='';sidebar();
  }));
  const actions=box('shelf-actions',btn(tab==='sets'?'Новый сет-лист':'Новая песня','add',()=>guard(()=>tab==='sets'?setEditor():songEditor()),'primary'),btn('Импорт','import',()=>guard(()=>filePicker.click()),'subtle'));
  side.append(actions);
  const items=box('shelf-items');
  if(tab==='songs' && data.songs.length){
    const find=field(search,'Поиск по названию или исполнителю','Найти песню');
    find.type='search';find.oninput=()=>{search=find.value;fill()};side.append(box('search',icon('search'),find));
  }
  function fill(){
    items.replaceChildren();
    if(tab==='sets'){
      if(!data.sets.length)items.append(box('empty',icon('list'),el('h3','','Первый сет-лист'),line('Соберите песни в порядке выступления. Сет-листы из Obsidian можно импортировать вместе с цифровками.')));
      for(const set of data.sets){
        const open=()=>guard(()=>{const first=getSong(set.ids[0]);if(first){setId=set.id;search='';openSong(first,0)}else setEditor(set)});
        const choose=btn(set.title,'list',open,'entry '+(set.id===setId?'active':''));
        choose.append(el('small','',set.ids.length));
        items.append(box('setrow',choose,ib('Изменить сет-лист «'+set.title+'»','edit',()=>guard(()=>setEditor(set)))));
        if(set.id===setId) set.ids.forEach((key,i)=>{const s=getSong(key);if(s)addSong(s,i,true)});
      }
      return;
    }
    function addSong(s,i,inSet=false){
      const b=btn(s.title,null,()=>guard(()=>{if(!inSet)setId=null;openSong(s,i)}),'entry');
      const meta=[playingKey(s),s.artist].filter(Boolean).join(' · ');
      b.replaceChildren(el('span','ordinal',String(i+1).padStart(2,'0')),box('names',el('b','',s.title),meta&&el('small','',meta)));
      if(s.id===song?.id&&(!inSet||position===i)&&view!=='edit'){
        b.classList.add('active');b.append(icon('music'));
      }
      items.append(b);
    }
    if(!data.songs.length){
      items.append(el('h3','kicker','Примеры'));
      demo.forEach((s,i)=>addSong(s,i));
      items.append(box('welcome',el('h3','','Перенос из Obsidian'),line('Выберите заметки с аккордами или целую папку в ZIP. Песни останутся на этом устройстве.'),btn('Выбрать файлы','import',()=>guard(()=>filePicker.click()),'link')));
    }else{
      const needle=search.toLocaleLowerCase().trim();
      data.songs.forEach((s,i)=>{if((s.title+' '+s.artist).toLocaleLowerCase().includes(needle))addSong(s,i)});
      if(!items.childElementCount)items.append(line('Совпадений нет.'));
    }
  }
  fill();side.append(items);
  side.append(box('shelf-end',btn('Справка','help',help,'link'),box('spacer'),el('span','net-state')));
  labelStatus();
}
function paint(){
  document.body.dataset.view=view;document.body.classList.toggle('stage',stage);
  document.title=(view==='read'?song.title+' · ':'')+'Цифровки';
  window.scrollTo(0,0);
  sidebar();main.replaceChildren();
  if(view==='edit'){drawEditor();return}
  if(view==='set'){drawSet();return}
  reader();
}
function reader(){
  const q=queue(), set=currentSet();
  const heading=box('topline');
  if(stage){
    heading.append(btn('Выйти','collapse',stopStage,'link'),el('span','net-state',''),box('spacer'));
    const wake=el('span','wake');wake.id='wake';heading.append(wake);
  }else{
    heading.append(btn('Песни','list',openLibrary,'mobile link'),box('spacer'));
    if(!data.songs.length)heading.append(ib('Импорт','import',()=>filePicker.click(),'mobile'));
    heading.append(ib('Редактировать','edit',()=>songEditor(song)),ib('Настроить вид','options',viewOptions),ib('Другие действия','more',songMenu),btn('Сцена','expand',startStage,'primary'));
  }
  const eyebrow=box('overline',el('span','',set?.title||(isDemo()?'Примеры':'Все песни')),el('span','fraction',(position+1)+' / '+q.length));
  const title=box('song-heading',eyebrow,box('title-line',el('h1','',song.title),box('key-slot')));
  title.append(el('div','by',song.artist));
  const chart=box('chart');chart.id='chart';
  main.append(heading,box('sheet',title,chart));
  if(!stage){
    const toggle=btn(expanded?'Свернуть повторы':'Развернуть повторы','sections',()=>{
      expanded=!expanded;toggle.lastChild.textContent=expanded?'Свернуть повторы':'Развернуть повторы';toggle.setAttribute('aria-pressed',expanded);renderScore();
    },'link');
    const actions=box('below',toggle);
    if(isDemo())actions.append(btn('Новая песня','add',()=>songEditor(),'link mobile'));
    chart.after(actions);
  }
  if(q.length>1){
    const prev=ib('Предыдущая песня','prev',()=>move(-1)), next=ib('Следующая песня','next',()=>move(1));
    prev.disabled=!position;next.disabled=position>=q.length-1;
    const following=q[position+1];
    const label=box('next-label',el('small','',next.disabled?'Конец списка':'Далее'),el('strong','',following?[following.title,playingKey(following)].filter(Boolean).join(' · '):''));
    const open=btn('Список песен',null,()=>stage||matchMedia('(min-width:821px)').matches?stageList():openLibrary(),'queue-button');
    open.replaceChildren(label,icon('list'));
    main.append(box('pager',prev,open,next));
  }
  renderScore();labelStatus();updateWake();
}
function renderScore(){
  const chart=$('#chart');if(!chart)return;
  const size=clamp(song.size,15,38,window.innerWidth>880?29:23);
  chart.replaceChildren();
  Score.render(chart,song.body,{expanded,key:originalKey(song),semitones:clamp(song.shift,-12,12,0),fontSize:size,columns:[2,3,4,6,8].includes(song.cols)?song.cols:4});
  const slot=$('.key-slot'), key=playingKey(song);
  slot.replaceChildren();
  if(!stage||key){
    const badge=stage?el('strong','key-now',key):btn(key||'Тональность',null,viewOptions,'key-now'+(key?'':' unset'));
    if(!stage)badge.setAttribute('aria-label',key?'Тональность '+key+'. Транспонировать':'Задать тональность');
    slot.append(badge);
  }
  const by=$('.song-heading .by');
  if(by)by.textContent=[song.artist,!stage&&song.shift?((key?'Из '+prettyKey(originalKey(song))+' · ':'Сдвиг ')+(song.shift>0?'+':'')+song.shift):''].filter(Boolean).join(' · ');
}
function stageList(){
  const list=box('dialog-list');queue().forEach((s,i)=>{
    const b=btn((i+1)+'. '+[s.title,playingKey(s)].filter(Boolean).join(' · '),null,()=>{close();openSong(s,i,true)},'entry '+(i===position?'active':''));
    list.append(b);
  });
  modal(currentSet()?.title||'Песни',list);
}

function settingRow(label,value,min,max,key,change,unit=''){
  const output=el('strong','number');
  const sub=ib('Уменьшить — '+label,'minus',()=>step(-1)),add=ib('Увеличить — '+label,'add',()=>step(1));
  function step(d){
    value+=d;output.textContent=(key==='shift'&&value>0?'+':'')+value+unit;
    sub.disabled=value<=min;add.disabled=value>=max;
    if(d)change(value);
  }
  step(0);
  return box('setting',el('b','',label),box('stepper',sub,output,add));
}
function viewOptions(){
  const initial=song;
  const draft={...song,key:originalKey(song)};
  let saved=false;
  const result=el('output','key-result',playingKey(draft)||'—');
  result.setAttribute('aria-live','polite');
  const update=(k,v)=>{draft[k]=v;song=draft;result.textContent=playingKey(draft)||'—';renderScore()};
  const from=keyPicker(draft.key,k=>update('key',k));
  const keys=box('key-change',
    box('key-side',el('span','','Исходная'),from),
    el('span','key-arrow','→'),
    box('key-side',el('span','','Сейчас'),result));
  const columns=box('setting');
  function layout(c){
    columns.replaceChildren(el('b','','Тактов в строке'),segments([2,3,4,6].map(n=>[n,String(n)]),c,k=>{update('cols',k);layout(k)}));
  }
  layout(song.cols||4);
  modal('Тональность и вид',keys,
    settingRow('Транспозиция',song.shift||0,-11,11,'shift',n=>update('shift',n)),
    settingRow('Аккорды',song.size||(window.innerWidth>880?29:23),15,38,'size',n=>update('size',n),' px'),
    columns,
    line('Укажите тональность исходных аккордов. Транспозиция меняет аккорды и бас при чтении, сохраняя исходный текст.'),
    box('actions',btn('Сбросить',null,()=>{update('shift',0);update('size',undefined);update('cols',4);save()}),btn('Готово','check',save,'primary')));
  async function save(){
    if(!isDemo()){
      if(!await write(d=>{const target=d.songs.find(s=>s.id===initial.id);Object.assign(target,{key:draft.key,shift:draft.shift,size:draft.size,cols:draft.cols})}))return;
    }else Object.assign(demo.find(s=>s.id===draft.id),draft);
    song=draft;saved=true;close();renderScore();sidebar();
  }
  dialog.addEventListener('close',()=>{if(!saved&&song===draft){song=initial;renderScore()}},{once:true});
}
function choice(label,glyph,action,cls=''){return btn(label,glyph,()=>{close();action()},'menu-row '+cls)}
function download(data,name,type='text/plain;charset=utf-8'){
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const a=el('a');a.href=url;a.download=name.replace(/[\\/:?*"<>|]/g,'_');
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
async function archive(set){
  try{
    const selected=set?{songs:data.songs.filter(s=>set.ids.includes(s.id)),sets:[set]}:data;
    if(!selected.songs.length&&!selected.sets.length){showNotice('Пока нет сохранённых песен и сет-листов');return}
    const zip=await Exchange.archive(selected);
    download(zip,(set?set.title:'Цифровки')+'-'+new Date().toISOString().slice(0,10)+'.zip');
  }catch(e){showNotice(e.message,true)}
}
function printSongs(songs){
  const host=$('#print');host.replaceChildren();
  for(const s of songs){
    const sheet=box('paper-print',el('h1','',s.title),el('p','',[playingKey(s),s.artist].filter(Boolean).join(' · ')));
    const content=box('');sheet.append(content);host.append(sheet);
    Score.render(content,s.body,{fontSize:21,key:originalKey(s),semitones:s.shift||0,columns:s.cols||4,expanded:songs.length===1&&expanded});
  }
  setTimeout(()=>window.print(),50);
}
window.addEventListener('afterprint',()=>$('#print').replaceChildren());
function songMenu(){
  const options=box('menu',
    choice('Новая песня','add',()=>songEditor()),
    choice('Сохранить копию','duplicate',()=>songEditor(song,true)),
    choice('Скачать Markdown','export',()=>download(Exchange.markdown(song),song.title+'.md','text/markdown;charset=utf-8')),
    choice('Печать или PDF','print',()=>printSongs([song])),
    choice('Импорт песен','import',()=>filePicker.click()),
    choice('Синтаксис','help',help),
    choice('Настройки и копия библиотеки','options',settings));
  if(!isDemo()){
    options.prepend(choice('Добавить в сет-лист','list',()=>addToSet(song)));
    options.append(choice('Удалить песню','trash',()=>confirmAction('Удалить песню?',song.title+' исчезнет из библиотеки и всех сет-листов.','Удалить',async()=>{
      if(await write(d=>{d.songs=d.songs.filter(s=>s.id!==song.id);d.sets.forEach(t=>t.ids=t.ids.filter(k=>k!==song.id))})){
        setId=null;tab='songs';openSong(data.songs[0]||demo[0],0);
      }
    }),'red'));
  }
  modal(song.title,options);
}
function settings(){
  const colors=box('color-choice');
  function renderColors(){
    colors.replaceChildren(segments([['auto','Системная'],['light','Светлая'],['dark','Тёмная']],theme,t=>{
      theme=t;remember('theme',t);applyTheme();renderColors();
    }));
  }
  renderColors();
  const status=el('div','net-state');
  modal('Настройки',el('h3','kicker','Оформление'),colors,box('menu',
    choice('Импорт из файла','import',()=>guard(()=>filePicker.click())),
    choice('Скачать библиотеку в ZIP','export',()=>archive()),
    choice('Как записывать аккорды','help',help)),
    el('h3','kicker','Хранение на устройстве'),status,
    line('Песни доступны в этом браузере или установленном приложении. Для переноса и перед очисткой данных скачайте ZIP и сохраните его в «Файлы».'),
    line('На iPhone сначала добавьте сайт на экран «Домой», затем откройте с иконки и импортируйте песни.'),
    el('small','muted','Цифровки '+(offlineVersion||'1.0')+' · '+data.songs.length+' песен · '+data.sets.length+' сет-листов'));
  labelStatus();checkOffline();
}
function help(){
  const card=box('examples');
  for(const [text,description] of [
    ['Am Dm | G/B | %','Пробел разделяет аккорды одного такта. Косая черта задаёт бас, % повторяет предыдущий такт.'],
    ['[Припев] x2\nAm | F | C | G x3\nDm | G | C | %','Весь припев дважды. При каждом проведении первая строка звучит трижды.'],
    ['Am |: F | C :| G','Повтор между знаками. Без числа он исполняется дважды.'],
    ['|: Am | F | Dm | G\nC | G | C | E7 :| x3\nAm | %','Повтор двух строк трижды. Два последних такта играются один раз.'],
    ['[Куплет] x2\nAm | F x3\n1: Dm | F\n2: Dm | C','Разные окончания двух проведений.'],
    ['[Куплет]\n[Припев] -1\n[Интро] 5-8','Заголовок без аккордов возвращает к разделу. В развёрнутом виде −1 пропускает первый такт, 5-8 оставляет такты с пятого по восьмой.'],
    ['!Стоп!\nN.C. (2/4) | Em','Важная пометка, такт без гармонии и локальный размер. Для обычной подсказки добавьте %t в конце строки.']
  ])card.append(el('pre','',text),line(description));
  modal('Как писать цифровки',card,btn('Понятно','check',close,'primary full'));
}
function songEditor(original,copy=false){
  leaveStage();
  const sample=original&&demo.some(d=>d.id===original.id);
  const base=original?{...original}:{title:'',artist:'',body:''};
  base.key=originalKey(base);
  if(!original||copy||sample)base.id=id();
  if(sample)base.artist='';
  if(copy)base.title+=' — копия';
  editor={draft:base,mode:'text',history:[],bar:null,isNew:!original||copy||sample};
  view='edit';dirty=false;paint();
}
function cancelEditing(){
  guard(()=>{editor=editSet=null;dirty=false;view='read';paint()});
}
function editBar(title,save,extra){
  return box('topline editor-top',ib('Отменить','close',cancelEditing),
    el('strong','editor-name',title),box('spacer'),extra,btn('Сохранить',null,save,'primary'));
}
function drawEditor(){
  const e=editor,d=e.draft;
  const undo=ib('Отменить правку','undo',()=>{
    if(!e.history.length)return;
    d.body=e.history.pop();dirty=true;drawBody();
  });
  const title=field(d.title,'Название песни','Название песни'),artist=field(d.artist,'Исполнитель','Исполнитель');
  title.classList.add('title-input');
  title.oninput=()=>{d.title=title.value;dirty=true};
  artist.oninput=()=>{d.artist=artist.value;dirty=true};
  const keySelect=keyPicker(d.key,k=>{d.key=k;dirty=true});
  const keyField=box('editor-key',el('span','','Исходная тональность'),keySelect);
  const tools=box('edit-modes'),holder=box('edit-content');
  const rememberBody=v=>{
    if(v===d.body)return;
    if(e.mode!=='text'||!e.last||Date.now()-e.last>650){
      e.history.push(d.body);if(e.history.length>60)e.history.shift();
    }
    d.body=v;e.last=Date.now();dirty=true;undo.disabled=!e.history.length;
  };
  function drawBody(){
    e.bar=null;e.last=0;holder.replaceChildren();undo.disabled=!e.history.length;
    tools.replaceChildren(segments([['text','Текст'],['bars','Такты'],['preview','Вид']],e.mode,k=>{
      if(k===e.mode||e.bar?.flush()===false)return;
      e.mode=k;drawBody();
    }),ib('Как писать цифровки','help',help));
    if(e.mode==='bars'){
      e.bar=BarEditor.mount(holder,{text:d.body,onChange:rememberBody});
    }else if(e.mode==='preview'){
      if(!d.body.trim())holder.append(line('Введите аккорды в разделе «Текст» или добавьте их по тактам.'));
      else Score.render(holder,d.body,{fontSize:d.size||23,columns:d.cols||4});
    }else{
      const input=el('textarea','source');
      input.value=d.body;input.placeholder='[Куплет]\nAm | F | C | G x2\n\n[Припев]';
      input.setAttribute('aria-label','Текст цифровки');
      input.autocapitalize='off';input.spellcheck=false;input.setAttribute('autocorrect','off');
      input.oninput=()=>{rememberBody(input.value);fit()};
      function fit(){input.style.height='auto';input.style.height=input.scrollHeight+4+'px'}
      const buttons=box('quick');
      for(const token of ['|','%','x2','|:',':|','1:','2:','!','[ ]']){
        const b=btn(token,null,()=>{
          const a=input.selectionStart,z=input.selectionEnd;
          const part=token==='[ ]'?'['+input.value.slice(a,z)+']':token==='!'?'!':(a&&/\S/.test(input.value[a-1])?' ':'')+token+' ';
          input.setRangeText(part,a,z,'end');
          if(token==='[ ]'&&a===z)input.setSelectionRange(a+1,a+1);
          e.last=0;rememberBody(input.value);fit();input.focus({preventScroll:true});
        });
        b.onpointerdown=ev=>ev.preventDefault();buttons.append(b);
      }
      holder.append(buttons,input);requestAnimationFrame(fit);
    }
  }
  async function save(event){
    if(e.bar?.flush()===false)return;
    if(!d.title.trim()){title.focus();showNotice('Укажите название песни');return}
    if(!d.body.trim()){showNotice('Добавьте аккорды или пометку');return}
    const b=event.currentTarget;b.disabled=true;
    const value={...d,title:d.title.trim(),artist:d.artist.trim(),body:d.body.trim()};
    if(await write(obj=>{
      const i=obj.songs.findIndex(s=>s.id===value.id);
      if(i<0)obj.songs.unshift(value);else obj.songs[i]=value;
    })){
      if(e.isNew){tab='songs';setId=null}
      dirty=false;search='';openSong(value,e.isNew?0:position);
      if(!temporary)showNotice('Песня сохранена');
    }else b.disabled=false;
  }
  main.append(editBar(e.isNew?'Новая песня':'Правка',save,undo),box('composer',title,artist,keyField,tools,holder));
  drawBody();
}
function addToSet(s){
  const list=box('menu',choice('Новый сет-лист','add',()=>setEditor(null,s)));
  data.sets.forEach(t=>list.append(choice(t.title,'list',async()=>{
    if(await write(d=>d.sets.find(x=>x.id===t.id).ids.push(s.id))){paint();showNotice('Добавлено в «'+t.title+'»')}
  })));
  modal('Добавить в сет-лист',list);
}
function setEditor(original,s){
  leaveStage();
  editSet=original?structuredClone(original):{id:id(),title:'',ids:s?[s.id]:[]};
  tab='sets';view='set';dirty=false;paint();
}
function drawSet(){
  const d=editSet;
  const existing=data.sets.some(s=>s.id===d.id);
  const title=field(d.title,'Название сет-листа');title.classList.add('title-input');
  title.oninput=()=>{d.title=title.value;dirty=true};
  const sort=box('set-order'),choices=box('picker'),find=field('','Найти песню');
  function fill(){
    sort.replaceChildren();
    d.ids.forEach((key,i)=>{
      const s=getSong(key);
      const change=offset=>{
        if(offset===0)d.ids.splice(i,1);else [d.ids[i],d.ids[i+offset]]=[d.ids[i+offset],key];
        dirty=true;fill();
      };
      const a=ib('Выше','up',()=>change(-1)),b=ib('Ниже','down',()=>change(1));
      a.disabled=i===0;b.disabled=i===d.ids.length-1;
      sort.append(box('sort-row',el('small','ordinal',i+1),el('strong','',s.title),a,b,ib('Убрать из списка','close',()=>change(0))));
    });
    choices.replaceChildren();
    for(const s of data.songs){
      if(!(s.title+' '+s.artist).toLowerCase().includes(find.value.toLowerCase().trim()))continue;
      const option=btn(s.title,'add',()=>{d.ids.push(s.id);dirty=true;fill()},'entry');
      if(s.artist)option.append(el('small','',s.artist));
      choices.append(option);
    }
    if(!data.songs.length)choices.append(line('Сначала сохраните песню или импортируйте цифровки в библиотеку.'));
  }
  find.oninput=fill;fill();
  async function save(){
    if(!d.title.trim()){showNotice('Укажите название сет-листа');title.focus();return}
    d.title=d.title.trim();
    if(await write(obj=>{const i=obj.sets.findIndex(s=>s.id===d.id);if(i<0)obj.sets.unshift(d);else obj.sets[i]=d})){
      dirty=false;setId=d.id;
      if(d.ids.length)openSong(getSong(d.ids[0]),0);
      else{setId=null;openLibrary()}
    }
  }
  const action=existing?ib('Другие действия','more',()=>modal(d.title,box('menu',
    choice('Скачать сет-лист в ZIP','export',()=>archive(d)),
    choice('Печать или PDF','print',()=>printSongs(d.ids.map(getSong))),
    choice('Удалить сет-лист','trash',()=>confirmAction('Удалить сет-лист?','Все песни останутся в библиотеке.','Удалить',async()=>{
      if(await write(obj=>{obj.sets=obj.sets.filter(s=>s.id!==d.id)})){dirty=false;setId=null;position=Math.max(0,queue().findIndex(s=>s.id===song.id));openLibrary()}
    }),'red')))):null;
  main.append(editBar(existing?'Сет-лист':'Новый сет-лист',save,action),
    box('composer',title,sort,el('h3','kicker','Добавить песни'),find,choices));
}

function mergeLibrary(target,incoming){
  const key=s=>JSON.stringify([s.title,s.artist||'',s.body,originalKey(s),s.shift||0,s.cols||4,s.size||null,s.source||null]);
  const unique=new Map(target.songs.map(s=>[key(s),s.id]));
  const remap=new Map();
  let first=null;
  for(const s of incoming.songs){
    const same=unique.get(key(s)); const fresh=same||id();
    remap.set(s.id,fresh);
    if(!same){
      const entry={id:fresh,title:s.title||'Без названия',artist:s.artist||'',body:s.body,key:originalKey(s),
        size:clamp(s.size,15,38,undefined),cols:[2,3,4,6].includes(s.cols)?s.cols:4,shift:clamp(s.shift,-11,11,0)};
      if(s.source)entry.source=s.source;
      target.songs.push(entry);unique.set(key(s),fresh);
    }
    if(!first)first=fresh;
  }
  for(const set of incoming.sets){
    const ids=set.ids.map(k=>remap.get(k)).filter(Boolean);
    if(!target.sets.some(t=>t.title===set.title&&JSON.stringify(t.ids)===JSON.stringify(ids)))
      target.sets.push({id:id(),title:set.title,ids});
  }
  return first;
}
filePicker.onchange=async()=>{
  const files=Array.from(filePicker.files);filePicker.value='';if(!files.length)return;
  const wait=line('Читаю файлы на устройстве…');modal('Импорт',wait);
  try{
    const incoming=await Exchange.read(files);
    if(!wait.isConnected)return;
    const draft=structuredClone(data);
    const first=mergeLibrary(draft,incoming);
    const count=draft.songs.length-data.songs.length,lists=draft.sets.length-data.sets.length;
    const summary=box('summary',el('b','','Новых песен — '+count),el('b','','Новых сет-листов — '+lists));
    const repeated=incoming.songs.length-count;
    if(repeated)summary.append(line('Уже есть в библиотеке или дублируются в файлах — '+repeated+'.'));
    const album=el('details','import-details');
    album.append(el('summary','','Состав импорта'));
    draft.sets.slice(data.sets.length).forEach(s=>album.append(line(s.title+' · '+s.ids.length)));
    draft.songs.slice(data.songs.length).forEach(s=>album.append(line([s.artist,s.title].filter(Boolean).join(' — '))));
    if(count+lists)summary.append(album);
    if(incoming.warnings.length){
      const warnings=el('details','import-details red');warnings.append(el('summary','','Предупреждения · '+incoming.warnings.length));
      incoming.warnings.forEach(w=>warnings.append(line(w)));summary.append(warnings);
    }
    if(!(count+lists)){modal('Нет новых цифровок',summary,btn('Закрыть',null,close,'full'));return}
    const accept=btn('Добавить','check',async()=>{
      accept.disabled=true;
      const ok=await write(d=>{d.songs=draft.songs;d.sets=draft.sets});
      if(!ok){accept.disabled=false;return}
      close();dirty=false;search='';tab=lists?'sets':'songs';
      setId=lists?data.sets[data.sets.length-lists].id:null;
      const start=currentSet()?.ids[0];
      if(!start)setId=null;
      openSong(getSong(start||first)||song,start?0:undefined);
      if(lists)openLibrary();
      if(!temporary)showNotice('Добавлено песен — '+count+', сет-листов — '+lists);
      navigator.storage?.persist?.().catch(()=>{});
    },'primary');
    modal('Импорт',summary,line('Существующие песни сохранятся. Другие версии добавятся отдельно.'),box('actions',btn('Отмена',null,close),accept));
  }catch(e){modal('Не удалось открыть файлы',line(e.message),btn('Закрыть',null,close))}
};
let touch;
main.addEventListener('touchstart',e=>{
  touch=null;
  if(view!=='read'||e.touches.length!==1||dialog.open||e.target.closest('button,input,textarea'))return;
  const t=e.touches[0];if(t.clientX<24||t.clientX>innerWidth-24)return;
  touch={x:t.clientX,y:t.clientY,time:Date.now()};
},{passive:true});
main.addEventListener('touchend',e=>{
  if(!touch)return;
  const t=e.changedTouches[0], dx=t.clientX-touch.x, dy=t.clientY-touch.y;
  if(Date.now()-touch.time<800&&Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*2&&view==='read')move(dx<0?1:-1);
  touch=null;
},{passive:true});
document.addEventListener('keydown',e=>{
  if(dialog.open||e.target.closest('input,textarea,select')||e.metaKey||e.altKey||e.ctrlKey)return;
  if(e.key==='Escape'){
    if(stage)stopStage();else if(view==='edit'||view==='set')cancelEditing();else if(view==='library')openSong(song,position);
  }else if(view==='read'&&['ArrowLeft','ArrowRight'].includes(e.key))move(e.key==='ArrowRight'?1:-1);
});
window.addEventListener('beforeunload',event=>{
  if(dirty){event.preventDefault();event.returnValue=''}
});
async function checkOffline(){
  if(!('serviceWorker' in navigator))return;
  try{
    const reg=await navigator.serviceWorker.ready;
    if(!reg.active||!reg.scope.endsWith(new URL('./',location.href).pathname))return;
    const ch=new MessageChannel();
    const timeout=setTimeout(()=>{ch.port1.close();ready=false;labelStatus()},4000);
    ch.port1.onmessage=({data})=>{
      clearTimeout(timeout);ch.port1.close();ready=!!data.ready;offlineVersion=data.version;labelStatus();
      if(ready)repairStyles(2);
    };
    reg.active.postMessage('CHECK_OFFLINE',[ch.port2]);
  }catch{ready=false;labelStatus()}
}
// A transient failed stylesheet request must not leave the score as a column of notes.
// Retry failed resources on load, then again using the complete offline cache.
function repairStyles(attempt){
  for(const link of document.querySelectorAll('link[rel="stylesheet"]')){
    if(link.sheet?.cssRules?.length)continue;
    const url=new URL(link.href);
    if(Number(url.searchParams.get('retry'))>=attempt)continue;
    url.searchParams.set('retry',String(attempt));
    link.addEventListener('load',applyTheme,{once:true});
    link.href=url.href;
  }
}
window.addEventListener('load',()=>repairStyles(1),{once:true});
async function start(){
  if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(checkOffline).catch(()=>labelStatus());
  try{db=await database();data=(await loadData())||data}
  catch{temporary=true;showNotice('Данные доступны только до закрытия страницы. Скачайте резервную копию перед выходом.',true)}
  song=getSong(pref('last'))||data.songs[0]||demo[0];
  setId=pref('set')||null;
  if(!currentSet()?.ids.includes(song.id))setId=null;
  if(setId)tab='sets';
  const p=+pref('position',0);
  position=queue()[p]?.id===song.id?p:Math.max(0,queue().findIndex(s=>s.id===song.id));
  paint();
}
start().catch(e=>{main.replaceChildren(el('h2','','Ошибка запуска'),line(e.message),btn('Обновить',null,()=>location.reload()));document.body.dataset.view='read'});
})();
