'use strict';

const { t } = require('./i18n');
const { Score, BarEditor } = require('./core');
const { setIcon } = require('obsidian');
const { openParts, decorateEditor } = require('./parts');

// Edits live only in this modal. Persisting the correct block belongs to the caller.
function mountEditor(host, { source = '', key = '', title, keyLocked = false, layout = {}, parts, onSave, onCancel }) {
  const doc = host.ownerDocument;
  let current = { source, key };
  let dismissParts;
  if(parts) layout={...layout,onCue:cue=>editPart({cue}),
    decorate:score=>decorateEditor(score,parts.prefs,editPart)};
  let mode = 'bars', bars, input, preview, lastTyped = 0, busy = false, asking = false;
  const past = [], future = [];
  const positions = { bars: 0, text: 0 };
  const originalSections = Score.sectionLayout(source);

  function add(parent, tag, cls, text) {
    const el = doc.createElement(tag);
    if (cls) el.className = 'stce-' + cls;
    if (text != null) el.textContent = text;
    parent.appendChild(el);
    return el;
  }
  function button(parent, cls, label, action, icon) {
    const el = add(parent, 'button', cls, icon ? '' : label);
    el.type = 'button';
    if (icon) {
      el.title = label;
      el.setAttribute('aria-label', label);
      setIcon(el, icon);
    }
    el.onclick = action;
    return el;
  }

  const root = add(host, 'div');
  root.className = 'stc-editor';
  const body = add(root, 'div', 'body');
  const top = add(body, 'div', 'top');
  const exit = button(top, 'icon', t('Закрыть редактор','Close editor'), cancel, 'x');
  const name = add(top, 'strong', 'name', title || t('Цифровка','Chord chart'));
  name.title = name.textContent;
  const sections=parts && button(top,'parts',t('Форма','Form'),()=>editPart());
  if (sections) {
    const icon=doc.createElement('span');
    setIcon(icon,'list');
    sections.prepend(icon);
    sections.title=t('Изменить форму песни','Edit song form');
  }
  const save = button(top, 'save', t('Сохранить','Save'), submit);

  const toolbar = add(body, 'div', 'toolbar');
  const tabs = add(toolbar, 'div', 'tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t('Способ редактирования','Editing mode'));
  const visual = button(tabs, 'tab', t('Такты','Bars'), () => switchMode('bars'));
  const text = button(tabs, 'tab', t('Текст','Text'), () => switchMode('text'));
  const undo = button(toolbar, 'icon', t('Отменить правку','Undo'), () => restore(past, future), 'undo-2');
  const redo = button(toolbar, 'icon', t('Вернуть правку','Redo'), () => restore(future, past), 'redo-2');
  const label = add(toolbar, 'label', 'key');
  add(label, 'span', '', t('Исходная тональность','Original key'));
  const picker = add(label, 'select', 'picker');
  picker.title = keyLocked ? t('Тональность варианта из заметки','Arrangement key from the note') : t('Исходная тональность','Original key');
  picker.setAttribute('aria-label', picker.title);
  picker.disabled = keyLocked;
  function option(parent, value) {
    add(parent, 'option', '', value ? value.replace('#', '♯').replace('b', '♭') : t('Тон. —','Key —')).value = value;
  }
  option(picker, '');
  for (const [label, keys] of [
    [t('Мажор','Major'), 'C Db D Eb E F F# Gb G Ab A Bb B Cb C#'],
    [t('Минор','Minor'), 'Cm C#m Dm D#m Ebm Em Fm F#m Gm G#m Abm Am A#m Bbm Bm']
  ]) {
    const group = add(picker, 'optgroup');
    group.label = label;
    for (const value of keys.split(' ')) option(group, value);
  }
  if (key && !Array.from(picker.options).some(o => o.value === key)) option(picker, key);
  picker.value = key;
  picker.onchange = () => change({ key: picker.value });

  const error = add(body, 'div', 'error');
  error.setAttribute('role', 'alert');
  const work = add(body, 'div', 'work');
  const overlay = add(root, 'div', 'overlay');
  overlay.hidden = true;
  const dialog = add(overlay, 'div', 'dialog');
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-modal', 'true');
  const question = add(dialog, 'strong');
  const details = add(dialog, 'p');
  const stay = button(dialog, 'save', t('Продолжить правку','Keep editing'), resume);
  const confirm = button(dialog, 'discard');

  function historyButtons() {
    const draft = bars?.hasDraft();
    undo.disabled = !past.length && !draft;
    redo.disabled = !future.length || draft;
  }
  // A repeated heading without its last bar can acquire music from another
  // section. Compare like-named occurrences, even after moving other parts.
  function newReturns() {
    const baseline = current.returnBase ?? originalSections;
    if (source === current.source || !baseline.length) return '';
    const next = Score.sectionLayout(current.source);
    const definitions = new Map();
    for (const part of [...baseline].reverse()) {
      if (!definitions.has(part.name)) definitions.set(part.name, []);
      definitions.get(part.name).push(part);
    }
    const messages = [];
    for (const [i,part] of next.entries()) {
      const before = definitions.get(part.name)?.pop();
      if (before && !before.empty && part.ref != null) {
        messages.push(t(
          'Часть № '+(i+1)+' «'+part.name+'» теперь повторяет аккорды части № '+(part.ref+1)+' «'+next[part.ref].name+'».',
          'Section '+(i+1)+' “'+part.name+'” now repeats the chords from section '+(part.ref+1)+' “'+next[part.ref].name+'”.'
        ));
      }
    }
    return messages.join(' ');
  }
  function diagnostics() {
    error.textContent = Score.warnings(current.source).join(' ');
  }
  function change(patch, typed = false, steps = []) {
    const next = { ...current, ...patch };
    if (next.source.trim()) delete next.allowEmpty;
    if (current.source === next.source && current.key === next.key) return;
    const now = Date.now();
    if (!typed || !lastTyped || now - lastTyped > 600) {
      past.push(current);
      for (const source of steps) past.push({ ...current, source });
      if (past.length > 60) past.splice(0,past.length-60);
    }
    current = next;
    lastTyped = typed ? now : 0;
    future.length = 0;
    diagnostics();
    historyButtons();
    if (preview) Score.render(preview, current.source, { fontSize: 22, ...layout });
  }
  function rememberPosition() {
    const pane = input || work.querySelector('.be-chart');
    if (pane) positions[mode] = pane.scrollTop;
  }
  function editPart(index){
    if (dismissParts || busy || asking || bars?.flush()===false) return;
    if (Number.isInteger(index?.cue) && Score.cues(current.source)[index.cue]===undefined) {
      error.textContent=t('Пометка больше не найдена. Выберите её на листе ещё раз.','Cue not found. Select it again on the chart.');
      return;
    }
    rememberPosition();
    const from=doc.activeElement;
    let draftSheet, draftSource, observer;
    function centerMarker(){
      if(!root.isConnected) return observer?.disconnect();
      if(root.classList.contains('stce-locating'))
        work.querySelector('.stce-target')?.scrollIntoView({block:'center',inline:'nearest'});
    }
    function reveal(target,source=current.source){
      work.querySelector('.stce-target')?.classList.remove('stce-target');
      // Form changes are tentative until Done. Preview their actual order
      // separately, preserving the underlying bar keyboard and undo history.
      if(source!==current.source){
        if(!draftSheet) draftSheet=add(work,'div','form-preview');
        if(draftSource!==source) Score.render(draftSheet,source,{...layout,onCue:null});
        draftSource=source;
      }else if(draftSheet){
        draftSheet.remove();
        draftSheet=draftSource=null;
      }
      work.classList.toggle('stce-pending',!!draftSheet);
      const sheet=draftSheet || work;
      const el=Number.isInteger(target?.cue)
        ? sheet.querySelector('[data-cue-index="'+target.cue+'"]')
        : sheet.querySelectorAll('.sc-title')[target]?.closest('.sc-heading');
      if(!el) return;
      el.classList.add('stce-target');
      if(body.inert){
        root.classList.add('stce-locating');
        doc.defaultView.requestAnimationFrame(centerMarker);
      }else el.scrollIntoView({block:'nearest'});
    }
    body.inert=true;
    reveal(index);
    const Observer=doc.defaultView.ResizeObserver;
    if(Observer){
      observer=new Observer(centerMarker);
      observer.observe(work);
    }
    dismissParts=openParts(root,parts.prefs,current.source,index,(patch,edited)=>{
      dismissParts=null;
      observer?.disconnect();
      root.classList.remove('stce-locating');
      reveal();
      body.inert=false;
      if(patch){
        // Follow sections created or renamed in this very edit. Do not
        // forget an earlier unconfirmed return when applying a form patch.
        if(!newReturns()) patch.returnBase=Score.sectionLayout(patch.source);
        change(patch);
        draw();
        if (edited!==undefined) reveal(edited);
      }else if(!input) work.querySelector('.be-chart').scrollTop=positions.bars;
      (from?.isConnected && body.contains(from)?from:sections).focus({preventScroll:true});
    },reveal);
  }
  function restore(from, to) {
    // Undo can always discard incomplete input, even on the first edit.
    if (bars?.flush() === false) {
      if (from === past) {
        rememberPosition();
        draw();
      }
      return;
    }
    if (!from.length) return;
    rememberPosition();
    to.push(current);
    current = from.pop();
    picker.value = current.key;
    draw();
  }
  function switchMode(next) {
    if (next === mode || bars?.flush() === false) return;
    rememberPosition();
    mode = next;
    draw();
  }
  function draw() {
    lastTyped = 0;
    bars = input = preview = null;
    work.replaceChildren();
    historyButtons();
    diagnostics();
    visual.setAttribute('aria-pressed', String(mode === 'bars'));
    text.setAttribute('aria-pressed', String(mode === 'text'));
    if (mode === 'bars') {
      bars = BarEditor.mount(work, {
        layout, text: current.source, scrollInChart:true, onDraftChange:historyButtons,
        onChange: (source, steps) => {
          const shorter = source.length < current.source.length;
          change({ source }, false, steps);
          if (shorter) error.textContent = newReturns() || error.textContent;
        }
      });
      work.querySelector('.be-chart').scrollTop = positions.bars;
      return;
    }
    const panes = add(work, 'div', 'panes');
    const left = add(panes, 'div', 'left');
    const keys = add(left, 'div', 'keys');
    for (const token of ['|', '%', 'x2', '|:', ':|', '1:', '2:', '!', '[ ]', '→']) {
      const b = button(keys, 'token', token, () => insert(token==='→'?'->':token));
      b.onpointerdown = e => e.preventDefault();
    }
    input = add(left, 'textarea', 'input');
    input.value = current.source;
    input.placeholder = t('[Куплет]\nAm | F | C | G x2\n\n[Припев]\n|: C | G :| Am | F',
      '[Verse]\nAm | F | C | G x2\n\n[Chorus]\n|: C | G :| Am | F');
    input.setAttribute('aria-label', t('Текст цифровки','Chart text'));
    input.setAttribute('autocorrect', 'off');
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.scrollTop = positions.text;
    preview = add(panes, 'div', 'preview');
    preview.setAttribute('aria-label', t('Предпросмотр','Preview'));
    Score.render(preview, current.source, { fontSize: 22, ...layout });
    input.oninput = () => change({ source: input.value }, true);
  }
  function insert(token) {
    const a = input.selectionStart, b = input.selectionEnd;
    const selected = input.value.slice(a, b);
    const bracket = token === '[ ]' || token === '!';
    const insert = bracket
      ? (token === '!' ? '!' + selected + '!' : '[' + selected + ']')
      : (a && /\S/.test(input.value[a - 1]) ? ' ' : '') + token + ' ';
    input.setRangeText(insert, a, b, 'end');
    if (bracket && !selected) input.setSelectionRange(a + 1, a + 1);
    change({ source: input.value });
    input.focus({ preventScroll: true });
  }

  function ask(title, message, action, accept) {
    asking = true;
    dialog.setAttribute('aria-label', title);
    question.textContent = title;
    details.textContent = message;
    confirm.textContent = action;
    confirm.onclick = accept;
    body.inert = true;
    overlay.hidden = false;
    stay.focus({ preventScroll: true });
  }
  function resume() {
    asking = false;
    overlay.hidden = true;
    confirm.onclick = null;
    body.inert = false;
    (input || exit).focus({ preventScroll: true });
  }
  function cancel() {
    if (busy) return;
    if (dismissParts) return dismissParts();
    if (asking) return resume();
    if (!bars?.hasDraft() && current.source === source && current.key === key) return onCancel();
    ask(t('Закрыть без сохранения?','Discard changes?'),
      t('Правки в этой цифровке будут потеряны.','You will lose your changes to this chart.'),
      t('Не сохранять','Discard'), onCancel);
  }
  async function submit() {
    if (asking || busy || dismissParts || bars?.flush() === false) return;
    if (!current.source.trim() && !current.allowEmpty) {
      error.textContent = t('Добавьте аккорды или пометку.','Add chords or a cue.');
      return;
    }
    const returns = newReturns();
    if (returns) {
      ask(t('Сохранить повтор части?','Save this section as a repeat?'), returns, t('Сохранить с повтором','Save with repeat'), () => {
        resume();
        return persist();
      });
      return;
    }
    return persist();
  }
  async function persist() {
    busy = body.inert = true;
    save.textContent = t('Сохраняю…','Saving…');
    error.textContent = '';
    try {
      await onSave(current.source, current.key);
    } catch (e) {
      error.textContent = e?.message || t('Не удалось сохранить цифровку. Попробуйте ещё раз.','Could not save the chart. Try again.');
    } finally {
      busy = body.inert = false;
      save.textContent = t('Сохранить','Save');
    }
  }
  root.addEventListener('keydown', e => {
    if (e.isComposing || !(e.metaKey || e.ctrlKey) || asking || dismissParts) return;
    if (e.code === 'KeyS' || e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      submit();
    }
  });
  draw();
  if(parts?.initial!==undefined) editPart(parts.initial);
  return { cancel };
}

module.exports = { mountEditor };
