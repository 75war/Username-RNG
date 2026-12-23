// The Username RNG roll. Pure luck.
//
// One roll:
//   1. A 1 in 50,000 check for a Secret: one special character on its own. That is the only way a special character ever shows up.
//   2. Otherwise the RARITY is drawn first from fixed, published odds (TIER_PPM), so what the game says is what you get.
//   3. A name of that rarity is built (see RECIPES) and looked at again from scratch (classify), which has the last word.
//
// Any name of 1, 2 or 3 characters is Mythic.
//
// LUCK: a roll can carry a luck multiplier (Lucky Roll, Jackpot Roll, boost or potion). It multiplies the chance of every rarity
// above Common and of the Secret check, up to a ceiling per rarity (TIER_CAP).
//
// Randomness comes from crypto.randomInt. Tests pass their own rand(n) that returns a whole number from 0 to n - 1.

const crypto = require('crypto');
const { WORDS, WORD_SET } = require('./words');
const { NAMES, NAME_SET } = require('./names');

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SPECIALS = '!?:;$#%&+=~^.-_';
const POOL = LETTERS + DIGITS;
const MAX_LEN = 9;
const SPECIAL_ODDS = 50000; // one roll in 50,000
const APEX_NAMES = ['war', 'kelex', 'flick']; // the APEX names, only reachable through the APEX check
const APEX_ODDS = 200000; // one roll in 200,000
const canBeOriginal = (tier) => tier >= 4 && tier <= 6; // only Legendary, Mythic and Secret carry the ORIGINAL tag
const SHORT_MAX = 3; // names this short are always Mythic
const LUCKY_EVERY = 10;    // every 10th roll is a Lucky Roll
const LUCKY_LUCK = 3;      // and carries x3 luck
const JACKPOT_EVERY = 100; // every 100th roll is a Jackpot Roll
const JACKPOT_LUCK = 10;
const PITY = { epic: 40, legendary: 250 }; // guaranteed at least this rarity within this many rolls
const luckFor = (n) => (n > 0 && n % JACKPOT_EVERY === 0 ? JACKPOT_LUCK : isLucky(n) ? LUCKY_LUCK : 1);
// chance of each rarity per 1,000,000 rolls. Common is whatever is left (about 71%).
const TIER_PPM = [0, 170000, 80000, 30000, 6000, 1500]; // 1 in 6, 12, 33, 167, 667
const TIER_CAP = [0, 300000, 200000, 120000, 60000, 20000]; // luck never pushes a rarity past this
const oddsOf = (tier) => (tier === 7 ? APEX_ODDS : tier === 6 ? SPECIAL_ODDS : Math.round(1000000 / (tier === 0 ? 1000000 - TIER_PPM.reduce((a, b) => a + b, 0) : TIER_PPM[tier]) * 10) / 10);
// lengths used when a name is built, 1 to 9 characters
const LENGTH_WEIGHTS = [1, 3, 12, 11000, 18000, 22000, 21000, 16750, 11000];

const TIERS = [
  { id: 'common', name: 'Common', how: 'A jumble of letters and numbers. Most rolls land here.' },
  { id: 'uncommon', name: 'Uncommon', how: 'A word with numbers, or all letters but one number (or the reverse).' },
  { id: 'rare', name: 'Rare', how: 'Letters only, numbers only, a short sequence, or a pattern.' },
  { id: 'epic', name: 'Epic', how: 'A real word or first name, a long sequence or a long pattern.' },
  { id: 'legendary', name: 'Legendary', how: 'Collector names: all one character, a long or palindrome word or name.' },
  { id: 'mythic', name: 'Mythic', how: 'Any name of 1, 2 or 3 characters.' },
  { id: 'secret', name: 'Secret', how: 'One special character on its own, like ! ? : or $. About 1 in 50,000.' },
  { id: 'apex', name: 'APEX', how: 'The top of the game. Only three names exist: war, kelex and flick. About 1 in 200,000.' },
];
const MYTHIC = 5;
const SECRET = 6;
const APEX = 7;

const LABELS = {
  apex: 'Apex name', special: 'Special character', single: 'Single character', jumble: 'Mixed', letters: 'Letters only', numbers: 'Numbers only',
  wordnum: 'Word and numbers', mostletters: 'Mostly letters', mostnumbers: 'Mostly numbers', word: 'Word', firstname: 'Real name', palinword: 'Palindrome word',
  same: 'All the same', block: 'Repeating block', pairs: 'Double pairs', palindrome: 'Palindrome', sequence: 'Sequence',
};
const PATTERN_KINDS = ['same', 'block', 'pairs', 'palindrome', 'sequence'];

const defaultRand = (n) => (n <= 1 ? 0 : crypto.randomInt(n));
const pick = (rand, str) => str[rand(str.length)];
const reverse = (s) => s.split('').reverse().join('');
const isPalin = (s) => s.length >= 3 && s === reverse(s);

