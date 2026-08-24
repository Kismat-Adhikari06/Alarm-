// Time helpers: next-trigger computation, formatting and countdown text.
// All times are handled in the device's local timezone.

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const pad2 = (n) => String(n).padStart(2, '0');

export function parseHHMM(str) {
  const [h, m] = str.split(':').map(Number);
  return { h, m };
}

/**
 * Compute the next Date an alarm will fire, or null if it never will
 * (e.g. a one-time alarm whose time already passed today).
 * repeatDays empty = one-time (today only).
 */
export function nextTrigger(alarm, from = new Date()) {
  const { h, m } = parseHHMM(alarm.time);
  const days = alarm.repeatDays || [];
  for (let offset = 0; offset < 8; offset++) {
    const d = new Date(from);
    d.setDate(d.getDate() + offset);
    d.setHours(h, m, 0, 0);
    if (d.getTime() <= from.getTime()) continue;
    if (days.length === 0) return offset === 0 ? d : null;
    if (days.includes(d.getDay())) return d;
  }
  return null;
}

/** "07:30" + format -> "7:30 AM" or "07:30" */
export function formatTime(hhmm, use24) {
  const { h, m } = parseHHMM(hhmm);
  if (use24) return `${pad2(h)}:${pad2(m)}`;
  const hr = h % 12 || 12;
  return `${hr}:${pad2(m)} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Human-readable repeat schedule for the alarm list. */
export function repeatText(repeatDays) {
  const days = repeatDays || [];
  const all = [0, 1, 2, 3, 4, 5, 6];
  if (days.length === 0) return 'One time';
  if (days.length === 7) return 'Every day';
  if (days.join() === '1,2,3,4,5') return 'Weekdays';
  if (days.join() === '0,6') return 'Weekends';
  return days.map((d) => DAY_LABELS[d]).join(', ');
}

/** Countdown label like "in 3h 12m" / "in 45m" / "now". */
export function countdownText(date, now = new Date()) {
  if (!date) return '';
  let secs = Math.round((date.getTime() - now.getTime()) / 1000);
  if (secs <= 0) return 'now';
  if (secs < 60) return 'in less than a minute';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `in ${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) return `in ${hours}h ${remMins}m`;
  const d = Math.floor(hours / 24);
  return `in ${d}d ${hours % 24}h`;
}

/**
 * Returns the trigger timestamp if this alarm would have fired inside
 * [startMs, endMs], else null. Used to catch up on alarms missed while the
 * device was asleep or the app was closed/reloading.
 */
export function triggeredBetween(alarm, startMs, endMs) {
  const { h, m } = parseHHMM(alarm.time);
  const days = alarm.repeatDays || [];
  const endDate = new Date(endMs);
  for (let offset = -1; offset <= 8; offset++) {
    const d = new Date(startMs);
    d.setDate(d.getDate() + offset);
    d.setHours(h, m, 0, 0);
    const ts = d.getTime();
    if (ts < startMs || ts > endMs) continue;
    if (days.length === 0) {
      // One-time alarms only ever ring on the day they were scheduled.
      if (d.toDateString() === endDate.toDateString()) return ts;
      continue;
    }
    if (days.includes(d.getDay())) return ts;
  }
  return null;
}
