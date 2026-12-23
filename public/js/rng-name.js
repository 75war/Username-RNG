/* One username's page, /rng/NAME: value, rarity, who rolled it first and how many hold it. Text only, never HTML. */
(function () {
  'use strict';
  var box = document.getElementById('rn');
  var slug = location.pathname.replace(/\/+$/, '').split('/').pop();
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function fail(text) { box.textContent = ''; box.appendChild(el('p', 'rng-gate', text)); }
  function stat(label, value) { var d = el('div', 'rn-stat'); d.appendChild(el('b', '', value)); d.appendChild(el('span', 'muted', label)); return d; }
  fetch('/api/rng/name?n=' + encodeURIComponent(slug)).then(function (res) {
    if (res.status === 404) return fail('That is not a username the game can roll.');
    if (!res.ok) throw new Error('unavailable');
    return res.json().then(function (d) {
      var T = window.rngTags, num = function (n) { return Number(n || 0).toLocaleString(); };
      document.title = '@' + d.name + ' | Username RNG';
      box.textContent = '';
      box.appendChild(T.make(d.name, { tier: d.tier, original: !!d.original && d.canOriginal, big: true }));
      box.appendChild(el('p', 'rn-rarity nt-text' + d.tier, d.rarity + ', ' + d.kind));
      var grid = el('div', 'rn-grid');
      grid.appendChild(stat('Value', num(d.value)));
      if (d.canOriginal) grid.appendChild(stat('Original value', num(d.originalValue)));
      grid.appendChild(stat(d.users === 1 ? 'User has it' : 'Users have it', num(d.users)));
      grid.appendChild(stat('Copies', num(d.copies)));
      grid.appendChild(stat('Rarity odds', '1 in ' + num(d.odds)));
      box.appendChild(grid);
      var holder = el('div', 'rn-holder');
      if (d.original) {
        if (d.original.avatar) { var img = el('img', 'rng-av'); img.src = d.original.avatar; img.alt = ''; holder.appendChild(img); }
        var who = el('div'); who.appendChild(el('span', 'muted', d.canOriginal ? 'Original holder' : 'First holder')); who.appendChild(el('b', '', d.original.name));
        if (d.original.at) who.appendChild(el('span', 'muted', 'First kept ' + new Date(d.original.at).toLocaleDateString()));
        holder.appendChild(who);
      } else holder.appendChild(el('b', '', d.canOriginal ? 'Unclaimed. The first to keep it becomes the Original holder.' : 'Nobody has kept this name yet.'));
      box.appendChild(holder);
      var muts = Object.keys(d.mutations || {});
      if (muts.length) box.appendChild(el('p', 'muted', 'Mutated copies: ' + muts.map(function (m) { return m + ' ' + d.mutations[m]; }).join(', ')));
    });
  }).catch(function () { fail('This page is not available right now. Reload in a moment.'); });
})();
