(function () {
  'use strict';
  var L = window.TypingLogic;
  var KEY = 'typing-trainer-history-v1';
  var $ = function (id) { return document.getElementById(id); };
  var state = { lang: 'ar', secs: 30, words: [], idx: 0, typed: [], start: 0, timerId: null, done: false, badCodes: {} };

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function save(h) { try { localStorage.setItem(KEY, JSON.stringify(h.slice(-50))); } catch (e) {} }

  function render() {
    var box = $('words');
    box.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    $('input').dir = box.dir;
    box.innerHTML = '';
    state.words.forEach(function (w, i) {
      var s = document.createElement('span');
      s.className = 'w' + (i === state.idx ? ' cur' : '');
      if (i < state.idx) s.className += L.compareWord(state.typed[i], w).correct ? ' ok' : ' no';
      s.textContent = w;
      box.appendChild(s);
      box.appendChild(document.createTextNode(' '));
    });
    var cur = box.querySelector('.cur');
    if (cur) {
      var br = box.getBoundingClientRect(), cr = cur.getBoundingClientRect();
      var curTop = cr.top - br.top + box.scrollTop, curBottom = cr.bottom - br.top + box.scrollTop;
      box.scrollTop = L.keepInView(curTop, curBottom, box.scrollTop, box.clientHeight, 10);
    }
  }

  function reset() {
    clearInterval(state.timerId);
    state.words = L.pickWords(L.BANK[state.lang], 120);
    state.idx = 0; state.typed = []; state.start = 0; state.done = false; state.badCodes = {};
    $('timer').textContent = state.secs;
    $('bar').style.width = '0%'; $('livewpm').textContent = '0';
    $('hint').textContent = 'ابدأ الكتابة وهيشتغل العدّاد';
    $('input').value = ''; $('input').disabled = false;
    $('result').hidden = true;
    $('words').scrollTop = 0;
    render();
    $('input').focus();
  }

  function tick() {
    var left = state.secs - Math.floor((Date.now() - state.start) / 1000);
    $('timer').textContent = Math.max(left, 0);
    var el = Date.now() - state.start;
    $('bar').style.width = Math.min(100, el / (state.secs * 10)) + '%';
    $('livewpm').textContent = L.summarize(state.words, state.typed, el).wpm;
    if (left <= 0) finish();
  }

  function finish() {
    if (state.done) return;
    state.done = true;
    clearInterval(state.timerId);
    var partial = $('input').value.trim();
    var typed = state.typed.slice();
    if (partial) typed.push(partial);
    var elapsed = Math.min(Date.now() - state.start, state.secs * 1000);
    var s = L.summarize(state.words, typed, elapsed);
    var h = load();
    h.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), t: Date.now(), lang: state.lang, secs: state.secs, wpm: s.wpm, acc: s.accuracy, adjWpm: s.adjWpm, grossWpm: s.grossWpm, badKeys: s.badKeys, badCodes: state.badCodes });
    save(h);
    $('input').disabled = true;
    $('r-wpm').textContent = s.wpm;
    $('r-adj').textContent = s.adjWpm;
    $('r-acc').textContent = s.accuracy + '%';
    var cons = L.consistency(h, state.lang, state.secs);
    $('r-cons').textContent = cons == null ? '—' : cons + '%';
    $('r-words').textContent = s.correctWords;
    $('r-best').textContent = L.bestWpm(h, state.lang, state.secs);
    $('result').hidden = false;
    $('hint').textContent = 'خلصت. اضغط «جملة جديدة» تجرب تاني';
    drawStats();
  }

  function onInput(e) {
    if (state.done) return;
    var v = e.target.value;
    if (!state.start && v.trim()) {
      state.start = Date.now();
      state.timerId = setInterval(tick, 200);
      $('hint').textContent = 'كمّل...';
    }
    if (/\s$/.test(v) && v.trim()) {
      state.typed[state.idx] = v.trim();
      state.idx++;
      e.target.value = '';
      render();
    } else if (/^\s+$/.test(v)) {
      e.target.value = '';
    }
  }

  function drawStats() {
    var h = load();
    drawFingers(h);
    var cv = $('chart'), ctx = cv.getContext('2d');
    var pts = h.slice(-20);
    $('chart-empty').hidden = pts.length > 0;
    cv.hidden = pts.length === 0;
    if (pts.length) {
      var w = cv.clientWidth, ht = cv.clientHeight, dpr = window.devicePixelRatio || 1;
      cv.width = w * dpr; cv.height = ht * dpr; ctx.scale(dpr, dpr); ctx.direction = 'ltr'; ctx.clearRect(0, 0, w, ht);
      var max = Math.max.apply(null, pts.map(function (p) { return p.wpm; }).concat([10]));
      ctx.strokeStyle = 'rgba(12,12,14,.12)'; ctx.fillStyle = '#5B6068'; ctx.font = '12px sans-serif';
      ctx.beginPath(); ctx.moveTo(30, 10); ctx.lineTo(30, ht - 20); ctx.lineTo(w - 6, ht - 20); ctx.stroke();
      ctx.fillText(max, 2, 18); ctx.fillText('0', 12, ht - 22);
      var x0 = 36, step = pts.length > 1 ? (w - 50) / (pts.length - 1) : 0;
      ctx.strokeStyle = '#E01127'; ctx.lineWidth = 2.5; ctx.beginPath();
      pts.forEach(function (p, i) {
        var x = x0 + i * step, y = (ht - 20) - (p.wpm / max) * (ht - 36);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.stroke(); ctx.fillStyle = '#E01127';
      pts.forEach(function (p, i) {
        ctx.beginPath(); ctx.arc(x0 + i * step, (ht - 20) - (p.wpm / max) * (ht - 36), 3.5, 0, 7); ctx.fill();
      });
    }
    var wk = L.weakKeys(h, 8), el = $('weak');
    el.innerHTML = '';
    if (!wk.length) { el.innerHTML = '<span class="muted">هتظهر بعد أول محاولة فيها غلطات.</span>'; return; }
    wk.forEach(function (p) {
      var s = document.createElement('span');
      s.textContent = p[0] + ' × ' + p[1];
      el.appendChild(s);
    });
  }

  var FCOLORS = { L5: '#C2185B', L4: '#C2410C', L3: '#A16207', L2: '#15803D', R2: '#0369A1', R3: '#4338CA', R4: '#7E22CE', R5: '#BE185D', TH: '#b3a6d1' };

  // Mistakes counted per finger, because "your left pinky is the problem" is actionable
  // and "you made 40 mistakes" is not.
  function drawFingers(h) {
    var box = $('fingers'), btn = $('drill-weak');
    if (!box) return;
    var rows = L.fingerStats(h);
    box.innerHTML = '';
    if (!rows.length) {
      box.innerHTML = '<span class="muted">هتظهر بعد أول محاولة فيها غلطات.</span>';
      if (btn) btn.hidden = true;
      return;
    }
    var max = rows[0].errors || 1;
    rows.forEach(function (r) {
      var row = document.createElement('div'); row.className = 'fr';
      var dot = document.createElement('i'); dot.style.background = FCOLORS[r.finger] || '#888';
      var name = document.createElement('b'); name.textContent = r.name;
      var bar = document.createElement('span'); bar.className = 'frbar';
      var fill = document.createElement('i'); fill.style.background = FCOLORS[r.finger] || '#888';
      fill.style.width = Math.max(6, Math.round((r.errors / max) * 100)) + '%'; bar.appendChild(fill);
      var num = document.createElement('span'); num.className = 'frn'; num.textContent = r.errors + ' · ' + r.share + '%';
      row.appendChild(dot); row.appendChild(name); row.appendChild(bar); row.appendChild(num);
      box.appendChild(row);
    });
    if (btn) { btn.hidden = false; btn.textContent = 'درّب ' + rows[0].name; }
  }

  if ($('drill-weak')) $('drill-weak').onclick = function () {
    var h = load(), rows = L.fingerStats(h);
    if (!rows.length || !window.TTLessons) return;
    // the worst finger, plus the runner-up when it is close, so a drill trains a pattern and not one key
    var fingers = [rows[0].finger];
    if (rows[1] && rows[1].errors >= rows[0].errors / 2) fingers.push(rows[1].finger);
    window.TTLessons.drill(state.lang, L.fingerCodes(fingers), 'تدريب: ' + rows[0].name);
  };

  function paintNet() {
    var el = $('net');
    if (!el) return;
    el.textContent = navigator.onLine ? '' : 'أوفلاين — التطبيق شغال من النسخة المحفوظة على الجهاز';
  }
  window.addEventListener('online', paintNet);
  window.addEventListener('offline', paintNet);
  paintNet();

  // Mistakes are read off the physical key that was pressed, so a wrong finger is recorded
  // even when the wrong character happens to be the right one (Arabic layout on an English keyboard).
  $('input').addEventListener('keydown', function (e) {
    if (state.done || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!e.key || e.key.length !== 1 || e.key === ' ') return;
    var target = L.normalize(state.words[state.idx] || '');
    var at = L.normalize(e.target.value).length;
    var want = target[at];
    if (want && L.normalize(e.key) !== want) {
      var code = e.code && e.code !== 'Unidentified' ? e.code : 'Unknown';
      state.badCodes[code] = (state.badCodes[code] || 0) + 1;
    }
  });

  function setBtn(group, active) {
    group.forEach(function (b) { b.classList.toggle('on', b === active); b.setAttribute('aria-pressed', b === active); });
  }
  var langBtns = [$('lang-ar'), $('lang-en')], timeBtns = [$('t-30'), $('t-60')];
  $('lang-ar').onclick = function () { state.lang = 'ar'; setBtn(langBtns, this); reset(); };
  $('lang-en').onclick = function () { state.lang = 'en'; setBtn(langBtns, this); reset(); };
  $('t-30').onclick = function () { state.secs = 30; setBtn(timeBtns, this); reset(); };
  $('t-60').onclick = function () { state.secs = 60; setBtn(timeBtns, this); reset(); };
  $('restart').onclick = reset;
  $('clear').onclick = function () { if (confirm('تمسح كل السجل؟')) { save([]); drawStats(); } };
  $('input').addEventListener('input', onInput);
  window.addEventListener('resize', drawStats);
  window.TT = { $: $ };
  reset(); drawStats();
})();
