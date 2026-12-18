'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadPlugin,document,click}=require('./host.cjs');

test('the README set plays both Breakwater arrangements and both Neon Ferry endings in order',async t=>{
  const plugin=loadPlugin(process.env.PLUGIN_DIR,'en');
  t.after(()=>{plugin.unload();document.body.replaceChildren();});
  const {vault,workspace}=plugin.app;
  const example=name=>vault.add('Examples/'+name,fs.readFileSync(path.join(__dirname,'../../docs/examples',name),'utf8'));
  example('Breakwater.md');
  example('Neon-Ferry.md');
  workspace.show(example('Harbor-Set.md'));
  await plugin.onload();
  await plugin.runCommand('open');

  const stage=plugin.active;
  const all=(selector,root=stage.contentEl)=>root.querySelectorAll(selector);
  const text=(selector,root)=>all(selector,root).map(el=>el.textContent);
  const song=(title,arrangement,key,written)=>{
    assert.deepEqual(text('.stc-song'),[title]);
    assert.deepEqual(text('.stc-artist'),['The Last Platforms']);
    assert.equal(stage.block.label,arrangement);
    assert.equal(stage.block.key,key);
    assert.equal(all('.sc-bar').length,written);
  };
  song('Breakwater','Full band','G',19);
  assert.deepEqual(text('.sc-chain .sc-title'),['Verse','Chorus']);
  assert.deepEqual(text('.sc-chain .sc-repeat'),['×1']);
  await click('Next song');
  song('Neon Ferry','Main','Em',30);
  assert.deepEqual(text('.sc-chain .sc-title'),['Verse 2','Pre-Chorus','Chorus']);
  assert.deepEqual(text('.sc-cue'),['Half-time','Break','Cut']);
  assert.deepEqual(text('.sc-volta .sc-number'),['1.','2.']);
  assert.deepEqual(text('.sc-start .sc-chord'),['Emadd9','Em']);
  assert.deepEqual(text('.sc-end .sc-chord'),['D/F♯','B7']);
  await click('Next song');
  song('Acoustic encore','Acoustic','D',15);
  assert.equal(stage.track.song.file.name,'Breakwater.md');

  await click('Key and appearance');
  await click('Expand');
  await click('Done');
  let total=0;
  function played(form,bars){
    assert.equal(all('.sc-chain,.sc-volta,.sc-start,.sc-end').length,0);
    assert.deepEqual(text('.sc-title'),form);
    assert.deepEqual(all('.sc-part').map(p=>all('.sc-bar',p).length),bars);
    total+=all('.sc-bar').length;
  }
  played(['Verse','Chorus','Outro'],[8,8,3]);
  await click('Previous song');
  played(['Intro','Verse','Pre-Chorus','Chorus','Verse 2','Pre-Chorus','Chorus','Bridge','Chorus','Outro'],
    [8,8,4,8,8,4,8,4,16,4]);
  for(const verse of [all('.sc-part')[1],all('.sc-part')[4]]){
    assert.deepEqual(text('.sc-chord',verse),['Em','G/D','Cmaj7','B7','Em','G/D','Am7','D']);
  }
  await click('Previous song');
  played(['Intro','Verse','Chorus','Verse','Chorus','Outro'],[4,8,8,4,8,3]);
  assert.equal(total,126);
  assert.equal(vault.writes.length,0);
});

test('the paste-ready README examples resolve the same endings, keys and setlist links',()=>{
  const {parseNote}=require('../notation.js');
  require('../../score.js');
  const read=file=>fs.readFileSync(path.join(__dirname,'../..',file),'utf8').trim();
  const markdown=read('README.md');
  const blocks=[...markdown.matchAll(/^(`{3,4})(text|markdown)\n([\s\S]*?)^\1$/gm)];
  const examples=blocks.filter(m=>m[2]==='markdown').map(m=>m[3].trim());
  const [short,list,arrangements]=examples;
  const [chart]=parseNote(short).blocks;
  assert.equal(chart.key,'Em');
  assert.equal(globalThis.Score.expand(chart.source).length,36);
  assert.equal(list,read('docs/examples/Harbor-Set.md'));
  assert.deepEqual(parseNote(arrangements).blocks.map(b=>[b.heading,b.key]),[['Full band','G'],['Acoustic','D']]);
  for(const [, ,type,source] of blocks){
    if(type==='text') assert.deepEqual(globalThis.Score.warnings(source),[]);
  }
  assert.deepEqual(globalThis.Score.expand('|: C | 1,2: G :| x3 3: F'),['C','G','C','G','C','F']);
});
