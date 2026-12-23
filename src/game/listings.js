// The global name market: anyone can put a name up for a price in Shards, everyone sees it, anyone else can buy it.
// Stored beside the players in usernameRng: listings (what is for sale) and sales (the last sales).
// A listed name LEAVES the seller's inventory until it is bought or cancelled, so it can never be sold, traded or listed twice.
// Every function here is synchronous, so a sale can never half happen.
const crypto = require('crypto');
const { cleanItem, filterMatch, KEEP_FILTERS } = require('./data');
const { valueOf } = require('./value');
const { TRADE_ROLLS } = require('./market');

const MAX_LISTINGS = 20;
const MAX_PRICE = 1e9;
const PAGE = 24;
const MAX_SALES = 300;

const listings = (data) => { const r = data.root(); if (!Array.isArray(r.listings)) r.listings = []; return r.listings; };
const sales = (data) => { const r = data.root(); if (!Array.isArray(r.sales)) r.sales = []; return r.sales; };
const worth = (it) => valueOf(it.n, it.m || 0, !!it.o);
const newId = () => crypto.randomBytes(5).toString('hex');
const int = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
const changed = (data) => { data.market.cache = null; data.saveNow(); };

// put a name into an inventory under an id that is free there
function give(p, item) {
  while (p.inv.some((x) => x.i === item.i)) item.i = crypto.randomBytes(4).toString('hex');
  p.inv.push(item);
}

function list(data, uid, msg) {
  const p = data.player(uid);
  if (p.rolls < TRADE_ROLLS) return { error: `The market opens at ${TRADE_ROLLS} rolls.` };
  const price = int(msg.price);
  if (!price || price > MAX_PRICE) return { error: `Set a price from 1 to ${MAX_PRICE.toLocaleString('en-US')} Shards.` };
  if (listings(data).filter((l) => l.seller === uid).length >= MAX_LISTINGS) return { error: `You can have ${MAX_LISTINGS} names on the market at once.` };
  const at = p.inv.findIndex((x) => x.i === String(msg.i || ''));
  if (at < 0) return { error: 'That name is not in your inventory anymore.' };
  if (p.inv[at].f) return { error: 'Unfavorite that name before you list it.' };
  const [item] = p.inv.splice(at, 1);
  listings(data).push({ id: newId(), seller: uid, item, price, at: data.now() });
  changed(data);
  return { note: `${item.n} is on the market.` };
}

function cancel(data, uid, msg) {
  const all = listings(data);
  const at = all.findIndex((l) => l.id === String(msg.id || '') && l.seller === uid);
  if (at < 0) return { error: 'That listing is not there anymore.' };
  const p = data.player(uid);
  if (p.inv.length >= data.cap(p)) return { error: 'Your inventory is full. Make room first.' };
  const item = cleanItem(all[at].item);
  all.splice(at, 1);
  if (item) give(p, item);
  changed(data);
  return { note: 'Taken off the market.', reload: true };
}

function buy(data, uid, msg) {
  const all = listings(data);
  const at = all.findIndex((l) => l.id === String(msg.id || ''));
  if (at < 0) return { error: 'Somebody else got it first, or it was taken off.' };
  const l = all[at];
  if (l.seller === uid) return { error: 'That is your own listing.' };
  if (int(msg.price) !== l.price) return { error: 'The price changed. Look again.' };
  if (!data.has(l.seller)) { all.splice(at, 1); changed(data); return { error: 'That listing is not there anymore.' }; }
  const buyer = data.player(uid);
  if (buyer.rolls < TRADE_ROLLS) return { error: `The market opens at ${TRADE_ROLLS} rolls.` };
  if (buyer.coins < l.price) return { error: 'You do not have enough Shards.' };
  if (buyer.inv.length >= data.cap(buyer)) return { error: 'Your inventory is full. Make room first.' };
  const item = cleanItem(l.item);
  if (!item) { all.splice(at, 1); changed(data); return { error: 'That listing is broken and was removed.' }; }
  const seller = data.player(l.seller);
  all.splice(at, 1);
  buyer.coins -= l.price;
  seller.coins += l.price;
  item.f = 0; item.t = data.now();
  give(buyer, item);
  const log = sales(data);
  log.push({ seller: l.seller, buyer: uid, n: item.n, r: item.r, m: item.m, o: item.o, price: l.price, at: data.now() });
  if (log.length > MAX_SALES) log.splice(0, log.length - MAX_SALES);
  changed(data);
  return { note: `You bought ${item.n}.`, reload: true };
}

