/* Touch editor. Work against offsets in the source so cues, comments and spacing survive edits. */
(() => {
  'use strict';
  const t = globalThis.stagechartsTranslate || (ru => ru);
  const barLabel = n => t('Такт ', 'Bar ') + n;
  const repeatAction = existing => existing ? t('Изменить', 'Update') : t('Поставить', 'Set repeat');
  const endLabel = () => t('Новая строка в конце цифровки', 'New row at the end of the chart');
  const NL = '\n';
  const before = (s, i) => s.slice(s.lastIndexOf(NL, i - 1) + 1, i);
  const after = (s, i) => s.slice(i).split(NL, 1)[0];
  const replace = (s, a, b, text) => s.slice(0, a) + text + s.slice(b);
  const newLine = (s, blank = false) => !s ? '' : (s.endsWith(NL) ? '' : NL) + (blank && !s.endsWith(NL + NL) ? NL : '');
  const openSign = /\|:[ \t]*$/;
  const times = /^[ \t]+(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=\s*(?:%c\s*)?$)/i;
  const closeSign = /^[ \t]*:\|(?:[ \t]*(?:[xх×]\s*(\d{1,2})|(\d{1,2})[xх×])(?=$|[\s|]))?/i;
  // Chord entry uses b.end. Structural operations keep the cue with its bar.
  const barStart = b => b.ending?.start ?? b.start;
  const barEnd = b => b.cueEnd ?? b.end;
  const cueOf = (s,b) => s.slice(b.end,barEnd(b));
  function leftBarline(left) {
    const m = left.match(/\|[ \t]*$/);
    if (!m || left[m.index-1] === ':' || left[m.index-1] === '|') return '';
    return m[0];
  }
  function group(s, bars, lo, hi) {
    const a=barStart(bars[lo]), z=barEnd(bars[hi]);
    const left=before(s,a), right=after(s,z);
    const explicit=openSign.test(left);
    if (!explicit && (!/^\s*\|?\s*$/.test(left) || s.slice(a,z).includes(NL))) return null;
    // The trailing barline in "| C | G | x3" belongs to the row, not to x3.
    const trail=explicit ? '' : (right.match(/^[ \t]*\|/)?.[0] || '');
    const marker=right.slice(trail.length).match(explicit ? closeSign : times);
    if (!marker) return null;
    const minimum=bars.slice(lo,hi+1).reduce((n,b)=>Math.max(n,b.minPasses||0),2);
    return {explicit,minimum,count:Math.max(minimum,Number(marker[1]||marker[2]||2)),
      offset:z+trail.length,token:marker[0]};
  }
  function repeatEdit(s, bars, lo, hi, count) {
    const a = barStart(bars[lo]), z = barEnd(bars[hi]);
    const left = before(s, a), right = after(s, z), middle = s.slice(a, z);
    if (middle.includes(NL) && globalThis.Score.sections(middle).length) throw Error(t('Выберите такты одной части.', 'Select bars in the same section.'));
    if (/:\||\|:/.test(middle)) throw Error(t('Внутри уже есть реприза. Измените её в тексте.', 'The selection contains a repeat. Edit it in Text mode.'));
    const existing = group(s,bars,lo,hi);
    // Leaving an ending behind moves it to the enclosing section, making
    // unrelated bars repeat. Likewise, never capture an ending in a new group.
    if (bars.slice(lo,hi+1).some(b=>b.volta) && (!existing || !count))
      throw Error(t('У тактов есть вольты. Измените границы репризы вместе с вольтами в режиме «Текст».', 'These bars have alternate endings. Edit the repeat signs and endings together in Text mode.'));
    if (existing && count && count < existing.minimum)
      throw Error(t('По вольтам нужно не меньше ' + existing.minimum + ' проходов.',
        'These endings require at least ' + existing.minimum + ' passes.'));
    if (existing && !existing.explicit) {
      const {offset,token}=existing;
      return replace(s,offset,offset+token.length,count?token.replace(/\d+/,String(count)):'');
    }
    const start = left.match(openSign), end = right.match(closeSign);
    if (!!start !== !!end) throw Error(t('Выберите репризу целиком.', 'Select the entire repeat.'));
    if (start && end) {
      const prefix=left.slice(0,-start[0].length), suffix=right.slice(end[0].length);
      const space=end[0].slice(0,end[0].indexOf(':'));
      if (count) {
        const tail=count>2 ? ' x'+count+(/^[^\s|]/.test(suffix)?' ':'') : '';
        return replace(s,z,z+end[0].length,space+':|'+tail);
      }
      const pre = prefix.trim() && !/\|\s*$/.test(prefix) ? '|'+start[0].slice(2) : '';
      const post = /^\s*(?:\||%c\s*$|$)/i.test(suffix) ? '' : space+'|';
      return replace(s, a - start[0].length, z + end[0].length, pre + middle + post);
    }
    if (!count) throw Error(t('Выберите такты от начала до конца репризы.', 'Select all bars from the start to the end of the repeat.'));
    const l = leftBarline(left);
    const r = right.match(/^[ \t]*\|(?![:|])/)?.[0] || '';
    if (/[ \t](?:[xх×][ \t]*\d{1,2}|\d{1,2}[xх×])[ \t]*(?:%c[ \t]*)?\r?$/im.test(middle+right))
      throw Error(t('В этих строках уже есть повтор. Измените его в тексте.', 'These lines already have a repeat. Edit it in Text mode.'));
    let prefix = l && !/\s$/.test(left.slice(0, -l.length)) && l.length < left.length ? ' ' : '';
    let suffix = r && /^\S/.test(right.slice(r.length)) ? ' ' : '';
    return replace(s, a - l.length, z + r.length, prefix + '|: ' + middle + ' :|' + (count > 2 ? ' x' + count : '') + suffix);
  }
  function deleteBar(s, b) {
    const z = barEnd(b);
    const left = before(s,b.start), right = after(s,z);
    const prev = leftBarline(left), next = right.match(/^[ \t]*\|(?![:|])[ \t]*/);
    if (next && right.slice(next[0].length).trim()) return replace(s, b.start, z + next[0].length, '');
    if (prev) {
      const prefix = left.slice(0,-prev.length).trimEnd();
      if (prefix) return replace(s, b.start - left.length + prefix.length, z, '');
    }
    if (/^\s*\|?\s*$/.test(left) && /^\s*\|?\s*(%c)?\s*$/.test(right))
      return replace(s, b.start - left.length, z + right.length + 1, '');
    throw Error(t('У такта есть знаки или пометки. Удалите его в тексте.', 'This bar has markings or cues. Delete it in Text mode.'));
  }

  function mount(host, { text = '', onChange, onDraftChange, layout = {}, scrollInChart = false }) {
    const S = globalThis.Score;
    const doc = host.ownerDocument;
    let src = text, bars = S.bars(src), index = -1, last = -1, count = 2;
    let mode = 'idle', insertAt = null, field, sectionCount, errorBox, heading, replaceFirst = true;
    // The chart previews a valid field, but only flush() hands it to the owner.
    // An incomplete slash chord must never write its previously valid prefix.
    let preview = null, repeatCount = 2, repeatExists = false;
    const steps = [];
    const el = (parent, tag, cls, label) => {
      const node = doc.createElement(tag);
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
    tray.setAttribute('aria-label',t('Правка тактов', 'Bar editor'));
    const warn = msg => { errorBox.textContent = msg; return false; };
    const syncCount = (keepCount = false) => {
      const m = group(src,bars,Math.min(index,last),Math.max(index,last));
      repeatExists = !!m;
      repeatCount = m ? m.count : 2;
      if (!keepCount) count = repeatCount;
    };
    function hasDraft() {
      if (mode === 'repeat') return count !== repeatCount || (index !== last && !repeatExists);
      if (mode === 'chords') return field.value.trim() !== (insertAt ? '' : bars[index].text);
      return (mode === 'section' || mode === 'cue') && !!field.value.trim();
    }
    const selection = () => {
      if (preview) return [preview.list[preview.n].start];
      if (index < 0 || insertAt) return [];
      const end = mode === 'repeat' ? last : index;
      return bars.slice(Math.min(index,end),Math.max(index,end)+1).map(b=>b.start);
    };
    function scrollSelected() {
      doc.defaultView.requestAnimationFrame(() => {
        if (!root.isConnected) return;
        const chosen = chart.querySelectorAll('.sc-selected, .be-prompt-target');
        const trg = chosen[last < index ? 0 : chosen.length-1];
        if (!trg) return;
        const scroller = scrollInChart ? chart : doc.defaultView;
        const r = trg.getBoundingClientRect(), bounds = scrollInChart && chart.getBoundingClientRect();
        const limit = (bounds ? bounds.bottom : tray.getBoundingClientRect().top) - 12;
        const top = bounds ? bounds.top : 78;
        if (r.bottom > limit) scroller.scrollBy(0, r.bottom - limit);
        else if (r.top < top) scroller.scrollBy(0, r.top - top);
      });
    }
    function draw() {
      chart.replaceChildren();
      let value = preview?.value ?? src;
      const selected = selection();
      let insertOffset, onBar=pick;
      if(insertAt?.newRow && !preview){
        // An empty final row must not turn a return into a new definition.
        insertOffset=src.length;
        selected.push(insertOffset);
      } else if(insertAt && !preview){
        // Inline slots participate in line wrapping, repeats and endings.
        const {offset,prefix}=insertAt, spacer=prefix+'N.C.';
        insertOffset=offset+prefix.length;
        value=replace(src,offset,offset,spacer);
        selected.push(insertOffset);
        onBar=b=>pick({start:b.start>insertOffset?b.start-spacer.length:b.start});
      }
      if (value.trim() || insertOffset != null) {
        S.render(chart,value,{fontSize:21,columns:4,...layout,selected,onBar,insertOffset});
      } else if(mode==='idle'){
        el(chart,'div','empty',t('Добавьте часть или начните с первого такта.', 'Add a section or start with your first bar.'));
      }
      const sheet=chart.querySelector('.sc-score') || chart;
      if(mode==='idle'){
        const slot=btn(sheet,'+',()=>append(),'append-slot',t('Добавить такт в конце', 'Add bar at end'));
        slot.title=endLabel();
        slot.style.setProperty('--be-columns',String(layout.columns || 4));
      } else if(mode==='section' || mode==='cue'){
        el(sheet,'div','prompt-target',mode==='section'?t('Новая часть', 'New section'):t('Новая пометка', 'New cue'));
      } else if(mode!=='repeat' && !insertAt){
        chart.querySelector('.sc-selected')?.classList.add('be-add-after');
      }
    }
    function commit(value, parsed, history) {
      if (value === src) return;
      src = value; bars = parsed || S.bars(value); onChange(value,history);
    }
    function close() {
      mode = 'idle'; insertAt = null; field = null; index = last = -1;
      preview = null; steps.length = 0;
      draw(); controls(); onDraftChange?.();
    }
    function finish() { if (flush()) close(); }
    function flush() {
      if (mode === 'repeat' && hasDraft()){
        const action=repeatAction(repeatExists);
        return warn(t('Нажмите «'+action+'», чтобы применить репризу, или «Отмена».',
          'Tap “'+action+'” to apply the repeat, or tap “Cancel”.'));
      }
      if (mode === 'section' || mode === 'cue') {
        const name = field.value.trim();
        if (!name) return true;
        if (mode === 'section' && /[\[\]]/.test(name)) return warn(t('Введите название без скобок.', 'Enter a section name without brackets.'));
        const part = mode === 'section';
        const times = part ? Number(sectionCount.value) : 1;
        const names = part ? name.split(/->|→/).map(s=>s.trim()) : [];
        if (names.some(item=>!item)) return warn(t('Введите название с каждой стороны стрелки.', 'Enter a section name on each side of the arrow.'));
        const title = names.map(item=>'['+item+']').join(' -> ') + (times > 1 ? ' x' + times : '');
        commit(src + newLine(src,part) + (part ? title : '!' + name.replace(/^!+|!+$/g,'') + '!'));
        field.value = ''; draw(); onDraftChange?.();
      }
      if (mode === 'chords') {
        if (insertAt && !field.value.trim()) return true;
        return applyChord(true);
      }
      return true;
    }
    function pick(bar) {
      const n = (preview?.list || bars).findIndex(b=>b.start === bar.start);
      if (n < 0) return;
      if (mode === 'repeat') {
        if (S.sections(src.slice(bars[Math.min(index,n)].start,bars[Math.max(index,n)].end)).length)
          return warn(t('Реприза должна быть внутри одной части.', 'Keep the repeat within one section.'));
        last = n; syncCount(count !== repeatCount);
      } else {
        if (!flush()) return;
        mode = 'chords'; index = last = n; insertAt = null;
      }
      draw(); controls(); onDraftChange?.(); scrollSelected();
    }
    function append(afterBar = false) {
      if (!flush()) return;
      if (insertAt) return warn(t('Введите аккорд для нового такта.', 'Enter a chord for the new bar.'));
      if (afterBar && bars[index]) {
        const b = bars[index];
        insertAt = {offset:barEnd(b), prefix:' | ',number:index+2};
      } else {
        const tail=S.sectionLayout(src).at(-1);
        insertAt = {offset:src.length, prefix:newLine(src),number:bars.length+1,newRow:true,
          replaces:tail?.ref!=null?tail.name:null};
      }
      mode = 'chords'; draw(); controls();
      scrollSelected();
    }
    function applyChord(strict) {
      const v = field.value.trim();
      function reset() {
        if (preview) {
          preview = null;
          draw();
        }
        onDraftChange?.();
      }
      function fail() {
        reset();
        return strict ? warn(t('Завершите такт (например, Am G или D/F#) или отмените ввод.', 'Finish the bar (for example, Am G or D/F#) or undo the edit.')) : false;
      }
      if (!v && insertAt) {
        steps.length = 0;
        reset();
        return true;
      }
      if (!v || /[|\[\]:]/.test(v)) return fail();
      const target = insertAt ? insertAt.offset : bars[index].start;
      const end = insertAt ? target : bars[index].end;
      const prefix = insertAt ? insertAt.prefix : '';
      const next = replace(src,target,end,prefix+v);
      if (next === src && !insertAt) {
        steps.length = 0;
        errorBox.textContent = '';
        reset();
        return true;
      }
      const list = S.bars(next);
      const n = list.findIndex(b=>b.start === target+prefix.length && b.end === b.start+v.length);
      if (n < 0 || list.length !== bars.length + (insertAt ? 1 : 0)) return fail();
      errorBox.textContent = '';
      if (!strict) {
        if (preview && preview.value !== next) {
          steps.push(preview.value);
          if (steps.length > 60) steps.shift();
        }
        preview = {value:next, list, n};
        onDraftChange?.();
      } else {
        preview = null;
        insertAt = null; index = last = n;
        commit(next,list,steps.splice(0));
        if (heading) heading.textContent = barLabel(index+1);
      }
      draw(); scrollSelected(); return true;
    }
    function key(k) {
      let val = field.value.trimEnd();
      if (k === '⌫') val = val.slice(0,-1);
      else if (k === '%' || k === 'N.C.') val = k;
      else if (/^[A-G]$/.test(k)) {
        if (replaceFirst || /^(%|N\.C\.)$/.test(val)) val = '';
        val += (!val || val.endsWith('/') ? '' : ' ') + k;
      } else {
        if (!val) return warn(t('Сначала выберите ноту.', 'Choose a note first.'));
        val += k === '♭' ? 'b' : k === '♯' ? '#' : k;
      }
      field.value = val; replaceFirst = false; applyChord(false);
    }
    function setMode(next) {
      if (mode === next) return;
      if (!flush()) return;
      if (insertAt && next !== 'chords') return warn(t('Сначала введите аккорд.', 'Enter a chord first.'));
      mode = next; last = index;
      if (mode === 'repeat') syncCount();
      controls(); draw(); scrollSelected();
    }
    function tabs() {
      const line = el(tray,'div','tabs');
      for (const [id,label] of [['chords',t('Аккорды', 'Chords')],['bar',t('Такт', 'Bar')],['repeat',t('Реприза', 'Repeat')]]) {
        const b = btn(line,label,()=>setMode(id));
        b.setAttribute('aria-pressed',String(mode === id));
      }
      if (mode === 'repeat') btn(line,t('Отмена', 'Cancel'),close,'done');
      else btn(line,t('Готово', 'Done'),finish,'done');
    }
    function chordPad() {
      if(insertAt?.replaces) el(tray,'div','return-hint',t('Свои аккорды заменят возврат «'+insertAt.replaces+'».',
        'Adding chords will replace the return to “'+insertAt.replaces+'”.'));
      const row = el(tray,'div','row');
      heading = el(row,'span','sub',insertAt ? t('Новый № ', 'New bar ')+insertAt.number : barLabel(index+1));
      field = input(row,t('Аккорды такта', 'Chords in this bar'),insertAt?'':bars[index].text,'Am D/F#');
      replaceFirst = true;
      field.oninput = () => { replaceFirst = false; applyChord(false); };
      const addRight=btn(row,'+→',()=>append(true),'plus',t('Новый такт справа', 'Add bar after'));
      addRight.title=t('Добавить такт сразу после выделенного', 'Add a bar after the selected bar');
      const pad = el(tray,'div','keys');
      for (const k of ['C','D','E','F','G','A','B','♭','♯','m','7','maj7','sus4','/','6','9','dim','add9','%','N.C.','⌫'])
        btn(pad,k,()=>key(k),/^[A-G]$/.test(k)?'note':'key',k==='⌫'?t('Стереть символ', 'Delete character'):null);
      btn(row,'×',finish,'x',t('Закрыть клавиатуру. Сохранены все готовые такты', 'Close the keypad and keep completed bars'));
    }
    function moveBar(step,pad) {
      const target = index + step;
      if (!bars[target]) return;
      const lo = Math.min(index,target), hi = lo+1;
      const left = bars[lo], right = bars[hi];
      // Swap only the chords and their attached cues. Everything between the
      // two slots (including a line break, ending or heading) stays in place.
      const gap = src.slice(barEnd(left),right.start);
      const body = b => src.slice(b.start,barEnd(b));
      const value = replace(src,left.start,barEnd(right),body(right)+gap+body(left));
      const list = S.bars(value);
      if (list.length!==bars.length || list.some((item,i)=>{
        const slot = bars[i], moved = i===lo ? right : i===hi ? left : slot;
        return item.text!==moved.text || cueOf(value,item)!==cueOf(src,moved)
          || item.volta!==slot.volta || item.localVolta!==slot.localVolta
          || item.voltaFirst!==slot.voltaFirst || item.minPasses!==slot.minPasses;
      })) return warn(t('При переносе изменится разметка. Проверьте такты в режиме «Текст».', 'Moving this bar would change the notation. Check the bars in Text mode.'));

      const apply = () => {
        const focused = tray.contains(doc.activeElement);
        index = last = target;
        commit(value,list);
        draw(); controls(); scrollSelected();
        if (focused) tray.querySelector(step<0?'.be-move-left':'.be-move-right')?.focus({preventScroll:true});
      };
      if (value===src) return apply(); // still advance through identical bars
      const reasons = [];
      if (S.sections(gap.split(NL).slice(1,-1).join(NL)).length)
        reasons.push(t('Такты '+(lo+1)+' и '+(hi+1)+' из разных частей поменяются местами.',
          'This will swap bars '+(lo+1)+' and '+(hi+1)+' across two sections.'));
      // A % following a different ending or a later return can be affected
      // even when neither selected bar contains a repeat sign.
      const repeat = text => text==='%' || text==='𝄎';
      if (bars.some(b=>repeat(b.text))) {
        const old = S.repeatValues(src), next = S.repeatValues(value);
        if ((!repeat(bars[0].text) && repeat(list[0].text)) || (!old.some(repeat) && next.some(repeat)))
          return warn(t('Знаку повтора нужен предыдущий такт. Сначала укажите аккорды вместо знака.', 'A repeat mark needs a preceding bar. Replace the mark with chords first.'));
        if (old.length!==next.length || old.some((v,i)=>v!==next[i]))
          reasons.push(t('Изменятся аккорды под знаком повтора такта.', 'This move will change which chords the repeat mark stands for.'));
      }
      if (!reasons.length) return apply();
      pad.className='be-move-confirm';
      pad.replaceChildren();
      btn(pad,t('Отмена', 'Cancel'),controls);
      btn(pad,t('Переместить', 'Move'),apply,'primary');
      warn(reasons.join(' '));
    }
    function barPad() {
      const b = bars[index];
      const move = el(tray,'div','move-row');
      const pad = el(tray,'div','options');
      btn(move,t('← Влево', '← Left'),()=>moveBar(-1,pad),'move-left',t('Переместить такт влево', 'Move bar left')).disabled = index===0;
      const caption = el(move,'div','move-caption',barLabel(index+1) + ' · ' + b.text);
      caption.title = caption.textContent;
      caption.setAttribute('aria-live','polite');
      btn(move,t('Вправо →', 'Right →'),()=>moveBar(1,pad),'move-right',t('Переместить такт вправо', 'Move bar right')).disabled = index===bars.length-1;
      const update = (s, change = 0, endingEdit = false) => {
        const list = S.bars(s);
        if (list.length !== bars.length + change) return warn(t('Уточните границы такта в тексте.', 'Check the barlines in Text mode.'));
        if ((endingEdit || change < 0) && S.endingConflict(s))
          return warn(t('Проверьте вольты. Нужна первая вольта, непустые окончания и разные номера проходов.', 'Include a first ending, put music in every ending and use each pass number only once.'));
        if (endingEdit && list.some((item,i)=>i!==index && bars[i].voltaFirst && item.localVolta!==bars[i].localVolta))
          return warn(t('У другой вольты изменится реприза. Проверьте окончания в режиме «Текст».', 'Another ending would move to a different repeat. Check the endings in Text mode.'));
        // Track the source bar for every survivor, including a full duplicate.
        const shifted = i => i < index || (change > 0 && i === index) ? i : i - change;
        if (list.some((item,i)=>{
          const original = bars[shifted(i)];
          return cueOf(s,item)!==cueOf(src,original)
            || ((change || endingEdit || i!==index) && item.text!==original.text)
            || (!endingEdit && (item.volta!==original.volta || item.localVolta!==original.localVolta));
        })) return warn(t('Правка затронет соседний такт. Проверьте разметку в режиме «Текст».', 'This edit would affect an adjacent bar. Check the notation in Text mode.'));
        commit(s,list); close();
      };
      btn(pad,t('+ Такт справа', 'Add bar after'),()=>append(true),'move-insert',t('+ Такт', 'Add bar after'));
      const z = barEnd(b);
      btn(pad,t('Дублировать', 'Duplicate'),()=>update(replace(src,z,z,' | '+src.slice(b.start,z)),1));
      const remove = ()=>update(deleteBar(src,b),-1);
      btn(pad,t('Удалить', 'Delete'),()=>{
        if (b.cueEnd == null) return remove();
        pad.replaceChildren();
        btn(pad,t('Отмена', 'Cancel'),controls);
        btn(pad,t('Удалить с пометкой', 'Delete with cue'),remove,'danger');
        const cue=src.slice(b.cueStart,z);
        warn(t('Вместе с тактом удалится пометка «'+cue+'».', 'Deleting this bar will also remove the cue “'+cue+'”.'));
      },'danger');
      const v = b.ending;
      for (const n of [1,2]) {
        const active = v && v.passes.length===1 && v.passes[0]===n;
        const label=t((active?'Снять ':'')+n+'-ю вольту', (active?'Remove ':'')+(n===1?'1st':'2nd')+' ending');
        btn(pad,label,()=>{
          if (v && (v.passes.length!==1 || v.passes[0]>2))
            return warn(t('Измените номера проходов этой вольты в режиме «Текст».', 'Change the pass numbers for this ending in Text mode.'));
          if ((b.voltaFirst && !v) || (v && src.slice(v.end,b.start).trim()))
            return warn(t('Измените обозначение этой вольты в режиме «Текст».', 'Edit this ending in Text mode.'));
          const next = v
            ? replace(src,v.start,active?b.start:v.end,active?'':n+':')
            : replace(src,b.start,b.start,(src[b.start-1]===':'?' ':'')+n+': ');
          update(next,0,true);
        }).setAttribute('aria-pressed',String(!!active));
      }
      const accented = />$/.test(b.text);
      btn(pad,accented?t('Снять >', 'Remove >'):t('Акцент >', 'Accent >'),()=>update(replace(src,b.start,b.end,accented?b.text.replace(/\s*>$/,''):b.text+' >')));
    }
    function repeatPad() {
      const lo = Math.min(index,last), hi = Math.max(index,last);
      const has = group(src,bars,lo,hi);
      const range=(lo+1)+'–'+(hi+1);
      el(tray,'div','sub',lo===hi
        ? barLabel(index+1)+t(' · Коснитесь последнего такта', ' · Tap the last bar')
        : t('Такты '+range+' · Выберите число проходов', 'Bars '+range+' · Choose the number of passes'));
      const row = el(tray,'div','repeat');
      const apply = num => {
        const s = repeatEdit(src,bars,lo,hi,num);
        const parsed = S.bars(s);
        if (bars.length!==parsed.length || parsed.some((b,i)=>b.text!==bars[i].text
            || b.volta!==bars[i].volta || b.localVolta!==bars[i].localVolta
            || cueOf(s,b)!==cueOf(src,bars[i])))
          return warn(t('Эти границы неоднозначны. Уточните повтор в тексте.', 'The repeat boundaries are unclear. Edit this repeat in Text mode.'));
        commit(s,parsed); close();
      };
      btn(row,'−',()=>{count=Math.max(2,count-1);controls();onDraftChange?.();},null,t('Меньше проходов', 'Fewer passes')).disabled = count <= 2;
      el(row,'span','count','×'+count);
      btn(row,'+',()=>{count=Math.min(99,count+1);controls();onDraftChange?.();},null,t('Больше проходов', 'More passes')).disabled = count >= 99;
      if (has) btn(row,t('Снять', 'Remove'),()=>apply(0),'danger');
      btn(row,repeatAction(has),()=>apply(count),'primary');
    }
    function promptPad() {
      const part = mode === 'section', row = el(tray,'div','row');
      const title = part?t('Название части', 'Section name'):t('Подсказка', 'Cue');
      field = input(row,title,'',part?title:t('Например, вступает бас', 'e.g. Bass in'));
      field.oninput = onDraftChange;
      if (part) {
        sectionCount = el(row,'select','section-count');
        sectionCount.setAttribute('aria-label',t('Число проходов части', 'Section passes'));
        for (const n of [1,2,3,4,5,6,7,8,10,12,16,24,32])
          el(sectionCount,'option',null,'×'+n).value=String(n);
      }
      function create(withBars) {
        if (!field.value.trim()) return warn(t('Заполните поле.', 'Enter a value first.'));
        const chain=part && /->|→/.test(field.value);
        if (!flush()) return;
        close();
        if (part && withBars && !chain) append();
        else chart.lastElementChild?.lastElementChild?.scrollIntoView({block:'nearest'});
      }
      btn(row,t('Добавить', 'Add'),()=>create(true),'primary');
      btn(row,'×',close,'x',t('Отменить', 'Cancel'));
      if (part) {
        const pad = el(tray,'div','options');
        for (const name of [t('Интро','Intro'), t('Куплет','Verse'), t('Предприпев','Pre-Chorus'),
          t('Припев','Chorus'), t('Бридж','Bridge'), t('Кода','Outro')])
          btn(pad,name,()=>{
            const prefix=field.value.match(/^.*(?:->|→)/)?.[0];
            field.value=prefix?prefix+' '+name:name;
            onDraftChange?.();
          });
        const actions=el(tray,'div','part-actions');
        btn(actions,t('→ Ещё часть', '→ Next section'),()=>{
          const title=field.value.trim();
          if (!title || /(?:->|→)$/.test(title)) return warn(t('Сначала введите название части.', 'Enter a section name first.'));
          field.value=title+' → ';
          onDraftChange?.();
          field.scrollLeft=field.scrollWidth;
        });
        btn(actions,t('Без аккордов', 'No chords'),()=>create(false));
      }
    }
    function controls() {
      tray.replaceChildren(); heading = field = null;
      if (mode === 'idle') {
        const tail=S.sectionLayout(src).at(-1);
        if(src.trim()) el(tray,'div','sub',tail?.ref!=null
          ? t('Новый такт заменит возврат «'+tail.name+'».', 'A new bar will replace the return to “'+tail.name+'”.')
          : tail?t('Новая строка в конце «'+tail.name+'»', 'New row at the end of “'+tail.name+'”'):endLabel());
        const row = el(tray,'div','idle');
        btn(row,t('+ Часть', '+ Section'),()=>setMode('section'));
        btn(row,t('+ Пометка', '+ Cue'),()=>setMode('cue'));
        const addLabel=src.trim()?t('+ Такт в конец','Add bar at end'):t('+ Такт','+ Bar');
        btn(row,addLabel,()=>append(),'primary',t('+ Такт',addLabel));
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
    return {flush,hasDraft};
  }
  globalThis.BarEditor = {mount};
})();
