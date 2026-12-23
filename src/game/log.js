// The Index: every rolled name, one small text file per player per rarity (DATA_DIR/rng-index/<id>/<tier>.log, one name per line).
// Kept out of the main store so a huge history never slows it down. Adding is one append; a page is read backwards from the end
// (newest first), so it costs the same at any size. Each file keeps at most about 4 MB (roughly 500,000 names), oldest go first.
const fs = require('fs');
const path = require('path');

const MAX_BYTES = 4 * 1024 * 1024;
const PAGE = 100;

class RollLog {
  constructor(dir = path.join(require('../config').dataDir, 'rng-index')) { this.dir = dir; }
  file(id, tier) { return path.join(this.dir, String(id).replace(/\D/g, ''), `${tier | 0}.log`); }

  add(id, tier, name) {
    try {
      const f = this.file(id, tier);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.appendFileSync(f, `${name}\n`);
      if (fs.statSync(f).size > MAX_BYTES) {
        const keep = fs.readFileSync(f).subarray(-MAX_BYTES / 2);
        fs.writeFileSync(f, keep.subarray(keep.indexOf(10) + 1));
      }
    } catch (err) { console.error('username rng index:', err.message); }
  }

  // up to PAGE names older than the byte position `before` (nothing = the newest). next is the position for the following page.
  page(id, tier, before) {
    let fd;
    try {
      fd = fs.openSync(this.file(id, tier), 'r');
      const size = fs.fstatSync(fd).size;
      const end = Number.isInteger(before) && before >= 0 && before <= size ? before : size;
      const start = Math.max(0, end - PAGE * 10); // a line is at most 10 bytes, so this holds at least PAGE lines
      const buf = Buffer.alloc(end - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      let lines = buf.toString('utf8').split('\n').filter(Boolean);
      if (start > 0) lines = lines.slice(1); // the first one may be cut in half
      const items = lines.slice(-PAGE);
      const next = end - items.reduce((n, x) => n + x.length + 1, 0);
      return { items: items.reverse(), next: next > 0 && items.length ? next : null };
    } catch { return { items: [], next: null }; } finally { if (fd !== undefined) fs.closeSync(fd); }
  }

  all(id) {
    const out = {};
    for (let t = 0; t < 8; t++) { try { out[t] = fs.readFileSync(this.file(id, t), 'utf8').split('\n').filter(Boolean); } catch { /* none of this rarity */ } }
    return out;
  }

  erase(id) { try { fs.rmSync(path.dirname(this.file(id, 0)), { recursive: true, force: true }); } catch (err) { console.error('username rng index:', err.message); } }
}

module.exports = { RollLog, PAGE };
