// Quiz question CRUD. Built-in questions are read-only; users manage their
// own custom questions (created here, mixed into missions by the client).

const crypto = require('crypto');
const express = require('express');
const db = require('../db');

const router = express.Router();

function rowToQuestion(r) {
  return {
    id: r.id,
    question: r.question,
    options: JSON.parse(r.options),
    correctIndex: r.correct_index,
    category: r.category,
    isCustom: !!r.is_custom,
    createdAt: r.created_at,
  };
}

function sanitizeQuestion(body) {
  const question = String(body.question ?? '').trim().slice(0, 300);
  if (!question) throw Object.assign(new Error('Question text is required.'), { status: 400 });
  const options = Array.isArray(body.options) ? body.options.map((o) => String(o ?? '').trim().slice(0, 100)) : [];
  if (options.length !== 4 || options.some((o) => !o)) {
    throw Object.assign(new Error('Exactly 4 non-empty answer options are required.'), { status: 400 });
  }
  const correctIndex = Number(body.correctIndex);
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    throw Object.assign(new Error('Mark exactly one option as correct.'), { status: 400 });
  }
  return { question, options, correctIndex };
}

router.get('/', (req, res) => {
  const rows = req.query.custom === '1'
    ? db.prepare('SELECT * FROM quiz_questions WHERE is_custom = 1 ORDER BY created_at DESC').all()
    : db.prepare('SELECT * FROM quiz_questions ORDER BY is_custom DESC, created_at DESC').all();
  res.json(rows.map(rowToQuestion));
});

router.post('/', (req, res) => {
  const { question, options, correctIndex } = sanitizeQuestion(req.body);
  const id = `custom-${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO quiz_questions (id, question, options, correct_index, category, is_custom)
    VALUES (?, ?, ?, ?, 'custom', 1)
  `).run(id, question, JSON.stringify(options), correctIndex);
  res.status(201).json(rowToQuestion(db.prepare('SELECT * FROM quiz_questions WHERE id = ?').get(id)));
});

router.put('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM quiz_questions WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Question not found' });
  if (!row.is_custom) return res.status(403).json({ error: 'Built-in questions cannot be edited.' });
  const { question, options, correctIndex } = sanitizeQuestion(req.body);
  db.prepare('UPDATE quiz_questions SET question = ?, options = ?, correct_index = ? WHERE id = ?')
    .run(question, JSON.stringify(options), correctIndex, row.id);
  res.json(rowToQuestion(db.prepare('SELECT * FROM quiz_questions WHERE id = ?').get(row.id)));
});

router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM quiz_questions WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Question not found' });
  if (!row.is_custom) return res.status(403).json({ error: 'Built-in questions cannot be deleted.' });
  db.prepare('DELETE FROM quiz_questions WHERE id = ?').run(row.id);
  res.status(204).end();
});

module.exports = router;
