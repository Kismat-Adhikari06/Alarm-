const express = require('express');
const db = require('../db');
const { rowToAlarm } = require('../db');

const router = express.Router();

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Wrap a handler so thrown {status,message} errors become clean JSON responses. */
const h = (fn) => (req, res) => {
  try {
    fn(req, res);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Server error' });
  }
};

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  throw e;
}

/**
 * Validate & normalize an alarm payload coming from the client.
 * Returns only whitelisted fields with sane values.
 */
function sanitizeAlarm(body, { partial = false, existing = null } = {}) {
  const out = {};

  if (!partial || body.time !== undefined) {
    if (typeof body.time !== 'string' || !TIME_RE.test(body.time)) {
      fail(400, 'Invalid time. Expected 24-hour "HH:MM", e.g. "07:30".');
    }
    out.time = body.time;
  }

  if (body.label !== undefined) {
    out.label = String(body.label ?? '').trim().slice(0, 100);
  }

  if (body.enabled !== undefined) out.enabled = body.enabled ? 1 : 0;

  if (body.repeatDays !== undefined) {
    if (!Array.isArray(body.repeatDays)) fail(400, 'repeatDays must be an array.');
    const days = [...new Set(body.repeatDays.map(Number))].filter(
      (d) => Number.isInteger(d) && d >= 0 && d <= 6
    );
    days.sort((a, b) => a - b);
    out.repeat_days = JSON.stringify(days); // empty array = one-time alarm
  }

  if (body.ringtoneId !== undefined) {
    const rt = db.prepare('SELECT id FROM ringtones WHERE id = ?').get(String(body.ringtoneId));
    if (!rt) fail(400, 'Unknown ringtone.');
    out.ringtone_id = String(body.ringtoneId);
  } else if (!partial && !existing && !out.ringtone_id) {
    // New alarms must always have a ringtone; default to first available.
    const first = db.prepare('SELECT id FROM ringtones ORDER BY is_default DESC, name LIMIT 1').get();
    if (!first) fail(500, 'No ringtones available.');
    out.ringtone_id = first.id;
  }

  if (body.volume !== undefined) {
    const v = Math.round(Number(body.volume));
    if (Number.isNaN(v)) fail(400, 'Volume must be a number.');
    out.volume = Math.max(0, Math.min(100, v));
  }

  if (body.fadeIn !== undefined) out.fade_in = body.fadeIn ? 1 : 0;

  if (body.snoozeDurationMin !== undefined) {
    const s = Math.round(Number(body.snoozeDurationMin));
    if (!Number.isInteger(s) || s < 1 || s > 30) fail(400, 'Snooze duration must be 1-30 minutes.');
    out.snooze_duration_min = s;
  }

  if (body.maxSnoozeCount !== undefined) {
    if (body.maxSnoozeCount === null || body.maxSnoozeCount === '' ) {
      out.max_snooze_count = null; // unlimited
    } else {
      const m = Math.round(Number(body.maxSnoozeCount));
      if (!Number.isInteger(m) || m < 1 || m > 99) fail(400, 'Max snooze count must be 1-99 or null.');
      out.max_snooze_count = m;
    }
  }

  // Mission (dismiss method) fields
  if (body.dismissMethod !== undefined) {
    if (!['normal', 'math', 'quiz'].includes(body.dismissMethod)) {
      fail(400, 'dismissMethod must be "normal", "math" or "quiz".');
    }
    out.dismiss_method = body.dismissMethod;
  }
  if (body.missionDifficulty !== undefined) {
    if (!['easy', 'medium', 'hard'].includes(body.missionDifficulty)) {
      fail(400, 'missionDifficulty must be "easy", "medium" or "hard".');
    }
    out.mission_difficulty = body.missionDifficulty;
  }
  if (body.missionStreakTarget !== undefined) {
    const n = Math.round(Number(body.missionStreakTarget));
    if (!Number.isInteger(n) || n < 1 || n > 10) fail(400, 'missionStreakTarget must be 1-10.');
    out.mission_streak_target = n;
  }
  if (body.quizSource !== undefined) {
    if (!['builtin', 'custom', 'mixed'].includes(body.quizSource)) {
      fail(400, 'quizSource must be "builtin", "custom" or "mixed".');
    }
    out.quiz_source = body.quizSource;
  }

  return out;
}

router.get(
  '/',
  h((req, res) => {
    const rows = db.prepare('SELECT * FROM alarms ORDER BY time ASC').all();
    res.json(rows.map(rowToAlarm));
  })
);

router.get(
  '/:id',
  h((req, res) => {
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Alarm not found' });
    res.json(rowToAlarm(row));
  })
);

