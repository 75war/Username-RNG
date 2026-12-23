// Reasons to come back: login streak, free chest, daily missions, a combo bonus and a live feed of big pulls.
// The server decides everything. Saved on the player as live: {...}. Nothing here costs money.
// Load after perks.js (it wraps RngData.player the same way).
const { RngData, isId } = require('./data');
const { Market } = require('./market');
const { classify } = require('./generator');
const quests = require('./quests');

const CHEST_MS = 3 * 3600000;
const FEED_SIZE = 30;
const FEED_TIER = 4; // Legendary and better
const STREAK = [{ s: 100 }, { s: 150 }, { b: 2 }, { s: 300 }, { b: 3 }, { s: 500 }, { s: 1000, b: 5 }];
const MISSIONS = {
  roll100: { k: 'roll', goal: 100, text: 'Roll 100 names', s: 200 },
  roll300: { k: 'roll', goal: 300, text: 'Roll 300 names', s: 500 },
  rare10: { k: 'rare', goal: 10, text: 'Roll 10 Rare or better', s: 250 },
  epic3: { k: 'epic', goal: 3, text: 'Roll 3 Epic or better', s: 300 },
  sell50: { k: 'sell', goal: 50, text: 'Sell 50 names', s: 150, b: 1 },
  keep10: { k: 'keep', goal: 10, text: 'Keep 10 names', s: 150, b: 1 },
};
const missionsOf = (day) => [['roll100', 'roll300'][day % 2], ['rare10', 'epic3'][Math.floor(day / 2) % 2], ['sell50', 'keep10'][day % 2]];

// more long term goals, added to the ones in quests.js
const sum = (p, tier) => p.counts.slice(tier).reduce((a, b) => a + b, 0);
for (const q of [
  ['r25000', 'Roll 25,000 names', 25000, (p) => p.rolls, 30],
  ['r100000', 'Roll 100,000 names', 100000, (p) => p.rolls, 50],
  ['epic100', 'Roll 100 Epic or better', 100, (p) => sum(p, 3), 10],
  ['legend10', 'Roll 10 Legendary or better', 10, (p) => sum(p, 4), 10],
  ['keep500', 'Hold 500 names', 500, (p) => p.inv.length, 15],
]) if (!quests.QUEST_IDS.has(q[0])) { quests.QUESTS.push(q); quests.QUEST_IDS.add(q[0]); }

const num = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 1e15) : 0; };
function clean(x) {
  const o = x && typeof x === 'object' ? x : {};
  const prog = {};
  for (const k of ['roll', 'rare', 'epic', 'sell', 'keep']) prog[k] = num(o.prog && o.prog[k]);
  return { day: num(o.day), streak: num(o.streak), chestAt: num(o.chestAt), md: num(o.md), prog,
    got: Array.isArray(o.got) ? o.got.filter((id) => Object.prototype.hasOwnProperty.call(MISSIONS, id)) : [], heat: num(o.heat), best: num(o.best) };
}

const player = RngData.prototype.player;
RngData.prototype.player = function (id) {
  const raw = isId(id) ? this.root().players[id] : null;
  const kept = clean(raw && raw.live);
  const p = player.call(this, id);
  p.live = kept;
  return p;
};

// a privacy erase also takes the person out of the feed
const forget = Market.prototype.forget;
Market.prototype.forget = function (uid) {
  const root = this.data.root();
  if (Array.isArray(root.feed)) root.feed = root.feed.filter((f) => f.u !== uid);
  return forget.call(this, uid);
};

// missions start over each day (UTC, same as the daily gift)
function today(l, day) {
  if (l.md === day) return;
  l.md = day; l.got = []; l.prog = clean(null).prog;
}
const streakAlive = (l, day) => (l.day && day - l.day <= 2 ? l.streak : 0); // one missed day is forgiven

