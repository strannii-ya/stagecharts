// Run with: node tests/score.test.js
if (typeof require === 'function') require('../score.js');
(() => {
  const {bars, expand, transpose} = globalThis.Score;
  function equal(actual, expected, description) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      throw new Error(description + ' — got ' + JSON.stringify(actual) + ' expected ' + JSON.stringify(expected));
    }
  }
  function plays(input, expected) {
    equal(expand(input),expected.split(' '),input);
  }
  plays('G |: A | B :| C','G A B A B C');
  plays('G|:A|B:|C','G A B A B C');
  plays('G |: A | B :| x3 C','G A B A B A B C');
  plays('G |: A | B\nD | E :| x3\nC','G A B D E A B D E A B D E C');
  plays('F | E x2\nD | C\nF | C','F E F E D C F C');
  plays('[Часть] х2\nA | B ×3\nC','A B A B A B C A B A B A B C');
  plays('[Игра] x2\nBm | A x2\n1: G | D\n2: F# | E','Bm A Bm A G D Bm A Bm A F# E');
  plays('|: A | B | 1: C :| 2: D','A B C A B D');
  plays('|: A | B\n1: C :|\n2: D\nG | E','A B C A B D G E');
  plays('|: A | B\n1,2: C :| x3\n3: D','A B C A B C A B D');
  plays('|: G\n1: C :|\n2: D\n3: E\nF','G C G D G E F');
  plays('[Соло] x2\nG | A\nE в первый раз\nF во второй раз','G A E G A F');
  plays('[Тема · x2]\nD | D/F# | %\n!Вместе!\nN.C.','D D/F# D/F# N.C. D D/F# D/F# N.C.');
  plays('Em | C } %c\nF | B } x2 %c\nA %c','Em C F B Em C F B A');
  plays('[A]\nF | G | A | B\n[B]\nC | D\n[A] 2-3\n[B] -1','F G A B C D G A D');
  plays('[Verse 1]\nG | F\n[Verse 2 · как Verse 1]','G F G F');
  plays('[Рифф]\nC | A | B\n[Рифф] х2','C A B C A B C A B');
  plays('---\ntitle: C\n---\n\x60\x60\x60chords\nG | Am %c\nD %t\n\x60\x60\x60\nF','G Am');
  const offsets='🎸 вход!\r\n[Ход] x2\r\n |: F#m7/A C# | % :| x3 Gm > стоп %c\r\n1: N.C.';
  equal(bars(offsets).map(b=>offsets.slice(b.start,b.end)),['F#m7/A C#','%','Gm >','N.C.'],'editor offsets incl. CRLF and surrogate pairs');
  equal(transpose('[C]\nDmaj7/A | Bm7b5 | C6/9 | G#sus4 %c\nE %t',2),'[C]\nEmaj7/B | C#m7b5 | D6/9 | A#sus4 %c\nE %t','slash bass and chord extensions');
  equal(transpose('Bb Dm | Eb/G | F7 (2/4)',-2),'Ab Cm | Db/F | Eb7 (2/4)','flat chords');
  equal(transpose('[Тема] x2\n|: D7 | % :| x3',12),'[Тема] x2\n|: D7 | % :| x3','full octave');
  equal(expand('[A] x99\nB | C x99').length,4096,'bounded expansion');
  const {normalizeKey,transposeKey}=globalThis.Score;
  equal(normalizeKey('F♯ minor'),'F#m','minor metadata');
  equal(normalizeKey('B♭'),'Bb','flat key');
  equal(normalizeKey('CM'),'C','major metadata');
  equal(normalizeKey('Dm7'),'','seventh chord is not a key');
  equal(transposeKey('',2),'','no inferred key');
  equal(transposeKey('Em',2),'F#m','minor transposition');
  equal(transposeKey('C',-2),'Bb','major with flats');
  equal(transposeKey('Am',1),'Bbm','readable minor spelling');
  equal(transpose('Em | C | G | D/F#',1,'Em'),'Fm | Db | Ab | Eb/G','key-aware slash chords');
  equal(transpose('Dm7 | G7 | Cmaj7 | A7',-2,'C'),'Cm7 | F7 | Bbmaj7 | G7','non-tonic first chord');
  equal(transpose('F#m | C#7/E# | D | E',1,'F#m'),'Gm | D7/F# | Eb | F','leading tone');
  const keys='C Db D Eb E F F# Gb G Ab A Bb B Cb C# Cm C#m Dm D#m Ebm Em Fm F#m Gm G#m Abm Am A#m Bbm Bm'.split(' ');
  for(const key of keys)for(let n=-11;n<=11;n++){
    const target=transposeKey(key,n);
    equal(transpose(key,n,key),target,'tonic agrees with displayed key');
    equal(target.endsWith('m'),key.endsWith('m'),'preserve mode');
  }
  console.log('Score checks passed');
})();
