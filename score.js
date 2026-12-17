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
  const headingRepeat = /^(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s.,])/i;
  const aliasPattern = /^как\s+([^,·!]+)/i;
  const key=s=>s.trim().toLowerCase().replace(/ё/g,'е');
  function heading(title, rest) {
    const parts = title.split(/\s*·\s*/);
    const name = parts.shift().trim();
    const suffix = [...parts,rest].filter(Boolean).join(' · ').trim();
    const repeat = suffix.match(headingRepeat);
    const cue = repeat ? suffix.slice(repeat[0].length).replace(/^[\s·,]+/,'') : suffix;
    return {name,cue,times:repeat ? count(repeat[1]||repeat[2]) : 1,ops:[],items:[]};
  }
  // Older chord sheets often use "Куплет:" instead of "[Куплет]".
  // Only short, standalone music labels qualify. Leave lyrics and %t lines alone.
  const partName=/^(?:(?:первый|второй|третий|четв[её]ртый|последний|финальный|last|final)\s+)?(?:интро|вступление|куплет|запев|пред[ -]?припев|пре[ -]?припев|припев|рефрен|проигрыш|перебивка|бридж|мост|соло|интерлюдия|кода|концовка|финал|аутро|модуляция|брейк|intro(?:duction)?|verse|pre[ -]?chorus|chorus|refrain|bridge|interlude|instrumental|solo|outro|ending|coda|break(?:down)?)(?![a-zа-яё])/i;
  function plainHeading(line) {
    if (line.length>150 || /[|[\]{}]/.test(line)) return null;
    const colon=line.endsWith(':');
    const body=colon?line.slice(0,-1).trimEnd():line;
    if (body.includes(':') || !partName.test(body) || (!colon && special.test(body))) return null;
    const tail=body.match(/(?:,\s*|\s+(?=как\s+))(.+)$/i);
    const head=tail?body.slice(0,tail.index).trimEnd():body;
    const marker=head.match(/\s+([xх×]\s*\d{1,2}|\d{1,2}[xх×])$/i);
    const name=marker?head.slice(0,marker.index).trimEnd():head;
    if (!colon && (!/^\s*\d{0,2}$/.test(name.replace(partName,'')) ||
        (tail && !/^как\s+/i.test(tail[1])))) return null;
    const part=heading(name,[marker?.[1],tail?.[1]].filter(Boolean).join(' '));
    part.plain=true;
    return part;
  }
  function readHeading(text,start){
    const header=text.match(/^\[([^\]]+)\]\s*(.*)$/);
    const sec=header?heading(header[1],header[2]):plainHeading(text);
    if (!sec) return null;
    sec.start=start;
    sec.end=start+text.length;
    return sec;
  }
  // An arrow separates complete headings only. Keep the individual source
  // ranges for renaming, reordering and repeat resolution, including on one line.
  function readHeadings(text,start,previous){
    if (text.includes('->') || text.includes('→')) {
      const row=[];
      let pos=0, arrow, valid=true;
      for(const token of text.matchAll(/\[[^\[\]]*\]|->|→|$/g)){
        if(token[0].startsWith('[')) continue;
        if(token[0]) {
          const right=text.slice(token.index+token[0].length).trimStart();
          if(!right.startsWith('[') && !partName.test(right)) continue;
        }
        const chunk=text.slice(pos,token.index).trim();
        if (chunk) {
          const part=readHeading(chunk,start+text.indexOf(chunk,pos));
          if (!part?.name) {valid=false;break;}
          if (arrow!==undefined) {part.joined=true;part.arrow=arrow;}
          row.push(part);
        } else if (token.index || !previous?.name) {valid=false;break;}
        arrow=start+token.index;
        pos=token.index+token[0].length;
      }
      if(valid && row.length) return row;
    }
    const sec=readHeading(text,start);
    return sec?[sec]:[];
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
      const heads=forceNote?[]:readHeadings(s,offset+raw.indexOf(s),sec);
      if (heads.length) {
        for(const head of heads) sections.push(head);
        sec=heads.at(-1);
        brace=null;
        continue;
      }
      if (!sec) { sec=heading('',''); sections.push(sec); }
      const ops = [];
      const cue = (text,start,kind) => ({type:'note',text,line,start,kind});
      const add = item => {ops.push(item); sec.items.push(item);};
      const lineStart = offset+raw.indexOf(s);
      const first = s.replace(/^(?:(?:[|:{}\s]+)|(?:\d+(?:,\d+)*:))+/, '').split(/[\s|:]/)[0];
      if (forceNote || (!isMusic(first) && !/^[|:{}]/.test(s))) {
        const note=cue(s,lineStart,'line');sec.items.push(note);sec.ops.push(note);continue;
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
        if (!len) {add(cue(content,start,'inline'));return;}
        const item={type:'bar',line,start,end:start+len,text:content.slice(0,len),cue:content.slice(len).trim()};
        if(item.cue) item.cueStart=start+content.length-item.cue.length;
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
    for (const part of sections) {
      if (part.items.some(it=>it.type==='bar')) {
        part.root=compile(part);
        if (part.name) {
          defs.set(key(part.name),part);
          const base=key(part.name).replace(/\s+\d+$/,'');
          if (!defs.has(base)) defs.set(base,part);
        }
      } else {
        const alias=part.cue.match(aliasPattern);
        const ref=key(alias?alias[1]:part.name);
        part.ref=defs.get(ref)||defs.get(ref.replace(/\s+\d+$/,''));
      }
    }
    // Expanded repeats copy these indices from their source objects. Never
    // locate an edit by rendered text: the same instruction can occur twice.
    const cues=[];
    let section=0;
    for(const part of sections){
      if(part.name){
        if(part.cue) part.cueIndex=cues.push({kind:'heading',section,text:part.cue})-1;
        section++;
      }
      for(const item of part.items){
        if(item.type==='note') item.cueIndex=cues.push({kind:item.kind,start:item.start,text:item.text})-1;
        else if(item.cue) item.cueIndex=cues.push({kind:'bar',start:item.cueStart,text:item.cue})-1;
      }
    }
    return {sections,bars,cues};
  }
  const cueText=text=>text.replace(/^!+|!+$/g,'').trim()||text;
  function editCue(source,index,value){
    const before=parse(source);
    const cue=before.cues[index];
    if(!Number.isInteger(index) || !cue) throw Error('Пометка больше не найдена.');
    if(typeof value!=='string' || /[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/.test(value))
      throw Error('Введите пометку в одну строку.');
    const text=value.trim(),old=cueText(cue.text);
    if(text===old) return source;
    // Preserve the original warning markers and spacing outside the visible text.
    const offset=cue.text.indexOf(old);
    const next=text?cue.text.slice(0,offset)+text+cue.text.slice(offset+old.length):'';
    if(cue.kind==='heading') return editSection(source,cue.section,{cue:next});
    let start=cue.start,end=start+cue.text.length;
    if(!text){
      if(cue.kind==='line'){
        start=source.lastIndexOf('\n',start-1)+1;
        const newline=source.indexOf('\n',end);
        end=newline===-1?source.length:newline+1;
        if(newline===-1 && start>0) start-=source[start-2]==='\r'?2:1;
      } else {
        start-=source.slice(0,start).match(/[ \t]*$/)[0].length;
        if(cue.kind==='inline' && source[start-1]==='|' && source[start-2]!==':'){
          const barline=source.slice(end).match(/^[ \t]*\|(?![:|])/);
          if(barline) end+=barline[0].length;
        }
      }
    }
    const replace=body=>source.slice(0,start)+body+source.slice(end);
    const headings=before.sections.filter(part=>part.name);
    const expected=before.cues.slice();
    if(text) expected[index]={...cue,text:next};
    else expected.splice(index,1);
    // Don't let a label such as "Intro", "C" or "x2" turn into new music.
    function safe(result){
      const after=parse(result);
      const names=after.sections.filter(part=>part.name);
      return after.cues.length===expected.length && after.cues.every((c,i)=>c.text===expected[i].text && c.kind===expected[i].kind)
        && after.bars.length===before.bars.length && after.bars.every((b,i)=>b.text===before.bars[i].text)
        && names.length===headings.length && names.every((part,i)=>part.name===headings[i].name);
    }
    const result=replace(next);
    if(safe(result)) return result;
    if(text && cue.kind==='line'){
      const forced=source.slice(0,start)+next+' %t'+source.slice(end).replace(/^[ \t]+%c(?=[ \t]*(?:\r?\n|$))/i,'');
      if(safe(forced)) return forced;
    }
    throw Error('Текст меняет разметку такта. Проверьте знаки повторов и тактовые черты.');
  }
  // Use the same ordered set of headings as the compact chart, omitting its
  // anonymous lead-in. Heading edits and whole-section moves share these indices.
  const namedSections=source=>parse(source).sections.filter(sec=>sec.name);
  const sectionData=({name,times,cue})=>({name,times,cue});
  function sectionLayout(source){
    const parts=namedSections(source);
    const ids=new Map(parts.map((part,i)=>[part,i]));
    return parts.map(part=>({...sectionData(part),empty:!part.root,
      joined:!!part.joined,ref:ids.get(part.ref)}));
  }
  const invalidSection=()=>Error('Эта часть больше не найдена.');
  // Separate authored content from the whitespace/arrow between two headings.
  // Leave notes, barlines, endings, repeat markers and comments in their own part.
  function blocksOf(source){
    const parts=namedSections(source);
    let group=0;
    for(const [i,part] of parts.entries()){
      if(!part.joined) group++;
      part.group=group;
      const next=parts[i+1];
      const end=next?.arrow??next?.start??source.length;
      const body=source.slice(part.start,end).trimEnd();
      part.body=body;
      part.after=source.slice(part.start+body.length,next?.start);
    }
    return parts;
  }
  function separator(left,gap,joined,eol){
    const hasArrow=gap.includes('->') || gap.includes('→');
    if(!joined) {
      if(!hasArrow) return gap;
      return gap.includes('\n')?gap.replace(/(?:->|→)[ \t]*$/,''):eol;
    }
    // A note on its own line or a trailing %c must stay on that line.
    if(left.body.length>left.end-left.start) {
      if(gap.includes('\n')) return hasArrow?gap:gap+'-> ';
      return eol+'-> ';
    }
    return hasArrow?gap:' -> ';
  }
  function checkedOrder(result,order){
    const parsed=blocksOf(result);
    if(parsed.length!==order.length || parsed.some((part,i)=>part.body!==order[i].body ||
        part.name!==order[i].name || part.cue!==order[i].cue || part.times!==order[i].times)) {
      throw Error('Не удалось сохранить границы частей. Проверьте заголовки в режиме «Текст».');
    }
    return result;
  }
  function joinSection(source,index,joined){
    const parts=blocksOf(source);
    const left=parts[index-1],right=parts[index];
    if(!Number.isInteger(index) || !left || !right) throw invalidSection();
    if(joined && (left.root || right.root)) throw Error('В одну строку можно поставить только части без аккордов.');
    if(!!right.joined===joined) return source;
    const gap=separator(left,left.after,joined,source.includes('\r\n')?'\r\n':'\n');
    return checkedOrder(source.slice(0,left.start+left.body.length)+gap+source.slice(right.start),parts);
  }
  function reorderSections(source,indices){
    const parts=blocksOf(source);
    if(indices.length!==parts.length || new Set(indices).size!==parts.length ||
        indices.some(i=>!Number.isInteger(i) || !parts[i])) throw invalidSection();
    if(indices.every((index,i)=>index===i)) return source;
    const order=indices.map(index=>parts[index]);
    const eol=source.includes('\r\n')?'\r\n':'\n';
    let out=source.slice(0,parts[0].start);
    for(const [i,part] of order.entries()){
      const next=order[i+1],gap=parts[i].after;
      out+=part.body;
      out+=next?separator(part,gap,part.group===next.group,eol):gap;
    }
    return checkedOrder(out,order);
  }
  function writeHeading(raw,part,{name,times,cue}) {
    if(part.plain){
      // A color change never calls this writer. Retain the old heading syntax
      // whenever it can represent all the new fields without ambiguity.
      const sameSuffix=times===part.times && cue===part.cue;
      const label=sameSuffix ? name+raw.slice(part.name.length) :
        name+(times>1?' x'+times:'')+(cue?', '+cue:'')+(raw.endsWith(':')?':':'');
      const check=plainHeading(label);
      if (check?.name===name && check.times===times && check.cue===cue) return label;
      return '['+name+']'+(times>1?' x'+times:'')+(cue?' '+cue:'');
    }
    const start=raw.indexOf(part.name,1);
    raw=raw.slice(0,start)+name+raw.slice(start+part.name.length);
    if (times===part.times && cue===part.cue) return raw;

    // Both "[A · х 2 · cue]" and "[A] 2×, cue" are valid, as are mixed
    // forms. Keep the original marker, separators and whitespace where possible.
    const end=raw.indexOf(']'), dot=raw.indexOf('·');
    let title=raw.slice(0,end), after=raw.slice(end+1);
    const inside=dot>0 && dot<end && !!title.slice(dot+1).trim();
    const field=inside?title.slice(dot+1):after;
    const body=field.trim();
    const token=body.match(headingRepeat)?.[0]||'';
    const rest=body.slice(token.length);
    const separator=token ? rest.match(/^[\s·,]*/)[0] : '';
    let text=rest.slice(separator.length);
    if (cue!==part.cue) {
      if (inside && !text && after) after=cue ? after.match(/^\s*/)[0]+cue : '';
      else {
        text=cue;
        if (inside) after='';
      }
    }
    let marker=token;
    if (times!==part.times) {
      if (times===1) marker='';
      else marker=token?token.replace(/\d+/,String(times)):'x'+times;
    }
    let join='';
    if (marker && text && !text.startsWith('.')) join=separator || (inside?' · ':' ');
    const value=marker+join+text;
    const lead=field ? field.match(/^\s*/)[0] : ' ';
    const trail=field.match(/\s*$/)[0];
    if (inside) {
      title=value ? title.slice(0,dot+1)+lead+value+trail : title.slice(0,dot).trimEnd()+trail;
    } else after=value ? lead+value : '';
    return title+']'+after;
  }
  function editSection(source,index,patch={}) {
    const sections=namedSections(source);
    if (!Number.isInteger(index) || !sections[index]) throw Error('Эта часть больше не найдена.');
    if (!patch || typeof patch!=='object' || Array.isArray(patch)) throw Error('Проверьте параметры части.');
    const part=sections[index];
    const {name=part.name,times=part.times,cue=part.cue}=patch;
    if (name===part.name && times===part.times && cue===part.cue) return source;
    const invalid=s=>typeof s!=='string'||/[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/.test(s);
    if (invalid(name) || !name.trim() || /[\[\]·]/.test(name)) throw Error('Введите название без скобок, знака «·» и переносов строки.');
    if (!['string','number'].includes(typeof times) || !/^[1-9]\d?$/.test(String(times))) throw Error('Число проходов должно быть от 1 до 99.');
    if (invalid(cue)) throw Error('Введите пометку в одну строку.');
    const next={name:name.trim(),times:Number(times),cue:cue.trim()};
    if (next.name===part.name && next.times===part.times && next.cue===part.cue) return source;

    // A reference belongs to the actual definition resolved by the parser,
    // not every definition that happens to have the same title.
    const changes=new Map([[part,next]]);
    if (part.root && next.name!==part.name) {
      for (const sec of sections) {
        if (sec.ref!==part) continue;
        const alias=sec.cue.match(aliasPattern);
        const target=alias?alias[1].trim():sec.name;
        const updated=key(target)===key(part.name) ? next.name :
          next.name.replace(/\s+\d+$/,'')+(target.match(/\s+\d+$/)?.[0]||'');
        const data=sectionData(sec);
        if (alias) {
          const pos=alias[0].length-alias[1].length;
          data.cue=sec.cue.slice(0,pos)+updated+sec.cue.slice(pos+target.length);
        } else data.name=updated;
        changes.set(sec,data);
      }
    }
    let result='', pos=0;
    for (const sec of sections) {
      if (!changes.has(sec)) continue;
      result+=source.slice(pos,sec.start)+writeHeading(source.slice(sec.start,sec.end),sec,changes.get(sec));
      pos=sec.end;
    }
    result+=source.slice(pos);
    const parsed=namedSections(result);
    const ids=new Map(sections.map((sec,i)=>[sec,i]));
    for (const [i,sec] of sections.entries()) {
      const actual=parsed[i], wanted=changes.get(sec);
      if (parsed.length!==sections.length || (wanted && (actual.name!==wanted.name || actual.times!==wanted.times || actual.cue!==wanted.cue))) {
        throw Error('Проверьте название и пометку. В них есть служебные знаки цифровки.');
      }
      const expectedRef=sec.ref && parsed[ids.get(sec.ref)];
      if (sec===part && sec.ref && actual.ref!==expectedRef && !aliasPattern.test(next.cue)) {
        // Giving just a return its own label must not remove its music.
        const cue='как '+sec.ref.name+(next.cue?', '+next.cue:'');
        if (aliasPattern.test(cue)) return editSection(source,index,{...next,cue});
      }
      if ((sec!==part || sec.ref) && actual.ref!==expectedRef) {
        throw Error('Это название изменит порядок повторов. Выберите другое.');
      }
    }
    return result;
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
          const cue=sec.cue.replace(aliasPattern,'').replace(/^[,·]\s*/,'');
          const range=cue.match(/^(?:@)?(\d+)\s*[-–](\d+)?(?:\s|$)/);
          const skip=cue.match(/^-(\d+)(?:\s|$)/);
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
  function note(parent,s,onCue,index) {
    if (!s) return;
    const urgent=/!|стоп|stop|модуляц|вход баса|пауза/i.test(s);
    const el=node(parent,'span',urgent?'cue sc-warning':'cue',cueText(s));
    if(!onCue || !Number.isInteger(index)) return;
    el.setAttribute('role','button');
    el.setAttribute('aria-label','Изменить пометку · '+el.textContent);
    el.setAttribute('data-cue-index',String(index));
    el.tabIndex=0;
    el.onclick=e=>{e.stopPropagation();onCue(index);};
    el.onkeydown=e=>{
      if(e.key==='Enter'||e.key===' '){e.preventDefault();el.onclick(e);}
    };
  }
  const accidentals=s=>s.replace(/([A-H])b/g,'$1♭').replace(/#/g,'♯');
  // Keep the text intact, but let a condensed typeface size the sharp independently.
  function chordPart(parent,cls,text) {
    if (!text.includes('♯')) return node(parent,'span',cls,text);
    const parts=text.split('♯');
    const el=node(parent,'span',cls,parts[0]);
    for (let i=1;i<parts.length;i++) {
      node(el,'span','sharp','♯');
      if (parts[i]) el.append(parts[i]);
    }
    return el;
  }
  function drawToken(parent,token) {
    const m=chord(token);
    if (m) {
      const el=chordPart(parent,'chord',accidentals(m[1]+m[2]));
      if (m[3]) chordPart(el,'suffix',accidentals(m[3]));
      if (m[4]) chordPart(el,'bass','/'+accidentals(m[4]+m[5]));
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
        // A bar with a cue has two sibling controls, never nested buttons.
        const separate=onBar && opts.onCue && b.cue;
        const el=node(row,onBar && !separate?'button':'div','bar');
        const text=shifted(b.text,steps,spell);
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
        const label=node(el,separate?'button':'span','notes');
        if (onBar) {
          const button=separate?label:el;
          button.type='button';
          button.dataset.start=String(b.start);
          button.setAttribute('aria-label','Такт '+text);
          button.setAttribute('aria-pressed',String(selected));
          button.addEventListener('click',()=>onBar(barData(b)));
        }
        if (!expanded && b.begin) label.classList.add('sc-start');
        if (!expanded && b.finish) label.classList.add('sc-end');
        if (!expanded && i && items[i-1].finish) label.classList.add('sc-after');
        const tokens=text.split(/\s+/);
        // Per-bar sizing keeps dense chords legible without shrinking the whole sheet.
        const weight=tokens.reduce((sum,t)=>sum+0.69+Math.max(0,t.length-1)*0.46,0)+0.26*(tokens.length-1);
        const reserve=!expanded && (b.begin || b.finish) ? 18 : 8;
        label.style.setProperty('--sc-fit','calc((100cqw / '+cols+' - '+reserve+'px) / '+Math.max(1,weight.toFixed(2))+')');
        tokens.forEach(t=>drawToken(label,t));
        if (b.cue) note(el,b.cue,opts.onCue,b.cueIndex);
      });
    };
    // Expanded references can have bars even when their source is only a title.
    // Keep an arrow and its destination together when the chain wraps.
    const music=chart.sections.map(sec=>sec.items.some(it=>it.type==='bar'));
    const joined=chart.sections.map((sec,i)=>sec.joined && sec.name && chart.sections[i-1]?.name && !music[i] && !music[i-1]);
    let chain;
    for (const [i,sec] of chart.sections.entries()) {
      let parent=score;
      if (joined[i] || joined[i+1]) {
        if (!joined[i]) chain=node(score,'div','chain');
        parent=node(chain,'div','step');
        if (joined[i]) node(parent,'span','arrow','→').setAttribute('aria-hidden','true');
      }
      const block=node(parent,'div',music[i]?'part':'visit');
      if (!music[i] && /^(?:припев|chorus)(?:\s|$)/i.test(sec.name)) block.classList.add('sc-chorus');
      if (sec.name) {
        const title=node(block,'div','heading');
        node(title,'span','title',sec.name);
        if (!expanded && sec.times>1) node(title,'span','repeat','×'+sec.times);
        note(block,sec.cue,opts.onCue,sec.cueIndex);
      }
      let row=[];
      const flush=()=>{renderRow(block,row);row=[];};
      for (let ix=0;ix<sec.items.length;ix++) {
        const item=sec.items[ix];
        if (item.type==='note') {
          flush();note(block,item.text,opts.onCue,item.cueIndex);continue;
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
    render,transpose,normalizeKey,transposeKey,editSection,sectionLayout,joinSection,reorderSections,
    editCue,cues:source=>parse(source).cues.map(cue=>cueText(cue.text)),
    sections:source=>namedSections(source).map(sectionData),
    bars:source=>parse(source).bars.map(barData),
    expand:source=>played(parse(source)).sections.flatMap(sec=>sec.items.filter(it=>it.type==='bar').map(it=>it.text))
  });
})();
