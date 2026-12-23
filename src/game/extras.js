// The things that happen while you roll: a bounty to chase, a free boost every 50 rolls and a falling star to catch.
// The server decides all of them, the page only shows them. None of it costs money.

const crypto = require('crypto');
const quests = require('./quests');

const METER = 50;          // every this many rolls pays one boost
const STAR_ODDS = 40;      // a roll drops a star one time in this many
const STAR_MS = 14000;     // how long it can be caught (it is on screen a bit less)
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const KINDS = ['start', 'end', 'twice']; // each lands about once in 30 to 60 rolls

const chance = (n) => crypto.randomInt(n);

const validBounty = (b) => !!b && KINDS.includes(b.k) && typeof b.v === 'string' && b.v.length === 1 && (b.k === 'end' ? DIGITS : LETTERS).includes(b.v);
function newBounty(rand = chance) {
  const k = KINDS[rand(KINDS.length)];
  const pool = k === 'end' ? DIGITS : LETTERS;
  return { k, v: pool[rand(pool.length)] };
}
const meets = (b, name) => (b.k === 'start' ? name.startsWith(b.v) : b.k === 'end' ? name.endsWith(b.v) : name.split(b.v).length > 2);
const bountyText = (b) => (b.k === 'start' ? `Roll a name that starts with ${b.v.toUpperCase()}` : b.k === 'end' ? `Roll a name that ends in ${b.v}` : `Roll a name with two of the letter ${b.v.toUpperCase()}`);

// call once per roll, after it has been counted. Returns what to tell the player.
function onRoll(p, name, rand = chance) {
  const got = [];
  if (p.bounty && meets(p.bounty, name)) {
    p.bounties++; quests.addBoosts(p, 1); got.push(`Bounty done with ${name}: +1 boost`);
    p.bounty = newBounty(rand);
  }
  if (p.rolls % METER === 0) { quests.addBoosts(p, 1); got.push(`${METER} more rolls: +1 boost`); }
  return got;
}

module.exports = { METER, STAR_ODDS, STAR_MS, KINDS, chance, validBounty, newBounty, meets, bountyText, onRoll };