function withLive(Rng) {
  return class extends Rng {
    snapshot(userId) {
      const l = this.data.player(userId).live;
      const now = this.now(), day = quests.dayOf(now);
      today(l, day); // on this copy only, saved when progress is made
      const claimed = l.day === day;
      return {
        heat: l.heat, best: l.best,
        streak: streakAlive(l, day), canClaim: !claimed, calendar: STREAK,
        chestIn: Math.max(0, l.chestAt + CHEST_MS - now),
        missions: missionsOf(day).map((id) => {
          const m = MISSIONS[id];
          return { id, text: m.text, goal: m.goal, have: Math.min(m.goal, l.prog[m.k]), s: m.s, b: m.b || 0, done: l.got.includes(id) };
        }),
      };
    }

    me(userId, got = []) {
      const out = super.me(userId, got);
      out.live = this.snapshot(userId);
      return out;
    }

    // every roll, manual or Auto, passes through here once
    after(userId, name, t) {
      const p = this.data.player(userId), l = p.live;
      const tier = classify(name).tier;
      today(l, quests.dayOf(this.now()));
      l.prog.roll++;
      if (tier >= 2) l.prog.rare++;
      if (tier >= 3) l.prog.epic++;
      l.heat = tier >= 1 ? l.heat + 1 : 0;
      if (l.heat > l.best) l.best = l.heat;
      if (l.heat >= 2) p.coins += Math.min(100, (l.heat - 1) * 10);
      if (tier >= FEED_TIER) {
        const root = this.data.root();
        root.feed = [{ u: userId, n: name, r: tier, at: this.now() }, ...(Array.isArray(root.feed) ? root.feed : [])].slice(0, FEED_SIZE);
      }
      this.data.save();
      return super.after(userId, name, t);
    }

    feed() {
      const list = this.data.root().feed;
      const out = [];
      for (const f of Array.isArray(list) ? list : []) {
        if (!this.data.has(f.u)) continue;
        const who = this.data.market.person(f.u);
        if (who.hidden) continue;
        out.push({ who: who.name, n: f.n, r: f.r, at: f.at });
        if (out.length >= 12) break;
      }
      return out;
    }

    // count sells and keeps from the replies of the normal actions
    count(userId, out) {
      let sell = 0, keep = 0;
      if (out.t === 'rng_left' || out.t === 'rng_released') sell = 1;
      else if (out.t === 'rng_cleared') sell = (out.gone || []).length;
      else if (out.t === 'rng_kept') keep = 1;
      else if (out.t === 'rng_auto') { if (out.act === 'keep') keep = 1; else sell = 1; }
      if (!sell && !keep) return;
      const l = this.data.player(userId).live;
      today(l, quests.dayOf(this.now()));
      l.prog.sell += sell; l.prog.keep += keep;
      this.data.save();
      out.live = this.snapshot(userId);
    }

    handle(conn, msg, send) {
      const userId = conn.user.id;
      if (!String(msg.t).startsWith('rng_live_')) {
        return super.handle(conn, msg, (out) => { if (out.t !== 'err') this.count(userId, out); send(out); });
      }
      const err = (text) => send({ t: 'err', code: 'rng_live', msg: text });
      if (!isId(userId)) return err('Sign in to play.');
      if (msg.t === 'rng_live_feed') return send({ t: 'rng_live', feed: this.feed() });

      const p = this.data.player(userId), l = p.live;
      const now = this.now(), day = quests.dayOf(now);
      // 'rng_left' makes the page refresh its numbers and show the text, without its own message
      const done = (text) => { this.data.saveNow(); return send({ t: 'rng_left', ...this.me(userId, [text]) }); };
      const pay = (s, b) => {
        if (s) p.coins += s;
        if (b) quests.addBoosts(p, b);
        return [s ? `+${s} Shards` : '', b ? `+${b} ${b === 1 ? 'boost' : 'boosts'}` : ''].filter(Boolean).join(' and ');
      };

      if (msg.t === 'rng_live_daily') {
        if (l.day === day) return err('Already claimed. Come back tomorrow.');
        l.streak = streakAlive(l, day) + 1; l.day = day;
        const r = STREAK[(l.streak - 1) % STREAK.length];
        return done(`Day ${l.streak} streak: ${pay(r.s, r.b)}`);
      }
      if (msg.t === 'rng_live_chest') {
        if (l.chestAt + CHEST_MS > now) return err('The chest is not ready yet.');
        l.chestAt = now;
        const x = this.chance(100);
        let text;
        if (x < 60) text = pay(80 + this.chance(171), 0);
        else if (x < 80) text = pay(0, 2);
        else if (x < 92) { p.fx.luck += 10; text = '2x luck for 10 rolls'; } else { p.fx.mut += 10; text = '3x mutations for 10 rolls'; }
        return done(`Chest: ${text}`);
      }
      if (msg.t === 'rng_live_mission') {
        today(l, day);
        const id = String(msg.id || ''), m = MISSIONS[id];
        if (!missionsOf(day).includes(id) || l.got.includes(id) || l.prog[m.k] < m.goal) return err('That mission is not ready.');
        l.got.push(id);
        return done(`Mission done: ${pay(m.s, m.b)}`);
      }
      return err('Unknown action.');
    }
  };
}

module.exports = withLive;
Object.assign(module.exports, { CHEST_MS, STREAK, MISSIONS, missionsOf, clean });
