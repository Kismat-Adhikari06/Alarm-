// Server-side alarm scheduler.
//
// Every 20 s this checks for alarms whose trigger time just passed and sends a
// Web Push to all subscribed devices. This is what makes alarms work like a
// real clock: the server fires them even when no browser window is open.
// (The client also detects triggers locally while the app is open - identical
// payloads are deduped on the client via fired keys and notification tags.)

const db = require('./db');
const { rowToAlarm } = require('./db');
const { sendToAll } = require('./push');

// Returns the trigger timestamp if this alarm fired inside [startMs, endMs].
// Uses the server's local timezone (same machine as the browser in dev; see
// README note if you deploy to a server in another timezone).
function triggeredBetween(alarm, startMs, endMs) {
  const [h, m] = alarm.time.split(':').map(Number);
  const days = alarm.repeatDays || [];
  const start = new Date(startMs);
  const endDate = new Date(endMs);
  for (let offset = -1; offset <= 8; offset++) {
    const d = new Date(startMs);
    d.setDate(d.getDate() + offset);
    d.setHours(h, m, 0, 0);
    const ts = d.getTime();
    if (ts < startMs || ts > endMs) continue;
    if (days.length === 0) {
      if (d.toDateString() === endDate.toDateString()) return ts;
      continue;
    }
    if (days.includes(d.getDay())) return ts;
  }
  return null;
}

// Dedupe sent pushes: key -> sentAt (pruned periodically).
const sent = new Map();

function alarmPayload(alarm, { snoozeCount = 0, ts = Date.now() } = {}) {
  return {
    type: 'alarm',
    alarmId: alarm.id,
    time: alarm.time,
    label: alarm.label,
    ringtoneId: alarm.ringtoneId,
    volume: alarm.volume,
    fadeIn: alarm.fadeIn,
    snoozeDurationMin: alarm.snoozeDurationMin,
    maxSnoozeCount: alarm.maxSnoozeCount,
    dismissMethod: alarm.dismissMethod,
    missionDifficulty: alarm.missionDifficulty,
    missionStreakTarget: alarm.missionStreakTarget,
    quizSource: alarm.quizSource,
    snoozeCount,
    ts,
  };
}

function tick() {
  const now = Date.now();

  // 1) Regular alarms that just fired (65 s window).
  for (const row of db.prepare('SELECT * FROM alarms WHERE enabled = 1').all()) {
    const alarm = rowToAlarm(row);
    const ts = triggeredBetween(alarm, now - 65000, now);
    if (ts === null) continue;
    const key = `alarm-${alarm.id}@${ts}`;
    if (sent.has(key)) continue;
    sent.set(key, now);

    // One-time alarms are disabled server-side so they never fire again.
    if (alarm.repeatDays.length === 0) {
      db.prepare('UPDATE alarms SET enabled = 0 WHERE id = ?').run(alarm.id);
    }
    sendToAll(alarmPayload(alarm, { ts }));
  }

  // 2) Server-side snoozes that are due (created from notification buttons).
  const due = db.prepare('SELECT * FROM snoozes WHERE fire_at <= ?').all(new Date(now).toISOString());
  for (const s of due) {
    db.prepare('DELETE FROM snoozes WHERE id = ?').run(s.id);
    const row = db.prepare('SELECT * FROM alarms WHERE id = ?').get(s.alarm_id);
    if (!row || !row.enabled) continue;
    const key = `snooze-${s.id}`;
    if (sent.has(key)) continue;
    sent.set(key, now);
    sendToAll(alarmPayload(rowToAlarm(row), { snoozeCount: s.snooze_count, ts: new Date(s.fire_at).getTime() }));
  }

  // Prune old dedupe entries.
  if (sent.size > 1000) {
    for (const [k, t] of sent) if (now - t > 3600000) sent.delete(k);
  }
}

function startScheduler() {
  setInterval(tick, 20000);
  tick();
}

module.exports = { startScheduler };
