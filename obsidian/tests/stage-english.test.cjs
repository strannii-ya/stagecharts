'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click,btn,notices,tick}=require('./host.cjs');

const chart=source=>'~~~stagecharts\n'+source+'\n~~~';
async function open(t,source,setup){
  const plugin=loadPlugin(process.env.PLUGIN_DIR,'en');
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  const {vault,workspace}=plugin.app;
  const song=vault.add('Live/Song.md',source);
  workspace.show(setup?.(vault)||song);
  await plugin.onload();
  await plugin.runCommand('open');
  const get=selector=>plugin.active.contentEl.querySelector(selector);
  const press=async(...steps)=>{for(const step of steps) await click(step);};
  return {song,plugin,vault,workspace,get,press};
}

test('English key and appearance settings include the preview, controls and screen-reader labels',async t=>{
  const src='---\nkey: Em\n---\n'+chart('[Verse]\nEm | D/F# | G | B7');
  const {song,plugin,get,press,vault}=await open(t,src);
  assert.equal(plugin.active.modalEl.getAttribute('aria-label'),'Stagecharts');
  await click('Key and appearance');
  const panel=get('.stc-options');
  assert.equal(panel.getAttribute('aria-label'),'Key and appearance');
  assert.equal(get('.stc-spacing-preview .sc-title').textContent,'Verse');
  assert.equal(get('.stc-spacing-preview .sc-cue').textContent,'Softly');
  assert.match(panel.textContent,/Original key Em · 0 semitones/);
  assert.match(panel.textContent,/Bars per row/);
  assert.match(panel.textContent,/Chord font/);
  assert.equal(btn('Full-screen navigation').getAttribute('aria-checked'),'false');
  assert.doesNotMatch(panel.textContent,/[а-яё]/i);
  for (const control of panel.querySelectorAll('button,input,select')){
    assert.doesNotMatch(control.getAttribute('aria-label')||'',/[а-яё]/i);
    assert.doesNotMatch(control.title||'',/[а-яё]/i);
  }
  await click('Up one semitone');
  assert.match(panel.textContent,/Original key Em · \+1 semitone(?!s)/);
  await press('Up one semitone','Increase chord size','Center','Contrast');
  assert.equal(plugin.active.contentEl.dataset.theme,'contrast');
  assert.equal(btn('Contrast').getAttribute('aria-pressed'),'true');
  await press('Dark','Expand');
  assert.equal(btn('Contrast').getAttribute('aria-pressed'),'false');
  assert.match(panel.textContent,/Original key Em · \+2 semitones/);
  assert.equal(get('.stc-paper .sc-chord').textContent,'F♯m');
  assert.equal(get('.stc-page-slider').getAttribute('aria-valuetext'),'80% of the screen');
  const slider=get('.stc-line-slider');
  slider.value='100';slider.dispatchEvent({type:'input'});
  assert.equal(slider.getAttribute('aria-valuetext'),'100%, lines hidden');
  await click('Done');await plugin.jobs;
  const saved=plugin.saved.at(-1);
  assert.equal(saved.size,26);
  assert.equal(saved.chordAlign,'center');
  assert.equal(saved.theme,'dark');
  assert.equal(saved.expanded,true);
  await click('Full screen');
  assert.equal(get('.stc-live-key').textContent,'F♯m +2');
  await press('Exit full screen','Key and appearance','Reset','Repeat signs','Done');
  assert.equal(get('.stc-paper .sc-chord').textContent,'Em');
  assert.equal(song.text,src);
  assert.equal(vault.writes.length,0);
});

test('English stage and setlist controls preserve authored titles, artist, cue and arrangement names',async t=>{
  const src='---\nartist: Вечер\n---\n## Дуэт\n'+chart('[Припев]\nC | F\n!Тише!')+'\n## Соло\n'+chart('Am');
  const {plugin,song,vault,workspace,get,press}=await open(t,src,vault=>{
    vault.add('Live/Last.md',chart('G'));
    return vault.add('Live/Setlist.md','1. [[Song#Дуэт|Начало]]\n2. [[Last|Финал]]');
  });
  assert.equal(get('.stc-song').textContent,'Начало');
  assert.equal(get('.stc-artist').textContent,'Вечер');
  assert.equal(get('.sc-title').textContent,'Припев');
  assert.equal(get('.sc-cue').textContent,'Тише');
  assert.equal(get('.stc-next').textContent,'Next · Финал');
  await click('Choose arrangement');
  assert.equal(get('.stc-panel-h').textContent,'Arrangements in this note');
  await press('Соло','Key and appearance','Full-screen navigation','Done','Full screen','Song list · 1 of 2');
  assert.equal(get('.stc-panel-h').textContent,'Setlist');
  assert.equal(get('.stc-playlist-select').options[0].textContent,'All songs in folder');
  assert.equal(get('.stc-set-action'),null);
  const search=get('.stc-filter');
  assert.equal(search.placeholder,'Search by song or artist');
  search.value='absent';search.dispatchEvent({type:'input'});
  assert.equal(get('.stc-entries .stc-subhead').textContent,'No matches');
  search.value='финал';search.dispatchEvent({type:'input'});
  search.dispatchEvent({type:'keydown',key:'Enter'});await tick();
  assert.equal(get('.stc-song').textContent,'Финал');
  assert.equal(get('.stc-next').textContent,'End of set');
  await press('Exit full screen','Previous song','Setlist');
  assert.ok(btn('Edit setlist'));
  await press('Done','Close chart');
  assert.equal(plugin.active,null);
  assert.equal(workspace.getActiveFile(),song);
  assert.equal(song.text,src);
  assert.equal(vault.writes.length,0);
});

test('English warnings keep unavailable songs visible and give the correct position',async t=>{
  const {get,press}=await open(t,chart('C'),vault=>vault.add('Live/Setlist.md','[[Song]]\n[[Absent]]'));
  assert.match(get('.stc-warning').textContent,/Missing charts · 1/);
  assert.doesNotMatch(get('.stc-setlist').textContent,/[а-яё]/i);
  await press('Done','Next song');
  assert.equal(get('.stc-counter').textContent,'2 / 2');
  assert.match(get('.stc-empty-h').textContent,/Song not found/);
  assert.equal(get('.stc-edit-action'),null);
});
