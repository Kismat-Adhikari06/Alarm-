import React, { useEffect, useRef, useState } from 'react';
import { formatTime } from '../timeUtils';
import MissionOverlay from './MissionOverlay';

/**
 * Full-screen ringing view. Shows one alarm at a time; if more alarms fired
 * while this one is ringing they are queued and surfaced via `queuedCount`.
 *
 * Audio: HTML5 <audio> with looping playback, per-alarm volume, and optional
 * 30-second fade-in ramp.
 */
export default function RingingScreen({
  entry,          // { alarm, snoozeCount }
  ringtones,
  quizQuestions = [],
  timeFormat,
  canSnooze,
  onSnooze,
  onDismiss,
  queuedCount = 0,
}) {
  const alarm = entry.alarm;
  const [blocked, setBlocked] = useState(false);
  const [missionOpen, setMissionOpen] = useState(false);
  const audioRef = useRef(null);
  const hasMission = alarm.dismissMethod === 'math' || alarm.dismissMethod === 'quiz';

  // Start / clean up the alarm sound for this entry.
  useEffect(() => {
    setBlocked(false);
    const rt = ringtones.find((r) => r.id === alarm.ringtoneId) || ringtones[0];
    if (!rt) return;
    const audio = new Audio(rt.fileUrl);
    audio.loop = true;
    audioRef.current = audio;
    const target = Math.max(0.01, (alarm.volume ?? 80) / 100);

    let interval;
    if (alarm.fadeIn) {
      audio.volume = 0.01;
      const startedAt = Date.now();
      audio.play().catch(() => setBlocked(true));
      interval = setInterval(() => {
        const p = Math.min(1, (Date.now() - startedAt) / 30000); // ~30s ramp
        audio.volume = Math.max(0.01, target * p);
        if (p >= 1) clearInterval(interval);
      }, 250);
    } else {
      audio.volume = target;
      // Browsers may block autoplay; surface that to the user instead of
      // failing silently (they get a one-tap "enable sound" button).
      audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    }

    // Keep the screen awake while ringing where supported.
    let wakeLock = null;
    try {
      navigator.wakeLock?.request('screen').then((l) => { wakeLock = l; }).catch(() => {});
    } catch { /* unsupported */ }

    return () => {
      clearInterval(interval);
      try { wakeLock?.release(); } catch { /* noop */ }
      audio.pause();
      audio.src = '';
    };
  }, [entry, ringtones, alarm]);

  const max = alarm.maxSnoozeCount;
  const snoozeSub =
    max == null
      ? `${alarm.snoozeDurationMin} min`
      : `${alarm.snoozeDurationMin} min · ${entry.snoozeCount}/${max}`;

  return (
    <div className="ringing-screen">
      <div className="ringing-inner">
        <div className="ringing-pulse" aria-hidden />
        <span className="ringing-caption">⏰ Alarm</span>
        <h1 className="ringing-time">{formatTime(alarm.time, timeFormat === '24h')}</h1>
        <p className="ringing-label">{alarm.label || 'Alarm'}</p>
        <p className="ringing-date">
          {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
        </p>

        {blocked && (
          <button
            className="ring-unmute"
            onClick={() => {
              audioRef.current?.play().then(() => setBlocked(false)).catch(() => {});
            }}
          >
            🔊 Tap to enable sound
          </button>
        )}

        <div className="ringing-actions">
          {canSnooze ? (
            <>
              <button className="btn ring-btn snooze" onClick={() => onSnooze(entry)}>
                Snooze
                <small>{snoozeSub}</small>
              </button>
              <button
                className="btn ring-btn dismiss"
                onClick={() => {
                  // Missions open on top of the ringing screen; the sound keeps
                  // playing until the mission is completed.
                  if (hasMission) setMissionOpen(true);
                  else onDismiss(entry);
                }}
              >
                Dismiss
                {hasMission && (
                  <small>{alarm.dismissMethod === 'math' ? 'Math mission' : 'Quiz mission'}</small>
                )}
              </button>
            </>
          ) : (
            /* Snooze limit reached -> force full ring, only Dismiss remains. */
            <>
              <button className="btn ring-btn dismiss wide" onClick={() => onDismiss(entry)}>
                Dismiss
              </button>
              <p className="ringing-note">Snooze limit reached</p>
            </>
          )}
        </div>

        {queuedCount > 1 && (
          <p className="ringing-queued">＋{queuedCount - 1} more alarm{queuedCount > 2 ? 's' : ''} waiting</p>
        )}
      </div>

      {missionOpen && (
        <MissionOverlay
          alarm={alarm}
          quizQuestions={quizQuestions}
          onComplete={() => {
            setMissionOpen(false);
            onDismiss(entry);
          }}
        />
      )}
    </div>
  );
}
