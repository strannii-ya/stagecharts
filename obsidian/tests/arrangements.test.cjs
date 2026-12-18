'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,modals,notices,buttons,click,tick,App}=require('./host.cjs');
const {loadSet}=require('../songs');
const {Transpositions}=require('../transposition');

const chart=s=>'~~~stagecharts\n'+s+'\n~~~';
const part=(name,chord)=>'## '+name+'\n'+chart(chord);
const variants=part('Original','C')+'\n'+part('Live','Am');
const root=()=>modals.at(-1)?.contentEl;
const find=selector=>root()?.querySelector(selector);
const chord=()=>find('.stc-paper .sc-chord')?.textContent;
const title=()=>find('.stc-header .stc-song')?.textContent;
async function press(...names){for(const name of names) await click(name);}
async function shiftTwo(plugin){
  await press('Тональность и вид','Выше на полтона','Выше на полтона','Готово');
  await plugin.jobs;
}
async function choose(path){
  const select=find('.stc-playlist-select');
  assert([...select.options].some(o=>o.value===path));
  select.value=path;select.dispatchEvent({type:'change'});
  await tick();await tick();
  assert.equal(find('.stc-playlist-select').value,path);
}
function type(selector,value){
  const field=find(selector);
  field.value=value;field.dispatchEvent({type:'input'});
}
async function fixture(t,text=variants,saved){
  const plugin=loadPlugin(process.env.PLUGIN_DIR);
  const {vault,workspace}=plugin.app;
  const song=vault.add('Live/Song.md',text);
  workspace.show(song);
  if(saved) plugin.saved.push(JSON.parse(JSON.stringify(saved)));
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  return {plugin,vault,song};
}

test('missing and ambiguous headings stay locked after saving a valid copy of the same song',async t=>{
  const raw=variants+'\n'+part('LIVE','G');
  const {plugin,vault,song}=await fixture(t,raw);
  const list=vault.add('Live/Setlist.md','[[Song#Live|Дуэт]]\n[[Song#Lost|Баллада]]\n[[Song#Original]]\n[[Song#Original|Бис]]');
  await plugin.launch(list);
  assert.equal(root().querySelectorAll('.stc-entry .stc-warning').length,2);
  await click('Готово');
  const locked=name=>{
    assert.match(find('.stc-empty-h').textContent,new RegExp(name));
    assert.equal(chord(),undefined);
    assert(!find('.stc-edit-action'));
    assert(!buttons().some(b=>b.includes('Добавить цифровку')));
    plugin.active.edit();
    assert(!find('.stc-editor'));
  };
  locked('Live');await click('Следующая песня');locked('Lost');
  await press('Следующая песня','Редактировать','Текст');
  type('textarea','F');
  await press('Сохранить','Следующая песня');
  assert.equal(chord(),'F');
  await press('Предыдущая песня','Предыдущая песня');locked('Lost');
  await click('Предыдущая песня');locked('Live');
  assert.equal(song.text,raw.replace(chart('C'),chart('F')));
  assert.equal(vault.writes.length,1);
});

test('generated display labels are not link anchors and ambiguous blocks only transpose temporarily',async t=>{
  const raw=chart('C')+'\n'+chart('G');
  const {plugin,vault,song}=await fixture(t,raw);
  const list=vault.add('Live/Playlist.md','[[Song#Вариант 2]]');
  await plugin.launch(list);
  assert(!find('.stc-edit-action'));assert(find('.stc-empty-h'));
  await click('Выйти');
  await plugin.launch(song);
  await shiftTwo(plugin);assert.equal(chord(),'D');
  await press('Выбрать блок','Вариант 2');assert.equal(chord(),'G');
  await press('Выбрать блок','Основная');assert.equal(chord(),'D');
  await click('Выйти');await plugin.launch(song);
  assert.equal(chord(),'C');assert.deepEqual(plugin.saved.at(-1).shifts||{},{});
});

