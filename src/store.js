// A tiny JSON store: everything lives in memory, writes are batched and atomic (temp file, then rename).
const fs = require('fs');
const path = require('path');
const config = require('./config');

const FILE = path.join(config.dataDir, 'store.json');
fs.mkdirSync(config.dataDir, { recursive: true });

let data = {};
try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (err) {
  // a damaged file stops the server, so it is never silently replaced by an empty one
  if (err.code !== 'ENOENT') throw new Error(`could not read ${FILE}: ${err.message}`);
}

let timer = null;
let dirty = false;
function flush() {
  clearTimeout(timer); timer = null;
  if (!dirty) return;
  try {
    fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(store.data));
    fs.renameSync(`${FILE}.tmp`, FILE);
    dirty = false;
  } catch (err) { console.error('store save failed:', err.message); }
}
function touch() {
  dirty = true;
  if (!timer) { timer = setTimeout(flush, 2500); timer.unref(); }
}

const store = { data, touch, flush() { dirty = true; flush(); } };
process.on('exit', flush);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flush(); process.exit(0); });

module.exports = store;
