import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateMathProblem } from '../mathProblems';

/**
 * Full-screen mission overlay rendered on top of the ringing screen.
 * The alarm sound keeps playing (owned by RingingScreen) until the mission
 * is completed - only then is onComplete called, which dismisses the alarm.
 * There is no skip, no back, and no way to close this screen except success.
 */

// ---------------------------------------------------------------------------
// Math mission
// ---------------------------------------------------------------------------

function MathMission({ difficulty, target, onComplete }) {
  const [used, setUsed] = useState(() => new Set());
  const [problem, setProblem] = useState(() => generateMathProblem(difficulty));
  const [input, setInput] = useState('');
  const [streak, setStreak] = useState(0);
  const [wrong, setWrong] = useState(false);

  const nextProblem = useCallback(() => {
    setProblem((prev) => {
      const usedNext = new Set(used);
      usedNext.add(prev.text);
      setUsed(usedNext);
      return generateMathProblem(difficulty, usedNext);
    });
    setInput('');
  }, [difficulty, used]);

  const submit = useCallback(() => {
    if (input === '') return;
    if (Number(input) === problem.answer) {
      const next = streak + 1;
      if (next >= target) return onComplete();
      setStreak(next);
      nextProblem();
    } else {
      // Wrong answers never dismiss - reset the streak and try a new problem.
      setStreak(0);
      setWrong(true);
      setTimeout(() => setWrong(false), 500);
      nextProblem();
    }
  }, [input, problem, streak, target, onComplete, nextProblem]);

  // Keyboard number entry + Enter to submit, alongside the on-screen keypad.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) setInput((v) => (v.length < 7 ? v + e.key : v));
      else if (e.key === 'Backspace') setInput((v) => v.slice(0, -1));
      else if (e.key === 'Enter') submitRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div className={'mission-problem' + (wrong ? ' shake' : '')}>{problem.text} = ?</div>
      <div className={'mission-answer' + (wrong ? ' wrong' : '')}>{input || '\u00A0'}</div>
      {wrong && <p className="mission-error">Wrong — streak reset to 0</p>}
      <div className="mission-progress">
        {Array.from({ length: target }, (_, i) => (
          <span key={i} className={'dot' + (i < streak ? ' done' : '')} />
        ))}
        <span className="progress-text">{streak} of {target} correct</span>
      </div>
      <div className="keypad">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button key={n} className="key" onClick={() => setInput((v) => (v.length < 7 ? v + n : v))}>{n}</button>
        ))}
        <button className="key action" onClick={() => setInput((v) => v.slice(0, -1))} aria-label="Delete">⌫</button>
        <button className="key" onClick={() => setInput((v) => (v.length < 7 ? v + '0' : v))}>0</button>
        <button className="key ok" onClick={submit} disabled={input === ''}>OK</button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Quiz mission
// ---------------------------------------------------------------------------

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function QuizMission({ questions, target, source, onComplete }) {
  // Graceful fallback: "custom only" with no custom questions -> mix everything.
  const customCount = questions.filter((q) => q.isCustom).length;
  const fellBack = source === 'custom' && customCount === 0;
  const pool = useMemo(() => {
    let p = questions;
    if (!fellBack) {
      if (source === 'custom') p = questions.filter((q) => q.isCustom);
      else if (source === 'builtin') p = questions.filter((q) => !q.isCustom);
    }
    return p;
  }, [questions, source, fellBack]);

  const [usedIds, setUsedIds] = useState(() => new Set());
  const [current, setCurrent] = useState(() => pickQuestion(pool, new Set()));
  const [streak, setStreak] = useState(0);
  const [wrong, setWrong] = useState(false);
  const [locked, setLocked] = useState(false);

  const options = useMemo(
    () => (current ? shuffle(current.options.map((text, i) => ({ text, correct: i === current.correctIndex }))) : []),
    [current]
  );

  function answer(option) {
    if (locked) return;
    setLocked(true);
    if (option.correct) {
      const next = streak + 1;
      setTimeout(() => {
        setLocked(false);
        if (next >= target) return onComplete();
        setStreak(next);
        advance();
      }, 450);
    } else {
      // Wrong answers never dismiss - streak resets, new question immediately.
      setWrong(true);
      setTimeout(() => {
        setLocked(false);
        setWrong(false);
        setStreak(0);
        advance();
      }, 900);
    }
  }

  function advance() {
    setUsedIds((prev) => {
      const next = new Set(prev);
      if (current) next.add(current.id);
      setCurrent(pickQuestion(pool, next));
      return next;
    });
  }

  if (!current) {
    return <p className="mission-error">No quiz questions available.</p>;
  }

  return (
    <>
      {fellBack && (
        <p className="mission-note">No custom questions yet — mixing in built-in questions.</p>
      )}
      <div className={'mission-question' + (wrong ? ' shake' : '')}>{current.question}</div>
      <div className="quiz-options">
        {options.map((o, i) => (
          <button
            key={i}
            className={'quiz-option' + (locked && o.correct ? ' reveal' : '') + (wrong ? ' dim' : '')}
            disabled={locked}
            onClick={() => answer(o)}
          >
            {o.text}
          </button>
        ))}
      </div>
      {wrong && <p className="mission-error">Wrong — streak reset to 0</p>}
      <div className="mission-progress">
        {Array.from({ length: target }, (_, i) => (
          <span key={i} className={'dot' + (i < streak ? ' done' : '')} />
        ))}
        <span className="progress-text">{streak} of {target} correct</span>
      </div>
    </>
  );
}

function pickQuestion(pool, usedIds) {
  const fresh = pool.filter((q) => !usedIds.has(q.id));
  const list = fresh.length > 0 ? fresh : pool; // all used -> allow repeats
  return list.length > 0 ? list[Math.floor(Math.random() * list.length)] : null;
}

// ---------------------------------------------------------------------------
// Overlay shell
// ---------------------------------------------------------------------------

export default function MissionOverlay({ alarm, quizQuestions, onComplete }) {
  const method = alarm.dismissMethod === 'quiz' ? 'quiz' : 'math';
  const target = Math.min(10, Math.max(1, alarm.missionStreakTarget || 3));
  const label = method === 'math'
    ? `Math mission · ${alarm.missionDifficulty || 'medium'}`
    : 'Quiz mission';

  return (
    <div className="mission-overlay">
      <span className="mission-caption">{label}</span>
      <p className="mission-title">Solve this to dismiss</p>
      {method === 'math' ? (
        <MathMission difficulty={alarm.missionDifficulty || 'medium'} target={target} onComplete={onComplete} />
      ) : (
        <QuizMission
          questions={quizQuestions}
          target={target}
          source={alarm.quizSource || 'mixed'}
          onComplete={onComplete}
        />
      )}
    </div>
  );
}
