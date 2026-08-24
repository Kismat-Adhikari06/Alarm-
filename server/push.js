// Web Push support (VAPID). The server is the source of truth for alarm
// scheduling: at trigger time it pushes a message to every subscribed device,
// so alarms fire even when no browser window is open (Android/desktop Chrome,
// and iOS when the app is installed to the home screen).
//
// VAPID keys are generated once on first run and stored in the settings table.

const webpush = require('web-push');
const db = require('./db');

let cachedKeys = null;

function getVapidKeys() {
  if (cachedKeys) return cachedKeys;
  const pub = db.prepare("SELECT value FROM settings WHERE key = 'vapidPublic'").get();
  const priv = db.prepare("SELECT value FROM settings WHERE key = 'vapidPrivate'").get();
  if (pub && priv) {
    cachedKeys = { publicKey: JSON.parse(pub.value), privateKey: JSON.parse(priv.value) };
    return cachedKeys;
  }
  const keys = webpush.generateVAPIDKeys();
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  upsert.run('vapidPublic', JSON.stringify(keys.publicKey));
  upsert.run('vapidPrivate', JSON.stringify(keys.privateKey));
  cachedKeys = keys;
  return keys;
}

let configured = false;
function ensureConfigured() {
  if (!configured) {
    const { publicKey, privateKey } = getVapidKeys();
    webpush.setVapidDetails('mailto:alarm-clock@example.com', publicKey, privateKey);
    configured = true;
  }
}

/**
 * Send a JSON payload to every subscribed device.
 * Subscriptions that are gone (404/410) are removed automatically.
 */
function sendToAll(payload) {
  ensureConfigured();
  const subs = db.prepare('SELECT * FROM push_subscriptions').all();
  const body = JSON.stringify(payload);
  for (const s of subs) {
    webpush
      .sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body)
      .catch((err) => {
        if (err.statusCode === 404 || err.statusCode === 410) {
          db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(s.endpoint);
        } else {
          console.error('Push send failed:', err.statusCode || err.message);
        }
      });
  }
}

module.exports = { getVapidKeys, sendToAll };
