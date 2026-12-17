/* A chart keeps source offsets, independent of screen width. No HTML from a chart is interpreted. */
(() => {
  'use strict';
  const count = v => Math.min(99, Math.max(1, Number(v) || 1));
  const names = {C:0,D:2,E:4,F:5,G:7,A:9,B:11,H:11};
  const flats = 'C Db D Eb E F Gb G Ab A Bb B'.split(' ');
  const sharps = 'C C# D D# E F F# G G# A A# B'.split(' ');
  const majors = 'C Db D Eb E F F# G Ab A Bb B'.split(' ');
  const minors = 'C C# D Eb E F F# G G# A Bb B'.split(' ');
  const letters = 'CDEFGAB';
  const pc = n => ((n % 12) + 12) % 12;
  const pitchOf = (name, accidental) => names[name] + (/[#♯]/.test(accidental) ? 1 : /[b♭]/.test(accidental) ? -1 : 0);
  function normalizeKey(value) {
    if (typeof value !== 'string') return '';
    const m = value.trim().match(/^([a-h])([#♯b♭]?)\s*(m|maj(?:or)?|min(?:or)?|минор|мажор)?$/i);
    if (!m) return '';
    const minor = m[3] && m[3] !== 'M' && /^(m|min(?:or)?|минор)$/i.test(m[3]);
    return m[1].toUpperCase().replace('H','B') + m[2].replace('♭','b').replace('♯','#') + (minor?'m':'');
  }
  function transposeKey(value, semitones=0) {
    const key=normalizeKey(value), n=Math.trunc(semitones)||0;
    if (!key || !pc(n)) return key;
    const minor=key.endsWith('m');
    const pitch=pc(pitchOf(key[0],key[1]||'')+n);
    let tonic=(minor?minors:majors)[pitch];
    if (!minor && pitch===6 && key.includes('b')) tonic='Gb';
    if (minor && pitch===3 && key.includes('#')) tonic='D#';
    return tonic+(minor?'m':'');
  }
  // Match each root and slash bass to the same scale degree in the destination key.
  function spelling(value,n) {
    const from=normalizeKey(value);
    if (!from || !pc(n)) return null;
    const to=transposeKey(from,n);
    const steps=letters.indexOf(to[0])-letters.indexOf(from[0]);
    return (letter,pitch)=>{
      const name=letters[(letters.indexOf(letter==='H'?'B':letter)+steps+7)%7];
      const acc=pc(pitch-names[name]);
      if (acc===0 || acc===1 || acc===11) return name+(acc===1?'#':acc===11?'b':'');
      return (to.includes('b') || /^(F|Cm|Fm|Gm|Dm)$/.test(to)?flats:sharps)[pitch];
    };
  }
  const chordRE = /^([A-H])([#b♭♯]?)((?:(?:maj|min|dim|aug|sus|add|omit|alt|no|m|M|dom|Δ|ø|°|o|[-+0-9#b♭♯(),.>^*–!~°])|\/\d+)*)(?:\/([A-H])([#b♭♯]?))?([>^*!.~,]*)$/;
  const special = /^(?:%|𝄎|N\.?C\.?|n\.?c\.?|\/+|[-–—…]+|[.·•>^*]+|\(?\d{1,2}\/\d{1,2}\)?|𝄌|𝄋|𝄐|D\.[CS]\.|Fine|Coda|Segno)$/;
  const chord = s => s.length < 96 && chordRE.exec(s);
  const isMusic = s => special.test(s) || chord(s);
  const playLimit = 4096;
  function move(s, n, spell) {
    const m = chord(s);
    if (!m || !n || n % 12 === 0) return s;
    const note = (letter, accidental) => {
      const pitch = pc(pitchOf(letter,accidental)+n);
      if (spell) return spell(letter,pitch);
      const table = /[b♭]/.test(accidental) || (!accidental && n < 0) ? flats : sharps;
      return table[pitch];
    };
    return note(m[1], m[2]) + m[3] + (m[4] ? '/' + note(m[4], m[5]) : '') + m[6];
  }
  const shifted = (s,n,spell) => s.replace(/\S+/g, token => move(token, n, spell));
  const barData = ({start,end,text}) => ({start,end,text});
  const newGroup = (times=1) => ({main:[],alts:[],times});
  const maxDepth = 40;
  function heading(title, rest) {
    const parts = title.split(/\s*·\s*/);
    const name = parts.shift().trim();
    const suffix = [...parts,rest].filter(Boolean).join(' · ').trim();
    const repeat = suffix.match(/^(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s.,])/i);
    const cue = repeat ? suffix.slice(repeat[0].length).replace(/^[\s·,]+/,'') : suffix;
    return {name,cue,times:repeat ? count(repeat[1]||repeat[2]) : 1,ops:[],items:[]};
  }
  // Line endings affect layout and implicit xN limits, never the meaning of explicit repeat signs.
  function parse(source) {
    const sections = [], bars = [];
    let sec, line = 0, pos = 0, brace = null;
    const fenced = /^[ \t]*\x60{3,}\s*chords?\s*$/im.test(source);
    let active = !fenced, yaml = !fenced && /^(?:\uFEFF)?---\s*[\r\n]/.test(source);
    for (const raw of source.split('\n')) {
      const offset=pos;
      pos += raw.length+1;
      line++;
      let s = raw.trim();
      if (yaml) { if (line > 1 && /^(?:---|\.\.\.)$/.test(s)) yaml=false; continue; }
      if (/^\x60{3,}/.test(s)) {active=/^\x60{3,}\s*chords?\s*$/i.test(s); continue;}
      if (!active || !s) continue;
      const forceNote = /(?:^|\s)%t$/i.test(s);
      s = s.replace(/(?:^|\s)%[ct]$/i,'').trimEnd();
      if (!s) continue;
      const header = s.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (header && !forceNote) {
        sec=heading(header[1],header[2]);
        sections.push(sec);
        brace=null;
        continue;
      }
      if (!sec) { sec=heading('',''); sections.push(sec); }
      const ops = [];
      const cue = (text) => ({type:'note',text,line});
      const add = item => {ops.push(item); sec.items.push(item);};
      const lineStart = offset+raw.indexOf(s);
      const first = s.replace(/^(?:(?:[|:{}\s]+)|(?:\d+(?:,\d+)*:))+/, '').split(/[\s|:]/)[0];
      if (forceNote || (!isMusic(first) && !/^[|:{}]/.test(s))) {
        const note=cue(s);sec.items.push(note);sec.ops.push(note);continue;
      }
      const verbal = s.match(/\s+(?:(?:в|во)\s+)?(первый|второй|третий)\s+раз[.!]?$/i);
      if (verbal) {
        ops.push({type:'ending',passes:[1+['первый','второй','третий'].indexOf(verbal[1].toLowerCase())]});
        s=s.slice(0,verbal.index);
      }
      const repeat = s.match(/(?:^|\s)(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])\s*$/i);
      let times=1;
      if (repeat) { times=count(repeat[1]||repeat[2]); s=s.slice(0,repeat.index).trimEnd(); }
      const grouped = /\}\s*$/.test(s);
      if (grouped) {brace ??= sec.ops.length; s=s.replace(/\}\s*$/, '').trimEnd();}
      const explicitEnd = /:\|\s*$/.test(s);
      let p=0;
      const pushContent = (a,b) => {
        const piece=s.slice(a,b);
        const content=piece.trim();
        if (!content) return;
        const start=lineStart+a+piece.indexOf(content);
        const tokens=content.matchAll(/\S+/g);
        let len=0;
        for (const part of tokens) {
          if (!isMusic(part[0])) break;
          len=part.index+part[0].length;
        }
        if (!len) {add(cue(content));return;}
        const item={type:'bar',line,start,end:start+len,text:content.slice(0,len),cue:content.slice(len).trim()};
        bars.push(item);add(item);
      };
      // Capture adjacent bars too, e.g. A|:B|C:|D. A count following :| belongs to that group.
      const split = /\|:|:\|(?:\s*(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s|]))?|\|\||\||(?:^|(?<=[|\s]))(\d{1,2}(?:,\d{1,2})*):/gi;
      for (const m of s.matchAll(split)) {
        pushContent(p,m.index);
        p=m.index+m[0].length;
        if (m[0]==='|:') ops.push({type:'open'});
        if (m[0].startsWith(':|')) ops.push({type:'close',times:count(m[1]||m[2]||(explicitEnd && p===s.length && repeat ? times : 2))});
        if (m[3]) ops.push({type:'ending',passes:m[3].split(',').map(count)});
        if (m[0]==='||') ops.push({type:'double'});
      }
      pushContent(p,s.length);
      if (times>1 && !explicitEnd) {
        const index=grouped && brace!==null ? brace : sec.ops.length;
        sec.ops.splice(index,0,{type:'open'});
        ops.push({type:'close',times});
      }
      sec.ops.push(...ops,{type:'eol'});
      if (!grouped || times>1) brace=null;
    }
    const defs = new Map();
    const key=s=>s.trim().toLowerCase().replace(/ё/g,'е');
    for (const part of sections) {
      if (part.items.some(it=>it.type==='bar')) {
        part.root=compile(part);
        if (part.name) {
          defs.set(key(part.name),part);
          const base=key(part.name).replace(/\s+\d+$/,'');
          if (!defs.has(base)) defs.set(base,part);
        }
      } else {
        const alias=part.cue.match(/^как\s+([^,·!]+)/i);
        const ref=key(alias?alias[1]:part.name);
        part.ref=defs.get(ref)||defs.get(ref.replace(/\s+\d+$/,''));
      }
    }
    return {sections,bars};
  }
  // Construct a nested repeat tree. The first volta is inside :|, later alternatives follow it.
  function compile(sec) {
    const root=newGroup(sec.times),stack=[root];
    let pending=null, afterAlt=null;
    const top=()=>stack[stack.length-1];
    const lane=()=>afterAlt || top().alts.at(-1)?.items || top().main;
    for (const op of sec.ops) {
      if (op.type==='eol') {afterAlt=null;continue;}
      if (op.type==='ending') {
        const owner=pending || top();
        const alt={passes:op.passes,items:[]};
        owner.alts.push(alt);
        owner.times=Math.max(owner.times,2,...op.passes.slice(0,99));
        if (pending) afterAlt=alt.items;
        continue;
      }
      if (op.type==='double') {afterAlt=null;pending=null; continue;}
      if (!afterAlt) pending=null;
      if (op.type==='open') {
        if (stack.length>=maxDepth) continue;
        const g=newGroup(2);
        lane().push(g);stack.push(g);afterAlt=null;
      } else if (op.type==='close') {
        let g;
        if (stack.length>1) g=stack.pop();
        else if (root.alts.length) g=root;
        else {
          g=newGroup();g.main=root.main;root.main=[g];
        }
        g.times=Math.max(op.times,...g.alts.flatMap(a=>a.passes).slice(0,99));
        if (g.alts.length) pending=g;
        afterAlt=null;
      } else lane().push(op);
    }
    // Annotate source bars for compact display without changing their offsets.
    const mark = (g,main) => {
      const walk = list => list.flatMap(x=>x.type==='bar'?[x]:x.main?mark(x,false):[]);
      const body=walk(g.main);
      const endings=g.alts.map(a=>{
        const rows=walk(a.items);
        rows.forEach(b=>b.volta=a.passes.join(','));
        if (rows.length) {rows[0].voltaFirst=true;rows.at(-1).voltaLast=true;}
        return rows;
      });
      const first=body[0]||endings[0]?.[0],last=endings[0]?.at(-1)||body.at(-1);
      if (g.times>1 && first && last && !(main && !endings.length && (first.begin||last.finish))) {
        if (!first.begin) first.begin=true;
        last.finish=true;
        if (!main && g.times>2) last.count=g.times;
      }
      return body.concat(...endings.slice(0,500));
    };
    mark(root,true);
    return root;
  }
  // The expansion budget is shared by all sections, including deeply nested groups.
  function played(chart) {
    const result=[];
    let remaining=playLimit,work=playLimit*12,serial=0,previous='';
    const linear = (group,times) => {
      const items=[];
      const walk=list=>{
        for (const it of list) {
          if (--work<0 || remaining<=0) break;
          if (it.main) {visit(it,it.times);continue;}
          const text=it.type==='bar' && /^(?:%|𝄎)$/.test(it.text) && previous ? previous : it.text;
          items.push({...it,text,run:serial});
          if (it.type==='bar') previous=text;
          remaining--;
        }
      };
      function visit(g,n) {
        for (let pass=1;pass<=n && --work>0 && remaining>0;pass++) {
          serial++;
          walk(g.main);
          const alt=g.alts.find(a=>a.passes.includes(pass))||g.alts.at(-1);
          if (alt) walk(alt.items);
        }
      }
      visit(group,times);
      return items;
    };
    for (const sec of chart.sections) {
      if (remaining<=0 || work<=0) break;
      const root=sec.root||sec.ref?.root;
      let items=sec.items;
      if (root) {
        const repeats=sec.ref && sec.times>1?sec.times:root.times;
        items=linear(root,repeats);
        if (sec.ref) {
          const range=sec.cue.match(/^(?:@)?(\d+)\s*[-–](\d+)?(?:\s|$)/);
          const skip=sec.cue.match(/^-(\d+)(?:\s|$)/);
          if (range||skip) {
            const from=range?+range[1]:+skip[1]+1,to=range?.[2]?+range[2]:Infinity;
            let i=0;
            items=items.filter(it=>{if(it.type==='bar')i++;return i>=from && i<=to;});
          }
          items.push(...sec.items);
        }
      }
      result.push({...sec,items});
    }
    return {sections:result,limited:remaining<=0||work<=0};
  }
  function transpose(source, semitones, key) {
    const n=Math.trunc(semitones)||0;
    if (!(n%12)) return source;
    const spell=spelling(key,n);
    let out='',p=0;
    for (const {start,end,text} of parse(source).bars) {
      out+=source.slice(p,start)+shifted(text,n,spell);
      p=end;
    }
    return out+source.slice(p);
  }

  function node(parent,tag,cls,label) {
    const el=document.createElement(tag);
    el.className='sc-'+cls;
    if (label!==undefined) el.textContent=label;
    parent.appendChild(el);
    return el;
  }
  function note(parent,s) {
    if (!s) return;
    const urgent=/!|стоп|stop|модуляц|вход баса|пауза/i.test(s);
    node(parent,'span',urgent?'cue sc-warning':'cue',s.replace(/^!+|!+$/g,'')||s);
  }
  const accidentals=s=>s.replace(/([A-H])b/g,'$1♭').replace(/#/g,'♯');
  function drawToken(parent,token) {
    const m=chord(token);
    if (m) {
      const el=node(parent,'span','chord',accidentals(m[1]+m[2]));
      if (m[3]) node(el,'span','suffix',accidentals(m[3]));
      if (m[4]) node(el,'span','bass','/'+accidentals(m[4]+m[5]));
      if (m[6]) node(el,'span','suffix',m[6]);
    } else {
      const sym={Coda:'𝄌',Segno:'𝄋','%':'%'}[token] || token;
      node(parent,'span',/^(?:\(?\d+\/\d+\)?|N\.?C\.?)$/i.test(sym)?'meter':'chord',sym);
    }
  }
  function render(host,source,opts={}) {
    const {expanded=false,semitones=0,fontSize=24,columns=4,onBar=null,selected=[]}=opts;
    const selectedOffsets=new Set(selected);
    const steps=Math.trunc(semitones)||0;
    const spell=spelling(opts.key,steps);
    const cols=Math.min(12,Math.max(1,Math.trunc(columns)||4));
    const parsed=parse(source);
    const chart=expanded?played(parsed):parsed;
    const score=document.createElement('div');
    score.className='sc-score'+(onBar?' sc-edit':'');
    score.style.setProperty('--sc-fs',Math.max(12,Math.min(96,Number(fontSize)||24))+'px');
    const renderRow=(block,items) => {
      if (!items.length) return;
      const row=node(block,'div','row');
      // Short lines occupy the first columns. The empty tracks need no dummy bars.
      row.style.setProperty('--sc-n',cols);
      const top=!expanded && items.some(b=>b.volta || b.count);
      items.forEach((b,i)=>{
        const selected=selectedOffsets.has(b.start);
        const el=node(row,onBar?'button':'div','bar');
        const text=shifted(b.text,steps,spell);
        if (onBar) {
          el.type='button';
          el.dataset.start=String(b.start);
          el.setAttribute('aria-label','Такт '+text);
          el.setAttribute('aria-pressed',String(selected));
          el.addEventListener('click',()=>onBar(barData(b)));
        }
        if (selected) el.classList.add('sc-selected');
        if (top) {
          const cap=node(el,'span','cap');
          if (b.volta) {
            cap.classList.add('sc-volta');
            if (b.voltaFirst || !i) {
              cap.classList.add('sc-left');
              node(cap,'span','number',b.volta+'.');
            }
            if (b.voltaLast) cap.classList.add('sc-right');
          }
          if (b.count) node(cap,'span','times','×'+b.count);
        }
        const label=node(el,'span','notes');
        if (!expanded && b.begin) label.classList.add('sc-start');
        if (!expanded && b.finish) label.classList.add('sc-end');
        if (!expanded && i && items[i-1].finish) label.classList.add('sc-after');
        const tokens=text.split(/\s+/);
        // Per-bar sizing keeps dense chords legible without shrinking the whole sheet.
        const weight=tokens.reduce((sum,t)=>sum+0.69+Math.max(0,t.length-1)*0.46,0)+0.26*(tokens.length-1);
        const reserve=!expanded && (b.begin || b.finish) ? 18 : 8;
        label.style.setProperty('--sc-fit','calc((100cqw / '+cols+' - '+reserve+'px) / '+Math.max(1,weight.toFixed(2))+')');
        tokens.forEach(t=>drawToken(label,t));
        if (b.cue) note(el,b.cue);
      });
    };
    for (const sec of chart.sections) {
      const music=sec.items.some(it=>it.type==='bar');
      const block=node(score,'div',music?'part':'visit');
      if (!music && /^(?:припев|chorus)(?:\s|$)/i.test(sec.name)) block.classList.add('sc-chorus');
      if (sec.name) {
        const title=node(block,'div','heading');
        node(title,'span','title',sec.name);
        if (!expanded && sec.times>1) node(title,'span','repeat','×'+sec.times);
        note(title,sec.cue);
      }
      let row=[];
      const flush=()=>{renderRow(block,row);row=[];};
      for (let ix=0;ix<sec.items.length;ix++) {
        const item=sec.items[ix];
        if (item.type==='note') {
          flush();note(block,item.text);continue;
        }
        const last=row.at(-1);
        // Keep short adjacent endings side by side only when both fit in full.
        let pair=!expanded && item.volta && last?.volta && item.volta!==last.volta;
        if (pair) {
          let n=1;
          while (n<=cols && sec.items[ix+n]?.line===item.line && sec.items[ix+n].volta===item.volta) n++;
          pair=row.length+n<=cols;
        }
        if (row.length===cols || (!expanded && last && item.line!==last.line && !pair)) flush();
        row.push(item);
      }
      flush();
    }
    if (chart.limited) note(score,'!Слишком много повторов. Показано начало цифровки.');
    opts.decorate?.(score);
    host.replaceChildren(score);
    return parsed.bars.map(barData);
  }
  globalThis.Score=Object.freeze({
    render,transpose,normalizeKey,transposeKey,
    bars:source=>parse(source).bars.map(barData),
    expand:source=>played(parse(source)).sections.flatMap(sec=>sec.items.filter(it=>it.type==='bar').map(it=>it.text))
  });
})();
