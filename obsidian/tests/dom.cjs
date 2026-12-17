'use strict';
const classes = s => String(s || '').split(/\s+/).filter(Boolean);
class EventHub {
  _listeners = {};
  addEventListener(type, fn, opts={}) {
    const ls = this._listeners[type] ||= new Set();
    ls.add(fn);
    opts?.signal?.addEventListener('abort',()=>ls.delete(fn),{once:true});
  }
  removeEventListener(type, fn) { this._listeners[type]?.delete(fn); }
  dispatchEvent(e) {
    e.target ||= this;
    e.currentTarget=this;
    e.preventDefault ||= ()=>e.defaultPrevented=true;
    e.stopPropagation ||= ()=>e.stopped=true;
    this['on'+e.type]?.(e);
    for (const fn of [...(this._listeners[e.type]||[])]) fn.call(this,e);
    if (!e.stopped && e.bubbles!==false) this.parentElement?.dispatchEvent(e);
    return !e.defaultPrevented;
  }
}
class El extends EventHub {
  children=[]; parentElement=null; attrs={}; dataset={}; _txt='';
  className=''; style={setProperty(k,v){this[k]=String(v)},removeProperty(k){delete this[k]},getPropertyValue(k){return this[k] || ''}};
  classList={
    add:(...c)=>this.className=[...new Set([...classes(this.className),...c])].join(' '),
    remove:(...c)=>this.className=classes(this.className).filter(i=>!c.includes(i)).join(' '),
    contains:c=>classes(this.className).includes(c),
    toggle:(c,s)=>{s??=!this.classList.contains(c);this.classList[s?'add':'remove'](c);return s}
  };
  scrollTop=0; scrollHeight=980;clientWidth=390; clientHeight=680;
  selectionStart=0;selectionEnd=0;value='';disabled=false;hidden=false;inert=false;
  constructor(tag,doc) {super();this.tagName=tag.toUpperCase(); this.nodeName=this.tagName; this.ownerDocument=doc; this.nodeType=tag==='#text'?3:1;}
  get parentNode(){return this.parentElement}
  get isConnected(){return this===this.ownerDocument?.body || !!this.parentElement?.isConnected}
  get childNodes(){return this.children}
  get firstElementChild(){return this.children[0]||null}
  get lastElementChild(){return this.children.at(-1)||null}
  get firstChild(){return this.firstElementChild}
  get options(){return this.querySelectorAll('option')}
  get textContent(){return this._txt+this.children.map(el=>el.textContent).join('')}
  set textContent(txt){this.replaceChildren();this._txt=String(txt??'')}
  setText(s){this.textContent=s}
  empty(){this.replaceChildren()}
  addClass(...a){this.classList.add(...a)}
  removeClass(...a){this.classList.remove(...a)}
  toggleClass(c, s){this.classList.toggle(c,s)}
  hasClass(c){return this.classList.contains(c)}
  createEl(tag,opts={},cb) {
    if(typeof opts==='string')opts={cls:opts};
    const n=this.ownerDocument.createElement(tag);this.appendChild(n);
    if(opts.cls)n.className=Array.isArray(opts.cls)?opts.cls.join(' '):opts.cls;
    if(opts.text)n.textContent=opts.text; if(opts.type)n.type=opts.type;
    for(const [k,v] of Object.entries(opts.attr||{}))n.setAttribute(k,v);
    cb?.(n); return n;
  }
  createDiv(opts,cb){return this.createEl('div',opts,cb)}
  createSpan(opts,cb){return this.createEl('span',opts,cb)}
  appendChild(c){if(c.nodeType===11){this.append(...c.children);return c;}c.remove();this.children.push(c);c.parentElement=this;return c}
  append(...cs){for(const c of cs)this.appendChild(c instanceof El?c:this.ownerDocument.createTextNode(c))}
  prepend(...cs){this.append(...cs);this.children.unshift(...this.children.splice(-cs.length))}
  replaceChildren(...cs){for(const c of this.children)c.parentElement=null;this.children=[];this._txt='';this.append(...cs)}
  removeChild(n){this.children=this.children.filter(c=>c!==n);n.parentElement=null;return n}
  remove(){this.parentElement?.removeChild(this)}
  contains(n){return this===n || this.children.some(c=>c.contains(n))}
  setAttribute(k,v){this.attrs[k]=String(v); if(k==='class')this.className=String(v); if(k.startsWith('data-'))this.dataset[k.slice(5)]=String(v)}
  setAttr(k,v){this.setAttribute(k,v)}
  getAttribute(k){return k==='class'?this.className||null:this.attrs[k]??null}
  hasAttribute(k){return this.getAttribute(k)!==null}
  removeAttribute(k){delete this.attrs[k]}
  toggleAttribute(k,s=!this.hasAttribute(k)){if(s)this.setAttribute(k,'');else this.removeAttribute(k)}
  focus(){this.ownerDocument.activeElement=this}
  blur(){if(this.ownerDocument.activeElement===this)this.ownerDocument.activeElement=this.ownerDocument.body}
  click(){if(!this.disabled)this.dispatchEvent({type:'click',button:0})}
  scrollTo(...args){this.scrollTop=args[0]?.top??args[1]??0}
  scrollBy(...args){this.scrollTop+=args[0]?.top??args[1]??0}
  scrollIntoView(){}
  getBoundingClientRect(){return {height:this.clientHeight,width:this.clientWidth,left:0,right:this.clientWidth,top:100,bottom:170}}
  setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}
  setRangeText(txt,a,b){this.value=this.value.slice(0,a)+txt+this.value.slice(b);this.setSelectionRange(a+txt.length,a+txt.length)}
  matches(selector) {
    return selector.split(',').some(p=>{
      const t=p.trim().split(/\s+/);let q=t.pop();
      const tag=q.match(/^[\w-]+/);
      if(tag&&tag[0].toUpperCase()!==this.tagName)return false;
      for(const [,c] of q.matchAll(/\.([\w-]+)/g))if(!this.classList.contains(c))return false;
      for(const [,k,v] of q.matchAll(/\[([\w-]+)(?:=['"]?([^"'\]]+)['"]?)?\]/g)) {
        if(!this.hasAttribute(k) || (v!==undefined&&this.getAttribute(k)!==v))return false;
      }
      return !t.length || !!this.parentElement?.closest(t.join(' '));
    });
  }
  closest(s){return this.matches(s)?this:this.parentElement?.closest(s)||null}
  *walk(){for(const c of this.children){yield c;yield* c.walk()}}
  querySelectorAll(s){return [...this.walk()].filter(c=>c.matches(s))}
  querySelector(s){for(const c of this.walk())if(c.matches(s))return c;return null}
}
class Doc extends EventHub {
  constructor(){super();this.body=new El('body',this);this.activeElement=this.body;this.documentElement=new El('html',this);this.documentElement.appendChild(this.body);this.visibilityState='visible';this.hidden=false}
  createElement(tag){return new El(tag,this)}
  createElementNS(ns,tag){return this.createElement(tag)}
  createTextNode(s){const t=this.createElement('#text');t.textContent=s;return t}
  createDocumentFragment(){const t=this.createElement('#fragment');t.nodeType=11;return t}
  querySelector(...a){return this.documentElement.querySelector(...a)}
  querySelectorAll(...a){return this.documentElement.querySelectorAll(...a)}
}
const document = new Doc();
const frame = cb=>setTimeout(()=>cb(performance.now()),0);
const window = Object.assign(new EventHub(),{document,innerWidth:393,innerHeight:852,requestAnimationFrame:frame,cancelAnimationFrame:clearTimeout,HTMLElement:El,Element:El,matchMedia:()=>({matches:false}),navigator:global.navigator,setTimeout,clearTimeout});
document.defaultView=window;
Object.assign(global,{document,window,activeDocument:document,activeWindow:window,requestAnimationFrame:frame,cancelAnimationFrame:clearTimeout,HTMLElement:El,HTMLInputElement:El,Element:El,Node:El,matchMedia:window.matchMedia});
module.exports={document,window,El,EventHub};