// which pattern is this string, if any. Checked in this order.
function patternKind(s) {
  const L = s.length;
  if (L < 2) return null;
  if (s === s[0].repeat(L)) return 'same';
  if (L >= 4) for (let u = 2; u <= L / 2; u++) if (L % u === 0 && s === s.slice(0, u).repeat(L / u)) return 'block';
  if (L >= 4 && L % 2 === 0) { let ok = true; for (let i = 0; i < L; i += 2) if (s[i] !== s[i + 1]) { ok = false; break; } if (ok) return 'pairs'; }
  if (isPalin(s)) return 'palindrome';
  if (L >= 2) {
    let up = true, down = true;
    for (let i = 1; i < L; i++) { const d = s.charCodeAt(i) - s.charCodeAt(i - 1); if (d !== 1) up = false; if (d !== -1) down = false; }
    if (up || down) return 'sequence';
  }
  return null;
}

// What is this name really? { kind, label, points, tier }
const countDigits = (s) => s.replace(/[^0-9]/g, '').length;

function classify(name) {
  const s = String(name);
  const L = s.length;
  if (APEX_NAMES.includes(s)) return { kind: 'apex', label: LABELS.apex, points: 100, tier: APEX };
  if (L === 1 && SPECIALS.includes(s)) return { kind: 'special', label: LABELS.special, points: 99, tier: SECRET };
  const letters = /^[a-z]+$/.test(s), digits = /^[0-9]+$/.test(s);
  let kind = 'jumble', points = 0;
  const m = /^([a-z]{3,})([0-9]{1,4})$/.exec(s);
  const pat = patternKind(s);
  if (L === 1) kind = 'single';
  else if (letters && WORD_SET.has(s)) { const pal = isPalin(s); kind = pal ? 'palinword' : 'word'; points = 3 + (L >= 8 ? 1 : 0) + (pal ? 1 : 0); }
  else if (letters && NAME_SET.has(s)) { kind = 'firstname'; points = 3 + (L >= 8 ? 1 : 0) + (isPalin(s) ? 1 : 0); }
  else if (m && WORD_SET.has(m[1])) { kind = 'wordnum'; const d = m[2]; points = 1 + ((d.length >= 3 && patternKind(d)) || (d.length === 2 && d[0] === d[1]) ? 1 : 0); }
  else if (pat) { kind = pat; points = 2 + (pat === 'same' && L >= 4 ? 1 : 0) + (L >= 7 ? 1 : 0); }
  else if (L >= 4 && !letters && !digits && (countDigits(s) === 1 || countDigits(s) === L - 1)) { kind = countDigits(s) === 1 ? 'mostletters' : 'mostnumbers'; points = 1; }
  else if (letters) { kind = 'letters'; points = 2; }
  else if (digits) { kind = 'numbers'; points = 2; }
  if (L <= SHORT_MAX) points = MYTHIC; // the only way to get a Mythic
  else if (kind === 'same') points = 4;
  else if (kind === 'sequence') points = L >= 6 ? 3 : 2;
  return { kind, label: LABELS[kind], points, tier: Math.min(MYTHIC, points) };
}

const randChars = (rand, L, pool) => { let s = ''; for (let i = 0; i < L; i++) s += pick(rand, pool); return s; };

// build until the name really is the kind we wanted, the tries cap only stops a bug from looping forever
function until(make, ok) {
  let last = '';
  for (let i = 0; i < 400; i++) { last = make(); if (ok(last)) return last; }
  return last;
}

function build(rand, mode, L) {
  switch (mode) {
    case 'special': return pick(rand, SPECIALS);
    case 'single': return pick(rand, POOL);
    case 'word': { const list = WORDS[L]; return list[rand(list.length)]; }
    case 'firstname': { const list = NAMES[L] || NAMES[5]; return list[rand(list.length)]; }
    case 'wordnum': {
      const d = 1 + rand(Math.min(4, L - 3));
      const list = WORDS[L - d];
      return list[rand(list.length)] + randChars(rand, d, DIGITS);
    }
    case 'pattern': {
      const kinds = ['same', 'sequence'];
      if (L >= 3) kinds.push('palindrome');
      if (L >= 4 && L % 2 === 0) kinds.push('pairs');
      if (L >= 4) for (let u = 2; u <= L / 2; u++) if (L % u === 0) { kinds.push('block'); break; }
      const kind = kinds[rand(kinds.length)];
      const pool = rand(2) === 0 ? LETTERS : DIGITS;
      return until(() => {
        if (kind === 'same') return pick(rand, pool).repeat(L);
        if (kind === 'palindrome') { const h = randChars(rand, Math.ceil(L / 2), pool); return h + reverse(h.slice(0, Math.floor(L / 2))); }
        if (kind === 'pairs') return randChars(rand, L / 2, pool).split('').map((c) => c + c).join('');
        if (kind === 'block') {
          const divs = []; for (let u = 2; u <= L / 2; u++) if (L % u === 0) divs.push(u);
          const u = divs[rand(divs.length)];
          return randChars(rand, u, POOL).repeat(L / u);
        }
        // sequence, up or down, kept inside the letters or the digits
        const up = rand(2) === 0;
        const start = rand(pool.length - L + 1);
        const run = pool.slice(start, start + L);
        return up ? run : reverse(run);
      }, (s) => PATTERN_KINDS.includes(classify(s).kind));
    }
    case 'letters': return until(() => randChars(rand, L, LETTERS), (s) => classify(s).kind === 'letters');
    case 'numbers': return until(() => randChars(rand, L, DIGITS), (s) => classify(s).kind === 'numbers');
    case 'mostletters': case 'mostnumbers': {
      const main = mode === 'mostletters' ? LETTERS : DIGITS, odd = mode === 'mostletters' ? DIGITS : LETTERS;
      return until(() => { const c = randChars(rand, L, main).split(''); c[rand(L)] = pick(rand, odd); return c.join(''); }, (s) => classify(s).kind === mode);
    }
    case 'jumbleShort': return randChars(rand, L, POOL);
    default: {
      // a jumble has at least one letter and one digit and is not secretly anything else
      return until(() => randChars(rand, L, POOL), (s) => classify(s).kind === 'jumble');
    }
  }
}

