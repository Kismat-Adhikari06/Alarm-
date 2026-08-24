// Alarm Clock API server (Express + SQLite).
//
// Dev:  `npm run dev` at repo root runs this on :3001 alongside Vite on :5173.
// Prod: `npm run build && npm start` - Express also serves the built React app.

const path = require('path');
const fs = require('fs');
const express = require('express');

const db = require('./db');
const { seedDefaultRingtones } = require('./default-ringtones');
const { seedQuizQuestions } = require('./quiz-seed');

const PORT = process.env.PORT || 3001;
const UPLOADS_DIR = path.join(__dirname, 'uploads', 'ringtones');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Populate the built-in ringtones and quiz questions on first run (idempotent).
seedDefaultRingtones(db);
seedQuizQuestions(db);

const app = express();
app.disable('x-powered-by');
app.use(express.json());

// Uploaded + generated ringtone files, served statically.
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '1d' }));

app.use('/api/alarms', require('./routes/alarms'));
app.use('/api/ringtones', require('./routes/ringtones'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/push', require('./routes/push'));
app.use('/api/quiz-questions', require('./routes/quiz'));

// Server-side alarm scheduler: pushes alarms to devices even with the app closed.
require('./scheduler').startScheduler();

// Unknown API routes get JSON 404s (not the SPA HTML).
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// Production: serve the built React client with an SPA fallback for client-side routing.
const distDir = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => res.sendFile(path.join(distDir, 'index.html')));
} else {
  app.get('/', (req, res) => {
    res.send('Alarm Clock API running. In dev, open http://localhost:5173 for the UI.');
  });
}

// Final error handler - anything uncaught returns JSON instead of an HTML stack trace.
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`Alarm Clock server listening on http://localhost:${PORT}`);
});
