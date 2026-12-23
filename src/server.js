// The web server: serves the page, the game API (/api/rng) and sign in (/auth). No dependencies.
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const config = require('./config');
const auth = require('./auth');
const rng = require('./game/web').create();

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function serveFile(req, res, file) {
  fs.readFile(file, (err, body) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(file);
    const headers = { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300', Vary: 'Accept-Encoding' };
    if (['.html', '.css', '.js'].includes(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { body = zlib.gzipSync(body); headers['Content-Encoding'] = 'gzip'; }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(String(req.url || '/').split('?')[0]);
    if (rng.wants(req)) return await rng.handle(req, res);
    if (p.startsWith('/auth/')) return await auth.handle(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    if (p === '/') { res.writeHead(302, { Location: '/rng' }); return res.end(); }
    if (p === '/rng') return serveFile(req, res, path.join(PUBLIC, 'index.html'));
    if (/^\/rng\/([a-z0-9]{1,9}|s-[0-9a-f]{2})$/.test(p)) return serveFile(req, res, path.join(PUBLIC, 'name.html'));
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC + path.sep) || p.includes('\0')) { res.writeHead(404); return res.end('Not found'); }
    return serveFile(req, res, file);
  } catch (err) {
    console.error(err.message);
    if (!res.headersSent) res.writeHead(500);
    res.end('Something went wrong');
  }
});

server.listen(config.port, '0.0.0.0', () => {
  console.log(`Username RNG is running on port ${config.port} (${auth.discord ? 'Discord sign in' : 'guest mode'})`);
});
