/* One nametag for a username, used by the game and the /rng/NAME page. Text only, never HTML. */
(function () {
  'use strict';
  var TIERS = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Secret', 'APEX'];
  var MUTS = ['', 'Golden', 'Frozen', 'Toxic', 'Shadow', 'Rainbow', 'Galaxy'];
  window.rngTags = {
    tiers: TIERS, muts: MUTS,
    slug: function (n) { return /^[a-z0-9]+$/.test(n) ? n : 's-' + n.charCodeAt(0).toString(16); },
    make: function (name, o) {
      o = o || {};
      var box = document.createElement(o.href ? 'a' : 'span'), inner = document.createElement('span'), at = document.createElement('i'), text = document.createElement('b');
      var orig = !!o.original && o.tier >= 4 && o.tier <= 6; // only Legendary, Mythic and Secret
      box.className = 'ntag nt' + (o.tier | 0) + (o.tier === 7 ? ' apx-' + name : '') + (orig ? ' orig' : '') + (o.m ? ' mut m' + o.m : '') + (o.big ? ' big' : '');
      if (o.href) box.href = '/rng/' + this.slug(name);
      box.title = TIERS[o.tier | 0] + (o.m ? ', ' + MUTS[o.m] : '') + (orig ? ', Original' : '');
      inner.className = 'ntag-in'; at.textContent = '@'; text.textContent = name;
      inner.appendChild(at); inner.appendChild(text); box.appendChild(inner);
      if (orig) { var chip = document.createElement('em'); chip.className = 'orig-chip'; chip.textContent = 'ORIGINAL'; box.appendChild(chip); }
      return box;
    },
  };
})();

