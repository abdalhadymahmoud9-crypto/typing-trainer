// Runs the real page scripts against a small fake DOM and a fake clock.
// It cannot prove the layout looks right, but it does prove a full typing run,
// the finger panel and the finger drill actually execute and save what they should.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeDom() {
  const els = new Map();
  const handlers = new Map();
  function el(id) {
    if (els.has(id)) return els.get(id);
    const classes = new Set();
    const node = {
      id, tagName: 'DIV', textContent: '', hidden: false, dir: '', value: '', disabled: false,
      scrollTop: 0, clientWidth: 800, clientHeight: 160, children: [], dataset: {},
      _html: '', _listeners: {},
      classList: {
        add: (c) => classes.add(c), remove: (c) => classes.delete(c),
        toggle: (c, on) => { if (on === undefined ? !classes.has(c) : on) classes.add(c); else classes.delete(c); },
        contains: (c) => classes.has(c), _set: classes,
      },
      style: { setProperty() {}, get width() { return this._w || ''; }, set width(v) { this._w = v; }, _w: '' },
      appendChild(c) { this.children.push(c); return c; },
      setAttribute() {}, focus() {}, scrollIntoView() {},
      addEventListener(type, fn) { (this._listeners[type] = this._listeners[type] || []).push(fn); },
      querySelector() { return null; }, querySelectorAll() { return []; },
      getBoundingClientRect() { return { top: 0, left: 0, bottom: 0, right: 0, width: 800, height: 40 }; },
      getContext() { return ctx; },
    };
    Object.defineProperty(node, 'innerHTML', {
      get() { return this._html; },
      set(v) { this._html = v; this.children = []; },
    });
    els.set(id, node);
    return node;
  }
  const ctx = new Proxy({}, { get: (t, k) => (k === 'canvas' ? {} : () => {}), set: () => true });
  const document = {
    getElementById: el,
    createElement: () => el('el-' + Math.random()),
    createTextNode: (t) => ({ textContent: t }),
    addEventListener(type, fn) { (handlers.get(type) || handlers.set(type, []).get(type)).push(fn); },
    querySelector: () => null,
    querySelectorAll: () => [],
    activeElement: { tagName: 'BODY' },
  };
  const winHandlers = {};
  const window = {
    addEventListener(type, fn) { (winHandlers[type] = winHandlers[type] || []).push(fn); },
    devicePixelRatio: 1, location: { protocol: 'https:' }, navigator: { onLine: true },
  };
  return { el, document, window, winHandlers, handlers };
}

function boot(history) {
  const dom = makeDom();
  const store = {};
  if (history) store['typing-trainer-history-v1'] = JSON.stringify(history);
  const localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    key: () => null, length: 0,
  };
  let now = 1000000;
  const intervals = [];
  const sandbox = {
    window: dom.window, document: dom.document, localStorage,
    navigator: { onLine: true }, console, JSON, Math, String, Number, Object, Array, isFinite, parseInt,
    setInterval: (fn) => { intervals.push(fn); return intervals.length; },
    clearInterval: () => {}, setTimeout: () => {}, clearTimeout: () => {},
    confirm: () => true,
    Date: class extends Date { static now() { return now; } },
    requestAnimationFrame: () => {},
  };
  sandbox.window.document = dom.document;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const run = (f) => vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), sandbox, { filename: f });
  run('logic.js');
  sandbox.window.TypingLogic = sandbox.TypingLogic;
  run('app.js');
  run('lessons.js');
  return {
    dom, sandbox, store, intervals,
    el: dom.el,
    advance: (ms) => { now += ms; },
    tick: () => intervals.forEach((fn) => fn()),
  };
}

test('a full run saves speed, accuracy and per-key mistakes', () => {
  const app = boot([]);
  const words = app.el('words');
  const target = words.children[0].textContent;
  assert.ok(target && target.length > 1, 'the first word should be rendered');

  const input = app.el('input');
  // one deliberate mistake on the wrong physical key, then the word typed correctly
  input._listeners.keydown.forEach((fn) => fn({ key: 'x', code: 'KeyX', ctrlKey: false, target: { value: '' } }));
  input.value = target + ' ';
  input._listeners.input.forEach((fn) => fn({ target: input }));
  assert.strictEqual(input.value, '', 'a space should commit the word and clear the box');

  app.advance(31000);
  app.tick();

  const saved = JSON.parse(app.store['typing-trainer-history-v1']);
  assert.strictEqual(saved.length, 1);
  const run = saved[0];
  assert.strictEqual(run.lang, 'ar');
  assert.strictEqual(run.secs, 30);
  assert.ok(run.wpm >= 1, 'a correct word in 30s should score at least 1 wpm');
  assert.ok(run.adjWpm >= 0);
  assert.deepStrictEqual(run.badCodes, { KeyX: 1 }, 'the wrong physical key is recorded');
  assert.strictEqual(app.el('result').hidden, false, 'the result panel opens');
  assert.ok(app.el('r-adj').textContent !== '', 'the adjusted speed is filled in');
});

test('the finger panel and its drill use the mistakes that were saved', () => {
  const app = boot([
    { lang: 'ar', secs: 30, wpm: 20, acc: 95, badCodes: { KeyQ: 4, KeyA: 2, KeyJ: 1 } },
    { lang: 'ar', secs: 30, wpm: 22, acc: 96, badKeys: { س: 2 } },
  ]);
  app.dom.winHandlers.resize.forEach((fn) => fn());
  const fingers = app.el('fingers');
  assert.ok(fingers.children.length >= 2, 'a row per finger that made mistakes');
  const btn = app.el('drill-weak');
  assert.strictEqual(btn.hidden, false, 'the drill button appears');
  assert.match(btn.textContent, /^درّب /);

  btn.onclick();
  assert.strictEqual(app.el('stage').classList.contains('on'), true, 'the drill opens the practice stage');
  assert.strictEqual(app.el('pane-lessons').hidden, false, 'the drill must show the lessons pane, not leave the test pane up');
  assert.strictEqual(app.el('pane-test').hidden, true);
  assert.match(app.el('st-title').textContent, /^تدريب: /);
  assert.ok(app.el('ribbon').children.length > 3, 'the drill renders its tokens');
  assert.ok(app.el('st-msg').textContent.includes('الصوابع'));
});

test('the drill is practice: finishing it does not touch lesson progress', () => {
  const app = boot([{ lang: 'en', secs: 30, wpm: 20, acc: 95, badCodes: { KeyP: 3 } }]);
  app.dom.winHandlers.resize.forEach((fn) => fn());
  app.el('drill-weak').onclick();
  const before = app.store['typing-trainer-lessons-v1'];
  // press Escape to leave, which is the same path a learner takes
  app.dom.handlers.get('keydown').forEach((fn) => fn({ key: 'Escape', preventDefault() {} }));
  assert.strictEqual(app.store['typing-trainer-lessons-v1'], before, 'no lesson record was written');
});

test('a page with no history still loads and shows the empty states', () => {
  const app = boot([]);
  app.dom.winHandlers.resize.forEach((fn) => fn());
  assert.strictEqual(app.el('drill-weak').hidden, true);
  assert.match(app.el('fingers').innerHTML, /هتظهر/);
});
