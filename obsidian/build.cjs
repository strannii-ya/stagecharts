// Build with Node, with no third-party runtime or build dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const dir = path.resolve(process.argv[2] || path.join(__dirname, 'build'), 'stagecharts');
const manifest = JSON.parse(read('manifest.json'));
const js = ['fonts','appearance','palette','notation','songs','playlists','playlist-editor','parts','editor','stage','plugin'];
const core = [
  'const globalThis = {};',
  read('../score.js'),
  read('../bars.js').replaceAll('window.scrollBy(0,', 'chart.scrollBy(0,')
    .replace('tray.getBoundingClientRect().top - 12', 'chart.getBoundingClientRect().bottom - 12')
    .replace('else if (r.top < 78) chart.scrollBy(0, r.top - 78);',
      'else if (r.top < chart.getBoundingClientRect().top) chart.scrollBy(0, r.top - chart.getBoundingClientRect().top);'),
  'module.exports = globalThis;'
].join('\n');
function wrap(name,code){
  return JSON.stringify('./'+name) + ': function(module,require){\n'+code+'\n}';
}
const bundle = [
  "'use strict';",
  '// Stagecharts '+manifest.version+' · bundled offline. Only the Obsidian API is external.',
  'const stagechartsModules = {',
  [wrap('core',core), ...js.map(id => wrap(id,read(id+'.js')))].join(',\n'),
  '};',
  'const stagechartsLoaded = new Map();',
  "function localRequire(name){",
  "  if (name === 'obsidian') return require('obsidian');",
  "  if (!stagechartsLoaded.has(name)) {",
  '    const mod = {exports:{}};',
  '    stagechartsLoaded.set(name,mod);',
  '    stagechartsModules[name](mod,localRequire);',
  '  }',
  '  return stagechartsLoaded.get(name).exports;',
  '}',
  "module.exports = localRequire('./plugin');",
  ''
].join('\n');
// Scope all rules of the shared renderer and editor, including inside media queries.
// Their selectors start with .sc- or .be-; commas in :not() stay intact.
function scope(file){
  return read(file).replace(/^(\s*)(\.(?:sc|be)-[^{}]*?)\s*\{/gm, (_,space,selectors)=>{
    const list = selectors.split(/,\s*(?=\.(?:be|sc)-)(?![^()]*\))/g);
    return space+list.map(s=>'.stc-root '+s.trim()).join(', ')+' {';
  });
}
fs.mkdirSync(dir, {recursive:true});
fs.writeFileSync(path.join(dir,'main.js'),bundle);
fs.writeFileSync(path.join(dir,'manifest.json'),read('manifest.json'));
fs.writeFileSync(path.join(dir,'styles.css'),[read('stage.css'),scope('../score.css'),scope('../bars.css'),read('editor.css'),read('palette.css'),read('fonts.css'),read('playlist-editor.css')].join('\n'));
console.log('Stagecharts '+manifest.version+' — '+dir);
