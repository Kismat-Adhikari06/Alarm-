import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import {
  nextTrigger, countdownText, formatTime, repeatText, triggeredBetween,
} from './timeUtils';
import AlarmItem from './components/AlarmItem';
import AlarmForm from './components/AlarmForm';
import SettingsPanel from './components/SettingsPanel';
import RingingScreen from './components/RingingScreen';
import ConfirmDialog from './components/ConfirmDialog';
import { PlusIcon, GearIcon, BellIcon } from './components/Icons';
import { setupPush } from './pushClient';
import QuizManager from './components/QuizManager';

export default function App() {
  const [alarms, setAlarms] = useState(null);          // null = still loading
  const [ringtones, setRingtones] = useState([]);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [settings, setSettings] = useState({ timeFormat: '12h', theme: 'system', defaultSnoozeMin: 5, defaultRingtoneId: null });
  const [tab, setTab] = useState('alarms');
  const [editing, setEditing] = useState(undefined);   // undefined=closed | null=new | alarm=edit
  const [quizManagerOpen, setQuizManagerOpen] = useState(false);
  const [ringQueue, setRingQueue] = useState([]);      // stacked ringing entries
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState(null);
  const [now, setNow] = useState(new Date());

  const firedKeys = useRef(new Set());                 // dedupe fires within the same minute
  const snoozedRef = useRef([]);                       // [{alarm, fireAt, snoozeCount}] - not render state
  const lastSeenRef = useRef(null);                    // last tick time, for sleep/resume catch-up
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // ---- Initial load -------------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const [a, r, s, q] = await Promise.all([
          api.getAlarms(), api.getRingtones(), api.getSettings(), api.getQuizQuestions(),
        ]);
        setAlarms(a);
        setRingtones(r);
        setSettings(s);
        setQuizQuestions(q);
        localStorage.setItem('alarm-settings', JSON.stringify(s));
      } catch (e) {
        showToast(e.message);
        setAlarms([]);
      }
    })();
  }, [showToast]);

  // ---- Theme --------------------------------------------------------------
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const t = settings.theme;
      const dark = t === 'dark' || (t === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [settings.theme]);

  // Ask for notification permission on first user interaction (browsers
  // require a gesture), then subscribe this device to server-side alarm
  // pushes so alarms fire even with the app closed.
  const enablePush = useCallback(() => {
    if (!('Notification' in window)) return;
    const go = async () => {
      window.removeEventListener('pointerdown', go);
      try {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission === 'granted') await setupPush();
      } catch { /* push setup is best-effort */ }
    };
    window.addEventListener('pointerdown', go);
  }, []);

  useEffect(() => {
    enablePush();
  }, [enablePush]);

  // ---- Alarm firing loop ----------------------------------------------------
  const fire = useCallback((alarm, snoozeCount) => {
    // One-time alarms auto-disable as soon as they ring so they never re-fire.
    if ((alarm.repeatDays || []).length === 0 && alarm.enabled) {
      api.updateAlarm(alarm.id, { enabled: false })
        .then(() => setAlarms((prev) => prev?.map((x) => (x.id === alarm.id ? { ...x, enabled: false } : x)) ?? prev))
        .catch((e) => showToast(e.message));
    }
    // System notification when the tab is hidden/backgrounded.
    try {
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(alarm.label ? `⏰ ${alarm.label}` : '⏰ Alarm', {
          body: `${formatTime(alarm.time, settings.timeFormat === '24h')} — tap to open the app`,
          tag: `alarm-${alarm.id}`,
        });
      }
      navigator.vibrate?.([500, 250, 500, 250, 800]);
    } catch { /* notification APIs are best-effort */ }

    setRingQueue((q) =>
      q.some((e) => e.alarm.id === alarm.id)
        ? q // already ringing this alarm (e.g. duplicate tick) - ignore
        : [...q, { alarm, snoozeCount }]
    );
  }, [showToast, settings.timeFormat]);

  useEffect(() => {
    const iv = setInterval(() => {
      const nowMs = Date.now();
      setNow(new Date(nowMs));

      const lastSeen = lastSeenRef.current;
      lastSeenRef.current = nowMs;

      // Sleep / resume catch-up: if the tick gap was large (device slept, tab
      // suspended or reloaded), ring any enabled alarm that fired in between.
      if (alarms && lastSeen && nowMs - lastSeen > 100000) {
        for (const a of alarms) {
          if (!a.enabled) continue;
          const ts = triggeredBetween(a, Math.max(0, lastSeen - 70000), nowMs);
          if (ts !== null) {
            const key = `${a.id}@${ts}`;
            if (!firedKeys.current.has(key)) {
              firedKeys.current.add(key);
              fire(a, 0);
            }
          }
        }
      }

      // Enabled alarms whose trigger time just passed (70s tolerance for
      // background-tab timer throttling). We check the recent past directly
      // instead of "next trigger" - once 8:34:00 passes, nextTrigger already
      // points at tomorrow, which is exactly the bug this avoids.
      if (alarms) {
        for (const a of alarms) {
          if (!a.enabled) continue;
          const ts = triggeredBetween(a, nowMs - 70000, nowMs);
          if (ts !== null) {
            const key = `${a.id}@${ts}`;
            if (!firedKeys.current.has(key)) {
              firedKeys.current.add(key);
              fire(a, 0);
            }
          }
        }
      }

      // Snoozed alarms that are due (kept in a ref: no re-render needed).
      const due = snoozedRef.current.filter((s) => s.fireAt <= nowMs);
      for (const s of due) {
        const key = `snooze-${s.alarm.id}@${s.fireAt}`;
        if (!firedKeys.current.has(key)) {
          firedKeys.current.add(key);
          fire(s.alarm, s.snoozeCount);
        }
      }
      if (due.length > 0) {
        snoozedRef.current = snoozedRef.current.filter((s) => s.fireAt > nowMs);
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [alarms, fire]);

  // ---- Push / service-worker messages ---------------------------------------
  // The service worker forwards alarms when the app is visible, and asks us to
  // ring a specific alarm when the user taps one of its notifications.
  // (Defined after `fire` above - it depends on it.)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event) => {
      const d = event.data || {};
      if (d.type !== 'alarm' && d.type !== 'ring') return;

      const known = alarms?.find((a) => a.id === d.alarmId);
      const alarm = known || {
        id: d.alarmId,
        time: d.time,
        label: d.label,
        repeatDays: [0, 1, 2, 3, 4, 5, 6],
        ringtoneId: settings.defaultRingtoneId,
        volume: d.volume ?? 80,
        fadeIn: !!d.fadeIn,
        snoozeDurationMin: d.snoozeDurationMin || 5,
        maxSnoozeCount: d.maxSnoozeCount ?? null,
        dismissMethod: d.dismissMethod || 'normal',
        missionDifficulty: d.missionDifficulty || 'medium',
        missionStreakTarget: d.missionStreakTarget ?? 3,
        quizSource: d.quizSource || 'mixed',
      };
      const key = `push-${d.alarmId}@${d.ts || 'tap'}`;
      if (firedKeys.current.has(key)) return;
      firedKeys.current.add(key);
      fire(alarm, d.snoozeCount || 0);
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [alarms, fire, settings.defaultRingtoneId]);

  // Opened via notification tap on a fresh window: /?ring=ALARM_ID
  useEffect(() => {
    if (!alarms) return;
    const params = new URLSearchParams(window.location.search);
    const ringId = params.get('ring');
    if (!ringId) return;
    params.delete('ring');
    window.history.replaceState({}, '', window.location.pathname);
    const alarm = alarms.find((a) => String(a.id) === String(ringId));
    if (alarm) {
      const key = `url-${alarm.id}`;
      if (!firedKeys.current.has(key)) {
        firedKeys.current.add(key);
        fire(alarm, 0);
      }
    }
  }, [alarms, fire]);

  // ---- Ringing actions ------------------------------------------------------
  const handleSnooze = useCallback((entry) => {
    const { alarm, snoozeCount } = entry;
    setRingQueue((q) => q.filter((e) => e !== entry));
    snoozedRef.current.push({
      alarm,
      snoozeCount: snoozeCount + 1,
      fireAt: Date.now() + alarm.snoozeDurationMin * 60000,
    });
  }, []);

  const handleDismiss = useCallback((entry) => {
    setRingQueue((q) => q.filter((e) => e !== entry));
  }, []);

  // ---- CRUD helpers -----------------------------------------------------------
  const saveAlarm = async (payload) => {
    try {
      const saved = editing
        ? await api.updateAlarm(editing.id, payload)
        : await api.createAlarm(payload);
      setAlarms((prev) => {
        const list = prev.filter((a) => a.id !== saved.id);
        return [...list, saved];
      });
    } catch (e) {
      showToast(e.message);
      throw e;
    }
  };

  const toggleAlarm = async (alarm, enabled) => {
    setAlarms((prev) => prev.map((a) => (a.id === alarm.id ? { ...a, enabled } : a)));
    try {
      await api.updateAlarm(alarm.id, { enabled });
    } catch (e) {
      showToast(e.message);
      setAlarms((prev) => prev.map((a) => (a.id === alarm.id ? { ...a, enabled: !enabled } : a)));
    }
  };

  const deleteAlarm = (alarm) => {
    setConfirm({
      title: 'Delete alarm?',
      message: `"${alarm.label || formatTime(alarm.time, settings.timeFormat === '24h')}" will be permanently removed.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await api.deleteAlarm(alarm.id);
          setAlarms((prev) => prev.filter((a) => a.id !== alarm.id));
        } catch (e) { showToast(e.message); }
      },
    });
  };

  const duplicateAlarm = async (alarm) => {
    try {
      const copy = await api.duplicateAlarm(alarm.id);
      setAlarms((prev) => [...prev, copy]);
    } catch (e) { showToast(e.message); }
  };

  const uploadRingtone = async (formData) => {
    const rt = await api.uploadRingtone(formData);
    setRingtones((prev) => [rt, ...prev]);
    return rt;
  };

  // ---- Quiz question management ----
  const refreshQuiz = async () => setQuizQuestions(await api.getQuizQuestions());
  const createQuizQuestion = async (q) => {
    const created = await api.createQuizQuestion(q);
    await refreshQuiz();
    return created;
  };
  const updateQuizQuestion = async (id, q) => {
    await api.updateQuizQuestion(id, q);
    await refreshQuiz();
  };
  const deleteQuizQuestion = (q) => {
    setConfirm({
      title: 'Delete question?',
      message: `"${q.question.slice(0, 80)}${q.question.length > 80 ? '…' : ''}" will be removed.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await api.deleteQuizQuestion(q.id);
          await refreshQuiz();
        } catch (e) { showToast(e.message); }
      },
    });
  };

  const patchSettings = async (patch) => {
    const optimistic = { ...settings, ...patch };
    setSettings(optimistic);
    localStorage.setItem('alarm-settings', JSON.stringify(optimistic));
    try {
      const saved = await api.updateSettings(patch);
      setSettings(saved);
      localStorage.setItem('alarm-settings', JSON.stringify(saved));
    } catch (e) {
      showToast(e.message);
      setSettings(settings); // revert
    }
  };

  // Immediately show the full ringing UI with a fake alarm - end-to-end test.
  const testRing = useCallback(() => {
    const rt = ringtones.find((r) => r.id === settings.defaultRingtoneId) || ringtones[0];
    const pad = (n) => String(n).padStart(2, '0');
    const d = new Date();
    setRingQueue((q) => [
      ...q,
      {
        alarm: {
          id: '__test__',
          time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
          label: 'Test — it works! 🎉',
          repeatDays: [0, 1, 2, 3, 4, 5, 6],
          ringtoneId: rt?.id,
          volume: 80,
          fadeIn: false,
          snoozeDurationMin: 1,
          maxSnoozeCount: null,
        },
        snoozeCount: 0,
      },
    ]);
  }, [ringtones, settings.defaultRingtoneId]);

  // ---- Derived data ------------------------------------------------------------
  const sortedAlarms = useMemo(() => {
    if (!alarms) return [];
    return [...alarms].sort((a, b) => {
      const ta = nextTrigger(a, now)?.getTime() ?? Infinity;
      const tb = nextTrigger(b, now)?.getTime() ?? Infinity;
      return ta !== tb ? ta - tb : a.time.localeCompare(b.time);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alarms, Math.floor(now.getTime() / 60000)]);

  const upcoming = useMemo(() => {
    let best = null;
    for (const a of alarms || []) {
      if (!a.enabled) continue;
      const t = nextTrigger(a, now);
      if (t && (!best || t < best.date)) best = { alarm: a, date: t };
    }
    return best;
  }, [alarms, now]);

  const currentEntry = ringQueue[0];
  const currentCanSnooze =
    currentEntry &&
    (currentEntry.alarm.maxSnoozeCount == null ||
     currentEntry.snoozeCount < currentEntry.alarm.maxSnoozeCount);

  // ---- Render -------------------------------------------------------------------
  return (
    <div className="app">
      {currentEntry && (
        <RingingScreen
          key={currentEntry.alarm.id}
          entry={currentEntry}
          ringtones={ringtones}
          quizQuestions={quizQuestions}
          timeFormat={settings.timeFormat}
          canSnooze={currentCanSnooze}
          onSnooze={handleSnooze}
          onDismiss={handleDismiss}
          queuedCount={ringQueue.length}
        />
      )}

      <div className="container">
        <header className="app-header">
          <div>
            <p className="clock-now">{formatTime(
              `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
              settings.timeFormat === '24h'
            )}</p>
            <p className="clock-date">
              {now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
          </div>
          {upcoming && (
            <div className="next-banner">
              <BellIcon />
              <div>
                <strong>{formatTime(upcoming.alarm.time, settings.timeFormat === '24h')}</strong>
                <span>{countdownText(upcoming.date, now)}</span>
              </div>
            </div>
          )}
          <nav className="desktop-nav">
            <button className={tab === 'alarms' ? 'active' : ''} onClick={() => setTab('alarms')}>Alarms</button>
            <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>Settings</button>
            <button className="desktop-add" onClick={() => setEditing(null)}>＋ New alarm</button>
          </nav>
        </header>

        {tab === 'alarms' && (
          <main>
            {alarms === null ? (
              <p className="muted center">Loading…</p>
            ) : sortedAlarms.length === 0 ? (
              <div className="empty-state">
                <span className="empty-icon">⏰</span>
                <h3>No alarms yet</h3>
                <p>Tap the ＋ button to add your first alarm.</p>
              </div>
            ) : (
              sortedAlarms.map((a) => (
                <AlarmItem
                  key={a.id}
                  alarm={a}
                  timeFormat={settings.timeFormat}
                  now={now}
                  onEdit={setEditing}
                  onToggle={toggleAlarm}
                  onDuplicate={duplicateAlarm}
                  onDelete={deleteAlarm}
                />
              ))
            )}
          </main>
        )}

        {tab === 'settings' && (
          <SettingsPanel
            settings={settings}
            onPatch={patchSettings}
            ringtones={ringtones}
            onUploadRingtone={uploadRingtone}
            onDeleteRingtone={deleteRingtoneById}
            onTestRing={testRing}
            onSetupPush={() => setupPush()}
            quizQuestions={quizQuestions}
            onCreateQuizQuestion={createQuizQuestion}
            onUpdateQuizQuestion={updateQuizQuestion}
            onDeleteQuizQuestion={deleteQuizQuestion}
            onOpenQuizManager={() => setQuizManagerOpen(true)}
          />
        )}
      </div>

      <button className="fab" aria-label="Add alarm" onClick={() => setEditing(null)}>
        <PlusIcon />
      </button>

      <nav className="bottom-nav">
        <button className={tab === 'alarms' ? 'active' : ''} onClick={() => setTab('alarms')}>
          <BellIcon />
          <span>Alarms</span>
        </button>
        <button className={tab === 'settings' ? 'active' : ''} onClick={() => setTab('settings')}>
          <GearIcon />
          <span>Settings</span>
        </button>
      </nav>

      {editing !== undefined && (
        <AlarmForm
          key={editing ? editing.id : 'new'}
          alarm={editing}
          ringtones={ringtones}
          quizQuestions={quizQuestions}
          settings={settings}
          onClose={() => setEditing(undefined)}
          onSave={saveAlarm}
          onDelete={() => editing && deleteAlarm(editing)}
          onUploadRingtone={uploadRingtone}
          onDeleteRingtone={deleteRingtoneById}
        />
      )}

      {quizManagerOpen && (
        <QuizManager
          questions={quizQuestions}
          onCreate={createQuizQuestion}
          onUpdate={updateQuizQuestion}
          onDelete={deleteQuizQuestion}
          onClose={() => setQuizManagerOpen(false)}
        />
      )}

      <ConfirmDialog config={confirm} onCancel={() => setConfirm(null)} />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );

  // Shared delete-ringtone flow used by both the settings panel and the form.
  function deleteRingtoneById(id) {
    const rt = ringtones.find((r) => r.id === id);
    setConfirm({
      title: 'Delete ringtone?',
      message: `"${rt?.name}" will be removed. Alarms using it switch to a default sound.`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await api.deleteRingtone(id);
          setRingtones((prev) => prev.filter((r) => r.id !== id));
        } catch (e) { showToast(e.message); }
      },
    });
  }
}
