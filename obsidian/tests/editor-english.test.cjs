'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,notices,click,btn}=require('./host.cjs');

const note=source=>'---\nkey: Em\n---\n~~~stagecharts\n'+source+'\n~~~\n';
const press=async(...steps)=>{for(const step of steps) await click(step);};

async function edit(t,source){
  const plugin=loadPlugin(process.env.PLUGIN_DIR,'en');
  const {vault,workspace}=plugin.app;
  const file=vault.add('Neon Ferry.md',note(source));
  workspace.show(file);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  await plugin.runCommand('edit');
  return {file,vault,get:selector=>plugin.active.contentEl.querySelector(selector)};
}

test('English editor controls preserve Russian headings and cues on disk',async t=>{
  const source='[Куплет] x2 тише\nEm | G\n!Стоп!';
  const {file,get}=await edit(t,source);
  assert.equal(get('.stce-tabs').getAttribute('aria-label'),'Editing mode');
  assert.equal(get('.stce-picker').title,'Original key');
  assert.deepEqual(get('.stce-picker').querySelectorAll('optgroup').map(g=>g.label),['Major','Minor']);
  await click('Text');
  assert.equal(get('textarea').getAttribute('aria-label'),'Chart text');
  assert.match(get('textarea').placeholder,/\[Verse\]/);
  assert.equal(get('textarea').value,source);
  await press('Bars','Form','Edit section 1 · Куплет');
  assert.equal(get('.stc-parts .stc-filter').value,'Куплет');
  assert.equal(get('.stc-part-times').getAttribute('aria-label'),'Section passes');
  await press('Copy section','Done','Undo','Redo','Save');
  assert.equal(file.text,note(source+'\n'+source.replace('[Куплет]','[Куплет 2]')));
});

test('English cue actions and discard prompt leave the original intact',async t=>{
  const source='[Intro]\nAm | G\n!Wait!';
  const {file,get,vault}=await edit(t,source);
  await click(get('.be-chart .sc-cue'));
  assert.equal(get('.stc-parts').getAttribute('aria-label'),'Cue');
  assert.equal(get('.stc-filter').placeholder,'Cue text');
  await press('Delete cue','Close editor');
  assert.equal(get('.stce-dialog').getAttribute('aria-label'),'Discard changes?');
  await press('Keep editing','Close editor','Discard');
  assert.equal(file.text,note(source));
  assert.equal(vault.writes.length,0);
});

test('English Form identifies chained returns, inherited passes and changed bar repeats',async t=>{
  const source='[Intro]\nC\n[Verse] x2\nD\n[Bridge]\n% | G\n[Verse] -> [Intro]';
  const {get,vault}=await edit(t,source);
  await click('Form');
  assert.ok(btn('Split · Verse and Intro'));
  assert.ok(btn('Move up · 4 · Verse → Intro'));
  await click('Edit section 4 · Verse');
  assert.match(get('.stc-part-inherit').textContent,/Match section 2 · ×2/);
  await press('Cancel','Form','Edit section 2 · Verse','Delete section');
  assert.equal(get('.stc-parts').getAttribute('aria-label'),'Delete section?');
  assert.match(get('.stc-parts').textContent,/“Verse” will lose its chords/);
  assert.match(get('.stc-parts').textContent,/“Bridge”.*“D” to “C”/);
  await press('Delete','Cancel','Save');
  assert.equal(vault.writes.length,0);
});

test('adding a heading to an untitled chart validates the English form and saves only the entered name',async t=>{
  const {get,file}=await edit(t,'Em | D');
  await press('Form','Apply');
  assert.equal(get('.stc-part-error').textContent,'Enter a section name.');
  get('.stc-part-field input').value='Opening';
  await press('Apply','Save');
  assert.equal(file.text,note('[Opening]\nEm | D'));
});

test('removing the final bar of a section asks about the new repeat in English',async t=>{
  const {get,file}=await edit(t,'[A]\nC\n[A]\nG');
  await click('Text');
  const text=get('textarea');
  text.value='[A]\nC\n[A]';
  text.dispatchEvent({type:'input'});
  await click('Save');
  assert.match(get('.stce-dialog').textContent,/Section 2 “A” now repeats the chords from section 1 “A”/);
  await click('Save with repeat');
  assert.equal(file.text,note(text.value));
});
