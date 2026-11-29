import React from 'react';

export default function VoiceMicCenter({
  language = 'hi',
  onLanguageChange,
  isListening = false,
  onStartListening,
  onStopListening,
  transcript = '',
  parsedPromise = null,
  onConfirmPromise,
  onRejectPromise
}) {
  const languages = [
    { code: 'hi', label: 'हिंदी' },
    { code: 'en', label: 'English' },
    { code: 'hinglish', label: 'Hinglish' },
    { code: 'gu', label: 'ગુજરાતી' },
    { code: 'ta', label: 'தமிழ்' }
  ];

  return (
    <div className="voice-hub-banner">
      {/* Header with Title */}
      <div className="voice-hub-header">
        <div className="voice-title-row">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#062F27" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
          <h2>Munim Voice Hub</h2>
        </div>
      </div>

      <div className="voice-hub-desc">
        Record sales, credit (Udhaar), customer payments, or inventory by speaking naturally in your local dialect.
      </div>

      {/* Mic Action Row: Teal Mic Button + Status / Transcript Feedback */}
      <div className="voice-action-row">
        <button
          className={`mic-action-btn ${isListening ? 'listening' : ''}`}
          onClick={isListening ? onStopListening : onStartListening}
          title={isListening ? "Listening... click to stop" : "Click to speak"}
          type="button"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
        </button>

        <div className="voice-status-box">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="voice-status-title">
              {isListening ? 'Listening to voice input...' : 'Tap the microphone to speak'}
            </span>
            {isListening && (
              <div className="sound-waves-row">
                <span className="sound-bar" />
                <span className="sound-bar" />
                <span className="sound-bar" />
                <span className="sound-bar" />
                <span className="sound-bar" />
              </div>
            )}
          </div>

          {transcript && (
            <div className="voice-transcript-text">
              "{transcript}"
            </div>
          )}
        </div>
      </div>

      {/* AI Parsed Promise Card if available */}
      {parsedPromise && (
        <div className="promise-confirm-card">
          <div className="promise-details">
            <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 600 }}>
              AI PARSED PROMISE
            </div>
            <strong>{parsedPromise.customer}</strong> — ₹{parsedPromise.amount} ({parsedPromise.promiseDate})
          </div>
          <div className="promise-actions">
            <button className="btn-confirm" onClick={onConfirmPromise} type="button">
              Confirm & Save
            </button>
            <button className="btn-reject" onClick={onRejectPromise} type="button">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
