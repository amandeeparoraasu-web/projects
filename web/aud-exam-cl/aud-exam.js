/*!
 * AUD Mock Exam Engine — framework-agnostic, zero dependencies.
 * Usage:  AUDExam.mount(document.getElementById('aud'), { fullscreen:false });
 * Data:   load data/exam*.js before or after this file (they push into window.AUD_DATA).
 */
(function (global) {
  'use strict';

  var CFG = {
    totalSeconds: 4 * 60 * 60,      // official AUD seat time: 4 hours
    breakSeconds: 15 * 60,          // standardized break (clock paused), offered after Testlet 3
    passScore: 75,
    mcqWeight: 0.5, tbsWeight: 0.5, // AICPA AUD score weighting: 50% MCQ / 50% TBS
    tbsSplit: [2, 3, 2],            // TBS per testlet (Testlets 3–5)
    // Raw % -> estimated scaled score. The AICPA uses IRT scaling, so this is an approximation:
    // ~65% weighted raw maps to 75.
    rawAtPass: 0.65,
    // Differentiator / provenance label shown on every screen and in every item ID
    // Pacing plan (minutes per testlet) = 235 min + 5 min buffer. MCQ target ≈ 75 sec each.
    pace: [50, 50, 40, 55, 40],
    mcqTargetSec: 75, mcqNudgeSec: 150,
    // Evaluation sheets are emailed by the aud-mailer Worker; recipients live server-side only.
    mailerUrl: 'https://aud-mailer.amandeeparoraasu.workers.dev',
    brandTag: 'CL',
    brandLabel: 'Created with Claude (Anthropic)'
  };
  function badge() { return '<span class="aud-cl" title="' + CFG.brandLabel + '">' + CFG.brandTag + '</span>'; }

  var AREAS = {
    1: 'Ethics, Professional Responsibilities & General Principles',
    2: 'Assessing Risk & Developing a Planned Response',
    3: 'Performing Further Procedures & Obtaining Evidence',
    4: 'Forming Conclusions & Reporting'
  };
  var AREA_W = { 1: '15–25%', 2: '25–35%', 3: '30–40%', 4: '10–20%' };
  var L = ['A', 'B', 'C', 'D', 'E', 'F'];

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(root, sel) { return root.querySelector(sel); }
  function $all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(arr, seed) { var a = arr.slice(), r = rng(seed); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
  function slug(n) { return String(n).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'user'; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
  function fmt(sec) { sec = Math.max(0, Math.round(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function pct(n, d) { return d ? Math.round(n / d * 1000) / 10 : 0; }
  function num(v) { if (v == null) return NaN; var s = String(v).replace(/[$,%\s]/g, ''); if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1); return s === '' ? NaN : Number(s); }
  var FLAG_SVG = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M3 1h1v14H3zM5 2h8l-2 3 2 3H5z"/></svg>';

  // ---------- data ----------
  function buildExams() {
    var raw = global.AUD_DATA || [], map = {};
    raw.forEach(function (chunk) {
      var e = map[chunk.exam] || (map[chunk.exam] = { id: chunk.exam, title: CFG.brandTag + ' AUD Mock Exam ' + chunk.exam, mcq: [], tbs: [] });
      if (chunk.title) e.title = CFG.brandTag + ' ' + chunk.title;
      if (chunk.tag) e.tag = chunk.tag;
      if (chunk.mcq) e.mcq = e.mcq.concat(chunk.mcq);
      if (chunk.tbs) e.tbs = e.tbs.concat(chunk.tbs);
    });
    return Object.keys(map).sort(function (a, b) { return a - b; }).map(function (k) {
      var e = map[k];
      e.code = CFG.brandTag + '-E' + e.id;
      e.mcq.forEach(function (q, i) {
        q.id = q.id || (e.code + '-M' + (i < 9 ? '0' : '') + (i + 1));
        // Deterministic option shuffle (keeps answer letters balanced; same order on every load).
        if (!q._sh && !q.fixed) {
          var perm = shuffle(q.o.map(function (_, k) { return k; }), hash(q.id + '|' + q.q.length));
          q.o = perm.map(function (k) { return q.o[k]; });
          if (q.r) { var rr = q.r; q.r = perm.map(function (k) { return rr[k]; }); }
          q.c = perm.indexOf(q.c); q._sh = true;
        }
      });
      e.tbs.forEach(function (t, i) { t.id = t.id || (e.code + '-T' + (i + 1)); });
      return e;
    });
  }

  function rowOptions(t, r) { return r.o || (t.lists && t.lists[r.list]) || []; }
  function rowCorrect(t, r, v) {
    if (v == null || v === '') return false;
    if (r.type === 'num') { var n = num(v); return !isNaN(n) && Math.abs(n - r.a) <= (r.tol != null ? r.tol : 0.5); }
    return Number(v) === r.a;
  }
  function rowAnswerText(t, r) { return r.type === 'num' ? (r.fmt ? r.fmt : Number(r.a).toLocaleString()) : rowOptions(t, r)[r.a]; }
  function rowUserText(t, r, v) {
    if (v == null || v === '') return '<em>No response</em>';
    return r.type === 'num' ? esc(v) : esc(rowOptions(t, r)[Number(v)]);
  }

  // ---------- engine ----------
  function Exam(root, opts) {
    this.root = root; this.opts = opts || {};
    this.baseKey = this.opts.storageKey || 'aud-mock-exam-v1';
    this.profile = lsGet(this.baseKey + ':profile') || null;
    this.key = this.profile ? this.baseKey + ':u:' + slug(this.profile) : this.baseKey;
    this.exams = buildExams();
    var tagged = this.exams.filter(function (x) { return x.tag; })[0];
    this.ui = { modal: null, calc: false, filter: 'all', tab: 0, sel: tagged ? tagged.id : (this.exams.length ? this.exams[0].id : null), mode: this.opts.defaultMode || 'exam' };
    this.calc = { cur: '0', prev: null, op: null, mem: 0, fresh: true, expr: '' };
    root.classList.add('aud-root');
    if (this.opts.fullscreen) root.classList.add('aud-full');
    this.load();
    this.bind();
    this.render();
    var self = this;
    this.tick = setInterval(function () { self.onTick(); }, 1000);
  }

  Exam.prototype.profiles = function () { try { return JSON.parse(lsGet(this.baseKey + ':profiles') || '[]'); } catch (e) { return []; } };
  Exam.prototype.setProfile = function (name) {
    name = String(name || '').trim().slice(0, 40); if (!name) return;
    var list = this.profiles(), first = !list.length, legacy = lsGet(this.baseKey);
    if (list.indexOf(name) < 0) list.push(name);
    lsSet(this.baseKey + ':profiles', JSON.stringify(list));
    lsSet(this.baseKey + ':profile', name);
    this.profile = name; this.key = this.baseKey + ':u:' + slug(name);
    if (first && legacy && !lsGet(this.key)) { lsSet(this.key, legacy); lsSet(this.key + ':last', lsGet(this.baseKey + ':last')); lsSet(this.key + ':history', lsGet(this.baseKey + ':history')); lsSet(this.baseKey, null); lsSet(this.baseKey + ':last', null); lsSet(this.baseKey + ':history', null); }
    this.load(); this.ui.modal = null; this.render();
  };
  Exam.prototype.switchProfile = function () { lsSet(this.baseKey + ':profile', null); this.profile = null; this.key = this.baseKey; this.s = { phase: 'start' }; this.render(); };
  Exam.prototype.history = function () { try { return JSON.parse(lsGet(this.key + ':history') || '[]'); } catch (e) { return []; } };

  Exam.prototype.exam = function () { var id = this.s && this.s.examId; return this.exams.filter(function (e) { return e.id === id; })[0]; };

  Exam.prototype.load = function () {
    this.s = null;
    try { var j = global.localStorage && localStorage.getItem(this.key); if (j) this.s = JSON.parse(j); } catch (e) { this.s = null; }
    if (this.s && !this.exam()) this.s = null;
    if (!this.s) this.s = { phase: 'start' };
    if (this.s.phase === 'exam' || this.s.phase === 'break') this.s.paused = true; // resume on demand after reload
  };
  Exam.prototype.save = function () { try { localStorage.setItem(this.key, JSON.stringify(this.s)); } catch (e) { /* storage unavailable: in-memory only */ } };

  // Simulation-only sets (no MCQs) use just the three TBS testlets and their time budgets.
  function paceFor(e) { return e && !e.mcq.length ? CFG.pace.slice(2) : CFG.pace; }
  function totalFor(e) { return e && !e.mcq.length ? paceFor(e).reduce(function (a, b) { return a + b; }, 0) * 60 : CFG.totalSeconds; }
  Exam.prototype.paceOf = function (i) { return paceFor(this.exam())[i]; };
  Exam.prototype.testlets = function () {
    var e = this.exam(), s = this.s; if (!e) return [];
    var order = s.order.map(function (i) { return e.mcq[i]; });
    var half = Math.ceil(order.length / 2), out = [];
    if (order.length) {
      out.push({ kind: 'mcq', items: order.slice(0, half) });
      out.push({ kind: 'mcq', items: order.slice(half) });
    }
    var k = 0;
    CFG.tbsSplit.forEach(function (n, gi) {
      var take = gi === CFG.tbsSplit.length - 1 ? e.tbs.length - k : n;
      out.push({ kind: 'tbs', items: e.tbs.slice(k, k + take) }); k += take;
    });
    return out;
  };
  Exam.prototype.cur = function () { return this.testlets()[this.s.testlet]; };
  Exam.prototype.item = function () { var t = this.cur(); return t && t.items[this.s.idx]; };
  Exam.prototype.itemKey = function (it, kind) { return (kind === 'tbs' ? 't:' : 'm:') + it.id; };

  Exam.prototype.status = function (it, kind) {
    var a = this.s.answers;
    if (kind === 'mcq') return a['m:' + it.id] != null ? 'ans' : 'un';
    var n = 0; it.rows.forEach(function (r, i) { var v = a['t:' + it.id + ':' + i]; if (v != null && v !== '') n++; });
    return n === 0 ? 'un' : (n === it.rows.length ? 'ans' : 'part');
  };

  Exam.prototype.start = function (examId, mode, drill) {
    var e = this.exams.filter(function (x) { return x.id === examId; })[0];
    var seed = (Date.now() ^ (Math.random() * 1e9)) | 0;
    drill = drill == null ? null : Number(drill);
    this.s = {
      phase: 'exam', examId: examId, seed: seed, mode: mode || 'exam', drill: drill,
      order: shuffle(e.mcq.map(function (_, i) { return i; }), seed),
      testlet: drill == null ? 0 : drill, idx: 0,
      timeLeft: drill == null ? totalFor(e) : paceFor(e)[drill] * 60,
      answers: {}, flags: {}, strikes: {}, fb: {}, itemTime: {}, testletTime: [0, 0, 0, 0, 0], visits: {},
      breakLeft: CFG.breakSeconds, breakTaken: false, paused: false, startedAt: Date.now()
    };
    this.ui.tab = 0; this.save(); this.render();
  };

  Exam.prototype.onTick = function () {
    var s = this.s;
    if (s.paused) return;
    if (s.phase === 'exam') {
      s.timeLeft -= 1;
      var ci = this.item(), ct = this.cur();
      if (ci && !this.ui.modal) { var ck = this.itemKey(ci, ct.kind); s.itemTime[ck] = (s.itemTime[ck] || 0) + 1; }
      s.testletTime[s.testlet] = (s.testletTime[s.testlet] || 0) + 1;
      this.updatePace();
      if (s.timeLeft === 15 * 60 || s.timeLeft === 5 * 60) this.toast('Time remaining: ' + fmt(s.timeLeft));
      if (s.timeLeft <= 0) { s.timeLeft = 0; this.finish(true); return; }
      if (s.drill == null && s.mode === 'coach') { var tgt = this.paceOf(s.testlet) * 60, used = s.testletTime[s.testlet]; if (used === tgt) this.toast('Testlet ' + (s.testlet + 1) + ' target time (' + this.paceOf(s.testlet) + ' min) reached: finish up and submit'); }
      var t = $(this.root, '.aud-timer'); if (t) { t.lastChild.nodeValue = fmt(s.timeLeft); t.classList.toggle('warn', s.timeLeft <= 15 * 60); }
      if (s.timeLeft % 5 === 0) this.save();
    } else if (s.phase === 'break') {
      s.breakLeft -= 1;
      var b = $(this.root, '.aud-break-t'); if (b) b.textContent = fmt(s.breakLeft);
      if (s.breakLeft <= 0) { s.breakLeft = 0; this.endBreak(); }
      if (s.breakLeft % 5 === 0) this.save();
    }
  };

  Exam.prototype.toast = function (msg) {
    var d = document.createElement('div');
    d.style.cssText = 'position:absolute;top:56px;left:50%;transform:translateX(-50%);background:#b71c1c;color:#fff;padding:8px 16px;border-radius:4px;z-index:80;font-weight:bold';
    d.textContent = msg; this.root.appendChild(d); setTimeout(function () { d.remove(); }, 4000);
  };

  Exam.prototype.go = function (i) { var t = this.cur(); if (i < 0 || i >= t.items.length) return; this.s.idx = i; this.ui.tab = 0; this.ui.modal = null; this.save(); this.render(); };

  Exam.prototype.submitTestlet = function () {
    var s = this.s, n = this.testlets().length;
    this.ui.modal = null;
    if (s.testlet >= n - 1 || s.drill != null) { this.finish(false); return; }
    s.testlet += 1; s.idx = 0; this.ui.tab = 0;
    if (s.testlet === 3 && !s.breakTaken) { this.ui.modal = 'break'; }
    this.save(); this.render();
  };
  Exam.prototype.takeBreak = function () { this.s.phase = 'break'; this.s.breakTaken = true; this.ui.modal = null; this.save(); this.render(); };
  Exam.prototype.endBreak = function () { this.s.phase = 'exam'; this.save(); this.render(); };
  Exam.prototype.finish = function (timeout) {
    this.s.phase = 'results'; this.s.timedOut = !!timeout; this.s.finishedAt = Date.now();
    this.s.result = this.grade(); this.ui.modal = null; this.ui.calc = false; this.ui.filter = 'all';
    try { var hr = this.s.result, hl = this.history(); hl.unshift({ t: this.exam().title, d: this.s.finishedAt, sc: hr.scaled, p: hr.pass, m: Math.round(hr.mRaw * 100), b: Math.round(hr.tRaw * 100), mode: this.s.mode, drill: this.s.drill }); lsSet(this.key + ':history', JSON.stringify(hl.slice(0, 50))); } catch (e) { }
    this.s.mail = null; this.save(); this.render();
    this.reportSend(true);
    if (this.opts.onComplete) try { this.opts.onComplete(this.s.result); } catch (e) { }
  };

  Exam.prototype.grade = function () {
    var e = this.exam(), a = this.s.answers, area = {}, self = this, inc = this.included();
    [1, 2, 3, 4].forEach(function (k) { area[k] = { c: 0, t: 0 }; });
    var fb = this.s.fb || {}, study = this.s.mode === 'study';
    var mc = 0, mt = 0; e.mcq.forEach(function (q) { if (!inc[q.id]) return; mt++; var f0 = fb['m:' + q.id]; var ok = study && f0 && f0.first != null ? f0.first : a['m:' + q.id] === q.c; if (ok) mc++; area[q.a].t++; if (ok) area[q.a].c++; });
    var tc = 0, tt = 0;
    e.tbs.forEach(function (t) { if (!inc[t.id]) return; t.rows.forEach(function (r, i) { var f1 = fb['t:' + t.id]; var ok = study && f1 && f1.first && f1.first[i] != null ? f1.first[i] : rowCorrect(t, r, a['t:' + t.id + ':' + i]); tt++; area[t.a].t++; if (ok) { tc++; area[t.a].c++; } }); });
    var mRaw = mt ? mc / mt : 0, tRaw = tt ? tc / tt : 0;
    var raw = !mt ? tRaw : !tt ? mRaw : CFG.mcqWeight * mRaw + CFG.tbsWeight * tRaw;
    var scaled = raw <= CFG.rawAtPass ? raw / CFG.rawAtPass * 75 : 75 + (raw - CFG.rawAtPass) / (1 - CFG.rawAtPass) * 24;
    scaled = Math.max(0, Math.min(99, Math.round(scaled)));
    var used = (self.s.drill == null ? totalFor(e) : paceFor(e)[self.s.drill] * 60) - self.s.timeLeft;
    return { mc: mc, mt: mt, tc: tc, tt: tt, mRaw: mRaw, tRaw: tRaw, raw: raw, scaled: scaled, pass: scaled >= CFG.passScore, area: area, used: used };
  };

  Exam.prototype.included = function () {
    var inc = {}, s = this.s, ts = this.testlets();
    ts.forEach(function (t, i) { if (s.drill == null || s.drill === i) t.items.forEach(function (it) { inc[it.id] = 1; }); });
    return inc;
  };

  // ---------- pacing ----------
  Exam.prototype.paceInfo = function () {
    var s = this.s, t = this.cur(), self = this, n = t.items.length;
    var done = t.items.filter(function (it) { return self.status(it, t.kind) === 'ans'; }).length;
    var tgt = this.paceOf(s.testlet) * 60, used = s.testletTime[s.testlet] || 0;
    var expected = done / n * tgt, diff = Math.round(expected - used); // + ahead, - behind
    return { done: done, n: n, tgt: tgt, used: used, diff: diff };
  };
  Exam.prototype.vPace = function () {
    var s = this.s; if (s.mode !== 'coach') return '';
    return '<div class="aud-pace"></div>';
  };
  Exam.prototype.updatePace = function () {
    var s = this.s, el = $(this.root, '.aud-pace'); if (!el || s.mode !== 'coach') return;
    var p = this.paceInfo(), it = this.item(), t = this.cur(), k = this.itemKey(it, t.kind), onIt = s.itemTime[k] || 0;
    var w = Math.min(100, p.used / p.tgt * 100), wd = p.done / p.n * 100;
    var state = p.diff >= 0 ? 'ok' : p.diff > -180 ? 'mid' : 'bad';
    var label = p.diff >= 0 ? fmt(p.diff).replace(/^0:/, '') + ' ahead' : fmt(-p.diff).replace(/^0:/, '') + ' behind';
    var nudge = '';
    if (t.kind === 'mcq' && onIt >= CFG.mcqNudgeSec) nudge = '<span class="aud-nudge">⏱ ' + fmt(onIt).replace(/^0:/, '') + ' on this question: pick your best answer, flag it, and move on.</span>';
    else if (t.kind === 'tbs' && onIt >= p.tgt / p.n + 120) nudge = '<span class="aud-nudge">⏱ Over this task\'s time budget (' + Math.round(p.tgt / p.n / 60) + ' min). Fill every remaining cell with your best guess, then move on.</span>';
    el.className = 'aud-pace ' + state;
    el.innerHTML = '<span><b>Pacing Coach</b> · Testlet budget ' + this.paceOf(s.testlet) + ':00 · used ' + fmt(p.used).replace(/^0:/, '') + ' · answered ' + p.done + '/' + p.n + '</span>' +
      '<span class="aud-pace-bars"><i class="t" style="width:' + w + '%"></i><i class="d" style="width:' + wd + '%"></i></span><b class="aud-pace-s">' + label + '</b>' +
      '<span class="aud-muted" style="font-size:12px">This item: ' + fmt(onIt).replace(/^0:/, '') + '</span>' + nudge;
  };

  // ---------- rendering ----------
  Exam.prototype.render = function () {
    var s = this.s, h;
    if (!this.exams.length) { this.root.innerHTML = '<div class="aud-page"><h1>No exam data loaded</h1><p>Include the data/exam*.js files.</p></div>'; return; }
    if (s.phase === 'start') h = this.vStart();
    else if (s.phase === 'break') h = this.vBreak();
    else if (s.phase === 'results') h = this.vResults();
    else h = this.vExam();
    this.root.innerHTML = h + (this.ui.calc ? this.vCalc() : '') + this.vModal();
    this.afterRender();
    if (s.phase === 'exam' && !s.paused) this.updatePace();
  };

  Exam.prototype.vHeader = function (extra) {
    var s = this.s, e = this.exam(), n = this.testlets().length;
    return '<div class="aud-hdr">'+badge()+'<span class="aud-title">AUD</span><span class="aud-testlet">' + (this.profile ? esc(this.profile) + ' &nbsp;|&nbsp; ' : '') + esc(e.title) + ' &nbsp;|&nbsp; Testlet ' + (s.testlet + 1) + ' of ' + n + (s.drill != null ? ' &nbsp;|&nbsp; <b>TIMED DRILL</b>' : '') + (s.mode === 'coach' ? ' &nbsp;|&nbsp; Coach' : s.mode === 'study' ? ' &nbsp;|&nbsp; Study' : '') + '</span><span class="aud-spacer"></span>' +
      (extra || '') +
      '<button class="aud-tool" data-act="calc" title="Calculator">&#128425; <span class="lbl">Calculator</span></button>' +
      '<button class="aud-tool" data-act="review" title="Item review">&#9638; <span class="lbl">Review</span></button>' +
      '<button class="aud-tool" data-act="help" title="Help">? <span class="lbl">Help</span></button>' +
      '<span class="aud-timer' + (s.timeLeft <= 900 ? ' warn' : '') + '"><small>Time Remaining</small>' + fmt(s.timeLeft) + '</span>' +
      '<button class="aud-tool" data-act="exit" title="Exit">Exit</button></div>';
  };

  Exam.prototype.vStart = function () {
    var self = this, saved = null;
    try { saved = JSON.parse(localStorage.getItem(this.key + ':last') || 'null'); } catch (e) { }
    var cards = this.exams.map(function (e) {
      return '<button class="aud-card' + (self.ui.sel === e.id ? ' on' : '') + '" data-act="pick" data-id="' + e.id + '"><b>' + esc(e.title) + (e.tag ? ' <span class="aud-tag r">' + esc(e.tag) + '</span>' : '') + '</b><span>' + e.mcq.length + ' MCQ · ' + e.tbs.length + ' TBS</span></button>';
    }).join('');
    return '<div class="aud-hdr">'+badge()+'<span class="aud-title">AUD</span><span class="aud-testlet">Auditing and Attestation — Mock Examination</span><span class="aud-spacer"></span></div>' +
      '<div class="aud-body"><div class="aud-page">' +
      '<h1>CPA Auditing and Attestation (AUD) — Mock Exam</h1><p class="aud-muted">Practice exams built to the current AICPA AUD blueprint, with the same structure, timing and tools as the real exam.</p>' +
      '<div class="aud-instr" style="display:flex;gap:10px;align-items:center">' + badge() + '<span><b>' + CFG.brandLabel + '.</b> Every exam and item in this version carries a <b>' + CFG.brandTag + '</b> label and ID (for example ' + CFG.brandTag + '-E1-M07). These are original practice questions written by an AI, not released AICPA questions.</span></div>' +
      (saved ? '<p class="aud-muted">Last attempt: ' + esc(saved.title) + ': estimated score <b>' + saved.scaled + '</b> (' + (saved.pass ? 'Pass' : 'Fail') + ')</p>' : '') +
      (function () {
        var list = self.profiles(), hist = self.history();
        if (!self.profile) return '<div class="aud-instr" style="border-color:#e0a24a;background:#fff8ec"><h3>Who is taking the exam?</h3><p style="margin:4px 0 8px">Each person gets their own sessions, history and evaluation sheet on this device.</p>' +
          (list.length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' + list.map(function (n) { return '<button class="aud-btn sec" data-act="profPick" data-name="' + esc(n) + '">' + esc(n) + '</button>'; }).join('') + '</div>' : '') +
          '<input id="aud-prof-in" type="text" maxlength="40" placeholder="Your name (e.g., Monica)" style="padding:7px 9px;border:1px solid #9fb0c3;border-radius:4px;font:inherit;width:240px"> <button class="aud-btn" data-act="profSet">' + (list.length ? 'Add person' : 'Continue') + '</button></div>';
        return '<div class="aud-instr" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>Candidate: <b>' + esc(self.profile) + '</b></span><button class="aud-btn sec" data-act="profSwitch">Switch person</button></div>' +
          (hist.length ? '<h2>Your attempts</h2><table class="aud-info"><tr><th>Date</th><th>Exam</th><th>Mode</th><th>Score</th><th>MCQ</th><th>TBS</th></tr>' + hist.slice(0, 8).map(function (x) { return '<tr><td>' + new Date(x.d).toLocaleString() + '</td><td>' + esc(x.t) + (x.drill != null ? ' (drill T' + (x.drill + 1) + ')' : '') + '</td><td>' + (x.mode === 'study' ? 'Study' : x.mode === 'coach' ? 'Coach' : 'Exam') + '</td><td><b style="color:' + (x.p ? '#1e8e3e' : '#c62828') + '">' + x.sc + '</b></td><td>' + x.m + '%</td><td>' + x.b + '%</td></tr>'; }).join('') + '</table>' : '');
      })() +
      '<h2>Select an exam</h2><div class="aud-cards">' + cards + '</div>' +
      '<h2>Practice mode</h2><div class="aud-cards">' +
      '<button class="aud-card' + (self.ui.mode !== 'coach' ? ' on' : '') + '" data-act="mode" data-v="exam"><b>Exam simulation</b><span>Same conditions as the real exam: no pace hints. Time-management report at the end.</span></button>' +
      '<button class="aud-card' + (self.ui.mode === 'coach' ? ' on' : '') + '" data-act="mode" data-v="coach"><b>Pacing Coach</b><span>Live ahead/behind pace bar per testlet, a nudge after 2:30 on one MCQ, and a budget alert per testlet.</span></button>' +
      '<button class="aud-card' + (self.ui.mode === 'study' ? ' on' : '') + '" data-act="mode" data-v="study"><b>Study mode</b><span>Check each answer right away, try again, or show the answer with the full explanation. Scored on first attempts.</span></button></div>' +
      '<h2>Session</h2><div class="aud-cards">' +
      (function () {
        var se = self.exams.filter(function (x) { return x.id === self.ui.sel; })[0], P = paceFor(se), tbsOnly = se && !se.mcq.length;
        if (self.ui.drill != null && self.ui.drill >= P.length) self.ui.drill = null;
        return '<button class="aud-card' + (self.ui.drill == null ? ' on' : '') + '" data-act="drill" data-v=""><b>' + (tbsOnly ? 'All simulations' : 'Full exam') + '</b><span>' + P.length + ' testlets · ' + fmt(totalFor(se)) + '</span></button>' +
          P.map(function (m, i) { return '<button class="aud-card' + (self.ui.drill === i ? ' on' : '') + '" data-act="drill" data-v="' + i + '"><b>Drill: Testlet ' + (i + 1) + '</b><span>' + (!tbsOnly && i < 2 ? 'MCQ' : 'TBS') + ' only · ' + m + ':00 timer</span></button>'; }).join('');
      })() + '</div>' +
      '<h2>Time budget (use this on exam day)</h2><table class="aud-info"><tr><th>Testlet</th><th>Content</th><th>Target</th><th>Clock should read ≈ at end</th></tr>' +
      (function () { var se = self.exams.filter(function (x) { return x.id === self.ui.sel; })[0], tbsOnly = se && !se.mcq.length, P = paceFor(se), left = totalFor(se) / 60, out = ''; P.forEach(function (m, i) { var j = tbsOnly ? i + 2 : i; left -= m; out += '<tr><td>' + (i + 1) + '</td><td>' + (j < 2 ? '39 MCQ (~75 sec each)' : (j === 3 ? '3 TBS (~18 min each)' : '2 TBS (~20 min each)')) + '</td><td>' + m + ' min</td><td>' + fmt(left * 60) + (!tbsOnly && i === 2 ? ' (then take the break, which pauses the clock)' : '') + '</td></tr>'; }); return out; })() +
      '</table><p class="aud-muted" style="font-size:13px">Rule of thumb: never spend more than 2:30 on one MCQ. Flag it, guess, and move on. Every TBS cell left blank is a guaranteed zero, so fill all cells before submitting.</p>' +
      '<h2>Exam structure</h2><table class="aud-info"><tr><th>Testlet</th><th>Content</th><th>Notes</th></tr>' +
      '<tr><td>1</td><td>MCQ (half of total)</td><td rowspan="2">MCQ = 50% of score</td></tr><tr><td>2</td><td>MCQ (half of total)</td></tr>' +
      '<tr><td>3</td><td>2 task-based simulations</td><td rowspan="3">TBS = 50% of score. You can take an optional 15-minute break after Testlet 3 (the clock pauses)</td></tr><tr><td>4</td><td>3 task-based simulations</td></tr><tr><td>5</td><td>2 task-based simulations</td></tr></table>' +
      '<table class="aud-info"><tr><th>Blueprint area</th><th>Weight</th></tr>' + [1, 2, 3, 4].map(function (k) { return '<tr><td>Area ' + ['I', 'II', 'III', 'IV'][k - 1] + ': ' + AREAS[k] + '</td><td>' + AREA_W[k] + '</td></tr>'; }).join('') + '</table>' +
      '<h2>Instructions</h2><ul><li>Total testing time: <b>4 hours</b>. The timer runs continuously except during the standardized break.</li>' +
      '<li>You can move freely between questions <b>within</b> a testlet. Once you submit a testlet, you can\'t return to it.</li>' +
      '<li>Use <b>Flag for Review</b> to mark items, and open <b>Review</b> to see answered, unanswered and flagged items.</li>' +
      '<li>Right-click an answer option to strike it out. The calculator is in the toolbar.</li>' +
      '<li>Passing score is <b>75</b>. Scores are estimated from weighted raw performance (the AICPA uses IRT scaling, so treat the score as an approximation).</li>' +
      '<li>Your progress is saved in this browser automatically.</li></ul>' +
      '<p style="margin-top:22px"><button class="aud-btn" data-act="begin" ' + (self.profile ? '' : 'disabled title="Enter your name first"') + '>Begin ' + esc((this.exams.filter(function (e) { return e.id === self.ui.sel; })[0] || {}).title || '') + (self.ui.drill != null ? ': Testlet ' + (self.ui.drill + 1) + ' drill' : '') + (self.ui.mode === 'coach' ? ' (Pacing Coach)' : self.ui.mode === 'study' ? ' (Study mode)' : '') + '</button></p>' +
      '</div></div>';
  };

  Exam.prototype.vExam = function () {
    var s = this.s, t = this.cur(), it = this.item(), kind = t.kind;
    if (s.paused) {
      return this.vHeader() + '<div class="aud-body"><div class="aud-page" style="text-align:center;padding-top:80px"><h1>Exam paused</h1><p class="aud-muted">Your session was restored. Time remaining: <b>' + fmt(s.timeLeft) + '</b></p><button class="aud-btn" data-act="resume">Resume exam</button> <button class="aud-btn sec" data-act="exit">Exit options</button></div></div>';
    }
    var fk = this.itemKey(it, kind), flagged = !!s.flags[fk];
    var sub = '<div class="aud-sub"><button class="aud-nav-btn" data-act="prev" ' + (s.idx === 0 ? 'disabled' : '') + '>&#9664;</button>' +
      '<span class="aud-qof">' + (kind === 'tbs' ? 'Task ' : 'Question ') + (s.idx + 1) + ' of ' + t.items.length + '</span>' +
      '<button class="aud-nav-btn" data-act="next" ' + (s.idx >= t.items.length - 1 ? 'disabled' : '') + '>&#9654;</button>' +
      '<button class="aud-flag' + (flagged ? ' on' : '') + '" data-act="flag">' + FLAG_SVG + (flagged ? 'Flagged' : 'Flag for Review') + '</button>' +
      '<span class="aud-spacer" style="flex:1"></span><span class="aud-muted" style="font-size:12px">' + (kind === 'tbs' ? esc(it.title) + ' · ' : '') + 'Item ID: ' + esc(it.id) + '</span></div>';
    var body = kind === 'mcq' ? this.vMcq(it) : this.vTbs(it);
    var last = s.idx >= t.items.length - 1;
    var ftr = '<div class="aud-ftr"><button class="aud-btn sec" data-act="prev" ' + (s.idx === 0 ? 'disabled' : '') + '>Previous</button>' +
      '<button class="aud-btn sec" data-act="next" ' + (last ? 'disabled' : '') + '>Next</button><span style="flex:1;text-align:center" class="aud-brandline">' + badge() + ' ' + CFG.brandLabel + '</span>' +
      '<button class="aud-btn sec" data-act="review">Review Testlet</button>' +
      '<button class="aud-btn warn" data-act="confirmSubmit">' + (s.testlet === this.testlets().length - 1 || s.drill != null ? 'Submit Exam' : 'Submit Testlet') + '</button></div>';
    return this.vHeader() + sub + this.vPace() + '<div class="aud-body">' + body + '</div>' + ftr;
  };

  // "Doesn't match Becker / AICPA" flag: lets the candidate record a disagreement on any item.
  Exam.prototype.vDispute = function (k) {
    var d = (this.s.disputes || {})[k];
    if (d) return '<div class="aud-disp on">&#9873; You flagged this as not matching Becker/AICPA' + (d.note ? ': <i>' + esc(d.note) + '</i>' : '') + ' <button class="aud-linkbtn" data-act="dispute" data-dk="' + k + '">Edit</button> <button class="aud-linkbtn" data-act="undispute" data-dk="' + k + '">Remove</button></div>';
    return '<div class="aud-disp"><button class="aud-linkbtn" data-act="dispute" data-dk="' + k + '">&#9873; Answer doesn\'t match Becker / AICPA?</button></div>';
  };

  Exam.prototype.vMcq = function (q) {
    var s = this.s, sel = s.answers['m:' + q.id], strikes = s.strikes['m:' + q.id] || [];
    var opts = q.o.map(function (o, i) {
      var st = strikes.indexOf(i) >= 0;
      return '<li class="aud-opt' + (sel === i ? ' sel' : '') + (st ? ' strike' : '') + '" data-act="choose" data-i="' + i + '"><input type="radio" name="aud-q" ' + (sel === i ? 'checked' : '') + ' tabindex="-1"><span class="aud-opt-letter">' + L[i] + '.</span><span class="aud-opt-txt">' + o + '</span></li>';
    }).join('');
    return '<div class="aud-mcq"><div class="aud-stem">' + q.q + '</div><ul class="aud-opts">' + opts + '</ul>' + (s.mode === 'study' ? this.vStudyMcq(q) : '') + '<div class="aud-hint">Select one answer. Right-click an option to strike it out.</div>' + (s.mode === 'study' ? this.vDispute('m:' + q.id) : '') + '</div>';
  };

  Exam.prototype.vStudyMcq = function (q) {
    var s = this.s, f = (s.fb || {})['m:' + q.id] || {}, sel = s.answers['m:' + q.id];
    if (f.shown) {
      return '<div class="aud-fb show"><b>Answer: ' + L[q.c] + '.</b> ' + (f.first === true ? '(You got it right on your first try.)' : '') +
        q.o.map(function (o, i) { return '<div class="aud-ko ' + (i === q.c ? 'correct' : (i === sel ? 'picked' : '')) + '"><b>' + L[i] + '.</b> ' + o + (i === q.c ? ' <span class="aud-tag g">Correct answer</span>' : '') + (q.r && q.r[i] ? '<span class="why">' + q.r[i] + '</span>' : '') + '</div>'; }).join('') +
        (q.ref ? '<div class="aud-ref">Reference: ' + esc(q.ref) + '</div>' : '') + '</div>';
    }
    if (f.last === 'right') return '<div class="aud-fb ok"><b>✔ Correct!</b>' + (f.tries > 1 ? ' (after ' + f.tries + ' tries)' : '') + '<div class="why">' + (q.r ? q.r[q.c] : '') + '</div><button class="aud-btn sec" data-act="reveal">Show full explanation</button></div>';
    if (f.last === 'wrong') return '<div class="aud-fb no"><b>✖ Incorrect.</b> Try again, or show the answer.<div style="margin-top:8px"><button class="aud-btn" data-act="retry">Try again</button> <button class="aud-btn sec" data-act="reveal">Show answer</button></div></div>';
    return '<div class="aud-fb"><button class="aud-btn" data-act="check" ' + (sel == null ? 'disabled' : '') + '>Check answer</button> <button class="aud-btn sec" data-act="reveal">Show answer</button></div>';
  };

  Exam.prototype.vTbs = function (t) {
    var s = this.s, tab = Math.min(this.ui.tab, (t.exhibits || []).length - 1);
    var tabs = (t.exhibits || []).map(function (x, i) { return '<button class="aud-tab' + (i === tab ? ' on' : '') + '" data-act="tab" data-i="' + i + '">' + esc(x.title) + '</button>'; }).join('');
    var ex = t.exhibits && t.exhibits[tab] ? t.exhibits[tab].html : '<p>No exhibits.</p>';
    var rows = t.rows.map(function (r, i) {
      var v = s.answers['t:' + t.id + ':' + i], cell;
      if (r.type === 'num') cell = '<input type="text" inputmode="decimal" data-row="' + i + '" value="' + esc(v == null ? '' : v) + '" class="' + (v != null && v !== '' ? 'filled' : '') + '" placeholder="Enter amount">';
      else cell = '<select data-row="' + i + '" class="' + (v != null && v !== '' ? 'filled' : '') + '"><option value="">— Select —</option>' + rowOptions(t, r).map(function (o, j) { return '<option value="' + j + '"' + (String(v) === String(j) ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
      var f = (s.fb || {})['t:' + t.id] || {}, extra = '';
      if (s.mode === 'study') {
        if (f.shown) extra = '<div class="aud-rowans"><b>Answer: ' + esc(rowAnswerText(t, r)) + '</b>' + (rowCorrect(t, r, v) ? ' <span class="aud-row-ok">✔</span>' : ' <span class="aud-row-no">✖</span>') + '<div class="why">' + (r.e || '') + '</div></div>';
        else extra = '<span class="aud-mk" data-mk="' + i + '">' + (f.last && f.last[i] === true ? '<span class="aud-row-ok">✔ Correct</span>' : f.last && f.last[i] === false ? (v == null || v === '' ? '<span class="aud-row-no">— Not answered</span>' : '<span class="aud-row-no">✖ Incorrect</span>') : '') + '</span>';
      }
      return '<tr><td>' + (i + 1) + '</td><td>' + r.p + '</td><td class="aud-cell">' + cell + extra + '</td></tr>';
    }).join('');
    var sb = '';
    if (s.mode === 'study') {
      var ff = (s.fb || {})['t:' + t.id] || {}, nw = ff.last ? ff.last.filter(function (x) { return x === false; }).length : 0;
      sb = '<div class="aud-fb" style="margin:0 0 12px">' + (ff.shown ? '<b>Answers shown.</b> ' : '<button class="aud-btn" data-act="tcheck">Check task</button> ' + (nw ? '<button class="aud-btn" data-act="tretry">Try again (clear ' + nw + ' incorrect)</button> ' : '') + '<button class="aud-btn sec" data-act="treveal">Show answers</button>') +
        (ff.last && !ff.shown ? ' <span style="margin-left:8px">' + ff.last.filter(function (x) { return x === true; }).length + ' / ' + t.rows.length + ' correct</span>' : '') + '</div>';
    }
    var w = this.ui.split || 50;
    return '<div class="aud-tbs"><div class="aud-left aud-pane" style="flex-basis:' + w + '%"><div class="aud-tabs">' + tabs + '</div><div class="aud-exhibit">' + ex + '</div></div><div class="aud-split" data-split></div>' +
      '<div class="aud-right aud-pane"><div class="aud-instr"><h3>' + esc(t.title) + '</h3>' + t.instr + '</div>' +
      sb + '<table class="aud-resp"><tr><th>#</th><th>Item</th><th>Response</th></tr>' + rows + '</table>' + (s.mode === 'study' ? this.vDispute('t:' + t.id) : '') + '</div></div>';
  };

  Exam.prototype.vBreak = function () {
    return '<div class="aud-hdr">'+badge()+'<span class="aud-title">AUD</span><span class="aud-testlet">Standardized Break</span><span class="aud-spacer"></span><span class="aud-timer"><small>Exam clock paused at</small>' + fmt(this.s.timeLeft) + '</span></div>' +
      '<div class="aud-body"><div class="aud-page" style="text-align:center;padding-top:70px"><h1>Standardized Break</h1><p class="aud-muted">The exam clock is paused. Break time remaining:</p><p class="aud-break-t" style="font-size:44px;font-weight:bold;font-family:Courier New,monospace;color:#13294b">' + fmt(this.s.breakLeft) + '</p><button class="aud-btn" data-act="endBreak">Return to exam</button></div></div>';
  };

  Exam.prototype.vModal = function () {
    var m = this.ui.modal; if (!m) return '';
    var s = this.s, self = this, title = '', body = '', foot = '';
    if (m === 'review') {
      var t = this.cur(), kind = t.kind, cnt = { ans: 0, un: 0, part: 0, flag: 0 };
      var cells = t.items.map(function (it, i) {
        var st = self.status(it, kind), fl = s.flags[self.itemKey(it, kind)];
        cnt[st]++; if (fl) cnt.flag++;
        return '<button class="aud-cellq ' + st + (i === s.idx ? ' cur' : '') + '" data-act="jump" data-i="' + i + '">' + (i + 1) + (fl ? '<span class="f">&#9873;</span>' : '') + '</button>';
      }).join('');
      title = 'Review: Testlet ' + (s.testlet + 1);
      body = '<div class="aud-legend"><span><i class="aud-sw" style="background:#dbe9fb;border-color:#8fb3e3"></i>Answered</span><span><i class="aud-sw"></i>Unanswered</span>' + (kind === 'tbs' ? '<span><i class="aud-sw" style="background:linear-gradient(135deg,#dbe9fb 50%,#fff 50%)"></i>Partially answered</span>' : '') + '<span><i class="aud-sw" style="background:#e67e22;border-radius:50%"></i>Flagged</span></div>' +
        '<div class="aud-grid">' + cells + '</div><div class="aud-tstat"><span>Answered: <b>' + cnt.ans + '</b></span>' + (kind === 'tbs' ? '<span>Partial: <b>' + cnt.part + '</b></span>' : '') + '<span>Unanswered: <b>' + cnt.un + '</b></span><span>Flagged: <b>' + cnt.flag + '</b></span></div>' +
        '<p class="aud-muted" style="font-size:13px">Select a number to go to that item.</p>';
      foot = '<button class="aud-btn sec" data-act="close">Close</button>';
    } else if (m === 'confirm') {
      var tt = this.cur(), un = tt.items.filter(function (it) { return self.status(it, tt.kind) !== 'ans'; }).length;
      var fl = tt.items.filter(function (it) { return s.flags[self.itemKey(it, tt.kind)]; }).length;
      var lastT = s.testlet === this.testlets().length - 1 || s.drill != null;
      title = lastT ? 'Submit Exam' : 'Submit Testlet';
      body = '<p>' + (un ? '<b style="color:#c62828">' + un + ' item(s) are not fully answered.</b> ' : 'All items in this testlet are answered. ') + (fl ? fl + ' item(s) are flagged for review.' : '') + '</p><p>' + (lastT ? 'Submitting ends the exam and shows your score report.' : 'After you submit, you <b>can\'t return</b> to this testlet.') + '</p>';
      foot = '<button class="aud-btn sec" data-act="close">Return to testlet</button><button class="aud-btn warn" data-act="submit">' + title + '</button>';
    } else if (m === 'break') {
      title = 'Standardized Break';
      body = '<p>You have finished Testlet 3. You can take an optional <b>15-minute standardized break</b> now. The exam clock pauses during the break.</p>';
      foot = '<button class="aud-btn sec" data-act="close">Continue without break</button><button class="aud-btn" data-act="takeBreak">Take break</button>';
    } else if (m === 'exit') {
      title = 'Exit Exam';
      body = '<p>Choose an option:</p><ul><li><b>Save &amp; pause</b>: progress is kept in this browser and the clock pauses.</li><li><b>End &amp; score now</b>: submits all remaining testlets as they are.</li><li><b>Abandon</b>: discards this attempt.</li></ul>';
      foot = '<button class="aud-btn sec" data-act="close">Cancel</button><button class="aud-btn sec" data-act="abandon">Abandon</button><button class="aud-btn sec" data-act="pause">Save &amp; pause</button><button class="aud-btn warn" data-act="endNow">End &amp; score now</button>';
    } else if (m === 'help') {
      title = 'Help';
      body = '<ul><li><b>Navigation:</b> use Previous/Next, the arrows, or Review to move within the current testlet.</li><li><b>Flag for Review:</b> marks an item. Flags appear in the review grid.</li><li><b>Strikeout:</b> right-click (long-press on touch) an option to cross it out.</li><li><b>TBS:</b> exhibits are on the left. Drag the divider to resize. Enter responses on the right. For numeric cells, enter numbers only (commas and $ are ignored; use a minus sign or parentheses for negatives).</li><li><b>Keyboard:</b> A–D selects an option, ←/→ moves between questions, F flags.</li><li><b>Submitting</b> a testlet is final.</li></ul>';
      foot = '<button class="aud-btn" data-act="close">Close</button>';
    }
    return '<div class="aud-modal-bg" data-act="bg"><div class="aud-modal" role="dialog"><div class="aud-modal-h"><span>' + title + '</span><button data-act="close">&times;</button></div><div class="aud-modal-b">' + body + '</div><div class="aud-modal-f">' + foot + '</div></div></div>';
  };

  Exam.prototype.vCalc = function () {
    var c = this.calc, p = this.ui.calcPos || {};
    var keys = [['MC', 'mc'], ['MR', 'mr'], ['M+', 'm+'], ['M-', 'm-'], ['&larr;', 'bs'],
      ['7', '7'], ['8', '8'], ['9', '9'], ['&divide;', '/'], ['CE', 'ce'],
      ['4', '4'], ['5', '5'], ['6', '6'], ['&times;', '*'], ['C', 'c'],
      ['1', '1'], ['2', '2'], ['3', '3'], ['&minus;', '-'], ['&radic;', 'sqrt'],
      ['0', '0'], ['.', '.'], ['&plusmn;', 'neg'], ['+', '+'], ['%', '%']];
    var k = keys.map(function (x) { var op = /^[\/*\-+]$|^(mc|mr|m\+|m-|bs|ce|c|sqrt|neg|%)$/.test(x[1]); return '<button data-k="' + x[1] + '" class="' + (op ? 'op' : '') + '">' + x[0] + '</button>'; }).join('');
    return '<div class="aud-calc" style="' + (p.x != null ? 'left:' + p.x + 'px;top:' + p.y + 'px;right:auto' : '') + '"><div class="aud-calc-h" data-drag><span>Calculator' + (c.mem ? ' · M' : '') + '</span><button data-act="calc">&times;</button></div>' +
      '<div class="aud-calc-d"><small>' + esc(c.expr) + '</small><span class="v">' + esc(c.cur) + '</span></div><div class="aud-calc-k">' + k + '<button data-k="=" class="eq" style="grid-column:span 5">=</button></div></div>';
  };

  Exam.prototype.calcKey = function (k) {
    var c = this.calc, v = parseFloat(c.cur);
    function out(n) { if (!isFinite(n)) return 'Error'; var s = String(Math.round(n * 1e10) / 1e10); return s.length > 16 ? n.toExponential(8) : s; }
    function apply() { if (c.op == null || c.prev == null) return v; var a = c.prev, b = v; return c.op === '+' ? a + b : c.op === '-' ? a - b : c.op === '*' ? a * b : b === 0 ? NaN : a / b; }
    if (/^[0-9]$/.test(k)) { c.cur = (c.fresh || c.cur === '0') ? k : c.cur + k; c.fresh = false; }
    else if (k === '.') { if (c.fresh) { c.cur = '0.'; c.fresh = false; } else if (c.cur.indexOf('.') < 0) c.cur += '.'; }
    else if (k === 'bs') { if (!c.fresh) c.cur = c.cur.length > 1 ? c.cur.slice(0, -1) : '0'; }
    else if (k === 'ce') { c.cur = '0'; c.fresh = true; }
    else if (k === 'c') { c.cur = '0'; c.prev = null; c.op = null; c.fresh = true; c.expr = ''; }
    else if (k === 'neg') { c.cur = out(-v); }
    else if (k === 'sqrt') { c.cur = out(Math.sqrt(v)); c.fresh = true; }
    else if (k === '%') { c.cur = out(c.prev != null ? c.prev * v / 100 : v / 100); c.fresh = true; }
    else if (/^[\/*\-+]$/.test(k)) { if (c.op && !c.fresh) { c.prev = apply(); c.cur = out(c.prev); } else c.prev = v; c.op = k; c.fresh = true; c.expr = out(c.prev) + ' ' + ({ '/': '÷', '*': '×', '-': '−', '+': '+' })[k]; }
    else if (k === '=') { if (c.op) { var r = apply(); c.expr = out(c.prev) + ' ' + ({ '/': '÷', '*': '×', '-': '−', '+': '+' })[c.op] + ' ' + out(v) + ' ='; c.cur = out(r); c.prev = null; c.op = null; c.fresh = true; } }
    else if (k === 'mc') c.mem = 0; else if (k === 'mr') { c.cur = out(c.mem); c.fresh = true; } else if (k === 'm+') { c.mem += v; c.fresh = true; } else if (k === 'm-') { c.mem -= v; c.fresh = true; }
    var d = $(this.root, '.aud-calc-d'); if (d) d.innerHTML = '<small>' + esc(c.expr) + '</small><span class="v">' + esc(c.cur) + '</span>';
    var h = $(this.root, '.aud-calc-h span'); if (h) h.textContent = 'Calculator' + (c.mem ? ' · M' : '');
  };

  Exam.prototype.vResults = function () {
    var s = this.s, e = this.exam(), r = s.result || this.grade(), self = this, f = this.ui.filter;
    var areaRows = [1, 2, 3, 4].map(function (k) { var a = r.area[k], p = pct(a.c, a.t); return '<div class="aud-stat"><span>Area ' + ['I', 'II', 'III', 'IV'][k - 1] + ': ' + AREAS[k] + '</span><b>' + p + '%</b><span>' + a.c + ' / ' + a.t + ' scored points</span><div class="aud-bar"><i class="' + (p < 65 ? 'low' : '') + '" style="width:' + p + '%"></i></div></div>'; }).join('');
    var chips = [['all', 'All items'], ['wrong', 'Incorrect / unanswered'], ['flag', 'Flagged'], ['mcq', 'MCQ only'], ['tbs', 'TBS only'], ['a1', 'Area I'], ['a2', 'Area II'], ['a3', 'Area III'], ['a4', 'Area IV']]
      .map(function (c) { return '<button class="aud-chip' + (f === c[0] ? ' on' : '') + '" data-act="filter" data-f="' + c[0] + '">' + c[1] + '</button>'; }).join('');
    var a = s.answers, out = [], n = 0;
    // MCQ in the order the candidate saw them
    var inc = this.included();
    s.order.forEach(function (qi, pos) {
      var q = e.mcq[qi]; if (!inc[q.id]) return; var pick = a['m:' + q.id], ok = pick === q.c, fl = s.flags['m:' + q.id];
      n++;
      if (f === 'wrong' && ok) return; if (f === 'flag' && !fl) return; if (f === 'tbs') return; if (/^a\d$/.test(f) && 'a' + q.a !== f) return;
      var opts = q.o.map(function (o, i) {
        var cls = i === q.c ? 'correct' : (i === pick ? 'picked' : '');
        var tag = i === q.c ? ' <span class="aud-tag g">Correct answer</span>' : '';
        if (i === pick) tag += ' <span class="aud-tag ' + (ok ? 'g' : 'r') + '">Your answer</span>';
        return '<div class="aud-ko ' + cls + '"><b>' + L[i] + '.</b> ' + o + tag + (q.r && q.r[i] ? '<span class="why">' + q.r[i] + '</span>' : '') + '</div>';
      }).join('');
      out.push('<div class="aud-key"><div class="aud-key-h"><b>MCQ ' + (pos + 1) + '</b><span class="aud-tag">' + esc(q.id) + '</span><span class="aud-tag">Testlet ' + (pos < Math.ceil(s.order.length / 2) ? 1 : 2) + '</span><span class="aud-tag">Area ' + ['I', 'II', 'III', 'IV'][q.a - 1] + '</span>' + (fl ? '<span class="aud-tag o">Flagged</span>' : '') + '<span class="aud-tag' + ((s.itemTime || {})['m:' + q.id] > CFG.mcqNudgeSec ? ' r' : '') + '">⏱ ' + fmt((s.itemTime || {})['m:' + q.id] || 0).replace(/^0:/, '') + '</span><span style="flex:1"></span><span class="res ' + (ok ? 'ok' : 'no') + '">' + (ok ? '✔ Correct' : pick == null ? '✖ Unanswered' : '✖ Incorrect') + '</span></div>' +
        '<div class="aud-key-b"><div class="aud-stem" style="margin-bottom:10px">' + q.q + '</div>' + opts + (q.ref ? '<div class="aud-ref">Reference: ' + esc(q.ref) + '</div>' : '') + self.vDispute('m:' + q.id) + '</div></div>');
    });
    e.tbs.forEach(function (t, ti) {
      if (!inc[t.id] || f === 'mcq') return; if (/^a\d$/.test(f) && 'a' + t.a !== f) return;
      var fl = s.flags['t:' + t.id]; if (f === 'flag' && !fl) return;
      var earned = 0, rows = t.rows.map(function (rw, i) {
        var v = a['t:' + t.id + ':' + i], ok = rowCorrect(t, rw, v); if (ok) earned++;
        if (f === 'wrong' && ok) return '';
        return '<tr><td>' + (i + 1) + '</td><td>' + rw.p + '</td><td>' + rowUserText(t, rw, v) + '<br><span class="' + (ok ? 'aud-row-ok' : 'aud-row-no') + '">' + (ok ? '✔' : '✖') + '</span></td><td><b>' + esc(rowAnswerText(t, rw)) + '</b>' + (rw.e ? '<div class="why" style="font-size:13px;color:#3d4955;margin-top:4px">' + rw.e + '</div>' : '') + '</td></tr>';
      }).join('');
      if (f === 'wrong' && earned === t.rows.length) return;
      var exh = (t.exhibits || []).map(function (x) { return '<details class="aud-ex"><summary>Exhibit: ' + esc(x.title) + '</summary><div class="aud-exhibit">' + x.html + '</div></details>'; }).join('');
      out.push('<div class="aud-key"><div class="aud-key-h"><b>TBS ' + (ti + 1) + ': ' + esc(t.title) + '</b><span class="aud-tag">' + esc(t.id) + '</span><span class="aud-tag">Area ' + ['I', 'II', 'III', 'IV'][t.a - 1] + '</span>' + (fl ? '<span class="aud-tag o">Flagged</span>' : '') + '<span style="flex:1"></span><span class="res ' + (earned === t.rows.length ? 'ok' : 'no') + '">' + earned + ' / ' + t.rows.length + ' points</span></div>' +
        '<div class="aud-key-b"><div class="aud-instr">' + t.instr + '</div>' + exh + '<table class="aud-resp" style="margin-top:10px"><tr><th>#</th><th>Item</th><th>Your response</th><th>Correct response &amp; explanation</th></tr>' + rows + '</table>' + (t.ref ? '<div class="aud-ref">Reference: ' + esc(t.ref) + '</div>' : '') + self.vDispute('t:' + t.id) + '</div></div>');
    });
    try { localStorage.setItem(this.key + ':last', JSON.stringify({ title: e.title, scaled: r.scaled, pass: r.pass })); } catch (x) { }
    return '<div class="aud-hdr">'+badge()+'<span class="aud-title">AUD</span><span class="aud-testlet">' + esc(e.title) + ' — Score Report</span><span class="aud-spacer"></span><button class="aud-tool" data-act="home">Exam menu</button></div>' +
      '<div class="aud-body"><div class="aud-page"><h1>Score Report: ' + esc(e.title) + '</h1><p class="aud-muted">' + badge() + ' ' + CFG.brandLabel + ' · Exam code ' + esc(e.code) + '</p>' +
      (s.mode === 'study' ? '<p class="aud-muted"><b>Study mode:</b> each item is scored on your <b>first</b> checked attempt. Items you revealed before answering correctly count as incorrect.</p>' : '') + (s.timedOut ? '<p style="color:#c62828"><b>Time expired.</b> Your remaining testlets were submitted automatically.</p>' : '') +
      '<div class="aud-score"><div class="aud-big ' + (r.pass ? 'pass' : 'fail') + '"><div class="l">Estimated scaled score</div><div class="n">' + r.scaled + '</div><div class="s">' + (r.pass ? 'PASS' : 'FAIL') + '</div><div class="l">Passing score: 75</div></div>' +
      '<div class="aud-stats"><div class="aud-stat"><span>Multiple-choice (50%)</span><b>' + pct(r.mc, r.mt) + '%</b><span>' + r.mc + ' of ' + r.mt + ' correct</span><div class="aud-bar"><i style="width:' + pct(r.mc, r.mt) + '%"></i></div></div>' +
      '<div class="aud-stat"><span>Task-based simulations (50%)</span><b>' + pct(r.tc, r.tt) + '%</b><span>' + r.tc + ' of ' + r.tt + ' scorable responses</span><div class="aud-bar"><i style="width:' + pct(r.tc, r.tt) + '%"></i></div></div>' +
      '<div class="aud-stat"><span>Weighted raw score</span><b>' + Math.round(r.raw * 1000) / 10 + '%</b><span>About 65% weighted raw maps to a scaled 75</span></div>' +
      '<div class="aud-stat"><span>Time used</span><b>' + fmt(r.used) + '</b><span>of 4:00:00 allowed</span></div></div></div>' +
      this.vTimeReport(r) +
      '<h2>Performance by blueprint area</h2><div class="aud-stats" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr))">' + areaRows + '</div>' +
      '<div class="aud-instr" style="margin-top:16px"><b>Detailed evaluation sheet.</b> Topic-by-topic accuracy, why points were lost, pacing, every missed question with the rule to remember, and a personal action plan. It is emailed automatically when the exam is submitted.' + this.mailStatus() + '<div style="margin-top:8px"><button class="aud-btn" data-act="repPrint">Download / Print full report (PDF)</button> <button class="aud-btn" data-act="repEmail">Send email again</button> <button class="aud-btn sec" data-act="repShow">' + (this.ui.repOpen ? 'Hide' : 'Show') + ' sheet here</button></div></div>' +
      (this.ui.repOpen ? '<style>' + REP_CSS + '</style>' + this.reportHTML(this.evaluate()) : '') +
      '<p style="margin-top:16px"><button class="aud-btn" data-act="retake">Retake this exam</button> <button class="aud-btn sec" data-act="home">Choose another exam</button></p>' +
      '<h2>Answer key &amp; explanations</h2><div class="aud-filter">' + chips + '</div>' + (out.join('') || '<p class="aud-muted">No items match this filter.</p>') +
      '</div></div>';
  };

  Exam.prototype.vTimeReport = function (r) {
    var s = this.s, e = this.exam(), ts = this.testlets(), it = s.itemTime || {}, tt = s.testletTime || [], a = s.answers, self = this, inc = this.included();
    var rows = ts.map(function (t, i) {
      if (s.drill != null && s.drill !== i) return '';
      var used = tt[i] || 0, tgt = self.paceOf(i) * 60, over = used - tgt;
      var blank = t.items.filter(function (x) { return self.status(x, t.kind) !== 'ans'; }).length;
      return '<tr><td>Testlet ' + (i + 1) + ' (' + (t.kind === 'mcq' ? 'MCQ' : 'TBS') + ')</td><td>' + fmt(tgt) + '</td><td>' + fmt(used) + '</td><td style="color:' + (over > 60 ? '#c62828' : '#1e8e3e') + ';font-weight:bold">' + (over > 0 ? '+' + fmt(over) + ' over' : fmt(-over) + ' under') + '</td><td>' + (blank ? '<b style="color:#c62828">' + blank + '</b>' : '0') + '</td></tr>';
    }).join('');
    var mq = e.mcq.filter(function (q) { return inc[q.id] && it['m:' + q.id] != null; });
    var secs = mq.map(function (q) { return it['m:' + q.id]; }), avg = secs.length ? Math.round(secs.reduce(function (x, y) { return x + y; }, 0) / secs.length) : 0;
    var slow = mq.filter(function (q) { return it['m:' + q.id] > CFG.mcqNudgeSec; });
    var slowOk = slow.filter(function (q) { return a['m:' + q.id] === q.c; }).length;
    var fast = mq.filter(function (q) { return it['m:' + q.id] <= CFG.mcqNudgeSec; });
    var fastOk = fast.filter(function (q) { return a['m:' + q.id] === q.c; }).length;
    var unans = e.mcq.filter(function (q) { return inc[q.id] && a['m:' + q.id] == null; }).length;
    var tips = [];
    if (avg > CFG.mcqTargetSec + 15) tips.push('Your MCQ average (' + avg + 's) is above the 75-second target. Over 78 questions that costs about ' + Math.round((avg - CFG.mcqTargetSec) * 78 / 60) + ' minutes that should go to the simulations.');
    if (slow.length) tips.push(slow.length + ' MCQ(s) took more than 2:30, and you got ' + slowOk + ' of them right (' + pct(slowOk, slow.length) + '%) compared with ' + pct(fastOk, fast.length) + '% on the rest. Extra minutes on hard questions rarely pay off: flag, guess, and move on.');
    ts.forEach(function (t, i) { var over = (tt[i] || 0) - self.paceOf(i) * 60; if ((s.drill == null || s.drill === i) && over > 120) tips.push('Testlet ' + (i + 1) + ' ran ' + Math.round(over / 60) + ' min over budget. Check the clock against the “should read” column of the time budget.'); });
    if (unans) tips.push(unans + ' MCQ(s) were left blank. There is no penalty for guessing, so never submit a blank.');
    if (s.timedOut) tips.push('You ran out of time. Practice the full exam in Pacing Coach mode, then in Exam simulation mode.');
    if (!tips.length) tips.push('Pacing was on target. Keep doing full timed simulations so this pace feels normal on exam day.');
    return '<h2>Time management report</h2><table class="aud-info"><tr><th>Testlet</th><th>Budget</th><th>Used</th><th>vs. budget</th><th>Items not fully answered</th></tr>' + rows + '</table>' +
      '<div class="aud-stats" style="grid-template-columns:repeat(auto-fill,minmax(200px,1fr));margin-top:10px">' +
      '<div class="aud-stat"><span>Average time per MCQ</span><b>' + avg + 's</b><span>Target: ' + CFG.mcqTargetSec + 's</span></div>' +
      '<div class="aud-stat"><span>MCQs over 2:30</span><b>' + slow.length + '</b><span>' + slowOk + ' answered correctly</span></div>' +
      '<div class="aud-stat"><span>Accuracy: quick vs. slow MCQs</span><b>' + pct(fastOk, fast.length) + '% / ' + pct(slowOk, slow.length) + '%</b><span>≤2:30 vs. >2:30</span></div></div>' +
      '<div class="aud-instr" style="margin-top:12px"><b>Coaching notes</b><ul style="margin:6px 0 0">' + tips.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul></div>';
  };


  // ---------- detailed evaluation sheet ----------
  var TOPIC_TITLE = [[/Risk Assessment|Inherent Risk/i, 'Risk assessment'], [/Planned Response/i, 'Responses to assessed risks'], [/Auditor's Report|Report with/i, 'Auditor reports'], [/Fraud/i, 'Fraud'], [/Sampling/i, 'Audit sampling'], [/Data Analytics/i, 'Audit data analytics'], [/COSO|Internal Control/i, 'Internal control (COSO)'], [/Deficienc/i, 'Communications with TCWG / control deficiencies'], [/Confirmation/i, 'Confirmations'], [/Inventory/i, 'Inventory, litigation & specific evidence'], [/Unrecorded Liabilities/i, 'Substantive procedures by cycle'], [/Allowance|Estimate/i, 'Accounting estimates & fair value']];
  var TOPIC_REF = [[/AU-C 530|Sampling Guide/i, 'Audit sampling'], [/ADA|Data Analytics/i, 'Audit data analytics'], [/COSO/i, 'Internal control (COSO)'], [/AU-C 402|AT-C 320/i, 'Service organizations (SOC)'], [/AS 2201/i, 'Integrated audit / ICFR (PCAOB)'], [/AS 3101|AS 2415|AS 2820|AS 1206|PCAOB Rule|SEC Rule|SOX/i, 'PCAOB / SEC rules'], [/\bET\b|AICPA Code/i, 'Independence & ethics'], [/SQMS|QM 10|QM 20|SAS 146|AU-C 220|Peer Review/i, 'Quality management & peer review'], [/GAGAS|2 CFR|AU-C 935/i, 'Government & single audits'], [/AR-C/i, 'SSARS (preparation / compilation / review)'], [/AT-C/i, 'Attestation engagements'], [/AU-C 210|AU-C 510/i, 'Engagement acceptance & terms'], [/AU-C 240/i, 'Fraud'], [/AU-C 320|AU-C 450/i, 'Materiality & misstatements'], [/AU-C 550/i, 'Related parties'], [/AU-C 570|205-40/i, 'Going concern'], [/AU-C 560|ASC 855/i, 'Subsequent events'], [/AU-C 540|ASC 326|ASC 820|ASC 718|ASC 450/i, 'Accounting estimates & fair value'], [/AU-C 505/i, 'Confirmations'], [/AU-C 501/i, 'Inventory, litigation & specific evidence'], [/AU-C 265|AU-C 260/i, 'Communications with TCWG / control deficiencies'], [/AU-C 580/i, 'Written representations'], [/AU-C 230/i, 'Audit documentation'], [/AU-C 6[012]0/i, "Group audits & using others' work"], [/AU-C 315/i, 'Risk assessment'], [/AU-C 330/i, 'Responses to assessed risks'], [/AU-C 520/i, 'Analytical procedures'], [/AU-C [789]\d\d/i, 'Auditor reports'], [/AU-C 500|AU-C 200/i, 'Audit evidence & general principles'], [/ASC|procedures|cycle/i, 'Substantive procedures by cycle']];
  function topicOf(x, isTbs) {
    var i;
    if (x.topic) return x.topic;
    if (isTbs) for (i = 0; i < TOPIC_TITLE.length; i++) if (TOPIC_TITLE[i][0].test(x.title || '')) return TOPIC_TITLE[i][1];
    for (i = 0; i < TOPIC_REF.length; i++) if (TOPIC_REF[i][0].test(x.ref || '')) return TOPIC_REF[i][1];
    return 'Other';
  }
  function strip(h) { var d = String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim(); return d; }
  function clip(s, n) { s = strip(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function ruleOf(r) { var s = strip(r).replace(/^Correct\.\s*/, ''); var m = s.match(/^(.+?[.!?])(\s|$)/); return m ? m[1] : s; }

  Exam.prototype.evaluate = function () {
    var s = this.s, e = this.exam(), a = s.answers, it = s.itemTime || {}, fb = s.fb || {}, study = s.mode === 'study', inc = this.included(), self = this;
    var r = s.result || this.grade(), topics = {}, mcq = [], tbs = [], ts = this.testlets(), pos = {};
    s.order.forEach(function (qi, p) { pos[e.mcq[qi].id] = p + 1; });
    function T(name) { return topics[name] || (topics[name] = { name: name, c: 0, t: 0, secs: 0, n: 0 }); }
    e.mcq.forEach(function (q) {
      if (!inc[q.id]) return;
      var pick = a['m:' + q.id], f0 = fb['m:' + q.id], ok = study && f0 && f0.first != null ? f0.first : pick === q.c, sec = it['m:' + q.id] || 0, tp = topicOf(q, false);
      var o = { id: q.id, n: pos[q.id], area: q.a, topic: tp, ok: ok, pick: pick, blank: pick == null, sec: sec, flag: !!s.flags['m:' + q.id], q: q };
      mcq.push(o); var tt = T(tp); tt.t++; tt.n++; tt.secs += sec; if (ok) tt.c++;
    });
    e.tbs.forEach(function (t, ti) {
      if (!inc[t.id]) return;
      var f1 = fb['t:' + t.id], tp = topicOf(t, true), earned = 0, blanks = 0, wrong = [];
      t.rows.forEach(function (rw, i) {
        var v = a['t:' + t.id + ':' + i], ok = study && f1 && f1.first && f1.first[i] != null ? f1.first[i] : rowCorrect(t, rw, v);
        if (ok) earned++; else if (v == null || v === '') blanks++; else wrong.push({ i: i, rw: rw, v: v });
      });
      var tt = T(tp); tt.t += t.rows.length; tt.c += earned;
      tbs.push({ n: ti + 1, t: t, topic: tp, earned: earned, total: t.rows.length, blanks: blanks, wrong: wrong, sec: it['t:' + t.id] || 0 });
    });
    var slowWrong = mcq.filter(function (x) { return !x.ok && !x.blank && x.sec > CFG.mcqNudgeSec; });
    var fastWrong = mcq.filter(function (x) { return !x.ok && !x.blank && x.sec > 0 && x.sec < 45; });
    var slowRight = mcq.filter(function (x) { return x.ok && x.sec > CFG.mcqNudgeSec; });
    var blanks = mcq.filter(function (x) { return x.blank; });
    var flagged = mcq.filter(function (x) { return x.flag; }), flagOk = flagged.filter(function (x) { return x.ok; }).length;
    var tl = ts.map(function (t, i) {
      var used = (s.testletTime || [])[i] || 0, tgt = self.paceOf(i) * 60;
      return { n: i + 1, kind: t.kind, used: used, tgt: tgt, inc: s.drill == null || s.drill === i };
    }).filter(function (x) { return x.inc; });
    var topicList = Object.keys(topics).map(function (k) { var x = topics[k]; x.pct = x.t ? Math.round(x.c / x.t * 100) : 0; x.avg = x.n ? Math.round(x.secs / x.n) : 0; return x; })
      .sort(function (x, y) { return x.pct - y.pct || y.t - x.t; });
    // action plan
    var plan = [];
    topicList.filter(function (x) { return x.t >= 2 && x.pct < 70; }).slice(0, 4).forEach(function (x) { plan.push('Restudy <b>' + esc(x.name) + '</b> (' + x.c + '/' + x.t + ', ' + x.pct + '%). Re-read the explanations for the missed items below, then drill 15–20 practice questions on this topic.'); });
    if (fastWrong.length >= 3) plan.push('<b>' + fastWrong.length + ' quick misses (under 45 s).</b> These are usually misreads. Read the last sentence first and underline NOT / EXCEPT / LEAST before choosing.');
    if (slowWrong.length >= 3) plan.push('<b>' + slowWrong.length + ' questions took over 2:30 and were still wrong.</b> Extra time didn\'t help, so next time flag, guess, and move on at 2:30.');
    if (slowRight.length >= 4) plan.push('<b>' + slowRight.length + ' correct answers took over 2:30.</b> The knowledge is there, so build speed with timed 13-question sets (16 minutes each).');
    var tbsBl = tbs.reduce(function (n, x) { return n + x.blanks; }, 0);
    if (tbsBl) plan.push('<b>' + tbsBl + ' simulation cells were left blank</b>, a guaranteed zero. In every testlet, fill every cell before the timer ends.');
    tl.forEach(function (x) { if (x.used - x.tgt > 120) plan.push('Testlet ' + x.n + ' ran <b>' + Math.round((x.used - x.tgt) / 60) + ' min over budget</b>. Practice it with the timed drill for that testlet.'); });
    if (blanks.length) plan.push('<b>' + blanks.length + ' multiple-choice questions were left blank.</b> Always guess, because there is no penalty.');
    if (flagged.length) plan.push('Flagged questions: ' + flagOk + ' of ' + flagged.length + ' correct.' + (flagged.length && flagOk / flagged.length < 0.5 ? ' Your first instinct on flagged items is often weak, so use the flag as "skip and return", not "second-guess".' : ''));
    if (!plan.length) plan.push('Strong, balanced performance. Keep doing full timed simulations on exams you haven\'t seen.');
    return { r: r, mcq: mcq, tbs: tbs, topics: topicList, slowWrong: slowWrong, fastWrong: fastWrong, slowRight: slowRight, blanks: blanks, flagged: flagged, flagOk: flagOk, tl: tl, plan: plan, exam: e, mode: s.mode, when: new Date(s.finishedAt || Date.now()) };
  };

  Exam.prototype.disputeList = function () {
    var d = this.s.disputes || {}, e = this.exam(), out = [];
    e.mcq.forEach(function (q, i) { var x = d['m:' + q.id]; if (x) out.push({ id: q.id, label: 'MCQ', q: strip(q.q), key: L[q.c] + '. ' + strip(q.o[q.c]), note: x.note }); });
    e.tbs.forEach(function (t, i) { var x = d['t:' + t.id]; if (x) out.push({ id: t.id, label: 'TBS: ' + t.title, q: strip(t.instr), key: 'See the simulation answer key', note: x.note }); });
    return out;
  };

  Exam.prototype.reportHTML = function (ev) {
    var r = ev.r, AR = ['I', 'II', 'III', 'IV'], P = function (n, d) { return d ? Math.round(n / d * 100) : 0; };
    var h = '<div class="rep"><div class="rep-h"><div><div class="rep-t">Detailed Evaluation Sheet</div><div class="rep-s">' + (this.profile ? '<b>' + esc(this.profile) + '</b> · ' : '') + esc(ev.exam.title) + ' · ' + ev.when.toLocaleString() + ' · ' + (ev.mode === 'study' ? 'Study mode (first attempts)' : ev.mode === 'coach' ? 'Pacing Coach' : 'Exam simulation') + '</div></div>' +
      '<div class="rep-score ' + (r.pass ? 'p' : 'f') + '"><b>' + r.scaled + '</b><span>' + (r.pass ? 'PASS' : 'FAIL') + ' · est.</span></div></div>';
    h += '<table class="rep-tb"><tr><th>Multiple choice</th><th>Simulations</th><th>Weighted raw</th><th>Time used</th></tr><tr><td>' + (r.mt ? r.mc + '/' + r.mt + ' (' + P(r.mc, r.mt) + '%)' : 'n/a') + '</td><td>' + r.tc + '/' + r.tt + ' cells (' + P(r.tc, r.tt) + '%)</td><td>' + Math.round(r.raw * 100) + '%</td><td>' + fmt(r.used) + '</td></tr></table>';
    h += '<h3>Blueprint areas</h3><table class="rep-tb"><tr><th>Area</th><th>Score</th><th>%</th></tr>' + [1, 2, 3, 4].map(function (k) { var x = r.area[k]; return '<tr><td>' + AR[k - 1] + '. ' + esc(AREAS[k]) + '</td><td>' + x.c + '/' + x.t + '</td><td class="' + (P(x.c, x.t) < 65 ? 'bad' : P(x.c, x.t) >= 75 ? 'ok' : '') + '">' + P(x.c, x.t) + '%</td></tr>'; }).join('') + '</table>';
    h += '<h3>Your action plan</h3><ol class="rep-plan">' + ev.plan.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>';
    h += '<h3>Accuracy by topic (weakest first)</h3><table class="rep-tb"><tr><th>Topic</th><th>Correct</th><th>%</th><th>Avg time / MCQ</th></tr>' + ev.topics.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td>' + x.c + '/' + x.t + '</td><td class="' + (x.pct < 60 ? 'bad' : x.pct >= 80 ? 'ok' : '') + '">' + x.pct + '%</td><td>' + (x.n ? x.avg + ' s' : '—') + '</td></tr>'; }).join('') + '</table><div class="rep-note">Topic counts include both MCQ items and simulation cells.</div>';
    h += '<h3>Why points were lost (multiple choice)</h3><table class="rep-tb"><tr><th>Pattern</th><th>Count</th><th>What it means</th></tr>' +
      '<tr><td>Slow and wrong (over 2:30)</td><td>' + ev.slowWrong.length + '</td><td>Knowledge gap. Restudy the topic; extra time didn\'t help.</td></tr>' +
      '<tr><td>Fast and wrong (under 45 s)</td><td>' + ev.fastWrong.length + '</td><td>Likely a misread or trap word. Slow down slightly.</td></tr>' +
      '<tr><td>Slow but right (over 2:30)</td><td>' + ev.slowRight.length + '</td><td>Knows it but costs time. Build speed.</td></tr>' +
      '<tr><td>Left blank</td><td>' + ev.blanks.length + '</td><td>Free points lost. Always guess.</td></tr>' +
      '<tr><td>Flagged for review</td><td>' + ev.flagged.length + ' (' + ev.flagOk + ' right)</td><td>How well "come back later" worked.</td></tr></table>';
    h += '<h3>Pacing by testlet</h3><table class="rep-tb"><tr><th>Testlet</th><th>Budget</th><th>Used</th><th>vs budget</th></tr>' + ev.tl.map(function (x) { var d = x.used - x.tgt; return '<tr><td>' + x.n + ' (' + (x.kind === 'mcq' ? 'MCQ' : 'TBS') + ')</td><td>' + fmt(x.tgt) + '</td><td>' + fmt(x.used) + '</td><td class="' + (d > 120 ? 'bad' : 'ok') + '">' + (d > 0 ? '+' + fmt(d) + ' over' : fmt(-d) + ' under') + '</td></tr>'; }).join('') + '</table>';
    h += '<h3>Simulations, task by task</h3><table class="rep-tb"><tr><th>Task</th><th>Topic</th><th>Points</th><th>Blank cells</th><th>Time</th></tr>' + ev.tbs.map(function (x) { return '<tr><td>' + x.n + '. ' + esc(x.t.title) + '</td><td>' + esc(x.topic) + '</td><td class="' + (x.earned / x.total < 0.6 ? 'bad' : x.earned / x.total >= 0.8 ? 'ok' : '') + '">' + x.earned + '/' + x.total + '</td><td>' + x.blanks + '</td><td>' + fmt(x.sec) + '</td></tr>'; }).join('') + '</table>';
    var missT = []; ev.tbs.forEach(function (x) { x.wrong.forEach(function (w) { missT.push('<tr><td>TBS ' + x.n + ' #' + (w.i + 1) + '</td><td>' + esc(clip(w.rw.p, 90)) + '</td><td>' + esc(clip(rowUserText(x.t, w.rw, w.v).replace(/<[^>]+>/g, ''), 60)) + '</td><td>' + esc(clip(rowAnswerText(x.t, w.rw), 70)) + '</td><td>' + esc(clip(w.rw.e, 160)) + '</td></tr>'); }); });
    if (missT.length) h += '<h3>Simulation cells answered incorrectly</h3><table class="rep-tb sm"><tr><th>Cell</th><th>Item</th><th>Her answer</th><th>Correct</th><th>Why</th></tr>' + missT.join('') + '</table>';
    var miss = ev.mcq.filter(function (x) { return !x.ok; }).sort(function (x, y) { return x.n - y.n; });
    if (miss.length) h += '<h3>Every missed multiple-choice question (' + miss.length + ')</h3><table class="rep-tb sm"><tr><th>#</th><th>Topic</th><th>Question</th><th>Her answer</th><th>Correct answer &amp; rule</th><th>Time</th></tr>' + miss.map(function (x) {
      var q = x.q; return '<tr><td>' + x.n + '</td><td>' + esc(x.topic) + '</td><td>' + esc(clip(q.q, 170)) + '</td><td>' + (x.blank ? '<i>blank</i>' : L[x.pick] + '. ' + esc(clip(q.o[x.pick], 80))) + '</td><td><b>' + L[q.c] + '. ' + esc(clip(q.o[q.c], 90)) + '</b><br>' + esc(clip(ruleOf(q.r ? q.r[q.c] : ''), 220)) + (q.ref ? ' <i>(' + esc(q.ref) + ')</i>' : '') + '</td><td>' + (x.sec ? fmt(x.sec).replace(/^0:/, '') : '—') + '</td></tr>';
    }).join('') + '</table>';
    var dl = this.disputeList();
    if (dl.length) h += '<h3>Flagged as not matching Becker / AICPA (' + dl.length + ')</h3><table class="rep-tb sm"><tr><th>Item</th><th>Question</th><th>Answer key in this exam</th><th>Her note</th></tr>' + dl.map(function (x) { return '<tr><td>' + esc(x.label) + '<br><i>' + esc(x.id) + '</i></td><td>' + esc(clip(x.q, 200)) + '</td><td>' + esc(clip(x.key, 160)) + '</td><td><b>' + esc(x.note || '(no note)') + '</b></td></tr>'; }).join('') + '</table><div class="rep-note">Send these IDs to Claude to re-check against the cited standard.</div>';
    h += '<div class="rep-foot">Generated by the CL CPA Audit Mock Exam Suite (Created with Claude). The scaled score is an estimate: the AICPA uses IRT scoring.</div></div>';
    return h;
  };

  var REP_CSS = '.rep{font-family:Arial,Helvetica,sans-serif;color:#1d2733;font-size:13px;line-height:1.45}.rep h3{color:#13294b;font-size:15px;margin:18px 0 6px;border-bottom:2px solid #5b8fd6;padding-bottom:2px}.rep-h{display:flex;justify-content:space-between;align-items:center;gap:12px;background:#13294b;color:#fff;padding:12px 16px;border-radius:6px}.rep-t{font-size:20px;font-weight:bold}.rep-s{font-size:12px;opacity:.85}.rep-score{text-align:center;border-radius:6px;padding:6px 14px;background:#fff}.rep-score b{display:block;font-size:30px;line-height:1}.rep-score span{font-size:11px;font-weight:bold}.rep-score.p b,.rep-score.p span{color:#1e8e3e}.rep-score.f b,.rep-score.f span{color:#c62828}.rep-tb{width:100%;border-collapse:collapse;margin:6px 0}.rep-tb th{background:#eef2f7;text-align:left}.rep-tb th,.rep-tb td{border:1px solid #c9d1db;padding:4px 7px;vertical-align:top}.rep-tb.sm{font-size:11.5px}.rep-tb td.bad{color:#c62828;font-weight:bold}.rep-tb td.ok{color:#1e8e3e;font-weight:bold}.rep-plan li{margin:3px 0}.rep-note,.rep-foot{font-size:11px;color:#5b6876}.rep-foot{margin-top:16px;border-top:1px solid #c9d1db;padding-top:6px}@media print{.rep-tb tr{page-break-inside:avoid}.rep h3{page-break-after:avoid}}';

  Exam.prototype.reportPrint = function () {
    var ev = this.evaluate(), html = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Evaluation - ' + esc(ev.exam.title) + '</title><style>body{margin:24px}' + REP_CSS + '@page{size:letter;margin:12mm}</style></head><body>' + this.reportHTML(ev) + '<script>setTimeout(function(){window.print()},400)<\/script></body></html>';
    var w = global.open('', '_blank');
    if (w) { w.document.open(); w.document.write(html); w.document.close(); }
    else { var b = new Blob([html], { type: 'text/html' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'AUD-evaluation.html'; document.body.appendChild(a); a.click(); a.remove(); }
  };

  Exam.prototype.reportText = function (ev) {
    var r = ev.r, AR = ['I', 'II', 'III', 'IV'], P = function (n, d) { return d ? Math.round(n / d * 100) : 0; };
    var lines = [];
    lines.push((this.profile ? 'Candidate: ' + this.profile + ' | ' : '') + ev.exam.title + ' | ' + ev.when.toLocaleString());
    lines.push('Estimated score: ' + r.scaled + ' (' + (r.pass ? 'PASS' : 'FAIL') + ')  |  MCQ ' + (r.mt ? r.mc + '/' + r.mt + ' (' + P(r.mc, r.mt) + '%)' : 'n/a (simulations only)') + '  |  TBS ' + r.tc + '/' + r.tt + ' (' + P(r.tc, r.tt) + '%)  |  Time ' + fmt(r.used));
    lines.push(''); lines.push('AREAS'); [1, 2, 3, 4].forEach(function (k) { lines.push('  ' + AR[k - 1] + '. ' + AREAS[k] + ': ' + r.area[k].c + '/' + r.area[k].t + ' (' + P(r.area[k].c, r.area[k].t) + '%)'); });
    lines.push(''); lines.push('WEAKEST TOPICS'); ev.topics.filter(function (x) { return x.t >= 2; }).slice(0, 6).forEach(function (x) { lines.push('  ' + x.name + ': ' + x.c + '/' + x.t + ' (' + x.pct + '%)'); });
    lines.push(''); lines.push('PATTERNS'); lines.push('  Slow & wrong: ' + ev.slowWrong.length + '  |  Fast & wrong: ' + ev.fastWrong.length + '  |  Slow but right: ' + ev.slowRight.length + '  |  Blank: ' + ev.blanks.length + '  |  Flagged: ' + ev.flagged.length + ' (' + ev.flagOk + ' right)');
    lines.push(''); lines.push('PACING'); ev.tl.forEach(function (x) { lines.push('  Testlet ' + x.n + ': ' + fmt(x.used) + ' of ' + fmt(x.tgt)); });
    lines.push(''); lines.push('SIMULATIONS'); ev.tbs.forEach(function (x) { lines.push('  ' + x.n + '. ' + x.t.title + ': ' + x.earned + '/' + x.total + (x.blanks ? ' (' + x.blanks + ' blank)' : '')); });
    lines.push(''); lines.push('ACTION PLAN'); ev.plan.forEach(function (x, i) { lines.push('  ' + (i + 1) + '. ' + strip(x)); });
    var dl = this.disputeList();
    if (dl.length) { lines.push(''); lines.push('FLAGGED AS NOT MATCHING BECKER / AICPA'); dl.forEach(function (x) { lines.push('  ' + x.id + ': ' + (x.note || '(no note)')); }); }
    return lines.join('\n');
  };

  Exam.prototype.reportSend = function (auto) {
    var self = this, s = this.s, url = this.opts.mailerUrl || CFG.mailerUrl;
    if (!url || s.phase !== 'results' || !global.fetch) return;
    if (auto && s.mail && s.mail.st === 'sent') return;
    var ev = this.evaluate(), r = ev.r;
    var subject = 'AUD evaluation' + (this.profile ? ' (' + this.profile + ')' : '') + ': ' + ev.exam.title + ' | score ' + r.scaled + ' ' + (r.pass ? 'PASS' : 'FAIL');
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' + REP_CSS + '</style></head><body style="margin:0;padding:12px">' + this.reportHTML(ev) + '</body></html>';
    s.mail = { st: 'sending' }; this.render();
    global.fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject: subject, html: html, text: this.reportText(ev) }) })
      .then(function (res) { return res.json().catch(function () { return { ok: res.ok }; }); })
      .then(function (j) {
        var sent = (j.results || []).filter(function (x) { return x.ok; }).length, tot = (j.results || []).length;
        s.mail = j.ok ? { st: 'sent', n: sent, of: tot, t: Date.now(), nd: Object.keys(s.disputes || {}).length } : { st: 'err' };
        self.save(); self.render();
      })
      .catch(function () { s.mail = { st: 'err' }; self.save(); self.render(); });
  };

  Exam.prototype.mailStatus = function () {
    var m = this.s.mail;
    if (!m) return '';
    if (m.st === 'sending') return '<div class="aud-mail">Emailing the evaluation sheet…</div>';
    var nd = Object.keys(this.s.disputes || {}).length;
    if (m.st === 'sent' && nd !== (m.nd || 0)) return '<div class="aud-mail">Your Becker/AICPA flags changed after the email was sent. Click "Send email again" to include them.</div>';
    if (m.st === 'sent') return '<div class="aud-mail ok">&#10003; Evaluation sheet emailed automatically' + (m.of && m.n < m.of ? ' (' + m.n + ' of ' + m.of + ' inboxes; one address may still need verifying)' : ' to Aman &amp; Monica') + '.</div>';
    return '<div class="aud-mail err">The email didn\'t go through. Check the connection and click "Send email again", or use Download / Print.</div>';
  };

  // ---------- events ----------
  Exam.prototype.bind = function () {
    var self = this, root = this.root;
    root.addEventListener('click', function (ev) {
      var kEl = ev.target.closest('[data-k]'); if (kEl && root.contains(kEl)) { self.calcKey(kEl.getAttribute('data-k')); return; }
      var el = ev.target.closest('[data-act]'); if (!el || !root.contains(el)) return;
      var act = el.getAttribute('data-act'), s = self.s;
      if (act === 'bg') { if (ev.target === el && self.ui.modal !== 'break') { self.ui.modal = null; self.render(); } return; }
      switch (act) {
        case 'pick': self.ui.sel = Number(el.getAttribute('data-id')); self.render(); break;
        case 'begin': if (self.ui.sel != null && self.profile) self.start(self.ui.sel, self.ui.mode, self.ui.drill); break;
        case 'profSet': { var pin = $(root, '#aud-prof-in'); if (pin && pin.value.trim()) self.setProfile(pin.value); break; }
        case 'profPick': self.setProfile(el.getAttribute('data-name')); break;
        case 'profSwitch': self.switchProfile(); break;
        case 'mode': self.ui.mode = el.getAttribute('data-v'); self.render(); break;
        case 'drill': { var dv = el.getAttribute('data-v'); self.ui.drill = dv === '' ? null : Number(dv); self.render(); break; }
        case 'choose': {
          var q = self.item(), i = Number(el.getAttribute('data-i')); s.answers['m:' + q.id] = i;
          if (s.mode === 'study') { var cf = s.fb['m:' + q.id]; if (cf && !cf.shown) cf.last = null; }
          self.save(); self.render(); break;
        }
        case 'check': {
          var qc = self.item(), kc = 'm:' + qc.id, okc = s.answers[kc] === qc.c, fc = s.fb[kc] || (s.fb[kc] = { tries: 0 });
          fc.tries++; if (fc.first == null) fc.first = okc; fc.last = okc ? 'right' : 'wrong'; self.save(); self.render(); break;
        }
        case 'retry': { var qr = self.item(); delete s.answers['m:' + qr.id]; s.fb['m:' + qr.id].last = null; self.save(); self.render(); break; }
        case 'reveal': { var qv = self.item(), fv = s.fb['m:' + qv.id] || (s.fb['m:' + qv.id] = { tries: 0 }); if (fv.first == null) fv.first = false; fv.shown = true; self.save(); self.render(); break; }
        case 'tcheck': case 'treveal': {
          var tt = self.item(), kt = 't:' + tt.id, ft = s.fb[kt] || (s.fb[kt] = {});
          var res = tt.rows.map(function (r, j) { return rowCorrect(tt, r, s.answers[kt + ':' + j]); });
          if (!ft.first) ft.first = res; ft.last = res; if (act === 'treveal') ft.shown = true; self.save(); self.render(); break;
        }
        case 'tretry': {
          var t2 = self.item(), k2 = 't:' + t2.id, f2 = s.fb[k2];
          if (f2 && f2.last) f2.last.forEach(function (ok, j) { if (ok === false) { delete s.answers[k2 + ':' + j]; f2.last[j] = null; } });
          self.save(); self.render(); break;
        }
        case 'prev': self.go(s.idx - 1); break;
        case 'next': self.go(s.idx + 1); break;
        case 'jump': self.go(Number(el.getAttribute('data-i'))); break;
        case 'flag': { var it = self.item(), k = self.itemKey(it, self.cur().kind); if (s.flags[k]) delete s.flags[k]; else s.flags[k] = 1; self.save(); self.render(); break; }
        case 'tab': self.ui.tab = Number(el.getAttribute('data-i')); self.render(); break;
        case 'review': self.ui.modal = 'review'; self.render(); break;
        case 'help': self.ui.modal = 'help'; self.render(); break;
        case 'exit': self.ui.modal = 'exit'; self.render(); break;
        case 'close': self.ui.modal = null; self.render(); break;
        case 'confirmSubmit': self.ui.modal = 'confirm'; self.render(); break;
        case 'submit': self.submitTestlet(); break;
        case 'takeBreak': self.takeBreak(); break;
        case 'endBreak': self.endBreak(); break;
        case 'calc': self.ui.calc = !self.ui.calc; self.render(); break;
        case 'resume': s.paused = false; self.save(); self.render(); break;
        case 'pause': s.paused = true; self.ui.modal = null; self.save(); self.render(); break;
        case 'endNow': self.finish(false); break;
        case 'abandon': self.s = { phase: 'start' }; self.ui.modal = null; self.save(); self.render(); break;
        case 'filter': self.ui.filter = el.getAttribute('data-f'); self.render(); break;
        case 'repPrint': self.reportPrint(); break;
        case 'repEmail': self.reportSend(false); break;
        case 'dispute': {
          var dk = el.getAttribute('data-dk'), dd = (s.disputes || {})[dk];
          var note = global.prompt('What does Becker or the AICPA material say? (optional: chapter/page, and which answer it supports)', dd ? dd.note : '');
          if (note === null) break;
          s.disputes = s.disputes || {}; s.disputes[dk] = { note: String(note).slice(0, 500), t: Date.now() };
          self.save(); self.render(); break;
        }
        case 'undispute': { if (s.disputes) delete s.disputes[el.getAttribute('data-dk')]; self.save(); self.render(); break; }
        case 'repShow': self.ui.repOpen = !self.ui.repOpen; self.render(); break;
        case 'retake': self.start(s.examId, s.mode, s.drill); break;
        case 'home': self.ui.sel = s.examId || self.ui.sel; self.s = { phase: 'start' }; self.save(); self.render(); break;
      }
    });
    root.addEventListener('contextmenu', function (ev) {
      var el = ev.target.closest('.aud-opt'); if (!el) return; ev.preventDefault();
      var q = self.item(), i = Number(el.getAttribute('data-i')), k = 'm:' + q.id, a = self.s.strikes[k] || [];
      var p = a.indexOf(i); if (p >= 0) a.splice(p, 1); else a.push(i); self.s.strikes[k] = a; self.save(); self.render();
    });
    var onInput = function (ev) {
      var el = ev.target; if (!el.hasAttribute || !el.hasAttribute('data-row')) return;
      var t = self.item(), k = 't:' + t.id + ':' + el.getAttribute('data-row');
      if (el.value === '') delete self.s.answers[k]; else self.s.answers[k] = el.tagName === 'SELECT' ? Number(el.value) : el.value;
      el.classList.toggle('filled', el.value !== '');
      if (self.s.mode === 'study') { var tf = self.s.fb['t:' + t.id], ri = Number(el.getAttribute('data-row')); if (tf && tf.last && !tf.shown) { tf.last[ri] = null; var mk = $(self.root, '[data-mk="' + ri + '"]'); if (mk) mk.innerHTML = ''; } }
      self.save();
    };
    root.addEventListener('change', onInput); root.addEventListener('input', onInput);
    root.addEventListener('keydown', function (ev) {
      if (ev.target && ev.target.id === 'aud-prof-in' && ev.key === 'Enter') { self.setProfile(ev.target.value); return; }
      var s = self.s; if (s.phase !== 'exam' || s.paused || self.ui.modal) return;
      if (/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
      var t = self.cur(); if (!t) return;
      if (ev.key === 'ArrowRight') { self.go(s.idx + 1); ev.preventDefault(); }
      else if (ev.key === 'ArrowLeft') { self.go(s.idx - 1); ev.preventDefault(); }
      else if (/^[fF]$/.test(ev.key)) { var it = self.item(), k = self.itemKey(it, t.kind); if (s.flags[k]) delete s.flags[k]; else s.flags[k] = 1; self.save(); self.render(); }
      else if (t.kind === 'mcq' && /^[a-dA-D]$/.test(ev.key)) { var q = self.item(), i = ev.key.toUpperCase().charCodeAt(0) - 65; if (i < q.o.length) { s.answers['m:' + q.id] = i; if (s.mode === 'study' && s.fb['m:' + q.id] && !s.fb['m:' + q.id].shown) s.fb['m:' + q.id].last = null; self.save(); self.render(); } }
    });
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '0');
    // drag: calculator + splitter
    root.addEventListener('mousedown', function (ev) {
      var h = ev.target.closest('[data-drag]'), sp = ev.target.closest('[data-split]');
      if (h && !ev.target.closest('button')) {
        var c = h.parentNode, rb = root.getBoundingClientRect(), cb = c.getBoundingClientRect(), dx = ev.clientX - cb.left, dy = ev.clientY - cb.top;
        var mv = function (e) { var x = Math.max(0, Math.min(rb.width - cb.width, e.clientX - rb.left - dx)), y = Math.max(0, Math.min(rb.height - 40, e.clientY - rb.top - dy)); c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.right = 'auto'; self.ui.calcPos = { x: x, y: y }; };
        var up = function () { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up); ev.preventDefault();
      } else if (sp) {
        var wrap = sp.parentNode, left = sp.previousElementSibling, wb = wrap.getBoundingClientRect();
        var mv2 = function (e) { var p = Math.max(20, Math.min(80, (e.clientX - wb.left) / wb.width * 100)); left.style.flexBasis = p + '%'; self.ui.split = p; };
        var up2 = function () { document.removeEventListener('mousemove', mv2); document.removeEventListener('mouseup', up2); };
        document.addEventListener('mousemove', mv2); document.addEventListener('mouseup', up2); ev.preventDefault();
      }
    });
    // long-press strikeout for touch
    var lp; root.addEventListener('touchstart', function (ev) { var el = ev.target.closest('.aud-opt'); if (!el) return; lp = setTimeout(function () { el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }, 600); }, { passive: true });
    root.addEventListener('touchend', function () { clearTimeout(lp); });
  };

  Exam.prototype.afterRender = function () { var b = $(this.root, '.aud-body'); if (b && this._lastPos !== this.s.testlet + ':' + this.s.idx) { b.scrollTop = 0; this._lastPos = this.s.testlet + ':' + this.s.idx; } };
  Exam.prototype.destroy = function () { clearInterval(this.tick); this.root.innerHTML = ''; };

  global.AUDExam = {
    config: CFG, areas: AREAS,
    mount: function (el, opts) { return new Exam(el, opts); },
    exams: function () { return buildExams(); },
    _grade: { rowCorrect: rowCorrect }
  };
})(typeof window !== 'undefined' ? window : this);
