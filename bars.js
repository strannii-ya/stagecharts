/* Touch editor. Work against offsets in the source so cues, comments and spacing survive edits. */
(() => {
  'use strict';
  const NL = '\n';
  const before = (s, i) => s.slice(s.lastIndexOf(NL, i - 1) + 1, i);
  const after = (s, i) => s.slice(i).split(NL, 1)[0];
  const replace = (s, a, b, text) => s.slice(0, a) + text + s.slice(b);
  const newLine = (s, blank = false) => !s ? '' : (s.endsWith(NL) ? '' : NL) + (blank && !s.endsWith(NL + NL) ? NL : '');
  const openSign = /\|:[ \t]*$/;
  const times = /^[ \t]+(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=\s*(?:%c)?$)/i;
  const closeSign = /^[ \t]*:\|(?:[ \t]*(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s|]))?/i;
  const ending = /(?:^|(?<=\|))[ \t]*(\d+:)[ \t]*$/;
  function group(s, bars, lo, hi) {
    const a=bars[lo].start, z=bars[hi].end;
    const left=before(s,a), right=after(s,z);
    if (openSign.test(left)) return right.match(closeSign);
    if (/^\s*\|?\s*$/.test(left) && !s.slice(a,z).includes(NL))
      return right.match(times);
    return null;
  }
  function repeatEdit(s, bars, lo, hi, count) {
    const a = bars[lo].start, z = bars[hi].end;
    const left = before(s, a), right = after(s, z), middle = s.slice(a, z);
    if (middle.includes(NL) && globalThis.Score.sections(middle).length) throw Error('Выберите такты одной части.');
    if (/:\||\|:/.test(middle)) throw Error('Внутри уже есть реприза. Измените её в тексте.');
    const existing = group(s,bars,lo,hi);
    if (existing && !openSign.test(left)) return replace(s,z,z+existing[0].length,count?' x'+count:'');
    const start = left.match(openSign), end = right.match(closeSign);
    if (!!start !== !!end) throw Error('Выберите репризу целиком.');
    if (start && end) {
      if (count) return replace(s, z, z + end[0].length, ' :|' + (count > 2 ? ' x' + count : ''));
      const prev = bars[lo - 1], next = bars[hi + 1];
      const pre = prev && !s.slice(prev.end, a).includes(NL) ? '| ' : '';
      const post = next && !s.slice(z, next.start).includes(NL) ? ' |' : '';
      return replace(s, a - start[0].length, z + end[0].length, pre + middle + post);
    }
    if (!count) throw Error('Выберите такты от начала до конца репризы.');
    const l = left.match(/(?<!:)\|[ \t]*$/)?.[0] || '';
    const r = right.match(/^[ \t]*\|(?!:)/)?.[0] || '';
    if (/[xх×]\d+\s*$/i.test(right) || /[xх×]\d+\s*\n/i.test(middle))
      throw Error('В этих строках уже есть повтор. Измените его в тексте.');
    let prefix = l && !/\s$/.test(left.slice(0, -l.length)) && l.length < left.length ? ' ' : '';
    let suffix = r && /^\S/.test(right.slice(r.length)) ? ' ' : '';
    return replace(s, a - l.length, z + r.length, prefix + '|: ' + middle + ' :|' + (count > 2 ? ' x' + count : '') + suffix);
  }
  function deleteBar(s, b) {
    const left = before(s,b.start), right = after(s,b.end);
    const prev = left.match(/[ \t]*(?<!:)\|[ \t]*$/), next = right.match(/^[ \t]*\|(?!:)[ \t]*/);
    if (next && right.slice(next[0].length).trim()) return replace(s, b.start, b.end + next[0].length, '');
    if (prev && left.slice(0, -prev[0].length).trim()) return replace(s, b.start - prev[0].length, b.end, '');
    if (/^\s*\|?\s*$/.test(left) && /^\s*\|?\s*(%c)?\s*$/.test(right))
      return replace(s, b.start - left.length, b.end + right.length + 1, '');
    throw Error('У такта есть знаки или пометки. Удалите его в тексте.');
  }

  function mount(host, { text = '', onChange, layout = {} }) {
    const S = globalThis.Score;
    let src = text, bars = S.bars(src), index = -1, last = -1, count = 2;
    let mode = 'idle', insertAt = null, field, sectionCount, errorBox, heading, replaceFirst = true;
    const el = (parent, tag, cls, label) => {
      const node = document.createElement(tag);
      if (cls) node.className = 'be-' + cls;
      if (label != null) node.textContent = label;
      parent.appendChild(node);
      return node;
    };
    const btn = (parent, label, fn, cls, aria) => {
      const b = el(parent,'button',cls,label);
      b.type = 'button';
      if (aria) b.setAttribute('aria-label', aria);
      b.onclick = () => { if (errorBox) errorBox.textContent = ''; try { fn(); } catch(e) { warn(e.message); } };
      return b;
    };
    const input = (parent,label,value,placeholder) => {
      const i = el(parent,'input','input');
      i.setAttribute('aria-label',label);
      i.type = 'text'; i.value = value; i.placeholder = placeholder;
      i.spellcheck = false; i.autocomplete = 'off'; i.autocapitalize = 'off';
      i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); finish(); } });
      return i;
    };
    host.replaceChildren();
    const root = el(host,'div','root');
    const chart = el(root,'div','chart');
    const tray = el(root,'div','tray');
    tray.setAttribute('role','group');
    tray.setAttribute('aria-label','Правка тактов');
    const warn = msg => { errorBox.textContent = msg; return false; };
    const syncCount = () => {
      const m = group(src,bars,Math.min(index,last),Math.max(index,last));
      count = m ? Math.max(2,Number(m[1]||m[2]||2)) : 2;
    };
    const selection = () => {
      if (index < 0 || insertAt) return [];
      const end = mode === 'repeat' ? last : index;
      return bars.slice(Math.min(index,end),Math.max(index,end)+1).map(b=>b.start);
    };
    function scrollSelected() {
      requestAnimationFrame(() => {
        if (!root.isConnected) return;
        const chosen = chart.querySelectorAll('.sc-selected, [aria-pressed=true], [aria-selected=true]');
        const node = insertAt ? null : chosen[last < index ? 0 : chosen.length-1];
        const trg = node || (insertAt ? chart.lastElementChild : null);
        if (!trg) return;
        const r = trg.getBoundingClientRect(), limit = tray.getBoundingClientRect().top - 12;
        if (r.bottom > limit) window.scrollBy(0, r.bottom - limit);
        else if (r.top < 78) window.scrollBy(0, r.top - 78);
      });
    }
    function draw() {
      chart.replaceChildren();
      if (!src.trim()) {
        if (!insertAt && mode !== 'section') {
          el(chart,'div','empty','Добавьте часть или начните с первого такта.');
        }
      } else {
        S.render(chart, src, { fontSize: 21, columns: 4, ...layout, selected: selection(), onBar: pick });
      }
    }
    function commit(value, parsed) {
      if (value === src) return;
      src = value; bars = parsed || S.bars(value); onChange(value);
    }
    function close() {
      mode = 'idle'; insertAt = null; field = null; index = last = -1;
      draw(); controls();
    }
    function finish() { if (flush()) close(); }
    function flush() {
      if (mode === 'section' || mode === 'cue') {
        const name = field.value.trim();
        if (!name) return true;
        if (mode === 'section' && /[\[\]]/.test(name)) return warn('Введите название без скобок.');
        const part = mode === 'section';
        const times = part ? Number(sectionCount.value) : 1;
        const names = part ? name.split(/->|→/).map(s=>s.trim()) : [];
        if (names.some(item=>!item)) return warn('Введите название с каждой стороны стрелки.');
        const title = names.map(item=>'['+item+']').join(' -> ') + (times > 1 ? ' x' + times : '');
        commit(src + newLine(src,part) + (part ? title : '!' + name.replace(/^!+|!+$/g,'') + '!'));
        field.value = ''; draw();
      }
      if (mode === 'chords') {
        if (insertAt && !field.value.trim()) return true;
        return applyChord(true);
      }
      return true;
    }
    function pick(bar) {
      if (!flush()) return;
      const n = bars.findIndex(b=>b.start === bar.start);
      if (n < 0) return;
      if (mode === 'repeat') {
        if (S.sections(src.slice(bars[Math.min(index,n)].start,bars[Math.max(index,n)].end)).length)
          return warn('Реприза должна быть внутри одной части.');
        last = n; syncCount();
      } else {
        mode = 'chords'; index = last = n; insertAt = null;
      }
      draw(); controls(); scrollSelected();
    }
    function append(afterBar = false) {
      if (!flush()) return;
      if (insertAt) return warn('Введите аккорд для нового такта.');
      if (afterBar && bars[index]) {
        const b = bars[index];
        insertAt = {offset:b.end, prefix:' | '};
      } else {
        insertAt = {offset:src.length, prefix:newLine(src)};
      }
      mode = 'chords'; draw(); controls();
      if (!afterBar) scrollSelected();
    }
    function applyChord(strict) {
      const v = field.value.trim();
      const fail = () => strict ? warn('Здесь нужен один такт. Например, Am G или N.C.') : false;
      if (!v || /[|\[\]:]/.test(v)) return fail();
      const target = insertAt ? insertAt.offset : bars[index].start;
      const end = insertAt ? target : bars[index].end;
      const prefix = insertAt ? insertAt.prefix : '';
      const next = replace(src,target,end,prefix+v);
      if (next === src && !insertAt) return true;
      const list = S.bars(next);
      const n = list.findIndex(b=>b.start === target+prefix.length && b.end === b.start+v.length);
      if (n < 0 || list.length !== bars.length + (insertAt ? 1 : 0)) return fail();
      insertAt = null; index = last = n;
      commit(next,list);
      if (heading) heading.textContent = 'Такт ' + (index + 1);
      errorBox.textContent = ''; draw(); scrollSelected(); return true;
    }
    function key(k) {
      let val = field.value.trimEnd();
      if (k === '⌫') val = val.slice(0,-1);
      else if (k === '%' || k === 'N.C.') val = k;
      else if (/^[A-G]$/.test(k)) {
        if (replaceFirst || /^(%|N\.C\.)$/.test(val)) val = '';
        val += (!val || val.endsWith('/') ? '' : ' ') + k;
      } else {
        if (!val) return warn('Сначала выберите ноту.');
        val += k === '♭' ? 'b' : k === '♯' ? '#' : k;
      }
      field.value = val; replaceFirst = false; applyChord(false);
    }
    function setMode(next) {
      if (!flush()) return;
      if (insertAt && next !== 'chords') return warn('Сначала введите аккорд.');
      mode = next; last = index;
      if (mode === 'repeat') syncCount();
      controls(); draw(); scrollSelected();
    }
    function tabs() {
      const line = el(tray,'div','tabs');
      for (const [id,label] of [['chords','Аккорды'],['bar','Такт'],['repeat','Реприза']]) {
        const b = btn(line,label,()=>setMode(id));
        b.setAttribute('aria-pressed',String(mode === id));
      }
      btn(line,mode==='repeat'?'Отмена':'Готово',finish,'done');
    }
    function chordPad() {
      const row = el(tray,'div','row');
      heading = el(row,'span','sub',insertAt ? 'Новый такт' : 'Такт ' + (index + 1));
      field = input(row,'Аккорды такта',insertAt?'':bars[index].text,'Am D/F#');
      replaceFirst = true;
      field.oninput = () => { replaceFirst = false; applyChord(false); };
      btn(row,'+',()=>append(true),'plus','Новый такт справа');
      const pad = el(tray,'div','keys');
      for (const k of ['C','D','E','F','G','A','B','♭','♯','m','7','maj7','sus4','/','6','9','dim','add9','%','N.C.','⌫'])
        btn(pad,k,()=>key(k),/^[A-G]$/.test(k)?'note':'key',k==='⌫'?'Стереть символ':null);
      btn(row,'×',close,'x','Закрыть клавиатуру. Сохранены все готовые такты');
    }
    function barPad() {
      const b = bars[index];
      el(tray,'div','sub','Такт ' + (index+1) + ' · ' + b.text);
      const pad = el(tray,'div','options');
      const update = (s, change = 0) => {
        const list = S.bars(s);
        if (list.length !== bars.length + change) return warn('Уточните границы такта в тексте.');
        commit(s,list); close();
      };
      btn(pad,'+ Такт',()=>append(true));
      btn(pad,'Дублировать',()=>update(replace(src,b.end,b.end,' | '+b.text),1));
      btn(pad,'Удалить',()=>update(deleteBar(src,b),-1),'danger');
      const v = before(src,b.start).match(ending);
      for (const n of [1,2]) {
        const active = v && v[1]===n+':';
        btn(pad,(active?'Снять ':'')+n+'-ю вольту',()=>{
          const from = v ? b.start - v[0].length + v[0].indexOf(v[1]) : b.start;
          update(replace(src,from,b.start,active?'':n+': '));
        }).setAttribute('aria-pressed',String(!!active));
      }
      const accented = />$/.test(b.text);
      btn(pad,accented?'Снять >':'Акцент >',()=>update(replace(src,b.start,b.end,accented?b.text.replace(/\s*>$/,''):b.text+' >')));
    }
    function repeatPad() {
      const lo = Math.min(index,last), hi = Math.max(index,last);
      const has = group(src,bars,lo,hi);
      el(tray,'div','sub',lo===hi ? 'Такт '+(index+1)+' · Коснитесь последнего такта' : 'Такты '+(lo+1)+'–'+(hi+1)+' · Выберите число проходов');
      const row = el(tray,'div','repeat');
      const apply = num => {
        const s = repeatEdit(src,bars,lo,hi,num);
        const parsed = S.bars(s);
        if (bars.length!==parsed.length || parsed.some((b,i)=>b.text!==bars[i].text))
          return warn('Эти границы неоднозначны. Уточните повтор в тексте.');
        commit(s,parsed); close();
      };
      btn(row,'−',()=>{count=Math.max(2,count-1);controls();},null,'Меньше проходов').disabled = count <= 2;
      el(row,'span','count','×'+count);
      btn(row,'+',()=>{count=Math.min(99,count+1);controls();},null,'Больше проходов').disabled = count >= 99;
      if (has) btn(row,'Снять',()=>apply(0),'danger');
      btn(row,has?'Изменить':'Поставить',()=>apply(count),'primary');
    }
    function promptPad() {
      const part = mode === 'section', row = el(tray,'div','row');
      const title = part?'Название части':'Подсказка';
      field = input(row,title,'',part?'Название части':'Например, вступает бас');
      if (part) {
        sectionCount = el(row,'select','section-count');
        sectionCount.setAttribute('aria-label','Число проходов части');
        for (const n of [1,2,3,4,5,6,7,8,10,12,16,24,32])
          el(sectionCount,'option',null,'×'+n).value=String(n);
      }
      function create(withBars) {
        if (!field.value.trim()) return warn('Заполните поле.');
        const chain=part && /->|→/.test(field.value);
        if (!flush()) return;
        close();
        if (part && withBars && !chain) append();
        else chart.lastElementChild?.lastElementChild?.scrollIntoView({block:'nearest'});
      }
      btn(row,'Добавить',()=>create(true),'primary');
      btn(row,'×',close,'x','Отменить');
      if (part) {
        const pad = el(tray,'div','options');
        for (const name of ['Интро','Куплет','Предприпев','Припев','Бридж','Кода'])
          btn(pad,name,()=>{
            const prefix=field.value.match(/^.*(?:->|→)/)?.[0];
            field.value=prefix?prefix+' '+name:name;
          });
        const actions=el(tray,'div','part-actions');
        btn(actions,'→ Ещё часть',()=>{
          const title=field.value.trim();
          if (!title || /(?:->|→)$/.test(title)) return warn('Сначала введите название части.');
          field.value=title+' → ';
          field.scrollLeft=field.scrollWidth;
        });
        btn(actions,'Без аккордов',()=>create(false));
      }
    }
    function controls() {
      tray.replaceChildren(); heading = field = null;
      if (mode === 'idle') {
        if (bars.length) el(tray,'div','sub','Коснитесь такта для правки');
        const row = el(tray,'div','idle');
        btn(row,'+ Часть',()=>setMode('section'));
        btn(row,'+ Пометка',()=>setMode('cue'));
        btn(row,'+ Такт',()=>append(),'primary');
      } else if (mode==='section' || mode==='cue') promptPad();
      else {
        tabs();
        if (mode==='chords') chordPad();
        if (mode==='bar') barPad();
        if (mode==='repeat') repeatPad();
      }
      errorBox = el(tray,'div','error');
      errorBox.setAttribute('role','alert');
    }
    draw(); controls();
    return {flush};
  }
  globalThis.BarEditor = {mount};
})();
