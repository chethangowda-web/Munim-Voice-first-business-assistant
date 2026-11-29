import React, { useEffect, useRef } from 'react';
import { XIcon } from './Icons.jsx';

export default function BuildLogModal({ isOpen, buildLog = [], onClose }) {
  const closeBtnRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="build-log-title"
      >
        <div className="modal-header">
          <h2 id="build-log-title">Spoken Build Log (Wispr Flow)</h2>
          <button
            ref={closeBtnRef}
            type="button"
            className="chip"
            aria-label="Close build log"
            onClick={onClose}
          >
            <XIcon size={14} />
            <span>Close</span>
          </button>
        </div>

        {buildLog.length === 0 ? (
          <div className="empty-state">No build log entries recorded yet.</div>
        ) : (
          buildLog.map((b, idx) => (
            <div className="list-row" key={idx}>
              <span>
                <strong>{b.time}</strong> — {b.note}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
