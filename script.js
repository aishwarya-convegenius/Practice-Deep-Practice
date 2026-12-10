/* AAI-E-MC2-S02-BOT01 · Practice Bot - Deep Practice in Your Arena
   Rule-based practice bot. English only. No server, no account, no tracking. Reads content from bot-data.js.
   Step types: choice (tap, or type a letter), tap (tap the lines that do not match the source),
   num (type your own number). Mapped criteria: PC 3.1 to 3.5 (metadata only). */
(function () {
  'use strict';
  var D = window.BOT_DATA, U = D.ui;
  var QS = location.search || '';
  var FAST = /[?&]fast=1/.test(QS);                      /* test switch: no typing delay */
  var idm = QS.match(/[?&]idle=(\d+)/);
  var IDLE_MS = idm ? parseInt(idm[1], 10) : 60000;      /* inactive-session timer */
  var KEY = 'saa-bot02-v1';
  var LET = ['A', 'B', 'C', 'D'];

  /* ---------- small helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function P(en) { return { en: en, gu: en }; }          /* English only: gu repeats en so one drawing path serves every message */
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fmt(p, m) {
    var o = { en: p.en, gu: p.gu };
    Object.keys(m).forEach(function (k) { o.en = o.en.split('{' + k + '}').join(m[k]); o.gu = o.gu.split('{' + k + '}').join(m[k]); });
    return o;
  }
  function cat() {
    var a = [].slice.call(arguments);
    return { en: a.map(function (p) { return p.en; }).join(' '), gu: a.map(function (p) { return p.gu; }).join(' ') };
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, FAST ? 0 : ms); }); }
  function L(p) { return p[S.lang]; }
  function arenaOf(k) { return D.arenas.filter(function (a) { return a.k === k; })[0]; }
  function looksPrivate(s) {
    return /\d[\d\s-]{5,}\d/.test(s) || /@/.test(s) || /password|passcode|\botp\b|aadhaar|aadhar|account number|\bpan card\b/i.test(s);
  }
  function track(ev, p) {
    var e = { event: 'bot_' + ev, schema: D.schema, t: Date.now() };
    if (p) { Object.keys(p).forEach(function (k) { e[k] = p[k]; }); }
    (window.dataLayer = window.dataLayer || []).push(e);
    (window.SAA_BOT_EVENTS = window.SAA_BOT_EVENTS || []).push(e);
  }

  /* ---------- state (only what progress and feedback need; no name, no typed text) ---------- */
  var CANCEL = { cancel: true };
  var RUN = 0, BUSY = false;
  var S = fresh('en');
  var LOG = [];            /* message records, re-drawn on start */
  var cur = null;          /* current task: item, steps, si, pts, tries, hinted, live */
  var MODE = '';           /* choice | action | num | none */
  var QRB = [], lastQR = null;
  var offCount = 0;

  function fresh(lang) {
    return { lang: lang || 'en', phase: 'lang', ci: 0, ii: 0, set: 'A', att: [0, 0, 0, 0], res: [{}, {}, {}, {}], skips: [], fromRecap: false };
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ lang: S.lang, phase: S.phase, ci: S.ci, ii: S.ii, set: S.set, att: S.att, res: S.res, skips: S.skips })); } catch (e) { /* storage can be blocked */ }
  }
  function load() {
    try { var j = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return j && j.att && j.res ? j : null; } catch (e) { return null; }
  }
  function wipe() { try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  /* ---------- tolerant matching of typed text (English) ---------- */
  function skel(w) {
    w = w.toLowerCase().replace(/ph/g, 'f').replace(/(sh|ch|kh|gh|th|dh|bh|jh)/g, function (m) { return m.charAt(0); }).replace(/w/g, 'v');
    var s = w.replace(/[aeiouh]/g, '').replace(/(.)\1+/g, '$1');
    return s || w;
  }
  var STOPW = ['a', 'an', 'the', 'to', 'of', 'is', 'it', 'my', 'i', 'and', 'for', 'in', 'on', 'with', 'me', 'you', 'your', 'are', 'as', 'this', 'that'];
  function words(s) {
    s = String(s).replace(/<[^>]+>/g, ' ').toLowerCase().replace(/don'?t/g, 'do not');
    return s.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  }
  function toks(s) {
    return words(s).filter(function (w) { return STOPW.indexOf(w) < 0; }).map(skel).filter(function (t) { return t.length > 1 || /^\d$/.test(t); });
  }
  function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
  /* same token, or one letter off for longer tokens (common spelling variation) */
  function near(a, b) {
    if (a === b) { return true; }
    if (a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) { return false; }
    var i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) {
      if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
      if (++d > 1) { return false; }
      if (a.length > b.length) { i++; } else if (b.length > a.length) { j++; } else { i++; j++; }
    }
    return d + (a.length - i) + (b.length - j) <= 1;
  }
  function hasTok(set, t) { return set.some(function (s) { return near(s, t); }); }
  var CMDW = {
    help: ['help'],
    hint: ['hint', 'clue'],
    skip: ['skip'],
    repeat: ['repeat', 'again'],
    restart: ['restart', 'reset'],
    go: ['next', 'ok', 'okay', 'yes', 'continue', 'start', 'go', 'begin']
  };
  var CMDS = {};
  Object.keys(CMDW).forEach(function (k) { CMDS[k] = CMDW[k].map(function (w) { return skel(w); }); });
  /* every command the text could mean; the caller picks by the current mode */
  function cmdsOf(text) {
    var out = [], raw = String(text).toLowerCase().split(/\s+/).filter(Boolean);
    if (!raw.length || raw.length > 3) { return out; }
    var sk = words(text).map(skel);
    Object.keys(CMDS).forEach(function (k) {
      var hit = raw.some(function (r) { return CMDW[k].indexOf(r) >= 0; }) || sk.some(function (s) { return hasTok(CMDS[k], s); });
      if (hit) { out.push(k); }
    });
    return out;
  }
  /* best option for typed text; returns {i, hits} or null */
  function bestOpt(text, labels) {
    var T = uniq(toks(text));
    if (!T.length) { return null; }
    var best = -1, bestHits = 0, tie = false;
    labels.forEach(function (lab, i) {
      var set = toks(lab.en);
      var hits = T.filter(function (t) { return hasTok(set, t); }).length;
      if (hits > bestHits) { bestHits = hits; best = i; tie = false; }
      else if (hits === bestHits && hits > 0) { tie = true; }
    });
    if (best < 0 || tie || bestHits / T.length < 0.6) { return null; }
    return { i: best, hits: bestHits };
  }
  function letterIndex(text, n) {
    var t = text.trim().toLowerCase().replace(/^(option|opt|step)\s*/, '').replace(/[.)]$/, '');
    var m = /^([a-d])$/.exec(t);
    if (m) { var i = m[1].charCodeAt(0) - 97; return i < n ? i : -1; }
    m = /^([1-4])$/.exec(t);
    if (m) { var j = parseInt(m[1], 10) - 1; return j < n ? j : -1; }
    return -1;
  }
  /* the last number in typed text: "10", "10 clamps", "4 x 2 + 2 = 10", "2,500 mm" */
  function parseNum(t) {
    var m = String(t).replace(/,/g, '').replace(/₹/g, '').match(/-?\d+(?:\.\d+)?/g);
    return m ? parseFloat(m[m.length - 1]) : null;
  }

  /* ---------- chat drawing ---------- */
  var chatEl = $('chat'), qrEl = $('qr'), utilEl = $('util'), inpEl = $('inp'), formEl = $('form');
  function scrollEnd() {
    chatEl.scrollTop = chatEl.scrollHeight;
    if (window.requestAnimationFrame) { window.requestAnimationFrame(function () { chatEl.scrollTop = chatEl.scrollHeight; }); }
  }
  function drawMsg(rec) {
    var w = document.createElement('div');
    w.className = 'msg ' + rec.who + (rec.cls ? ' ' + rec.cls : '');
    if (rec.node) { w.setAttribute('data-node', rec.node); }
    if (rec.who === 'bot') {
      var av = document.createElement('img'); av.className = 'av'; av.src = 'assets/icons/bot.svg'; av.alt = ''; w.appendChild(av);
    }
    var b = document.createElement('div'); b.className = 'bub'; b.innerHTML = rec[S.lang]; w.appendChild(b);
    chatEl.appendChild(w);
  }
  function addMsg(rec) { LOG.push(rec); drawMsg(rec); scrollEnd(); }
  function redrawLog() { chatEl.innerHTML = ''; LOG.forEach(drawMsg); scrollEnd(); }
  function showTyping() {
    hideTyping();
    var w = document.createElement('div'); w.className = 'msg bot typing'; w.id = 'typing';
    w.innerHTML = '<img class="av" src="assets/icons/bot.svg" alt=""><div class="bub" aria-label="typing"><i></i><i></i><i></i></div>';
    chatEl.appendChild(w); scrollEnd();
  }
  function hideTyping() { var t = $('typing'); if (t && t.parentNode) { t.parentNode.removeChild(t); } }
  function setBusy(b) {
    BUSY = b;
    inpEl.disabled = b; $('send').disabled = b;
    qrEl.classList.toggle('is-busy', b); utilEl.classList.toggle('is-busy', b);
    if (b) { clearTimeout(idleT); }
  }
  /* bot message; waits briefly like a person typing. o.keep leaves the buttons in place. */
  async function say(pair, o) {
    o = o || {};
    var rid = RUN;
    if (!o.keep) { setBusy(true); qrEl.innerHTML = ''; utilEl.innerHTML = ''; }
    showTyping();
    await wait(o.ms || 420);
    hideTyping();
    if (rid !== RUN) { throw CANCEL; }
    addMsg({ who: 'bot', en: pair.en, gu: pair.gu, cls: o.cls, node: o.node });
    if (o.node) { track('node', { node: o.node }); }
  }
  function meMsg(pair) { addMsg({ who: 'me', en: esc(pair.en), gu: esc(pair.gu) }); }

  /* ---------- buttons ---------- */
  function questionLive() { return !!(cur && cur.live); }
  function curStep() { return cur && cur.steps ? cur.steps[cur.si] : null; }
  function renderQR() {
    qrEl.innerHTML = ''; utilEl.innerHTML = '';
    if (!lastQR) { return; }
    var short = lastQR.kind === 'choice' && lastQR.list.every(function (it) { return it.label.en.length <= 12; });
    qrEl.className = 'qr ' + lastQR.kind + (short ? ' short' : '');
    lastQR.list.forEach(function (it, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt' + (it.primary ? ' primary' : '') + (it.ghost ? ' ghost' : '');
      b.innerHTML = (lastQR.kind === 'choice' ? '<span class="ltr">' + LET[i] + '</span>' : '') + '<span class="tx">' + L(it.label) + '</span>';
      b.addEventListener('click', function () { press(i); });
      qrEl.appendChild(b);
    });
    if (lastQR.util) {
      [['hint', hintCmd], ['skip', skipCmd]].forEach(function (u) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'util-btn'; b.textContent = L(U[u[0]]);
        b.addEventListener('click', function () { if (!BUSY) { resetIdle(); run(u[1]); } });
        utilEl.appendChild(b);
      });
    }
  }
  function setPlaceholder(kind) {
    var st = curStep(), tap = questionLive() && st && st.type === 'tap';
    inpEl.placeholder = L(kind === 'num' ? U.phNum : (tap ? U.phTap : U.ph));
  }
  function setQR(list, kind, util) {
    lastQR = { list: list, kind: kind || 'action', util: !!util };
    QRB = list; MODE = kind || 'action';
    renderQR();
    setPlaceholder(MODE);
    setBusy(false);
    resetIdle();
    if (MODE === 'num') { try { inpEl.focus(); } catch (e) { /* ignore */ } }
  }
  var prevQR = null;
  function clearQR() { if (lastQR) { prevQR = lastQR; } lastQR = null; QRB = []; MODE = 'none'; qrEl.innerHTML = ''; utilEl.innerHTML = ''; }
  function press(i) {
    if (BUSY || !QRB[i]) { return; }
    resetIdle();
    var it = QRB[i];
    meMsg(it.label);
    var fn = it.fn;
    if (!it.keep) { clearQR(); }
    run(fn);
  }
  function run(fn) {
    try {
      var r = fn();
      if (r && r.catch) { r.catch(handleErr); }
    } catch (e) { handleErr(e); }
  }
  function handleErr(e) {
    if (e === CANCEL) { return; }
    try { console.error(e); } catch (x) { /* ignore */ }
    track('error', { msg: String(e && e.message || e).slice(0, 80) });
    RUN++;
    hideTyping(); setBusy(false);
    addMsg({ who: 'bot', en: U.err.en, gu: U.err.gu, cls: 'warn', node: 'ERR_RETRY_ASK' });
    setQR([{ label: U.retryNow, primary: true, fn: resumeFlow }], 'action');
  }
  window.addEventListener('error', function (ev) { handleErr(ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { handleErr(ev.reason); });

  /* ---------- inactive session ---------- */
  var idleT = null, idleN = 0;
  function resetIdle() { idleN = 0; armIdle(); }
  function armIdle() {
    clearTimeout(idleT);
    if (BUSY || (MODE !== 'choice' && MODE !== 'action' && MODE !== 'num')) { return; }
    idleT = setTimeout(onIdle, IDLE_MS);
  }
  function onIdle() {
    if (BUSY) { return; }
    idleN++;
    track('inactive', { n: idleN });
    if (idleN === 1) {
      run(function () { return say(U.idle1, { keep: true, node: 'IDLE_NUDGE_ASK' }).then(armIdle); });
    } else {
      var saved = lastQR;
      run(function () {
        return say(U.idle2, { node: 'IDLE_PAUSE_ASK' }).then(function () {
          setQR([{ label: U.cont, primary: true, fn: function () { track('resume'); lastQR = saved; QRB = saved.list; MODE = saved.kind; renderQR(); setPlaceholder(MODE); setBusy(false); resetIdle(); } }], 'action');
          lastQR.paused = true;
        });
      });
    }
  }

  /* ---------- page text ---------- */
  function setLang() {
    S.lang = 'en';
    document.documentElement.lang = 'en';
    [].forEach.call(document.querySelectorAll('[data-ui]'), function (el) { el.textContent = L(U[el.getAttribute('data-ui')]); });
    inpEl.placeholder = L(U.ph);
    document.title = L(U.title);
    redrawLog(); renderQR(); updateProg(); save();
  }

  /* ---------- progress strip ---------- */
  function secureCount(ci) { var r = S.res[ci], n = 0; Object.keys(r).forEach(function (k) { if (r[k].st === 'secure') { n++; } }); return n; }
  function roundDone(ci) { return Object.keys(S.res[ci]).length === 3; }
  function roundPass(ci) { return roundDone(ci) && secureCount(ci) >= 2; }
  function updateProg() {
    var segs = document.querySelectorAll('#prog span');
    [].forEach.call(segs, function (s, i) {
      s.className = (S.phase === 'done' || (S.phase === 'play' && i !== S.ci && roundPass(i))) ? 'is-done' : '';
      if (S.phase === 'play' && i === S.ci) { s.className = 'is-current'; }
      if (S.phase === 'done' && !roundPass(i)) { s.className = ''; }
    });
    var t = $('prog-txt');
    if (S.phase === 'play') { t.textContent = L(fmt(U.roundOf, { n: S.ci + 1 })) + ' · ' + L(fmt(U.taskOf, { i: Math.min(S.ii + 1, 3) })); }
    else if (S.phase === 'done') { t.textContent = L(U.recapT); }
    else { t.textContent = D.schema; }
  }

  /* ---------- flow: entry, context, help ---------- */
  async function flowStart() {
    S.phase = 'lang'; updateProg(); clearQR();
    await say(U.hello, { node: 'ENTRY_HELLO_OK' });
    return flowConsent();
  }
  async function flowConsent() {
    track('start');
    await say(U.c1, { node: 'CONSENT_INTRO_OK' });
    await say(U.c2);
    await say(U.c3, { cls: 'warn', node: 'CONSENT_PRIVACY_OK' });
    await say(U.c4);
    consentQR();
  }
  function consentQR() {
    setQR([
      { label: U.start, primary: true, fn: function () { return startRound(0); } },
      { label: U.how, fn: function () { return showHelp().then(consentQR); } }
    ], 'action');
  }
  async function showHelp(keep) {
    track('help');
    await say(U.helpT, { keep: keep, node: 'HELP_SHOW_OK' });
    await say(U.helpL, { keep: keep });
  }
  function helpCmd() { if (!BUSY) { run(function () { return showHelp(true); }); } }

  /* ---------- flow: rounds and tasks ---------- */
  function boldPair(head, rest) {
    return { en: '<strong>' + head.en + '</strong><br>' + rest.en, gu: '<strong>' + head.gu + '</strong><br>' + rest.gu };
  }
  async function startRound(ci) {
    S.ci = ci; S.ii = 0; S.set = (S.att[ci] % 2 === 0) ? 'A' : 'B'; S.att[ci]++; S.phase = 'play';
    S.res[ci] = {};
    cur = null;
    updateProg(); save();
    track('round_start', { round: ci + 1, set: S.set, attempt: S.att[ci] });
    var R = D.rounds[ci];
    var head = cat(fmt(U.roundOf, { n: ci + 1 }), P('·'), R.n);
    await say(boldPair(head, R.intro), { cls: 'round', node: 'R' + (ci + 1) + '_ROUND_ASK' });
    await askItem();
  }
  function node(stepId, out) { return 'R' + (S.ci + 1) + arenaOf(cur.item.a).c + '_' + stepId + '_' + out; }

  function buildSteps(ci, item) {
    if (ci === 0) {
      return [{ id: 'SOURCE', type: 'choice', q: D.q.source, opts: item.opts, ans: item.ans, clue: D.clue.source, ok: D.ok.source, why: item.why }];
    }
    if (ci === 1) {
      return [{ id: 'MATCH', type: 'tap', q: D.q.tap, ans: item.bad, n: item.lines.length, clue: D.clue.tap, ok: item.bad.length ? D.ok.tapBad : D.ok.tapNone, why: item.why }];
    }
    if (ci === 2) {
      var aiRight = item.ai === item.ans;
      return [
        { id: 'SUM', type: 'num', q: D.q.num, ansNum: item.ans, ai: item.ai, clue: D.clue.num, ok: aiRight ? D.ok.numSame : D.ok.numDiff, why: item.why },
        { id: 'ACT', type: 'choice', q: D.q.act, opts: aiRight ? D.actRight : D.actWrong, ans: aiRight ? 0 : 1, clue: D.clue.act, ok: aiRight ? D.ok.actKeep : D.ok.actReplace,
          why: aiRight ? P('Your own sum matched the AI number, so keep it.') : P('Your checked number replaces the AI number. Note the difference so the person who approves it can see it.') }
      ];
    }
    return [{ id: 'DECIDE', type: 'choice', q: D.q.decide, opts: D.decisions, ans: item.ans, clue: D.clue.decide, ok: D.ok.decide[item.ans], why: item.why }];
  }

  async function askItem() {
    var item = D.bank[S.ci][S.set][S.ii];
    cur = { item: item, steps: buildSteps(S.ci, item), si: 0, pts: [], tries: 0, hinted: false, live: false };
    updateProg(); save();
    track('item', { round: S.ci + 1, arena: item.a, set: S.set });
    await askStep(false);
  }
  function cardPair(force) {
    var item = cur.item, st = cur.steps[cur.si], ar = arenaOf(item.a), out = { cls: '' };
    var full = cur.si === 0 || force;
    ['en', 'gu'].forEach(function (l) {
      var h = '';
      if (full) {
        h += '<div class="chip"><img src="' + ar.icon + '" alt=""><span>' + ar.n[l] + ' · ' + U.taskOf[l].replace('{i}', S.ii + 1) + '</span></div>';
        if (S.ci === 0 || S.ci === 2) { h += '<p>' + item.sc[l] + '</p>'; }
        if (S.ci === 1) {
          h += '<div class="srcbox"><span class="cap2">' + U.srcWord[l] + ': ' + esc(item.srcName) + '</span><ul class="srcl">' +
            item.src.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>';
          h += '<div class="drfbox"><span class="cap2">' + U.draftWord[l] + ': ' + esc(item.title) + '</span><div class="lines" role="group" aria-label="' + U.draftWord[l] + '">' +
            item.lines.map(function (s, i) { return '<button type="button" class="ln" data-i="' + i + '" aria-pressed="false"><span class="n">' + (i + 1) + '</span><span class="t">' + esc(s) + '</span></button>'; }).join('') +
            '</div></div><p class="cap3">' + U.tapNote[l] + '</p>';
        }
        if (S.ci === 3) {
          h += '<ul class="rec">' + item.rec.map(function (r) { return '<li><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></li>'; }).join('') + '</ul>';
        }
      }
      h += '<p class="q">' + st.q[l] + '</p>';
      out[l] = h;
    });
    out.cls = full ? 'card' : '';
    return out;
  }
  async function askStep(force) {
    var st = cur.steps[cur.si];
    cur.tries = 0; cur.hinted = false; cur.live = false;
    [].forEach.call(chatEl.querySelectorAll('.ln'), function (b) { b.disabled = true; });   /* an older card can no longer be changed */
    var cp = cardPair(force);
    await say(cp, { cls: cp.cls, node: node(st.id, 'ASK') });
    cur.live = true;
    showInput();
  }
  function showInput() {
    var st = cur.steps[cur.si];
    if (st.type === 'tap') {
      setQR([
        { label: U.checkPicks, primary: true, keep: true, fn: function () { return submitTap(false); } },
        { label: U.allMatch, keep: true, fn: function () { return submitTap(true); } }
      ], 'action', true);
    } else if (st.type === 'num') {
      setQR([], 'num', true);
    } else {
      setQR(st.opts.map(function (o, i) { return { label: o, fn: function () { return answer(i); } }; }), 'choice', true);
    }
  }

  /* tap step: lines on the card */
  function lastLines() { var a = chatEl.querySelectorAll('.lines'); return a.length ? a[a.length - 1] : null; }
  function tapSel() {
    var box = lastLines(); if (!box) { return []; }
    return [].map.call(box.querySelectorAll('.ln.sel'), function (b) { return parseInt(b.getAttribute('data-i'), 10); });
  }
  function setTapSel(idx) {
    var box = lastLines(); if (!box) { return; }
    [].forEach.call(box.querySelectorAll('.ln'), function (b) {
      var on = idx.indexOf(parseInt(b.getAttribute('data-i'), 10)) >= 0;
      b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function markTap(kind) {
    var st = curStep(), box = lastLines();
    if (!st || st.type !== 'tap' || !box) { return; }
    [].forEach.call(box.querySelectorAll('.ln'), function (b) {
      var i = parseInt(b.getAttribute('data-i'), 10), bad = st.ans.indexOf(i) >= 0, sel = b.classList.contains('sel');
      if (bad) { b.classList.add('right'); }
      if (!bad && sel && kind === 'miss') { b.classList.add('wrong'); }
      b.disabled = true;
    });
  }
  chatEl.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.ln') : null;
    if (!b || b.disabled || BUSY || !questionLive()) { return; }
    var st = curStep(); if (!st || st.type !== 'tap' || b.closest('.lines') !== lastLines()) { return; }
    var on = !b.classList.contains('sel');
    b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    resetIdle();
  });
  async function submitTap(allMatch) {
    var st = curStep();
    var sel = tapSel().sort(function (a, b) { return a - b; });
    if (!allMatch && !sel.length) { return say(U.noPick, { keep: true, cls: 'warn', ms: 250 }); }
    var bad = st.ans.slice().sort(function (a, b) { return a - b; });
    var ok = allMatch ? bad.length === 0 : (sel.length === bad.length && sel.every(function (v, i) { return v === bad[i]; }));
    if (allMatch) { setTapSel([]); }
    clearQR();
    return judge(ok);
  }
  /* typed answer for a tap step: line numbers ("2" or "1 and 3") or "none" / "all match" */
  function handleTapText(t) {
    var st = curStep(); if (!st || st.type !== 'tap' || !questionLive()) { return null; }
    if (/\b(none|nothing|no line|all (lines )?(match|ok|fine|right|correct))\b/i.test(t)) { return submitTap(true); }
    var nums = (t.match(/\d+/g) || []).map(Number).filter(function (n) { return n >= 1 && n <= st.n; }).map(function (n) { return n - 1; });
    if (nums.length && /^[\d\s,andlinepsk.&+-]+$/i.test(t)) { setTapSel(uniq(nums)); return submitTap(false); }
    return null;
  }

  function revealPair(st) {
    var o = {};
    ['en', 'gu'].forEach(function (l) {
      var lead;
      if (st.type === 'tap') {
        lead = st.ans.length ? U.revTapSome[l] + '<b>' + st.ans.map(function (i) { return U.lineWord[l] + (i + 1); }).join(', ') + '</b>. ' : U.revTapNone[l];
      } else if (st.type === 'num') {
        lead = U.revNum[l] + '<b>' + st.ansNum + '</b>. ';
      } else {
        lead = U.miss[l] + '<b>' + esc(st.opts[st.ans][l]) + '</b>. ';
      }
      o[l] = lead + st.why[l];
    });
    return o;
  }
  /* one graded answer, for every step type */
  async function judge(ok, extra) {
    var st = cur.steps[cur.si];
    if (ok) {
      var first = cur.tries === 0 && !cur.hinted;
      cur.pts.push(first ? 1 : 0.5);
      track('answer', { node: node(st.id, 'OK'), outcome: first ? 'correct' : 'clue' });
      markTap('ok'); cur.live = false;
      await say(first ? st.ok : cat(st.ok, U.clueNote), { cls: 'ok', node: node(st.id, 'OK') });
      return afterStep(false);
    }
    cur.tries++;
    if (cur.tries < 2) {
      var again = cur.hinted;
      cur.hinted = true;
      track('answer', { node: node(st.id, 'CLUE'), outcome: 'partly' });
      if (st.type === 'tap') { setTapSel([]); }
      await say(again ? cat(U.notYet, U.lookAgain) : cat(U.notYet, extra || st.clue, U.tryOnce), { cls: 'clue', node: node(st.id, 'CLUE') });
      return showInput();
    }
    cur.pts.push(0);
    track('answer', { node: node(st.id, 'MISS'), outcome: 'incorrect' });
    markTap('miss'); cur.live = false;
    await say(revealPair(st), { cls: 'miss', node: node(st.id, 'MISS') });
    return afterStep(true);
  }
  function answer(i) { return judge(i === cur.steps[cur.si].ans); }
  function numAnswer(n) {
    var st = cur.steps[cur.si];
    var ok = Math.abs(n - st.ansNum) < 0.005;
    var sameAi = !ok && st.ai != null && st.ai !== st.ansNum && Math.abs(n - st.ai) < 0.005;
    clearQR();
    return judge(ok, sameAi ? U.sameAsAi : null);
  }
  async function afterStep(needNext) {
    cur.si++;
    if (cur.si < cur.steps.length) {
      if (needNext) { setQR([{ label: U.next, primary: true, fn: function () { return askStep(false); } }], 'action'); return; }
      return askStep(false);
    }
    return endItem();
  }

  /* hint, skip, repeat */
  function hintCmd() {
    if (!questionLive()) { return offTopic(); }
    var st = curStep();
    if (cur.hinted) { return say(U.hintOnce, { keep: true }); }
    cur.hinted = true;
    track('hint', { node: node(st.id, 'HINT') });
    return say(st.clue, { keep: true, cls: 'clue', node: node(st.id, 'HINT') });
  }
  function skipCmd() {
    if (!questionLive()) { return offTopic(); }
    track('skip_ask');
    var back = lastQR;
    cur.live = false;
    clearQR();
    return say(U.skipAsk, { node: 'SKIP_REASON_ASK' }).then(function () {
      var list = U.skipWhy.map(function (w, i) { return { label: w, fn: function () { return doSkip(i); } }; });
      list.push({ label: U.skipNo, ghost: true, fn: function () { lastQR = back; return restoreChoices(); } });
      setQR(list, 'action');
    });
  }
  function restoreChoices() { return say(U.here).then(function () { return askStep(true); }); }
  async function doSkip(reasonIdx) {
    var it = cur.item;
    S.skips.push({ round: S.ci + 1, arena: it.a, reason: reasonIdx });
    track('skip', { round: S.ci + 1, arena: it.a, reason: reasonIdx });
    setRes(S.ci, it.a, { st: 'skip', avg: 0 });
    cur.live = false;
    await say(U.skipDone, { node: node('TASK', 'SKIP') });
    return nextItem();
  }
  function repeatCmd() {
    if (!questionLive()) { return offTopic(); }
    return say(U.here, { keep: true }).then(function () { return askStep(true); });
  }

  /* result of one task */
  var RANK = { skip: 0, not: 1, partly: 2, secure: 3 };
  function setRes(ci, arena, rec) {
    var old = S.res[ci][arena];
    if (!old || RANK[rec.st] >= RANK[old.st]) { S.res[ci][arena] = rec; }
  }
  function pill(st) {
    var o = {};
    ['en', 'gu'].forEach(function (l) { o[l] = '<span class="pill ' + st + '">' + U.st[st][l] + '</span>'; });
    return o;
  }
  async function endItem() {
    var sum = cur.pts.reduce(function (a, b) { return a + b; }, 0), avg = sum / cur.steps.length;
    var st = avg >= 0.75 ? 'secure' : (avg > 0 ? 'partly' : 'not');
    setRes(S.ci, cur.item.a, { st: st, avg: Math.round(avg * 100) });
    save(); updateProg();
    track('item_done', { round: S.ci + 1, arena: cur.item.a, result: st, score: Math.round(avg * 100) });
    await say(U.itemEnd[st], { cls: 'res ' + st, node: node('TASK', st === 'secure' ? 'OK' : (st === 'partly' ? 'PARTLY' : 'MISS')) });
    setQR([{ label: U.next, primary: true, fn: nextItem }], 'action');
  }
  async function nextItem() {
    S.ii++;
    if (S.ii < 3) { return askItem(); }
    return endRound();
  }

  /* end of a round */
  function rowsPair(ci) {
    var o = {};
    ['en', 'gu'].forEach(function (l) {
      o[l] = '<ul class="rows">' + D.arenas.map(function (a) {
        var r = S.res[ci][a.k]; var st = r ? r.st : 'not';
        return '<li><span class="who"><img src="' + a.icon + '" alt="">' + a.n[l] + '</span>' + pill(st)[l] + '</li>';
      }).join('') + '</ul>';
    });
    return o;
  }
  async function endRound() {
    var ci = S.ci, k = secureCount(ci), pass = k >= 2;
    cur = null;
    save(); updateProg();
    track('round_done', { round: ci + 1, secure: k, pass: pass });
    var head = fmt(U.roundDone, { n: ci + 1, k: k });
    var rows = rowsPair(ci);
    await say({ en: '<strong>' + head.en + '</strong>' + rows.en, gu: '<strong>' + head.gu + '</strong>' + rows.gu }, { cls: 'card', node: 'R' + (ci + 1) + '_ROUND_' + (pass ? 'PASS' : 'MISS') });
    await say(pass ? U.roundPass : U.roundMiss, { cls: pass ? 'ok' : 'clue' });
    var list = [];
    function toNext() { return ci < 3 ? startRound(ci + 1) : recap(); }
    if (S.fromRecap) {
      if (!pass) { list.push({ label: U.tryNew, primary: true, fn: function () { return startRound(ci); } }); }
      list.push({ label: U.seeRecap, primary: pass, fn: recap });
    } else if (pass) {
      list.push({ label: ci < 3 ? U.nextRound : U.seeRecap, primary: true, fn: toNext });
    } else if (S.att[ci] === 1) {
      list.push({ label: U.tryNew, primary: true, fn: function () { track('retry', { round: ci + 1 }); return startRound(ci); } });
      list.push({ label: U.moveOn, fn: toNext });
    } else {
      list.push({ label: ci < 3 ? U.moveOn : U.seeRecap, primary: true, fn: toNext });
    }
    setQR(list, 'action');
  }

  /* ---------- recap and completion ---------- */
  function arenaSecure(k) { var n = 0; for (var i = 0; i < 4; i++) { if (S.res[i][k] && S.res[i][k].st === 'secure') { n++; } } return n; }
  /* both a qualitative round (1 or 2) and a quantitative round (3) must pass, plus every round and every arena */
  function mastery() {
    for (var i = 0; i < 4; i++) { if (!roundPass(i)) { return false; } }
    return D.arenas.every(function (a) { return arenaSecure(a.k) >= 2; });
  }
  async function recap() {
    S.phase = 'done'; S.fromRecap = false; cur = null; updateProg(); save();
    var met = mastery();
    track('complete', { mastery: met });
    var rounds = [0, 1, 2, 3].map(function (i) { return { i: i, pass: roundPass(i) }; });
    var rec = {};
    ['en', 'gu'].forEach(function (l) {
      var h = '<strong>' + U.recapT[l] + '</strong><ul class="rows">';
      rounds.forEach(function (r) {
        h += '<li><span class="who">' + fmt(U.roundOf, { n: r.i + 1 })[l] + ' · ' + D.rounds[r.i].n[l] + '</span><span class="pill ' + (r.pass ? 'secure' : 'not') + '">' + (r.pass ? U.passed[l] : U.notPassed[l]) + '</span></li>';
      });
      h += '</ul><p class="cap">' + U.byArena[l] + '</p><ul class="rows">';
      D.arenas.forEach(function (a) {
        h += '<li><span class="who"><img src="' + a.icon + '" alt="">' + a.n[l] + '</span><span class="num">' + arenaSecure(a.k) + ' / 4</span></li>';
      });
      h += '</ul><p class="meta">' + U.meta[l] + D.pc + '</p>';
      rec[l] = h;
    });
    await say(rec, { cls: 'card', node: 'RECAP_SUMMARY_OK' });
    await say(met ? U.met : cat(U.unmet, U.nextMoves), { cls: met ? 'ok' : 'clue', node: met ? 'END_MASTERY_MET' : 'END_MASTERY_NOTYET' });
    var list = [];
    rounds.forEach(function (r) {
      if (!r.pass) { list.push({ label: fmt(U.practise, { n: r.i + 1 }), primary: list.length === 0, fn: function () { S.fromRecap = true; track('retry', { round: r.i + 1, from: 'recap' }); return startRound(r.i); } }); }
    });
    list.push({ label: U.download, primary: list.length === 0, keep: true, fn: function () {
      downloadSummary();
      return say(P('Done. The file has no name and no private details.'), { keep: true, cls: 'ok' });
    } });
    list.push({ label: U.copy, keep: true, fn: function () { return copySummary(); } });
    list.push({ label: U.restartB, ghost: true, fn: function () { askRestart(); } });
    setQR(list, 'action');
  }

  function summaryText() {
    var out = [];
    out.push(L(U.fileHead) + ' · Deep Practice in Your Arena');
    out.push('Schema: ' + D.schema);
    out.push(L(U.meta) + D.pc);
    var d; try { d = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { d = new Date().toDateString(); }
    out.push(d);
    out.push('');
    out.push((mastery() ? L(U.met) : L(U.unmet)));
    out.push('');
    [0, 1, 2, 3].forEach(function (i) {
      out.push(L(fmt(U.roundOf, { n: i + 1 })) + ' · ' + L(D.rounds[i].n) + ': ' + (roundPass(i) ? L(U.passed) : L(U.notPassed)) + ' (' + secureCount(i) + ' / 3), ' + S.att[i] + ' attempt(s)');
      D.arenas.forEach(function (a) { var r = S.res[i][a.k]; out.push('   - ' + L(a.n) + ': ' + (r ? L(U.st[r.st]) : '-')); });
    });
    out.push('');
    out.push(L(U.byArena));
    D.arenas.forEach(function (a) { out.push('   - ' + L(a.n) + ': ' + arenaSecure(a.k) + ' / 4'); });
    if (S.skips.length) {
      out.push('');
      out.push('Skipped tasks:');
      S.skips.forEach(function (s) { out.push('   - ' + L(fmt(U.roundOf, { n: s.round })) + ', ' + L(arenaOf(s.arena).n) + ': ' + L(U.skipWhy[s.reason])); });
    }
    out.push('');
    out.push(L(U.fileNote));
    return out.join('\r\n');
  }
  function downloadSummary() {
    var blob = new Blob(['﻿' + summaryText()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'practice-bot-deep-practice-summary.txt';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 500);
    track('download');
  }
  async function copySummary() {
    var t = summaryText(), ok = false;
    try { await navigator.clipboard.writeText(t); ok = true; } catch (e) {
      try { var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta); } catch (x) { ok = false; }
    }
    track('copy', { ok: ok });
    await say(ok ? U.copied : P('Copy did not work. Use Download summary.'), { keep: true, cls: ok ? 'ok' : 'warn' });
  }

  /* ---------- restart, resume ---------- */
  function doRestart() {
    RUN++; wipe(); S = fresh('en'); LOG = []; cur = null; offCount = 0; clearQR(); setBusy(false);
    chatEl.innerHTML = ''; setLang();
    run(flowStart);
  }
  function askRestart() {
    if (BUSY) { return; }
    var back = lastQR || prevQR;
    var wasLive = !!(cur && cur.live);
    if (cur) { cur.live = false; }
    clearQR();
    run(function () {
      return say(P('Start over? Your progress in this tab will be cleared.'), { node: 'RESTART_CONFIRM_ASK' }).then(function () {
        setQR([{ label: U.restartB, primary: true, fn: doRestart }, { label: P('Keep going'), fn: function () {
          if (!back) { return; }
          if (cur && wasLive) { cur.live = true; }
          lastQR = back; QRB = back.list; MODE = back.kind; renderQR(); setPlaceholder(MODE); setBusy(false); resetIdle();
        } }], 'action');
      });
    });
  }
  function resumeFlow() {
    if (S.phase === 'lang') { return flowStart(); }
    if (S.phase === 'done') { return recap(); }
    if (cur) { return askStep(true); }
    return askItem();
  }
  async function flowResume(saved) {
    S = fresh('en'); S.phase = saved.phase; S.ci = saved.ci; S.ii = saved.ii; S.set = saved.set; S.att = saved.att; S.res = saved.res; S.skips = saved.skips || [];
    setLang();
    await say(U.back, { node: 'ENTRY_RESUME_ASK' });
    setQR([
      { label: U.cont, primary: true, fn: function () {
          if (S.phase === 'done') { return recap(); }
          S.phase = 'play'; updateProg();
          if (S.ii >= 3 && roundDone(S.ci)) { return endRound(); }   /* the round was finished before the tab closed */
          return say(boldPair(cat(fmt(U.roundOf, { n: S.ci + 1 }), P('·'), D.rounds[S.ci].n), D.rounds[S.ci].intro), { cls: 'round' }).then(askItem);
        } },
      { label: U.restartB, ghost: true, fn: doRestart }
    ], 'action');
  }

  /* ---------- typed input ---------- */
  function offTopic() {
    offCount++;
    track('off_topic', { n: offCount });
    return say(offCount >= 3 ? cat(U.off, P('Use the buttons below.')) : U.off, { keep: true, cls: 'warn', node: 'GUARD_OFFTOPIC_OK' });
  }
  function onText(raw) {
    var t = raw.replace(/\s+/g, ' ').trim();
    if (!t || BUSY) { return; }
    resetIdle();
    if (looksPrivate(t)) {
      meMsg(U.hidden);
      track('private_text');
      run(function () { return say(U.priv, { keep: true, cls: 'warn', node: 'GUARD_PRIVATE_WARN' }); });
      return;
    }
    addMsg({ who: 'me', en: esc(t), gu: esc(t) });
    run(function () { return handleText(t); });
  }
  function handleText(t) {
    var cs = cmdsOf(t);
    function is(k) { return cs.indexOf(k) >= 0; }
    /* a typed number in a sum task */
    if (MODE === 'num') {
      if (is('help')) { return showHelp(true); }
      if (is('restart')) { askRestart(); return Promise.resolve(); }
      if (is('hint')) { return hintCmd(); }
      if (is('skip')) { return skipCmd(); }
      if (is('repeat')) { return repeatCmd(); }
      var n = parseNum(t);
      if (n === null) { return say(U.notNum, { keep: true, cls: 'warn' }); }
      offCount = 0;
      return numAnswer(n);
    }
    var isTap = questionLive() && curStep() && curStep().type === 'tap';
    /* typed line numbers in a tap task */
    if (isTap && !is('help') && !is('restart') && !is('hint') && !is('skip') && !is('repeat')) {
      var tp = handleTapText(t);
      if (tp) { offCount = 0; return tp; }
    }
    var labels = QRB.map(function (q) { return q.label; });
    var li = (MODE === 'choice' || MODE === 'action') && !isTap ? letterIndex(t, QRB.length) : -1;
    if (li >= 0) { offCount = 0; return pressTyped(li); }
    var bo = (MODE === 'choice' || MODE === 'action') ? bestOpt(t, labels) : null;
    if (bo && bo.hits >= 2) { offCount = 0; return pressTyped(bo.i); }
    if (is('help')) { return showHelp(true); }
    if (is('restart')) { askRestart(); return Promise.resolve(); }
    if (MODE === 'action' && is('go')) {
      var p = QRB.filter(function (q) { return q.primary; })[0] || QRB[0];
      if (p && !isTap) { return pressTyped(QRB.indexOf(p)); }
    }
    if (is('hint')) { return hintCmd(); }
    if (is('skip')) { return skipCmd(); }
    if (is('repeat')) { return repeatCmd(); }
    if (bo) { offCount = 0; return pressTyped(bo.i); }
    return offTopic();
  }
  function pressTyped(i) {
    var it = QRB[i];
    if (!it) { return offTopic(); }
    var fn = it.fn;
    if (!it.keep) { clearQR(); }
    return fn();
  }

  /* ---------- wire up ---------- */
  formEl.addEventListener('submit', function (e) { e.preventDefault(); var v = inpEl.value; inpEl.value = ''; onText(v); });
  $('help-btn').addEventListener('click', helpCmd);
  $('restart-btn').addEventListener('click', askRestart);

  var saved = load();                 /* read before setLang, which saves */
  setLang();
  if (saved && (saved.phase === 'play' || saved.phase === 'done')) { run(function () { return flowResume(saved); }); }
  else { run(flowStart); }

  /* test hook: lets a script read state. Holds no typed text. */
  window.__bot = {
    state: function () { return JSON.parse(JSON.stringify({ S: S, mode: MODE, mastery: mastery() })); },
    step: function () { var st = curStep(); return st ? JSON.parse(JSON.stringify({ type: st.type, ans: st.ans, ansNum: st.ansNum, ai: st.ai, live: !!cur.live, round: S.ci + 1, arena: cur.item.a })) : null; }
  };
})();
