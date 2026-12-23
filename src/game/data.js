// Where Username RNG inventories live: store.data.usernameRng (inside the JSON store (src/store.js)).
//   players[userId] = { inv: [{ i item id, n name, r rarity 0-5, k kind, t kept at }], rolls, counts [rolled per rarity], best { n name, r rarity } }
// Everything read back is cleaned first: a missing field, a wrong type or a half written record never throws, it just gets sane values.

const crypto = require('crypto');
const { classify, SPECIALS, canBeOriginal } = require('./generator');
const quests = require('./quests');
const extras = require('./extras');
const { RollLog } = require('./log');
const { MUTATIONS, valueOf, SHOP, TIMED, CHARGES, SLOT_STEP } = require('./value');
const { NAME_SET } = require('./names');
const { WORD_SET } = require('./words');
const { Market } = require('./market');

const MAX_INV = 500;
const TIER_COUNT = 8;
const VERSION = 6; // 6: war, kelex and flick are APEX. 5: real first names are their own kind. 4: 1 to 3 characters are Mythic, a Secret is one special character alone. 2: seven rarities
const MAX_HUNT = 25;
const DEFAULT_RULES = [0, 1, 1, 1, 1, 1, 1, 1]; // Auto Roll: 1 keeps that rarity, 0 sells it. Common is sold, the rest is kept. Secret and APEX are always kept.
const num = (v, def, min, max) => { const n = Number(v); if (!Number.isFinite(n)) return def; return Math.min(max, Math.max(min, Math.round(n))); };
const isId = (v) => /^\d{5,25}$/.test(String(v));
// letters and numbers, or exactly one special character on its own. Nothing ever mixes the two.
const isName = (v) => typeof v === 'string' && (/^[a-z0-9]{1,9}$/.test(v) || (v.length === 1 && SPECIALS.includes(v)));
const KEEP_FILTERS = ['words', 'names', 'numbers', 'letters', 'mixed', 'patterns', 'short', 'mutated', 'originals'];
const PATTERNS = ['same', 'block', 'pairs', 'palindrome', 'sequence'];
const START_PAY = [1, 2, 4, 10, 50, 200, 2000, 5000]; // Shards given once for rolls made before Shards existed
const capOf = (p) => MAX_INV + (p.slots || 0) * SLOT_STEP;
const mutOf = (v) => (MUTATIONS[v] ? v : 0);
const cleanKeep = (list) => KEEP_FILTERS.filter((f) => Array.isArray(list) && list.includes(f));
// does a roll match any of the Auto Roll "always keep" filters
function filterMatch(auto, roll, fresh) {
  const n = roll.name;
  const tests = {
    words: () => WORD_SET.has(n), names: () => NAME_SET.has(n), numbers: () => /^[0-9]+$/.test(n), letters: () => /^[a-z]+$/.test(n),
    mixed: () => /[a-z]/.test(n) && /[0-9]/.test(n), patterns: () => PATTERNS.includes(classify(n).kind), short: () => n.length <= 3,
    mutated: () => !!roll.m, originals: () => fresh,
  };
  return auto.keep.some((f) => tests[f]()) || (auto.min > 0 && valueOf(n, roll.m, fresh) >= auto.min);
}
const kindOf = (v) => String(v === undefined || v === null ? '' : v).replace(/[^a-z]/g, '').slice(0, 16);

function cleanItem(x) {
  if (!x || typeof x !== 'object' || !isName(x.n)) return null;
  const i = typeof x.i === 'string' && /^[a-f0-9]{8}$/.test(x.i) ? x.i : crypto.randomBytes(4).toString('hex');
  return { i, n: x.n, r: num(x.r, 0, 0, TIER_COUNT - 1), k: kindOf(x.k), t: num(x.t, 0, 0, 1e15), f: x.f ? 1 : 0, m: mutOf(x.m), o: x.o ? 1 : 0 };
}

