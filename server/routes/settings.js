// Global settings: stored as key/value rows, exposed as a single JSON object.

const express = require('express');
const db = require('../db');

const router = express.Router();

const DEFAULTS = {
  timeFormat: '12h',            // '12h' | '24h'
  theme: 'system',              // 'system' | 'light' | 'dark'
  defaultSnoozeMin: 5,          // 1-30
  defaultRingtoneId: 'def-classic-beep',
};

function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const allowed = Object.keys(DEFAULTS); // never expose internal keys (VAPID etc.)
  const stored = Object.fromEntries(
    rows.filter((r) => allowed.includes(r.key)).map((r) => [r.key, JSON.parse(r.value)])
  );
  return { ...DEFAULTS, ...stored };
}

router.get('/', (req, res) => {
  res.json(getSettings());
});

router.put('/', (req, res) => {
  const body = req.body || {};
  const updates = {};

  if (body.timeFormat !== undefined) {
    if (!['12h', '24h'].includes(body.timeFormat)) {
      return res.status(400).json({ error: 'timeFormat must be "12h" or "24h".' });
    }
    updates.timeFormat = body.timeFormat;
  }
  if (body.theme !== undefined) {
    if (!['system', 'light', 'dark'].includes(body.theme)) {
      return res.status(400).json({ error: 'theme must be "system", "light" or "dark".' });
    }
    updates.theme = body.theme;
  }
  if (body.defaultSnoozeMin !== undefined) {
    const s = Math.round(Number(body.defaultSnoozeMin));
    if (!Number.isInteger(s) || s < 1 || s > 30) {
      return res.status(400).json({ error: 'defaultSnoozeMin must be 1-30.' });
    }
    updates.defaultSnoozeMin = s;
  }
  if (body.defaultRingtoneId !== undefined) {
    if (body.defaultRingtoneId === null) {
      updates.defaultRingtoneId = null;
    } else {
      const rt = db.prepare('SELECT id FROM ringtones WHERE id = ?').get(String(body.defaultRingtoneId));
      if (!rt) return res.status(400).json({ error: 'Unknown ringtone.' });
      updates.defaultRingtoneId = String(body.defaultRingtoneId);
    }
  }

  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  db.exec('BEGIN');
  try {
    for (const [k, v] of Object.entries(updates)) upsert.run(k, JSON.stringify(v));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  res.json(getSettings());
});

module.exports = router;