const SORTS = {
  new: (a, z) => z.at - a.at,
  old: (a, z) => a.at - z.at,
  cheap: (a, z) => a.price - z.price || z.v - a.v,
  dear: (a, z) => z.price - a.price || z.v - a.v,
  deal: (a, z) => a.price / Math.max(1, a.v) - z.price / Math.max(1, z.v), // cheapest compared to what it is worth
  rare: (a, z) => z.r - a.r || z.v - a.v,
  value: (a, z) => z.v - a.v,
  short: (a, z) => a.n.length - z.n.length || z.r - a.r,
  az: (a, z) => (a.n < z.n ? -1 : a.n > z.n ? 1 : a.price - z.price),
};

// search box: "cat" finds it anywhere, "ab*" or "*7" are wildcards, "@sam" searches by seller
function matcher(q) {
  const s = String(q || '').trim().toLowerCase().slice(0, 32);
  if (!s) return () => true;
  if (s.length > 1 && s[0] === '@') return (row) => !row.seller.hidden && row.seller.name.toLowerCase().includes(s.slice(1));
  if (!s.includes('*')) return (row) => row.n.includes(s);
  const parts = s.split(/\*+/); // matched by hand: a pattern typed by a player is never turned into a regular expression
  return (row) => {
    const n = row.n, first = parts[0], last = parts[parts.length - 1];
    if (!n.startsWith(first) || !n.endsWith(last) || n.length < first.length + last.length) return false;
    let pos = first.length;
    for (const part of parts.slice(1, -1)) { const i = n.indexOf(part, pos); if (i < 0) return false; pos = i + part.length; }
    return pos <= n.length - last.length;
  };
}

function browse(data, uid, msg) {
  const me = data.player(uid);
  const coins = me.coins;
  const all = listings(data);
  const mineCount = all.filter((l) => l.seller === uid).length;
  const base = { view: ['mine', 'history'].includes(msg.view) ? msg.view : 'all', mineCount, max: MAX_LISTINGS, need: TRADE_ROLLS, maxPrice: MAX_PRICE };
  const recent = sales(data).slice().reverse();
  const short = (s) => ({ n: s.n, r: s.r, m: s.m, o: s.o, price: s.price, at: s.at });
  if (base.view === 'history') {
    const history = recent.filter((s) => s.seller === uid || s.buyer === uid).slice(0, 50)
      .map((s) => ({ ...short(s), sold: s.seller === uid, with: data.market.person(s.seller === uid ? s.buyer : s.seller).name }));
    return { ...base, history, rows: [], total: 0, page: 0, pages: 1 };
  }
  const tier = msg.tier === undefined || msg.tier === null || msg.tier === '' ? -1 : Number(msg.tier);
  const kind = KEEP_FILTERS.includes(msg.kind) ? msg.kind : '';
  const len = int(msg.len), min = int(msg.min), max = int(msg.max);
  const find = matcher(msg.q);
  const rows = [];
  for (const l of all) {
    const it = l && cleanItem(l.item);
    if (!it || (base.view === 'mine' && l.seller !== uid)) continue;
    if ((tier >= 0 && it.r !== tier) || (len && it.n.length !== len) || (min && l.price < min) || (max && l.price > max)) continue;
    if (msg.affordable && (l.price > coins || l.seller === uid)) continue;
    if (kind && !filterMatch({ keep: [kind], min: 0 }, { name: it.n, m: it.m }, !!it.o)) continue;
    const row = { id: l.id, n: it.n, r: it.r, m: it.m, o: it.o, v: worth(it), price: l.price, at: l.at, mine: l.seller === uid, seller: data.market.person(l.seller) };
    if (find(row)) rows.push(row);
  }
  rows.sort(SORTS[Object.prototype.hasOwnProperty.call(SORTS, msg.sort) ? msg.sort : 'new']);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const page = Math.min(pages - 1, int(msg.page));
  return { ...base, rows: rows.slice(page * PAGE, (page + 1) * PAGE), total: rows.length, page, pages, recent: recent.slice(0, 8).map(short) };
}

// one request from web.js. The answer is always rng_mk or err.
function handle(rng, uid, msg) {
  const data = rng.data;
  const act = { rng_mk_list: list, rng_mk_cancel: cancel, rng_mk_buy: buy }[msg.t];
  const res = act ? act(data, uid, msg) : {};
  if (res.error) return { t: 'err', code: 'rng_market', msg: res.error };
  return { t: 'rng_mk', ...browse(data, uid, msg), ...res, ...rng.me(uid) };
}

module.exports = { handle, list, cancel, buy, browse, MAX_LISTINGS, MAX_PRICE, PAGE };