// Auto Roll hunt list: exact names, names with * as a wildcard (ab*, *7, *cat*), or one special character on its own.
function cleanHunt(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (typeof raw !== 'string') continue;
    const s = raw.trim().toLowerCase().replace(/\*+/g, '*');
    if (!(isName(s) || /^[a-z0-9*]{1,9}$/.test(s)) || s === '*' || out.includes(s)) continue;
    out.push(s);
    if (out.length >= MAX_HUNT) break;
  }
  return out;
}
function cleanRules(list) {
  const out = DEFAULT_RULES.slice();
  if (Array.isArray(list)) for (let i = 0; i < TIER_COUNT; i++) if (list[i] !== undefined) out[i] = list[i] === 1 || list[i] === true ? 1 : 0;
  out[6] = 1; out[7] = 1; // a Secret or APEX is never sold by a rule
  return out;
}
function huntMatch(hunt, name) {
  for (const h of hunt) {
    if (!h.includes('*')) { if (h === name) return true; continue; }
    const re = new RegExp('^' + h.split('*').join('[a-z0-9]*') + '$'); // cleanHunt only lets letters and numbers sit next to a *
    if (re.test(name)) return true;
  }
  return false;
}

// a roll that is waiting for Keep or Leave. It is saved, so a restart of the bot never loses it.
function cleanPending(x) {
  if (!x || typeof x !== 'object' || !isName(x.n) || !/^[a-z0-9]{2,16}$/.test(String(x.id))) return null;
  const c = classify(x.n);
  return { id: String(x.id), n: x.n, r: c.tier, k: kindOf(c.kind), m: mutOf(x.m), luck: num(x.luck, 1, 1, 30), lucky: !!x.lucky, at: num(x.at, 0, 0, 1e15) };
}

function cleanPlayer(p) {
  const o = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
  const old = !(o.v >= 2); // from before the seven rarities: the top rarity moves up one place
  const stale = !(o.v >= VERSION); // saved under older rules: names are sorted again once
  const seen = new Set();
  const inv = [];
  const slots = num(o.slots, 0, 0, 5);
  for (const raw of Array.isArray(o.inv) ? o.inv : []) {
    const it = cleanItem(raw);
    if (!it || seen.has(it.i)) continue;
    if (stale) { const c = classify(it.n); it.r = c.tier; it.k = c.kind; }
    if (!canBeOriginal(it.r)) it.o = 0;
    seen.add(it.i); inv.push(it);
    if (inv.length >= capOf({ slots })) break;
  }
  const counts = [];
  for (let k = 0; k < TIER_COUNT; k++) counts.push(num(Array.isArray(o.counts) ? o.counts[k] : 0, 0, 0, 1e12));
  if (old) { counts[6] = counts[5]; counts[5] = 0; } // the old top rarity moved up one place
  const best = o.best && typeof o.best === 'object' && isName(o.best.n) ? { n: o.best.n, r: stale ? classify(o.best.n).tier : num(o.best.r, 0, 0, TIER_COUNT - 1) } : null;
  const au = o.auto && typeof o.auto === 'object' ? o.auto : {};
  let rules = au.rules;
  if (old && Array.isArray(rules)) rules = rules.slice(0, 5).concat([1, 1]);
  // XP is new: someone who already played starts with the XP their old rolls were worth
  const xp = num(o.xp, counts.reduce((a, c, k) => a + c * quests.XP[k], 0), 0, 1e15);
  const done = Array.isArray(o.done) ? [...new Set(o.done.filter((q) => quests.QUEST_IDS.has(q)))] : [];
  const coins = o.coins === undefined ? counts.reduce((a, c, k) => a + c * START_PAY[k], 0) : num(o.coins, 0, 0, 1e15);
  const fx = o.fx && typeof o.fx === 'object' ? o.fx : {};
  const sp = fx.speed || {};
  const who = o.who && typeof o.who.n === 'string' ? { n: o.who.n.slice(0, 40), a: typeof o.who.a === 'string' ? o.who.a.slice(0, 300) : null } : null;
  return { v: VERSION, inv, coins, slots, quick: num(o.quick, 0, 0, 3), who, hidden: o.hidden ? 1 : 0,
    fx: { speed: { m: num(sp.m, 0, 0, 3), until: num(sp.until, 0, 0, 1e15) }, luck: num(fx.luck, 0, 0, 1e6), mut: num(fx.mut, 0, 0, 1e6) }, xp, done, boosts: num(o.boosts, 0, 0, quests.MAX_BOOSTS), daily: num(o.daily, 0, 0, 1e9),
    bounty: extras.validBounty(o.bounty) ? { k: o.bounty.k, v: o.bounty.v } : null, bounties: num(o.bounties, 0, 0, 1e9), rolls: num(o.rolls, 0, 0, 1e12), sold: num(o.sold, 0, 0, 1e12), lucky: num(o.lucky, 0, 0, 1e12), counts, best, dry: { e: num(o.dry && o.dry.e, 0, 0, 1e6), l: num(o.dry && o.dry.l, 0, 0, 1e6) }, pending: cleanPending(o.pending),
    auto: { rules: cleanRules(rules), hunt: cleanHunt(au.hunt), keep: cleanKeep(au.keep), min: num(au.min, 0, 0, 1e9), seen: !!au.seen } };
}

