// Push subscription management endpoints.

const express = require('express');
const db = require('../db');
const { getVapidKeys } = require('../push');

const router = express.Router();

router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: getVapidKeys().publicKey });
});

router.post('/subscribe', (req, res) => {
  const sub = req.body?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return res.status(400).json({ error: 'Invalid push subscription.' });
  }
  db.prepare(`
    INSERT INTO push_subscriptions (endpoint, p256dh, auth)
    VALUES (?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth
  `).run(sub.endpoint, sub.keys.p256dh, sub.keys.auth);
  res.json({ ok: true });
});

router.post('/unsubscribe', (req, res) => {
  const endpoint = req.body?.endpoint;
  if (!endpoint) return res.status(400).json({ error: 'Missing endpoint.' });
  db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
  res.json({ ok: true });
});

module.exports = router;
