'use strict';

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
  const exit = button(top, 'icon', 'Закрыть редактор', cancel, 'x');
  const name = add(top, 'strong', 'name', title || 'Цифровка');
  name.title = name.textContent;
  const sections=parts && button(top,'parts','Форма',()=>editPart());
  if (sections) {
    const icon=doc.createElement('span');
    setIcon(icon,'list');
    sections.prepend(icon);
    sections.title='Изменить форму песни';
  }
  const save = button(top, 'save', 'Сохранить', submit);

  const toolbar = add(body, 'div', 'toolbar');
  const tabs = add(toolbar, 'div', 'tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Способ редактирования');
  const visual = button(tabs, 'tab', 'Такты', () => switchMode('bars'));
  const text = button(tabs, 'tab', 'Текст', () => switchMode('text'));
  const undo = button(toolbar, 'icon', 'Отменить правку', () => restore(past, future), 'undo-2');
  const redo = button(toolbar, 'icon', 'Вернуть правку', () => restore(future, past), 'redo-2');
  const label = add(toolbar, 'label', 'key');
  add(label, 'span', '', 'Исходная тональность');
  const picker = add(label, 'select', 'picker');
  picker.title = keyLocked ? 'Тональность варианта из заметки' : 'Исходная тональность';
  picker.setAttribute('aria-label', picker.title);
  picker.disabled = keyLocked;
  function option(parent, value) {
    add(parent, 'option', '', value ? value.replace('#', '♯').replace('b', '♭') : 'Тон. —').value = value;
  }
  option(picker, '');
  for (const [label, keys] of [
    ['Мажор', 'C Db D Eb E F F# Gb G Ab A Bb B Cb C#'],
    ['Минор', 'Cm C#m Dm D#m Ebm Em Fm F#m Gm G#m Abm Am A#m Bbm Bm']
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
  dialog.setAttribute('aria-label', 'Закрыть без сохранения?');
  dialog.setAttribute('aria-modal', 'true');
  add(dialog, 'strong', '', 'Закрыть без сохранения?');
  add(dialog, 'p', '', 'Правки в этой цифровке будут потеряны.');
  const stay = button(dialog, 'save', 'Продолжить правку', resume);
  button(dialog, 'discard', 'Не сохранять', () => onCancel());

  function historyButtons() {
    undo.disabled = !past.length;
    redo.disabled = !future.length;
  }
  function change(patch, typed = false) {
    const next = { ...current, ...patch };
    if (current.source === next.source && current.key === next.key) return;
    const now = Date.now();
    if (!typed || !lastTyped || now - lastTyped > 600) {
      past.push(current);
      if (past.length > 60) past.shift();
    }
    current = next;
    lastTyped = typed ? now : 0;
    future.length = 0;
    error.textContent = '';
    historyButtons();
    if (preview) Score.render(preview, current.source, { fontSize: 22, ...layout });
  }
  function rememberPosition() {
    const pane = input || work.querySelector('.be-chart');
    if (pane) positions[mode] = pane.scrollTop;
  }
  function editPart(index){
    if (dismissParts || busy || asking || bars?.flush()===false) return;
    rememberPosition();
    const from=doc.activeElement;
    function reveal(target){
      const el=Number.isInteger(target?.cue)
        ? work.querySelector('[data-cue-index="'+target.cue+'"]')
        : work.querySelectorAll('.sc-title')[target];
      el?.scrollIntoView({block:'nearest'});
    }
    if(Number.isInteger(index?.cue)) reveal(index);
    body.inert=true;
    dismissParts=openParts(root,parts.prefs,current.source,index,(patch,edited)=>{
      dismissParts=null;
      body.inert=false;
      if(patch){
        change(patch);
        draw();
        if (edited!==undefined) reveal(edited);
      }
      (from?.isConnected && body.contains(from)?from:sections).focus({preventScroll:true});
    });
  }
  function restore(from, to) {
    if (bars?.flush() === false || !from.length) return;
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
    visual.setAttribute('aria-pressed', String(mode === 'bars'));
    text.setAttribute('aria-pressed', String(mode === 'text'));
    if (mode === 'bars') {
      bars = BarEditor.mount(work, { layout, text: current.source, onChange: source => change({ source }) });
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
    input.placeholder = '[Куплет]\nAm | F | C | G x2\n\n[Припев]\n|: C | G :| Am | F';
    input.setAttribute('aria-label', 'Текст цифровки');
    input.setAttribute('autocorrect', 'off');
    input.autocapitalize = 'off';
    input.spellcheck = false;
    input.scrollTop = positions.text;
    preview = add(panes, 'div', 'preview');
    preview.setAttribute('aria-label', 'Предпросмотр');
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

  function resume() {
    asking = false;
    overlay.hidden = true;
    body.inert = false;
    (input || exit).focus({ preventScroll: true });
  }
  function cancel() {
    if (busy) return;
    if (dismissParts) return dismissParts();
    if (asking) return resume();
    // A section title or unfinished chord can still be in the keyboard tray.
    const valid = bars?.flush() !== false;
    if (valid && current.source === source && current.key === key) return onCancel();
    asking = true;
    body.inert = true;
    overlay.hidden = false;
    stay.focus({ preventScroll: true });
  }
  async function submit() {
    if (asking || busy || dismissParts || bars?.flush() === false) return;
    if (!current.source.trim()) {
      error.textContent = 'Добавьте аккорды или пометку.';
      return;
    }
    busy = body.inert = true;
    save.textContent = 'Сохраняю…';
    error.textContent = '';
    try {
      await onSave(current.source, current.key);
    } catch (e) {
      error.textContent = e?.message || 'Не удалось сохранить цифровку. Попробуйте ещё раз.';
    } finally {
      busy = body.inert = false;
      save.textContent = 'Сохранить';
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
