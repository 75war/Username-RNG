/* The global name market tab on /rng. It wraps rngPlus to borrow the game's helpers. Text only, never HTML. */
(function () {
  'use strict';
  var base = window.rngPlus;
  window.rngPlus = function (app) {
    var api = base(app), R = app.R, el = app.el, host = app.host, $ = app.$, T = window.rngTags;
    var f = { view: 'all', q: '', sort: 'new', tier: '', kind: '', len: '', min: '', max: '', affordable: false, page: 0 };
    var csrf = '', seq = 0, typing = 0, last = null, out = null, busy = false;
    var num = function (n) { return Number(n || 0).toLocaleString(); };
    var open = function () { return $('rng-app').getAttribute('data-tab') === 'market'; };
    var btn = function (label, fn, cls, off) { return el('button', { type: 'button', class: 'btn small ' + (cls || ''), disabled: off, onclick: fn }, label); };
    var tag = function (it) { return T.make(it.n, { tier: it.r, m: it.m, original: it.o, href: true }); };
    var ago = function (t) { var m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };

    function token() {
      if (csrf) return Promise.resolve(csrf);
      return fetch('/api/rng/me', { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error('login'); return r.json(); }).then(function (m) { csrf = m.csrf; return csrf; });
    }
    // one market request. Only the newest browse is drawn, an older answer that arrives late is dropped.
    function ask(msg) {
      var mine = ++seq, act = msg.t !== 'rng_mk_browse';
      for (var k in f) if (!(k in msg)) msg[k] = f[k];
      return token().then(function (key) {
        return fetch('/api/rng', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': key }, body: JSON.stringify(msg) });
      }).then(function (r) { return r.json(); }).then(function (m) {
        if (act) busy = false;
        if (m.t !== 'rng_mk') { csrf = ''; host.toast(m.msg || m.error || 'Something went wrong.'); if (act) refresh(); return; }
        if (m.note) host.toast(m.note);
        if (act) host.send({ t: 'rng_open' }); // the game reloads inventory and Shards
        if (mine !== seq) return;
        last = m; results();
      }).catch(function () { if (act) busy = false; host.toast('Connection problem. Try again.'); });
    }
    function act(msg) { if (busy) return; busy = true; ask(msg); }
    function refresh() { ask({ t: 'rng_mk_browse' }); }
    function set(key, value) { f[key] = value; if (key !== 'page') f.page = 0; refresh(); }
    function later() { clearTimeout(typing); typing = setTimeout(refresh, 300); }

    function select(label, key, opts) {
      var s = el('select', { class: 'rng-mk-select', 'aria-label': label, onchange: function () { set(key, s.value); } });
      opts.forEach(function (o) { s.appendChild(el('option', { value: o[0] }, o[1])); });
      s.value = f[key];
      return s;
    }
    function field(key, placeholder, type) {
      var i = el('input', { class: 'rng-input', type: type, placeholder: placeholder, 'aria-label': placeholder, maxlength: '32', min: '0', value: f[key], autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
      i.addEventListener('input', function () { f[key] = i.value; f.page = 0; later(); });
      return i;
    }
    // the controls are built once per view, so typing in the search bar never loses focus
    function draw() {
      var box = $('rng-mk'); box.textContent = '';
      var tabs = el('div', { class: 'rng-filter' });
      [['all', 'Browse'], ['mine', 'My listings'], ['history', 'History']].forEach(function (v) {
        tabs.appendChild(el('button', { type: 'button', class: 'rng-filter-chip', 'aria-pressed': String(f.view === v[0]), onclick: function () { f.view = v[0]; f.page = 0; last = null; draw(); refresh(); } }, v[1]));
      });
      box.appendChild(el('div', { class: 'rng-mk-bar' }, tabs, btn('Sell a name', sell)));
      if (f.view !== 'history') {
        box.appendChild(el('div', { class: 'rng-mk-bar' }, field('q', 'Search: cat, ab*, *7 or @seller', 'search')));
        var tiers = [['', 'All rarities']].concat(T.tiers.map(function (t, i) { return [String(i), t]; }));
        var lens = [['', 'Any length']]; for (var i = 1; i <= 9; i++) lens.push([String(i), i + (i === 1 ? ' character' : ' characters')]);
        box.appendChild(el('div', { class: 'rng-mk-bar' },
          select('Sort', 'sort', [['new', 'Newest'], ['old', 'Oldest'], ['cheap', 'Cheapest'], ['dear', 'Most expensive'], ['deal', 'Best deals'], ['rare', 'Rarest'], ['value', 'Highest value'], ['short', 'Shortest'], ['az', 'A to Z']]),
          select('Rarity', 'tier', tiers),
          select('Type', 'kind', [['', 'All types'], ['words', 'Real words'], ['names', 'Real names'], ['numbers', 'Numbers only'], ['letters', 'Letters only'], ['mixed', 'Mixed'], ['patterns', 'Patterns'], ['short', '1 to 3 long'], ['mutated', 'Mutated'], ['originals', 'Originals']]),
          select('Length', 'len', lens)));
        var afford = el('input', { type: 'checkbox', checked: f.affordable, onchange: function (e) { set('affordable', e.target.checked); } });
        box.appendChild(el('div', { class: 'rng-mk-bar' }, field('min', 'Min price', 'number'), field('max', 'Max price', 'number'),
          el('label', { class: 'rng-check' }, afford, 'I can afford'),
          btn('Reset', function () { f.q = f.tier = f.kind = f.len = f.min = f.max = ''; f.sort = 'new'; f.affordable = false; f.page = 0; draw(); refresh(); }, 'plain')));
      }
      out = el('div'); box.appendChild(out);
      results();
    }
    function results() {
      if (!out) return;
      out.textContent = '';
      var m = last;
      if (!m || m.view !== f.view) return out.appendChild(el('p', { class: 'rng-empty', text: 'Loading' }));
      var shards = (R.me && R.me.shards) || 0;
      if (m.me) shards = m.me.shards;
      if (f.view === 'history') {
        if (!m.history.length) out.appendChild(el('p', { class: 'rng-empty', text: 'You have not bought or sold anything yet.' }));
        return m.history.forEach(function (s) {
          out.appendChild(el('div', { class: 'rng-mk-row' }, tag(s), el('span', { class: 'muted', text: (s.sold ? 'Sold to ' : 'Bought from ') + s.with + ', ' + ago(s.at) }), el('b', { class: 'rng-mk-price', text: (s.sold ? '+' : '-') + num(s.price) })));
        });
      }
      out.appendChild(el('p', { class: 'muted', text: num(shards) + ' Shards. ' + num(m.total) + (m.total === 1 ? ' listing' : ' listings') + '. You use ' + m.mineCount + ' of ' + m.max + ' slots.' }));
      var grid = el('div', { class: 'rng-mk-grid' });
      m.rows.forEach(function (r) {
        grid.appendChild(el('div', { class: 'rng-mk-card' }, tag(r),
          el('b', { class: 'rng-mk-price', text: num(r.price) + ' Shards' }),
          el('span', { class: 'muted', text: 'Worth ' + num(r.v) + (r.m ? ', ' + T.muts[r.m] : '') }),
          el('span', { class: 'muted', text: (r.mine ? 'Your listing' : r.seller.name) + ', ' + ago(r.at) }),
          r.mine ? btn('Take off', function () { act({ t: 'rng_mk_cancel', id: r.id }); }, 'plain')
            : btn(shards < r.price ? 'Not enough' : 'Buy', function () { confirmBuy(r); }, '', shards < r.price)));
      });
      out.appendChild(grid);
      if (!m.rows.length) out.appendChild(el('p', { class: 'rng-empty', text: f.view === 'mine' ? 'You have nothing on the market.' : 'No listings match.' }));
      if (m.pages > 1) out.appendChild(el('div', { class: 'rng-mk-pages' },
        btn('Previous', function () { set('page', m.page - 1); }, 'plain', m.page <= 0),
        el('span', { class: 'muted', text: 'Page ' + (m.page + 1) + ' of ' + m.pages }),
        btn('Next', function () { set('page', m.page + 1); }, 'plain', m.page >= m.pages - 1)));
      if (f.view === 'all' && m.recent && m.recent.length) {
        out.appendChild(el('h3', { text: 'Recent sales' }));
        m.recent.forEach(function (s) { out.appendChild(el('div', { class: 'rng-mk-row' }, tag(s), el('span', { class: 'muted', text: ago(s.at) }), el('b', { class: 'rng-mk-price', text: num(s.price) }))); });
      }
    }
    function confirmBuy(r) {
      host.modal('Buy ' + r.n + '?', el('div', { class: 'stack' }, el('p', { class: 'soft', text: 'You pay ' + num(r.price) + ' Shards. It is worth ' + num(r.v) + ' if you sell it to the game.' }),
        el('div', { class: 'row' }, btn('Buy for ' + num(r.price), function () { host.closeModal(); act({ t: 'rng_mk_buy', id: r.id, price: r.price }); }), btn('Cancel', host.closeModal, 'plain'))));
    }
    // pick one of your names, then set its price
    function sell() {
      var find = el('input', { class: 'rng-input', type: 'search', placeholder: 'Search your names', 'aria-label': 'Search your names', autocomplete: 'off', autocapitalize: 'off' });
      var grid = el('div', { class: 'rng-mk-pick' });
      function fill() {
        grid.textContent = '';
        var q = find.value.trim().toLowerCase();
        var mine = R.inv.filter(function (x) { return !x.f && x.n.indexOf(q) >= 0; }).sort(function (a, z) { return z.r - a.r || z.v - a.v; });
        if (!mine.length) grid.appendChild(el('p', { class: 'muted', text: 'No name to sell. Favorites are locked.' }));
        mine.slice(0, 60).forEach(function (it) {
          grid.appendChild(el('button', { type: 'button', class: 'rng-slot', onclick: function () { price(it); } }, T.make(it.n, { tier: it.r, m: it.m, original: it.o }), el('span', { class: 'muted', text: num(it.v) })));
        });
      }
      find.addEventListener('input', fill);
      host.modal('Sell a name', el('div', { class: 'stack' }, el('p', { class: 'muted', text: 'Both sellers and buyers need 25 rolls.' }), find, grid));
      fill();
    }
    function price(it) {
      var input = el('input', { class: 'rng-input', type: 'number', min: '1', max: '1000000000', inputmode: 'numeric', 'aria-label': 'Price in Shards', value: String(Math.max(1, it.v)) });
      var quick = el('div', { class: 'row' });
      [1, 2, 5, 10].forEach(function (x) { quick.appendChild(btn('x' + x, function () { input.value = String(Math.max(1, it.v * x)); }, 'plain')); });
      host.modal('Price for ' + it.n, el('div', { class: 'stack' }, el('p', { class: 'soft', text: 'Worth ' + num(it.v) + ' Shards. It leaves your inventory until it sells or you take it off.' }), input, quick,
        el('div', { class: 'row' }, btn('List on market', function () {
          var p = Math.floor(Number(input.value));
          if (!(p >= 1 && p <= 1e9)) return host.toast('Set a price from 1 to 1,000,000,000.');
          host.closeModal(); act({ t: 'rng_mk_list', i: it.i, price: p });
        }), btn('Back', sell, 'plain'))));
    }
    // new listings show up by themselves while the tab is open
    setInterval(function () { if (!document.hidden && open() && !busy && f.view !== 'history' && !$('rng-dialog').open) refresh(); }, 15000);

    var openTab = api.open;
    api.open = function (name) { openTab(name); if (name === 'market') { draw(); refresh(); } };
    return api;
  };
})();
