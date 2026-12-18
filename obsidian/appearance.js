'use strict';
const {t}=require('./i18n');
const {applyChordFont,validFont}=require('./fonts');

const themes=[
  ['auto',t('Авто','Auto')],['light',t('Светлая','Light')],
  ['dark',t('Тёмная','Dark')],['contrast',t('Контрастная','Contrast')]
];
const validTheme=value=>themes.some(([id])=>id===value)?value:'auto';

// Identifiers are saved instead of literal CSS. All themes use the same choices.
const swatches=Object.freeze({
  sky:t('Голубой','Sky'), rose:t('Розовый','Rose'), mint:t('Мятный','Mint'), lilac:t('Сиреневый','Lilac'),
  peach:t('Персиковый','Peach'), sand:t('Песочный','Sand'), leaf:t('Фисташковый','Pistachio'), mist:t('Серый','Gray'),
  off:t('Без цвета','No color')
});
const definitions=[
  ['intro',t('Интро','Intro'),'mint',/^(?:вступление|интро|intro(?:duction)?)(?![a-zа-я])/],
  ['verse',t('Куплет','Verse'),'sky',/^(?:куплет|запев|verse)(?![a-zа-я])/],
  ['pre',t('Предприпев','Pre-chorus'),'lilac',/^(?:пред[\s-]*припев|пре[\s-]*(?:припев|хорус)|pre[\s-]*chorus)(?![a-zа-я])/],
  ['chorus',t('Припев','Chorus'),'rose',/^(?:припев|рефрен|chorus|refrain)(?![a-zа-я])/],
  ['bridge',t('Бридж','Bridge'),'peach',/^(?:бридж|мост|bridge|middle[\s-]*8)(?![a-zа-я])/],
  ['interlude',t('Проигрыш','Interlude'),'leaf',/^(?:проигрыш|интерлюдия|инструментал|interlude|instrumental)(?![a-zа-я])/],
  ['solo',t('Соло','Solo'),'sand',/^(?:(?:бас|гитар(?:а|ное)|клавиши|саксофон|bass|guitar|piano)[\s-]+)?(?:соло|solo)(?![a-zа-я])/],
  ['outro',t('Кода','Outro'),'mist',/^(?:кода|концовка|финал|аутро|окончание|outro|ending|coda|finale)(?![a-zа-я])/],
  ['break',t('Брейк','Break'),'mist',/^(?:брейк|перебивка|break(?:down)?)(?![a-zа-я])/]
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
    if(colors[id]) return {id:'part/'+id,label:id.toUpperCase(),color:colors[id]};
  }
  return {id:null,color:'off'};
}
const known=value=>typeof value==='string' && Object.hasOwn(swatches,value);
function lineTransparency(prefs,systemDark){
  const value=prefs.rowLineTransparency;
  if(Number.isFinite(value)) return Math.max(0,Math.min(100,Math.round(value)));
  // Match the old solid grays against the current paper once on upgrade.
  if(prefs.rowLines!==true) return prefs.rowLines===false?100:93;
  if(prefs.rowLineColor==='contrast') return 0;
  const dark=prefs.theme==='dark' || prefs.theme==='contrast' || (prefs.theme!=='light' && systemDark);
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
const chordAlign=value=>value==='center'?'center':'left';
const gap=value=>Number.isInteger(value)?Math.min(20,Math.max(0,value)):3;
const size=(value,min,max,base)=>Number.isInteger(value)?Math.max(min,Math.min(value,max)):base;
function typography(prefs){
  return {
    size:size(prefs.size,16,44,25),
    textSize:size(prefs.textSize,10,36,14),
    titleSize:size(prefs.titleSize,10,36,14),
    rowGap:gap(prefs.rowGap)
  };
}
// Shared by the reader, inline charts, editor and the standard-view action.
// Theme, repeat expansion, custom palettes and transpositions are independent.
function viewSettings(prefs={},systemDark=false){
  return {
    ...typography(prefs),
    chordFont:validFont(prefs.chordFont),
    chordAlign:chordAlign(prefs.chordAlign),
    cols:[2,3,4,6,8].includes(prefs.cols)?prefs.cols:4,
    rowLineTransparency:lineTransparency(prefs,systemDark),
    colorsEnabled:prefs.colorsEnabled!==false
  };
}
function groupColor(prefs,group){
  // Legacy song-specific and free-form name overrides remain inert in data.json.
  if(prefs.colorsEnabled===false || !group.id) return 'off';
  const color=prefs.partColors?.[group.id];
  return known(color)?color:group.color;
}
function chooseColor(prefs,group,color){
  if(!group.id) return;
  const values=prefs.partColors;
  if (!values || typeof values!=='object' || Array.isArray(values)) prefs.partColors={};
  if (known(color)) prefs.partColors[group.id]=color;
  else delete prefs.partColors[group.id];
  if(!Object.keys(prefs.partColors).length) delete prefs.partColors;
}
function tint(node,color){
  if (known(color) && color!=='off') node.setAttribute('data-stc-color',color);
  else node.removeAttribute('data-stc-color');
}
function decorate(score,prefs,openSection){
  const {rowGap,textSize,titleSize}=typography(prefs);
  applyChordFont(score,prefs);
  score.setAttribute('data-stc-align',chordAlign(prefs.chordAlign));
  score.style.setProperty('--sc-row-gap',rowGap+'px');
  applyRowLines(score,prefs.rowLineTransparency);
  score.style.setProperty('--sc-text-size',textSize+'px');
  score.style.setProperty('--sc-title-size',titleSize+'px');
  score.toggleAttribute('data-stc-monochrome',prefs.colorsEnabled===false);
  score.querySelectorAll('.sc-title').forEach((title,i)=>{
    const name=title.textContent;
    const block=title.closest('.sc-part,.sc-visit');
    if (!block || !name) return;
    tint(block,groupColor(prefs,groupFor(name)));
    if (/вход баса|стоп|модуляц|пауза|\bstop\b|!/i.test(name)) title.classList.add('stc-alert');
    if(openSection){
      title.title=t('Изменить часть','Edit section');
      title.setAttribute('role','button');
      title.setAttribute('aria-label',t('Изменить часть ','Edit section ')+(i+1)+' · '+name);
      title.tabIndex=0;
      title.onclick=()=>openSection(i);
      title.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' '){e.preventDefault();openSection(i);}
      };
    }
  });
}
module.exports={themes,validTheme,viewSettings,swatches,groups,groupFor,gap,typography,chordAlign,lineTransparency,applyRowLines,groupColor,chooseColor,tint,decorate};
