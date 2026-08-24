import React, { useState } from 'react';
import { TrashIcon, PencilIcon } from './Icons';

/**
 * Settings modal for managing custom quiz questions:
 * list with edit/delete, plus an add/edit form with validation
 * (exactly 4 non-empty options, exactly one marked correct).
 */
export default function QuizManager({ questions, onCreate, onUpdate, onDelete, onClose }) {
  const [editing, setEditing] = useState(null);   // question being edited or null
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState({ question: '', options: ['', '', '', ''], correctIndex: 0 });

  function startAdd() {
    setDraft({ question: '', options: ['', '', '', ''], correctIndex: 0 });
    setEditing(null);
    setError(null);
    setShowForm(true);
  }

  function startEdit(q) {
    setDraft({ question: q.question, options: [...q.options], correctIndex: q.correctIndex });
    setEditing(q);
    setError(null);
    setShowForm(true);
  }

  async function save() {
    if (!draft.question.trim()) return setError('Please enter the question text.');
    if (draft.options.some((o) => !o.trim())) return setError('All 4 answer options must be filled in.');
    setBusy(true);
    try {
      if (editing) await onUpdate(editing.id, draft);
      else await onCreate(draft);
      setShowForm(false);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const custom = questions.filter((q) => q.isCustom);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal quiz-manager" onClick={(e) => e.stopPropagation()}>
        {!showForm ? (
          <>
            <div className="sheet-header" style={{ padding: 0, marginBottom: 14 }}>
              <h3>Custom quiz questions ({custom.length})</h3>
              <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
            </div>
            <ul className="quiz-question-list">
              {custom.map((q) => (
                <li key={q.id} className="quiz-question-item">
                  <div className="qq-text">
                    {q.question}
                    <span className="qq-answer">✓ {q.options[q.correctIndex]}</span>
                  </div>
                  <div className="alarm-actions">
                    <button className="icon-btn" aria-label="Edit question" onClick={() => startEdit(q)}><PencilIcon /></button>
                    <button className="icon-btn danger" aria-label="Delete question" onClick={() => onDelete(q)}><TrashIcon /></button>
                  </div>
                </li>
              ))}
              {custom.length === 0 && (
                <li className="muted">No custom questions yet. Add one below.</li>
              )}
            </ul>
            <button className="btn btn-primary full-width" onClick={startAdd}>＋ Add question</button>
          </>
        ) : (
          <>
            <div className="sheet-header" style={{ padding: 0, marginBottom: 14 }}>
              <h3>{editing ? 'Edit question' : 'New question'}</h3>
              <button className="icon-btn" onClick={() => setShowForm(false)} aria-label="Back">✕</button>
            </div>
            <input
              className="text-input"
              placeholder="Question text"
              maxLength={300}
              value={draft.question}
              onChange={(e) => setDraft({ ...draft, question: e.target.value })}
            />
            {draft.options.map((o, i) => (
              <label key={i} className="quiz-option-row">
                <input
                  type="radio"
                  name="correct-option"
                  checked={draft.correctIndex === i}
                  onChange={() => setDraft({ ...draft, correctIndex: i })}
                  aria-label={`Mark option ${i + 1} correct`}
                />
                <input
                  className="text-input compact"
                  placeholder={`Option ${i + 1}${draft.correctIndex === i ? ' (correct)' : ''}`}
                  maxLength={100}
                  value={o}
                  onChange={(e) => {
                    const options = [...draft.options];
                    options[i] = e.target.value;
                    setDraft({ ...draft, options });
                  }}
                />
              </label>
            ))}
            <p className="muted small-text">Select the radio button next to the correct answer.</p>
            {error && <p className="inline-error" style={{ margin: 0, marginBottom: 12 }}>{error}</p>}
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setShowForm(false)}>Back</button>
              <button className="btn btn-primary" disabled={busy} onClick={save}>
                {busy ? '…' : 'Save question'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