function pickLength(rand, from = 4, to = MAX_LEN) {
  const w = LENGTH_WEIGHTS.slice(from - 1, to);
  let u = rand(w.reduce((a, b) => a + b, 0));
  for (let i = 0; i < w.length; i++) { if (u < w[i]) return from + i; u -= w[i]; }
  return to;
}

// how each rarity can be built: [weight, mode, shortest, longest]
const RECIPES = [
  [[1, 'jumble', 4, 9]],
  [[50, 'wordnum', 5, 9], [35, 'mostletters', 4, 9], [15, 'mostnumbers', 4, 9]],
  [[45, 'letters', 4, 9], [30, 'numbers', 4, 9], [25, 'pattern', 4, 6]],
  [[55, 'word', 4, 7], [30, 'firstname', 4, 7], [15, 'pattern', 6, 9]],
  [[35, 'word', 8, 9], [15, 'firstname', 8, 9], [50, 'pattern', 4, 9]],
  [[45, 'short', 1, 3]],
];
function buildTier(rand, tier) {
  const list = RECIPES[tier];
  const total = list.reduce((a, r) => a + r[0], 0);
  let name = '';
  for (let i = 0; i < 4000; i++) {
    let u = rand(total);
    const [, mode, from, to] = list.find((r) => (u -= r[0]) < 0) || list[0];
    if (mode === 'short') {
      const L = pickLength(rand, 1, 3);
      const k = rand(10);
      name = build(rand, L === 1 ? 'single' : k === 0 && NAMES[L] ? 'firstname' : k === 1 ? 'word' : 'jumbleShort', L);
    } else name = build(rand, mode, pickLength(rand, from, to));
    if (classify(name).tier === tier) return { name, mode };
  }
  return { name, mode: 'jumble' };
}

function drawTier(rand, luck, floor = 0) {
  const w = TIER_PPM.map((p, t) => Math.round(Math.min(p * luck, TIER_CAP[t])));
  if (floor) {
    const top = w.slice(floor);
    let u = rand(top.reduce((a, b) => a + b, 0));
    for (let i = 0; i < top.length; i++) { if (u < top[i]) return floor + i; u -= top[i]; }
    return floor;
  }
  let u = rand(1000000);
  for (let t = 5; t > 0; t--) { if (u < w[t]) return t; u -= w[t]; }
  return 0;
}

// is the roll with this number (1 is the first ever) a Lucky Roll
const isLucky = (rollNumber) => rollNumber > 0 && rollNumber % LUCKY_EVERY === 0;

// opts.luck is the luck multiplier (default 1). opts.length and opts.mode force a result, for tests only
// opts.floor is the pity guarantee: roll again until the rarity is at least that high
function roll(rand = defaultRand, opts = {}) {
  // the Secret check happens once per roll, so the pity guarantee can never raise its odds
  const luck = opts.luck > 1 ? opts.luck : 1;
  let name, mode = opts.mode || '';
  if (!mode && !opts.length && rand(Math.round(SPECIAL_ODDS / luck)) === 0) mode = 'special';
  if (!mode && !opts.length && rand(Math.round(APEX_ODDS / luck)) === 0) mode = 'apex';
  if (mode === 'apex') name = APEX_NAMES[rand(APEX_NAMES.length)];
  else if (mode === 'special') name = build(rand, mode, 1);
  else if (mode || opts.length) {
    const L = opts.length || pickLength(rand);
    mode = mode || (L === 1 ? 'single' : 'jumbleShort');
    name = build(rand, mode, L);
  } else ({ name, mode } = buildTier(rand, drawTier(rand, luck, opts.floor || 0)));
  const c = classify(name);
  return { name, len: name.length, tier: c.tier, kind: c.kind, label: c.label, points: c.points, mode, luck };
}

module.exports = { APEX, APEX_NAMES, APEX_ODDS, canBeOriginal, luckFor, JACKPOT_EVERY, JACKPOT_LUCK, PITY, roll, classify, patternKind, isLucky, LUCKY_EVERY, LUCKY_LUCK, TIERS, MYTHIC, SECRET, LENGTH_WEIGHTS, TIER_PPM, oddsOf, SPECIALS, SPECIAL_ODDS, SHORT_MAX, MAX_LEN, LABELS };
