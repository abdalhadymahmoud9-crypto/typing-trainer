const test = require('node:test');
const assert = require('node:assert');
const L = require('./logic.js');

test('normalize strips Arabic diacritics', () => {
  assert.strictEqual(L.normalize('مَدْرَسَة'), 'مدرسة');
});
test('compareWord detects exact match and mismatches', () => {
  assert.strictEqual(L.compareWord('cat', 'cat').correct, true);
  const r = L.compareWord('cut', 'cat');
  assert.strictEqual(r.correct, false);
  assert.deepStrictEqual(r.errors, ['a']);
});
test('missing characters count as errors on the expected key', () => {
  assert.deepStrictEqual(L.compareWord('ca', 'cat').errors, ['t']);
});
test('summarize computes WPM from correct words only (5 chars = 1 word)', () => {
  // 'hello world' typed right in 12s -> (5+1+5+1)=12 chars -> 2.4 words/0.2min = 12 wpm
  const s = L.summarize(['hello', 'world'], ['hello', 'world'], 12000);
  assert.strictEqual(s.wpm, 12);
  assert.strictEqual(s.accuracy, 100);
});
test('wrong words reduce accuracy and are not counted in WPM', () => {
  const s = L.summarize(['hello', 'world'], ['hello', 'wurld'], 60000);
  assert.strictEqual(s.correctWords, 1);
  assert.strictEqual(s.accuracy, 90);
  assert.deepStrictEqual(s.badKeys, { o: 1 });
});
test('pickWords never repeats the same word back to back', () => {
  const w = L.pickWords(['a', 'b'], 50);
  for (let i = 1; i < w.length; i++) assert.notStrictEqual(w[i], w[i - 1]);
});
test('weakKeys sorts by total errors', () => {
  const k = L.weakKeys([{ badKeys: { a: 1, b: 3 } }, { badKeys: { a: 4 } }], 2);
  assert.deepStrictEqual(k, [['a', 5], ['b', 3]]);
});
test('bestWpm filters by language and duration', () => {
  const h = [{ lang: 'en', secs: 30, wpm: 40 }, { lang: 'ar', secs: 30, wpm: 99 }, { lang: 'en', secs: 60, wpm: 70 }];
  assert.strictEqual(L.bestWpm(h, 'en', 30), 40);
});

test('lessons add keys cumulatively and cover all 12 steps', () => {
  assert.strictEqual(L.lessonCount(), 12);
  assert.strictEqual(L.lessonKeys(0).length, 8);
  assert.ok(L.lessonKeys(1).includes('KeyG') && L.lessonKeys(1).includes('KeyA'));
});
test('every layout key has a finger, and Arabic/English cover the same physical keys', () => {
  const en = Object.keys(L.LAYOUT.en), ar = Object.keys(L.LAYOUT.ar);
  assert.deepStrictEqual(en.sort(), ar.sort());
  en.forEach(k => assert.ok(L.FINGER[k], k));
});
test('Arabic home row matches the standard 101 layout', () => {
  assert.strictEqual(['KeyA','KeyS','KeyD','KeyF','KeyG','KeyH','KeyJ','KeyK','KeyL','Semicolon'].map(k => L.LAYOUT.ar[k]).join(''), 'شسيبلاتنمك');
});
test('lesson text only uses keys from that lesson and is the requested length', () => {
  const allowed = new Set(L.lessonKeys(2).map(k => L.LAYOUT.en[k]));
  const text = L.makeLessonText('en', 2, Math.random, 12);
  assert.strictEqual(text.split(' ').length, 12);
  text.replace(/ /g, '').split('').forEach(c => assert.ok(allowed.has(c), c));
});
test('new keys dominate a lesson after the first', () => {
  let fresh = 0, total = 0;
  for (let i = 0; i < 200; i++) L.makeLessonText('en', 3, Math.random, 10).replace(/ /g, '').split('').forEach(c => { total++; if (c === 'r' || c === 'u') fresh++; });
  assert.ok(fresh / total > 0.5);
});
test('tokenize keeps the Arabic lam-alef key as one token', () => {
  assert.deepStrictEqual(L.tokenize('ar', 'بلا ب'), ['ب', 'لا', ' ', 'ب']);
});
test('isHit judges the physical key; character only as fallback when no code', () => {
  assert.ok(L.isHit('ar', 'ش', { key: 'ش', code: 'KeyA' }));
  assert.ok(L.isHit('ar', 'ش', { key: 'a', code: 'KeyA' }));
  assert.ok(!L.isHit('ar', 'ش', { key: 's', code: 'KeyS' }));
  assert.ok(L.isHit('en', 'a', { key: 'A', code: 'KeyA' }));
  assert.ok(!L.isHit('en', 'a', { key: 'a', code: 'KeyS' }), 'right character from the wrong physical key must not count');
  assert.ok(!L.isHit('ar', 'ش', { key: 'ش', code: 'KeyS' }));
  assert.ok(L.isHit('ar', 'ش', { key: 'ش', code: '' }));
  assert.ok(!L.isHit('ar', 'ش', { key: 'س', code: '' }));
  assert.ok(L.isHit('en', ' ', { key: ' ', code: 'Space' }));
});
test('gradeLesson stars and pass threshold', () => {
  assert.strictEqual(L.gradeLesson(40, 5, 60000).passed, false);   // 89%
  assert.strictEqual(L.gradeLesson(40, 1, 60000).stars, 1);        // 97.5 -> 98? 40/41=97.6 -> 98 but wpm 8
  assert.strictEqual(L.gradeLesson(150, 1, 60000).stars, 3);       // 99%, 30 wpm
  assert.strictEqual(L.gradeLesson(100, 1, 60000).stars, 2);       // 99%, 20 wpm
});
test('unlocking and recording lesson progress', () => {
  let p = {};
  assert.ok(L.isUnlocked(p, 'en', 0)); assert.ok(!L.isUnlocked(p, 'en', 1));
  p = L.recordLesson(p, 'en', 0, { stars: 2, acc: 98, wpm: 22 });
  assert.ok(L.isUnlocked(p, 'en', 1)); assert.ok(!L.isUnlocked(p, 'ar', 1));
  p = L.recordLesson(p, 'en', 0, { stars: 1, acc: 96, wpm: 30 });
  assert.deepStrictEqual(p.en['0'], { stars: 2, acc: 98, wpm: 30, tries: 2 });
});

