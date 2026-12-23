/* Daily streak, free chest, missions, combo, live big pulls, share button, lighter inventory and a Low effects switch.
   Loads after rng-up.js and before rng.js, and plugs in through rngPlus and fetch. Names only ever go on the page as text. */
(function () {
  'use strict';
  var app, live = null, chestAt = 0, feed = [], sig = '', feedSig = '', last = null, dirty = false, box, parts = {};
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n || 0).toLocaleString(); };
  var tab = function () { var a = $('rng-app'); return a ? a.getAttribute('data-tab') : ''; };
  var lite = false;
  try { lite = localStorage.rngLite === '1' || (localStorage.rngLite === undefined && navigator.deviceMemory <= 2); } catch (e) { /* private mode */ }
  document.documentElement.classList.toggle('rng-lite', lite);

  function clock(ms) {
    var s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (h ? h + 'h ' : '') + (h || m ? m + 'm ' : '') + (h ? '' : x + 's');
  }
  function reward(s, b) { return [s ? fmt(s) + ' Shards' : '', b ? b + (b === 1 ? ' boost' : ' boosts') : ''].filter(Boolean).join(' + '); }
  function send(msg) { app.host.send(msg); }

  // taps are locked until the next reply, so a double tap never sends two claims
  function claim(btn, msg) { btn.disabled = true; send(msg); }

  function draw() {
    if (!box || !live) return;
    var el = app.el, ready = chestAt <= Date.now();
    var next = JSON.stringify([live.streak, live.canClaim, live.missions, ready, live.heat >= 2 ? live.heat : 0, live.best]);
    if (next !== sig) { // rebuild only on a real change, or taps get lost during Auto Roll
      sig = next;
      var s = parts.streak; s.textContent = '';
      s.appendChild(el('div', { class: 'rl-head' }, el('b', { text: live.streak ? live.streak + ' day streak' : 'Daily streak' }), el('span', { class: 'muted', text: 'One missed day is forgiven' })));
      var days = el('div', { class: 'rl-days' });
      var doneDays = live.canClaim ? live.streak % 7 : ((live.streak - 1) % 7) + 1;
      live.calendar.forEach(function (r, i) {
        days.appendChild(el('div', { class: 'rl-day' + (i < doneDays ? ' got' : '') + (i === doneDays && live.canClaim ? ' now' : ''), title: reward(r.s, r.b) },
          el('span', { text: 'D' + (i + 1) }), el('b', { text: r.s ? (r.s >= 1000 ? r.s / 1000 + 'k' : String(r.s)) : r.b + '\u26a1' })));
      });
      s.appendChild(days);
      if (live.canClaim) s.appendChild(el('button', { type: 'button', class: 'btn', onclick: function () { claim(this, { t: 'rng_live_daily' }); } }, 'Claim day ' + (live.streak + 1)));

      var c = parts.chest; c.textContent = '';
      parts.chestText = el('span', { class: 'muted', text: '' });
      c.appendChild(el('div', { class: 'rl-head' }, el('b', { text: 'Free chest' }), parts.chestText));
      c.appendChild(el('button', { type: 'button', class: 'btn small' + (ready ? '' : ' plain'), disabled: !ready, onclick: function () { claim(this, { t: 'rng_live_chest' }); } }, ready ? 'Open' : 'Locked'));

      var ms = parts.missions; ms.textContent = '';
      ms.appendChild(el('div', { class: 'rl-head' }, el('b', { text: "Today's missions" }), el('span', { class: 'muted', text: 'New ones daily' })));
      live.missions.forEach(function (m) {
        var can = !m.done && m.have >= m.goal;
        ms.appendChild(el('div', { class: 'rl-mission' + (m.done ? ' done' : '') },
          el('div', { class: 'rl-mtext' }, el('b', { text: m.text }), el('span', { class: 'muted', text: fmt(m.have) + ' / ' + fmt(m.goal) + ', ' + reward(m.s, m.b) }),
            el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + (m.have / m.goal * 100) + '%' }))),
          el('button', { type: 'button', class: 'btn small' + (can ? '' : ' plain'), disabled: !can, onclick: function () { claim(this, { t: 'rng_live_mission', id: m.id }); } }, m.done ? 'Done' : 'Claim')));
      });

      parts.combo.textContent = live.heat >= 2 ? 'Combo x' + live.heat + ', +' + Math.min(100, (live.heat - 1) * 10) + ' Shards'
        : 'Roll Uncommon or better twice in a row to start a combo' + (live.best > 1 ? '. Your best: x' + live.best : '');
      parts.combo.className = 'rl-combo' + (live.heat >= 2 ? ' hot' : '');
    }
    if (parts.chestText) parts.chestText.textContent = ready ? 'Ready to open' : 'Ready in ' + clock(chestAt - Date.now());
    var dot = live.canClaim || ready || live.missions.some(function (m) { return !m.done && m.have >= m.goal; });
    var play = document.querySelector('.rng-tabs [data-go="play"]'); if (play) play.classList.toggle('rl-dot', dot);
  }

  function drawFeed() {
    if (!box) return;
    var next = JSON.stringify(feed); if (next === feedSig) return; feedSig = next;
    var el = app.el, f = parts.feed; f.textContent = '';
    f.appendChild(el('div', { class: 'rl-head' }, el('b', { text: 'Latest big pulls' }), el('span', { class: 'muted', text: 'Legendary and up' })));
    if (!feed.length) f.appendChild(el('span', { class: 'muted', text: 'Nobody yet. The first big pull shows up here.' }));
    feed.forEach(function (x) {
      f.appendChild(el('a', { class: 'rl-pull t' + x.r, href: '/rng/' + window.rngTags.slug(x.n) },
        el('span', { class: 'who', text: x.who }), el('b', { class: 'mono gn gn' + x.r, text: x.n })));
    });
  }
  function askFeed() { if (live && !document.hidden && tab() === 'play' && !app.R.auto) send({ t: 'rng_live_feed' }); }

  function share() {
    if (!last) return;
    var url = location.origin + '/rng/' + window.rngTags.slug(last.name);
    var text = 'I rolled "' + last.name + '" on Username RNG. Can you beat it?';
    if (navigator.share) return navigator.share({ text: text, url: url }).catch(function () {});
    if (!navigator.clipboard) return app.host.toast('Sharing is not available in this browser.');
    navigator.clipboard.writeText(text + ' ' + url).then(function () { app.host.toast('Copied. Paste it to a friend.'); }, function () { app.host.toast('Could not copy.'); });
  }

  function update(m) {
    if (!app) return;
    if (m.feed) { feed = m.feed; return drawFeed(); }
    if (m.roll && m.roll.tier >= 3) {
      last = m.roll;
      // wait for the reels, so the button does not give the name away
      setTimeout(function share_() {
        if (app.R.phase === 'chars' || app.R.cine) return setTimeout(share_, 300);
        parts.share.textContent = 'Share "' + last.name + '"'; parts.share.hidden = false;
      }, 400);
    }
    if (!m.live) return;
    var first = !live;
    var apply = function () {
      live = m.live; chestAt = Date.now() + live.chestIn; box.hidden = false;
      if (m.t === 'rng_left') sig = '';
      draw(); if (first) askFeed();
    };
    // a manual roll: show the new combo only once the reels have stopped
    if (m.t === 'rng_roll') setTimeout(function wait() { if (app.R.phase === 'chars' || app.R.cine) return setTimeout(wait, 300); apply(); }, 100);
    else apply();
  }

  function build(a) {
    var el = a.el, main = document.querySelector('.rng-main');
    parts.combo = el('div', { class: 'rl-combo' });
    parts.share = el('button', { type: 'button', class: 'btn small rl-share', onclick: share }, 'Share'); parts.share.hidden = true;
    ['streak', 'chest', 'missions', 'feed'].forEach(function (k) { parts[k] = el('div', { class: 'rl-card rl-' + k }); });
    var toggle = el('button', { type: 'button', class: 'btn small plain', 'aria-pressed': String(lite), onclick: function () {
      lite = !lite; document.documentElement.classList.toggle('rng-lite', lite);
      try { localStorage.rngLite = lite ? '1' : '0'; } catch (e) { /* fine */ }
      toggle.textContent = lite ? 'Low effects: on' : 'Low effects: off'; toggle.setAttribute('aria-pressed', String(lite));
    } }, lite ? 'Low effects: on' : 'Low effects: off');
    box = el('div', { class: 'rl' }, parts.combo, parts.streak, parts.chest, parts.missions, parts.feed);
    box.hidden = true; // stays hidden until the server sends the new data
    main.insertBefore(parts.share, $('rng-auto'));
    main.appendChild(box);
    main.appendChild(toggle);
    setInterval(function () { if (live && !document.hidden && tab() === 'play') draw(); }, 1000);
    setInterval(askFeed, 45000);
  }

  var realFetch = window.fetch;
  window.fetch = function (url) {
    var p = realFetch.apply(this, arguments);
    if (url === '/api/rng') p.then(function (res) { return res.clone().json(); }).then(function (m) {
      if (m.t === 'err') { sig = ''; setTimeout(draw, 0); return; } // unlock the buttons again
      setTimeout(function () { update(m); }, 0);
    }).catch(function () {});
    return p;
  };

  var realPlus = window.rngPlus;
  window.rngPlus = function (a) {
    app = a;
    var plus = realPlus(a), inventory = plus.inventory, open = plus.open;
    // the inventory holds up to 1,000 nametags: only build it while it is on screen
    plus.inventory = function () { if (tab() === 'inv') { dirty = false; inventory(); } else dirty = true; };
    plus.open = function (t) { open(t); if (t === 'inv' && dirty) { dirty = false; inventory(); } if (t === 'play') { draw(); askFeed(); } };
    build(a);
    return plus;
  };
})();
