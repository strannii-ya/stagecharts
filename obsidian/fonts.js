'use strict';
const {t}=require('./i18n');

// Keep saved settings independent of the platform's installed font names.
const fonts=new Map([
  ['system',t('Системный','System')],
  ['avenir','Avenir Next'],
  ['georgia','Georgia'],
  ['menlo','Menlo'],
  ['din','DIN Condensed']
]);
const validFont=value=>fonts.has(value)?value:'menlo';

function applyChordFont(score,prefs){
  score.setAttribute('data-stc-font',validFont(prefs.chordFont));
  fitChords(score);
}

function fontPicker(body,prefs,preview){
  const doc=body.ownerDocument;
  const row=doc.createElement('label');
  row.className='stc-option stc-type-option';
  const label=doc.createElement('span');
  label.className='stc-option-label';
  label.textContent=t('Шрифт аккордов','Chord font');
  const select=doc.createElement('select');
  select.className='stc-chord-font';
  select.setAttribute('aria-label',label.textContent);
  for(const [id,name] of fonts){
    const option=doc.createElement('option');
    option.value=id;
    option.textContent=name;
    select.appendChild(option);
  }
  select.value=prefs.chordFont=validFont(prefs.chordFont);
  select.onchange=()=>{
    prefs.chordFont=validFont(select.value);
    preview();
  };
  row.append(label,select);
  body.appendChild(row);
  return select;
}

// One batched layout read per render. Measure each distinct symbol, including
// its real superscript/bass styles and any fallback glyphs for accidentals.
// The resulting widths are in em, so container units handle rotation/splits.
function measureChords(score){
  const base=parseFloat(score.style.getPropertyValue('--sc-fs'));
  if (!score.isConnected || !(base>0)) return;
  const labels=score.querySelectorAll('.sc-notes');
  const cache=new Map(), measured=[];
  score.classList.add('stc-measuring');
  try {
    for(const label of labels){
      const tokens=Array.from(label.children);
      if(!tokens.length) continue;
      const units=tokens.map(token=>{
        const key=token.className+' '+token.textContent;
        if(!cache.has(key)) cache.set(key,token.getBoundingClientRect().width/base);
        return cache.get(key);
      });
      if(units.every(w=>w>0 && Number.isFinite(w))) measured.push({label,tokens,units});
    }
  } finally { score.classList.remove('stc-measuring'); }
  for(const {label,tokens,units} of measured){
    label.style.setProperty('--stc-total',units.reduce((a,b)=>a+b,0).toFixed(4));
    label.style.setProperty('--stc-spaces',String(units.length-1));
    tokens.forEach((token,i)=>token.style.setProperty('--stc-symbol',units[i].toFixed(4)));
    label.classList.add('stc-fitted');
  }
}
function fitChords(score){
  const win=score.ownerDocument.defaultView;
  if (!win?.CSS?.supports?.('width','1cqw') || !win.requestAnimationFrame) return;
  // decorate() runs just before the new chart is inserted into its host.
  win.requestAnimationFrame(()=>measureChords(score));
}

module.exports={validFont,fontPicker,applyChordFont,measureChords};