router.post(
  '/',
  h((req, res) => {
    const fields = sanitizeAlarm(req.body);
    const now = new Date().toISOString();
    const stmt = db.prepare(`
      INSERT INTO alarms (time, label, enabled, repeat_days, ringtone_id, volume, fade_in,
                          snooze_duration_min, max_snooze_count, dismiss_method, mission_difficulty,
                          mission_streak_target, quiz_source, created_at, updated_at)
      VALUES (@time, @label, @enabled, @repeat_days, @ringtone_id, @volume, @fade_in,
              @snooze_duration_min, @max_snooze_count, @dismiss_method, @mission_difficulty,
              @mission_streak_target, @quiz_source, @created_at, @updated_at)
    `);
    const payload = {
      time: fields.time,
      label: fields.label ?? '',
      enabled: fields.enabled === undefined ? 1 : fields.enabled,
      repeat_days: fields.repeat_days ?? '[]',
      ringtone_id: fields.ringtone_id,
      volume: fields.volume ?? 80,
      fade_in: fields.fade_in ?? 0,
      snooze_duration_min: fields.snooze_duration_min ?? 5,
      max_snooze_count: fields.max_snooze_count === undefined ? null : fields.max_snooze_count,
      dismiss_method: fields.dismiss_method ?? 'normal',
      mission_difficulty: fields.mission_difficulty ?? 'medium',
      mission_streak_target: fields.mission_streak_target ?? 3,
      quiz_source: fields.quiz_source ?? 'mixed',
      created_at: now,
      updated_at: now,
    };
    const info = stmt.run(payload);
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(rowToAlarm(row));
  })
);

router.put(
  '/:id',
  h((req, res) => {
    const existing = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Alarm not found' });
    const fields = sanitizeAlarm(req.body, { partial: true });
    fields.updated_at = new Date().toISOString();
    const sets = Object.keys(fields).map((k) => `${k} = @${k}`).join(', ');
    db.prepare(`UPDATE alarms SET ${sets} WHERE id = @id`).run({ ...fields, id: existing.id });
    // Editing an alarm invalidates any pending server-side snooze for it.
    db.prepare('DELETE FROM snoozes WHERE alarm_id = ?').run(existing.id);
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(existing.id);
    res.json(rowToAlarm(row));
  })
);

router.delete(
  '/:id',
  h((req, res) => {
    const info = db.prepare('DELETE FROM alarms WHERE id = ?').run(req.params.id);
    if (info.changes === 0) return res.status(404).json({ error: 'Alarm not found' });
    db.prepare('DELETE FROM snoozes WHERE alarm_id = ?').run(req.params.id);
    res.status(204).end();
  })
);

// Server-side snooze: schedules a push re-fire without any browser open.
// Called by the service worker when the user taps "Snooze" on a notification.
router.post(
  '/:id/snooze',
  h((req, res) => {
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Alarm not found' });
    const count = Math.max(0, Math.round(Number(req.body?.count) || 0));
    const fireAt = new Date(Date.now() + row.snooze_duration_min * 60000).toISOString();
    db.prepare('INSERT INTO snoozes (alarm_id, fire_at, snooze_count) VALUES (?, ?, ?)')
      .run(row.id, fireAt, count + 1);
    res.json({ ok: true, fireAt, snoozeCount: count + 1 });
  })
);

// Server-side dismiss: cancels pending snoozes; one-time alarms are disabled.
// Called by the service worker when the user taps "Dismiss" on a notification.
router.post(
  '/:id/dismiss',
  h((req, res) => {
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Alarm not found' });
    db.prepare('DELETE FROM snoozes WHERE alarm_id = ?').run(row.id);
    if (JSON.parse(row.repeat_days).length === 0) {
      db.prepare('UPDATE alarms SET enabled = 0 WHERE id = ?').run(row.id);
    }
    res.json({ ok: true });
  })
);

// Convenience endpoint: duplicate an existing alarm.
router.post(
  '/:id/duplicate',
  h((req, res) => {
    const src = db.prepare('SELECT * FROM alarms WHERE id = ?').get(req.params.id);
    if (!src) return res.status(404).json({ error: 'Alarm not found' });
    const now = new Date().toISOString();
    const label = src.label ? `${src.label} (copy)`.slice(0, 100) : 'Alarm (copy)';
    const info = db.prepare(`
      INSERT INTO alarms (time, label, enabled, repeat_days, ringtone_id, volume, fade_in,
                          snooze_duration_min, max_snooze_count, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(src.time, label, src.enabled, src.repeat_days, src.ringtone_id, src.volume,
           src.fade_in, src.snooze_duration_min, src.max_snooze_count, now, now);
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(rowToAlarm(row));
  })
);

module.exports = router;
