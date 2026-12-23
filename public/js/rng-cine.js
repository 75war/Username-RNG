/* The Secret cutscene for Username RNG. rngCine(symbol, { preview, tone, reduced, done }) plays it once, on top of everything.
   It only shows what it is given: nothing is rolled or saved here. Tap, Space or Escape skips to the reveal, then closes it. */
(function () {
  'use strict';
  var SYMBOLS = '!?:;$#%&+=~^.-_';
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function pick() { return SYMBOLS.charAt(Math.floor(Math.random() * SYMBOLS.length)); }

  window.rngCine = function (symbol, opt) {
    var timers = [], raf = 0, act = 'dark', since = Date.now(), closed = false, shown = false;
    var tone = opt.tone || function () {};
    var root = el('dialog', 'cine');
    root.setAttribute('aria-label', 'Secret cutscene');
    var canvas = el('canvas'), rays = el('div', 'cine-rays'), line = el('div', 'cine-line'), text = el('p', 'cine-text'),
      big = el('div', 'cine-symbol'), title = el('div', 'cine-title'), sub = el('p', 'cine-sub'), flash = el('div', 'cine-flash'),
      button = el('button', 'cine-btn', 'Skip');
    button.type = 'button';
    canvas.setAttribute('aria-hidden', 'true');
    [canvas, rays, line, big, title, sub, text, flash, button].forEach(function (n) { root.appendChild(n); });
    if (opt.preview) root.appendChild(el('span', 'cine-tag', 'Preview'));
    document.body.appendChild(root);
    if (root.showModal) root.showModal(); else root.setAttribute('open', '');

    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function stopTimers() { timers.forEach(clearTimeout); timers = []; }
    function scene(name) { act = name; since = Date.now(); root.setAttribute('data-act', name); }
    function say(words) { text.textContent = words; text.classList.remove('in'); void text.offsetWidth; text.classList.add('in'); }
    function buzz(p) { if (navigator.vibrate && !opt.reduced) navigator.vibrate(p); }
    function beat(v) { tone(55, 0.18, 0, 'sine', v); tone(48, 0.22, 0.2, 'sine', v * 0.8); buzz(30); }

    function reveal() {
      if (shown) return;
      shown = true; stopTimers(); scene('reveal');
      text.textContent = ''; big.textContent = symbol;
      title.textContent = '';
      'SECRET'.split('').forEach(function (c, i) { var s = el('span', '', c); s.style.animationDelay = (0.5 + i * 0.11) + 's'; title.appendChild(s); });
      sub.textContent = 'One symbol. About 1 in 50,000.';
      button.textContent = 'Continue';
      [131, 196, 262, 392, 523, 784].forEach(function (f, i) { tone(f, 2.2, i * 0.07, 'triangle', 0.05); });
      [1568, 2093, 2637, 3136].forEach(function (f, i) { tone(f, 0.5, 0.9 + i * 0.12, 'sine', 0.025); });
      buzz([90, 50, 90, 50, 220]);
    }
    function close() {
      if (closed) return;
      closed = true; stopTimers(); cancelAnimationFrame(raf);
      if (root.close) root.close();
      root.remove();
      if (opt.done) opt.done();
    }
    // a second tap right after skipping must not close the reveal before it was seen
    function advance() { if (!shown) reveal(); else if (Date.now() - since > 700) close(); }
    button.addEventListener('click', function (e) { e.stopPropagation(); advance(); });
    root.addEventListener('click', function () { if (!shown) advance(); });
    root.addEventListener('cancel', function (e) { e.preventDefault(); advance(); });

    // reduced motion: no flashing, shaking or flying, straight to the reveal
    if (opt.reduced) { root.classList.add('calm'); reveal(); button.focus(); return; }

    // particles: symbols that fall into the middle, then burst out and drift around the revealed one
    var x = canvas.getContext('2d'), ratio = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * ratio; canvas.height = H * ratio; x.scale(ratio, ratio);
    var far = Math.hypot(W, H) / 2, bits = [], last = '';
    for (var i = 0; i < 130; i++) bits.push({ a: Math.random() * 6.283, d: 40 + Math.random() * far, s: 10 + Math.random() * 18, c: pick(), v: 0.4 + Math.random() });
    function draw() {
      if (closed) return;
      raf = requestAnimationFrame(draw);
      x.clearRect(0, 0, W, H);
      if (act === 'dark') return;
      if (act !== last) {
        if (act === 'reveal') bits.forEach(function (b) { b.d = Math.random() * 30; b.burst = 6 + Math.random() * 16; });
        last = act;
      }
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
      var age = (Date.now() - since) / 1000;
      bits.forEach(function (b) {
        if (act === 'reveal') {
          b.d += b.burst; b.burst *= 0.94; b.a += 0.0025 * b.v;
          if (b.burst < 0.3) b.d += b.v * 0.25;
          if (b.d > far) b.d = 90;
        } else {
          var pull = act === 'gather' ? 1 + age : 6;
          b.d -= b.v * pull * 1.6; b.a += 0.006 * pull * b.v;
          if (b.d < 30) { b.d = far; b.c = pick(); }
        }
        x.globalAlpha = Math.min(0.85, 0.15 + b.d / far);
        x.font = '700 ' + Math.round(b.s) + 'px monospace';
        x.fillText(b.c, W / 2 + Math.cos(b.a) * b.d, H / 2 + Math.sin(b.a) * b.d);
      });
      x.globalAlpha = 1;
    }

    // act 1: black, a heartbeat. act 2: symbols gather. act 3: the glitch. act 4: one flash, then the reveal.
    scene('dark'); draw(); button.focus();
    at(500, function () { beat(0.12); say('Wait.'); });
    at(1500, function () { beat(0.16); say('That is not a name.'); });
    at(2700, function () { scene('gather'); say('Something is coming through'); beat(0.18); });
    [3400, 4000, 4500, 4900].forEach(function (ms) { at(ms, function () { beat(0.2); }); });
    for (var k = 0; k < 14; k++) at(2900 + k * 170, (function (n) { return function () { tone(110 * Math.pow(1.11, n), 0.16, 0, 'sawtooth', 0.018); }; })(k));
    at(5200, function () {
      scene('glitch'); say('');
      var spins = 0;
      (function spin() {
        if (shown || closed) return;
        big.textContent = pick(); tone(300 + Math.random() * 900, 0.05, 0, 'square', 0.02);
        spins++; at(Math.min(260, 55 + spins * spins * 0.6), spin);
      })();
    });
    at(7600, function () { scene('void'); big.textContent = ''; });
    at(8300, function () { flash.classList.add('go'); tone(40, 1.2, 0, 'sine', 0.25); reveal(); });
  };
})();
