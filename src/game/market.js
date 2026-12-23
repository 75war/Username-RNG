// Everything that involves more than one player: who rolled a name first (originals), name pages, global leaderboards and trading.
// It reads and writes the same usernameRng record as data.js. Every function is synchronous, so a trade can never half happen.
const crypto = require('crypto');
const { classify, TIERS, oddsOf, canBeOriginal } = require('./generator');
const { valueOf, MUTATIONS } = require('./value');
const quests = require('./quests');

const CACHE_MS = 15000;
const BOARD_SIZE = 50;
const MAX_OFFERS = 10;
const MAX_SIDE = 8;
const OFFER_MS = 3 * 86400000;
const TRADE_ROLLS = 25; // both sides need this many rolls, so brand new alt accounts cannot feed a main one
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const whole = (v, max = 1e12) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };

// URL form of a name: letters and numbers as they are, a symbol as s-<hex> (a lone "." or "?" cannot live in a path)
const slugOf = (name) => (/^[a-z0-9]+$/.test(name) ? name : `s-${name.charCodeAt(0).toString(16)}`);
function nameOfSlug(slug) {
  const s = String(slug || '').toLowerCase();
  if (/^[a-z0-9]{1,9}$/.test(s)) return s;
  const m = /^s-([0-9a-f]{2})$/.exec(s);
  if (!m) return null;
  const c = String.fromCharCode(parseInt(m[1], 16));
  return '!?:;$#%&+=~^.-_'.includes(c) ? c : null;
}

class Market {
  constructor(data) { this.data = data; this.cache = null; this.at = 0; }
  now() { return this.data.now(); }
  players() { return this.data.root().players; }

  // name -> { o: first keeper (or null once erased), at }. Built once from the inventories that existed before this update.
  registry() {
    const root = this.data.root();
    if (!root.names || typeof root.names !== 'object' || Array.isArray(root.names)) {
      root.names = {};
      const all = [];
      for (const [uid, p] of Object.entries(root.players)) for (const it of (p && Array.isArray(p.inv) ? p.inv : [])) if (it && typeof it.n === 'string') all.push([uid, it]);
      all.sort((a, b) => (a[1].t || 0) - (b[1].t || 0));
      for (const [uid, it] of all) if (!has(root.names, it.n)) { root.names[it.n] = { o: uid, at: it.t || 0 }; if (canBeOriginal(it.r | 0)) it.o = 1; }
      this.data.save();
    }
    return root.names;
  }
  taken(name) { return has(this.registry(), name); }
  // true when this keep is the first ever of that name, which makes the copy the Original
  claim(name, uid) {
    if (this.taken(name)) return false;
    this.registry()[name] = { o: uid, at: this.now() };
    this.cache = null;
    return true;
  }

  // totals over every player, rebuilt at most every few seconds
  totals() {
    if (this.cache && this.now() - this.at < CACHE_MS) return this.cache;
    this.registry();
    const holders = new Map(); // name -> { users, copies, mutations }
    const rows = [];
    for (const [uid, p] of Object.entries(this.players())) {
      if (!p || typeof p !== 'object') continue;
      let worth = 0, originals = 0, top = null;
      const mine = new Set();
      const listed = (this.data.root().listings || []).filter((l) => l.seller === uid).map((l) => l.item); // names on the market are still theirs
      for (const it of [...(Array.isArray(p.inv) ? p.inv : []), ...listed]) {
        if (!it || typeof it.n !== 'string') continue;
        const orig = !!it.o && canBeOriginal(it.r | 0);
        const v = valueOf(it.n, it.m || 0, orig);
        worth += v; if (orig) originals++;
        if (!top || v > top.v) top = { n: it.n, v, r: it.r | 0, m: it.m || 0, o: orig ? 1 : 0 };
        let h = holders.get(it.n);
        if (!h) holders.set(it.n, (h = { users: 0, copies: 0, mutations: {} }));
        h.copies++; if (!mine.has(it.n)) { h.users++; mine.add(it.n); }
        if (it.m && MUTATIONS[it.m]) h.mutations[MUTATIONS[it.m].name] = (h.mutations[MUTATIONS[it.m].name] || 0) + 1;
      }
      rows.push({ uid, hidden: !!p.hidden, who: p.who || null, value: worth, shards: whole(p.coins), rolls: whole(p.rolls), originals, level: quests.levelOf(Number(p.xp) || 0), best: top });
    }
    this.cache = { holders, rows }; this.at = this.now();
    return this.cache;
  }

  person(uid) {
    const p = uid && this.players()[uid];
    if (!p) return { name: 'Deleted player', avatar: null, hidden: true };
    if (p.hidden) return { name: 'Hidden player', avatar: null, hidden: true };
    return { name: (p.who && p.who.n) || 'Player', avatar: (p.who && p.who.a) || null, hidden: false };
  }

  info(name) {
    const c = classify(name);
    const reg = this.registry();
    const rec = has(reg, name) ? reg[name] : null;
    const h = this.totals().holders.get(name) || { users: 0, copies: 0, mutations: {} };
    return {
      name, slug: slugOf(name), tier: c.tier, rarity: TIERS[c.tier].name, kind: c.label, odds: oddsOf(c.tier),
      value: valueOf(name), originalValue: valueOf(name, 0, true), canOriginal: canBeOriginal(c.tier),
      original: rec ? { ...this.person(rec.o), at: rec.at } : null,
      users: h.users, copies: h.copies, mutations: h.mutations,
    };
  }

