// Progress for Username RNG: XP, levels, goals and boosts. Nothing here costs money, it only rewards playing.
// A goal is finished once, pays its boosts on its own, and reads counts that are already saved, so old players get credit for old rolls.

const XP = [1, 3, 8, 20, 60, 250, 5000, 20000]; // per roll, by rarity
const MAX_BOOSTS = 99;
const BOOST_LUCK = 5;
const DAILY_BOOSTS = 3;

const levelOf = (xp) => Math.floor(Math.sqrt(xp / 25)) + 1;
const levelStart = (level) => 25 * (level - 1) * (level - 1);
const dayOf = (ms) => Math.floor(ms / 86400000);
const atLeast = (p, tier) => p.counts.slice(tier).reduce((a, b) => a + b, 0);

// [id, text, goal, how much this player has, boosts paid]
const QUESTS = [
  ['first', 'Roll your first name', 1, (p) => p.rolls, 1],
  ['r100', 'Roll 100 names', 100, (p) => p.rolls, 3],
  ['r500', 'Roll 500 names', 500, (p) => p.rolls, 5],
  ['r2500', 'Roll 2,500 names', 2500, (p) => p.rolls, 10],
  ['r10000', 'Roll 10,000 names', 10000, (p) => p.rolls, 25],
  ['rare', 'Roll 10 Rare or better', 10, (p) => atLeast(p, 2), 2],
  ['epic', 'Roll 10 Epic or better', 10, (p) => atLeast(p, 3), 3],
  ['legend', 'Roll a Legendary or better', 1, (p) => atLeast(p, 4), 3],
  ['mythic', 'Roll a Mythic or better', 1, (p) => atLeast(p, 5), 5],
  ['mythic10', 'Roll 10 Mythic or better', 10, (p) => atLeast(p, 5), 15],
  ['secret', 'Roll a Secret', 1, (p) => p.counts[6], 50],
  ['apex', 'Roll an APEX name', 1, (p) => p.counts[7], 99],
  ['keep25', 'Hold 25 names', 25, (p) => p.inv.length, 3],
  ['keep200', 'Hold 200 names', 200, (p) => p.inv.length, 10],
];
const QUEST_IDS = new Set(QUESTS.map((q) => q[0]));

const addBoosts = (p, n) => { p.boosts = Math.min(MAX_BOOSTS, p.boosts + n); };

// finish every goal that is now met. Returns the text of the new ones.
function settle(p) {
  const got = [];
  for (const [id, text, goal, have, reward] of QUESTS) {
    if (p.done.includes(id) || have(p) < goal) continue;
    p.done.push(id); addBoosts(p, reward); got.push(`${text}: +${reward} ${reward === 1 ? 'boost' : 'boosts'}`);
  }
  return got;
}

// add the XP of one roll, every new level pays one boost. Returns the new level, or 0.
function addXp(p, tier) {
  const before = levelOf(p.xp);
  p.xp += XP[tier] || 1;
  const after = levelOf(p.xp);
  if (after > before) { addBoosts(p, after - before); return after; }
  return 0;
}

// what the page shows
function summary(p, now) {
  const level = levelOf(p.xp);
  return {
    xp: p.xp, level, from: levelStart(level), to: levelStart(level + 1),
    boosts: p.boosts, boostLuck: BOOST_LUCK, daily: p.daily < dayOf(now), dailyBoosts: DAILY_BOOSTS,
    quests: QUESTS.map(([id, text, goal, have, reward]) => [text, Math.min(goal, have(p)), goal, reward, p.done.includes(id) ? 1 : 0]),
  };
}

module.exports = { XP, MAX_BOOSTS, BOOST_LUCK, DAILY_BOOSTS, QUESTS, QUEST_IDS, levelOf, levelStart, dayOf, settle, addXp, addBoosts, summary };