/* Game add-ons: potion bar, locked secret cards, inventory panels, pink favorites, live trading. */
document.addEventListener('DOMContentLoaded', function () {
  'use strict';
  var app = document.getElementById('rng-app'), base = window.rngPlus;
  if (!app || !base) return;
  var $ = function (id) { return document.getElementById(id); };
  var make = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  var watch = function (node, fn) { new MutationObserver(fn).observe(node, { childList: true }); };
  var heart = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 21C5 15 2 12 2 8a5 5 0 0 1 10-2 5 5 0 0 1 10 2c0 4-3 7-10 13z'/%3E%3C/svg%3E\") center/contain no-repeat";
  var S = 'html.rng ', I = S + '#rng-app[data-tab=inv] ';
  var style = make('style');
  style.textContent = [
    '.pots{display:flex;gap:.4rem;flex-wrap:wrap;justify-content:center}.pots:empty{display:none}',
    '.pot{display:flex;align-items:center;gap:.4rem;padding:.4rem .75rem;border-radius:99px;background:#1e1e1e;font:700 .75rem var(--mono);color:var(--c)}',
    '.pot svg{width:1rem;height:1rem;fill:currentColor}',
    I + '.rng-side{background:none;border:0;padding:0;gap:.6rem}',
    I + '#rng-filter{flex-wrap:nowrap;overflow-x:auto;flex:none;padding:.5rem;border-radius:1.2rem;background:#121212}',
    I + '#rng-filter>*{flex:none}',
    I + '#rng-list{max-height:52svh;overflow-y:auto;padding:.6rem;border:1px solid #242424;border-radius:1.4rem;background:#121212;grid-template-columns:repeat(auto-fill,minmax(7rem,1fr));grid-auto-rows:min-content;align-content:start}',
    '.rng-slot{position:relative;align-items:center;justify-content:center;min-height:4.6rem}',
    S + '.rng-slot.fav{border-color:#ff5cab55}',
    '.rng-slot.fav::after{content:"";position:absolute;top:.35rem;right:.4rem;width:.8rem;height:.8rem;background:#ff5cab;-webkit-mask:' + heart + ';mask:' + heart + '}',
    '.fv{position:relative;isolation:isolate}',
    '.fv::before{content:attr(data-n);position:absolute;left:0;top:0;z-index:-1;white-space:pre;-webkit-text-stroke:4px transparent;background:linear-gradient(90deg,#ff2d95,#ffa6d5,#d94cff);-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;text-shadow:none}',
    '.secrets{display:grid;grid-template-columns:repeat(auto-fill,minmax(5.5rem,1fr));gap:.4rem}',
    '.secrets span{padding:1.1rem .4rem;border-radius:1rem;background:#1e1e1e;border:1px solid #555;text-align:center;font:800 1rem var(--mono);color:#fff}',
    '.secrets .lock{border-style:dashed;color:#666}',
    '.rng-index.hush #rng-names{display:none}',
    '.deal{position:sticky;bottom:5rem;z-index:5;padding:.7rem;border-radius:1.2rem;background:#222;text-align:center;font:700 .8rem var(--mono)}',
    '.rng-tabs button[data-n]::after{content:attr(data-n);margin-left:.3rem;padding:0 .35rem;border-radius:99px;background:#ff2d95;color:#fff}',
  ].join('');
  document.head.appendChild(style);

  window.rngPlus = function (game) {
    var api = base(game), R = game.R, host = game.host;

    // ---------- potions on the Play page
    var pots = make('div', 'pots'), last = '';
    $('rng-card').parentNode.insertBefore(pots, $('rng-card'));
    var icon = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var drawPots = function () {
      var fx = R.me && R.me.fx, html = '';
      if (!fx) return;
      var pot = function (color, d, text) { html += '<span class="pot" style="--c:' + color + '">' + icon(d) + text + '</span>'; };
      var left = Math.ceil((R.speedUntil - Date.now()) / 1000);
      if (left > 0) pot('#ffe27a', 'M13 2 4 14h7l-1 8 9-12h-7z', (fx.speed | 0) + 'x speed ' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2));
      if (fx.luck > 0) pot('#6dffa8', 'M12 2l3 7 7 .5-5.5 4.5 2 7.5-6.5-4-6.5 4 2-7.5L2 9.500l7-.5z', '2x luck, ' + (fx.luck | 0) + ' rolls');
      if (fx.mut > 0) pot('#d49bff', 'M9 2h6v2h-1v5l6 10a2 2 0 0 1-2 3H6a2 2 0 0 1-2-3l6-10V4H9z', '3x mutation, ' + (fx.mut | 0) + ' rolls');
      if (html !== last) pots.innerHTML = last = html; // only fixed text and numbers
    };
    setInterval(drawPots, 500);

    // ---------- pink stroke on favorites
    watch($('rng-list'), function () {
      $('rng-list').querySelectorAll('.rng-slot.fav .ntag-in>b').forEach(function (b) {
        var w = make('span', 'fv'); w.setAttribute('data-n', b.textContent);
        b.parentNode.insertBefore(w, b); w.appendChild(b);
      });
    });

    // ---------- Secret and APEX: every slot shows, ??? until you own or rolled it
    var names = $('rng-names'), section = names.parentNode, vault = make('div', 'secrets');
    section.insertBefore(vault, names);
    var drawVault = function () {
      var on = $('rng-tiers').querySelector('[aria-pressed=true]');
      var tier = on && on.classList.contains('t6') ? 6 : on && on.classList.contains('t7') ? 7 : 0;
      section.classList.toggle('hush', !!tier);
      vault.textContent = '';
      if (!tier) return;
      var have = {};
      Array.prototype.forEach.call(names.children, function (c) { have[c.textContent] = 1; });
      R.inv.forEach(function (x) { if (x.r === tier) have[x.n] = 1; });
      (tier === 6 ? '!?:;$#%&+=~^.-_'.split('') : ['war', 'kelex', 'flick']).forEach(function (n) {
        vault.appendChild(make('span', have[n] ? '' : 'lock', have[n] ? n : '???'));
      });
    };
    watch(names, drawVault); watch($('rng-tiers'), drawVault);

    // ---------- live trading
    var box = $('rng-trade'), token = '', shown = null, seen = null, waiting = false, tick = 0;
    var tab = document.querySelector('.rng-tabs [data-go=trade]');
    var getToken = function () {
      if (token) return Promise.resolve(token);
      return fetch('/api/rng/me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) { token = m.csrf || ''; return token; });
    };
    var poll = function () {
      var here = app.getAttribute('data-tab') === 'trade';
      if (document.hidden || waiting || app.hidden || (!here && tick++ % 4)) return;
      waiting = true;
      getToken().then(function (key) {
        return fetch('/api/rng', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': key }, body: '{"t":"rng_trades"}' });
      }).then(function (r) { return r.json(); }).then(function (m) {
        waiting = false;
        if (m.t !== 'rng_trades') { token = ''; return; }
        var incoming = m.trades.filter(function (o) { return !o.mine; });
        if (incoming.length) tab.setAttribute('data-n', incoming.length); else tab.removeAttribute('data-n');
        var ids = incoming.map(function (o) { return String(o.id); });
        if (seen && ids.some(function (id) { return seen.indexOf(id) < 0; })) host.toast('New trade offer!');
        seen = ids;
        var sig = m.trades.map(function (o) { return o.id; }).join();
        var busy = box.querySelector('.rng-picker') || box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
        if (here && !busy && sig !== shown) {
          if (shown !== null) host.send({ t: 'rng_open' }); // a finished trade changes the inventory
          shown = sig; api.onMsg(m);
        }
      }).catch(function () { waiting = false; });
    };
    setInterval(poll, 3000);

    // inside an offer: search each side and see the two totals as you pick
    var total = function () {
      var bar = box.querySelector('.deal'), sides = box.querySelectorAll('.rng-picker'), extra = box.querySelectorAll('input[type=number]');
      if (!bar || sides.length < 2) return;
      var sum = [0, 1].map(function (i) {
        var v = Number(extra[i] && extra[i].value) || 0;
        sides[i].querySelectorAll('[aria-pressed=true] .muted').forEach(function (s) { v += Number(s.textContent.replace(/\D/g, '')) || 0; });
        return v;
      });
      var diff = sum[1] - sum[0];
      bar.textContent = 'You give ' + sum[0].toLocaleString() + ' | You get ' + sum[1].toLocaleString() + ' | ' + (diff < 0 ? 'Down ' : 'Up ') + Math.abs(diff).toLocaleString();
    };
    box.addEventListener('click', total); box.addEventListener('input', total);
    watch(box, function () {
      var sides = box.querySelectorAll('.rng-picker');
      if (!sides.length || box.querySelector('.deal')) return;
      sides.forEach(function (side) {
        var find = make('input', 'rng-input'); find.type = 'search'; find.placeholder = 'Filter these names';
        find.addEventListener('input', function () {
          var q = find.value.trim().toLowerCase();
          side.querySelectorAll('.rng-slot').forEach(function (s) { s.style.display = s.querySelector('.ntag b').textContent.indexOf(q) < 0 ? 'none' : ''; });
        });
        box.insertBefore(find, side);
      });
      box.appendChild(make('div', 'deal'));
      total();
    });

    var open = api.open;
    api.open = function (name) { if (name === 'trade') shown = null; open(name); };
    return api;
  };
});
