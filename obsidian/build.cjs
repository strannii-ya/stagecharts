// Build with Node, with no third-party runtime or build dependencies.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const emitRoot = process.argv[2] === '--root';
const out = emitRoot ? undefined : process.argv[2];
const dir = path.resolve(out || path.join(__dirname, 'build'), 'stagecharts');
const manifestText=read('../manifest.json');
const manifest = JSON.parse(manifestText);
const license = read('../LICENSE').trimEnd();
const js = ['i18n','fonts','appearance','palette','notation','songs','transposition','playlists','playlist-editor','parts','editor','stage','plugin'];
const core = [
  "const globalThis = {stagechartsTranslate:require('./i18n').t};",
  read('../score.js'),
  read('../bars.js'),
  'module.exports = globalThis;'
].join('\n');
function wrap(name,code){
  return JSON.stringify('./'+name) + ': function(module,require){\n'+code+'\n}';
}
const bundle = [
  '/*!\n'+license+'\n*/',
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
fs.writeFileSync(path.join(dir,'manifest.json'),manifestText);
fs.writeFileSync(path.join(dir,'styles.css'),[read('stage.css'),scope('../score.css'),scope('../bars.css'),read('editor.css'),read('palette.css'),read('fonts.css'),read('playlist-editor.css')].join('\n'));
// Obsidian checks the files at the repository root against the release assets.
if (emitRoot) {
  for (const name of ['main.js', 'styles.css']) {
    fs.copyFileSync(path.join(dir, name), path.resolve(__dirname, '..', name));
  }
}
console.log('Stagecharts '+manifest.version+' — '+dir);
