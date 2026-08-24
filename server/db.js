// SQLite database setup using Node's built-in `node:sqlite` module
// (Node 22.5+, stable in recent versions) - no native compilation needed.
//
// Data model:
//   alarms    - id, time (HH:MM), label, enabled, repeat_days (JSON array of 0-6,
//               empty = one-time), ringtone_id, volume (0-100), fade_in,
//               snooze_duration_min, max_snooze_count (NULL = unlimited),
//               created_at, updated_at
//   ringtones - id, name, file_url, is_default, uploaded_at
//   settings  - key/value store for global app settings

const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'alarm-clock.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS alarms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    time TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    repeat_days TEXT NOT NULL DEFAULT '[]',
    ringtone_id TEXT NOT NULL,
    volume INTEGER NOT NULL DEFAULT 80,
    fade_in INTEGER NOT NULL DEFAULT 0,
    snooze_duration_min INTEGER NOT NULL DEFAULT 5,
    max_snooze_count INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS ringtones (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 0,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  -- Web Push endpoints (one row per browser/device subscription)
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Server-side snoozes: alarms scheduled to re-fire via push at fire_at
  CREATE TABLE IF NOT EXISTS snoozes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alarm_id INTEGER NOT NULL,
    fire_at TEXT NOT NULL,
    snooze_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  -- Quiz questions for quiz missions (built-in seeded + user-created)
  CREATE TABLE IF NOT EXISTS quiz_questions (
    id TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    options TEXT NOT NULL,        -- JSON array of 4 strings
    correct_index INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    is_custom INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Lightweight migrations for databases created before a column existed.
function addColumn(table, colDef) {
  const name = colDef.split(' ')[0];
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDef}`);
  } catch (e) {
    if (!/duplicate column/i.test(e.message)) throw e;
  }
}
addColumn('alarms', "dismiss_method TEXT NOT NULL DEFAULT 'normal'");
addColumn('alarms', "mission_difficulty TEXT NOT NULL DEFAULT 'medium'");
addColumn('alarms', 'mission_streak_target INTEGER NOT NULL DEFAULT 3');
addColumn('alarms', "quiz_source TEXT NOT NULL DEFAULT 'mixed'");

/** Convert an alarm DB row into the JSON shape used by the API/client. */
function rowToAlarm(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    time: row.time,
    label: row.label,
    enabled: !!row.enabled,
    repeatDays: JSON.parse(row.repeat_days),
    ringtoneId: row.ringtone_id,
    volume: row.volume,
    fadeIn: !!row.fade_in,
    snoozeDurationMin: row.snooze_duration_min,
    maxSnoozeCount: row.max_snooze_count == null ? null : Number(row.max_snooze_count),
    dismissMethod: row.dismiss_method || 'normal',
    missionDifficulty: row.mission_difficulty || 'medium',
    missionStreakTarget: row.mission_streak_target == null ? 3 : Number(row.mission_streak_target),
    quizSource: row.quiz_source || 'mixed',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

module.exports = db;
module.exports.rowToAlarm = rowToAlarm;
