import React, { useEffect, useRef, useState } from 'react';
import { PlayIcon, StopIcon, TrashIcon } from './Icons';

/**
 * Modal ringtone picker used by both the alarm form (to choose a ringtone)
 * and settings (to choose the default). Supports preview playback with a
 * stop button, uploading custom audio, and deleting user-uploaded files.
 */
export default function RingtonePicker({
  ringtones,
  selectedId,
  onSelect,
  onClose,
  onUpload,   // async (file, name) => newRingtone
  onDelete,   // async (id) => void
}) {
  const [playingId, setPlayingId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);
  const audioRef = useRef(null);
  const fileInputRef = useRef(null);

  // Stop any preview audio when the picker closes.
  useEffect(() => () => stop(), []);

  function stop() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingId(null);
  }

  function preview(rt) {
    if (playingId === rt.id) return stop();
    stop();
    const audio = new Audio(rt.fileUrl);
    audio.volume = 0.8;
    audio.play().catch(() => setError('Could not play this audio file.'));
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    setPlayingId(rt.id);
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('File is too large. Maximum size is 10 MB.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('name', file.name.replace(/\.[^.]+$/, ''));
      await onUpload(fd);
    } catch (err) {
      setError(err.message || 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <h3>Choose a ringtone</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {error && <div className="inline-error">{error}</div>}

        <ul className="ringtone-list">
          {ringtones.map((rt) => (
            <li
              key={rt.id}
              className={'ringtone-item' + (rt.id === selectedId ? ' selected' : '')}
              onClick={() => onSelect && onSelect(rt.id)}
            >
              <button
                className={'icon-btn round' + (playingId === rt.id ? ' playing' : '')}
                onClick={(e) => { e.stopPropagation(); preview(rt); }}
                aria-label={playingId === rt.id ? 'Stop preview' : `Preview ${rt.name}`}
              >
                {playingId === rt.id ? <StopIcon /> : <PlayIcon />}
              </button>
              <span className="ringtone-name">{rt.name}</span>
              {!rt.isDefault && (
                <button
                  className="icon-btn danger"
                  aria-label={`Delete ${rt.name}`}
                  onClick={(e) => { e.stopPropagation(); onDelete && onDelete(rt.id); }}
                >
                  <TrashIcon />
                </button>
              )}
            </li>
          ))}
          {ringtones.length === 0 && !uploading && (
            <li className="ringtone-empty">No ringtones available.</li>
          )}
        </ul>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac"
          hidden
          onChange={handleFile}
        />
        <button
          className="btn btn-secondary upload-btn"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
        >
          {uploading ? 'Uploading…' : '＋ Upload custom audio (mp3, wav, ogg · max 10 MB)'}
        </button>
      </div>
    </div>
  );
}