test('a saved transposition follows a named variant across restarts, insertions and alias changes',async t=>{
  const first=await fixture(t);
  const list=first.vault.add('Live/Setlist.md','[[Song#Live|Дуэт]]\n[[Song#Original]]');
  await first.plugin.launch(list);await shiftTwo(first.plugin);
  assert.equal(chord(),'Bm');assert.equal(title(),'Дуэт');
  await click('Выйти');
  const next=await fixture(t,part('New','G')+'\n'+variants,first.plugin.saved.at(-1));
  const changed=next.vault.add(list.path,'[[Song#Live|Вдвоём]]\n[[Song#Original]]\n[[Song#New]]');
  await next.plugin.launch(changed);
  assert.equal(chord(),'Bm');assert.equal(title(),'Вдвоём');
  await click('Следующая песня');assert.equal(chord(),'C');
  await click('Следующая песня');assert.equal(chord(),'G');
  assert.equal(next.vault.writes.length+first.vault.writes.length,0);
});

test('all folder entry points share one shift, concert and fullscreen use the correct key',async t=>{
  const {plugin,vault,song}=await fixture(t,'---\nkey: C\n---\n'+chart('C'));
  const list=vault.add('Live/Вечер.md','---\nstagecharts: playlist\n---\n[[Song|Антракт]]');
  await plugin.launch(song);await shiftTwo(plugin);
  assert.equal(chord(),'D');assert(!find('.stc-live-key'));
  await click('Скрыть управление');
  assert.equal(find('.stc-live-key').textContent,'D +2');
  await press('Показать управление','Песни в папке');await choose(list.path);
  assert.equal(chord(),'C');assert.equal(title(),'Антракт');
  await click('Готово');await shiftTwo(plugin);await shiftTwo(plugin);
  assert.equal(chord(),'E');
  await click('Сет-лист');await choose('');assert.equal(chord(),'D');
  await press('Готово','Выйти');
  await plugin.launch(list);assert.equal(chord(),'E');
  await click('Сет-лист');await choose('');assert.equal(chord(),'D');
  await press('Готово','Выйти');
  await plugin.launch(song.parent,'folder');assert.equal(chord(),'D');
  assert.equal(vault.writes.length,0);
});

test('old block numbers migrate on edit only for unambiguous single charts, with independent set values',async()=>{
  const app=new App(),song=app.vault.add('Live/Song.md',chart('C'));
  const list=app.vault.add('Live/Setlist 1.md','[[Song]]');
  const direct=await loadSet(app,song),folder=await loadSet(app,song.parent,'folder'),set=await loadSet(app,list);
  const old=(scope,index=0)=>JSON.stringify([scope,song.path,index]);
  const a=old(direct.id),b=old(folder.id),c=old(set.id);
  for(const [values,expected] of [[{[a]:2},2],[{[b]:3},3],[{[a]:2,[b]:2},2],[{[a]:2,[b]:3},0]]){
    const data={shifts:{...values,[c]:-2}};
    const shifts=new Transpositions(data);
    for(const entry of [direct,folder]) assert.equal(shifts.get(entry,entry.tracks[0]),expected);
    assert.equal(shifts.get(set,set.tracks[0]),-2);
    shifts.set(folder,folder.tracks[0],5);
    assert.equal(shifts.get(direct,direct.tracks[0]),5);
    assert(!Object.hasOwn(data.shifts,a) && !Object.hasOwn(data.shifts,b));
    assert.equal(shifts.get(set,set.tracks[0]),-2);
    shifts.set(set,set.tracks[0],0);
    assert.equal(shifts.get(set,set.tracks[0]),0);
    assert.equal(shifts.get(folder,folder.tracks[0]),5);
  }
  const formerMulti=new Transpositions({shifts:{[a]:2,[old(direct.id,1)]:3}});
  assert.equal(formerMulti.get(direct,direct.tracks[0]),0);
  song.text=variants;
  const ambiguous=new Transpositions({shifts:{[a]:3,[old(direct.id,1)]:4,[c]:5}});
  for(const multi of [await loadSet(app,song),await loadSet(app,song,'single',5),await loadSet(app,list)])
    assert.equal(ambiguous.get(multi,multi.tracks[0]),0);
});

