/* Username RNG, the game on the website (/rng, /usernamerng, /userrng). Plain JavaScript, no build step, no framework.
   The server rolls, checks you are signed in and saves everything. This page only asks (/api/rng), plays the animation
   and shows what the server says. Names are only ever put on the page as text, never as HTML. */
(function () {
  'use strict';
  var csrf = '', chain = Promise.resolve(), toastTimer = 0;
  var $ = function (id) { return document.getElementById(id); };
  var R = { seen: [], session: { n: 0, epic: 0, best: null }, lock: null, me: null, boost: false, sort: 'rare', find: '', filter: -1, lenNow: 6, luck: { every: 10, mult: 3 }, pity: { epic: 40, legendary: 250 }, tiers: [], labels: {}, inv: [], max: 500, stats: null, cfg: { unlock: 25, rules: [0, 1, 1, 1, 1, 1, 1, 1], hunt: [], keep: [], min: 0 }, shop: [], speedUntil: 0, auto: false, autoWait: false, run: { n: 0, kept: 0, sold: 0 }, act: '', hit: false, roll: null, phase: 'idle', shown: 0, timers: [], dom: null, busy: false };
  // phase: idle (press Roll) > waiting (asked the server) > length (length reel) > chars (one character at a time) > done (Keep or Leave)
  //        auto (Auto Roll is running: one quick roll after another, the server applies the Keep or Sell rules)
  var AUTO_KEEP_MS = 800, AUTO_SELL_MS = 300;
  var COLORS = ['#666666', '#888888', '#aaaaaa', '#cccccc', '#e6e6e6', '#ffffff', '#ffffff', '#ff8a1f'];
  var opt = { turbo: false, mute: false };
  try { opt.turbo = localStorage.rngTurbo === '1'; opt.mute = localStorage.rngMute === '1'; } catch (e) { /* private mode */ }
  // potions and the Quick Reels upgrade divide every wait; Turbo is the free switch on top
  function boostSpeed() { var m = R.me; if (!m || !m.fx) return 1; return (R.speedUntil > Date.now() ? m.fx.speed : 1) * (1 + 0.15 * (m.quick || 0)); }
  function speed(ms) { return Math.round(ms * (opt.turbo ? 0.35 : 1) / boostSpeed()); }
  // ---------- sound. Everything is made with Web Audio through one soft master bus with a little echo.
  // iPhones keep sound off until a tap has woken it, so wake() runs on every tap and key press, not only on the first:
  // the sound also goes back to sleep after a call, a lock screen or another app.
  var audio = null, bus = null;
  function engine() {
    var AC = window.AudioContext || window.webkitAudioContext; if (opt.mute || !AC) return null;
    if (!audio) {
      // tells an iPhone this is real playback, so the ring or silent switch does not mute the game
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older phones */ }
      audio = new AC();
      var comp = audio.createDynamicsCompressor(), echo = audio.createDelay(), back = audio.createGain(), soft = audio.createBiquadFilter(), wet = audio.createGain();
      bus = audio.createGain(); echo.delayTime.value = 0.09; back.gain.value = 0.1; soft.type = 'lowpass'; soft.frequency.value = 2600; wet.gain.value = 0.1;
      bus.connect(comp); bus.connect(echo); echo.connect(soft); soft.connect(back); back.connect(echo); soft.connect(wet); wet.connect(comp); comp.connect(audio.destination);
    }
    if (audio.state !== 'running') { var p = audio.resume(); if (p && p.catch) p.catch(function () {}); }
    return audio;
  }
  function wake() {
    var ctx = engine(); if (!ctx) return;
    var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
  }
  ['touchend', 'click', 'keydown'].forEach(function (name) { window.addEventListener(name, wake, true); });
  function tone(freq, dur, delay, type, vol) {
    var ctx = engine(); if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + (delay || 0);
    o.type = type || 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.min(0.4, (vol || 0.05) * 2.2), at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(bus); o.start(at); o.stop(at + dur + 0.02);
  }
  // a marimba like note: the note itself, a quiet octave and a very short sparkle on top
  function chime(freq, dur, delay, vol) {
    tone(freq, dur, delay, 'sine', vol); tone(freq * 2, dur * 0.5, delay, 'sine', vol * 0.3); tone(freq * 4, 0.05, delay, 'triangle', vol * 0.12);
  }
  // a dry little tap, like a fingernail on wood: a few milliseconds of filtered noise, no tune
  var grain = null;
  function tap(freq, delay, vol) {
    var ctx = engine(); if (!ctx) return;
    if (!grain) {
      grain = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.03), ctx.sampleRate);
      var d = grain.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    }
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = grain; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 3; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(bus); s.start(ctx.currentTime + (delay || 0));
  }
  var NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98]; // C major pentatonic, it cannot sound sour
  // while the reels spin: soft wooden ticks that slow down with them
  function rollSound(total) {
    var t0 = Date.now();
    (function tick() {
      var p = (Date.now() - t0) / total;
      if (R.phase !== 'chars' || p >= 0.95) return;
      tone(620 + p * 260, 0.045, 0, 'sine', 0.035); // a soft pop that rises a little as the reels slow
      later(tick, speed(95 + p * p * 230));
    })();
  }
  function fanfare(tier) {
    var count = Math.min(NOTES.length, 2 + tier);
    for (var i = 0; i < count; i++) chime(NOTES[i], 0.25, i * 0.05, 0.05);
    if (tier >= 3) [261.63, 329.63, 392].forEach(function (f) { tone(f, 0.55, count * 0.05, 'triangle', 0.025); });
    if (tier >= 4) [2093, 2637, 3136].forEach(function (f, i) { tone(f, 0.18, count * 0.05 + 0.06 + i * 0.06, 'sine', 0.016); });
  }
  // the Secret cutscene. Rewards earned by the roll are announced after it, so nothing talks over it.
  var SECRET_CODE = 'NEWSECRET_CUTSCENE';
  var APEX_CODES = { FLICK_CUTSCENE: 'flick', WAR_CUTSCENE: 'war', KELEX_CUTSCENE: 'kelex' };
  // which rolls get a cutscene of their own
  function hasShow(r) { return !!r && (r.tier === 6 || r.tier === 7); }
  // the sound context the flick music plays on, or null when muted
  function soundCtx() { return engine(); }
  function unlockVoice() { if (!opt.mute && window.rngFlick) window.rngFlick.unlock(); }
  function cutscene(name, preview, done) {
    var flick = name === 'flick', apex = name === 'war' || name === 'kelex';
    if (R.cine || !(flick ? window.rngFlick : apex ? window.rngApex : window.rngCine)) { if (done) done(); return; }
    R.cine = true;
    var o = { preview: preview, reduced: reduced(), done: function () {
      R.cine = false;
      if (R.news) { host.toast(R.news); R.news = ''; }
      if (done) done();
    } };
    if (flick) { o.ctx = soundCtx(); return window.rngFlick(o); }
    if (apex) { o.ctx = soundCtx(); return window.rngApex(name, o); }
    o.tone = tone;
    window.rngCine(name, o);
  }
  // the Easter eggs: type a code in the inventory search and press search. Only a show, nothing is rolled or saved.
  function secretCode() {
    var box = $('rng-find'), code = box.value.trim().toUpperCase();
    var apex = Object.prototype.hasOwnProperty.call(APEX_CODES, code) ? APEX_CODES[code] : '';
    if (code !== SECRET_CODE && !apex) return;
    box.value = ''; box.blur(); R.find = ''; renderSide();
    wake(); unlockVoice(); // the key press unlocks sound and speech on phones
    cutscene(apex || SYMBOLS.charAt(rand(SYMBOLS.length)), true);
  }

  // full screen confetti, more of it the rarer the name
  function confetti(tier) {
    if (reduced() || tier < 2) return;
    var cv = el('canvas', { class: 'rng-fx', 'aria-hidden': 'true' }), x = cv.getContext('2d'); if (!x) return;
    var w = cv.width = window.innerWidth, h = cv.height = window.innerHeight, bits = [], t0 = Date.now();
    for (var i = 0; i < [0, 0, 40, 80, 160, 260, 320, 380][tier]; i++) bits.push({ x: w / 2, y: h * 0.42, vx: (Math.random() - 0.5) * 18, vy: -Math.random() * 15 - 2, s: 4 + rand(7), c: i % 3 ? COLORS[tier] : COLORS[rand(7)] });
    document.body.appendChild(cv);
    (function frame() {
      var age = Date.now() - t0; if (age > 2200) return cv.remove();
      x.clearRect(0, 0, w, h); x.globalAlpha = Math.min(1, (2200 - age) / 600);
      bits.forEach(function (b) { b.x += b.vx; b.y += b.vy; b.vy += 0.38; b.vx *= 0.985; x.fillStyle = b.c; x.fillRect(b.x, b.y, b.s, b.s * 0.6); });
      requestAnimationFrame(frame);
    })();
  }
  function celebrate(tier) {
    fanfare(tier); confetti(tier);
    if (tier < 4 || reduced()) return;
    var b = el('div', { class: 'rng-banner t' + tier, 'aria-hidden': 'true' }, el('b', { text: tierName(tier) }));
    document.body.appendChild(b); setTimeout(function () { b.remove(); }, 1600);
    if (navigator.vibrate) navigator.vibrate([60, 40, 120]);
  }

  var SPIN = 'abcdefghijklmnopqrstuvwxyz0123456789';
  var SYMBOLS = '!?:;$#%&+=~^.-_';
  var LEN_REEL = [70, 70, 70, 80, 95, 120, 150, 200, 270]; // how long the box stays on each length while the length rolls
  var SHUFFLE_MS = 60, FIRST_LOCK_MS = 380, LOCK_MS = 300; // letters shuffle every 60ms, then lock one by one from the left

  function el(tag, attrs) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return n;
  }

  var plus = null;
  var host = {
    toast: function (text) {
      var t = $('rng-toast'); if (!t) return;
      var d = $('rng-dialog'), home = d && d.open ? d : document.body; // an open dialog covers the page, so the message goes inside it
      if (t.parentNode !== home) home.appendChild(t);
      t.textContent = text; t.classList.add('on');
      clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 3200);
    },
    modal: function (title, body) {
      var d = $('rng-dialog'), t = $('rng-toast'); if (t && t.parentNode === d) document.body.appendChild(t);
      d.textContent = '';
      d.appendChild(el('div', { class: 'rng-dialog-head' }, el('h2', { id: 'rng-dialog-title', text: title }), el('button', { class: 'rng-x', type: 'button', 'aria-label': 'Close', onclick: host.closeModal }, 'x')));
      d.appendChild(body);
      if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
    },
    closeModal: function () { var d = $('rng-dialog'), t = $('rng-toast'); if (t && t.parentNode === d) document.body.appendChild(t); if (d.close) d.close(); else d.removeAttribute('open'); },
    // one request at a time and in order, so a Leave always reaches the server before the next Roll
    send: function (msg) {
      chain = chain.then(function () { return post(msg); }).then(function (m) {
        if (!m) return;
        if (m.t === 'err') onErr(m); else onMsg(m);
      }).catch(function () { onErr({ msg: 'Connection problem. Try again.' }); });
      return true;
    },
  };

  function post(msg) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop ? setTimeout(function () { stop.abort(); }, 8000) : 0;
    return fetch('/api/rng', { method: 'POST', credentials: 'same-origin', signal: stop ? stop.signal : undefined, headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf }, body: JSON.stringify(msg) })
      .then(function (res) {
        clearTimeout(timer);
        if (res.status === 401) { stopAuto(); showSignIn(); return null; }
        return res.json().then(function (m) { if (m.t === 'err' && !m.msg) m.msg = m.error || 'Something went wrong.'; return m; });
      });
  }

  function active() { return !!(R.dom && R.dom.card); }
  function reduced() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  function tierName(i) { return (R.tiers[i] && R.tiers[i].name) || ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Secret', 'APEX'][i] || 'Common'; }
  function later(fn, ms) { R.timers.push(setTimeout(fn, ms)); }
  function clearTimers() { R.timers.forEach(clearTimeout); R.timers = []; (R.anims || []).forEach(function (a) { a.cancel(); }); R.anims = []; }
  function rand(n) { return Math.floor(Math.random() * n); }
  function since(t) { var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; }
  function rolls() { return (R.stats && R.stats.rolls) || 0; }
  function unlocked() { return rolls() >= R.cfg.unlock; }
  function row(a) { return { i: String(a[0]), n: String(a[1]), r: a[2] | 0, k: String(a[3] || ''), t: Number(a[4]) || 0, f: a[5] ? 1 : 0, m: a[6] | 0, o: a[7] ? 1 : 0, v: Number(a[8]) || 0 }; }

  // ---------- the stage: one name box. The length rolls (the box grows and shrinks), every letter shuffles, then they lock in from the left.
  // a username in its rarity's colors (Rare, Legendary and Mythic have a moving gradient, see rng.css)
  function gname(name, tier) { return el('span', { class: 'gn gn' + tier, text: name }); }
  function badge(tier) { return el('span', { class: 'rbadge' }, el('span', { text: tierName(tier) })); }
  function cell(txt, cls) { return el('span', { class: 'cell' + (cls ? ' ' + cls : ''), text: txt }); }
  function setCount(n) {
    var d = R.dom; if (!d || !d.nameBox) return;
    while (d.cells.length < n) { var c = cell('?', ''); d.nameBox.insertBefore(c, d.cursor || null); d.cells.push(c); }
    while (d.cells.length > n) d.nameBox.removeChild(d.cells.pop());
    d.nameBox.style.setProperty('--n', String(n - 1));
    n -= 1; if (d.pill) d.pill.lastChild.textContent = n + (n === 1 ? ' character' : ' characters');
  }
  function renderStage() {
    var d = R.dom; if (!d || !d.card) return;
    var ph = R.phase, r = R.roll, done = (ph === 'done' || ph === 'auto') && r;
    var lucky = !!(r && (r.lucky || r.boost || r.potion) && ph !== 'idle' && ph !== 'waiting');
    d.card.className = 'rng-card t' + (done ? r.tier : 0) + (done ? ' done' : '') + (lucky ? ' lucky' : '') + (boostSpeed() > 1 && ph !== 'idle' && ph !== 'done' ? ' fast' : '') + (done && r.m ? ' mutated' : '');
    d.card.textContent = '';
    if (lucky) d.card.appendChild(el('div', { class: 'rng-luck' }, el('span', { text: 'x' + (r.luck || 2) + ' luck' }), el('span', { text: r.boost ? 'Boost Roll' : !r.lucky ? 'Luck Potion' : r.luck >= 10 ? 'Jackpot Roll' : 'Lucky Roll' })));
    d.status = el('div', { class: 'rng-status' });
    d.nameBox = el('div', { class: 'rng-name ' + ph });
    d.pill = el('div', { class: 'rng-pill' + (ph === 'idle' || ph === 'waiting' || (ph === 'auto' && !r) ? ' dim' : '') }, el('i'), el('span', { text: '' }));
    d.kind = el('div', { class: 'rng-kind' });
    d.runEl = el('div', { class: 'rng-run' });
    d.cells = []; d.cursor = null;
    var fire = done && r.tier === 7 ? el('canvas', { class: 'rng-flame', 'aria-hidden': 'true' }) : null;
    if (fire) { d.card.className += ' apx-' + r.name; d.card.appendChild(fire); if (window.rngFlame) window.rngFlame(fire, r.name); }
    d.nameBox.appendChild(cell('@', 'at'));
    if (!done) { d.cursor = cell('_', 'cur'); d.nameBox.appendChild(d.cursor); }
    var n = (ph === 'chars' || done) ? r.len : 6;
    d.cells = [d.nameBox.firstChild]; setCount(n + 1);
    d.card.appendChild(d.status); d.card.appendChild(d.nameBox); d.card.appendChild(d.pill); d.card.appendChild(d.kind); d.card.appendChild(d.runEl);

    if (ph === 'auto' && !r) d.status.textContent = 'Auto rolling';
    else if (ph === 'idle') d.status.textContent = 'Ready';
    else if (ph === 'waiting') d.status.textContent = 'Rolling';
    else if (ph === 'chars') { d.status.textContent = 'Rolling';
    } else if (done) {
      for (var k = 0; k < r.len; k++) lockCell(k, false);
      d.status.appendChild(badge(r.tier));
      if (ph === 'auto') d.status.appendChild(el('span', { class: 'rtag ' + R.act, text: R.act === 'keep' ? (R.hit ? 'Hunt match, kept' : 'Kept') : 'Sold +' + (R.paid || 0) }));
      d.kind.textContent = '';
      d.kind.appendChild(window.rngTags.make(r.name, { tier: r.tier, m: r.m, original: r.fresh }));
      d.kind.appendChild(el('span', { class: 'rng-worth', text: (r.m ? window.rngTags.muts[r.m] + ' ' : '') + r.label + '. Worth ' + Number(r.worth || 0).toLocaleString() + '.' + (r.fresh ? ' Nobody has ever owned it: keep it to be its Original holder.' : '') }));
      d.nameBox.setAttribute('role', 'img'); d.nameBox.setAttribute('aria-label', r.name);
    }
    if (ph === 'auto' && r) d.runEl.textContent = 'This run: ' + R.run.n + ' rolls, ' + R.run.kept + ' kept, ' + R.run.sold + ' sold';
    if (ph === 'idle' && R.stats && R.stats.best) { d.kind.textContent = ''; d.kind.append('Your best: ', gname(R.stats.best.n, R.stats.best.r), ' (' + tierName(R.stats.best.r) + ')'); }
    if (ph === 'idle' || ph === 'waiting') for (var q = 0; q < d.cells.length; q++) d.cells[q].classList.add('dimmer');
    renderActions();
  }
  function lockCell(i, pop) {
    var c = R.dom && R.dom.cells && R.dom.cells[i + 1]; if (!c || !R.roll) return;
    c.className = 'cell lock' + (pop ? ' pop' : '');
    c.textContent = ''; c.appendChild(gname(R.roll.name.charAt(i), R.roll.tier)); c.style.setProperty('--i', String(i));
    if (pop) { chime(NOTES[i % NOTES.length], 0.16, 0, 0.075); tap(1400, 0, 0.35); }
  }
  function renderActions() {
    var d = R.dom; if (!d || !d.actions) return;
    var a = d.actions, ph = R.phase;
    if (ph === 'auto' && a.getAttribute('data-ph') === 'auto') return renderMeta(); // the Stop button must survive every roll, or taps get lost
    a.setAttribute('data-ph', ph); a.textContent = '';
    if (ph === 'auto') {
      a.appendChild(el('button', { class: 'btn lg', onclick: function () { stopAuto(); } }, 'Stop Auto Roll'));
    } else if (ph === 'done') {
      a.appendChild(el('button', { class: 'btn lg', disabled: R.busy, onclick: function () { R.again = true; keep(); } }, 'Keep and roll'));
      a.appendChild(el('button', { class: 'btn lg plain', disabled: R.busy, onclick: function () { leave(); doRoll(); } }, 'Sell and roll'));
      a.appendChild(el('button', { class: 'btn small plain', disabled: R.busy, onclick: keep }, 'Keep'));
      a.appendChild(el('button', { class: 'btn small plain', disabled: R.busy, onclick: leave }, 'Sell +' + Number((R.roll && R.roll.sell) || 0).toLocaleString()));
    } else if (ph === 'length' || ph === 'chars') {
      a.appendChild(el('button', { class: 'btn lg', onclick: skip }, 'Skip'));
    } else {
      a.appendChild(el('button', { class: 'btn lg', disabled: ph === 'waiting', onclick: doRoll }, ph === 'waiting' ? 'Rolling...' : 'Roll'));
    }
    renderMeta();
  }

  // the roll counter and the two Auto Roll buttons
  function renderMeta() {
    renderLevel(); renderChase(); renderGoals();
    var d = R.dom; if (!d || !d.count) return;
    var n = rolls(), need = R.cfg.unlock, ph = R.phase;
    d.count.textContent = '';
    d.count.appendChild(el('div', { class: 'rng-counts' }, el('span', { class: 'muted', text: 'Rolls' }), el('b', { class: 'mono', text: String(n) }),
      R.stats && R.stats.lucky ? el('span', { class: 'muted', text: 'Lucky ' + R.stats.lucky }) : null,
      R.stats && R.stats.sold ? el('span', { class: 'muted', text: 'Sold ' + R.stats.sold }) : null));
    // countdown to the next Lucky Roll: every 10th roll has x2 luck
    var every = R.luck.every, inCycle = n % every, until = every - inCycle, pips = el('div', { class: 'rng-pips' });
    for (var i = 0; i < every; i++) pips.appendChild(el('i', { class: (i < inCycle ? 'on' : '') + (i === every - 1 ? ' last' : '') }));
    d.count.appendChild(el('div', { class: 'rng-lucky' + (until === 1 ? ' soon' : '') }, pips,
      el('span', { class: 'muted', text: until === 1 ? 'Your next roll is a Lucky Roll (x' + R.luck.mult + ' luck)' : 'Lucky Roll in ' + until + ' rolls' })));
    var dry = (R.stats && R.stats.dry) || { e: 0, l: 0 };
    [['Epic', 'e', R.pity.epic, 3], ['Legendary', 'l', R.pity.legendary, 4]].forEach(function (p) {
      var have = dry[p[1]] || 0;
      d.count.appendChild(el('div', { class: 'rng-pity t' + p[3] }, el('span', { text: p[0] + ' guaranteed in ' + Math.max(1, p[2] - have) }),
        el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + Math.min(100, have / p[2] * 100) + '%' }))));
    });
    if (!unlocked()) {
      d.count.appendChild(el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + Math.min(100, Math.round(n / need * 100)) + '%' })));
      d.count.appendChild(el('span', { class: 'muted', text: (need - n) + ' more ' + (need - n === 1 ? 'roll' : 'rolls') + ' to unlock Auto Roll' }));
    }
    renderInfo();
    var sig = [R.auto, unlocked(), R.auto || ph === 'idle', !!R.cfg.seen, opt.turbo, opt.mute].join();
    if (d.autoRow.getAttribute('data-sig') === sig) return;
    d.autoRow.setAttribute('data-sig', sig);
    d.autoRow.textContent = '';
    d.autoRow.appendChild(el('button', { class: 'btn small ' + (R.auto ? '' : 'plain'), 'aria-pressed': String(R.auto), disabled: !unlocked() || (!R.auto && ph !== 'idle'), onclick: function () { if (R.auto) stopAuto(); else startAuto(); } }, R.auto ? 'Auto Roll: On' : 'Auto Roll'));
    d.autoRow.appendChild(el('button', { class: 'btn small plain', disabled: !R.auto && !R.cfg.seen, onclick: openSettings }, 'Auto Roll Settings'));
    [['turbo', 'Turbo', 'rngTurbo'], ['mute', opt.mute ? 'Sound off' : 'Sound on', 'rngMute']].forEach(function (o) {
      d.autoRow.appendChild(el('button', { class: 'btn small ' + ((o[0] === 'mute' ? !opt.mute : opt[o[0]]) ? '' : 'plain'), 'aria-pressed': String(o[0] === 'mute' ? !opt.mute : opt[o[0]]), onclick: function () { opt[o[0]] = !opt[o[0]]; try { localStorage[o[2]] = opt[o[0]] ? '1' : '0'; } catch (e) { /* fine */ } renderMeta(); if (o[0] === 'mute' && !opt.mute) { wake(); fanfare(2); } } }, o[1]));
    });
  }

  // ---------- what's new: opens once after an update, and from the button any time
  var NEWS_ID = '2.6.0';
  var NEWS = [
    ['APEX', 'A new top tier above Secret: war, kelex and flick, with flames and a cutscene each.'],
    ['ORIGINAL tag', 'A glowing purple tag for the first keeper of a Legendary, Mythic or Secret name.'],
    ['Fixes', 'Potions and buttons now work properly during Auto Roll.'],
        ['Username pages', 'Every name has a page at /rng/name with its value, first holder and owners.'],
    ['Mutations', 'Golden, Frozen, Toxic, Shadow, Rainbow and Galaxy multiply the value.'],
    ['Shards and shop', 'Roll and sell to buy speed, luck and mutation potions and upgrades.'],
    ['Trading and ranks', 'Offer names and Shards to other players and climb the global boards.'],
    ['Clear odds', 'The rarity is drawn from fixed odds, shown on the Odds tab. Secrets are now 1 in 50,000.'],
    ['Smarter Auto Roll', 'Always keep words, real names, numbers, letters, mixed, mutated and more.'],
  ];
  function showNews() {
    var body = el('div', { class: 'stack' });
    NEWS.forEach(function (n) { body.appendChild(el('div', { class: 'rng-news-item' }, el('b', { text: n[0] }), el('span', { class: 'soft', text: n[1] }))); });
    body.appendChild(el('button', { type: 'button', class: 'btn lg', onclick: host.closeModal }, 'Got it'));
    host.modal("What's new", body);
    try { localStorage.rngNews = NEWS_ID; } catch (e) { /* private mode */ }
  }
  function newsOnce() {
    var seen = '';
    try { seen = localStorage.rngNews || ''; } catch (e) { /* private mode */ }
    if (seen !== NEWS_ID) showNews();
  }

  // ---------- progress: level bar, boost switch, daily gift and goals
  function renderLevel() {
    var box = $('rng-level'), m = R.me; if (!box || !m) return;
    var pct = Math.min(100, Math.max(0, (m.xp - m.from) / (m.to - m.from) * 100));
    box.textContent = '';
    box.appendChild(el('div', { class: 'rng-level-head' }, el('b', { text: 'Level ' + m.level }), el('span', { class: 'muted', text: (m.to - m.xp).toLocaleString() + ' XP to level ' + (m.level + 1) })));
    box.appendChild(el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + pct + '%' })));
    var tools = el('div', { class: 'rng-level-tools' });
    if (!m.boosts) R.boost = false;
    tools.appendChild(el('button', { type: 'button', class: 'btn small ' + (R.boost ? '' : 'plain'), 'aria-pressed': String(R.boost), disabled: !m.boosts, onclick: toggleBoost },
      (R.boost ? 'Boost on' : 'Boost x' + m.boostLuck) + ' (' + m.boosts + ')'));
    if (m.daily) tools.appendChild(el('button', { type: 'button', class: 'btn small', onclick: function () { m.daily = false; renderLevel(); host.send({ t: 'rng_daily' }); } }, 'Claim ' + m.dailyBoosts + ' daily boosts'));
    box.appendChild(tools);
  }
  function toggleBoost() {
    if (!R.me || !R.me.boosts) return;
    R.boost = !R.boost; renderLevel();
  }
  // ---------- things to watch while rolling: bounty, boost meter, the live feed and falling stars
  function renderChase() {
    var box = $('rng-chase'), m = R.me; if (!box || !m || !m.bounty) return;
    box.textContent = '';
    box.appendChild(el('div', { class: 'rng-bounty' }, el('span', { class: 'muted', text: 'Bounty, +1 boost' }), el('b', { text: m.bounty })));
    box.appendChild(el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + (m.meter / m.every * 100) + '%' })));
    box.appendChild(el('span', { class: 'muted', text: 'Free boost in ' + (m.every - m.meter) + ' rolls' }));
  }
  // add one revealed roll to this visit's feed
  function note(roll) {
    var s = R.session; s.n++;
    if (roll.tier >= 3) s.epic++;
    if (!s.best || roll.tier > s.best.tier) s.best = roll;
    R.seen.unshift(roll); R.seen.length = Math.min(R.seen.length, 12);
    renderLive();
  }
  function renderLive() {
    var box = $('rng-live'); if (!box) return;
    box.textContent = '';
    var s = R.session; if (!s.n) return;
    box.appendChild(el('div', { class: 'rng-live-stats' },
      el('div', null, el('b', { text: String(s.n) }), el('span', { class: 'muted', text: 'This visit' })),
      el('div', null, el('b', { text: String(s.epic) }), el('span', { class: 'muted', text: 'Epic or better' })),
      el('div', null, el('b', { class: 'mono' }, gname(s.best.name, s.best.tier)), el('span', { class: 'muted', text: 'Best find' }))));
    var feed = el('div', { class: 'rng-names' });
    R.seen.forEach(function (r) { feed.appendChild(el('span', { class: 't' + r.tier }, gname(r.name, r.tier))); });
    box.appendChild(feed);
  }
  function dropStar(id) {
    if (!id || !active() || document.hidden) return;
    var star = el('button', { type: 'button', class: 'rng-star', 'aria-label': 'Catch the falling star for boosts' });
    star.style.left = (8 + rand(70)) + 'vw';
    function gone() { star.remove(); }
    star.addEventListener('click', function () { gone(); wake(); chime(NOTES[6], 0.2, 0, 0.09); chime(NOTES[8], 0.3, 0.07, 0.09); host.send({ t: 'rng_catch', id: id }); });
    document.body.appendChild(star);
    chime(NOTES[7], 0.25, 0, 0.05);
    setTimeout(gone, 9000);
  }
  // keep the screen on while Auto Roll runs, where the phone allows it
  function stayAwake(on) {
    if (!on) { if (R.lock) R.lock.release().catch(function () {}); R.lock = null; return; }
    if (!navigator.wakeLock || R.lock) return;
    navigator.wakeLock.request('screen').then(function (l) {
      if (!R.auto) return l.release().catch(function () {});
      R.lock = l; l.addEventListener('release', function () { if (R.lock === l) R.lock = null; });
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && R.auto) stayAwake(true); });

  function renderGoals() {
    var box = $('rng-quests'), m = R.me; if (!box || !m) return;
    box.textContent = '';
    m.quests.slice().sort(function (a, z) { return a[4] - z[4] || z[1] / z[2] - a[1] / a[2]; }).forEach(function (q) {
      box.appendChild(el('div', { class: 'rng-quest' + (q[4] ? ' done' : '') },
        el('b', { text: q[0] }), el('span', { class: 'muted', text: q[4] ? 'Done' : '+' + q[3] + (q[3] === 1 ? ' boost' : ' boosts') }),
        el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + (q[4] ? 100 : q[1] / q[2] * 100) + '%' })),
        el('span', { class: 'muted', text: (q[4] ? q[2] : q[1]).toLocaleString() + ' of ' + q[2].toLocaleString() })));
    });
  }
  // take the progress from a reply, and say what was just earned
  function progress(m) {
    if (!m.me) return;
    var before = R.me && R.me.level;
    R.me = m.me;
    R.speedUntil = m.me.fx && m.me.fx.speedLeft ? Date.now() + m.me.fx.speedLeft : 0;
    var wallet = $('rng-shards'); if (wallet) wallet.textContent = Number(m.me.shards || 0).toLocaleString() + ' Shards';
    if (plus && $('rng-app').getAttribute('data-tab') === 'shop') plus.shop();
    var news = (m.got || []).slice();
    if (before && m.me.level > before) news.unshift('Level ' + m.me.level + ': +1 boost');
    if (news.length && hasShow(m.roll)) R.news = news.length > 2 ? news[0] + ' and ' + (news.length - 1) + ' more rewards' : news.join('. ');
    else if (news.length) later(function () { host.toast(news.length > 2 ? news[0] + ' and ' + (news.length - 1) + ' more rewards' : news.join('. ')); }, m.t === 'rng_roll' ? 3200 : 0);
  }

  // ---------- Auto Roll. The server rolls and applies the rules, this only asks again and shows each result.
  function startAuto() {
    if (!unlocked() || R.phase !== 'idle') return;
    R.auto = true; R.cfg.seen = true; R.run = { n: 0, kept: 0, sold: 0 }; R.phase = 'auto'; R.roll = null; R.autoWait = false;
    var keeps = [];
    R.tiers.forEach(function (t, i) { if (R.cfg.rules[i]) keeps.push(t.name); });
    host.toast(keeps.length === R.tiers.length ? 'Auto Roll on. Keeping everything.' : 'Auto Roll on. Keeping ' + (keeps.join(', ') || 'no rarity') + ', plus your filters and hunts.');
    renderStage(); stayAwake(true); autoNext();
  }
  function stopAuto(why) {
    if (!R.auto) return;
    R.auto = false; R.autoWait = false; stayAwake(false); clearTimers(); R.phase = 'idle'; R.roll = null;
    if (why) host.toast(why);
    renderStage();
  }
  function autoNext() {
    if (!R.auto) return;
    if (!host.send({ t: 'rng_auto', boost: R.boost })) return stopAuto();
    R.autoWait = true;
    later(function () { if (R.autoWait) stopAuto('No answer from the server. Auto Roll stopped.'); }, 6000);
  }
  function gotAuto(m) {
    R.autoWait = false; clearTimers();
    progress(m);
    var st = R.stats; if (st) { st.dry = m.dry; st.rolls = (st.rolls || 0) + 1; st.counts[m.roll.tier] = (st.counts[m.roll.tier] || 0) + 1; if (m.roll.lucky) st.lucky = (st.lucky || 0) + 1; if (m.act === 'sell') st.sold = (st.sold || 0) + 1; if (!st.best || m.roll.tier >= st.best.r) st.best = { n: m.roll.name, r: m.roll.tier }; }
    if (m.act === 'keep' && m.item) { R.inv = R.inv.filter(function (x) { return x.i !== m.item[0]; }); R.inv.unshift(row(m.item)); renderSide(); }
    if (!R.auto) return refresh();
    R.roll = m.roll; R.act = m.act; R.hit = !!m.hunt; R.paid = m.paid;
    note(m.roll); dropStar(m.star);
    R.run.n++; if (m.act === 'keep') R.run.kept++; else R.run.sold++;
    if (hasShow(m.roll)) return cutscene(m.roll.name, false, function () { if (!R.auto) return; renderStage(); later(autoNext, speed(AUTO_KEEP_MS)); });
    renderStage();
    tap(2200, 0, 0.7); if (m.act === 'keep') tap(3100, 0.06, 0.55);
    if (m.act === 'keep' && (m.hunt || m.roll.tier >= 3)) celebrate(m.roll.tier);
    var c = R.dom && R.dom.card;
    if (c && m.act === 'keep' && (m.hunt || m.roll.tier >= 3)) { c.classList.add('flash'); later(function () { if (c) c.classList.remove('flash'); }, 900); }
    later(autoNext, Math.max(boostSpeed() > 1 ? 105 : 130, speed(m.act === 'keep' ? AUTO_KEEP_MS : AUTO_SELL_MS)) + (m.roll.tier >= 4 && m.act === 'keep' ? 1200 : 0));
  }

  function openSettings() {
    if (!R.auto && !R.cfg.seen) return;
    var rules = R.cfg.rules.slice(), hunt = R.cfg.hunt.slice(), keeps = (R.cfg.keep || []).slice();
    var body = el('div', { class: 'stack' });
    body.appendChild(el('p', { class: 'soft', text: 'Pick what Auto Roll does with each rarity. Selling just throws the name away. Names you hunt for are always kept.' }));
    var list = el('div', { class: 'rng-odds' });
    R.tiers.forEach(function (t, i) {
      var ctl;
      if (i >= 6) ctl = el('span', { class: 'muted', text: 'Always keep' });
      else ctl = segmentPick([{ v: 1, l: 'Keep' }, { v: 0, l: 'Sell' }], rules[i], function (v) { rules[i] = v; });
      list.appendChild(el('div', { class: 'rng-rule t' + i }, badge(i), ctl));
    });
    body.appendChild(list);
    body.appendChild(el('button', { type: 'button', class: 'btn small plain', onclick: function () {
      Array.prototype.forEach.call(list.querySelectorAll('.seg'), function (s) { s.lastChild.click(); });
    } }, 'Sell every rarity (keep only my filters)'));
    body.appendChild(el('div', { class: 'label', text: 'Always keep' }));
    var filters = el('div', { class: 'rng-filter' });
    [['words', 'Real words'], ['names', 'Real names'], ['numbers', 'Numbers only'], ['letters', 'Letters only'], ['mixed', 'Mixed'], ['patterns', 'Patterns'], ['short', '1 to 3 long'], ['mutated', 'Mutated'], ['originals', 'Never owned']].forEach(function (f) {
      var b = el('button', { type: 'button', class: 'rng-filter-chip', 'aria-pressed': String(keeps.indexOf(f[0]) >= 0), onclick: function () {
        var at = keeps.indexOf(f[0]); if (at < 0) keeps.push(f[0]); else keeps.splice(at, 1);
        b.setAttribute('aria-pressed', String(at < 0));
      } }, f[1]);
      filters.appendChild(b);
    });
    body.appendChild(filters);
    var min = el('input', { class: 'rng-input', type: 'number', min: '0', inputmode: 'numeric', placeholder: 'Keep anything worth at least...', 'aria-label': 'Keep anything worth at least', value: R.cfg.min || '' });
    body.appendChild(min);
    body.appendChild(el('div', { class: 'label', text: 'Hunt for names' }));
    body.appendChild(el('p', { class: 'muted', text: 'Type an exact name like level, or use * as a wildcard: ab* starts with ab, *7 ends with 7, *cat* has cat in it. Up to 25.' }));
    var chips = el('div', { class: 'rng-chips' });
    function drawChips() {
      chips.textContent = '';
      if (!hunt.length) chips.appendChild(el('span', { class: 'muted', text: 'No hunts yet.' }));
      hunt.forEach(function (h, i) {
        chips.appendChild(el('span', { class: 'rng-chip' }, el('b', { class: 'mono', text: h }), el('button', { 'aria-label': 'Remove ' + h, onclick: function () { hunt.splice(i, 1); drawChips(); } }, 'x')));
      });
    }
    var input = el('input', { class: 'rng-input mono', type: 'text', maxlength: '9', placeholder: 'name or ab*', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
    function add() {
      var v = input.value.trim().toLowerCase().replace(/\*+/g, '*');
      var symbol = v.length === 1 && SYMBOLS.indexOf(v) >= 0;
      if (v === '*' || !(symbol || /^[a-z0-9*]{1,9}$/.test(v))) return host.toast('Use letters, numbers and *, or one symbol on its own.');
      if (hunt.indexOf(v) >= 0) return host.toast('Already on the list.');
      if (hunt.length >= 25) return host.toast('The hunt list is full (25).');
      hunt.push(v); input.value = ''; drawChips();
    }
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } });
    body.appendChild(el('div', { class: 'row' }, input, el('button', { class: 'btn small', onclick: add }, 'Add')));
    body.appendChild(chips); drawChips();
    body.appendChild(el('button', { class: 'btn lg', onclick: function () { host.closeModal(); host.send({ t: 'rng_auto_set', rules: rules, hunt: hunt, keep: keeps, min: Number(min.value) || 0 }); } }, 'Save'));
    host.modal('Auto Roll Settings', body);
  }
  function segmentPick(opts, current, onPick) {
    var wrap = el('div', { class: 'seg' });
    opts.forEach(function (o) { wrap.appendChild(el('button', { 'aria-pressed': String(o.v === current), onclick: function () { onPick(o.v); Array.prototype.forEach.call(wrap.children, function (c, i) { c.setAttribute('aria-pressed', String(opts[i].v === o.v)); }); } }, o.l)); });
    return wrap;
  }

  // ---------- the animation. The server already decided everything, this only reveals it in order.
  function play() {
    clearTimers(); R.shown = 0; R.busy = false; R.phase = 'chars'; renderStage();
    var d = R.dom, r = R.roll;
    if (hasShow(r)) { d.status.textContent = 'Rolling'; return cutscene(r.name, false, function () { if (R.phase === 'chars' && R.roll === r) finish(false, true); }); }
    if (reduced() || !d.cells[0].animate) return finish(false);
    d.status.textContent = 'Rolling';
    // one reel per cell: cells[0] is the @ sign, so character i lives in cells[i + 1]
    var end = 0;
    for (var i = 0; i < r.len; i++) end = Math.max(end, reel(i, r));
    rollSound(end);
  }
  function reel(i, r) {
    var c = R.dom.cells[i + 1], last = i === r.len - 1, big = last && r.tier >= 3;
    var spins = 14 + i * 3 + (big ? 14 : 0), ms = speed(800 + i * 190 + (big ? 1300 : 0));
    var strip = el('span', { class: 'strip' });
    for (var k = 0; k <= spins + 1; k++) {
      var pool = r.tier === 6 ? SYMBOLS : SPIN;
      strip.appendChild(el('span', { text: k === spins ? r.name.charAt(i) : pool.charAt(rand(pool.length)) }));
    }
    c.textContent = ''; c.className = 'cell rolling'; c.appendChild(strip);
    var to = 'translate3d(0,' + (-spins / (spins + 2) * 100) + '%,0)';
    var anim = strip.animate([{ transform: 'translate3d(0,0,0)' }, { transform: to }], { duration: ms, easing: big ? 'cubic-bezier(.08,.6,.1,1.02)' : 'cubic-bezier(.15,.7,.2,1.04)', fill: 'forwards' });
    R.anims.push(anim);
    anim.onfinish = function () {
      if (R.phase !== 'chars') return;
      lockCell(i, true); R.shown++;
      if (R.shown === r.len) later(function () { finish(true); }, speed(220));
      else if (R.shown === r.len - 1 && r.tier >= 3) tease();
    };
    return ms;
  }
  // suspense while the last reel of a big roll slows down: the glow climbs one rarity at a time
  function tease() {
    var step = 0, card = R.dom.card;
    R.dom.status.textContent = 'Wait for it';
    (function climb() {
      if (R.phase !== 'chars' || step > Math.min(R.roll.tier, 5)) return;
      card.className = card.className.replace(/ t\d| tease/g, '') + ' tease t' + step;
      tone(220 * Math.pow(1.19, step), 0.22, 0, 'triangle', 0.05);
      step++; later(climb, speed(220));
    })();
  }
  function finish(animated, quiet) {
    clearTimers(); R.phase = 'done'; R.shown = R.roll.len; R.busy = false;
    note(R.roll);
    renderStage();
    if (!animated) return quiet ? undefined : fanfare(R.roll.tier);
    celebrate(R.roll.tier);
    var c = R.dom && R.dom.card;
    if (c && R.roll.tier >= 3) { c.classList.add('flash', 'shake'); later(function () { c.classList.remove('flash', 'shake'); }, 1000); }
  }
  function skip() { if (R.phase === 'length' || R.phase === 'chars') finish(false); }

  // ---------- buttons
  function doRoll() { if (R.phase !== 'idle') return; wake(); unlockVoice();
    if (host.send({ t: 'rng_roll', boost: R.boost })) { R.phase = 'waiting'; renderStage(); } }
  function keep() {
    if (R.phase !== 'done' || R.busy || !R.roll) return;
    R.busy = true; renderActions();
    if (!host.send({ t: 'rng_keep', id: R.roll.id })) { R.busy = false; renderActions(); }
  }
  function leave() {
    if (R.phase !== 'done' || R.busy || !R.roll) return;
    if (!host.send({ t: 'rng_leave', id: R.roll.id })) return;
    R.roll = null; R.phase = 'idle'; renderStage();
  }

  // ---------- the inventory panel and the odds, both always on the page
  function renderSide() { if (plus) plus.inventory(); }
  function copy(name) {
    if (!navigator.clipboard) return host.toast('Copy is not available in this browser.');
    navigator.clipboard.writeText(name).then(function () { host.toast('Copied ' + name); }, function () { host.toast('Could not copy.'); });
  }
  function renderInfo() {
    var line = $('rng-stats'), odds = $('rng-odds'); if (!odds) return;
    var st = R.stats || { rolls: 0, counts: [], best: null };
    line.textContent = 'Every ' + R.luck.every + 'th roll is a Lucky Roll with x' + R.luck.mult + ' luck and every 100th is a Jackpot Roll with x10. An Epic or better is guaranteed within ' + R.pity.epic + ' rolls, a Legendary or better within ' + R.pity.legendary + '. ' +
      'You have rolled ' + st.rolls + ' times, ' + (st.lucky || 0) + ' of them lucky' + (st.best ? ', and your rarest was ' : '.');
    if (st.best) line.append(gname(st.best.n, st.best.r), ' (' + tierName(st.best.r) + ').');
    odds.textContent = '';
    R.tiers.forEach(function (t, i) {
      odds.appendChild(el('div', { class: 'rng-odd t' + i }, badge(i), el('span', { class: 'cnt', text: 'rolled ' + (st.counts[i] || 0) }), el('p', { text: t.how + (R.odds ? ' About 1 in ' + R.odds[i].toLocaleString() + ' rolls.' : '') })));
    });
  }

  // ---------- the Index: every name you rolled, one rarity at a time, a page more whenever the end comes into view
  var ix = { tier: 0, next: null, busy: false, loaded: 0 };
  function drawTiers() {
    var box = $('rng-tiers'); box.textContent = '';
    R.tiers.forEach(function (t, i) {
      box.appendChild(el('button', { type: 'button', class: 't' + i, 'aria-pressed': String(ix.tier === i), onclick: function () { openIndex(i); } },
        el('span', { text: t.name }), el('b', { text: ((R.stats && R.stats.counts[i]) || 0).toLocaleString() })));
    });
  }
  function openIndex(tier) {
    ix = { tier: tier, next: null, busy: true, loaded: 0 };
    drawTiers(); $('rng-names').textContent = ''; $('rng-index-note').textContent = 'Loading';
    host.send({ t: 'rng_index', tier: tier });
  }
  function moreIndex() {
    if (ix.busy || ix.next === null) return;
    ix.busy = true; host.send({ t: 'rng_index', tier: ix.tier, before: ix.next });
  }
  function gotIndex(m) {
    if (m.tier !== ix.tier || (m.first && ix.loaded)) return;
    if (R.stats) { R.stats.counts[m.tier] = m.total; drawTiers(); }
    var bits = document.createDocumentFragment();
    m.items.forEach(function (n) { bits.appendChild(el('span', { class: 't' + m.tier }, gname(n, m.tier))); });
    $('rng-names').appendChild(bits);
    ix.loaded += m.items.length; ix.next = m.next; ix.busy = false;
    $('rng-index-note').textContent = !ix.loaded ? (m.total ? 'These rolls happened before the Index existed, so their names were not saved.' : 'You have not rolled this rarity yet.')
      : m.total.toLocaleString() + ' rolled, showing ' + ix.loaded.toLocaleString() + ' newest first';
    // still in view (a tall screen): the observer will not fire again by itself
    requestAnimationFrame(function () { var r = $('rng-more').getBoundingClientRect(); if (r.height + r.top > 0 && r.top < window.innerHeight + 300 && $('rng-app').getAttribute('data-tab') === 'index') moreIndex(); });
  }

  // ---------- messages from the server
  function refresh() { if (!active()) return; if (R.phase !== 'chars') renderStage(); renderSide(); }
  function gotState(m) {
    R.tiers = m.tiers || R.tiers; R.labels = m.labels || R.labels; R.max = m.max || R.max; R.stats = m.stats || R.stats; R.cfg = m.auto || R.cfg; R.luck = m.luck || R.luck; R.pity = m.pity || R.pity;
    R.inv = (m.inv || []).map(row); R.shop = m.shop || R.shop; R.odds = m.odds || R.odds;
    progress(m);
    if (m.pending) {
      // a roll is waiting (the page was closed mid roll, or this is a second window): show it as it is, no animation
      if (!R.roll || R.roll.id !== m.pending.id) { clearTimers(); R.roll = m.pending; R.phase = 'done'; R.shown = R.roll.len; R.busy = false; }
    } else if (R.phase === 'done') { R.roll = null; R.phase = 'idle'; R.busy = false; }
    refresh();
  }
  function onMsg(m) {
    switch (m.t) {
      case 'rng_state': return gotState(m);
      case 'rng_roll':
        R.roll = m.roll; if (R.stats) R.stats.dry = m.dry;
        dropStar(m.star);
        progress(m);
        var was = unlocked();
        if (R.stats) { R.stats.rolls = (R.stats.rolls || 0) + 1; R.stats.counts[m.roll.tier] = (R.stats.counts[m.roll.tier] || 0) + 1; if (m.roll.lucky) R.stats.lucky = (R.stats.lucky || 0) + 1; if (!R.stats.best || m.roll.tier >= R.stats.best.r) R.stats.best = { n: m.roll.name, r: m.roll.tier }; }
        if (!was && unlocked()) later(function () { host.toast('Auto Roll unlocked!'); }, 600);
        return play();
      case 'rng_auto': return gotAuto(m);
      case 'rng_auto_saved': R.cfg = m.auto; host.toast('Auto Roll settings saved.'); return null;
      case 'rng_kept':
        R.inv = R.inv.filter(function (x) { return x.i !== m.item[0]; }); R.inv.unshift(row(m.item));
        R.roll = null; R.phase = 'idle'; R.busy = false;
        host.toast('Saved to your inventory.');
        progress(m);
        refresh(); if (R.again) { R.again = false; doRoll(); }
        return null;
      case 'rng_index': return gotIndex(m);
      case 'rng_left': progress(m); return renderMeta();
      case 'rng_bought':
        R.max = m.max || R.max; progress(m); host.toast('Bought ' + m.name + '.'); renderSide(); return renderMeta();
      case 'rng_privacy':
        if (R.me) R.me.hidden = m.hidden; return host.toast(m.hidden ? 'You are hidden now.' : 'You are visible again.');
      case 'rng_board': case 'rng_players': case 'rng_peek': case 'rng_trades': if (m.me) progress(m); return plus.onMsg(m);
      case 'rng_fav':
        R.inv.forEach(function (x) { if (x.i === m.i) x.f = m.f; });
        return renderSide();
      case 'rng_cleared':
        R.inv = R.inv.filter(function (x) { return m.gone.indexOf(x.i) < 0; });
        progress(m); host.toast('Sold ' + m.gone.length + ' names for ' + Number(m.paid || 0).toLocaleString() + ' Shards.');
        return refresh();
      case 'rng_caught':
        progress(m); host.toast('Star caught: +' + m.amount + (m.amount === 1 ? ' boost' : ' boosts'));
        return renderMeta();
      case 'rng_daily':
        progress(m); host.toast('Daily boosts claimed.');
        return renderMeta();
      case 'rng_released':
        R.inv = R.inv.filter(function (x) { return x.i !== m.i; });
        progress(m); host.toast('Sold for ' + Number(m.paid || 0).toLocaleString() + ' Shards.');
        return refresh();
      default: return null;
    }
  }
  function onErr(m) {
    R.busy = false; R.again = false; ix.busy = false;
    if (R.auto) { R.autoWait = false; return stopAuto(m.msg || 'Auto Roll stopped.'); }
    host.toast(m.msg || 'Something went wrong.');
    if (R.phase === 'waiting') R.phase = 'idle';
    if (m.code === 'rng_pending' || m.code === 'rng_none') host.send({ t: 'rng_open' }); // the server knows better, ask what it has
    refresh();
  }

  // ---------- who is here, then the game
  function gate(children) {
    var g = $('rng-gate'); g.textContent = ''; g.hidden = false; $('rng-app').hidden = true; R.dom = null;
    children.forEach(function (c) { g.appendChild(c); });
  }
  function showSignIn() {
    gate([el('h2', { text: 'Sign in to play' }), el('p', { class: 'soft', text: 'Your rolls and inventory are saved to your account.' }),
      el('a', { class: 'btn lg', href: '/auth/login' }, 'Play')]);
  }
  function signOut() {
    stopAuto();
    fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' }).then(function () { location.reload(); }, function () { host.toast('Could not sign out. Try again.'); });
  }
  function start(me) {
    csrf = me.csrf;
    var who = [el('img', { src: me.user.avatar, alt: '', width: '32', height: '32' }), el('span', { text: me.user.name })];
    var out = el('button', { type: 'button', class: 'btn small ghost', onclick: signOut }, 'Sign out');
    var user = $('rng-user'); user.textContent = ''; who.concat([out]).forEach(function (c) { user.appendChild(c); });
    $('rng-gate').hidden = true; $('rng-app').hidden = false;
    R.dom = { card: $('rng-card'), actions: $('rng-actions'), count: $('rng-count'), autoRow: $('rng-auto') };
    R.dom.card.addEventListener('click', skip);
    var tabs = document.querySelectorAll('.rng-tabs button');
    Array.prototype.forEach.call(tabs, function (b) {
      b.addEventListener('click', function () {
        $('rng-app').setAttribute('data-tab', b.getAttribute('data-go'));
        Array.prototype.forEach.call(tabs, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        window.scrollTo(0, 0);
        if (b.getAttribute('data-go') === 'index') openIndex(ix.tier);
        if (plus) plus.open(b.getAttribute('data-go'));
      });
    });
    $('rng-find').addEventListener('input', function (e) { R.find = e.target.value.trim().toLowerCase(); renderSide(); });
    $('rng-find').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); secretCode(); } });
    $('rng-find').addEventListener('search', secretCode); // the search key on some phone keyboards
    $('rng-dialog').addEventListener('click', function (e) { if (e.target === e.currentTarget) host.closeModal(); }); // a tap outside closes it
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { if (e[0].isIntersecting && $('rng-app').getAttribute('data-tab') === 'index') moreIndex(); }, { rootMargin: '300px' }).observe($('rng-more'));
    plus = window.rngPlus({ R: R, el: el, host: host, $: $, row: row, copy: copy });
    renderStage(); renderSide();
    host.send({ t: 'rng_open' });
    $('rng-news').addEventListener('click', showNews);
    newsOnce();
  }

  // Space or Enter rolls (or skips), K keeps, L leaves
  document.addEventListener('keydown', function (e) {
    if (R.cine || !active() || $('rng-app').getAttribute('data-tab') !== 'play' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || $('rng-dialog').open) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return; // the focused control already does its own thing
      e.preventDefault();
      if (R.phase === 'idle') doRoll(); else skip();
    } else if (e.key === 'b' || e.key === 'B') toggleBoost();
    else if (e.key === 'k' || e.key === 'K') keep();
    else if (e.key === 'l' || e.key === 'L') leave();
  });

  fetch('/api/rng/me', { credentials: 'same-origin' }).then(function (res) {
    if (res.status === 401) return showSignIn();
    if (!res.ok) throw new Error('unavailable');
    return res.json().then(start);
  }).catch(function () { gate([el('h2', { text: 'The game is not available right now' }), el('p', { class: 'soft', text: 'Reload the page in a moment.' })]); });

  var tucked = false;
  window.addEventListener('scroll', function () {
    var y = window.scrollY, next = tucked ? y > 4 : y > 40;
    if (next !== tucked) { tucked = next; document.documentElement.classList.toggle('tucked', next); }
  }, { passive: true });
})();
