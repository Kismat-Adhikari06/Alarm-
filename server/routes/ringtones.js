const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const db = require('../db');

const router = express.Router();

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads', 'ringtones');
const MAX_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = (path.extname(file.originalname) || '.mp3').toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (file.mimetype?.startsWith('audio/') || ALLOWED_EXT.has(ext)) return cb(null, true);
    cb(new Error('Only audio files (mp3, wav, ogg, m4a, aac, flac) are allowed.'));
  },
});

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM ringtones ORDER BY is_default DESC, name ASC').all();
  res.json(rows.map((r) => ({
    id: r.id,
    name: r.name,
    fileUrl: r.file_url,
    isDefault: !!r.is_default,
    uploadedAt: r.uploaded_at,
  })));
});

// Multipart upload: field name "file", optional "name" for display name.
router.post('/', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No audio file received.' });
  const name = (req.body.name || path.parse(req.file.originalname || 'Ringtone').name)
    .toString().trim().slice(0, 80) || 'Custom ringtone';
  const id = crypto.randomUUID();
  const ext = path.extname(req.file.filename);
  const fileUrl = `/uploads/${req.file.filename}`;
  db.prepare(
    "INSERT INTO ringtones (id, name, file_url, is_default, uploaded_at) VALUES (?, ?, ?, 0, datetime('now'))"
  ).run(id, name, fileUrl);
  const row = db.prepare('SELECT * FROM ringtones WHERE id = ?').get(id);
  res.status(201).json({ id: row.id, name: row.name, fileUrl: row.file_url, isDefault: false, uploadedAt: row.uploaded_at });
});

// Multer-specific errors (size limit etc.) -> friendly JSON.
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 10 MB.' });
    }
    return res.status(400).json({ error: `Upload failed: ${err.message}` });
  }
  if (err) return res.status(400).json({ error: err.message });
  next();
});

router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM ringtones WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Ringtone not found' });
  if (row.is_default) {
    return res.status(403).json({ error: 'Built-in ringtones cannot be deleted.' });
  }

  // Re-point any alarms that use this ringtone to the first default ringtone
  // so they keep working after deletion.
  const fallback = db.prepare('SELECT id FROM ringtones WHERE is_default = 1 ORDER BY id LIMIT 1').get();
  if (fallback) {
    db.prepare('UPDATE alarms SET ringtone_id = ? WHERE ringtone_id = ?').run(fallback.id, row.id);
  }

  // Remove the file from disk (ignore unlink errors - DB row is source of truth).
  const filePath = path.join(UPLOADS_DIR, path.basename(row.file_url));
  try { require('fs').unlinkSync(filePath); } catch (_) { /* already gone */ }

  db.prepare('DELETE FROM ringtones WHERE id = ?').run(row.id);
  res.status(204).end();
});

module.exports = router;