test('switching concerts follows a moved arrangement and preserves scroll only for unchanged music',async t=>{
  const {plugin,vault,song}=await fixture(t);
  const a=vault.add('Live/Setlist 1.md','[[Song#Live|Live]]');
  const b=vault.add('Live/Setlist 2.md','[[Song#Original]]\n[[Song#Live|Дуэт]]');
  const c=vault.add('Live/Setlist 3.md','[[Song#Original]]');
  await plugin.launch(a);
  find('.stc-reader').scrollTop=173;
  song.text=part('New','G')+'\n'+variants;
  await click('Сет-лист');await choose(b.path);
  assert.equal(chord(),'Am');assert.equal(title(),'Дуэт');
  assert.equal(find('.stc-counter').textContent,'2 / 2');
  assert.equal(find('.stc-reader').scrollTop,173);
  await choose('');assert.equal(chord(),'Am');
  song.text=song.text.replace('Am','Dm');
  await choose(a.path);assert.equal(chord(),'Dm');assert.equal(find('.stc-reader').scrollTop,0);
  find('.stc-reader').scrollTop=72;
  await choose(c.path);assert.equal(chord(),'C');assert.equal(find('.stc-reader').scrollTop,0);
});

test('opening a specific block never borrows the alias of a different explicit arrangement',async t=>{
  const {plugin,vault,song}=await fixture(t);
  const list=vault.add('Live/Setlist.md','[[Song#Live|Дуэт]]');
  await plugin.launch(song,'single',1);
  assert.equal(chord(),'C');assert.equal(title(),'Song');
  await click('Выйти');
  list.text+='\n[[Song#Original|Соло]]';
  await plugin.launch(song,'single',1);
  assert.equal(chord(),'C');assert.equal(title(),'Соло');
  assert.equal(find('.stc-counter').textContent,'2 / 2');
});

test('queue search combines the artist, filename, original title, arrangement, alias and displayed position',async t=>{
  const {plugin,vault}=await fixture(t,'---\nartist: Ёлки\ntitle: Звезда\n---\n'+variants);
  vault.add('Live/Next.md',chart('F'));
  const list=vault.add('Live/Setlist.md','[[Next]]\n[[Song#Live|На бис]]');
  await plugin.launch(list);await click('Сет-лист');
  for(const query of ['ЕЛКИ','Song','звезда','Live','бис','елки звезда бис','2','02']){
    type('.stc-filter',query);
    const matches=root().querySelectorAll('.stc-entry').filter(row=>!row.hidden);
    assert.deepEqual(matches.map(row=>row.querySelector('.stc-track').textContent),['На бис'],query);
  }
  find('.stc-filter').dispatchEvent({type:'keydown',key:'Enter'});
  assert.equal(chord(),'Am');assert.equal(title(),'На бис');
});

test('automatic playback skips blank and unclosed blocks while explicit selections retain warnings',async t=>{
  const {plugin,vault,song}=await fixture(t,part('Draft','')+'\n'+part('Live','Am')+'\n## Incomplete\n~~~stagecharts\nDm');
  vault.add('Live/Empty.md',chart(''));
  vault.add('Live/Unclosed.md','~~~stagecharts\nG');
  for(const set of [await loadSet(plugin.app,song),await loadSet(plugin.app,song.parent,'folder')]){
    assert.equal(set.tracks.length,1);
    assert.equal(set.tracks[0].block,1);
  }
  const list=vault.add('Live/Playlist.md','[[Song#Draft]]\n[[Song#Incomplete]]\n[[Song]]');
  await plugin.launch(list);await click('Готово');
  assert.match(find('.stc-empty-h').textContent,/пуст/);
  assert(find('.stc-edit-action'));
  await click('Скрыть управление');
  assert(!buttons().some(b=>/Редактировать|Добавить цифровку|Открыть заметку/.test(b)));
  plugin.active.edit();assert(!find('.stc-editor'));
  await press('Показать управление','Следующая песня');
  assert.match(find('.stc-empty-h').textContent,/не закрыт/);
  assert(!find('.stc-edit-action'));
  plugin.active.edit();assert(!find('.stc-editor'));
  await click('Следующая песня');assert.equal(chord(),'Am');
  assert.equal(vault.writes.length,0);
});
