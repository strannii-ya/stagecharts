'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {document,window,El,EventHub}=require('./dom.cjs');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const notices=[],modals=[];
class Notice { constructor(text){this.text=text;notices.push(text); if(process.env.DEBUG_QA)console.log('notice',text)}hide(){} }
class Scope {
  listeners=[];
  register(modifiers,key,fn){const ref={modifiers,key,fn};this.listeners.push(ref);return ref}
  unregister(ref){this.listeners=this.listeners.filter(k=>k!==ref)}
  key(key,event={}){let seen=false;for(const ref of this.listeners)if(ref.key===key){seen=true;ref.fn({key,preventDefault(){},stopPropagation(){},target:document.activeElement,...event})}return seen}
}
class Modal {
  // Obsidian owns this getter. A plug-in must not assign to it.
  get doc(){return this.containerEl.ownerDocument}
  scope = new Scope();
  constructor(app){
    this.app=app;
    this.containerEl=document.createElement('div');this.containerEl.className='modal-container';
    this.bgEl=this.containerEl.createDiv('modal-bg');this.modalEl=this.containerEl.createDiv('modal');
    this.titleEl=this.modalEl.createDiv('modal-title');this.contentEl=this.modalEl.createDiv('modal-content');
  }
  setTitle(title){this.titleEl.textContent=title;return this}
  open(){modals.push(this);document.body.append(this.containerEl);this.onOpen?.()}
  close(){if(!modals.includes(this))return;this.onClose?.();this.containerEl.remove();modals.splice(modals.indexOf(this),1)}
}
class Component {
  cleanups=[];
  register(cb){this.cleanups.push(cb)}
  registerEvent(ref){this.register(()=>ref?.off?.())}
  registerDomEvent(el,...a){el.addEventListener(...a);this.register(()=>el.removeEventListener(...a))}
  registerInterval(id){this.register(()=>clearInterval(id))}
  unload(){this.onunload?.();this.cleanups.reverse().forEach(fn=>fn())}
}
class Plugin extends Component {
  commands={};ribbons=[];fences={};processors=[];saved=[];
  constructor(app,manifest){super();this.app=app;this.manifest=manifest}
  addCommand(c){this.commands[c.id]=c;return c}
  addRibbonIcon(icon,title,cb){const ribbon={icon,title,cb};this.ribbons.push(ribbon);return document.createElement('button')}
  registerMarkdownCodeBlockProcessor(id,fn){this.fences[id]=fn}
  registerMarkdownPostProcessor(fn){this.processors.push(fn)}
  addSettingTab(tab){this.tab=tab}
  async saveData(data){this.saved.push(JSON.parse(JSON.stringify(data)))}
  async loadData(){return this.saved.at(-1)||null}
  async runCommand(id){
    const c=this.commands[id],view=this.app.workspace.activeLeaf?.view;
    if(!c)throw Error('missing command: '+id);
    if(c.callback)await c.callback();
    else if(c.checkCallback)await c.checkCallback(false);
    else if(c.editorCallback)await c.editorCallback(view.editor,view);
    else if(c.editorCheckCallback)await c.editorCheckCallback(false,view.editor,view);
    else throw Error('No callback '+id);
    await tick();
  }
}
class PluginSettingTab extends Component {constructor(app,plugin){super();this.app=app;this.plugin=plugin;this.containerEl=document.createElement('div')}}
class TAbstractFile {constructor(p,parent){this.path=p;this.name=p.split('/').at(-1);if(parent){this.parent=parent;parent.children.push(this)}}}
class TFile extends TAbstractFile {
  constructor(p,parent,txt){super(p,parent);this.basename=path.basename(p,path.extname(p));this.extension=path.extname(p).slice(1);this.stat={size:Buffer.byteLength(txt),mtime:1};this.text=txt}
}
class TFolder extends TAbstractFile {children=[];isRoot(){return this.path==='/'}}
class Events extends EventHub {
  on(name,cb){this.addEventListener(name,cb);return {off:()=>this.removeEventListener(name,cb)}}
  trigger(name,...args){for(const cb of this._listeners[name]||[])cb(...args)}
}
class Vault extends Events {
  root=new TFolder('/');files=new Map([['/',this.root]]);byName=new Map();writes=[];
  ensure(p){
    if(p==='.'||p==='')return this.root;
    if(this.files.has(p))return this.files.get(p);
    const folder=new TFolder(p,this.ensure(path.dirname(p)));this.files.set(p,folder);return folder;
  }
  add(p,txt){
    const f=new TFile(p,this.ensure(path.dirname(p)),txt);
    this.files.set(p,f);
    if(!this.byName.has(f.name)) this.byName.set(f.name,p);
    return f;
  }
  getRoot(){return this.root}
  getAbstractFileByPath(p){return this.files.get(p)||null}
  getFileByPath(p){const f=this.files.get(p);return f instanceof TFile?f:null}
  getMarkdownFiles(){return [...this.files.values()].filter(f=>f.extension==='md')}
  async read(file){if(!file||!this.files.has(file.path))throw Error('missing file');return file.text}
  async cachedRead(file){return this.read(file)}
  async process(file,fn){const prev=file.text,next=fn(prev);if(typeof next!=='string')throw Error('Vault.process expected string');this.writes.push({p:file.path,prev,next});file.text=next;file.stat.mtime++;this.trigger('modify',file);return next}
}
class Editor {
  constructor(buffer,line=0){this.buffer=buffer;this.cursor={line,ch:0};this.transactions=[]}
  getValue(){return this.buffer}
  getCursor(){return this.cursor}
  offsetToPos(offset){const lines=this.buffer.slice(0,offset).split('\n');return {line:lines.length-1,ch:lines.at(-1).length}}
  posToOffset({line,ch}){return this.buffer.split('\n').slice(0,line).reduce((s,l)=>s+l.length+1,0)+ch}
  replaceRange(insert,a,b){this.transactions.push({insert,a,b});this.buffer=this.buffer.slice(0,this.posToOffset(a))+insert+this.buffer.slice(this.posToOffset(b))}
}
class MarkdownView {
  constructor(file,mode,line){this.file=file;this.mode=mode;this.editor=new Editor(file.text,line)}
  getMode(){return this.mode}
}
class Workspace extends Events {
  leaves=[];
  show(file,mode='preview',line=0){const view=new MarkdownView(file,mode,line);this.activeLeaf={view};this.leaves.push(this.activeLeaf);this.activeEditor=mode==='source'?view:null;return view}
  getActiveFile(){return this.activeLeaf?.view.file}
  getActiveViewOfType(t){return this.activeLeaf?.view instanceof t?this.activeLeaf.view:null}
  getLeavesOfType(type){return type==='markdown'?this.leaves:[]}
  getLeaf(){return {openFile:async(f)=>this.show(f)}}
  onLayoutReady(cb){cb()}
}
class App {
  vault=new Vault();workspace=new Workspace();scope=new Scope();
  metadataCache={getFirstLinkpathDest:(p,source)=>{
    const target=p.endsWith('.md')?p:p+'.md';
    return this.vault.getFileByPath(path.join(path.dirname(source),target)) || this.vault.getFileByPath(target) || this.vault.getFileByPath(this.vault.byName.get(target));
  },getFileCache:f=>({})};
}
class MarkdownRenderChild extends Component {constructor(el){super();this.containerEl=el}}
const obsidian={Plugin,Modal,Notice,Scope,MarkdownRenderChild,MarkdownView,PluginSettingTab,Component,TFile,TFolder,Platform:{isMobile:true,isIosApp:true,isDesktop:false},setIcon:(el,icon)=>el.dataset.icon=icon,setTooltip:(el,t)=>el.title=t,normalizePath:s=>path.normalize(s)};
obsidian.getLanguage=()=>'ru';
function loadPlugin(customDir,language='ru'){
  const dir=customDir||path.resolve(__dirname,'../build/stagecharts');
  const source=fs.readFileSync(path.join(dir,'main.js'),'utf8');
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
  const mod={exports:{}};
  const api={...obsidian,...(typeof language==='string'?{getLanguage:()=>language}:language)};
  new Function('module','require','exports',source)(mod,id=>{
    if(id!=='obsidian')throw new Error('Unexpected dependency '+id);
    return api;
  },mod.exports);
  const PluginClass=mod.exports.default||mod.exports;
  return new PluginClass(new App(),manifest);
}
function shown(n){for(let e=n;e;e=e.parentElement)if(e.hidden||e.inert)return false;return n.isConnected}
function buttons(root=modals.at(-1)?.contentEl||document.body){
  return root.querySelectorAll('button').filter(shown).map(b=>[b.getAttribute('aria-label')||b.title||b.textContent,b.className,b.disabled?'disabled':''].filter(Boolean).join(' / '));
}
function btn(label,root=modals.at(-1)?.contentEl||document.body){
  const match=s=>s&&(label instanceof RegExp?label.test(s):label===s);
  const b=root.querySelectorAll('button').filter(shown).find(b=>[b.textContent,b.title,b.getAttribute('aria-label')].some(match));
  if(!b)throw Error('button '+label+' missing among '+JSON.stringify(buttons(root)));
  return b;
}
async function click(label,root){const b=label instanceof El?label:btn(label,root);if(b.disabled||!shown(b))throw Error('disabled or hidden button '+label);b.click();await tick();await tick();}
module.exports={loadPlugin,notices,modals,obsidian,window,document,btn,click,tick,buttons,shown};
module.exports.App=App;
