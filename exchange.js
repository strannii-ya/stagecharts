// File exchange is entirely local. ZIP members are read into memory, never extracted to disk.
(() => {
  'use strict';
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', { fatal: true });
  const MB = 1024 * 1024, MAX = 48 * MB, COUNT = 5000;
  const base = p => p.split('/').pop();
  const dir = p => p.slice(0, Math.max(p.lastIndexOf('/'), 0));
  const stem = p => base(p).replace(/\.(md|markdown|txt|zip)$/i, '');
  const key = s => s.normalize('NFC').trim().toLowerCase().replace(/\.(?:md|markdown)$/i, '');
  const clean = s => s.replace(/^\d{1,3}[.)]?\s+(?=\S)/, '').trim();
  const uid = () => crypto.randomUUID();
  const valid = value => typeof value === 'string';
  const fence = '\x60\x60\x60';
  const nameOf = song => [song.artist, song.title].filter(Boolean).join(' — ');
  const numeric = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n;
  });
  function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
    return ~crc >>> 0;
  }
  function pathOf(raw) {
    const path = raw.normalize('NFC').replace(/\\/g, '/').replace(/^(\.\/)+/, '');
    if (path.length > 2048 || /^[a-z]:/i.test(path) || /[\u0000-\u001f]/.test(path)) return '';
    if (path.split('/').some(s => !s || s.startsWith('.') || s === '__MACOSX')) return '';
    return path;
  }
  function assert(test, message = 'Повреждённый или неподдерживаемый ZIP') {
    if (!test) throw new Error(message);
  }
  // Support stored and raw-DEFLATE files from Finder, Files and ordinary ZIP utilities.
  function directory(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const u16 = p => v.getUint16(p, true), u32 = p => v.getUint32(p, true);
    let end = bytes.length - 22;
    const min = Math.max(0, end - 65535);
    while (end >= min && (u32(end) !== 0x06054b50 || end + 22 + u16(end+20) !== bytes.length)) end--;
    assert(end >= min && !u16(end+4) && !u16(end+6));
    const total = u16(end+10);
    let p = u32(end+16);
    assert(total <= COUNT && total === u16(end+8) && p + u32(end+12) <= end);
    const items = [];
    for (let i = 0; i < total; i++) {
      assert(p + 46 <= end && u32(p) === 0x02014b50);
      const length = u16(p+28), next = p + 46 + length + u16(p+30) + u16(p+32);
      assert(next <= end);
      let path = '';
      try { path = pathOf(dec.decode(bytes.subarray(p+46, p+46+length))); } catch { /* legacy name */ }
      if (/\.(md|markdown|txt|json)$/i.test(path) && ((u32(p+38) >>> 16) & 0xf000) !== 0xa000) {
        const method = u16(p+10), offset = u32(p+42), size = u32(p+24), crc = u32(p+16);
        assert(offset + 30 <= end && u32(offset) === 0x04034b50);
        const start = offset + 30 + u16(offset+26) + u16(offset+28);
        const stop = start + u32(p+20);
        assert(stop <= end && method === u16(offset+8));
        items.push({ path, size, crc, method, encrypted: !!(u16(p+8) & 1), data: bytes.subarray(start,stop) });
      }
      p = next;
    }
    return items;
  }
  async function unpack(item) {
    assert(!item.encrypted, 'Архив зашифрован');
    let bytes = item.data;
    if (item.method === 8) {
      let stream;
      try { stream = new DecompressionStream('deflate-raw'); }
      catch { throw new Error('Распакуйте ZIP и выберите файлы .md'); }
      const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
      bytes = new Uint8Array(item.size);
      let offset = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.length > bytes.length - offset) {
          await reader.cancel();
          throw new Error('Неверный размер файла в ZIP');
        }
        bytes.set(value, offset);
        offset += value.length;
      }
      assert(offset === item.size);
    } else assert(item.method === 0, 'Неизвестный метод сжатия ZIP');
    assert(bytes.length === item.size && crc32(bytes) === item.crc, 'Ошибка контрольной суммы ZIP');
    return dec.decode(bytes);
  }
  function zip(entries) {
    const parts = [], index = [], now = new Date();
    const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth()+1) << 5) | now.getDate();
    const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    let start = 0, size = 0;
    for (const [path, content] of entries) {
      const name = enc.encode(path), bytes = enc.encode(content);
      const local = new DataView(new ArrayBuffer(30)), central = new DataView(new ArrayBuffer(46));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x800, true);
      local.setUint16(10, time, true);
      local.setUint16(12, date, true);
      local.setUint32(14, crc32(bytes), true);
      local.setUint32(18, bytes.length, true);
      local.setUint32(22, bytes.length, true);
      local.setUint16(26, name.length, true);
      central.setUint32(0, 0x02014b50, true);
      central.setUint16(4, 20, true);
      new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
      central.setUint32(42, start, true);
      parts.push(local.buffer, name, bytes);
      index.push(central.buffer, name);
      start += 30 + name.length + bytes.length;
      size += 46 + name.length;
    }
    const footer = new DataView(new ArrayBuffer(22));
    footer.setUint32(0, 0x06054b50, true);
    footer.setUint16(8, entries.length, true);
    footer.setUint16(10, entries.length, true);
    footer.setUint32(12, size, true);
    footer.setUint32(16, start, true);
    assert(entries.length <= COUNT && start + size + 22 <= MAX * 3, 'Архив слишком большой. Экспортируйте по частям.');
    return new Blob([...parts, ...index, footer.buffer], { type: 'application/zip' });
  }

  function attribute(header, name) {
    const match = header.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'mi'));
    if (!match) return '';
    const value = match[1].trim();
    if (value.startsWith('"')) {
      try { const s = JSON.parse(value); if (valid(s)) return s; } catch { /* simple YAML */ }
    }
    return value.replace(/^['"]|['"]$/g, '').replace(/''/g, "'");
  }
  // Some Obsidian vaults already use "key" for unrelated metadata. Never
  // overwrite it or an indented mapping. Use a namespaced field on collision.
  const normalizeKey = value => valid(value) ? globalThis.Score?.normalizeKey?.(value) || '' : '';
  function keyField(header) {
    let free;
    for (const name of ['key', 'stagecharts-key']) {
      const field = new RegExp('^' + name + ':.*$', 'mi').exec(header);
      if (!field) { free ??= { name, value:'' }; continue; }
      const comment = field[0].match(/[ \t]+#.*$/)?.[0] || '';
      const line = field[0].slice(0,field[0].length-comment.length);
      const value = normalizeKey(attribute(line,name));
      if (value) return { name, value, line, comment, index:field.index };
    }
    return free;
  }
  const readKey = header => valid(header) ? keyField(header)?.value || '' : '';
  function withKey(header, song) {
    if (song.key === undefined) return header; // Legacy JSON backup.
    const field = keyField(header), value = normalizeKey(song.key);
    if (!field || (!field.value && !value)) return header;
    const line = field.name + ': ' + JSON.stringify(value);
    if (!field.value) {
      if (!header) return '---\n' + line + '\n---\n\n';
      return header.replace('\n', () => '\n' + line + '\n');
    }
    const tail = header.slice(field.index + field.line.length);
    const cleared = field.comment ? tail.trimStart() : tail.slice(1);
    return header.slice(0,field.index) + (value ? line + tail : cleared);
  }
  function parseNote(path, raw) {
    const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const header = text.match(/^---[ \t]*\n(?:.*\n)*?---[ \t]*(?:\n|$)/)?.[0] || '';
    const rest = text.slice(header.length);
    let title = attribute(header, 'title') || stem(path);
    const opener = /^[ \t]*(?:\x60{3}|~~~)(?:chords?|chordsheet)[ \t]*\n/im.exec(rest);
    const links = Array.from(rest.matchAll(/^[ \t]*(?:(?:\d+[.)]|[-*+])[ \t]*)?\[\[([^\]|#\n]+)(?:[|#][^\]\n]*)?\]\]/gm), m => m[1]);
    if (!opener && links.length) return { title: rest.match(/^#[ \t]+(.+)$/m)?.[1]?.trim() || title, links };
    title = clean(title.normalize('NFC'));
    let artist = attribute(header,'artist');
    const pair = title.match(/^(.+?)\s+[—–-]\s+(.+)$/);
    if (pair && (!artist || key(artist) === key(pair[1]))) {
      artist = pair[1]; title = pair[2];
    }
    const start = opener ? opener.index + opener[0].length : 0;
    const after = rest.slice(start);
    const closer = opener && /^[ \t]*(?:\x60{3}|~~~)[ \t]*$/m.exec(after);
    const stop = closer ? closer.index : after.length;
    const content = after.slice(0, stop);
    const body = content.replace(/^\n+|\n+$/g, '');
    if (!body.trim()) return null;
    const lead = content.indexOf(body);
    const source = {
      title, artist, header, before: rest.slice(0, start + lead),
      after: rest.slice(start + lead + body.length), fenced: !!opener,
      closed: !!closer, file: path
    };
    return { id: uid(), title, artist, body, source, key: readKey(header) };
  }
  function markdown(song) {
    const src = song.source;
    const body = song.body || '';
    const yaml = 'title: ' + JSON.stringify(nameOf(song));
    let header = src?.header || '';
    if (!src || src.title !== song.title || src.artist !== song.artist) {
      if (!header) header = '---\n' + yaml + '\n---\n\n';
      else {
        const hasArtist = /^artist:/mi.test(header);
        const next = hasArtist ? 'title: ' + JSON.stringify(song.title) : yaml;
        header = /^title:/mi.test(header) ? header.replace(/^title:.*$/mi, () => next) : header.replace('\n', () => '\n' + next + '\n');
        if (hasArtist) header = header.replace(/^artist:.*$/mi, () => 'artist: ' + JSON.stringify(song.artist || ''));
      }
    }
    header = withKey(header,song);
    if (!src) return header + fence + 'chords\n' + body + '\n' + fence + '\n';
    const text = header + src.before + body + src.after;
    return src.fenced && !src.closed ? text + (text.endsWith('\n') ? '' : '\n') + fence + '\n' : text;
  }
  function fileName(value) {
    const s = value.normalize('NFC').replace(/[\\/:?*"<>|#\[\]\u0000-\u001f]/g, '_').replace(/^[. ]+/, '');
    return Array.from(s).slice(0, 58).join('').trim() || 'Без названия';
  }
  async function archive({ songs, sets }) {
    const json = JSON.stringify({ format: 'stagecharts', version: 1, songs, sets });
    assert(enc.encode(json).length <= MAX, 'Резервная копия превышает 48 МБ');
    const entries = [['stagecharts.json', json]], paths = new Map();
    const num = i => String(i+1).padStart(3,'0') + ' ';
    songs.forEach((s,i) => {
      const path = 'Песни/' + num(i) + fileName(nameOf(s));
      paths.set(s.id, path);
      entries.push([path + '.md', markdown(s)]);
    });
    sets.forEach((s,i) => {
      const refs = s.ids.filter(id => paths.has(id)).map((id,j) => (j+1) + '. [[' + paths.get(id) + ']]');
      entries.push(['Сет-листы/' + num(i) + fileName(s.title) + '.md', '# ' + s.title + '\n\n' + refs.join('\n') + '\n']);
    });
    return zip(entries);
  }

  function backup(raw) {
    const data = JSON.parse(raw);
    assert(data?.format === 'stagecharts' && data.version === 1 && Array.isArray(data.songs) &&
      Array.isArray(data.sets) && data.songs.length + data.sets.length <= COUNT, 'Неизвестный формат резервной копии');
    const safeId = id => valid(id) && /^[\w-]{1,120}$/.test(id) && !(id in Object.prototype);
    const ids = new Set(), setIds = new Set();
    for (const song of data.songs) {
      assert(safeId(song?.id) && !ids.has(song.id) && valid(song.title) && valid(song.body) &&
        (song.artist == null || valid(song.artist)), 'Ошибка в песне из резервной копии');
      if (song.source != null) {
        assert(['header','before','after'].every(k => valid(song.source[k])), 'Ошибка исходной разметки');
      }
      if ('key' in song) song.key = normalizeKey(song.key);
      else if (song.source) {
        const fromHeader = readKey(song.source.header);
        if (fromHeader) song.key = fromHeader;
      }
      ids.add(song.id);
    }
    for (const set of data.sets) {
      assert(safeId(set?.id) && !setIds.has(set.id) && valid(set.title) && Array.isArray(set.ids) &&
        set.ids.every(id => ids.has(id)), 'Ошибка сет-листа в резервной копии');
      setIds.add(set.id);
    }
    return data;
  }
  // Match exact paths first. A vault ZIP often omits one or more parent directories
  // from a wikilink. Ambiguous names must never silently resolve to another version.
  function lookup(paths, from, link) {
    const target = key(link.replace(/\\/g,'/'));
    const relative = key(dir(from) + '/' + target);
    if (paths.has(target)) return paths.get(target);
    if (paths.has(relative)) return paths.get(relative);
    let best = 0, found;
    for (const [path, id] of paths) {
      if (base(path) !== base(target)) continue;
      const a = path.split('/'), b = target.split('/');
      let n = 0;
      while (a.length && b.length && a.pop() === b.pop()) n++;
      if (n > best) { best = n; found = id; }
      else if (n === best) found = null;
    }
    return found;
  }
  function importNotes(notes, result, rootName) {
    const { songs, sets, warnings } = result;
    const paths = new Map(), folders = new Map(), lists = [], covered = new Set();
    const addSet = (title,ids) => { if (ids.length) sets.push({ id: uid(), title, ids }); };
    for (const [path, text] of notes) {
      if (songs.length >= COUNT) { warnings.push('Слишком много песен'); break; }
      // Older notebooks sometimes contain a whole concert, one heading per chart.
      const sections = Array.from(text.matchAll(/^(?:#{1,6}[ \t]+|\d+[.)][ \t]+)([^\n]+)\r?\n(?:[ \t]*\r?\n)*(?=[ \t]*\x60{3}chords[ \t]*\r?\n)/gmi));
      if (sections.length > 1) {
        const ids = [];
        for (let i = 0; i < sections.length && songs.length < COUNT; i++) {
          const entry = sections[i];
          const part = text.slice(entry.index + entry[0].length, sections[i+1]?.index);
          const song = parseNote(entry[1].trim().replace(/\//g,'∕') + '.md', part);
          if (song?.body) { songs.push(song); ids.push(song.id); }
        }
        addSet(stem(path), ids);
        continue;
      }
      const item = parseNote(path,text);
      if (item?.links) {
        lists.push({ path, ...item });
        continue;
      }
      if (!item || (rootName && /\.(md|markdown)$/i.test(path) && !item.source.fenced &&
          !/(?:^|\n)[ \t]*[A-G](?:[#b]?m?\d*)?(?:[ \t]|\||\n|$)/.test(item.body))) {
        warnings.push('Без цифровки: ' + base(path));
        continue;
      }
      paths.set(key(path), item.id);
      songs.push(item);
      const folder = dir(path);
      if (!folders.has(folder)) folders.set(folder, []);
      folders.get(folder).push({ path, id: item.id });
    }
    for (const { path, title, links } of lists) {
      const ids = [];
      for (const link of links) {
        const id = lookup(paths,path,link);
        if (id) ids.push(id);
        else warnings.push('Не найдена песня: ' + link);
      }
      if (ids.length) covered.add(dir(path));
      addSet(title, ids);
    }
    for (const [folder, entries] of folders) {
      if (covered.has(folder) || entries.length < 2 || (!folder && !rootName)) continue;
      entries.sort((a,b) => numeric.compare(a.path,b.path));
      addSet(base(folder) || rootName, entries.map(item => item.id));
    }
  }
  async function read(files) {
    const result = { songs: [], sets: [], warnings: [] };
    const loose = [];
    let remaining = MAX, remainingFiles = COUNT;
    function reserve(size) {
      assert(size <= remaining && remainingFiles > 0, 'Слишком большой объём данных');
      remaining -= size;
      remainingFiles--;
    }
    function restore(text) {
      const { songs, sets } = backup(text);
      const seen = new Set(result.songs.map(s=>s.id));
      const changed = new Map();
      for (const song of songs) {
        if (seen.has(song.id)) {
          const fresh = uid();
          changed.set(song.id,fresh);
          song.id = fresh;
        }
      }
      for (const list of sets) {
        if (result.sets.some(s=>s.id===list.id)) list.id=uid();
        list.ids=list.ids.map(id=>changed.get(id)||id);
      }
      result.songs.push(...songs);
      result.sets.push(...sets);
    }
    function warning(path, err) {
      result.warnings.push(base(path) + ' — ' + (err.message || 'ошибка чтения'));
    }
    for (const file of files) {
      const path = pathOf(file.webkitRelativePath || file.name);
      if (!path) continue;
      try {
        if (/\.zip$/i.test(path)) {
          assert(file.size <= MAX * 3, 'Архив превышает 144 МБ');
          const entries = directory(new Uint8Array(await file.arrayBuffer()));
          const copy = entries.find(e => base(e.path) === 'stagecharts.json');
          if (copy) {
            try {
              reserve(copy.size);
              restore(await unpack(copy));
              continue; // Canonical backup takes priority over its human-readable mirrors.
            } catch (e) { warning(copy.path,e); }
          }
          const notes = [];
          for (const entry of entries) {
            if (!/\.(md|markdown|txt)$/i.test(entry.path)) continue;
            try {
              assert(entry.size <= 2 * MB, 'Заметка больше 2 МБ');
              reserve(entry.size);
              notes.push([entry.path, await unpack(entry)]);
            } catch (e) { warning(entry.path,e); }
          }
          if (!notes.length) result.warnings.push('В архиве нет доступных цифровок');
          importNotes(notes,result,stem(path));
        } else if (/\.(md|markdown|txt|json)$/i.test(path)) {
          const json = /\.json$/i.test(path);
          assert(json || file.size <= 2 * MB, 'Заметка больше 2 МБ');
          reserve(file.size);
          const text = dec.decode(new Uint8Array(await file.arrayBuffer()));
          if (json) restore(text);
          else loose.push([path,text]);
        } else result.warnings.push('Неизвестный формат: ' + base(path));
      } catch (e) { warning(path,e); }
    }
    importNotes(loose,result,'');
    return result;
  }
  globalThis.Exchange = Object.freeze({ read, readKey, markdown, archive });
})();
