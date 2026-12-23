// Upgrade tree, titles and stacking luck. Saved on the player as perks: { u: { nodeId: level }, t: equipped title }.
const { RngData, isId } = require('./data');
const { Market } = require('./market');

// req: [node, level needed]. costs: Shards per level.
const TREE = [
  { id: 'luck1', branch: 'Luck', name: 'Lucky Charm', how: '+0.5x luck per level', costs: [50, 100, 175, 250, 350, 500, 700, 950, 1250, 1600] },
  { id: 'luck2', branch: 'Luck', name: 'Fortune', how: '+1x luck per level', req: ['luck1', 3], costs: [600, 1200, 2000, 3000, 4500] },
  { id: 'gold', branch: 'Luck', name: 'Golden Touch', how: 'Lucky Rolls +0.5x stronger per level', req: ['luck2', 2], costs: [1500, 3500, 7000] },
  { id: 'speed1', branch: 'Speed', name: 'Fast Hands', how: '+15% roll speed per level', costs: [60, 120, 200, 300, 450, 650, 900, 1200] },
  { id: 'speed2', branch: 'Speed', name: 'Overdrive', how: '+25% roll speed per level', req: ['speed1', 4], costs: [900, 1800, 3200, 5000] },
  { id: 'shard', branch: 'Profit', name: 'Shard Magnet', how: '+20% Shards from selling per level', costs: [60, 120, 220, 350, 500, 700, 950, 1300, 1700, 2200] },
  { id: 'mut', branch: 'Profit', name: 'Mutation Lab', how: '+0.25x mutation chance per level', req: ['shard', 3], costs: [400, 800, 1400, 2200, 3200, 4500] },
];
const TITLES = [
  { id: 'rookie', name: 'Rookie', buff: '1.25x Luck', need: 'Free', luck: 1.25, ok: () => true },
  { id: 'grinder', name: 'Grinder', buff: '2x Speed', need: '500 rolls', speed: 2, ok: (p) => p.rolls >= 500 },
  { id: 'hunter', name: 'Lucky Hunter', buff: '2x Luck', need: '2,000 rolls', luck: 2, ok: (p) => p.rolls >= 2000 },
  { id: 'merchant', name: 'Merchant', buff: '1.5x Shards', need: 'Sell 200 names', shard: 1.5, ok: (p) => p.sold >= 200 },
  { id: 'collector', name: 'Collector', buff: '2.5x Luck', need: 'Roll a Legendary', luck: 2.5, ok: (p) => p.counts.slice(4).some((c) => c > 0) },
  { id: 'mythic', name: 'Mythic Soul', buff: '3x Mutations', need: 'Roll a Mythic', mut: 3, ok: (p) => p.counts[5] > 0 },
  { id: 'secret', name: 'Secret Keeper', buff: '4x Luck', need: 'Roll a Secret', luck: 4, ok: (p) => p.counts[6] > 0 },
  { id: 'apex', name: 'APEX', buff: '5x Luck, 2x Speed', need: 'Roll an APEX', luck: 5, speed: 2, ok: (p) => p.counts[7] > 0 },
];

function clean(x) {
  const u = {};
  for (const n of TREE) {
    const lv = Math.floor(Number(x && x.u && x.u[n.id]) || 0);
    if (lv > 0) u[n.id] = Math.min(lv, n.costs.length);
  }
  return { u, t: x && TITLES.some((t) => t.id === x.t) ? x.t : '' };
}

// cleanPlayer drops fields it does not know, so perks are carried over here
const original = RngData.prototype.player;
RngData.prototype.player = function (id) {
  const raw = isId(id) ? this.root().players[id] : null;
  const kept = clean(raw && raw.perks);
  const p = original.call(this, id);
  p.perks = kept;
  return p;
};
// show the equipped title beside the name on leaderboards, name pages and trades
const person = Market.prototype.person;
Market.prototype.person = function (uid) {
  const out = person.call(this, uid);
  const p = uid && this.players()[uid];
  const t = !out.hidden && p && p.perks && TITLES.find((x) => x.id === p.perks.t);
  return t ? { ...out, name: `${out.name} [${t.name}]` } : out;
};

function stats(p) {
  const u = p.perks.u;
  const lv = (id) => u[id] || 0;
  const t = TITLES.find((x) => x.id === p.perks.t && x.ok(p)) || {};
  return {
    luck: (1 + 0.5 * lv('luck1') + lv('luck2')) * (t.luck || 1),
    lucky: 2 + 0.5 * lv('gold'),
    speed: (1 + 0.15 * lv('speed1') + 0.25 * lv('speed2')) * (t.speed || 1),
    shard: (1 + 0.2 * lv('shard')) * (t.shard || 1),
    mut: (1 + 0.25 * lv('mut')) * (t.mut || 1),
  };
}

// what: "up:<node>", "up:<node>:max" or "title:<id>" (empty id takes it off)
function buy(data, userId, what) {
  const [type, id, all] = String(what).split(':');
  const p = data.player(userId);
  if (type === 'title') {
    const t = TITLES.find((x) => x.id === id);
    if (id && (!t || !t.ok(p))) return { error: 'You have not unlocked that title.' };
    p.perks.t = id || '';
    data.market.cache = null;
    data.saveNow();
    return { title: t ? t.name : '' };
  }
  const n = TREE.find((x) => x.id === id);
  if (!n) return { error: 'Unknown upgrade.' };
  if (n.req && (p.perks.u[n.req[0]] || 0) < n.req[1]) return { error: 'That upgrade is still locked.' };
  let level = p.perks.u[id] || 0;
  const start = level;
  while (level < n.costs.length && p.coins >= n.costs[level]) {
    p.coins -= n.costs[level++];
    if (all !== 'max') break;
  }
  if (level === start) return { error: level >= n.costs.length ? 'Already maxed.' : `You need ${n.costs[level].toLocaleString('en-US')} Shards.` };
  p.perks.u[id] = level;
  data.saveNow();
  return { name: `${n.name} level ${level}` };
}

const defs = () => ({ tree: TREE, titles: TITLES.map(({ ok, ...t }) => t) });
const unlocked = (p) => TITLES.filter((t) => t.ok(p)).map((t) => t.id);

module.exports = { TREE, TITLES, stats, buy, defs, unlocked };
