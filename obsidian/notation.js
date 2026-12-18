'use strict';

// Parsing a chart must never convert the surrounding Markdown into our own format.
// Keep the immutable edit locations separate from anything the UI can modify.
const snapshots = new WeakMap();
const stale = () => new Error('Заметка изменилась. Откройте её заново перед сохранением.');
const unsafe = () => new Error('Не удалось безопасно определить границы цифровки. Проверьте разметку заметки.');
const keyError = () => new Error('Проверьте свойства key и stagecharts-key в начале заметки.');

function normalizeKey(value) {
  const m = typeof value === 'string' && value.trim().match(/^([a-h])([#♯b♭]?)\s*(m|maj(?:or)?|min(?:or)?|минор|мажор)?$/i);
  if (!m) return '';
  const minor = m[3] !== 'M' && /^(m|min(?:or)?|минор)$/i.test(m[3]);
  return m[1].toUpperCase().replace('H','B') + m[2].replace('♭','b').replace('♯','#') + (minor ? 'm' : '');
}

// Only plain, top-level scalar properties are editable. Do not reserialize YAML:
// anchors, comments, arrays, nested fields and unrelated 'key' properties survive.
function readHeader(lines) {
  const header = {end:0, fields:[], title:'', key:undefined};
  if (!/^---[ \t]*$/.test(lines[0]?.raw || '')) return header;
  const end = lines.findIndex((l,i) => i > 0 && /^(?:---|\.\.\.)[ \t]*$/.test(l.raw));
  if (end < 0) return {...header, invalid:true};
  header.end = end + 1;
  for (const line of lines.slice(1,end)) {
    const m = /^(['"]?)(title|artist|key|stagecharts-key|stagecharts)\1[ \t]*:[ \t]*/i.exec(line.raw);
    if (!m) continue;
    const name = m[2].toLowerCase();
    const value = line.raw.slice(m[0].length);
    const token = value.match(/^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')(?=\s*(?:#|$))/)?.[0] ??
      value.replace(/[ \t]+#.*$/, '').trimEnd();
    let scalar = token;
    if (token.startsWith('"')) {
      try { scalar = JSON.parse(token); } catch { scalar = undefined; }
    } else if (/^'.*'$/.test(token)) scalar = token.slice(1,-1).replace(/''/g, "'");
    else if (/^[|>&*!#\[{]/.test(token)) scalar = undefined;
    if (name === 'title' || name === 'artist' || name === 'stagecharts') {
      if (typeof scalar === 'string') header[name] = scalar.trim();
      continue;
    }
    const key = normalizeKey(scalar);
    const start = line.start + m[0].length;
    header.fields.push({name, start, end:start+token.length, key, usable:!!key || token === '""' || token === "''"});
  }
  for (const name of ['key','stagecharts-key']) {
    const match = header.fields.find(f => f.name === name && f.usable);
    if (match) { header.field = match; header.key = match.key; break; }
  }
  return header;
}

function setKey(text, header, key, eol, bom) {
  const field = header.field;
  if (field) {
    if (header.fields.filter(f => f.name === field.name).length !== 1) throw keyError();
    return text.slice(0,field.start) + JSON.stringify(key) + text.slice(field.end);
  }
  const name = ['key','stagecharts-key'].find(n => !header.fields.some(f => f.name === n));
  if (!name || header.invalid) throw keyError();
  const line = name + ': ' + JSON.stringify(key) + eol;
  if (header.end) {
    const pos = header.afterOpening;
    return text.slice(0,pos) + line + text.slice(pos);
  }
  return text.slice(0,bom) + '---' + eol + line + '---' + eol + eol + text.slice(bom);
}

// Skip comments and inline code in set lists. Code fences are handled separately.
function prose(raw, state) {
  let out = '', i = 0;
  while (i < raw.length) {
    if (state.close) {
      const end = raw.indexOf(state.close,i);
      if (end < 0) return out;
      i = end + state.close.length;
      state.close = '';
    } else if (raw.startsWith('<!--',i)) { state.close = '-->'; i += 4; }
    else if (raw.startsWith('%%',i)) { state.close = '%%'; i += 2; }
    else if (raw[i] === '\x60') {
      let j = i+1;
      while (raw[j] === '\x60') j++;
      const end = raw.indexOf(raw.slice(i,j),j);
      i = end < 0 ? j : end + j - i;
      out += ' ';
    } else out += raw[i++];
  }
  return out;
}

function linksIn(line, links) {
  let first;
  const re = /\[\[([^\[\]|]+)(?:\|([^\]]*))?\]\]|\[([^\[\]]*)\]\((<[^>]+>|[^()]+)\)/g;
  for (const match of line.matchAll(re)) {
    if (match.index && /[!\\]/.test(line[match.index-1])) continue;
    let path = (match[1] || match[4]).trim();
    if (!match[1]) {
      path = path.replace(/^<|>$/g,'');
      try { path = decodeURIComponent(path); } catch { continue; }
    }
    const [file, ...anchor] = path.split('#');
    const target = file.trim();
    if (!target || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(target) ||
        /\.(?:pdf|png|jpe?g|webp|heic|gif|svg|mp[34]|m4a|wav|aiff?|flac|ogg|mov|zip|canvas)$/i.test(target)) continue;
    const link={target, alias:(match[2] || match[3] || '').trim(), heading:anchor.join('#').trim()};
    if (!first) first={index:match.index, raw:match[0]};
    links.push(link);
  }
  return first;
}

// Optional position labels belong to their slots. Keep the original Markdown
// link (including its alias / arrangement) and trailing notes with the song.
const positionPrefix=/^[ \t]*(?:(?:[-*+]|\d+[.)]?)[ \t]*)?(?=\[)/;
const setProperty=value=>typeof value==='string' && /^(?:set|play)list$/i.test(value.trim());
const setName=name=>/(?:сет|тр[еэ]к|плей)[\s_–—-]*лист|(?:set|track|play)[\s_–—-]*list/i.test(name);
function isDefaultName(name){
  return ['сетлист','setlist','плейлист','playlist'].includes(name.toLowerCase().replace(/[\s_–—-]/g,''));
}

function explicitKey(text) {
  const line = text.trim().replace(/^\[/,'').replace(/\]$/,'');
  const m = /^(?:тональность|key)(?:\s*[:=—–-]\s*|\s+)([^·,;|%]+)(?:[·,;|%]|$)/i.exec(line);
  return m ? normalizeKey(m[1]) : '';
}

function caption(line) {
  const heading = /^(?:#{1,6}\s+|\d+[.)]\s+)(.+)$/.exec(line);
  const label = heading ? heading[1].replace(/^\d{1,3}[.)]?\s+/,'').trim() : line;
  const key = explicitKey(label) || normalizeKey(label.split(/\s+[—–-]\s+/)[0]);
  return {label:heading || key ? label : '', heading:heading?.[1]?.trim() || '', key};
}

function quote(raw, limit = Infinity) {
  let prefix = '', depth = 0;
  while (depth < limit) {
    const m = /^[ \t]*>[ \t]?/.exec(raw.slice(prefix.length));
    if (!m) break;
    prefix += m[0]; depth++;
  }
  return {depth, prefix, value:raw.slice(prefix.length)};
}

function parseNote(text, basename = '') {
  if (typeof text !== 'string') throw unsafe();
  const bom = text.startsWith('\uFEFF') ? 1 : 0;
  const lines = [];
  for (const m of text.slice(bom).matchAll(/([^\r\n]*)(\r\n?|\n|$)/g)) {
    if (m[0]) lines.push({raw:m[1], eol:m[2], start:m.index+bom});
  }
  const eol = lines[0]?.eol || '\n';
  const header = readHeader(lines);
  if (header.end) header.afterOpening = lines[1].start;
  const blocks = [], spans = [], links = [], listRows = [], state = {close:''};
  let previous = '', mainHeading = '', incomplete = !!header.invalid;
  for (let i=header.end; i<lines.length; i++) {
    const open = lines[i], q = quote(open.raw);
    const m = !state.close && /^([ \t]*)(\x60{3,}|~{3,})[ \t]*(.*)$/.exec(q.value);
    if (!m || (m[2][0] === '\x60' && m[3].includes('\x60'))) {
      const line = prose(q.value,state).trim();
      if (line) {
        const startIndex=links.length;
        const first=linksIn(line,links);
        const prefix=first && open.raw.match(positionPrefix)?.[0];
        if (prefix!==undefined && first.index===prefix.trimStart().length && open.raw.startsWith(first.raw,prefix.length)) {
          listRows.push({links:links.slice(startIndex), line:i, prefix, body:open.raw.slice(prefix.length),
            start:open.start, end:open.start+open.raw.length, eol:open.eol});
        }
        if (!mainHeading && /^#\s+/.test(line)) mainHeading = line.slice(1).trim();
        previous = line;
      }
      continue;
    }
    const language = m[3].split(/\s+/,1)[0].toLowerCase();
    const chart = /^(?:chords?|chordsheets?|stagecharts)$/.test(language);
    const prefix = q.prefix+m[1], line = i, parts = [];
    const closer = new RegExp('^[ \\t]*'+m[2][0]+'{'+m[2].length+',}[ \\t]*$');
    let closed = false;
    while (++i < lines.length) {
      const row = lines[i], inside = quote(row.raw,q.depth);
      if (inside.depth !== q.depth) break;
      if (closer.test(inside.value)) { closed = true; break; }
      if (chart) {
        const indent = inside.value.startsWith(m[1]) ? m[1] : '';
        parts.push({...row, prefix:inside.prefix + indent, value:inside.value.slice(indent.length)});
      }
    }
    const end = lines[i]?.start ?? text.length;
    if (!closed) {
      if (i === lines.length) incomplete = true;
      i--; // A quoted fence can end implicitly at the first unquoted line.
    }
    if (chart) {
      const source = parts.map(p => p.value).join('\n');
      const info = caption(previous);
      const hints = new Set([info.key,...parts.map(p => explicitKey(p.value))].filter(Boolean));
      const hint = hints.size === 1 ? [...hints][0] : '';
      const key = blocks.length ? hint : header.key ?? hint;
      const label = info.label || (blocks.length ? 'Вариант ' + (blocks.length+1) : 'Основная');
      blocks.push({label, heading:info.heading, source, key, line, closed, language});
      spans.push({parts, start:open.start+open.raw.length+open.eol.length, end, prefix,
        source, eol:open.eol || eol, noEol:!open.eol, closed});
    }
    previous = '';
  }
  const title = header.title || basename.replace(/^\d{1,3}[.)]?\s+(?=\S)/,'').trim() || mainHeading || 'Без названия';
  const key = header.key ?? blocks[0]?.key ?? '';
  const note = {title, key, blocks, links, listRows,
    isSetList:!blocks.length && (setProperty(header.stagecharts) || setName(basename))};
  if (header.artist) note.artist=header.artist;
  snapshots.set(note,{text, bom, eol, header, spans, key, incomplete:incomplete || !!state.close});
  return note;
}

function editBody(text, span, source) {
  if (span.source === source) return text;
  const {parts, prefix, eol, noEol, closed, start, end} = span;
  const next = source.split('\n');
  // Preserve the exact original prefixes on unchanged lines. A blank quoted
  // line may use ">" even when its neighbours use "> " or nested callouts.
  let head = 0, tail = 0;
  const common = Math.min(next.length,parts.length);
  while (head < common && next[head] === parts[head].value) head++;
  while (head+tail < common && next.at(-1-tail) === parts.at(-1-tail).value) tail++;
  let body = noEol ? eol : '';
  next.forEach((value,i) => {
    const old = i < head ? parts[i] : i >= next.length-tail ? parts[parts.length-next.length+i] : undefined;
    const atEOF = !closed && i === next.length-1 && end === text.length;
    const newline = atEOF && value && !/[\r\n]$/.test(text) ? '' : old?.eol || eol;
    body += (old?.raw ?? prefix + value) + newline;
  });
  return text.slice(0,start) + body + text.slice(end);
}

function replaceBlock(originalText, parsedNote, index, newSource, newKey) {
  const record = snapshots.get(parsedNote);
  if (!record || record.text !== originalText) throw stale();
  if (typeof newSource !== 'string' || !Number.isInteger(index) || index < 0 || newSource.includes('\0')) throw unsafe();
  const {spans, eol, bom, header, key} = record;
  const source = newSource.replace(/\r\n?/g,'\n');
  const nextKey = newKey === undefined ? key : normalizeKey(newKey);
  if (newKey !== undefined && (typeof newKey !== 'string' || (newKey.trim() && !nextKey))) throw keyError();
  if (!spans[index] && (index !== 0 || spans.length || record.incomplete)) throw unsafe();
  if (spans[index] && source === spans[index].source && nextKey === key) return originalText;
  if (header.invalid || /^[ \t]*(?:\x60{3,}|~{3,})/m.test(source)) throw unsafe();
  let text;
  if (spans[index]) {
    text = editBody(originalText,spans[index],source);
  } else {
    const space = originalText.length === bom ? '' : /(?:\r\n?|\n)$/.test(originalText) ? eol : eol+eol;
    text = originalText + space + '\x60\x60\x60stagecharts' + eol + source.replace(/\n/g,eol) + eol + '\x60\x60\x60' + eol;
  }
  if (nextKey !== key) text = setKey(text,header,nextKey,eol,bom);
  // Reject any edit that changes how Markdown boundaries or other charts parse.
  const result = parseNote(text);
  if (result.blocks.length !== Math.max(1,spans.length) ||
      result.blocks.some((b,i) => b.source !== (i === index ? source : spans[i].source)) ||
      (nextKey !== key && result.key !== nextKey)) throw unsafe();
  return text;
}

module.exports = {parseNote, replaceBlock, setProperty, setName, isDefaultName};
