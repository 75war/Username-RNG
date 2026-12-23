/* APEX effects for Username RNG.
   rngFlame(canvas, name) burns behind an APEX card until the canvas leaves the page.
   rngApex('war' | 'kelex', { preview, ctx, reduced, done }) plays that name's cutscene once. flick has its own in rng-flick.js.
   Sound is made live with Web Audio; ctx is null when muted. Nothing is rolled or saved here. */
(function () {
  'use strict';
  var FIRE = { war: ['255,209,102', '255,106,0', '190,30,0'], kelex: ['184,244,255', '47,139,255', '110,40,220'], flick: ['255,179,188', '255,31,61', '130,0,24'] };
  var calm = function () { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); };

  // soft round sprites, drawn once and reused, so the fire stays cheap on phones
  function sprites(colors) {
    return colors.map(function (rgb) {
      var c = document.createElement('canvas'); c.width = c.height = 64;
      var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(' + rgb + ',.9)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      return c;
    });
  }
  function fire(x, list, img, W, H, power) {
    var want = Math.min(150, Math.round(W / 6 * power));
    for (var n = 0; n < 5 && list.length < want; n++) list.push({ x: Math.random() * W, y: H + 14, vx: (Math.random() - 0.5) * 0.7, vy: 1 + Math.random() * 2.2 * power, s: 24 + Math.random() * 46, life: 1, d: 0.009 + Math.random() * 0.016 });
    x.globalCompositeOperation = 'lighter';
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.x += p.vx + Math.sin(p.y / 22) * 0.5; p.y -= p.vy; p.life -= p.d;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      var size = p.s * (0.35 + p.life * 0.65);
      x.globalAlpha = p.life * 0.6;
      x.drawImage(img[p.life > 0.7 ? 0 : p.life > 0.35 ? 1 : 2], p.x - size / 2, p.y - size * 0.8, size, size * 1.6);
    }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }

  window.rngFlame = function (cv, name) {
    if (calm()) return;
    var x = cv.getContext('2d'); if (!x) return;
    var img = sprites(FIRE[name] || FIRE.war), list = [];
    (function frame() {
      if (!cv.isConnected) return;
      requestAnimationFrame(frame);
      var W = cv.clientWidth, H = cv.clientHeight;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      x.clearRect(0, 0, W, H);
      fire(x, list, img, W, H, 1);
    })();
  };

  // [scene, subtitle, how long in ms]
  var SHOWS = {
    war: {
      lines: [['ash', 'The field went quiet.', 2600], ['march', 'Then the drums started.', 3000], ['clash', 'Two blades. One winner.', 2800], ['siege', 'The sky is falling.', 2800]],
      last: 'Three letters. It ends everything.',
    },
    kelex: {
      lines: [['ash', 'A signal from very far away.', 2600], ['march', 'Space begins to fold.', 3000], ['clash', 'The shards remember a shape.', 2800], ['siege', 'It is assembling itself.', 2800]],
      last: 'Kelex has arrived.',
    },
  };

  function music(ctx, name) {
    var out = ctx.createGain(), nodes = [];
    out.gain.value = 0.8; out.connect(ctx.destination);
    function note(type, freq, at, dur, vol, to) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.08, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); nodes.push(o);
    }
    var war = name === 'war';
    return {
      scene: function (k) {
        if (war) {
          // war drums that get faster, then horns
          var gap = [0.9, 0.45, 0.3, 0.18][k];
          for (var t = 0; t < 2.6; t += gap) note('sine', 140, t, 0.3, 0.3 + k * 0.05, 38);
          if (k > 0) [98, 146.8].forEach(function (f) { note('sawtooth', f * (k === 3 ? 1.5 : 1), 0.1, 2.4, 0.035); });
          if (k === 2) [0.5, 1.4].forEach(function (at) { note('square', 2400, at, 0.25, 0.05, 500); });
        } else {
          // glassy arpeggio that climbs over a low hum
          var scale = [220, 277.2, 329.6, 415.3, 554.4, 659.3, 830.6, 1108.7];
          note('sine', 55 + k * 8, 0, 2.8, 0.2);
          for (var i = 0; i < 4 + k * 4; i++) note('triangle', scale[(i + k) % 8] * (k > 1 ? 2 : 1), i * (2.4 / (4 + k * 4)), 0.5, 0.05);
        }
      },
      drop: function () {
        note('sine', war ? 100 : 70, 0, 2.6, 0.5, 28);
        (war ? [73.4, 110, 146.8, 220, 293.7] : [138.6, 207.7, 277.2, 415.3, 554.4, 830.6]).forEach(function (f, i) { note(war ? 'sawtooth' : 'triangle', f, i * (war ? 0.02 : 0.1), 4, war ? 0.045 : 0.06); });
      },
      stop: function () {
        out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08);
        setTimeout(function () { nodes.forEach(function (n) { try { n.stop(); } catch (e) { /* done already */ } }); out.disconnect(); }, 400);
      },
    };
  }

  window.rngApex = function (name, opt) {
    var show = SHOWS[name] || SHOWS.war, war = name !== 'kelex';
    var timers = [], raf = 0, act = 'ash', since = Date.now(), shown = false, shownAt = 0, closed = false;
    var score = opt.ctx ? music(opt.ctx, name) : null;
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
    var root = el('dialog', 'apx apx-' + name), canvas = el('canvas'), word = el('div', 'apx-word'), title = el('div', 'apx-title', 'APEX'),
      subs = el('p', 'apx-subs'), flash = el('div', 'apx-flash'), button = el('button', 'apx-btn', 'Skip');
    root.setAttribute('aria-label', name + ' cutscene'); canvas.setAttribute('aria-hidden', 'true'); subs.setAttribute('aria-live', 'polite'); button.type = 'button';
    [canvas, title, word, subs, flash, button].forEach(function (n) { root.appendChild(n); });
    if (opt.preview || !opt.ctx) root.appendChild(el('span', 'apx-tag', [opt.preview ? 'Preview' : '', opt.ctx ? '' : 'Sound off'].filter(Boolean).join(', ')));
    document.body.appendChild(root);
    if (root.showModal) root.showModal(); else root.setAttribute('open', '');

    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function stopTimers() { timers.forEach(clearTimeout); timers = []; }
    function say(text) { subs.textContent = text; subs.classList.remove('in'); void subs.offsetWidth; subs.classList.add('in'); }
    function play(k) {
      if (k === show.lines.length) return reveal();
      var l = show.lines[k];
      act = l[0]; since = Date.now(); root.setAttribute('data-act', act); say(l[1]);
      if (score) score.scene(k);
      at(l[2], function () { play(k + 1); });
    }
    function reveal() {
      if (shown) return;
      shown = true; shownAt = Date.now(); stopTimers(); act = 'reveal'; since = shownAt; root.setAttribute('data-act', act);
      name.split('').forEach(function (c, i) { var s = el('span', '', c); s.style.animationDelay = (i * (war ? 0.16 : 0.09)) + 's'; word.appendChild(s); });
      say(show.last); button.textContent = 'Continue';
      if (!opt.reduced) flash.classList.add('go');
      if (score) score.drop();
      if (navigator.vibrate && !opt.reduced) navigator.vibrate(war ? [200, 60, 200, 60, 400] : [40, 40, 40, 40, 250]);
    }
    function close() {
      if (closed) return;
      closed = true; stopTimers(); cancelAnimationFrame(raf);
      if (score) score.stop();
      if (root.close) root.close();
      root.remove();
      if (opt.done) opt.done();
    }
    // a second tap right after skipping must not close the reveal before it was seen
    function advance() { if (!shown) reveal(); else if (Date.now() - shownAt > 700) close(); }
    button.addEventListener('click', advance);
    root.addEventListener('cancel', function (e) { e.preventDefault(); advance(); });
    button.focus();
    if (opt.reduced) { root.classList.add('calm'); reveal(); return; }

    var x = canvas.getContext('2d'), ratio = Math.min(2, window.devicePixelRatio || 1), W = window.innerWidth, H = window.innerHeight;
    canvas.width = W * ratio; canvas.height = H * ratio; x.scale(ratio, ratio);
    var img = sprites(FIRE[name] || FIRE.war), flames = [], R = Math.min(W, H) * 0.32, bits = [];
    for (var i = 0; i < 140; i++) bits.push({ a: Math.random() * 6.283, d: Math.random(), x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 3, v: 0.5 + Math.random() });

    function blade(t, dir) {
      var p = Math.min(1, Math.max(0, t));
      if (!p) return;
      var x0 = W / 2 - dir * W * 0.6, y0 = H / 2 - H * 0.35, x1 = x0 + dir * W * 1.2 * p, y1 = y0 + H * 0.7 * p;
      x.lineCap = 'round'; x.shadowColor = '#ff6a00'; x.shadowBlur = 30;
      var g = x.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,106,0,0)'); g.addColorStop(1, '#fff3c4');
      x.strokeStyle = g; x.lineWidth = 9; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.shadowBlur = 0;
    }
    function warScene(t) {
      // embers on the wind
      x.fillStyle = 'rgba(255,140,40,.8)';
      var wind = act === 'ash' ? 0.4 : act === 'march' ? 1.4 : 2.6;
      bits.forEach(function (b) { b.x += b.v * wind; b.y -= b.v * wind * 0.4; if (b.x > W) b.x = 0; if (b.y < 0) b.y = H; x.fillRect(b.x, b.y, b.s, b.s); });
      if (act === 'march') { // rows of spears coming forward
        x.strokeStyle = '#120300'; x.fillStyle = '#120300';
        for (var r = 0; r < 3; r++) for (var k = -1; k < W / 46 + 1; k++) {
          var px = k * 46 + r * 15, top = H * (0.8 - r * 0.02) + r * 40 - Math.abs(Math.sin(t * 5 + k + r)) * 14 - t * 14;
          x.lineWidth = 3; x.beginPath(); x.moveTo(px, H); x.lineTo(px, top - 50); x.stroke();
          x.beginPath(); x.moveTo(px - 6, top - 46); x.lineTo(px, top - 68); x.lineTo(px + 6, top - 46); x.fill();
          x.beginPath(); x.arc(px + 14, top + 8, 11, 0, 6.283); x.fill(); x.fillRect(px + 2, top + 14, 25, H);
        }
      }
      if (act === 'clash') {
        blade(t * 1.8, 1); blade((t - 0.7) * 1.8, -1);
        if (t > 1.3) { x.strokeStyle = 'rgba(255,220,150,' + Math.max(0, 1 - (t - 1.3)) + ')'; x.lineWidth = 6; x.beginPath(); x.arc(W / 2, H / 2, (t - 1.3) * W, 0, 6.283); x.stroke(); }
      }
      if (act === 'siege') for (var m = 0; m < 9; m++) { // falling fire
        var q = (t * 0.9 + m * 0.137) % 1, sx = ((m * 0.31) % 1) * W + q * W * 0.3 - W * 0.15, sy = q * H * 1.2 - 60;
        for (var j = 0; j < 9; j++) { var s = 46 - j * 4; x.globalAlpha = 1 - j / 10; x.drawImage(img[j < 2 ? 0 : j < 5 ? 1 : 2], sx - j * 9 - s / 2, sy - j * 28 - s / 2, s, s); }
        x.globalAlpha = 1;
      }
      if (act === 'siege' || act === 'reveal') fire(x, flames, img, W, H, act === 'reveal' ? 1.8 : 1.1);
    }
    function hexagon(r, turn) {
      x.beginPath();
      for (var k = 0; k <= 6; k++) { var a = turn + k * 1.0472; if (k) x.lineTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); else x.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); }
      x.stroke();
    }
    function kelexScene(t) {
      var far = Math.hypot(W, H) / 2, speed = act === 'ash' ? 0.002 : act === 'march' ? 0.012 : act === 'clash' ? 0.004 : 0.007;
      // star tunnel
      bits.forEach(function (b) {
        b.d += speed * b.v; if (b.d > 1) b.d = 0.02;
        var r = b.d * b.d * far, len = speed * 900 * b.d, c = Math.cos(b.a), s = Math.sin(b.a);
        x.strokeStyle = 'rgba(160,225,255,' + b.d + ')'; x.lineWidth = b.s * 0.6; x.beginPath(); x.moveTo(W / 2 + c * r, H / 2 + s * r); x.lineTo(W / 2 + c * (r + len + 1), H / 2 + s * (r + len + 1)); x.stroke();
      });
      x.shadowColor = '#2f8bff'; x.shadowBlur = 24;
      if (act === 'march') for (var h = 0; h < 6; h++) { var q = (t * 0.45 + h / 6) % 1; x.strokeStyle = 'rgba(120,90,255,' + q + ')'; x.lineWidth = 2; hexagon(q * q * far, t * 0.6 + h); }
      if (act === 'clash' || act === 'siege') { // crystal shards flying into a ring
        var pull = act === 'siege' ? 0 : Math.max(0, 1 - t / 2.2);
        for (var k = 0; k < 18; k++) {
          var a = k * 0.349 + t * (act === 'siege' ? 1.6 : 0.5), d = R + pull * far + (act === 'siege' ? -t / 2.8 * R * 0.6 : 0);
          x.save(); x.translate(W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d); x.rotate(a + pull * 9);
          x.fillStyle = k % 2 ? '#b8f4ff' : '#7b4dff'; x.beginPath(); x.moveTo(22, 0); x.lineTo(0, 7); x.lineTo(-14, 0); x.lineTo(0, -7); x.fill(); x.restore();
        }
      }
      if (act === 'siege' || act === 'reveal') { x.strokeStyle = '#b8f4ff'; x.lineWidth = 2; hexagon(R * (act === 'reveal' ? 1.35 : 0.7), t * 0.4); hexagon(R * (act === 'reveal' ? 1.55 : 0.9), -t * 0.3); }
      x.shadowBlur = 0;
      if (act === 'reveal') fire(x, flames, img, W, H, 1.3);
    }
    (function draw() {
      if (closed) return;
      raf = requestAnimationFrame(draw);
      x.clearRect(0, 0, W, H);
      (war ? warScene : kelexScene)((Date.now() - since) / 1000);
    })();
    play(0);
  };
})();
