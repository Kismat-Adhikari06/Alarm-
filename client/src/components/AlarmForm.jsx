import React, { useMemo, useState } from 'react';
import TimeWheel from './TimeWheel';
import RingtonePicker from './RingtonePicker';
import Toggle from './Toggle';
import { DAY_INITIALS } from '../timeUtils';

const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKENDS = [0, 6];
const EVERYDAY = [0, 1, 2, 3, 4, 5, 6];

/**
 * Add/Edit alarm sheet.
 * Pass `alarm=null` to create a new one, or an existing alarm object to edit.
 */
export default function AlarmForm({
  alarm,
  ringtones,
  quizQuestions = [],
  settings,
  onClose,
  onSave,            // async (payload) => saved alarm
  onDelete,          // async () => void (only shown when editing)
  onUploadRingtone,  // async (formData) => new ringtone
  onDeleteRingtone,  // async (id) => void
}) {
  const isNew = !alarm;
  const defaults = useMemo(
    () => ringtones.find((r) => r.id === settings.defaultRingtoneId) || ringtones[0],
    [ringtones, settings.defaultRingtoneId]
  );

  const [time, setTime] = useState(alarm?.time || '07:30');
  const [label, setLabel] = useState(alarm?.label || '');
  const [repeatDays, setRepeatDays] = useState(alarm?.repeatDays || []);
  const [ringtoneId, setRingtoneId] = useState(alarm?.ringtoneId || defaults?.id || null);
  const [volume, setVolume] = useState(alarm?.volume ?? 80);
  const [fadeIn, setFadeIn] = useState(!!alarm?.fadeIn);
  const [snoozeMin, setSnoozeMin] = useState(alarm?.snoozeDurationMin ?? settings.defaultSnoozeMin ?? 5);
  const [maxSnoozes, setMaxSnoozes] = useState(alarm?.maxSnoozeCount ?? null);
  const [dismissMethod, setDismissMethod] = useState(alarm?.dismissMethod || 'normal');
  const [missionDifficulty, setMissionDifficulty] = useState(alarm?.missionDifficulty || 'medium');
  const [missionStreakTarget, setMissionStreakTarget] = useState(alarm?.missionStreakTarget ?? 3);
  const [quizSource, setQuizSource] = useState(alarm?.quizSource || 'mixed');
  const [formError, setFormError] = useState(null);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  // Repeat presets: derive which chip is active from the current day selection.
  const preset =
    repeatDays.length === 0 ? 'once'
    : repeatDays.length === 7 ? 'daily'
    : repeatDays.join() === WEEKDAYS.join() ? 'weekdays'
    : repeatDays.join() === WEEKENDS.join() ? 'weekends'
    : 'custom';

  function applyPreset(p) {
    if (p === 'custom') { setRepeatDays(EVERYDAY); return; }
    setRepeatDays({ once: [], daily: EVERYDAY, weekdays: WEEKDAYS, weekends: WEEKENDS }[p]);
  }

  function toggleDay(d) {
    applyPreset('custom');
    setRepeatDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d).sort((a, b) => a - b) : [...prev, d].sort((a, b) => a - b)
    );
  }

  async function save() {
    if (!ringtoneId) return; // picker guarantees a ringtone; guard anyway

    // Quiz missions need questions to draw from.
    const customCount = quizQuestions.filter((q) => q.isCustom).length;
    if (dismissMethod === 'quiz' && quizSource === 'custom' && customCount === 0) {
      setFormError('You have no custom quiz questions. Add some in Settings → Manage quiz questions, or switch the source to "Built-in" or "Mixed".');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onSave({
        time,
        label: label.trim().slice(0, 100),
        enabled: alarm ? alarm.enabled : true,
        repeatDays,
        ringtoneId,
        volume,
        fadeIn,
        snoozeDurationMin: snoozeMin,
        maxSnoozeCount: maxSnoozes,
        dismissMethod,
        missionDifficulty,
        missionStreakTarget,
        quizSource,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const selectedRingtone = ringtones.find((r) => r.id === ringtoneId);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet alarm-form" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <button className="btn-text" onClick={onClose}>Cancel</button>
          <h3>{isNew ? 'New Alarm' : 'Edit Alarm'}</h3>
          <button className="btn-text accent" disabled={saving} onClick={save}>
            {saving ? '…' : 'Save'}
          </button>
        </div>

        <div className="sheet-body">
          <TimeWheel value={time} onChange={setTime} timeFormat={settings.timeFormat} />

          <input
            className="text-input"
            type="text"
            placeholder="Label (optional)"
            maxLength={100}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />

          {/* ---- Repeat schedule ---- */}
          <section className="form-section">
            <h4>Repeat</h4>
            <div className="chip-row">
              {[['once', 'Once'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekends', 'Weekends'], ['custom', 'Custom']].map(([p, lbl]) => (
                <button
                  key={p}
                  className={'chip' + (preset === p ? ' active' : '')}
                  onClick={() => applyPreset(p)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className={'day-row' + (preset === 'custom' ? '' : ' dimmed')}>
              {DAY_INITIALS.map((d, i) => (
                <button
                  key={i}
                  className={'day-dot' + (repeatDays.includes(i) ? ' active' : '')}
                  aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}
                  onClick={() => toggleDay(i)}
                >
                  {d}
                </button>
              ))}
            </div>
          </section>

          {/* ---- Ringtone ---- */}
          <section className="form-section">
            <h4>Ringtone</h4>
            <button className="row-btn" onClick={() => setShowPicker(true)}>
              <span>{selectedRingtone?.name || 'Choose ringtone'}</span>
              <span className="chev">›</span>
            </button>
          </section>

          {/* ---- Volume & fade-in ---- */}
          <section className="form-section">
            <h4>Volume</h4>
            <div className="slider-row">
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                style={{ '--fill': `${volume}%` }}
              />
              <span className="slider-value">{volume}%</span>
            </div>
            <label className="setting-row">
              <span>Gradual volume fade-in (30 s)</span>
              <Toggle checked={fadeIn} onChange={setFadeIn} label="Fade in" />
            </label>
          </section>

          {/* ---- Snooze ---- */}
          <section className="form-section">
            <h4>Snooze</h4>
            <label className="setting-col">
              <span>Snooze duration: <strong>{snoozeMin} min</strong></span>
              <input
                type="range"
                min="1"
                max="30"
                value={snoozeMin}
                onChange={(e) => setSnoozeMin(Number(e.target.value))}
                style={{ '--fill': `${((snoozeMin - 1) / 29) * 100}%` }}
              />
            </label>
            <div className="setting-col">
              <span>Stop after this many snoozes (then force full ring):</span>
              <div className="chip-row wrap">
                <button
                  className={'chip' + (maxSnoozes == null ? ' active' : '')}
                  onClick={() => setMaxSnoozes(null)}
                >
                  Unlimited
                </button>
                {[1, 2, 3, 5, 10].map((n) => (
                  <button
                    key={n}
                    className={'chip' + (maxSnoozes === n ? ' active' : '')}
                    onClick={() => setMaxSnoozes(n)}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* ---- Dismiss method (missions) ---- */}
          <section className="form-section">
            <h4>Dismiss method</h4>
            <div className="segmented">
              {[['normal', 'Normal'], ['math', 'Math'], ['quiz', 'Quiz']].map(([m, lbl]) => (
                <button key={m} className={dismissMethod === m ? 'active' : ''} onClick={() => setDismissMethod(m)}>
                  {lbl}
                </button>
              ))}
            </div>

            {dismissMethod === 'math' && (
              <div className="setting-col spaced-top">
                <span>Difficulty</span>
                <div className="chip-row">
                  {[['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']].map(([d, lbl]) => (
                    <button
                      key={d}
                      className={'chip' + (missionDifficulty === d ? ' active' : '')}
                      onClick={() => setMissionDifficulty(d)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {dismissMethod === 'quiz' && (
              <div className="setting-col spaced-top">
                <span>Question source</span>
                <div className="chip-row">
                  {[['builtin', 'Built-in only'], ['custom', 'My custom only'], ['mixed', 'Both mixed']].map(([s, lbl]) => (
                    <button
                      key={s}
                      className={'chip' + (quizSource === s ? ' active' : '')}
                      onClick={() => setQuizSource(s)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {dismissMethod !== 'normal' && (
              <label className="setting-col spaced-top">
                <span>Correct answers in a row to dismiss: <strong>{missionStreakTarget}</strong></span>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={missionStreakTarget}
                  onChange={(e) => setMissionStreakTarget(Number(e.target.value))}
                  style={{ '--fill': `${((missionStreakTarget - 1) / 9) * 100}%` }}
                />
              </label>
            )}
          </section>

          {formError && <p className="inline-error">{formError}</p>}

          {!isNew && (
            <button
              className="btn btn-danger full-width"
              onClick={() => { onDelete(); onClose(); }}
            >
              Delete Alarm
            </button>
          )}
        </div>

        {showPicker && (
          <RingtonePicker
            ringtones={ringtones}
            selectedId={ringtoneId}
            onSelect={(id) => { setRingtoneId(id); }}
            onClose={() => setShowPicker(false)}
            onUpload={async (fd) => {
              const rt = await onUploadRingtone(fd);
              setRingtoneId(rt.id);
            }}
            onDelete={handleDeleteRingtone}
          />
        )}
      </div>
    </div>
  );

  // Deleting a ringtone from inside the form just refreshes the global list;
  // if the deleted one was selected we fall back to the first default.
  async function handleDeleteRingtone(id) {
    await onDeleteRingtone(id);
    if (id === ringtoneId) {
      const fallback = ringtones.find((r) => r.isDefault);
      if (fallback) setRingtoneId(fallback.id);
    }
  }
}
