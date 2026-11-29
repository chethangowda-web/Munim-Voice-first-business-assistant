import React from 'react';
import SarvamMicButton from './SarvamMicButton.jsx';
import { CheckIcon, SendIcon, XIcon } from './Icons.jsx';

const MODE_TABS = [
  ['auto', 'Auto'],
  ['sale', 'Sale / Udhaar'],
  ['stock', 'Inventory'],
  ['expense', 'Expense'],
  ['shelf', 'Shelf Walk'],
  ['query', 'Query'],
  ['reminder', 'Reminder'],
];

export default function VoiceConsole({
  mode,
  onModeChange,
  transcript,
  onTranscriptChange,
  onKeyDown,
  onParse,
  onConfirm,
  onCancelParse,
  parseResult,
  pipeStage,
  language,
  inputRef,
  demoChips,
}) {
  const reminderFullUrl =
    parseResult?.reminder?.promise?.token
      ? `${window.location.origin}/promise/${parseResult.reminder.promise.token}`
      : '';

  return (
    <section className="dictation-hero" aria-label="Voice command console">
      <div className="pipeline-bar" aria-label="Processing pipeline">
        <span className={`pipe-step ${pipeStage >= 1 ? 'active' : ''}`}>1. Flow / Sarvam Speech</span>
        <span className="pipe-arrow" aria-hidden="true">→</span>
        <span className={`pipe-step ${pipeStage >= 2 ? 'active' : ''}`}>2. Intent &amp; JSON</span>
        <span className="pipe-arrow" aria-hidden="true">→</span>
        <span className={`pipe-step ${pipeStage >= 3 ? 'active' : ''}`}>3. Deterministic Math</span>
        <span className="pipe-arrow" aria-hidden="true">→</span>
        <span className={`pipe-step ${pipeStage >= 4 ? 'done' : ''}`}>4. TTS &quot;Haan&quot; Confirm</span>
      </div>

      <div className="mode-tabs" role="tablist" aria-label="Dictation mode">
        {MODE_TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={mode === key}
            className={`tab-btn ${mode === key ? 'active' : ''}`}
            onClick={() => {
              onModeChange(key);
              inputRef.current?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="dictation-box-wrap">
        <input
          ref={inputRef}
          className="dictation-input"
          aria-label="Dictate or type business command"
          placeholder='Speak via Wispr Flow or Sarvam Mic: "Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye..."'
          value={transcript}
          onChange={(e) => onTranscriptChange(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="dictation-actions">
          <SarvamMicButton
            language={language}
            label="Sarvam Mic"
            onTranscript={(text) => {
              onTranscriptChange(text);
              onParse(text);
            }}
          />
          <button type="button" className="btn btn-primary" onClick={() => onParse()}>
            <SendIcon size={15} />
            <span>Process</span>
          </button>
        </div>
      </div>

      <div className="chips-scroll" aria-label="Quick demo commands">
        {demoChips.map((c) => (
          <button
            key={c.label}
            type="button"
            className="chip"
            onClick={() => {
              onTranscriptChange(c.text);
              onParse(c.text, c.label === 'Shelf Walk' ? 'shelf' : 'auto');
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {parseResult && (
        <div
          className={`confirm-banner ${parseResult.valid ? 'valid' : 'invalid'}`}
          role="status"
          aria-live="polite"
        >
          <div className="confirm-banner-inner">
            <div>
              <span className="badge" style={{ marginRight: 8 }}>
                {parseResult.intent?.toUpperCase()}
              </span>
              <strong>{parseResult.readBackText}</strong>
              {parseResult.warnings?.length > 0 && (
                <div style={{ fontSize: 12, color: '#92400e', marginTop: 4 }}>
                  Note: {parseResult.warnings.join(' ')}
                </div>
              )}
            </div>

            {['sale', 'shelf', 'payment', 'stock', 'expense'].includes(parseResult.intent) &&
              parseResult.valid && (
                <div className="confirm-actions">
                  <button type="button" className="btn btn-green" onClick={onConfirm}>
                    <CheckIcon size={15} />
                    <span>&quot;Haan&quot; — Save</span>
                  </button>
                  <button type="button" className="btn btn-outline" onClick={onCancelParse}>
                    <XIcon size={15} />
                    <span>Cancel</span>
                  </button>
                </div>
              )}
          </div>

          {parseResult.intent === 'reminder' && parseResult.valid && parseResult.reminder && (
            <div className="reminder-qr-box">
              <div className="qr-frame">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(reminderFullUrl)}`}
                  alt="Scan for Phone 2"
                  width={110}
                  height={110}
                />
                <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>
                  Scan on Phone 2
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 12, marginBottom: 8 }}>
                  <span className="badge mock" style={{ marginRight: 6 }}>
                    MOCKED WHATSAPP SHARE
                  </span>
                  {parseResult.reminder.message}
                </div>
                <div className="confirm-actions">
                  <a
                    className="btn btn-green"
                    href={parseResult.reminder.whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    WhatsApp Share
                  </a>
                  <a
                    className="btn btn-accent"
                    href={`/promise/${parseResult.reminder.promise.token}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open Phone 2 Link
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
