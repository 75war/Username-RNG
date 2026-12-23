/* Upgrade tree, titles, the x Luck tag and the Originals Auto Roll filter. Loads before rng.js and plugs into it through rngPlus and fetch. */
(function () {
  'use strict';
  var app, tree = [], titles = [], me = null, sigUp = '', sigT = '';
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return Number(n || 0).toLocaleString(); };
  var x = function (n) { return Math.round(n * 100) / 100 + 'x'; };
  function go(tab) { var b = document.querySelector('.rng-tabs [data-go="' + tab + '"]'); if (b) b.click(); }
  function send(item) { app.host.send({ t: 'rng_buy', item: item }); }

  // adds the Originals chip to Auto Roll Settings and puts it into what gets saved
  function originalsFilter(host) {
    var on = false, modal = host.modal, post = host.send;
    host.modal = function (title, body) {
      if (title === 'Auto Roll Settings') {
        on = (app.R.cfg.keep || []).indexOf('orig') >= 0;
        var row = body.querySelector('.rng-filter');
        if (row) {
          var chip = app.el('button', { type: 'button', class: 'rng-filter-chip', 'aria-pressed': String(on), onclick: function () { on = !on; chip.setAttribute('aria-pressed', String(on)); } }, 'Originals');
          row.appendChild(chip);
        }
      }
      return modal(title, body);
    };
    host.send = function (msg) {
      if (msg.t === 'rng_auto_set') {
        msg.keep = msg.keep.filter(function (k) { return k !== 'orig'; });
        if (on) msg.keep.push('orig');
      }
      return post(msg);
    };
  }

  function tag(roll) {
    var box = $('rng-luck-tag'); if (!box || !me || !me.luck) return;
    var st = app.R.stats, n = ((st && st.rolls) || 0) + 1, lucky = n % 10 === 0;
    var luck = roll ? roll.luck : Math.min(100, me.luck * (n % 100 === 0 ? 10 : lucky ? me.luckyMult : 1));
    box.textContent = x(luck || 1) + ' Luck' + (!roll && lucky ? ' (Lucky Roll next)' : '');
    box.className = 'rng-luck-tag' + (luck > me.luck ? ' hot' : '');
  }

  function upgrades() {
    var box = $('rng-up'), el = app && app.el; if (!box || !me || !me.perks || !tree.length) return;
    var u = me.perks.u;
    var sig = JSON.stringify([u, tree.map(function (n) { return me.shards >= n.costs[u[n.id] || 0]; })]);
    var wallet = box.querySelector('.rng-wallet b'); if (wallet) wallet.textContent = fmt(me.shards);
    if (sig === sigUp) return; // do not rebuild under a finger while Auto Roll runs
    sigUp = sig; box.textContent = '';
    box.appendChild(el('div', { class: 'rng-wallet' }, el('b', { text: fmt(me.shards) }), el('span', { class: 'muted', text: 'Shards' })));
    var cols = el('div', { class: 'rng-tree' });
    ['Luck', 'Speed', 'Profit'].forEach(function (branch) {
      var col = el('div', { class: 'rng-branch' }, el('h3', { text: branch }));
      tree.filter(function (n) { return n.branch === branch; }).forEach(function (n) {
        var lv = u[n.id] || 0, max = lv >= n.costs.length, locked = n.req && (u[n.req[0]] || 0) < n.req[1];
        var need = locked ? tree.filter(function (t) { return t.id === n.req[0]; })[0].name + ' level ' + n.req[1] : '';
        var off = max || locked || me.shards < n.costs[lv];
        col.appendChild(el('div', { class: 'rng-node' + (locked ? ' locked' : '') + (max ? ' maxed' : '') },
          el('b', { text: n.name + ' ' + lv + '/' + n.costs.length }), el('span', { class: 'muted', text: locked ? 'Needs ' + need : n.how }),
          el('div', { class: 'rng-meter' }, el('i', { style: 'width:' + (lv / n.costs.length * 100) + '%' })),
          el('div', { class: 'rng-node-btns' },
            el('button', { type: 'button', class: 'btn small', disabled: off, onclick: function () { send('up:' + n.id); } }, max ? 'Maxed' : fmt(n.costs[lv])),
            max ? null : el('button', { type: 'button', class: 'btn small plain', disabled: off, onclick: function () { send('up:' + n.id + ':max'); } }, 'Buy max'))));
      });
      cols.appendChild(col);
    });
    box.appendChild(cols);
  }

  function titleList() {
    var box = $('rng-titles'), el = app && app.el; if (!box || !me || !me.perks || !titles.length) return;
    var sig = JSON.stringify([me.perks.t, me.perks.have]);
    if (sig === sigT) return;
    sigT = sig; box.textContent = '';
    titles.forEach(function (t) {
      var have = me.perks.have.indexOf(t.id) >= 0, on = me.perks.t === t.id;
      box.appendChild(el('div', { class: 'rng-ware' + (on ? ' equipped' : '') },
        el('div', null, el('b', { text: t.name }), el('span', { class: 'muted', text: t.buff + (have ? '' : '. Unlock: ' + t.need) })),
        el('button', { type: 'button', class: 'btn small' + (on ? ' on' : ''), disabled: !have, onclick: function () { send('title:' + (on ? '' : t.id)); } }, on ? 'Unequip' : have ? 'Equip' : 'Locked')));
    });
  }

  function badge() {
    var user = $('rng-user'); if (!user || !me || !me.perks) return;
    var b = $('rng-title-badge'), t = titles.filter(function (v) { return v.id === me.perks.t; })[0];
    if (!b) { b = document.createElement('button'); b.id = 'rng-title-badge'; b.type = 'button'; b.onclick = function () { go('titles'); }; user.insertBefore(b, user.lastChild); }
    b.textContent = t ? t.name : 'No title';
  }

  // the shop's running line counts potions only, not upgrade speed
  function fixShop() {
    var line = document.querySelector('#rng-shop .rng-running'); if (!line || !me || !me.fx) return;
    var parts = line.textContent.split('  |  ').filter(function (s) { return s.indexOf('x speed') < 0; });
    if (me.fx.potionLeft > 0) parts.unshift(me.fx.potion + 'x speed potion, ' + Math.ceil(me.fx.potionLeft / 60000) + 'm left');
    var text = parts.join('  |  '); if (line.textContent !== text) line.textContent = text;
  }

  function update(m) {
    if (m.tree) { tree = m.tree; titles = m.titles; }
    if (!m.me || !app) return;
    me = m.me;
    setTimeout(function () {
      if (m.t === 'rng_title') { app.R.me = me; sigT = ''; app.R.speedUntil = me.fx.speedLeft ? Date.now() + me.fx.speedLeft : 0; }
      upgrades(); titleList(); badge(); tag(m.roll); fixShop();
    }, 0);
  }

  var realFetch = window.fetch;
  window.fetch = function (url, opts) {
    var p = realFetch.apply(this, arguments);
    if (url === '/api/rng') p.then(function (res) { return res.clone().json(); }).then(update).catch(function () {});
    return p;
  };

  var realPlus = window.rngPlus;
  window.rngPlus = function (a) {
    app = a;
    originalsFilter(a.host);
    var plus = realPlus(a), open = plus.open, shop = plus.shop;
    plus.open = function (tab) { open(tab); sigUp = sigT = ''; upgrades(); titleList(); };
    plus.shop = function () { shop(); fixShop(); };
    var card = $('rng-card');
    var luck = a.el('button', { type: 'button', id: 'rng-luck-tag', class: 'rng-luck-tag', onclick: function () { go('up'); } }, '1x Luck');
    card.parentNode.insertBefore(luck, card);
    var quick = a.el('div', { class: 'rng-quick' },
      a.el('button', { type: 'button', class: 'btn small', onclick: function () { go('up'); } }, 'Upgrades'),
      a.el('button', { type: 'button', class: 'btn small plain', onclick: function () { go('titles'); } }, 'Titles'));
    $('rng-actions').parentNode.insertBefore(quick, $('rng-actions').nextSibling);
    return plus;
  };
})();
