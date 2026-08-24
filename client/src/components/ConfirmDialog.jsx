import React from 'react';

/** Centered modal confirmation dialog. */
export default function ConfirmDialog({ config, onCancel }) {
  if (!config) return null;
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal confirm-dialog" onClick={(e) => e.stopPropagation()} role="alertdialog">
        <h3>{config.title}</h3>
        <p>{config.message}</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
          <button
            className={'btn ' + (config.danger ? 'btn-danger' : 'btn-primary')}
            onClick={() => { const fn = config.onConfirm; onCancel(); fn(); }}
          >
            {config.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
