// Sign in. Two modes, picked automatically:
//   Discord: when DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET are set. Only the "identify" scope is asked for.
//   Guest:   otherwise. Every browser gets its own random player, so the game runs with no setup at all.
// A session is a random token in an HttpOnly cookie. Only the hash of the token is saved.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./config');

const API = 'https://discord.com/api/v10';
const FILE = path.join(config.dataDir, 'sessions.json');
const COOKIE = 'rng_session';
const STATE = 'rng_state';
const TTL = 30 * 86400000;
const discord = !!(config.clientId && config.clientSecret);

const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');
const sessions = new Map();
try { for (const [k, s] of JSON.parse(fs.readFileSync(FILE, 'utf8'))) if (s.exp > Date.now()) sessions.set(k, s); } catch { /* first start */ }
function save() {
  try { fs.mkdirSync(config.dataDir, { recursive: true }); fs.writeFileSync(FILE, JSON.stringify([...sessions]), { mode: 0o600 }); } catch (err) { console.error('sessions not saved:', err.message); }
}

function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
const isHttps = (req) => (config.appUrl ? config.appUrl.startsWith('https://') : String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https');
const cookie = (req, name, value, ms) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${isHttps(req) ? '; Secure' : ''}`;

function origin(req) {
  if (config.appUrl) return config.appUrl;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return `${isHttps(req) ? 'https' : 'http'}://${host}`;
}

function start(req, res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(hash(token), { ...user, csrf: crypto.randomBytes(18).toString('base64url'), exp: Date.now() + TTL });
  save();
  res.writeHead(302, { Location: '/rng', 'Set-Cookie': [cookie(req, COOKIE, token, TTL), cookie(req, STATE, '', 0)] });
  res.end();
}

function fromRequest(req) {
  const t = cookies(req)[COOKIE];
  const s = t && sessions.get(hash(t));
  return s && s.exp > Date.now() ? s : null;
}

async function discordUser(req, code) {
  const res = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, grant_type: 'authorization_code', code, redirect_uri: `${origin(req)}/auth/callback` }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Discord token request failed (${res.status})`);
  const token = await res.json();
  const me = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10000) });
  if (!me.ok) throw new Error(`Discord user request failed (${me.status})`);
  const u = await me.json();
  return { uid: String(u.id), name: String(u.global_name || u.username).slice(0, 40), avatar: u.avatar || null };
}

// every address under /auth/
async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const back = (to) => { res.writeHead(302, { Location: to }); res.end(); };

  if (url.pathname === '/auth/login' && req.method === 'GET') {
    if (!discord) {
      if (fromRequest(req)) return back('/rng');
      const uid = `9${crypto.randomInt(1e12, 1e13)}${crypto.randomInt(1000, 10000)}`; // digits only, like a Discord id
      return start(req, res, { uid, name: `Guest ${uid.slice(-4)}`, avatar: null });
    }
    const state = crypto.randomBytes(18).toString('base64url');
    const q = new URLSearchParams({ client_id: config.clientId, redirect_uri: `${origin(req)}/auth/callback`, response_type: 'code', scope: 'identify', state });
    res.writeHead(302, { Location: `https://discord.com/oauth2/authorize?${q}`, 'Set-Cookie': cookie(req, STATE, state, 600000) });
    return res.end();
  }
  if (url.pathname === '/auth/callback' && discord) {
    const state = url.searchParams.get('state');
    if (!url.searchParams.get('code') || !state || state !== cookies(req)[STATE]) return back('/rng');
    return start(req, res, await discordUser(req, url.searchParams.get('code')));
  }
  if (url.pathname === '/auth/logout' && req.method === 'POST') {
    const t = cookies(req)[COOKIE];
    if (t) { sessions.delete(hash(t)); save(); }
    res.writeHead(204, { 'Set-Cookie': cookie(req, COOKIE, '', 0) });
    return res.end();
  }
  res.writeHead(404); res.end('Not found');
}

module.exports = { handle, fromRequest, discord };
