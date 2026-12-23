// Settings. Everything comes from environment variables, or from a .env file in the project root.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
try {
  for (const line of fs.readFileSync(path.join(ROOT, '.env'), 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* no .env file, that is fine */ }

module.exports = {
  // PORT is used by most hosts, SERVER_PORT by Pterodactyl panels (Wispbyte and friends)
  port: Number(process.env.PORT || process.env.SERVER_PORT) || 3000,
  dataDir: path.resolve(ROOT, process.env.DATA_DIR || 'data'),
  appUrl: String(process.env.APP_URL || '').trim().replace(/\/+$/, ''),
  clientId: String(process.env.DISCORD_CLIENT_ID || '').trim(),
  clientSecret: String(process.env.DISCORD_CLIENT_SECRET || '').trim(),
};
