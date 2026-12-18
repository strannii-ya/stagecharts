/* A chart keeps source offsets, independent of screen width. No HTML from a chart is interpreted. */
(() => {
  'use strict';
  const t = globalThis.stagechartsTranslate || (ru => ru);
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
  const chordRE = /^([A-H])([#b♭♯]?)((?:[Mm][Aa][Jj]|[Mm][Ii][Nn]|[Dd]im|[Aa]ug|[Ss]us|[Aa]dd|[Oo]mit|[Aa]lt|[Nn]o|[Dd]om|[-+0-9#b♭♯(),.>^*–!~°ºmMΔ∆△øØo]|\/(?=\d))*)(?:\/([A-H])([#b♭♯]?))?([>^*!.~,]*)$/;
  const special = /^(?:%|𝄎|N\.?C\.?|n\.?c\.?|\/+|[-–—…]+|[.·•>^*]+|\(?\d{1,2}\/\d{1,2}\)?|𝄌|𝄋|𝄐|D\.[CS]\.|Fine|Coda|Segno)$/;
  const chord = s => s.length < 96 && chordRE.exec(s);
  const isMusic = s => special.test(s) || chord(s);
  // Require musical punctuation, digits or a familiar suffix. Ordinary text
  // such as "Bass enters | ..." must stay text, even beside a barline.
  const looksMusical = s => /^(?:[АВСЕНХ](?:m|$)|[АВСЕНХA-HX](?:[#b♭♯+°ºøØΔ∆△/?(–-]|[Mm]aj|[Mm]in|[Ss]us|[Dd]im|[Aa]dd|\S*\d))/.test(s);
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
  // Chord replacement uses [start,end). Insertion and structural edits must
  // include attached cues and respect the marker owned by this particular bar.
  function barData(b) {
    const {start,end,text}=b;
    const data={start,end,text};
    if (b.cue) {data.cueStart=b.cueStart;data.cueEnd=b.cueStart+b.cue.length;}
    if (b.volta) data.localVolta=b.localVolta;
    for(const field of ['ending','volta','voltaFirst','minPasses']) if(b[field]) data[field]=b[field];
    return data;
  }
  const newGroup = (times=1) => ({main:[],alts:[],times});
  const maxDepth = 40;
  const headingRepeat = /^(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s.,])/i;
  const aliasPattern = /^(?:как|as)\s+([^,·!]+)/i;
  const key=s=>s.trim().toLowerCase().replace(/ё/g,'е');
  const inherited=part=>!!part.ref && !part.explicitTimes;
  const effectiveTimes=part=>inherited(part)?part.ref.root.times:(part.root?.times??part.times);
  // "как A, 2-4, тише" contains a reference and a range. Only "тише" is
  // editable as a cue. The same parsed range also drives expansion.
  function readDirective(part) {
    let rest=part.cue;
    if (part.ref) {
      rest=rest.slice(part.alias?.[0].length || 0).replace(/^[,·]\s*/,'');
      const range=rest.match(/^@?(\d+)\s*[-–](\d+)?(?=[\s,·]|$)/);
      const skip=rest.match(/^-(\d+)(?=[\s,·]|$)/);
      if(range || skip){
        part.from=range ? +range[1] : +skip[1]+1;
        part.to=range?.[2] ? +range[2] : Infinity;
        rest=rest.slice((range||skip)[0].length).replace(/^[\s,·]+/,'');
      }
    }
    part.prefix=part.cue.slice(0,part.cue.length-rest.length);
    part.editableCue=rest;
  }
  const invalidCue=()=>Error(t('Введите пометку в одну строку.','Enter the cue on a single line.'));
  function withCue(part,value) {
    if(typeof value!=='string') throw invalidCue();
    if(!part.prefix || value===part.editableCue) return part.prefix+value;
    const directive=part.prefix.replace(/[\s,·]+$/,'');
    if (!value.trim()) return directive;
    if (part.editableCue && (/[·,]/.test(part.prefix.slice(directive.length)) ||
        (part.from!=null && /\s$/.test(part.prefix)) || value.startsWith('!'))) return part.prefix+value;
    return directive+', '+value;
  }
  function heading(title, rest) {
    const parts = title.split(/\s*·\s*/);
    const name = parts.shift().trim();
    const suffix = [...parts,rest].filter(Boolean).join(' · ').trim();
    const repeat = suffix.match(headingRepeat);
    const cue = repeat ? suffix.slice(repeat[0].length).replace(/^[\s·,]+/,'') : suffix;
    return {name,cue,times:repeat ? count(repeat[1]||repeat[2]) : 1,explicitTimes:!!repeat,ops:[],items:[]};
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
    const sections = [], bars = [], warnings=[];
    let endingConflict=false, unknown;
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
      if (forceNote || (!isMusic(first) && !/^[|:{}]/.test(s) && !(looksMusical(first) && s.includes('|')))) {
        if(!forceNote && !unknown && looksMusical(first) && first===s) unknown={line,token:first};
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
          if (!isMusic(part[0])) {
            if(!unknown && looksMusical(part[0])) unknown={line,token:part[0]};
            break;
          }
          len=part.index+part[0].length;
        }
        if (!len) {add(cue(content,start,'inline'));return;}
        const item={type:'bar',line,start,end:start+len,text:content.slice(0,len),cue:content.slice(len).trim()};
        if(item.cue) item.cueStart=start+content.length-item.cue.length;
        const prev=ops.at(-1);
        if(prev?.type==='ending' && prev.start!=null)
          item.ending={start:prev.start,end:prev.end,passes:prev.passes};
        bars.push(item);add(item);
      };
      // Capture adjacent bars too, e.g. A|:B|C:|D. A count following :| belongs to that group.
      const split = /\|:|:\|(?:\s*(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s|]))?|\|\||\||(\d{1,2}(?:,\d{1,2})*):/gi;
      for (const m of s.matchAll(split)) {
        if (m[3] && m.index && !/[|\s]/.test(s[m.index-1])) continue;
        pushContent(p,m.index);
        p=m.index+m[0].length;
        if (m[0]==='|:') ops.push({type:'open'});
        if (m[0].startsWith(':|')) ops.push({type:'close',times:count(m[1]||m[2]||(explicitEnd && p===s.length && repeat ? times : 2))});
        if (m[3]) ops.push({type:'ending',passes:m[3].split(',').map(count),start:lineStart+m.index,end:lineStart+p});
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
    const resolve=name=>{
      const ref=key(name);
      return defs.get(ref)||defs.get(ref.replace(/\s+\d+$/,''));
    };
    for (const part of sections) {
      if (part.items.some(it=>it.type==='bar')) {
        part.root=compile(part);
        if(part.endingConflict) endingConflict=true;
        if (part.name) {
          defs.set(key(part.name),part);
          const base=key(part.name).replace(/\s+\d+$/,'');
          if (!defs.has(base)) defs.set(base,part);
        }
      } else {
        if(part.ops.some(op=>op.type==='ending')) endingConflict=true;
        const alias=part.cue.match(aliasPattern);
        // "as softly as possible" can be a cue on an ordinary return. Treat
        // "as" as a reference only if its target has already been written.
        // Keep the original Russian grammar for existing unresolved links.
        if(alias && (/^как\s/i.test(alias[0]) || resolve(alias[1]))) part.alias=alias;
        part.ref=resolve(part.alias ? part.alias[1] : part.name);
      }
    }
    // Expanded repeats copy these indices from their source objects. Never
    // locate an edit by rendered text: the same instruction can occur twice.
    const cues=[];
    let section=0;
    for(const part of sections){
      readDirective(part);
      if(part.name){
        if(part.editableCue) part.cueIndex=cues.push({kind:'heading',section,text:part.editableCue})-1;
        section++;
      }
      for(const item of part.items){
        if(item.type==='note') item.cueIndex=cues.push({kind:item.kind,start:item.start,text:item.text})-1;
        else if(item.cue) item.cueIndex=cues.push({kind:'bar',start:item.cueStart,text:item.cue})-1;
      }
    }
    if (unknown) warnings.push(t('Строка '+unknown.line+'. Аккорд «'+unknown.token.slice(0,32)+'» не распознан. Он останется без транспозиции.',
      'Line '+unknown.line+'. Unrecognized chord “'+unknown.token.slice(0,32)+'” will stay in the original key.'));
    if (endingConflict) warnings.push(t('Проверьте вольты. Нужны первая вольта, разные номера проходов и такты в каждом окончании.',
      'Check the endings. Start with ending 1, use each pass number only once and include at least one bar in each ending.'));
    if (sections.some(part=>part.overDepth)) warnings.push(t('Слишком много вложенных реприз. Часть знаков повтора пропущена.',
      'Too many nested repeats. Some repeat signs were skipped.'));
    return {sections,bars,cues,warnings,endingConflict};
  }
  const cueText=text=>text.replace(/^!+|!+$/g,'').trim()||text;
  function editCue(source,index,value){
    const before=parse(source);
    const cue=before.cues[index];
    if(!Number.isInteger(index) || !cue) throw Error(t('Пометка больше не найдена.','This cue could not be found.'));
    if(typeof value!=='string' || /[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/.test(value))
      throw invalidCue();
    const text=value.trim(),old=cueText(cue.text);
    if(text===old) return source;
    // Preserve the original warning markers and spacing outside the visible text.
    const offset=cue.text.indexOf(old);
    const next=text?cue.text.slice(0,offset)+text+cue.text.slice(offset+old.length):'';
    if(cue.kind==='heading') return editSection(source,cue.section,{editableCue:next});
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
    throw Error(t('Текст меняет разметку такта. Проверьте знаки повторов и тактовые черты.',
      'This text changes the bar structure. Check the repeat signs and barlines.'));
  }
  // Use the same ordered set of headings as the compact chart, omitting its
  // anonymous lead-in. Heading edits and whole-section moves share these indices.
  const namedSections=source=>parse(source).sections.filter(sec=>sec.name);
  const sectionData=({name,times,cue})=>({name,times,cue});
  function sectionLayout(source){
    const parts=namedSections(source);
    const ids=new Map(parts.map((part,i)=>[part,i]));
    return parts.map(part=>({...sectionData(part),empty:!part.root,
      inherited:inherited(part),effectiveTimes:effectiveTimes(part),editableCue:part.editableCue,
      joined:!!part.joined,ref:ids.get(part.ref)}));
  }
  const invalidSection=()=>Error(t('Эта часть больше не найдена.','This section could not be found.'));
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
      throw Error(t('Не удалось сохранить границы частей. Проверьте заголовки в режиме «Текст».',
        'Could not preserve the section boundaries. Check the headings in Text mode.'));
    }
    return result;
  }
  function joinSection(source,index,joined){
    const parts=blocksOf(source);
    const left=parts[index-1],right=parts[index];
    if(!Number.isInteger(index) || !left || !right) throw invalidSection();
    if(joined && (left.root || right.root)) throw Error(t('В одну строку можно поставить только части без аккордов.',
      'Only sections without written chords can share a row.'));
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
  // Duplicate the written music, not the expanded performance. A new
  // definition needs its own name so returns still follow the old original.
  // An empty heading remains a return to the very same source, if any.
  function copySection(source,index){
    const parts=blocksOf(source), part=parts[index];
    if(!Number.isInteger(index) || !part) throw invalidSection();
    const copy={...part};
    if(part.root){
      const used=new Set();
      for(const p of parts){
        used.add(key(p.name));
        const alias=p.cue.match(aliasPattern);
        if(alias) used.add(key(alias[1]));
      }
      const stem=part.name.replace(/\s+\d+$/,'');
      let n=2;
      while(used.has(key(stem+' '+n))) n++;
      copy.name=stem+' '+n;
      const header=writeHeading(source.slice(part.start,part.end),part,copy);
      copy.body=header+part.body.slice(part.end-part.start);
    }
    const eol=source.includes('\r\n')?'\r\n':'\n';
    const chain=!part.root && (part.joined || parts[index+1]?.joined);
    const gap=chain ? separator(part,parts[index+1]?.joined?part.after:parts[index-1].after,true,eol)
      : parts[index+1] && part.after.includes('\n') ? part.after : eol;
    const at=part.start+part.body.length;
    const order=parts.slice();
    order.splice(index+1,0,copy);
    const result=checkedOrder(source.slice(0,at)+gap+copy.body+source.slice(at),order);
    const parsed=namedSections(result);
    for(const [i,p] of order.entries()){
      const ref=p.ref && parsed[order.indexOf(p.ref)];
      if(ref!==parsed[i].ref)
        throw Error(t('Копия изменит ссылку на аккорды. Проверьте названия частей.',
          'This copy would change which chords are repeated. Check the section names.'));
    }
    return result;
  }
  function deleteSection(source,index){
    const parts=blocksOf(source), part=parts[index];
    if(!Number.isInteger(index) || !part) throw invalidSection();
    const prev=parts[index-1], next=parts[index+1];
    // Remove one adjoining separator too. At either edge of a chain remove
    // its arrow, preserving the newline that separates different rows.
    const takeLeft=prev && (!next || (part.joined && !next.joined));
    const start=takeLeft?prev.start+prev.body.length:part.start;
    const end=takeLeft?part.start+part.body.length:next?.start??source.length;
    const result=source.slice(0,start)+source.slice(end);
    return checkedOrder(result.trim()?result:'',parts.filter(p=>p!==part));
  }
  function writeHeading(raw,part,{name,times,cue,explicitTimes=part.explicitTimes}) {
    const sameCount=times===part.times && explicitTimes===part.explicitTimes;
    const markerText=explicitTimes?' x'+times:'';
    if(part.plain){
      // A color change never calls this writer. Retain the old heading syntax
      // whenever it can represent all the new fields without ambiguity.
      const sameSuffix=sameCount && cue===part.cue;
      const label=sameSuffix ? name+raw.slice(part.name.length) :
        name+markerText+(cue?', '+cue:'')+(raw.endsWith(':')?':':'');
      const check=plainHeading(label);
      if (check?.name===name && check.times===times && check.cue===cue) return label;
      return '['+name+']'+markerText+(cue?' '+cue:'');
    }
    const start=raw.indexOf(part.name,1);
    raw=raw.slice(0,start)+name+raw.slice(start+part.name.length);
    if (sameCount && cue===part.cue) return raw;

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
    if (!sameCount) {
      if (!explicitTimes) marker='';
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
    if (!Number.isInteger(index) || !sections[index]) throw invalidSection();
    if (!patch || typeof patch!=='object' || Array.isArray(patch)) throw Error(t('Проверьте параметры части.','Check the section settings.'));
    const part=sections[index];
    const {name=part.name,times=part.times}=patch;
    const cue=patch.editableCue!==undefined ? withCue(part,patch.editableCue) :
      (patch.cue===undefined ? part.cue : patch.cue);
    const invalid=s=>typeof s!=='string'||/[\x00-\x08\x0a-\x1f\x7f\u2028\u2029]/.test(s);
    if (invalid(name) || !name.trim() || /[\[\]·]/.test(name)) throw Error(t('Введите название без скобок, знака «·» и переносов строки.',
      'Enter a section name without brackets, the “·” character or line breaks.'));
    if (!['string','number'].includes(typeof times) || !/^[1-9]\d?$/.test(String(times))) throw Error(t('Число проходов должно быть от 1 до 99.',
      'Enter a pass count from 1 to 99.'));
    if (invalid(cue)) throw invalidCue();
    const next={name:name.trim(),times:Number(times),cue:cue.trim(),explicitTimes:part.explicitTimes};
    if (part.ref) {
      if (patch.inherit===true) {next.explicitTimes=false;next.times=1;}
      else if (patch.inherit===false || patch.times!==undefined) next.explicitTimes=true;
    } else if (patch.times!==undefined && next.times<part.root?.minPasses) {
      throw Error(t('По вольтам нужно не меньше '+part.root.minPasses+' проходов.',
        'These endings require at least '+part.root.minPasses+' passes.'));
    } else if (next.times!==part.times) next.explicitTimes=next.times>1;
    if (next.name===part.name && next.times===part.times && next.cue===part.cue && next.explicitTimes===part.explicitTimes) return source;

    // A reference belongs to the actual definition resolved by the parser,
    // not every definition that happens to have the same title.
    const changes=new Map([[part,next]]);
    if (part.root && next.name!==part.name) {
      for (const sec of sections) {
        if (sec.ref!==part) continue;
        const alias=sec.alias;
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
      if (parsed.length!==sections.length || (wanted && (actual.name!==wanted.name || actual.times!==wanted.times ||
          actual.explicitTimes!==(wanted.explicitTimes??sec.explicitTimes) || actual.cue!==wanted.cue))) {
        throw Error(t('Проверьте название и пометку. В них есть служебные знаки цифровки.',
          'Check the section name and cue for characters reserved for chart notation.'));
      }
      const expectedRef=sec.ref && parsed[ids.get(sec.ref)];
      if (sec===part && sec.ref && actual.ref!==expectedRef && !actual.alias) {
        // Giving just a return its own label must not remove its music.
        // A name containing a delimiter may not be representable as a reference.
        const reference=t('как ','as ')+sec.ref.name;
        if (reference.match(aliasPattern)?.[1]===sec.ref.name) {
          const cue=reference+(next.cue?', '+next.cue:'');
          return editSection(source,index,{...next,cue,inherit:!next.explicitTimes});
        }
      }
      if (sec===part && patch.editableCue!==undefined && (actual.editableCue!==patch.editableCue.trim() ||
          sec.from!==actual.from || sec.to!==actual.to || !!sec.ref!==!!actual.ref))
        throw Error(t('Пометка меняет повтор части. Измените ссылку или диапазон в режиме «Текст».',
          'This cue changes the repeat. Edit the section reference or bar range in Text mode.'));
      if ((sec!==part || sec.ref) && actual.ref!==expectedRef) {
        throw Error(t('Это название изменит порядок повторов. Выберите другое.',
          'This name would change which section is repeated. Choose a different name.'));
      }
    }
    return result;
  }
  // Construct a nested repeat tree. The first volta is inside :|, later alternatives follow it.
  function compile(sec) {
    const root=newGroup(sec.times),stack=[root];
    let pending=null, afterAlt=null, ignoredDepth=0, implicitDepth=0;
    const top=()=>stack[stack.length-1];
    const lane=()=>afterAlt || top().alts.at(-1)?.items || top().main;
    // A standalone instruction between :| and the next ending belongs at
    // the start of that ending. If none follows, keep it after the repeat.
    let held=[];
    const release=()=>{
      if(!held.length) return;
      const items=lane();
      for(const item of held) items.push(item);
      held=[];
    };
    for (const op of sec.ops) {
      if (op.type==='eol') {afterAlt=null;continue;}
      if (op.type==='note' && pending && !afterAlt) {held.push(op);continue;}
      if (op.type==='ending') {
        const owner=pending || top();
        const alt={passes:op.passes,items:held};
        held=[];
        owner.alts.push(alt);
        owner.times=Math.max(owner.times,2,...op.passes.slice(0,99));
        if (pending) afterAlt=alt.items;
        continue;
      }
      release();
      if (op.type==='double') {afterAlt=null;pending=null; continue;}
      if (!afterAlt) pending=null;
      if (op.type==='open') {
        if (stack.length>=maxDepth) {sec.overDepth=true;ignoredDepth++;continue;}
        const g=newGroup(2);
        lane().push(g);stack.push(g);afterAlt=null;
      } else if (op.type==='close') {
        if (ignoredDepth) {ignoredDepth--;continue;}
        let g;
        if (stack.length>1) g=stack.pop();
        else if (root.alts.length) g=root;
        else {
          // Each unmatched :| wraps all preceding music in a new group,
          // even though no opening signs were pushed onto the stack.
          if (++implicitDepth>=maxDepth) {sec.overDepth=true;continue;}
          g=newGroup();g.main=root.main;root.main=[g];
        }
        g.times=Math.max(op.times,...g.alts.flatMap(a=>a.passes).slice(0,99));
        if (g.alts.length) pending=g;
        afterAlt=null;
      } else lane().push(op);
    }
    release();
    // Annotate source bars for compact display without changing their offsets.
    const mark = (g,main) => {
      const walk = list => list.flatMap(x=>x.type==='bar'?[x]:x.main?mark(x,false):[]);
      const body=walk(g.main);
      const seen=new Set();
      let minPasses=2;
      const endings=g.alts.map(a=>{
        const rows=walk(a.items);
        if(!rows.length) sec.endingConflict=true;
        for(const pass of a.passes){
          if(seen.has(pass)) sec.endingConflict=true;
          seen.add(pass);
          minPasses=Math.max(minPasses,pass);
        }
        const volta=a.passes.join(',');
        rows.forEach(b=>{b.volta=volta;b.localVolta=!main;});
        if (rows.length) {rows[0].voltaFirst=true;rows.at(-1).voltaLast=true;}
        return rows;
      });
      if(endings.length){
        if(!seen.has(1)) sec.endingConflict=true;
        g.minPasses=minPasses;
      }
      // Match within a single repeat. Count bars, not chords, meter changes or cues.
      if(endings.length===2 && endings[0].length && endings[0].length===endings[1].length
          && endings[0][0].volta==='1' && endings[1][0].volta==='2'
          && g.alts.every(a=>a.items.every(item=>!item.main))){
        endings[0][0].pairedLength=endings[0].length;
        endings[1][0].underFirst=true;
      }
      const first=body[0]||endings[0]?.[0],last=endings[0]?.at(-1)||body.at(-1);
      if (g.times>1 && first && last && !(main && !endings.length && (first.begin||last.finish))) {
        if (!first.begin) first.begin=true;
        last.finish=true;
        if (endings.length) last.minPasses=minPasses;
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
    const linear = (group,times,from=0,to=Infinity) => {
      const items=[];
      let position=0;
      const walk=list=>{
        for (const it of list) {
          if (--work<0 || remaining<=0 || position>to) break;
          if (it.main) {visit(it,it.times);continue;}
          // A skipped bar must not become the source for a later % sign.
          if(it.type==='bar') position++;
          if(position<from || position>to) continue;
          const text=it.type==='bar' && /^(?:%|𝄎)$/.test(it.text) && previous ? previous : it.text;
          items.push({...it,text,run:serial});
          if (it.type==='bar') previous=text;
          remaining--;
        }
      };
      function visit(g,n) {
        for (let pass=1;pass<=n && --work>0 && remaining>0 && position<=to;pass++) {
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
        items=linear(root,effectiveTimes(sec),sec.from,sec.to);
        if (sec.ref) items.push(...sec.items);
      }
      result.push({...sec,items});
    }
    return {sections:result,limited:remaining<=0||work<=0};
  }
  // Match the standalone key caption recognized by Obsidian's importer.
  // Never search for pitch names inside free text, headings or bar cues.
  function shiftedCaption(text,n) {
    if(!(n%12)) return text;
    const m=/^((?:тональность|key)(?:\s*[:=—–-]\s*|\s+))([^·,;|%]+?)(?=\s*(?:[·,;|%]|$))/i.exec(text);
    if(!m) return text;
    const key=transposeKey(m[2],n);
    return key ? m[1]+key+text.slice(m[0].length) : text;
  }
  function transpose(source, semitones, key) {
    const n=Math.trunc(semitones)||0;
    if (!(n%12)) return source;
    const spell=spelling(key,n);
    let out='',p=0;
    for (const part of parse(source).sections) {
      for(const {type,kind,start,text} of part.items) {
        if(type!=='bar' && kind!=='line') continue;
        const moved=type==='bar' ? shifted(text,n,spell) : shiftedCaption(text,n);
        if(moved===text) continue;
        out+=source.slice(p,start)+moved;
        p=start+text.length;
      }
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
    el.setAttribute('aria-label',t('Изменить пометку · ','Edit cue · ')+el.textContent);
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
    // The final placeholder is visual only. Parsing a fictitious chord here
    // would change the return's reference, pass count and cue indices.
    if(onBar && !expanded && opts.insertOffset===source.length){
      if(!chart.sections.length) chart.sections.push(heading('',''));
      chart.sections.at(-1).items.push({type:'bar',line:Infinity,start:source.length,text:''});
    }
    const score=document.createElement('div');
    score.className='sc-score'+(onBar?' sc-edit':'');
    score.style.setProperty('--sc-fs',Math.max(12,Math.min(96,Number(fontSize)||24))+'px');
    for (const warning of parsed.warnings) note(score,'!'+warning);
    const renderRow=(block,items,offset) => {
      if (!items.length) return;
      const row=node(block,'div','row');
      // Keep every column the same width, with no dummy bars in the editor.
      row.style.setProperty('--sc-n',cols);
      const top=!expanded && items.some(b=>b.volta || b.count);
      items.forEach((b,i)=>{
        const selected=selectedOffsets.has(b.start);
        const placeholder=onBar && opts.insertOffset===b.start;
        // A bar with a cue has two sibling controls, never nested buttons.
        const separate=onBar && opts.onCue && b.cue;
        const el=node(row,onBar && !separate && !placeholder?'button':'div','bar');
        if(!i && offset) el.style.setProperty('--sc-col',offset+1);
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
        if (placeholder) {
          el.classList.add('sc-insertion');
          el.setAttribute('role','status');
          el.setAttribute('aria-label',t('Место для нового такта','New bar position'));
          label.textContent='+';
        } else if (onBar) {
          const button=separate?label:el;
          button.type='button';
          button.dataset.start=String(b.start);
          button.setAttribute('aria-label',t('Такт ','Bar ')+text);
          button.setAttribute('aria-pressed',String(selected));
          button.addEventListener('click',()=>onBar(barData(b)));
        }
        if (!expanded && b.begin) label.classList.add('sc-start');
        if (!expanded && b.finish) label.classList.add('sc-end');
        if (!expanded && i && items[i-1].finish) label.classList.add('sc-after');
        if(placeholder) return;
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
        const times=sec.ref?effectiveTimes(sec):sec.times;
        if (!expanded && (times>1 || sec.ref && sec.explicitTimes)) node(title,'span','repeat','×'+times);
        if(sec.prefix) note(block,sec.prefix.replace(/[\s,·]+$/,''));
        note(block,sec.editableCue,opts.onCue,sec.cueIndex);
      }
      let row=[],offset=0,firstEndingColumn=0;
      const flush=()=>{renderRow(block,row,offset);row=[];offset=0;};
      for (let ix=0;ix<sec.items.length;ix++) {
        const item=sec.items[ix];
        if (item.type==='note') {
          const label=item.kind==='line'?shiftedCaption(item.text,steps):item.text;
          flush();note(block,label,opts.onCue,item.cueIndex);continue;
        }
        if(!expanded && item.underFirst){
          flush();
          offset=firstEndingColumn;
        }
        const last=row.at(-1);
        // Other short adjacent endings can still share a line.
        let pair=!expanded && item.volta && last?.volta && item.volta!==last.volta;
        if (pair) {
          let n=1;
          while (n<=cols && sec.items[ix+n]?.line===item.line && sec.items[ix+n].volta===item.volta) n++;
          pair=offset+row.length+n<=cols;
        }
        if (offset+row.length===cols || (!expanded && last && item.line!==last.line && !pair)) flush();
        if(!expanded && item.pairedLength){
          // Keep the first ending together if it would straddle a line break.
          if(row.length && offset+row.length+item.pairedLength>cols) flush();
          firstEndingColumn=offset+row.length;
        }
        row.push(item);
      }
      flush();
    }
    if (chart.limited) note(score,t('!Слишком много повторов. Показано начало цифровки.',
      '!Too many repeats. Only the beginning of the chart is shown.'));
    opts.decorate?.(score);
    host.replaceChildren(score);
    return parsed.bars.map(barData);
  }
  const resolvedRepeats=(source,sec)=>sec.items.filter(it=>
    it.type==='bar' && /^(?:%|𝄎)$/.test(source.slice(it.start,it.end))).map(it=>it.text);
  // Keep occurrences in their performed section, including repeats reached
  // through an alias or a slice. The Form tracks these sections across edits.
  function sectionRepeatValues(source){
    if(!source.includes('%') && !source.includes('𝄎')) return [];
    return played(parse(source)).sections.filter(sec=>sec.name).map(sec=>resolvedRepeats(source,sec));
  }
  globalThis.Score=Object.freeze({
    render,transpose,normalizeKey,transposeKey,editSection,sectionLayout,joinSection,reorderSections,copySection,deleteSection,
    warnings:source=>parse(source).warnings, endingConflict:source=>parse(source).endingConflict,
    editCue,cues:source=>parse(source).cues.map(cue=>cueText(cue.text)),
    sections:source=>namedSections(source).map(sectionData),
    bars:source=>parse(source).bars.map(barData),
    sectionRepeatValues,
    repeatValues:source=>played(parse(source)).sections.flatMap(sec=>resolvedRepeats(source,sec)),
    expand:source=>played(parse(source)).sections.flatMap(sec=>sec.items.filter(it=>it.type==='bar').map(it=>it.text))
  });
})();
