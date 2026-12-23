/* The parts of the Username RNG page around the roller: inventory, shop, leaderboards and trading. rng.js hands in its helpers. */
window.rngPlus = function (app) {
  'use strict';
  var R = app.R, el = app.el, host = app.host, $ = app.$, T = window.rngTags;
  var view = { limit: 120, board: 'value', who: null, give: {}, get: {}, offers: [], players: [], peek: null };
  var num = function (n) { return Number(n || 0).toLocaleString(); };
  var btn = function (label, fn, cls) { return el('button', { type: 'button', class: 'btn small ' + (cls || 'plain'), onclick: fn }, label); };
  var chip = function (label, on, fn) { return el('button', { type: 'button', class: 'rng-filter-chip', 'aria-pressed': String(on), onclick: fn }, label); };
  var tag = function (it, extra) { var o = { tier: it.r, m: it.m, original: it.o }; for (var k in extra) o[k] = extra[k]; return T.make(it.n, o); };
  var avatar = function (p) { return p.avatar ? el('img', { class: 'rng-av', src: p.avatar, alt: '', width: '32', height: '32' }) : el('span', { class: 'rng-av' }); };

  // ---------- inventory: a wall of nametags, tap one for what you can do with it
  var ORDER = {
    rare: function (a, z) { return z.r - a.r || z.v - a.v; }, value: function (a, z) { return z.v - a.v; },
    new: function (a, z) { return z.t - a.t; }, short: function (a, z) { return a.n.length - z.n.length || z.r - a.r; },
  };
  function match(it) {
    var f = R.filter;
    if (f === 'fav') return !!it.f; if (f === 'orig') return !!it.o; if (f === 'mut') return !!it.m;
    return f < 0 || it.r === f;
  }
  function inventory() {
    var list = $('rng-list'), chips = $('rng-filter'); if (!list) return;
    $('rng-inv-count').textContent = R.inv.length + ' of ' + R.max;
    var have = {}, worth = 0, orig = 0, mut = 0, fav = 0;
    R.inv.forEach(function (it) { have[it.r] = (have[it.r] || 0) + 1; worth += it.v; if (it.o) orig++; if (it.m) mut++; if (it.f) fav++; });
    var sum = $('rng-inv-sum'); sum.textContent = '';
    [[num(worth), 'Total value'], [num(orig), 'Originals'], [num(mut), 'Mutated']].forEach(function (x) { sum.appendChild(el('div', null, el('b', { text: x[0] }), el('span', { class: 'muted', text: x[1] }))); });
    chips.textContent = '';
    var opts = [[-1, 'All']];
    if (fav) opts.push(['fav', 'Favorites ' + fav]);
    if (orig) opts.push(['orig', 'Originals ' + orig]);
    if (mut) opts.push(['mut', 'Mutated ' + mut]);
    Object.keys(have).map(Number).sort(function (a, z) { return z - a; }).forEach(function (t) { opts.push([t, T.tiers[t] + ' ' + have[t]]); });
    if (!opts.some(function (o) { return o[0] === R.filter; })) R.filter = -1;
    opts.forEach(function (o) { chips.appendChild(chip(o[1], R.filter === o[0], function () { R.filter = o[0]; view.limit = 120; inventory(); })); });
    var sort = $('rng-sort'); sort.textContent = '';
    [['rare', 'Rarest'], ['value', 'Value'], ['new', 'Newest'], ['short', 'Shortest']].forEach(function (o) { sort.appendChild(chip(o[1], R.sort === o[0], function () { R.sort = o[0]; inventory(); })); });
    var clear = $('rng-clear'); clear.textContent = '';
    var tier = R.filter, loose = typeof tier === 'number' && tier >= 0 ? R.inv.filter(function (it) { return it.r === tier && !it.f; }) : [];
    if (loose.length) {
      var gain = loose.reduce(function (a, it) { return a + it.v; }, 0);
      clear.appendChild(btn('Sell all ' + T.tiers[tier] + ' for ' + num(gain), function () {
        confirm('Sell ' + loose.length + ' names?', 'Every ' + T.tiers[tier] + ' name that is not a favorite goes, for ' + num(gain) + ' Shards.', function () { host.send({ t: 'rng_clear', tier: tier }); });
      }));
    }
    var shown = R.inv.filter(function (it) { return match(it) && it.n.indexOf(R.find) >= 0; }).sort(function (a, z) { return z.f - a.f || ORDER[R.sort](a, z); });
    list.textContent = '';
    if (!shown.length) list.appendChild(el('p', { class: 'rng-empty', text: R.find ? 'No name matches that.' : 'Nothing here yet. Roll a name and press Keep.' }));
    shown.slice(0, view.limit).forEach(function (it) {
      list.appendChild(el('button', { type: 'button', class: 'rng-slot' + (it.f ? ' fav' : ''), onclick: function () { details(it); } }, tag(it), el('span', { class: 'muted', text: num(it.v) + (it.f ? ', favorite' : '') })));
    });
    if (shown.length > view.limit) list.appendChild(btn('Show more', function () { view.limit += 120; inventory(); }));
  }
  function confirm(title, text, yes) {
    host.modal(title, el('div', { class: 'stack' }, el('p', { class: 'soft', text: text }),
      el('div', { class: 'row' }, btn('Yes', function () { host.closeModal(); yes(); }, 'danger'), btn('Cancel', host.closeModal))));
  }
  function details(it) {
    host.modal(T.tiers[it.r] + (it.o ? ' Original' : ''), el('div', { class: 'stack rng-center' }, tag(it, { big: true }),
      el('p', { class: 'soft', text: (it.m ? T.muts[it.m] + ' mutation. ' : '') + 'Worth ' + num(it.v) + ' Shards. ' + (R.labels[it.k] || 'Name') + '.' }),
      el('div', { class: 'row' },
        el('a', { class: 'btn small', href: '/rng/' + T.slug(it.n) }, 'Open page'),
        btn('Copy', function () { app.copy(it.n); }),
        btn(it.f ? 'Unfavorite' : 'Favorite', function () { host.closeModal(); host.send({ t: 'rng_fav', i: it.i }); }),
        it.f ? null : btn('Sell for ' + num(it.v), function () { confirm('Sell ' + it.n + '?', 'It leaves your inventory for good.', function () { host.send({ t: 'rng_release', i: it.i }); }); }, 'danger'))));
  }

  // ---------- shop
  function running(m) {
    var out = [];
    if (R.speedUntil > Date.now()) out.push(m.fx.speed + 'x speed, ' + Math.ceil((R.speedUntil - Date.now()) / 60000) + 'm left');
    if (m.fx.luck) out.push('2x luck, ' + m.fx.luck + ' rolls left');
    if (m.fx.mut) out.push('3x mutations, ' + m.fx.mut + ' rolls left');
    return out;
  }
  function shop() {
    var box = $('rng-shop'), m = R.me; if (!box || !m) return;
    // Auto Roll updates this several times a second. Rebuild only on a real change, or taps on a potion get lost.
    var mins = R.speedUntil > Date.now() ? Math.ceil((R.speedUntil - Date.now()) / 60000) : 0;
    var sig = JSON.stringify([mins, m.fx.speed, m.quick, m.slots, (R.shop || []).map(function (s) { var l = s.id === 'quick' ? m.quick : s.id === 'slots' ? m.slots : 0; return m.shards >= (Array.isArray(s.price) ? s.price[l] : s.price); })]);
    if (box.getAttribute('data-sig') === sig && box.firstChild) {
      box.querySelector('.rng-wallet b').textContent = num(m.shards);
      var line = box.querySelector('.rng-running'); if (line) line.textContent = running(m).join('  |  ');
      return;
    }
    box.setAttribute('data-sig', sig);
    box.textContent = '';
    box.appendChild(el('div', { class: 'rng-wallet' }, el('b', { text: num(m.shards) }), el('span', { class: 'muted', text: 'Shards. Earn them by rolling and selling.' })));
    var on = running(m);
    if (on.length) box.appendChild(el('p', { class: 'rng-running', text: on.join('  |  ') }));
    (R.shop || []).forEach(function (s) {
      var level = s.id === 'quick' ? m.quick : s.id === 'slots' ? m.slots : 0, price = Array.isArray(s.price) ? s.price[level] : s.price;
      box.appendChild(el('div', { class: 'rng-ware w-' + s.id },
        el('div', null, el('b', { text: s.name + (Array.isArray(s.price) ? ' ' + level + '/' + s.price.length : '') }), el('span', { class: 'muted', text: s.how })),
        el('button', { type: 'button', class: 'btn small', disabled: price === undefined || m.shards < price, onclick: function () { host.send({ t: 'rng_buy', item: s.id }); } }, price === undefined ? 'Maxed' : num(price))));
    });
  }

  // ---------- leaderboards
  var BOARDS = [['value', 'Collection'], ['shards', 'Shards'], ['originals', 'Originals'], ['rolls', 'Rolls'], ['level', 'Level']];
  function ranks(m) {
    var box = $('rng-ranks'); if (!box) return;
    box.textContent = '';
    var tabs = el('div', { class: 'rng-filter' });
    BOARDS.forEach(function (b) { tabs.appendChild(chip(b[1], view.board === b[0], function () { view.board = b[0]; ranks(); host.send({ t: 'rng_board', by: b[0] }); })); });
    box.appendChild(tabs);
    box.appendChild(el('label', { class: 'rng-check' }, el('input', { type: 'checkbox', checked: !!(R.me && R.me.hidden), onchange: function (e) { host.send({ t: 'rng_privacy', hidden: e.target.checked }); } }), 'Hide me from leaderboards, name pages and trading'));
    if (!m) return box.appendChild(el('p', { class: 'rng-empty', text: 'Loading' }));
    if (!m.rows.length) box.appendChild(el('p', { class: 'rng-empty', text: 'Nobody is on this board yet.' }));
    m.rows.forEach(function (r) {
      box.appendChild(el('div', { class: 'rng-rank r' + r.rank }, el('b', { text: '#' + r.rank }), avatar(r),
        el('div', { class: 'who' }, el('span', { text: r.name }), r.best ? T.make(r.best.n, { tier: r.best.r, m: r.best.m, original: r.best.o, href: true }) : null),
        el('b', { class: 'score', text: num(r.score) })));
    });
  }

  // ---------- trading
  function trade() {
    var box = $('rng-trade'); if (!box) return;
    box.textContent = '';
    box.appendChild(el('p', { class: 'muted', text: 'Both players need 25 rolls. Favorites are locked and cannot be traded.' }));
    if (view.peek) return builder(box);
    var input = el('input', { class: 'rng-input', type: 'search', placeholder: 'Find a player by name or ID', 'aria-label': 'Find a player', maxlength: '32', value: view.q || '' });
    var go = function () { view.q = input.value; host.send({ t: 'rng_players', q: input.value }); };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    box.appendChild(el('div', { class: 'rng-find-row' }, input, btn('Find', go)));
    view.players.forEach(function (p) {
      box.appendChild(el('button', { type: 'button', class: 'rng-rank', onclick: function () { view.give = {}; view.get = {}; host.send({ t: 'rng_peek', id: p.id }); } }, avatar(p), el('div', { class: 'who' }, el('span', { text: p.name })), el('span', { class: 'muted', text: p.count + ' names' })));
    });
    box.appendChild(el('h3', { text: 'Offers' }));
    if (!view.offers.length) box.appendChild(el('p', { class: 'rng-empty', text: 'No offers waiting.' }));
    view.offers.forEach(function (o) {
      var side = function (title, items, shards) {
        var row = el('div', { class: 'rng-tagrow' });
        items.map(app.row).forEach(function (it) { row.appendChild(tag(it, { href: true })); });
        if (shards) row.appendChild(el('span', { class: 'rng-running', text: num(shards) + ' Shards' }));
        return el('div', null, el('span', { class: 'muted', text: title }), row.childNodes.length ? row : el('p', { class: 'muted', text: 'Nothing' }));
      };
      var answer = function (act) { return function () { host.send({ t: 'rng_trade_answer', tid: o.id, act: act }); }; };
      box.appendChild(el('div', { class: 'rng-offer' }, el('b', { text: (o.mine ? 'To ' : 'From ') + o.with.name }),
        side(o.mine ? 'You give' : 'You get', o.give, o.giveShards), side(o.mine ? 'You get' : 'You give', o.get, o.getShards),
        el('div', { class: 'row' }, o.mine ? btn('Cancel', answer('cancel')) : btn('Accept', answer('accept'), 'on'), o.mine ? null : btn('Decline', answer('decline')))));
    });
  }
  function builder(box) {
    var p = view.peek;
    box.appendChild(el('div', { class: 'row' }, btn('Back', function () { view.peek = null; trade(); }), el('b', { text: 'Trading with ' + p.name })));
    var pick = function (title, items, chosen) {
      box.appendChild(el('h3', { text: title }));
      var row = el('div', { class: 'rng-picker' });
      if (!items.length) row.appendChild(el('p', { class: 'muted', text: 'Nothing to trade.' }));
      items.slice().sort(ORDER.value).forEach(function (it) {
        var b = el('button', { type: 'button', class: 'rng-slot', 'aria-pressed': String(!!chosen[it.i]), onclick: function () {
          if (chosen[it.i]) delete chosen[it.i];
          else if (Object.keys(chosen).length >= 8) return host.toast('Up to 8 names on each side.');
          else chosen[it.i] = 1;
          b.setAttribute('aria-pressed', String(!!chosen[it.i]));
        } }, tag(it), el('span', { class: 'muted', text: num(it.v) }));
        row.appendChild(b);
      });
      box.appendChild(row);
    };
    pick('You give', R.inv.filter(function (x) { return !x.f; }), view.give);
    pick('You get', p.inv, view.get);
    var field = function (label) { return el('input', { class: 'rng-input', type: 'number', min: '0', inputmode: 'numeric', placeholder: label, 'aria-label': label }); };
    var add = field('Shards you add'), ask = field('Shards you ask for');
    box.appendChild(el('div', { class: 'rng-find-row' }, add, ask));
    box.appendChild(btn('Send offer', function () {
      host.send({ t: 'rng_trade_send', to: p.id, give: Object.keys(view.give), get: Object.keys(view.get), giveShards: Number(add.value) || 0, getShards: Number(ask.value) || 0 });
    }, 'on'));
  }

  return {
    inventory: inventory, shop: shop,
    open: function (tab) {
      if (tab === 'shop') shop();
      if (tab === 'ranks') { ranks(); host.send({ t: 'rng_board', by: view.board }); }
      if (tab === 'trade') { view.peek = null; trade(); host.send({ t: 'rng_trades' }); }
    },
    onMsg: function (m) {
      if (m.t === 'rng_board' && m.by === view.board) ranks(m);
      else if (m.t === 'rng_players') { view.players = m.players; if (!m.players.length) host.toast('No player found.'); trade(); }
      else if (m.t === 'rng_peek') { view.peek = m.player; view.peek.inv = m.player.inv.map(app.row); trade(); window.scrollTo(0, 0); }
      else if (m.t === 'rng_trades') { view.offers = m.trades; if (m.note) { view.peek = null; host.toast(m.note); } if (m.reload) host.send({ t: 'rng_open' }); trade(); }
    },
  };
};
