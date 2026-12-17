'use strict';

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
  for (const group of groups) if(group.match.test(n)) return group;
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
const gap=value=>Number.isInteger(value)?Math.min(20,Math.max(0,value)):5;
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
function decorate(score,prefs,context,openSection){
  score.style.setProperty('--sc-row-gap',gap(prefs.rowGap)+'px');
  const sections=[],counts=new Map();
  for (const title of score.querySelectorAll('.sc-title')){
    const name=title.textContent;
    const block=title.closest('.sc-part,.sc-visit');
    if (!block || !name) continue;
    const n=normalize(name), occurrence=(counts.get(n)||0)+1;
    counts.set(n,occurrence);
    const id=JSON.stringify([context.path,context.block,n,occurrence]);
    const section={id,name,group:groupFor(name),number:sections.length+1};
    sections.push(section);
    if(prefs.colorsEnabled!==false) tint(block,sectionColor(prefs,section));
    if (/вход баса|стоп|модуляц|пауза|\bstop\b|!/i.test(name)) title.classList.add('stc-alert');
    if(openSection && prefs.colorsEnabled!==false){
      title.title='Изменить цвет части';
      title.setAttribute('role','button');
      title.setAttribute('aria-label','Цвет части '+section.number+' · '+name);
      title.tabIndex=0;
      title.onclick=()=>openSection(section);
      title.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();openSection(section);}
      };
    }
  }
  return sections;
}
module.exports={swatches,groups,groupFor,gap,groupColor,sectionColor,chooseColor,tint,decorate};