test('recordLesson survives an empty or partial saved record', () => {
  const p = L.recordLesson({ ar: { 0: {} } }, 'ar', 0, { stars: 2, acc: 98, wpm: 25 });
  assert.deepStrictEqual(p.ar['0'], { stars: 2, acc: 98, wpm: 25, tries: 1 });
});

test('keepInView leaves a word that is already visible alone', () => {
  assert.strictEqual(L.keepInView(40, 90, 0, 230, 10), 0);
});
test('keepInView scrolls down just enough when the word drops past the bottom', () => {
  // word bottom at 240 in a 230-tall box, 10px lead -> scroll 20
  assert.strictEqual(L.keepInView(200, 240, 0, 230, 10), 20);
});
test('keepInView scrolls back up when the word is above the top', () => {
  assert.strictEqual(L.keepInView(120, 160, 150, 230, 10), 110);
});
test('keepInView never goes negative', () => {
  assert.strictEqual(L.keepInView(2, 40, 0, 230, 10), 0);
});
test('keepInView keeps the same scroll position when the word sits mid-box', () => {
  assert.strictEqual(L.keepInView(150, 190, 60, 230, 10), 60);
});

// ---------- speed and accuracy model ----------
test('summarize reports gross and adjusted speed next to the strict figure', () => {
  const s = L.summarize(['hello', 'world'], ['hello', 'wurld'], 60000);
  assert.strictEqual(s.wpm, 1);          // one whole correct word: (5+1)/5 per minute
  assert.strictEqual(s.grossWpm, 2);     // 10 letters + 1 space = 11 chars -> 2.2
  assert.strictEqual(s.charAccuracy, 90);
  assert.strictEqual(s.adjWpm, 2);       // 2 gross scaled by 0.9, rounded
  assert.strictEqual(s.errors, 1);
});
test('adjusted speed collapses when the typing is wrong but fast', () => {
  const s = L.summarize(['aaa', 'bbb', 'ccc'], ['xxx', 'yyy', 'zzz'], 60000);
  assert.strictEqual(s.accuracy, 0);
  assert.strictEqual(s.adjWpm, 0);
  assert.ok(s.grossWpm > 0);
});
test('consistency is 100 for identical runs and lower when speed swings', () => {
  const steady = [{ lang: 'en', secs: 30, wpm: 30 }, { lang: 'en', secs: 30, wpm: 30 }, { lang: 'en', secs: 30, wpm: 30 }];
  assert.strictEqual(L.consistency(steady, 'en', 30), 100);
  const wild = [{ lang: 'en', secs: 30, wpm: 10 }, { lang: 'en', secs: 30, wpm: 40 }, { lang: 'en', secs: 30, wpm: 20 }];
  assert.ok(L.consistency(wild, 'en', 30) < 60);
});
test('consistency says nothing until there are three runs to compare', () => {
  assert.strictEqual(L.consistency([{ lang: 'en', secs: 30, wpm: 30 }], 'en', 30), null);
  assert.strictEqual(L.consistency([], 'en', 30), null);
});
test('consistency only compares runs of the same language and length', () => {
  const h = [{ lang: 'en', secs: 30, wpm: 30 }, { lang: 'ar', secs: 30, wpm: 99 }, { lang: 'en', secs: 60, wpm: 12 }];
  assert.strictEqual(L.consistency(h, 'en', 30), null);
});