class RngData {
  // store is src/store.js (or anything with .data and .touch())
  constructor(store, now = () => Date.now(), log = new RollLog()) { this.store = store; this.now = now; this.log = log; this.market = new Market(this); }

  cap(p) { return capOf(p); }

  root() {
    const d = this.store.data;
    if (!d.usernameRng || typeof d.usernameRng !== 'object' || Array.isArray(d.usernameRng)) d.usernameRng = {};
    if (!d.usernameRng.players || typeof d.usernameRng.players !== 'object' || Array.isArray(d.usernameRng.players)) d.usernameRng.players = {};
    return d.usernameRng;
  }

  save() { try { this.store.touch(); } catch { /* the store is best effort here */ } }
  // for the things that must not be lost, like Auto Roll settings and a kept Legendary: write to disk right now instead of in a few seconds
  saveNow() { if (this.now() - (this.flushed || 0) < 10000) return this.save(); this.flushed = this.now(); try { if (typeof this.store.flush === 'function') this.store.flush(); else this.store.touch(); } catch { /* the store is best effort here */ } }

  // the clean record for this person, created on first sight. The cleaned copy is always stored back, so a broken record repairs itself.
  player(id) {
    if (!isId(id)) return cleanPlayer(null);
    const root = this.root();
    const p = cleanPlayer(root.players[id]);
    root.players[id] = p;
    return p;
  }

  has(id) { return !!this.root().players[id]; }
  erase(id) { if (this.has(id)) { this.market.forget(id); delete this.root().players[id]; this.save(); } }

  setWho(id, name, avatar) {
    const p = this.player(id);
    if (p.who && p.who.n === name && p.who.a === avatar) return;
    p.who = { n: String(name || 'Player').slice(0, 40), a: avatar || null }; this.save();
  }
  setHidden(id, on) { const p = this.player(id); p.hidden = on ? 1 : 0; this.market.cache = null; this.save(); return p.hidden; }
  pay(id, amount) { const p = this.player(id); p.coins += amount; this.save(); return amount; }
  // one roll uses up one charge of each running potion
  spendCharges(id) { const p = this.player(id); const got = { luck: p.fx.luck > 0, mut: p.fx.mut > 0 }; if (got.luck) p.fx.luck--; if (got.mut) p.fx.mut--; return got; }

  buy(id, itemId) {
    const p = this.player(id);
    const item = SHOP.find((s) => s.id === itemId);
    if (!item) return { error: 'The shop does not sell that.' };
    const level = item.id === 'quick' ? p.quick : item.id === 'slots' ? p.slots : 0;
    const price = Array.isArray(item.price) ? item.price[level] : item.price;
    if (price === undefined) return { error: 'That upgrade is already maxed.' };
    if (p.coins < price) return { error: `You need ${price.toLocaleString('en-US')} Shards for that.` };
    if (item.id === 'boost' && p.boosts >= quests.MAX_BOOSTS) return { error: 'You cannot hold more boosts.' };
    p.coins -= price;
    if (TIMED[item.id]) {
      const t = TIMED[item.id], live = p.fx.speed.until > this.now() ? p.fx.speed : null;
      if (live && live.m > t.mult) { p.coins += price; return { error: 'A stronger speed potion is already running.' }; }
      p.fx.speed = { m: t.mult, until: (live && live.m === t.mult ? live.until : this.now()) + t.ms };
    } else if (item.id === 'luck') p.fx.luck += CHARGES;
    else if (item.id === 'mutagen') p.fx.mut += CHARGES;
    else if (item.id === 'boost') quests.addBoosts(p, 1);
    else if (item.id === 'quick') p.quick++;
    else p.slots++;
    this.saveNow();
    return { item };
  }

