import React, { useRef, useState } from 'react';
import RingtonePicker from './RingtonePicker';

/**
 * Global settings: theme, time format, default snooze, default ringtone,
 * notification permission. Changes are persisted via PUT /api/settings.
 */
export default function SettingsPanel({
  settings, onPatch, ringtones, onUploadRingtone, onDeleteRingtone, onTestRing, onSetupPush,
  quizQuestions = [], onOpenQuizManager,
}) {
  const [showPicker, setShowPicker] = useState(false);
  const [notifState, setNotifState] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const testAudioRef = useRef(null);
  const [testError, setTestError] = useState(null);

  // Play the default ringtone for a few seconds so users can verify sound works.
  function testRingtone() {
    try { testAudioRef.current?.pause(); } catch { /* noop */ }
    const rt = ringtones.find((r) => r.id === settings.defaultRingtoneId) || ringtones[0];
    if (!rt) return;
    const audio = new Audio(rt.fileUrl);
    audio.volume = 0.9;
    testAudioRef.current = audio;
    audio.play()
      .then(() => setTimeout(() => { try { audio.pause(); } catch { /* noop */ } }, 4000))
      .catch(() => setTestError('Your browser blocked the sound. Click anywhere on the page and try again.'));
  }

  const [pushState, setPushState] = useState(null); // null = unknown, else message

  async function enableBackgroundAlarms() {
    try {
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission();
        setNotifState(perm);
        if (perm !== 'granted') return;
      }
      const result = await onSetupPush();
      setPushState(
        result === 'granted'
          ? '✓ This device will receive alarm notifications even when the app is closed.'
          : 'Push is not available in this browser (or permission was denied).'
      );
    } catch {
      setPushState('Could not enable push notifications. Try reloading the page.');
    }
  }

  const defaultRingtone = ringtones.find((r) => r.id === settings.defaultRingtoneId);

  return (
    <div className="settings">
      <h2 className="page-title">Settings</h2>

      <section className="card">
        <h4>Appearance</h4>
        <div className="segmented">
          {['system', 'light', 'dark'].map((t) => (
            <button
              key={t}
              className={settings.theme === t ? 'active' : ''}
              onClick={() => onPatch({ theme: t })}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <div className="setting-row spaced-top">
          <span>Time format</span>
          <div className="segmented small">
            <button className={settings.timeFormat === '12h' ? 'active' : ''} onClick={() => onPatch({ timeFormat: '12h' })}>12 h</button>
            <button className={settings.timeFormat === '24h' ? 'active' : ''} onClick={() => onPatch({ timeFormat: '24h' })}>24 h</button>
          </div>
        </div>
      </section>

      <section className="card">
        <h4>Alarms</h4>
        <label className="setting-col">
          <span>Default snooze duration: <strong>{settings.defaultSnoozeMin} min</strong></span>
          <input
            type="range"
            min="1"
            max="30"
            value={settings.defaultSnoozeMin}
            onChange={(e) => onPatch({ defaultSnoozeMin: Number(e.target.value) })}
            style={{ '--fill': `${((settings.defaultSnoozeMin - 1) / 29) * 100}%` }}
          />
        </label>

        <button className="row-btn" onClick={() => setShowPicker(true)}>
          <span>Default ringtone{defaultRingtone ? `: ${defaultRingtone.name}` : ''}</span>
          <span className="chev">›</span>
        </button>

        <div className="spaced-top">
          <button className="btn btn-secondary" onClick={testRingtone}>▶ Test ringtone</button>
          {onTestRing && (
            <button className="btn btn-secondary" style={{ marginLeft: 8 }} onClick={onTestRing}>
              🔔 Ring now (full test)
            </button>
          )}
          <p className="muted small-text" style={{ marginTop: 10 }}>
            "Test ringtone" checks your sound. "Ring now" shows the full alarm screen
            immediately — use it to confirm alarms work end to end.
          </p>
          {testError && <p className="inline-error" style={{ marginTop: 10 }}>{testError}</p>}
        </div>
      </section>

      <section className="card">
        <h4>Quiz questions</h4>
        <p className="muted small-text">
          Custom questions are mixed into quiz missions alongside the built-in
          trivia bank ({quizQuestions.filter((q) => !q.isCustom).length} built-in,
          {' '}{quizQuestions.filter((q) => q.isCustom).length} custom).
        </p>
        <button className="btn btn-secondary" onClick={onOpenQuizManager}>
          Manage quiz questions
        </button>
      </section>

      <section className="card">
        <h4>Notifications & background alarms</h4>
        <p className="muted small-text">
          Enable push so alarms ring like a real clock: the server notifies this
          device even when every app window is closed. On Android/desktop this
          works out of the box; on iOS the app must first be added to the Home
          Screen (Share → Add to Home Screen).
        </p>
        <button className="btn btn-secondary" onClick={enableBackgroundAlarms}>
          Enable background alarms
        </button>
        {pushState && <p className="ok-text spaced-top">{pushState}</p>}
        {notifState === 'granted' && !pushState && (
          <p className="ok-text spaced-top">✓ Notifications enabled</p>
        )}
        {notifState === 'denied' && (
          <p className="inline-error" style={{ marginTop: 10 }}>
            Blocked — enable notifications for this site in your browser settings.
          </p>
        )}
        {notifState === 'unsupported' && (
          <p className="muted spaced-top">Not supported by this browser.</p>
        )}
      </section>

      <section className="card">
        <h4>About</h4>
        <p className="muted small-text">
          Alarm Clock v1.0 — alarms fire while the app is open (even in a background
          tab, via notifications). Reliable firing with the screen closed requires an
          installed PWA with push notifications; see the README for the roadmap.
        </p>
      </section>

      {showPicker && (
        <RingtonePicker
          ringtones={ringtones}
          selectedId={null}
          onSelect={(id) => { onPatch({ defaultRingtoneId: id }); setShowPicker(false); }}
          onClose={() => setShowPicker(false)}
          onUpload={onUploadRingtone}
          onDelete={onDeleteRingtone}
        />
      )}
    </div>
  );
}
