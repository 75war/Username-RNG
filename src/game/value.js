// What a name is worth, the mutations it can carry, and what the shop sells. The currency is Shards: earned by playing only.
const crypto = require('crypto');
const { classify } = require('./generator');

const CURRENCY = 'Shards';
const BASE = [1, 4, 12, 40, 250, 1200, 25000, 100000]; // by rarity

// [id, name, one in N, value multiplier]. Index 0 in saved data means "no mutation", so never reorder, only add at the end.
const MUTATIONS = [
  null,
  { id: 'golden', name: 'Golden', odds: 50, mult: 3 },
  { id: 'frozen', name: 'Frozen', odds: 80, mult: 4 },
  { id: 'toxic', name: 'Toxic', odds: 150, mult: 6 },
  { id: 'shadow', name: 'Shadow', odds: 400, mult: 10 },
  { id: 'rainbow', name: 'Rainbow', odds: 1500, mult: 25 },
  { id: 'galaxy', name: 'Galaxy', odds: 8000, mult: 100 },
];

// one roll can only carry one mutation, the rarest is checked first
function mutate(chance = 1, rand = (n) => crypto.randomInt(n)) {
  for (let i = MUTATIONS.length - 1; i > 0; i--) if (rand(MUTATIONS[i].odds) < chance) return i;
  return 0;
}

function valueOf(name, mutation = 0, original = false) {
  const c = classify(name);
  let v = BASE[c.tier];
  if (c.tier !== 6 && name.length === 1) v *= 4;
  else if (name.length === 2) v *= 2;
  if (c.kind === 'word' || c.kind === 'palinword' || c.kind === 'firstname' || c.kind === 'same') v *= 1.5;
  if (MUTATIONS[mutation]) v *= MUTATIONS[mutation].mult;
  if (original) v *= 2;
  return Math.round(v);
}

const MINUTE = 60000;
const SLOT_STEP = 100;
// price can be a list: one price per level, bought in order
const SHOP = [
  { id: 'speed', name: 'Speed Potion', how: 'Reels and Auto Roll run 2x faster for 10 minutes.', price: 60 },
  { id: 'hyper', name: 'Hyper Potion', how: 'Reels and Auto Roll run 3x faster for 10 minutes.', price: 150 },
  { id: 'luck', name: 'Luck Potion', how: '2x luck on your next 50 rolls. Stacks with everything.', price: 200 },
  { id: 'mutagen', name: 'Mutagen', how: '3x mutation chance on your next 50 rolls.', price: 300 },
  { id: 'boost', name: 'Boost', how: 'One x5 luck boost. Stacks with everything.', price: 80 },
  { id: 'quick', name: 'Quick Reels', how: 'Permanent. Every level makes rolls 15% faster.', price: [800, 2500, 7000] },
  { id: 'slots', name: 'Bigger Vault', how: 'Permanent. 100 more inventory slots.', price: [700, 1500, 3000, 6000, 12000] },
];
const TIMED = { speed: { mult: 2, ms: 10 * MINUTE }, hyper: { mult: 3, ms: 10 * MINUTE } };
const CHARGES = 50;

module.exports = { CURRENCY, BASE, MUTATIONS, mutate, valueOf, SHOP, TIMED, CHARGES, SLOT_STEP };
