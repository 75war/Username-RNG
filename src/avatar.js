// Picture addresses for Discord people. A person without a picture of their own still has one: Discord gives every account one of 6 default
// pictures, picked from the account id. Anything that shows a person must use this instead of treating "no avatar hash" as "no picture".

const CDN = 'https://cdn.discordapp.com';

function defaultAvatarUrl(uid) {
  let n = 0;
  try { n = Number((BigInt(String(uid)) >> 22n) % 6n); } catch { n = 0; }
  return `${CDN}/embed/avatars/${n}.png`; // a fixed size picture, it has no size option
}

// hash: the avatar hash Discord sent (null or empty when the person never set a picture)
function avatarUrl(uid, hash, size = 128) {
  const h = String(hash || '');
  return /^(?:a_)?[0-9a-f]{20,40}$/i.test(h) && /^\d{15,25}$/.test(String(uid)) ? `${CDN}/avatars/${uid}/${h}.png?size=${size}` : defaultAvatarUrl(uid);
}

module.exports = { defaultAvatarUrl, avatarUrl };