// ---------- per-finger mistakes ----------
test('fingerOf maps physical keys to fingers and space to the thumb', () => {
  assert.strictEqual(L.fingerOf('KeyA'), 'L5');
  assert.strictEqual(L.fingerOf('KeyJ'), 'R2');
  assert.strictEqual(L.fingerOf('Semicolon'), 'R5');
  assert.strictEqual(L.fingerOf('Space'), 'TH');
  assert.strictEqual(L.fingerOf('KeyNope'), null);
});
test('fingerStats counts mistakes per finger from saved key codes', () => {
  const s = L.fingerStats([{ badCodes: { KeyA: 3, KeyQ: 1, KeyJ: 2 } }, { badCodes: { KeyA: 1 } }]);
  assert.deepStrictEqual(s.map(r => [r.finger, r.errors]), [['L5', 5], ['R2', 2]]);
  assert.strictEqual(s[0].name, L.FINGER_NAME.L5);
  assert.strictEqual(s[0].share + s[1].share, 100);
});
test('fingerStats falls back to wrong characters from older attempts', () => {
  const s = L.fingerStats([{ lang: 'en', badKeys: { q: 2, a: 1 } }]);
  assert.deepStrictEqual(s.map(r => [r.finger, r.errors]), [['L5', 3]]);
});
test('fingerStats ignores empty history and attempts without mistakes', () => {
  assert.deepStrictEqual(L.fingerStats([]), []);
  assert.deepStrictEqual(L.fingerStats([{ wpm: 20, badKeys: {} }]), []);
  assert.deepStrictEqual(L.fingerStats(null), []);
});
test('weakFingers returns the worst fingers first', () => {
  const h = [{ badCodes: { KeyP: 9, KeyA: 2, KeyL: 5 } }];
  assert.deepStrictEqual(L.weakFingers(h, 2), ['R5', 'R4']);
  assert.deepStrictEqual(L.weakFingers(h), ['R5']);
});
test('fingerCodes returns every key that finger owns', () => {
  const codes = L.fingerCodes(['L5']);
  assert.deepStrictEqual(codes.sort(), ['KeyA', 'KeyQ', 'KeyZ']);
});
test('drillText only uses the keys of the fingers being trained', () => {
  const codes = L.fingerCodes(['L4']);
  const allowed = new Set(codes.map(c => L.LAYOUT.en[c]));
  const text = L.drillText('en', codes, Math.random, 12);
  assert.strictEqual(text.split(' ').length, 12);
  text.replace(/ /g, '').split('').forEach(c => assert.ok(allowed.has(c), c));
});
test('drillText never repeats the same word twice in a row', () => {
  const text = L.drillText('en', L.fingerCodes(['L5']), Math.random, 15).split(' ');
  for (let i = 1; i < text.length; i++) assert.notStrictEqual(text[i], text[i - 1]);
});
test('drillText handles an empty key set', () => {
  assert.strictEqual(L.drillText('en', [], Math.random, 5), '');
});
test('drillText works for the Arabic layout too', () => {
  const codes = L.fingerCodes(['L2']);
  const allowed = new Set(codes.map(c => L.LAYOUT.ar[c]));
  const text = L.drillText('ar', codes, Math.random, 8);
  assert.ok(text.length > 0);
  L.tokenize('ar', text).forEach(t => { if (t !== ' ') assert.ok(allowed.has(t), t); });
});
