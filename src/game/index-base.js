// Username RNG, one door: new Rng(deps).handle(conn, msg, send)
// It is a game on the website (/rng, /usernamerng, /userrng): web.js turns each /api/rng request into one of the messages below.
//
// Open to everyone who is signed in. The id comes from the login, never from the message.
//
// The server rolls, the page only plays the animation. A roll waits (saved, so even a restart of the bot keeps it) until it is kept or left,
// so closing the page mid roll and opening it again shows the same roll with the Keep and Leave buttons.
//
// LUCK: every 10th roll is a Lucky Roll with x2 luck. The server counts it from the saved roll total, so it survives restarts and
// Auto Roll rolls count too. Everything (counts, lucky rolls, inventory, Auto Roll rules, hunts, a waiting roll) is saved.
//
// Auto Roll opens after 100 rolls (checked here). rng_auto rolls once and applies the saved rules on the spot: a name that matches the
// hunt list is always kept, otherwise the rule for its rarity says keep or sell (sell just discards it and counts it).
//
// Progress (XP, levels, goals, boosts, daily gift) lives in quests.js. A boost is only spent on a manual roll that asks for it,
// and never on a roll that already has more luck than the boost gives.
//
// Messages in:  rng_open | rng_roll { boost? } | rng_keep { id } | rng_leave { id } | rng_release { i } | rng_auto | rng_auto_set { rules, hunt }
//               rng_fav { i } | rng_clear { tier } | rng_daily | rng_catch { id } | rng_index { tier, before? }
// Messages out: rng_state | rng_roll | rng_kept | rng_left | rng_released | rng_auto | rng_auto_saved | rng_fav | rng_cleared | rng_daily | rng_caught
//               rng_index | err { code: 'rng_...' }

const generator = require('./generator');
const { RngData, huntMatch, filterMatch, isId } = require('./data');
const value = require('./value');
const quests = require('./quests');
const extras = require('./extras');
const crypto = require('crypto');

const row = (x) => [x.i, x.n, x.r, x.k, x.t, x.f || 0, x.m || 0, x.o || 0, value.valueOf(x.n, x.m, !!x.o)];

const ROLL_GAP_MS = 200;
const AUTO_UNLOCK = 25;    // rolls needed before Auto Roll opens, counted by the server
const AUTO_GAP_MS = 100;

class Rng {
  // deps (all optional, replaced in tests): { store, data, roll(rand?), now(), rand }
  constructor(deps = {}) {
    this.now = deps.now || (() => Date.now());
    this.data = deps.data || new RngData(deps.store || require('../store'), this.now);
    this.rollFn = deps.roll || generator.roll;
    this.rand = deps.rand || undefined;
    this.mutate = deps.mutate || value.mutate;
    this.lastRoll = new Map(); // user id -> time
    this.seq = 0;
    this.chance = deps.chance || extras.chance; // for bounties and falling stars
    this.stars = new Map(); // user id -> { id, until }
  }


  roll(r) {
    const fresh = generator.canBeOriginal(r.tier) && !this.data.market.taken(r.name);
    return { id: r.id, len: r.len, name: r.name, tier: r.tier, kind: r.kind, label: r.label, luck: r.luck || 1, lucky: !!r.lucky, boost: !!r.boost, potion: !!r.potion,
      m: r.m || 0, fresh, sell: value.valueOf(r.name, r.m || 0), worth: value.valueOf(r.name, r.m || 0, fresh) };
  }

  // progress for the page, plus the goals that were just finished
  me(userId, got = []) {
    const p = this.data.player(userId);
    if (!p.bounty) { p.bounty = extras.newBounty(this.chance); this.data.save(); }
    const more = { bounty: extras.bountyText(p.bounty), bounties: p.bounties, meter: p.rolls % extras.METER, every: extras.METER };
    const speed = p.fx.speed.until > this.now() ? p.fx.speed : { m: 1, until: 0 };
    const fx = { speed: speed.m || 1, speedLeft: speed.until ? speed.until - this.now() : 0, luck: p.fx.luck, mut: p.fx.mut };
    return { me: { ...quests.summary(p, this.now()), ...more, shards: p.coins, cap: this.data.cap(p), quick: p.quick, slots: p.slots, hidden: p.hidden, fx }, got };
  }

