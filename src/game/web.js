// The Username RNG game on the website: the page is /rng (also /usernamerng and /userrng), its data is /api/rng.
//
// Open to everyone. The page is a plain public file; everything real comes from /api/rng, which needs a login
// (/auth/login), so each person only ever touches their own record.
//
//   GET  /api/rng/me   who is signed in: { user, csrf }. 401 when nobody is signed in.
//   GET  /api/rng/name?n=<slug>   public: what one name is worth, who rolled it first, how many hold it
//   POST /api/rng      one game action, the same small messages the game always used (rng_open, rng_roll, rng_keep, rng_leave,
//                      rng_release, rng_auto, rng_auto_set, rng_fav, rng_clear, rng_daily). The answer is that message's reply, for example { t: 'rng_roll', roll }.
//
// Rules this file never breaks: POST only for actions, same origin only, a per session csrf token, a rate limit, a tiny body,
// no CORS headers (no other website can read any of this), and every answer is no-store.

const crypto = require('crypto');
const auth = require('../auth');
const { Rng } = require('./index');
const { nameOfSlug } = require('./market');
const listings = require('./listings');

const PREFIX = '/api/rng';
const ACTIONS = new Set(['rng_open', 'rng_roll', 'rng_keep', 'rng_leave', 'rng_release', 'rng_auto', 'rng_auto_set', 'rng_index', 'rng_fav', 'rng_clear', 'rng_daily', 'rng_catch',
  'rng_buy', 'rng_board', 'rng_privacy', 'rng_players', 'rng_peek', 'rng_trades', 'rng_trade_send', 'rng_trade_answer',
  'rng_mk_browse', 'rng_mk_list', 'rng_mk_cancel', 'rng_mk_buy',
  'rng_live_daily', 'rng_live_chest', 'rng_live_mission', 'rng_live_feed']);
const PUBLIC_PER_MINUTE = 600;
const MAX_BODY = 4 * 1024;
const PER_MINUTE = 900; // Auto Roll asks about 3 times a second, this leaves plenty of room

const SECURITY = {
  'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
};
function send(res, code, body) {
  const text = JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY, 'Content-Length': Buffer.byteLength(text) });
  res.end(text);
}
const fail = (res, code, error, extra = {}) => send(res, code, { t: 'err', error, ...extra });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size <= MAX_BODY) chunks.push(c); });
    req.on('end', () => {
      if (size > MAX_BODY) return reject(Object.assign(new Error('that is too much'), { status: 413 }));
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('bad json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}
const sameOrigin = (req) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const o = req.headers.origin;
  if (o) { try { return new URL(o).host.toLowerCase() === host; } catch { return false; } }
  return req.headers['sec-fetch-site'] === 'same-origin';
};
const safeEq = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

// deps (all optional, replaced in tests): { rng, auth: { fromRequest }, avatar(uid, hash) }
function create(deps = {}) {
  const rng = deps.rng || new Rng();
  const who = deps.auth || auth;
  const avatarOf = deps.avatar || ((uid, hash) => require('../avatar').avatarUrl(uid, hash, 128));
  const buckets = new Map();
  function limited(key, max = PER_MINUTE) {
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || b.reset <= now) { b = { n: 0, reset: now + 60000 }; buckets.set(key, b); }
    b.n += 1;
    if (buckets.size > 500) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
    return b.n > max;
  }

  const wants = (req) => { const u = String(req.url || ''); return u === PREFIX || u.startsWith(PREFIX + '/') || u.startsWith(PREFIX + '?'); };

  async function handle(req, res) {
    const p = String(req.url || '').split('?')[0];
    // read only and public: one name's page. Nothing here needs a login.
    if (p === PREFIX + '/name' && req.method === 'GET') {
      const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
      if (limited(`pub:${ip}`, PUBLIC_PER_MINUTE)) return fail(res, 429, 'slow down a little');
      const name = nameOfSlug(new URL(req.url, 'http://x').searchParams.get('n'));
      return name ? send(res, 200, rng.data.market.info(name)) : fail(res, 404, 'not a name');
    }
    const session = who.fromRequest(req);
    if (!session || !session.uid) return fail(res, 401, 'login');

    if (p === PREFIX + '/me' && req.method === 'GET') {
      return send(res, 200, { user: { id: session.uid, name: session.name, avatar: avatarOf(session.uid, session.avatar) }, csrf: session.csrf });
    }

    if (p === PREFIX && req.method === 'POST') {
      if (!sameOrigin(req)) return fail(res, 403, 'bad origin');
      if (!safeEq(req.headers['x-csrf'] || '', session.csrf || '')) return fail(res, 403, 'bad token, reload the page');
      if (limited(String(session.uid))) return fail(res, 429, 'slow down a little');
      let msg;
      try { msg = await readBody(req); } catch (e) { return fail(res, e.status || 400, e.message); }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string' || !ACTIONS.has(msg.t)) return fail(res, 400, 'unknown action');
      rng.data.setWho(String(session.uid), session.name, avatarOf(session.uid, session.avatar));
      let reply = null;
      if (msg.t.startsWith('rng_mk_')) reply = listings.handle(rng, String(session.uid), msg);
      else rng.handle({ user: { id: String(session.uid) } }, msg, (o) => { reply = o; });
      return send(res, 200, reply || { t: 'err', code: 'rng_unknown', msg: 'Unknown action.' });
    }
    return fail(res, req.method === 'GET' || req.method === 'POST' ? 404 : 405, 'not found');
  }

  return { wants, handle, rng };
}

module.exports = { create, PREFIX, ACTIONS };
