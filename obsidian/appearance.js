'use strict';
const {applyChordFont}=require('./fonts');

// Identifiers are saved instead of literal CSS. Both themes use the same choices.
const swatches=Object.freeze({
  sky:'Голубой', rose:'Розовый', mint:'Мятный', lilac:'Сиреневый',
  peach:'Персиковый', sand:'Песочный', leaf:'Фисташковый', mist:'Серый',
  off:'Без цвета'
});
const definitions=[
  ['intro','Интро','mint',/^(?:вступление|интро|intro(?:duction)?)(?![a-zа-я])/],
  ['verse','Куплет','sky',/^(?:куплет|запев|verse)(?![a-zа-я])/],
  ['pre','Предприпев','lilac',/^(?:пред[\s-]*припев|пре[\s-]*(?:припев|хорус)|pre[\s-]*chorus)(?![a-zа-я])/],
  ['chorus','Припев','rose',/^(?:припев|рефрен|chorus|refrain)(?![a-zа-я])/],
  ['bridge','Бридж','peach',/^(?:бридж|мост|bridge|middle[\s-]*8)(?![a-zа-я])/],
  ['interlude','Проигрыш','leaf',/^(?:проигрыш|интерлюдия|инструментал|interlude|instrumental)(?![a-zа-я])/],
  ['solo','Соло','sand',/^(?:(?:бас|гитар(?:а|ное)|клавиши|саксофон|bass|guitar|piano)[\s-]+)?(?:соло|solo)(?![a-zа-я])/],
  ['outro','Кода','mist',/^(?:кода|концовка|финал|аутро|окончание|outro|ending|coda|finale)(?![a-zа-я])/],
  ['break','Брейк','mist',/^(?:брейк|перебивка|break(?:down)?)(?![a-zа-я])/]
];
const groups=definitions.map(([id,label,color,match])=>({id,label,color,match}));
const normalize=s=>s.normalize('NFC').trim().toLowerCase().replace(/ё/g,'е').replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ');
function groupFor(name){
  const n=normalize(name);
  const type=n.replace(/^(?:первый|второй|третий|четвертый|последний|финальный|last|final)\s+/,'');
  for (const group of groups) if(group.match.test(type)) return group;
  // A1 and A2 are two appearances of A. Do not equate A or B with verse or chorus.
  const letter=/^([a-zа-я])(?:\s*\d+)?$/.exec(n);
  if (letter) {
    const id=letter[1];
    const colors={a:'sky',b:'rose',c:'lilac',d:'mint','а':'sky','б':'rose','в':'lilac','г':'mint'};
    return {id:'part/'+id,label:id.toUpperCase(),color:colors[id]||'off'};
  }
  return {id:'name/'+n,label:name,color:'off'};
}
const known=value=>typeof value==='string' && Object.hasOwn(swatches,value);
function lineTransparency(prefs,systemDark){
  const value=prefs.rowLineTransparency;
  if(Number.isFinite(value)) return Math.max(0,Math.min(100,Math.round(value)));
  // Match the old solid grays against the current paper once on upgrade.
  if(prefs.rowLines!==true) return 100;
  if(prefs.rowLineColor==='contrast') return 0;
  const dark=prefs.theme==='dark' || (prefs.theme!=='light' && systemDark);
  return prefs.rowLineColor==='dark' ? (dark?72:35) : (dark?24:79);
}
function applyRowLines(score,transparency){
  if(transparency<100) {
    score.setAttribute('data-stc-lines','on');
    score.style.setProperty('--stc-line-opacity',String((100-transparency)/100));
  } else {
    score.removeAttribute('data-stc-lines');
    score.style.removeProperty('--stc-line-opacity');
  }
}
const chordAlign=value=>value==='left'?'left':'center';
const gap=value=>Number.isInteger(value)?Math.min(20,Math.max(0,value)):5;
const size=(value,min,max,base)=>Number.isInteger(value)?Math.max(min,Math.min(value,max)):base;
function typography(prefs){
  return {
    size:size(prefs.size,16,44,24),
    textSize:size(prefs.textSize,10,36,15),
    titleSize:size(prefs.titleSize,10,36,14),
    rowGap:gap(prefs.rowGap)
  };
}
function groupColor(prefs,group){
  const color=prefs.partColors?.[group.id];
  return known(color)?color:group.color;
}
function sectionColor(prefs,section){
  const color=prefs.sectionColors?.[section.id];
  return known(color)?color:groupColor(prefs,section.group);
}
function chooseColor(prefs,scope,id,color){
  const field=scope==='all'?'partColors':'sectionColors';
  const values=prefs[field];
  if (!values || typeof values!=='object' || Array.isArray(values)) prefs[field]={};
  if (known(color)) prefs[field][id]=color;
  else delete prefs[field][id];
  if(!Object.keys(prefs[field]).length) delete prefs[field];
}
function tint(node,color){
  if (known(color) && color!=='off') node.setAttribute('data-stc-color',color);
  else node.removeAttribute('data-stc-color');
}
function identifySections(names,context){
  const counts=new Map();
  return names.map((name,index)=>{
    const n=normalize(name), occurrence=(counts.get(n)||0)+1;
    counts.set(n,occurrence);
    const id=JSON.stringify([context.path,context.block,n,occurrence]);
    return {id,name,group:groupFor(name),number:index+1};
  });
}
function decorate(score,prefs,context,openSection,editing=false){
  const {rowGap,textSize,titleSize}=typography(prefs);
  applyChordFont(score,prefs);
  score.setAttribute('data-stc-align',chordAlign(prefs.chordAlign));
  score.style.setProperty('--sc-row-gap',rowGap+'px');
  applyRowLines(score,prefs.rowLineTransparency);
  score.style.setProperty('--sc-text-size',textSize+'px');
  score.style.setProperty('--sc-title-size',titleSize+'px');
  const titles=Array.from(score.querySelectorAll('.sc-title'));
  const sections=identifySections(titles.map(t=>t.textContent),context);
  titles.forEach((title,i)=>{
    const section=sections[i], name=section.name;
    const block=title.closest('.sc-part,.sc-visit');
    if (!block || !name) return;
    if(prefs.colorsEnabled!==false) tint(block,sectionColor(prefs,section));
    if (/вход баса|стоп|модуляц|пауза|\bstop\b|!/i.test(name)) title.classList.add('stc-alert');
    if(openSection && (editing || prefs.colorsEnabled!==false)){
      title.title=editing?'Изменить часть и её цвет':'Изменить цвет части';
      title.setAttribute('role','button');
      title.setAttribute('aria-label',(editing?'Изменить часть ':'Цвет части ')+section.number+' · '+name);
      title.tabIndex=0;
      title.onclick=()=>openSection(section);
      title.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();openSection(section);}
      };
    }
  });
  return sections;
}
module.exports={swatches,groups,groupFor,gap,typography,chordAlign,lineTransparency,applyRowLines,groupColor,sectionColor,chooseColor,tint,identifySections,decorate};