  // after a roll is counted: bounty and meter, and maybe a falling star. Also finishes any goals.
  after(userId, name, t) {
    const p = this.data.player(userId);
    const got = [...extras.onRoll(p, name, this.chance), ...this.data.settle(userId)];
    this.data.save();
    const live = this.stars.get(userId);
    let star;
    if ((!live || live.until < t) && this.chance(extras.STAR_ODDS) === 0) {
      star = crypto.randomBytes(4).toString('hex');
      this.stars.set(userId, { id: star, until: t + extras.STAR_MS });
    }
    return { ...this.me(userId, got), ...(star ? { star } : {}) };
  }

  // the waiting roll, from the saved record, shaped like a roll
  pendingOf(userId) {
    const p = this.data.getPending(userId);
    if (!p) return null;
    const c = generator.classify(p.n);
    return { id: p.id, roll: { id: p.id, name: p.n, len: p.n.length, tier: c.tier, kind: c.kind, label: c.label, luck: p.luck, lucky: p.lucky, m: p.m } };
  }

  // roll for this person: works out if it is a Lucky Roll (every 10th), rolls with that luck, counts it
  doRoll(userId, p, t, wantBoost = false) {
    let luck = generator.luckFor(p.rolls + 1);
    const lucky = luck > 1;
    let boost = false;
    if (wantBoost && luck < quests.BOOST_LUCK && this.data.useBoost(userId)) { luck = quests.BOOST_LUCK; boost = true; }
    const potion = this.data.spendCharges(userId);
    if (potion.luck) luck *= 2;
    const floor = p.dry.l + 1 >= generator.PITY.legendary ? 4 : p.dry.e + 1 >= generator.PITY.epic ? 3 : 0;
    const r = this.rollFn(this.rand, { luck, floor });
    return { ...r, luck, lucky, boost, potion: !!potion.luck, m: this.mutate(potion.mut ? 3 : 1), id: `${t.toString(36)}${(this.seq++ % 1296).toString(36)}` };
  }

  state(userId) {
    const got = this.data.settle(userId);
    const p = this.data.player(userId);
    const waiting = this.pendingOf(userId);
    return {
      t: 'rng_state', max: this.data.cap(p),
      mutations: value.MUTATIONS.map((x) => x && { name: x.name, mult: x.mult, odds: x.odds }), shop: value.SHOP, odds: generator.TIERS.map((x, i) => generator.oddsOf(i)),
      tiers: generator.TIERS.map((x) => ({ id: x.id, name: x.name, how: x.how })), labels: generator.LABELS,
      // newest first, as small arrays so a full inventory still fits in one message
      inv: p.inv.slice().reverse().map(row),
      ...this.me(userId, got),
      stats: { rolls: p.rolls, sold: p.sold, lucky: p.lucky, counts: p.counts, best: p.best, dry: p.dry },
      pity: generator.PITY,
      luck: { every: generator.LUCKY_EVERY, mult: generator.LUCKY_LUCK },
      auto: { unlock: AUTO_UNLOCK, ...p.auto },
      pending: waiting ? this.roll(waiting.roll) : null,
    };
  }

  trades(userId) {
    return { t: 'rng_trades', trades: this.data.market.list(userId).map((o) => ({ ...o, give: o.give.map(row), get: o.get.map(row) })), ...this.me(userId) };
  }

