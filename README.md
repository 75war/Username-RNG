# Username RNG

A browser game where you roll random usernames, keep the rare ones, trade them and climb the leaderboards. Made with Claude.

Plain Node.js and plain JavaScript. **No dependencies, no build step, no database.**

<p align="center">
  <img src="docs/play.png" width="260" alt="Rolling a username">
  <img src="docs/inventory.png" width="260" alt="Inventory">
  <img src="docs/upgrades.png" width="260" alt="Upgrades">
</p>
<p align="center">
  <img src="docs/shop.png" width="260" alt="Shop">
  <img src="docs/cutscene.png" width="260" alt="APEX cutscene">
  <img src="docs/name.png" width="260" alt="A username's page">
</p>

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Settings](#settings)
- [Sign in with Discord](#sign-in-with-discord)
- [Hosting](#hosting)
- [How to play](#how-to-play)
- [Project layout](#project-layout)

## Features

- 8 rarities, from Common up to APEX, with cutscenes for the top ones
- Mutations (Golden, Frozen, Toxic, Shadow, Rainbow, Galaxy) that multiply value
- Auto Roll with keep and sell rules
- Upgrades, titles, potions, boosts, goals, daily streak, chests and missions
- Player market, direct trading and global leaderboards
- A public page for every username at `/rng/<name>`
- Works on phones

## Quick start

You need [Node.js](https://nodejs.org) 18 or newer.

```bash
git clone https://github.com/75war/Username-RNG.git
cd Username-RNG
node index.js
```

Open `http://localhost:3000`. There is nothing to `npm install`.

With no settings the game runs in **guest mode**: each browser gets its own player. That is fine for testing or playing with friends. Anyone can make extra guest accounts (by clearing cookies) and feed one from another, so use Discord sign in for a public site.

## Settings

Copy `.env.example` to `.env`, or set these as environment variables in your host's panel.

| Name | Default | What it does |
|---|---|---|
| `PORT` | `3000` | Port to listen on. `SERVER_PORT` (Pterodactyl) also works. |
| `DATA_DIR` | `data` | Folder for saves. Keep it on permanent storage. |
| `DISCORD_CLIENT_ID` | empty | Turns on Discord sign in (with the secret). |
| `DISCORD_CLIENT_SECRET` | empty | Never commit this. |
| `APP_URL` | from request | Public address, like `https://rng.example.com`. |

## Sign in with Discord

1. Open the [Discord Developer Portal](https://discord.com/developers/applications) and create an application.
2. Under **OAuth2**, copy the **Client ID** and **Client Secret**.
3. Add this redirect URL: `https://your-address/auth/callback` (locally: `http://localhost:3000/auth/callback`).
4. Set `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` and `APP_URL`, then restart.

No bot is needed. Only the `identify` permission is requested.

## Hosting

The game needs **a Node process that stays running** and **a disk that keeps files**. If the host wipes files on restart, all inventories are lost.

Back up the `data` folder now and then. Run only **one** copy of the server, since saves are held in memory.

### Windows

1. Install Node.js LTS from [nodejs.org](https://nodejs.org).
2. Download this repo (**Code > Download ZIP**) and unzip it.
3. Open the folder, type `cmd` in the address bar, press Enter.
4. Run `node index.js` and open `http://localhost:3000`.

### macOS and Linux

Install Node.js, then run `node index.js` in the project folder.

### Android (Termux)

```bash
pkg update && pkg install nodejs git
git clone https://github.com/75war/Username-RNG.git
cd Username-RNG
node index.js
```

Open `http://localhost:3000` in your phone's browser. Run `termux-wake-lock` so Android is less likely to stop it.

### Wispbyte and other Pterodactyl panels

1. Create a **Node.js** server.
2. Upload the project files to the root folder (upload a zip, then extract it).
3. Set the startup file to `index.js`.
4. Press **Start**. The panel's port is picked up automatically (if not, set `PORT` in `.env` to the number after `:` in **Address**).
5. Open `http://ip:port`, or add a subdomain under **Subdomains**.

For Discord sign in, set `APP_URL` to the exact address players use.

### VPS (Ubuntu or Debian)

```bash
sudo apt update && sudo apt install -y nodejs npm git
node -v   # must be 18 or newer
git clone https://github.com/75war/Username-RNG.git
cd Username-RNG
cp .env.example .env && nano .env
sudo npm install -g pm2
pm2 start index.js --name username-rng
pm2 save && pm2 startup   # run the command it prints
```

For HTTPS, point your domain at the server, [install Caddy](https://caddyserver.com/docs/install) and use this `/etc/caddy/Caddyfile`:

```
rng.example.com {
    reverse_proxy localhost:3000
}
```

Then `sudo systemctl reload caddy`.

### Docker

```bash
docker build -t username-rng .
docker run -d --name username-rng -p 3000:3000 -v rng-data:/data --restart unless-stopped username-rng
```

Add `--env-file .env` for Discord sign in. Don't set `DATA_DIR` in that file.

### Render

1. **New > Web Service**, connect the repo.
2. Runtime **Node**, build command `npm install`, start command `node index.js`.
3. Add a **persistent disk** (paid plans) mounted at `/var/data` and set `DATA_DIR=/var/data`.

The free plan works for a demo only: it sleeps when idle and [erases files](https://render.com/docs/disks) on restart.

### Railway

1. **New Project > Deploy from GitHub repo**. The included `Dockerfile` is used.
2. Add a **Volume** mounted at `/data`.
3. Set `PORT=3000`, then generate a domain under **Networking** with port 3000.

### Fly.io

```bash
fly launch --no-deploy
fly volumes create rng_data --size 1
```

Add to `fly.toml`:

```toml
[mounts]
  source = "rng_data"
  destination = "/data"

[http_service]
  internal_port = 3000
```

(Edit the existing `[http_service]` block if there is one.) Then run `fly deploy` and `fly scale count 1`.

### Replit

Import the repo and set the run command to `node index.js`. Good for trying it out. Published apps may not keep files between republishes, so don't rely on it for real saves.

### Will not work

GitHub Pages, Netlify, Vercel and Cloudflare Workers. This server needs a long running process and a writable disk, which these don't provide in this form.

Plans and prices change, so check your host's current terms.

## How to play

1. Press **Roll**, then **Keep** or **Sell**.
2. Selling earns **Shards** for potions and upgrades.
3. Auto Roll unlocks at 25 rolls.
4. The market and trading open at 25 rolls.

Keys: **Space** rolls or skips, **B** boosts, **K** keeps, **L** leaves.

### Base odds

| Rarity | Chance | Examples of what counts |
|---|---|---|
| Common | most rolls | mixed letters and numbers |
| Uncommon | 1 in 5,000 | word plus numbers |
| Rare | 1 in 15,000 | letters only, numbers only, short patterns |
| Epic | 1 in 50,000 | real words and names |
| Legendary | 1 in 150,000 | long words, long patterns |
| Mythic | 1 in 500,000 | any 1 to 3 character name |
| Secret | 1 in 1,500,000 | a single special character |
| APEX | 1 in 5,000,000 | `war`, `kelex`, `flick` |

Luck divides these odds, up to 100x. The numbers live in `src/game/generator.js`.

Tip: type `WAR_CUTSCENE`, `KELEX_CUTSCENE` or `FLICK_CUTSCENE` in the inventory search and press Enter to preview a cutscene.

## Project layout

```
index.js          start here
src/server.js     web server
src/auth.js       guest and Discord sign in
src/store.js      JSON save file
src/game/         rules: rolls, odds, market, trading, rewards
public/           pages, styles and scripts
```

Some `src/game` files (`index-base.js`, `generator-base.js`) are the first version of the game; `index.js` and `generator.js` build on top of them.

## License

[MIT](LICENSE), by [75war](https://github.com/75war) (alias "war"), also 75war on Discord. Fonts in `public/fonts` are under the SIL Open Font License. The Chillax heading font is loaded from [Fontshare](https://www.fontshare.com) and is not part of this repo.

No real money is used anywhere in the game.
