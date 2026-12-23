// "Originals" Auto Roll filter: keep a name only if keeping it earns the ORIGINAL tag (Legendary, Mythic or Secret that nobody has owned).
// Must be loaded before index-base.js, which takes filterMatch when it loads.
const data = require('./data');
const { canBeOriginal } = require('./generator');

data.KEEP_FILTERS.push('orig');
const match = data.filterMatch;
data.filterMatch = (auto, roll, fresh) =>
  (auto.keep.includes('orig') && fresh && canBeOriginal(roll.tier)) ||
  match({ ...auto, keep: auto.keep.filter((f) => f !== 'orig') }, roll, fresh);