  // conn is { user: { id } }, send(obj) answers that one request
  handle(conn, msg, send) {
    const userId = conn.user.id;
    const err = (code, text) => send({ t: 'err', code, msg: text });
    if (!isId(userId)) return err('rng_login', 'Sign in to play.');
    switch (msg.t) {
      case 'rng_open': return send(this.state(userId));
      case 'rng_roll': {
        if (this.pendingOf(userId)) return err('rng_pending', 'Keep or leave your last roll first.');
        const t = this.now();
        if (t - (this.lastRoll.get(userId) || 0) < ROLL_GAP_MS) return err('rng_slow', 'One roll at a time.');
        this.lastRoll.set(userId, t);
        const roll = this.doRoll(userId, this.data.player(userId), t, msg.boost === true);
        this.data.noteRoll(userId, roll);
        this.data.setPending(userId, roll, t);
        const more = this.after(userId, roll.name, t);
        return send({ t: 'rng_roll', roll: this.roll(roll), dry: this.data.player(userId).dry, ...more });
      }
      case 'rng_keep': {
        const p = this.pendingOf(userId);
        if (!p || p.id !== String(msg.id || '')) return err('rng_none', 'That roll is not waiting anymore.');
        const res = this.data.keep(userId, p.roll);
        if (res.error) return err('rng_full', `Your inventory is full (${this.data.cap(this.data.player(userId))}). Sell some names first.`);
        this.data.clearPending(userId);
        const got = this.data.settle(userId);
        return send({ t: 'rng_kept', id: p.id, item: row(res.item), count: res.count, ...this.me(userId, got) });
      }
      case 'rng_leave': {
        const p = this.pendingOf(userId);
        if (!p || p.id !== String(msg.id || '')) return err('rng_none', 'That roll is not waiting anymore.');
        this.data.clearPending(userId);
        const paid = this.data.pay(userId, value.valueOf(p.roll.name, p.roll.m));
        return send({ t: 'rng_left', id: p.id, paid, ...this.me(userId) });
      }
      case 'rng_auto': {
        const p = this.data.player(userId);
        if (p.rolls < AUTO_UNLOCK) return err('rng_locked', `Auto Roll unlocks at ${AUTO_UNLOCK} rolls.`);
        if (this.pendingOf(userId)) return err('rng_pending', 'Keep or leave your last roll first.');
        const t = this.now();
        if (t - (this.lastRoll.get(userId) || 0) < AUTO_GAP_MS) return err('rng_slow', 'One roll at a time.');
        if (p.inv.length >= this.data.cap(p)) return err('rng_full', `Your inventory is full (${this.data.cap(p)}). Auto Roll stopped.`);
        this.lastRoll.set(userId, t);
        const roll = this.doRoll(userId, p, t, msg.boost === true);
        this.data.noteRoll(userId, roll);
        this.data.markAutoSeen(userId);
        const hunt = huntMatch(p.auto.hunt, roll.name);
        const matched = !hunt && filterMatch(p.auto, roll, !this.data.market.taken(roll.name));
        const keep = hunt || matched || p.auto.rules[roll.tier] === 1 || roll.tier === generator.APEX; // an APEX is never sold
        const shown = this.roll(roll); // before keeping, so "never owned before" is still true
        const res = keep ? this.data.keep(userId, roll) : null;
        let paid = 0;
        if (!keep) { this.data.noteSold(userId); paid = this.data.pay(userId, shown.sell); }
        const out = { t: 'rng_auto', dry: this.data.player(userId).dry, roll: shown, act: keep ? 'keep' : 'sell', hunt, matched, paid, ...this.after(userId, roll.name, t) };
        if (keep) Object.assign(out, { item: row(res.item), count: res.count });
        return send(out);
      }
      case 'rng_auto_set': {
        if (this.data.player(userId).rolls < AUTO_UNLOCK) return err('rng_locked', `Auto Roll unlocks at ${AUTO_UNLOCK} rolls.`);
        const a = this.data.setAuto(userId, msg.rules, msg.hunt, msg.keep, msg.min);
        return send({ t: 'rng_auto_saved', auto: { unlock: AUTO_UNLOCK, ...a } });
      }
      case 'rng_index': {
        const tier = Number(msg.tier);
        if (!Number.isInteger(tier) || tier < 0 || tier >= generator.TIERS.length) return err('rng_unknown', 'Unknown rarity.');
        const page = this.data.log.page(userId, tier, msg.before);
        return send({ t: 'rng_index', tier, first: msg.before === undefined || msg.before === null, total: this.data.player(userId).counts[tier], ...page });
      }
      case 'rng_release': {
        const res = this.data.release(userId, String(msg.i || ''));
        if (!res) return err('rng_gone', 'That name is a favorite or is not in your inventory anymore.');
        return send({ t: 'rng_released', i: res.item.i, count: res.count, paid: res.paid, ...this.me(userId) });
      }
      case 'rng_fav': {
        const it = this.data.favorite(userId, String(msg.i || ''));
        if (!it) return err('rng_gone', 'That name is not in your inventory anymore.');
        return send({ t: 'rng_fav', i: it.i, f: it.f });
      }
      case 'rng_clear': {
        const tier = Number(msg.tier);
        if (!Number.isInteger(tier) || tier < 0 || tier >= generator.TIERS.length) return err('rng_unknown', 'Unknown rarity.');
        return send({ t: 'rng_cleared', ...this.data.releaseTier(userId, tier), ...this.me(userId) });
      }
      case 'rng_daily': {
        if (!this.data.claimDaily(userId)) return err('rng_daily', 'Already claimed. Come back tomorrow.');
        return send({ t: 'rng_daily', ...this.me(userId) });
      }
      case 'rng_catch': {
        const s = this.stars.get(userId);
        if (!s || s.id !== String(msg.id || '') || s.until < this.now()) return err('rng_missed', 'That star is gone.');
        this.stars.delete(userId);
        const amount = this.chance(10) === 0 ? 3 : 1;
        quests.addBoosts(this.data.player(userId), amount); this.data.save();
        return send({ t: 'rng_caught', amount, ...this.me(userId) });
      }
      case 'rng_buy': {
        const res = this.data.buy(userId, String(msg.item || ''));
        if (res.error) return err('rng_shop', res.error);
        return send({ t: 'rng_bought', name: res.item.name, max: this.data.cap(this.data.player(userId)), ...this.me(userId) });
      }
      case 'rng_board': return send({ t: 'rng_board', ...this.data.market.board(String(msg.by || '')) });
      case 'rng_privacy': return send({ t: 'rng_privacy', hidden: this.data.setHidden(userId, msg.hidden === true) });
      case 'rng_players': return send({ t: 'rng_players', players: this.data.market.find(userId, msg.q) });
      case 'rng_peek': {
        const other = this.data.market.peek(String(msg.id || ''));
        if (!other || other.id === userId) return err('rng_trade', 'That player cannot be traded with.');
        return send({ t: 'rng_peek', player: { id: other.id, name: other.name, avatar: other.avatar, inv: other.inv.map(row) } });
      }
      case 'rng_trades': return send(this.trades(userId));
      case 'rng_trade_send': {
        const res = this.data.market.send(userId, msg);
        if (res.error) return err('rng_trade', res.error);
        return send({ ...this.trades(userId), note: 'Offer sent.' });
      }
      case 'rng_trade_answer': {
        const act = ['accept', 'decline', 'cancel'].includes(msg.act) ? msg.act : 'decline';
        const res = this.data.market.answer(userId, msg.tid, act);
        if (res.error) return err('rng_trade', res.error);
        return send({ ...this.trades(userId), note: act === 'accept' ? 'Trade done.' : 'Offer removed.', reload: act === 'accept' });
      }
      default: return err('rng_unknown', 'Unknown action.');
    }
  }
}

module.exports = { Rng, ROLL_GAP_MS, AUTO_UNLOCK, AUTO_GAP_MS };
