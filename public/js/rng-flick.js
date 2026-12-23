/* The "flick" cutscene for Username RNG. rngFlick({ preview, ctx, voice, reduced, done }) plays it once, on top of everything.
   Music is made live with Web Audio and the voice is the phone's own speech engine, so there are no sound files to host.
   ctx is null when sound is muted: the subtitles still play. Tap Skip, Space or Escape to jump to the reveal. */
(function () {
  'use strict';
  // [scene, subtitle and voice line, shortest time on screen in ms]
  var LINES = [
    ['void', 'Somewhere in the dark, a name was waiting.', 3400],
    ['eye', 'Billions of rolls. Nobody ever saw it.', 3400],
    ['storm', 'It guards the servers while you sleep.', 3200],
    ['storm', 'It never blinks. It never folds.', 3000],
    ['charge', 'Say its name.', 2600],
  ];
  var LAST = 'Flick. Yo, you found me.';

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }

  // the voice. Phones only let a page speak after it has spoken once from a tap or key press, so the game calls rngFlick.unlock() there.
  var unlocked = false;
  function unlock() {
    var s = window.speechSynthesis;
    if (unlocked || !s) return;
    unlocked = true;
    var u = new SpeechSynthesisUtterance(' '); u.volume = 0; s.speak(u);
  }
  function deepVoice() {
    var all = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
    var en = all.filter(function (v) { return /^en/i.test(v.lang); });
    var liked = [/uk english male/i, /daniel/i, /arthur/i, /aaron/i, /fred/i, /alex/i, /\bmale\b/i];
    for (var i = 0; i < liked.length; i++) for (var j = 0; j < en.length; j++) if (liked[i].test(en[j].name)) return en[j];
    return en[0] || null;
  }

  // the score: a low drone, war drums and a string pad that grow with each scene, then one big hit and a theme
  function music(ctx) {
    var out = ctx.createGain(), live = [], loop = 0, step = 0, level = 0;
    out.gain.value = 0.9; out.connect(ctx.destination);
    var noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), data = noise.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    function note(type, freq, at, dur, vol, o) {
      o = o || {};
      var osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), t = ctx.currentTime + at;
      osc.type = type; osc.frequency.setValueAtTime(freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      if (o.detune) osc.detune.value = o.detune;
      f.type = 'lowpass'; f.frequency.value = o.cut || 4000;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (o.attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(f); f.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.05);
      live.push(osc);
    }
    function hiss(at, dur, vol, from, to) {
      var s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter(), t = ctx.currentTime + at;
      s.buffer = noise; s.loop = true; f.type = 'bandpass';
      f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + (to > from ? dur * 0.95 : 0.02));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
      live.push(s);
    }
    function drum(at, vol) { note('sine', 130, at, 0.55, vol, { to: 36 }); hiss(at, 0.12, vol * 0.25, 900, 200); }
    var CHORDS = [[110, 130.8, 164.8], [87.3, 110, 130.8], [73.4, 87.3, 110], [82.4, 103.8, 123.5]]; // Am F Dm E
    function bar() {
      var chord = CHORDS[step % 4];
      [-9, 9].forEach(function (d) { note('sawtooth', 55, 0, 2.6, 0.06, { detune: d, cut: 220 + level * 160, attack: 0.6 }); });
      if (level >= 1) chord.forEach(function (f) { note('sawtooth', f * 2, 0, 2.6, 0.022 + level * 0.005, { cut: 700 + level * 350, attack: 0.9, detune: 6 }); });
      drum(0, 0.22); drum(0.28, 0.14);
      if (level >= 2) { drum(1.2, 0.26); drum(1.8, 0.18); drum(2.1, 0.2); }
      if (level >= 3) for (var i = 0; i < 16; i++) note('square', chord[i % 3] * 4, i * 0.15, 0.13, 0.014, { cut: 1600 });
      step++;
    }
    function stop() {
      clearInterval(loop); loop = 0;
      var t = ctx.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0.0001, t, 0.08);
      setTimeout(function () { live.forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } }); out.disconnect(); }, 400);
    }
    return {
      start: function () { bar(); loop = setInterval(bar, 2400); },
      level: function (n) { if (n === level) return; level = n; if (n === 3) hiss(0, 2.4, 0.16, 200, 6000); },
      slam: function (i) { drum(0, 0.35); note('square', [220, 261.6, 329.6, 415.3, 440][i], 0, 0.35, 0.05, { cut: 1400 }); },
      drop: function () {
        clearInterval(loop); loop = 0;
        note('sine', 90, 0, 2.8, 0.5, { to: 30 }); hiss(0, 1.8, 0.3, 5000, 120);
        [55, 110, 164.8, 220, 261.6, 329.6].forEach(function (f) { note('sawtooth', f, 0.02, 5.5, 0.04, { cut: 1500, attack: 0.05, detune: 7 }); });
        [440, 523.3, 659.3, 880, 830.6, 659.3, 880].forEach(function (f, i) { note('triangle', f, 0.5 + i * 0.32, i === 6 ? 3 : 0.5, 0.09); });
        [0.9, 1.54, 2.18].forEach(function (t) { drum(t, 0.3); });
      },
      stop: stop,
    };
  }

  window.rngFlick = function (opt) {
    var timers = [], raf = 0, act = 'void', closed = false, shown = false, shownAt = 0, turn = 0;
    var speech = opt.ctx && opt.voice !== false ? window.speechSynthesis : null;
    var score = opt.ctx ? music(opt.ctx) : null;
    var root = el('dialog', 'flk');
    root.setAttribute('aria-label', 'flick cutscene');
    var canvas = el('canvas'), rays = el('div', 'flk-rays'), slit = el('div', 'flk-slit'), rings = el('div', 'flk-rings'),
      mark = el('img', 'flk-mark'), name = el('div', 'flk-name'), flash = el('div', 'flk-flash'), subs = el('p', 'flk-subs'), button = el('button', 'flk-btn', 'Skip');
    button.type = 'button'; mark.src = '/img/mark-red.png'; mark.alt = '';
    canvas.setAttribute('aria-hidden', 'true'); subs.setAttribute('aria-live', 'polite');
    for (var i = 0; i < 3; i++) rings.appendChild(el('i'));
    [canvas, rays, slit, rings, mark, name, el('div', 'flk-bar top'), el('div', 'flk-bar bottom'), subs, flash, button].forEach(function (n) { root.appendChild(n); });
    if (opt.preview || !opt.ctx) root.appendChild(el('span', 'flk-tag', [opt.preview ? 'Preview' : '', opt.ctx ? '' : 'Sound off'].filter(Boolean).join(', ')));
    document.body.appendChild(root);
    if (root.showModal) root.showModal(); else root.setAttribute('open', '');

    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function stopTimers() { timers.forEach(clearTimeout); timers = []; }
    function scene(s) { act = s; root.setAttribute('data-act', s); if (score && s !== 'reveal') score.level({ void: 0, eye: 1, storm: 2, charge: 3 }[s]); }

    // show a subtitle and say it. next runs once the shortest time has passed and the voice is done (or clearly stuck).
    function line(words, min, next) {
      var mine = ++turn, spoken = !speech, waited = false, moved = false;
      subs.textContent = words; subs.classList.remove('in'); void subs.offsetWidth; subs.classList.add('in');
      function go() { if (moved || mine !== turn || !waited || !spoken || closed) return; moved = true; if (next) next(); }
      if (speech) {
        var u = new SpeechSynthesisUtterance(words), v = deepVoice();
        if (v) u.voice = v;
        u.lang = 'en-US'; u.pitch = 0.5; u.rate = 0.86; u.volume = 1;
        u.onend = u.onerror = function () { spoken = true; go(); };
        speech.cancel(); speech.speak(u);
      }
      at(min, function () { waited = true; go(); });
      at(min + 3500, function () { waited = spoken = true; go(); });
    }

    function slam() {
      'flick'.split('').forEach(function (c, k) {
        at(500 + k * 330, function () {
          if (shown) return;
          name.appendChild(el('span', '', c)); if (score) score.slam(k);
          root.classList.remove('shake'); void root.offsetWidth; root.classList.add('shake');
          if (navigator.vibrate && !opt.reduced) navigator.vibrate(35);
        });
      });
    }
    function play(k) {
      if (k === LINES.length) return reveal();
      var l = LINES[k];
      scene(l[0]);
      if (l[0] === 'charge') slam();
      line(l[1], l[2], function () { play(k + 1); });
    }
    function reveal() {
      if (shown) return;
      shown = true; shownAt = Date.now(); stopTimers(); if (speech) speech.cancel();
      scene('reveal'); root.classList.remove('shake');
      name.textContent = 'flick';
      if (!opt.reduced) flash.classList.add('go');
      if (score) score.drop();
      line(LAST, 1200);
      button.textContent = 'Continue';
      if (navigator.vibrate && !opt.reduced) navigator.vibrate([120, 60, 120, 60, 300]);
    }
    function close() {
      if (closed) return;
      closed = true; stopTimers(); cancelAnimationFrame(raf);
      if (speech) speech.cancel();
      if (score) score.stop();
      if (root.close) root.close();
      root.remove();
      if (opt.done) opt.done();
    }
    // a second tap right after skipping must not close the reveal before it was seen
    function advance() { if (!shown) reveal(); else if (Date.now() - shownAt > 700) close(); }
    button.addEventListener('click', advance);
    root.addEventListener('cancel', function (e) { e.preventDefault(); advance(); });

    if (score) score.start();
    button.focus();
    if (opt.reduced) { root.classList.add('calm'); reveal(); return; }

    // embers that rise all the way through, and red lightning while the storm runs
    var x = canvas.getContext('2d'), ratio = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight, frame = 0, bolts = [];
    canvas.width = W * ratio; canvas.height = H * ratio; x.scale(ratio, ratio);
    var embers = [];
    for (var n = 0; n < 110; n++) embers.push({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 2.4, v: 0.3 + Math.random() * 1.2, p: Math.random() * 6 });
    function bolt() {
      var px = Math.random() * W, py = 0, path = [[px, py]];
      while (py < H * (0.35 + Math.random() * 0.45)) { px += (Math.random() - 0.5) * 70; py += 18 + Math.random() * 34; path.push([px, py]); }
      return { path: path, life: 1 };
    }
    function draw() {
      if (closed) return;
      raf = requestAnimationFrame(draw); frame++;
      x.clearRect(0, 0, W, H);
      var speed = { void: 1, eye: 1.4, storm: 3, charge: 5, reveal: 1.8 }[act];
      embers.forEach(function (e) {
        e.y -= e.v * speed; e.x += Math.sin((frame / 40) + e.p) * 0.5;
        if (e.y < -5) { e.y = H + 5; e.x = Math.random() * W; }
        x.fillStyle = 'rgba(255,' + Math.round(30 + e.r * 25) + ',40,' + (0.25 + e.r / 4) + ')';
        x.beginPath(); x.arc(e.x, e.y, e.r, 0, 6.283); x.fill();
      });
      if ((act === 'storm' && frame % 34 === 0) || (act === 'charge' && frame % 22 === 0)) bolts.push(bolt());
      bolts = bolts.filter(function (b) { return b.life > 0; });
      bolts.forEach(function (b) {
        x.strokeStyle = 'rgba(255,40,60,' + b.life + ')'; x.lineWidth = 2.5 * b.life; x.shadowColor = '#ff0022'; x.shadowBlur = 18;
        x.beginPath(); b.path.forEach(function (p, k) { if (k) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); x.stroke();
        x.shadowBlur = 0; b.life -= 0.045;
      });
    }
    draw(); play(0);
  };
  window.rngFlick.unlock = unlock;
  if (window.speechSynthesis) window.speechSynthesis.getVoices(); // some browsers only load the voice list after the first ask
})();
