'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,modals,document,click}=require('./host.cjs');
const {fontPicker,applyChordFont}=require('../fonts');

const source='[Куплет] Тише\nF#m7/C# | Bbmaj7 | Em | D';
const font=score=>score.getAttribute('data-stc-font');
const root=()=>modals.at(-1)?.contentEl;
const find=selector=>root().querySelector(selector);
function selectFont(select,value){
  select.value=value;
  select.dispatchEvent({type:'change'});
}
async function open(data){
  const p=loadPlugin(process.env.PLUGIN_DIR);
  if(data) p.saved.push(data);
  const file=p.app.vault.add('Demo.md','~~~stagecharts\n'+source+'\n~~~');
  p.app.workspace.show(file);
  await p.onload();
  await p.runCommand('open');
  return {p,file};
}

test.afterEach(()=>{
  if(root()) modals.at(-1).plugin.unload();
  document.body.replaceChildren();
});

test('font picker accepts only known choices and previews each change',()=>{
  const body=document.createElement('div'), score=document.createElement('div');
  const prefs={chordFont:'unknown'};
  applyChordFont(score,prefs);
  assert.equal(font(score),'menlo');
  const changes=[];
  const select=fontPicker(body,prefs,()=>{
    applyChordFont(score,prefs);
    changes.push(font(score));
  });
  assert.equal(select.getAttribute('aria-label'),'Шрифт аккордов');
  assert.equal(select.value,'menlo');
  const names=select.options.map(option=>option.value);
  assert.deepEqual(names,['system','avenir','georgia','menlo','din']);
  for(const name of names) selectFont(select,name);
  assert.deepEqual(changes,names);
});

test('font choice follows both previews and editors, reading view and full screen without writing notes',async()=>{
  const {p,file}=await open();
  const inline=document.body.createDiv();
  await p.fences.stagecharts(source,inline,{sourcePath:file.path,addChild(){}});
  const sheet=()=>find('.stc-paper .sc-score');
  assert.equal(font(sheet()),'menlo');
  await click('Тональность и вид');
  const select=find('.stc-chord-font');
  for(const name of ['avenir','georgia','din','menlo','system']){
    selectFont(select,name);
    assert.equal(font(sheet()),name);
    assert.equal(font(find('.stc-spacing-preview .sc-score')),name);
    assert.equal(sheet().querySelector('.sc-title').textContent,'Куплет');
    assert.equal(sheet().querySelector('.sc-cue').textContent,'Тише');
    assert.equal(sheet().querySelector('.sc-chord').textContent,'F♯m7/C♯');
  }
  await click('8');await click('Увеличить аккорды');await click('Готово');await p.jobs;
  const data=p.saved.at(-1);
  assert.equal(data.chordFont,'system');
  assert.equal(font(inline.querySelector('.sc-score')),'system');
  assert.equal(p.app.vault.writes.length,0);
  p.unload();
  const next=await open(data);
  await click('Скрыть управление');
  assert.equal(font(sheet()),'system');
  assert.equal(sheet().querySelector('.sc-row').style.getPropertyValue('--sc-n'),'8');
  await click('Показать управление');
  await click('Редактировать');
  assert.equal(font(find('.be-chart .sc-score')),'system');
  await click('Текст');
  assert.equal(font(find('.stce-preview .sc-score')),'system');
  assert.equal(next.p.app.vault.writes.length,0);
});

