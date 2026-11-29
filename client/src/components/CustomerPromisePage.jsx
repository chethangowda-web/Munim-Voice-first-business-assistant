import React, { useEffect, useRef, useState } from 'react';
import { speakText } from '../tts.js';
import { CheckIcon, SmartphoneIcon } from './Icons.jsx';
import SarvamMicButton from './SarvamMicButton.jsx';

export default function CustomerPromisePage({ token }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState('');
  const [preview, setPreview] = useState(null);
  const [savedPromise, setSavedPromise] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedLang, setSelectedLang] = useState('hi-IN');
  const [languages, setLanguages] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    fetch('/api/sarvam/status')
      .then((r) => r.json())
      .then((d) => {
        if (d.languages) setLanguages(d.languages);
      })
      .catch(() => {});

    fetch(`/api/promise/${token}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) {
          setError(data.error);
        } else {
          setInfo(data);
          if (data.customer?.language) {
            setSelectedLang(data.customer.language);
          }
          if (data.promise?.status === 'promised') {
            setSavedPromise(data.promise);
          }
          setTimeout(() => inputRef.current?.focus(), 150);
        }
      })
      .catch(() => setError('Could not load promise link.'));
  }, [token]);

  async function handlePreview(textToSend) {
    const val = (textToSend ?? transcript).trim();
    if (!val) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/promise/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: val, confirm: false }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        const msg = data.errors?.[0] || data.error || 'Could not understand promise.';
        setError(msg);
        speakText(msg, selectedLang);
      } else {
        setPreview(data);
        speakText(data.readBackText, selectedLang);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    setLoading(true);
    try {
      const res = await fetch(`/api/promise/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, confirm: true }),
      });
      const data = await res.json();
      if (data.ok) {
        setSavedPromise(data.promise);
        setPreview(null);
        speakText(data.readBackText, selectedLang);
      } else {
        setError(data.error || 'Failed to save promise.');
      }
    } finally {
      setLoading(false);
    }
  }

  if (error && !info) {
    return (
      <div className="promise-shell">
        <div className="promise-card">
          <h2>Munim</h2>
          <p style={{ color: 'var(--red)' }}>{error}</p>
          <a href="/" className="btn btn-outline">Back to Shopkeeper Dashboard</a>
        </div>
      </div>
    );
  }

  if (!info) {
    return (
      <div className="promise-shell">
        <div className="promise-card">Loading your hisab...</div>
      </div>
    );
  }

  return (
    <div className="promise-shell">
      <div className="promise-card">
        <span className="badge mock">
          <SmartphoneIcon size={12} />
          <span>CUSTOMER 2ND-PHONE VIEW · MOCKED WHATSAPP LINK</span>
        </span>
        <h1 style={{ margin: '12px 0 4px', fontSize: 22 }}>{info.shopName}</h1>
        <p style={{ color: 'var(--muted)', margin: 0 }}>
          Namaste <strong>{info.customer?.name}</strong> ji
        </p>
        {languages.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <select
              className="btn btn-outline"
              aria-label="Select language"
              style={{ fontSize: 12, padding: '8px 12px' }}
              value={selectedLang}
              onChange={(e) => setSelectedLang(e.target.value)}
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="promise-amount-box">
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--muted)' }}>
            Aapka Baaki Udhaar
          </div>
          <div className="num" style={{ fontSize: 40, fontWeight: 900, color: 'var(--primary)' }}>
            ₹{info.customer?.balance}
          </div>
        </div>

        {savedPromise ? (
          <div className="confirm-banner valid">
            <h3 style={{ margin: '0 0 6px' }}>Wada Save Ho Gaya!</h3>
            <p style={{ margin: 0 }}>
              <strong>₹{savedPromise.amount}</strong> on <strong>{savedPromise.dateLabel}</strong> ({savedPromise.dueDate})
            </p>
            <p style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8 }}>
              Shopkeeper dashboard has been updated live.
            </p>
          </div>
        ) : (
          <>
            <div className="giant-mic-hint">
              Tap box &amp; speak with Wispr Flow:
              <br />
              <span style={{ fontWeight: 500 }}>"Sunday ko 300 de dunga"</span>
            </div>

            <input
              ref={inputRef}
              className="dictation-input"
              style={{ width: '100%', textAlign: 'center', marginBottom: 10 }}
              placeholder="Dictate promise here..."
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePreview();
              }}
            />

            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
              <SarvamMicButton
                language={selectedLang}
                label="Sarvam Mic"
                onTranscript={(text) => {
                  setTranscript(text);
                  handlePreview(text);
                }}
              />
              <button
                className="btn btn-primary"
                disabled={loading}
                onClick={() => handlePreview()}
              >
                Check Promise
              </button>
              <button
                className="chip"
                onClick={() => {
                  const sample = 'Sunday ko 300 de dunga';
                  setTranscript(sample);
                  handlePreview(sample);
                }}
              >
                Sample: "Sunday ko 300 de dunga"
              </button>
            </div>

            {error && (
              <div className="confirm-banner invalid" style={{ marginTop: 12 }}>
                {error}
              </div>
            )}

            {preview && (
              <div className="confirm-banner valid" style={{ marginTop: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>{preview.readBackText}</div>
                <button type="button" className="btn btn-green" disabled={loading} onClick={handleConfirm}>
                  <CheckIcon size={16} />
                  <span>&quot;Haan&quot; — Confirm Promise</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
