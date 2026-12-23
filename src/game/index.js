// Adds real odds, upgrades, titles and stacking luck on top of the game in index-base.js.
require('./originals'); // first, before index-base
const base = require('./index-base');
const { realOdds, canBeOriginal } = require('./generator');
const perks = require('./perks');
const withLive = require('./live'); // after perks: streak, chest, missions, combo, big pulls
const quests = require('./quests');

const MAX_LUCK = 100;
const SELLS = new Set(['rng_leave', 'rng_auto', 'rng_release', 'rng_clear']);

class Rng extends base.Rng {
  roll(r) {
    const out = super.roll(r);
    const holders = this.data.market.info(out.name).users;
    const odds = realOdds(out.tier, out.m, out.fresh, holders);
    const held = holders ? `${holders} ${holders === 1 ? 'holder' : 'holders'}` : 'no holders';
    return { ...out, label: `${out.label}. Real odds 1 in ${odds.toLocaleString('en-US')}, ${held}` };
  }

  // every source of luck multiplies: upgrades x title x Lucky Roll x boost x potion
  doRoll(userId, p, t, wantBoost = false) {
    const s = perks.stats(p);
    const n = p.rolls + 1;
    const lucky = n % 10 === 0;
    let luck = s.luck * (n % 100 === 0 ? 10 : lucky ? s.lucky : 1);
    const boost = !!(wantBoost && this.data.useBoost(userId));
    if (boost) luck *= quests.BOOST_LUCK;
    const potion = this.data.spendCharges(userId);
    if (potion.luck) luck *= 2;
    luck = Math.min(MAX_LUCK, Math.round(luck * 100) / 100);
    const r = this.rollFn(this.rand, { luck });
    return { ...r, luck, lucky, boost, potion: !!potion.luck, m: this.mutate((potion.mut ? 3 : 1) * s.mut), id: `${t.toString(36)}${(this.seq++ % 1296).toString(36)}` };
  }

  me(userId, got = []) {
    const out = super.me(userId, got);
    const p = this.data.player(userId);
    const s = perks.stats(p);
    const fx = out.me.fx;
    fx.potion = fx.speed;
    fx.potionLeft = fx.speedLeft;
    fx.speed = fx.potion * s.speed;
    if (!fx.speedLeft && s.speed > 1) fx.speedLeft = 86400000;
    out.me.luck = Math.min(MAX_LUCK, s.luck * (p.fx.luck > 0 ? 2 : 1));
    out.me.luckyMult = s.lucky;
    out.me.perks = { u: p.perks.u, t: p.perks.t, have: perks.unlocked(p) };
    return out;
  }

  state(userId) {
    const out = super.state(userId);
    return { ...out, ...perks.defs(), luck: { every: 10, mult: out.me.luckyMult } };
  }

  handle(conn, msg, send) {
    const userId = conn.user.id;
    // upgrades and titles travel as shop purchases, so the web layer needs no new actions
    if (msg.t === 'rng_buy' && /^(up|title):/.test(String(msg.item))) {
      const res = perks.buy(this.data, userId, msg.item);
      if (res.error) return send({ t: 'err', code: 'rng_shop', msg: res.error });
      if ('title' in res) return send({ t: 'rng_title', ...this.me(userId) });
      return send({ t: 'rng_bought', name: res.name, max: this.data.cap(this.data.player(userId)), ...this.me(userId) });
    }
    if (!SELLS.has(msg.t)) return super.handle(conn, msg, send);
    return super.handle(conn, msg, (out) => {
      if (out.paid > 0) {
        const p = this.data.player(userId);
        const extra = Math.round(out.paid * (perks.stats(p).shard - 1));
        if (extra > 0) {
          p.coins += extra;
          out.paid += extra;
          if (out.me) out.me.shards = p.coins;
          this.data.save();
        }
      }
      send(out);
    });
  }
}

module.exports = { ...base, Rng: withLive(Rng), canBeOriginal };