test('actual symbol widths, suffixes and bass notes are measured once and stored per bar',async t=>{
  const win=document.defaultView;
  const oldFrame=win.requestAnimationFrame, oldCSS=win.CSS;
  const frames=[];
  win.CSS={supports:(key,value)=>key==='width' && value==='1cqw'};
  win.requestAnimationFrame=fn=>frames.push(fn);
  t.after(()=>{win.requestAnimationFrame=oldFrame;win.CSS=oldCSS;});
  const {p,file}=await open({size:24,chordFont:'georgia',chordAlign:'left'});
  const data='|: Em G Am Em :| D | Em | F#m7/C#';
  file.text='~~~stagecharts\n'+data+'\n~~~';
  await click('Выйти');await p.runCommand('open');
  const sheet=find('.stc-paper .sc-score');
  const bars=sheet.querySelectorAll('.sc-notes');
  const widths=new Map([['Em',36],['G',18],['Am',34],['D',18],['F♯m7/C♯',96]]);
  const reads=[];
  for(const bar of bars){
    for(const symbol of bar.children){
      symbol.getBoundingClientRect=()=>{
        assert(sheet.classList.contains('stc-measuring'));
        reads.push(symbol.textContent);
        return {width:widths.get(symbol.textContent)};
      };
    }
  }
  for(const fn of frames) fn();
  assert.equal(font(sheet),'georgia');
  assert(!sheet.classList.contains('stc-measuring'));
  assert.deepEqual(reads,[...widths.keys()]);
  assert(bars.every(b=>b.classList.contains('stc-fitted')));
  assert(bars[0].matches('.sc-start.sc-end'));
  assert.deepEqual(bars.map(b=>b.style.getPropertyValue('--stc-spaces')),['3','0','0','0']);
  assert.deepEqual(bars.map(b=>b.style.getPropertyValue('--stc-total')),['5.1667','0.7500','1.5000','4.0000']);
  assert.equal(bars[3].children[0].style.getPropertyValue('--stc-symbol'),'4.0000');
  assert.equal(sheet.style.getPropertyValue('--sc-fs'),'24px');
  assert.equal(p.app.vault.writes.length,0);
});

test('DIN isolates each sharp in roots, alterations and slash basses without touching headings or cues',async()=>{
  const {p,file}=await open({chordFont:'din'});
  const inline=document.body.createDiv();
  const data='[Куплет ♯] Вход на F# и C♯\nF#7(#9,♯11)/C♯ G♯m/D# | Bbmaj7';
  await p.fences.stagecharts(data,inline,{sourcePath:file.path,addChild(){}});
  const score=inline.querySelector('.sc-score');
  const chords=score.querySelectorAll('.sc-chord');
  assert.equal(font(score),'din');
  assert.deepEqual(chords.map(el=>el.textContent),['F♯7(♯9,♯11)/C♯','G♯m/D♯','B♭maj7']);
  assert.deepEqual(chords.map(el=>el.querySelectorAll('span.sc-sharp').length),[4,2,0]);
  assert.equal(score.querySelectorAll('.sc-suffix .sc-sharp').length,2);
  assert.equal(score.querySelectorAll('.sc-bass .sc-sharp').length,2);
  assert(score.querySelectorAll('.sc-sharp').every(el=>el.textContent==='♯'));
  assert.equal(score.querySelector('.sc-title').textContent,'Куплет ♯');
  assert.equal(score.querySelector('.sc-cue').textContent,'Вход на F# и C♯');
  assert.equal(score.querySelector('.sc-title .sc-sharp,.sc-cue .sc-sharp'),null);
});

test('DIN sharps follow transposition and font changes without duplicating text or editing the note',async()=>{
  const {p,file}=await open({chordFont:'din'});
  const original=file.text;
  const check=(names,counts)=>{
    const chords=find('.stc-paper').querySelectorAll('.sc-chord');
    assert.deepEqual(chords.map(el=>el.textContent),names);
    if(counts) assert.deepEqual(chords.map(el=>el.querySelectorAll('span.sc-sharp').length),counts);
  };
  const initial=['F♯m7/C♯','B♭maj7','Em','D'];
  const raised=['Gm7/D','Bmaj7','Fm','D♯'];
  await click('Тональность и вид');
  check(initial,[2,0,0,0]);
  await click('Выше на полтона');
  check(raised,[0,0,0,1]);
  selectFont(find('.stc-chord-font'),'system');check(raised);
  selectFont(find('.stc-chord-font'),'din');check(raised,[0,0,0,1]);
  await click('Ниже на полтона');await click('Готово');
  check(initial,[2,0,0,0]);
  assert.equal(file.text,original);
  assert.equal(p.app.vault.writes.length,0);
});
