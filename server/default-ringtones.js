// Default ringtones.
//
// These are procedurally synthesized WAV files generated on first startup so the
// app ships with real, playable royalty-free audio without any binary assets in
// the repo. To swap in your own sounds: drop audio files into
// `server/uploads/ringtones/` and update the DEFAULTS list below so the file
// names / DB rows stay in sync (or delete the seeded rows and re-seed).

const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 44100;

/** Encode a Float64Array of samples (-1..1) as a 16-bit mono PCM WAV Buffer. */
function wavFromSamples(samples) {
  // Normalize to leave headroom and avoid clipping when tones overlap.
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const gain = peak > 0 ? Math.min(1, 0.85 / peak) : 1;

  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);            // PCM chunk size
  buf.writeUInt16LE(1, 20);             // PCM format
  buf.writeUInt16LE(1, 22);             // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(samples[i] * gain * 32767), 44 + i * 2);
  }
  return buf;
}

function silence(seconds) {
  return new Float64Array(Math.round(seconds * SAMPLE_RATE));
}

/**
 * Add a tone into `out` starting at `start` seconds.
 * opts: wave ('sine'|'square'|'triangle'), decay (exp time constant, 0=off),
 *       attack/release seconds, harmonic (2nd-harmonic mix for sine).
 */
function addTone(out, start, dur, freq, amp, opts = {}) {
  const { wave = 'sine', decay = 0, attack = 0.008, release = 0.03, harmonic = 0 } = opts;
  const s0 = Math.floor(start * SAMPLE_RATE);
  const s1 = Math.min(out.length, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = s0; i < s1; i++) {
    const t = (i - s0) / SAMPLE_RATE;
    let env = 1;
    if (t < attack) env = t / attack;
    if (t > dur - release) env *= Math.max(0, (dur - t) / release);
    if (decay > 0) env *= Math.exp(-t / decay);
    let v;
    if (wave === 'square') v = Math.sin(2 * Math.PI * freq * t) >= 0 ? 1 : -1;
    else if (wave === 'triangle') v = 4 * Math.abs(((freq * t) % 1) - 0.5) - 1;
    else v = Math.sin(2 * Math.PI * freq * t) + harmonic * Math.sin(4 * Math.PI * freq * t);
    out[i] += v * env * amp;
  }
}

function fadeEdges(out, fadeInSec, fadeOutSec) {
  const fi = Math.floor(fadeInSec * SAMPLE_RATE);
  const fo = Math.floor(fadeOutSec * SAMPLE_RATE);
  for (let i = 0; i < fi && i < out.length; i++) out[i] *= i / fi;
  for (let i = 0; i < fo && i < out.length; i++) out[out.length - 1 - i] *= i / fo;
}

// ---------------------------------------------------------------------------
// Tone builders (each loops cleanly enough for alarm use)
// ---------------------------------------------------------------------------

function buildClassicBeep() {
  const out = silence(8);
  for (let group = 0; group < 4; group++) {
    const base = group * 2;
    for (const off of [0, 0.3, 0.6]) {
      addTone(out, base + off, 0.18, 900, 0.45, { wave: 'square', attack: 0.004, release: 0.02 });
      addTone(out, base + off, 0.18, 1350, 0.12);
    }
  }
  fadeEdges(out, 0.05, 0.05);
  return out;
}

function buildGentleBells() {
  const out = silence(9.6);
  const melody = [1046.5, 1318.5, 1568, 2093, 1568, 1318.5]; // C6 E6 G6 C7 ...
  for (let rep = 0; rep < 2; rep++) {
    melody.forEach((f, i) => {
      const t = rep * 4.8 + i * 0.8;
      addTone(out, t, 1.6, f, 0.4, { decay: 0.55, harmonic: 0.2, attack: 0.002 });
      addTone(out, t, 1.6, f * 2, 0.08, { decay: 0.3 });
    });
  }
  fadeEdges(out, 0.1, 0.4);
  return out;
}

function buildDigitalPulse() {
  const out = silence(8);
  for (let group = 0; group < 5; group++) {
    for (let p = 0; p < 8; p++) {
      const f = p % 2 === 0 ? 1450 : 1800;
      addTone(out, group * 1.6 + p * 0.13, 0.09, f, 0.4, { wave: 'square', attack: 0.002, release: 0.01 });
    }
  }
  fadeEdges(out, 0.02, 0.05);
  return out;
}

function buildSoftChord() {
  const out = silence(10);
  addTone(out, 0, 10, 440.0, 0.22, { attack: 1.5, release: 1.5 }); // A4
  addTone(out, 0, 10, 554.37, 0.17, { attack: 1.5, release: 1.5 }); // C#5
  addTone(out, 0, 10, 659.25, 0.14, { attack: 1.5, release: 1.5 }); // E5
  addTone(out, 0, 10, 880.0, 0.08, { attack: 2.0, release: 1.5 }); // A5
  for (let i = 0; i < out.length; i++) {
    out[i] *= 0.72 + 0.28 * Math.sin(2 * Math.PI * 0.22 * (i / SAMPLE_RATE)); // breathing tremolo
  }
  fadeEdges(out, 0.5, 0.5);
  return out;
}

function buildSunriseArpeggio() {
  const out = silence(8.8);
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // C major pentatonic-ish
  const pattern = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1];
  for (let i = 0; i * 0.22 + 0.25 < 8.8; i++) {
    const f = scale[pattern[i % pattern.length]];
    addTone(out, i * 0.22, 0.24, f, 0.38, { wave: 'triangle', attack: 0.005, release: 0.06 });
  }
  fadeEdges(out, 0.05, 0.3);
  return out;
}

// Fixed IDs so settings.defaultRingtoneId can reference them reliably.
const DEFAULTS = [
  { id: 'def-classic-beep', name: 'Classic Beep', file: 'classic-beep.wav', build: buildClassicBeep },
  { id: 'def-gentle-bells', name: 'Gentle Bells', file: 'gentle-bells.wav', build: buildGentleBells },
  { id: 'def-digital-pulse', name: 'Digital Pulse', file: 'digital-pulse.wav', build: buildDigitalPulse },
  { id: 'def-soft-chord', name: 'Soft Chord', file: 'soft-chord.wav', build: buildSoftChord },
  { id: 'def-sunrise-arpeggio', name: 'Sunrise Arpeggio', file: 'sunrise-arpeggio.wav', build: buildSunriseArpeggio },
];

const UPLOADS_DIR = path.join(__dirname, 'uploads', 'ringtones');

/**
 * First-run seeding: writes any missing default WAV files to disk and inserts
 * their rows into the ringtones table (INSERT OR IGNORE keeps it idempotent).
 */
function seedDefaultRingtones(db) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const insert = db.prepare(
    'INSERT OR IGNORE INTO ringtones (id, name, file_url, is_default) VALUES (?, ?, ?, 1)'
  );
  for (const def of DEFAULTS) {
    const filePath = path.join(UPLOADS_DIR, def.file);
    if (!fs.existsSync(filePath)) {
      fs.writeFileSync(filePath, wavFromSamples(def.build()));
    }
    insert.run(def.id, def.name, `/uploads/${def.file}`);
  }
}

module.exports = { seedDefaultRingtones };
