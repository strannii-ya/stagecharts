'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadPlugin,document,click,notices}=require('./host.cjs');
const chart=source=>'~~~stagecharts\n'+source+'\n~~~';

async function edit(t,source) {
  const plugin=loadPlugin(process.env.PLUGIN_DIR,'en');
  const {vault,workspace}=plugin.app;
  const file=vault.add('Demo.md',chart(source));
  workspace.show(file);
  t.after(()=>{plugin.unload();document.body.replaceChildren();notices.length=0;});
  await plugin.onload();
  await plugin.runCommand('edit');
  const get=selector=>plugin.active.contentEl.querySelector(selector);
  const press=async(...steps)=>{
    for (const step of steps) {
      const action=typeof step==='number'
        ? plugin.active.contentEl.querySelectorAll('.be-chart .sc-notes')[step] : step;
      await click(action);
    }
  };
  return {file,get,press,vault};
}

test('English bar editor adds a chain and a cue without translating the original chart',async t=>{
  const original='[Куплет]\nEm | G\n!Вместе!';
  const {file,get,press,vault}=await edit(t,original);
  assert.equal(get('.be-tray').getAttribute('aria-label'),'Bar editor');
  assert.equal(get('.be-tray .be-sub').textContent,'New row at the end of “Куплет”');
  assert.equal(get('.be-append-slot').getAttribute('aria-label'),'Add bar at end');
  await press('+ Section');
  assert.equal(get('.be-prompt-target').textContent,'New section');
  assert.equal(get('.be-input').placeholder,'Section name');
  assert.deepEqual(get('.be-options').querySelectorAll('button').map(b=>b.textContent),
    ['Intro','Verse','Pre-Chorus','Chorus','Bridge','Outro']);
  await press('Verse','→ Next section','Pre-Chorus','→ Next section','Chorus','No chords','+ Cue');
  assert.equal(get('.be-input').getAttribute('aria-label'),'Cue');
  get('.be-input').value='Bass in';
  await press('Add','Save');
  assert.equal(file.text,chart(original+'\n\n[Verse] -> [Pre-Chorus] -> [Chorus]\n!Bass in!'));
  assert.equal(vault.writes.length,1);
});

test('English plus and arrow controls keep the new bar and its selection together',async t=>{
  const {file,get,press}=await edit(t,'[Verse]\nEm | G');
  await click('Add bar at end',get('.be-tray'));
  assert.equal(get('.be-input').getAttribute('aria-label'),'Chords in this bar');
  await press('Bar');
  assert.match(get('.be-error').textContent,/Enter a chord/);
  await click('C',get('.be-keys'));
  await press('Bar','Move bar left');
  assert.equal(get('.be-move-caption').textContent,'Bar 2 · C');
  await press('Move bar right','Chords','Add bar after');
  await click('F',get('.be-keys'));
  await press('♯','m','Done','Save');
  assert.equal(file.text,chart('[Verse]\nEm | G\nC | F#m'));
});

test('English bar editor labels pending repeats, first and second endings, and unsafe changes',async t=>{
  const {file,get,press,vault}=await edit(t,'A | C | D | E');
  await press(1,'Repeat',2,'Save');
  assert.match(get('.be-error').textContent,/Set repeat.*Cancel/);
  assert.equal(vault.writes.length,0);
  await press('Set repeat',1,'Repeat',2,'More passes','Fewer passes','Update');
  await press(2,'Bar','1st ending',3,'Bar','2nd ending');
  await press(1,'Repeat',2,'Remove');
  assert.match(get('.be-error').textContent,/alternate endings.*Text mode/);
  await press('Cancel','Save');
  assert.equal(file.text,chart('A |: C | 1: D :| 2: E'));
});

test('English move and delete warnings preserve a user-written cue',async t=>{
  const src='[Intro]\nC !Стоп!\n[Chorus]\nD | F';
  const {file,get,press,vault}=await edit(t,src);
  await press(0,'Bar','Move bar right');
  assert.match(get('.be-error').textContent,/swap bars 1 and 2 across two sections/);
  await press('Cancel','Delete');
  assert.match(get('.be-error').textContent,/remove the cue “!Стоп!”/);
  await press('Cancel','Done','Save');
  assert.equal(file.text,chart(src));
  assert.equal(vault.writes.length,0);
});