  // a roll happened, kept or not
  noteRoll(id, roll) {
    const p = this.player(id);
    p.rolls++;
    this.log.add(id, roll.tier, roll.name);
    if (roll.lucky) p.lucky++;
    p.counts[roll.tier]++;
    p.dry.e = roll.tier >= 3 ? 0 : p.dry.e + 1;
    p.dry.l = roll.tier >= 4 ? 0 : p.dry.l + 1;
    if (!p.best || roll.tier >= p.best.r) p.best = { n: roll.name, r: roll.tier };
    p.levelUp = quests.addXp(p, roll.tier); // not saved: cleanPlayer drops it
    this.save();
    return p;
  }

  // put a roll in the inventory. Returns { item } or { error }
  keep(id, roll) {
    const p = this.player(id);
    if (p.inv.length >= capOf(p)) return { error: 'full' };
    const item = { i: crypto.randomBytes(4).toString('hex'), n: roll.name, r: roll.tier, k: kindOf(roll.kind), t: this.now(), f: 0, m: mutOf(roll.m), o: 0 };
    if (this.market.claim(roll.name, id) && canBeOriginal(item.r)) item.o = 1; // the first keeper is always recorded
    p.inv.push(item);
    if (roll.tier >= 4) this.saveNow(); else this.save();
    return { item, count: p.inv.length };
  }

  noteSold(id) { const p = this.player(id); p.sold++; this.save(); return p; }

  setAuto(id, rules, hunt, keep, min) {
    const p = this.player(id);
    p.auto = { rules: cleanRules(rules), hunt: cleanHunt(hunt), keep: cleanKeep(keep), min: num(min, 0, 0, 1e9), seen: true };
    this.saveNow();
    return p.auto;
  }

  // the first time Auto Roll is used, its settings stay open from then on
  markAutoSeen(id) { const p = this.player(id); if (!p.auto.seen) { p.auto.seen = true; this.save(); } }

  // the waiting roll (Keep or Leave)
  setPending(id, roll, at) {
    const p = this.player(id);
    p.pending = { id: roll.id, n: roll.name, r: roll.tier, k: kindOf(roll.kind), m: mutOf(roll.m), luck: roll.luck || 1, lucky: !!roll.lucky, at };
    this.save();
  }
  getPending(id) { return this.player(id).pending; }
  clearPending(id) { const p = this.player(id); if (p.pending) { p.pending = null; this.save(); } }

  // finish any goals this player now meets
  settle(id) { const got = quests.settle(this.player(id)); if (got.length) this.save(); return got; }

  useBoost(id) { const p = this.player(id); if (p.boosts < 1) return false; p.boosts--; this.save(); return true; }

  claimDaily(id) {
    const p = this.player(id);
    const today = quests.dayOf(this.now());
    if (p.daily >= today) return false;
    p.daily = today; quests.addBoosts(p, quests.DAILY_BOOSTS); this.saveNow();
    return true;
  }

  // favorite a name (or take it back). A favorite can never be released.
  favorite(id, itemId) {
    const it = this.player(id).inv.find((x) => x.i === String(itemId));
    if (!it) return null;
    it.f = it.f ? 0 : 1; this.saveNow();
    return it;
  }

  // release every name of one rarity that is not a favorite. Returns the ids that went.
  releaseTier(id, tier) {
    const p = this.player(id);
    const out = p.inv.filter((x) => x.r === tier && !x.f);
    const gone = out.map((x) => x.i);
    const paid = out.reduce((a, x) => a + valueOf(x.n, x.m, !!x.o), 0);
    p.coins += paid;
    if (gone.length) { p.inv = p.inv.filter((x) => x.r !== tier || x.f); this.saveNow(); }
    return { gone, paid, count: p.inv.length };
  }

  release(id, itemId) {
    const p = this.player(id);
    const at = p.inv.findIndex((x) => x.i === String(itemId));
    if (at < 0 || p.inv[at].f) return null;
    const [gone] = p.inv.splice(at, 1);
    const paid = valueOf(gone.n, gone.m, !!gone.o);
    p.coins += paid;
    this.save();
    return { item: gone, paid, count: p.inv.length };
  }
}

module.exports = { RngData, cleanPending, cleanPlayer, cleanItem, cleanHunt, cleanRules, huntMatch, MAX_INV, MAX_HUNT, DEFAULT_RULES, isId, filterMatch, cleanKeep, KEEP_FILTERS };
