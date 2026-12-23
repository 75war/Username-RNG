// New rarity odds, laid over the original roller (generator-base.js still builds and classifies every name).
const crypto = require('crypto');
const base = require('./generator-base');

// per tier, Common to APEX: the base chance is 1 in BASE; a find's "real odds" sit between LOW and HIGH
const BASE = [1, 5000, 15000, 50000, 150000, 500000, 1500000, 5000000];
const LOW = [1, 3500, 7000, 35000, 70000, 350000, 700000, 3500000];
const HIGH = [3500, 7000, 35000, 70000, 350000, 700000, 3500000, 6500000];
const MUTATION_WEIGHT = [0, 0.1, 0.15, 0.25, 0.4, 0.55, 0.65]; // none, golden ... galaxy
const oddsOf = (tier) => BASE[tier];

// rarer with a better mutation, a first ever find, and fewer holders
function realOdds(tier, mutation, fresh, holders) {
  const score = Math.min(1, (MUTATION_WEIGHT[mutation] || 0) + (fresh ? 0.2 : 0) + 0.15 / (1 + holders));
  return Math.round(LOW[tier] * Math.pow(HIGH[tier] / LOW[tier], score));
}

const defaultRand = (n) => (n <= 1 ? 0 : crypto.randomInt(n));

// luck divides the odds, up to 100x. No pity guarantee anymore.
function roll(rand = defaultRand, opts = {}) {
  if (opts.mode || opts.length) return base.roll(rand, opts);
  const luck = opts.luck > 1 ? Math.min(100, opts.luck) : 1;
  let tier = 0;
  for (let t = 7; t > 0 && !tier; t--) if (rand(Math.max(1, Math.round(BASE[t] / luck))) === 0) tier = t;
  let r = null;
  if (tier === 7) r = base.roll(rand, { mode: 'apex' });
  else if (tier === 6) r = base.roll(rand, { mode: 'special' });
  else if (tier) for (let i = 0; i < 200 && !(r && r.tier === tier); i++) r = base.roll(rand, { floor: tier });
  if (!r || r.tier !== tier) r = base.roll(rand, { mode: 'jumble' });
  return { ...r, luck };
}

const range = (t) => ` 1 in ${LOW[t].toLocaleString('en-US')} to ${HIGH[t].toLocaleString('en-US')} by real odds.`;
const TIERS = base.TIERS.map((x, i) => ({ ...x, how: i ? x.how.replace(/ About 1 in [\d,]+\./, '') + range(i) : x.how }));

module.exports = { ...base, roll, oddsOf, realOdds, TIERS, PITY: { epic: 1e12, legendary: 1e12 }, LUCKY_LUCK: 2, APEX_ODDS: BASE[7], SPECIAL_ODDS: BASE[6] };