  board(by) {
    const key = ['value', 'shards', 'rolls', 'originals', 'level'].includes(by) ? by : 'value';
    const list = this.totals().rows.filter((r) => !r.hidden && r[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, BOARD_SIZE);
    return { by: key, rows: list.map((r, i) => ({ rank: i + 1, ...this.person(r.uid), score: r[key], best: r.best })) };
  }

  // ---------- trading
  offers() {
    const root = this.data.root();
    if (!Array.isArray(root.trades)) root.trades = [];
    const live = root.trades.filter((o) => o && this.now() - o.at < OFFER_MS);
    if (live.length !== root.trades.length) { root.trades = live; this.data.save(); }
    return root.trades;
  }

  find(uid, q) {
    const s = String(q || '').trim().toLowerCase();
    return Object.entries(this.players())
      .filter(([id, p]) => id !== uid && p && !p.hidden && p.rolls >= TRADE_ROLLS && (!s || id === s || String((p.who && p.who.n) || '').toLowerCase().includes(s)))
      .slice(0, 12).map(([id, p]) => ({ id, ...this.person(id), count: (p.inv || []).length }));
  }

  // the names another player could trade: everything that is not a favorite
  peek(uid) {
    const raw = this.players()[uid];
    if (!raw || raw.hidden) return null;
    return { id: uid, ...this.person(uid), inv: this.data.player(uid).inv.filter((x) => !x.f) };
  }

  view(uid, o) {
    const items = (owner, ids) => {
      const inv = this.players()[owner] ? this.data.player(owner).inv : [];
      return ids.map((i) => inv.find((x) => x.i === i)).filter(Boolean);
    };
    const mine = o.from === uid;
    return { id: o.id, mine, with: this.person(mine ? o.to : o.from), at: o.at, give: items(o.from, o.give), get: items(o.to, o.get), giveShards: o.gc, getShards: o.wc };
  }
  list(uid) { return this.offers().filter((o) => o.from === uid || o.to === uid).map((o) => this.view(uid, o)); }

  // why this side cannot hand over these things right now, or ''
  cannot(uid, ids, shards) {
    const p = this.data.player(uid);
    if (p.rolls < TRADE_ROLLS) return `Trading needs ${TRADE_ROLLS} rolls on both sides.`;
    if (ids.some((i) => !p.inv.some((x) => x.i === i && !x.f))) return 'One of those names is gone or is a favorite.';
    if (p.coins < shards) return 'Not enough Shards for that offer.';
    return '';
  }

  send(uid, msg) {
    const to = String(msg.to || '');
    const ids = (list) => [...new Set((Array.isArray(list) ? list : []).map(String))].slice(0, MAX_SIDE);
    const give = ids(msg.give), get = ids(msg.get), gc = whole(msg.giveShards), wc = whole(msg.getShards);
    if (to === uid || !has(this.players(), to) || this.players()[to].hidden) return { error: 'That player cannot be traded with.' };
    if (!give.length && !get.length) return { error: 'Put at least one name in the offer.' };
    if (this.offers().filter((o) => o.from === uid).length >= MAX_OFFERS) return { error: `You already have ${MAX_OFFERS} offers waiting.` };
    const why = this.cannot(uid, give, gc) || this.cannot(to, get, 0);
    if (why) return { error: why };
    this.offers().push({ id: crypto.randomBytes(5).toString('hex'), from: uid, to, give, get, gc, wc, at: this.now() });
    this.data.saveNow();
    return {};
  }

  drop(o) { const root = this.data.root(); root.trades = root.trades.filter((x) => x !== o); }

  // act: accept (receiver), decline (receiver) or cancel (sender)
  answer(uid, id, act) {
    const o = this.offers().find((x) => x.id === String(id));
    if (!o || (act === 'cancel' ? o.from : o.to) !== uid) return { error: 'That offer is not there anymore.' };
    if (act !== 'accept') { this.drop(o); this.data.save(); return {}; }
    const why = this.cannot(o.from, o.give, o.gc) || this.cannot(o.to, o.get, o.wc);
    if (why) return { error: why };
    const a = this.data.player(o.from), b = this.data.player(o.to); // both fresh, nothing below reloads them
    if (a.inv.length - o.give.length + o.get.length > this.data.cap(a) || b.inv.length - o.get.length + o.give.length > this.data.cap(b)) return { error: 'One of the inventories is too full for this trade.' };
    const take = (p, ids) => { const out = p.inv.filter((x) => ids.includes(x.i)); p.inv = p.inv.filter((x) => !ids.includes(x.i)); return out; };
    const fromA = take(a, o.give), fromB = take(b, o.get);
    const put = (p, items) => { for (const it of items) { while (p.inv.some((x) => x.i === it.i)) it.i = crypto.randomBytes(4).toString('hex'); p.inv.push(it); } };
    put(a, fromB); put(b, fromA);
    a.coins += o.wc - o.gc; b.coins += o.gc - o.wc;
    this.drop(o);
    this.cache = null;
    this.data.saveNow();
    return {};
  }

  // privacy erase: offers go, originals keep their date but forget the person
  forget(uid) {
    const root = this.data.root();
    if (Array.isArray(root.trades)) root.trades = root.trades.filter((o) => o.from !== uid && o.to !== uid);
    if (Array.isArray(root.listings)) root.listings = root.listings.filter((l) => l.seller !== uid);
    for (const s of root.sales || []) { if (s.seller === uid) s.seller = null; if (s.buyer === uid) s.buyer = null; }
    for (const rec of Object.values(root.names || {})) if (rec.o === uid) rec.o = null;
    this.cache = null;
  }
}

module.exports = { Market, slugOf, nameOfSlug, TRADE_ROLLS, MAX_SIDE };
