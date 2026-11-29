import React, { useEffect, useRef, useState } from 'react';
import CustomerPromisePage from './components/CustomerPromisePage.jsx';
import SarvamMicButton from './components/SarvamMicButton.jsx';
import { speakText } from './tts.js';

const DEMO_CHIPS = [
  { label: 'Sale (Cash+UPI+Udhaar)', text: 'Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye, 30 cash, 25 upi, baaki udhaar.' },
  { label: 'Kannada Stock Add', text: '10 kilo rice stock add maadu' },
  { label: 'Shop Expense', text: '200 rupaye bijli bill expense cash' },
  { label: 'Payment Received', text: 'Raju ne 200 cash diya' },
  { label: 'Send Reminder', text: 'Raju ko reminder bhej do' },
  { label: 'Daily Summary', text: 'aaj ka hisab summary' },
  { label: 'SKU Mishear Fix', text: 'Raju ko 1 packet Monaco, not Parle-G, 20 rupaye udhaar.' },
];

export default function App() {
  const pathMatch = window.location.pathname.match(/^\/promise\/([A-Za-z0-9-]+)$/);
  if (pathMatch) {
    return <CustomerPromisePage token={pathMatch[1]} />;
  }
  return <ShopkeeperDashboard />;
}

function ShopkeeperDashboard() {
  const [state, setState] = useState(null);
  const [mode, setMode] = useState('auto');
  const [transcript, setTranscript] = useState('');
  const [parseResult, setParseResult] = useState(null);
  const [toast, setToast] = useState('');
  const [showBuildLog, setShowBuildLog] = useState(false);
  const [sarvamStatus, setSarvamStatus] = useState({ configured: false, languages: [] });
  const [mobileTab, setMobileTab] = useState('home'); // 'home' | 'khata' | 'stock' | 'proof'
  const [pipeStage, setPipeStage] = useState(1); // 1=Flow/Mic, 2=Extract, 3=Validate, 4=Confirm

  const inputRef = useRef(null);
  const lastKeyTimeRef = useRef(0);
  const typedBurstRef = useRef(0);

  async function fetchState() {
    const [stateRes, sarvamRes] = await Promise.all([
      fetch('/api/state'),
      fetch('/api/sarvam/status'),
    ]);
    setState(await stateRes.json());
    if (sarvamRes.ok) {
      setSarvamStatus(await sarvamRes.json());
    }
  }

  useEffect(() => {
    fetchState();
    const es = new EventSource('/api/events');
    es.addEventListener('state_updated', (e) => {
      setState(JSON.parse(e.data));
    });
    es.addEventListener('promise_received', (e) => {
      const data = JSON.parse(e.data);
      const p = data.promise;
      const msg = `Live Promise! ${p.customerName} promised ₹${p.amount} on ${p.dateLabel}`;
      setToast(msg);
      speakText(msg, state?.language);
      setTimeout(() => setToast(''), 6000);
    });
    setTimeout(() => inputRef.current?.focus(), 150);
    return () => es.close();
  }, []);

  function handleKeyDown(e) {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      if (now - lastKeyTimeRef.current > 40) {
        typedBurstRef.current += 1;
      }
      lastKeyTimeRef.current = now;
    }
    if (e.key === 'Enter') {
      handleParse();
    }
  }

  async function handleParse(overrideText = null, overrideMode = null) {
    const text = (overrideText ?? transcript).trim();
    if (!text) return;

    if (parseResult?.valid && ['sale', 'shelf', 'payment', 'stock', 'expense'].includes(parseResult.intent)) {
      const lower = text.toLowerCase().replace(/[.!,?]/g, '').trim();
      if (/^(haan|ha|yes|ok|save|confirm|theek hai)$/.test(lower)) {
        await handleConfirm();
        return;
      }
      if (/^(nahi|nahin|no|cancel|radd)$/.test(lower)) {
        setParseResult(null);
        setTranscript('');
        setPipeStage(1);
        speakText('Cancel kar diya.', state?.language);
        return;
      }
    }

    setPipeStage(2);
    const isChip = overrideText !== null;
    const typedChars = isChip ? 0 : typedBurstRef.current;
    typedBurstRef.current = 0;

    const res = await fetch('/api/dictate/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: text,
        mode: overrideMode ?? mode,
        typedChars,
        voiceChars: text.length,
      }),
    });
    const data = await res.json();
    setParseResult(data);
    setPipeStage(data.valid ? 4 : 3);
    if (data.readBackText) {
      speakText(data.readBackText, state?.language);
    }
    fetchState();
  }

  async function handleConfirm() {
    if (!parseResult) return;
    const payload =
      ['sale', 'stock', 'expense'].includes(parseResult.intent)
        ? parseResult.normalized
        : parseResult.parsed;
    const res = await fetch('/api/dictate/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intent: parseResult.intent, payload }),
    });
    const data = await res.json();
    if (data.ok) {
      speakText(data.readBackText, state?.language);
      setToast(data.readBackText);
      setTimeout(() => setToast(''), 4000);
      setParseResult(null);
      setTranscript('');
      setPipeStage(1);
      inputRef.current?.focus();
    }
  }

  async function handleResetDemo() {
    await fetch('/api/demo/reset', { method: 'POST' });
    setParseResult(null);
    setTranscript('');
    setPipeStage(1);
    typedBurstRef.current = 0;
    setToast('Demo state reset cleanly!');
    setTimeout(() => setToast(''), 3000);
    inputRef.current?.focus();
  }

  async function handleLanguageChange(lang) {
    await fetch('/api/language', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: lang }),
    });
  }

  async function handleSimulateOverdue(promiseId) {
    await fetch(`/api/promises/${promiseId}/overdue`, { method: 'POST' });
    setToast('Simulated Overdue Promise!');
    setTimeout(() => setToast(''), 3000);
  }

  if (!state) {
    return <div className="app-shell">Loading Munim...</div>;
  }

  const totalChars = state.metrics.typedChars + state.metrics.voiceChars;
  const voiceShare = totalChars > 0 ? Math.round((state.metrics.voiceChars / totalChars) * 100) : 100;
  const plainPct = Math.round((state.metrics.plainCorrect / state.metrics.plainTotal) * 100);
  const primedPct = Math.round((state.metrics.primedCorrect / state.metrics.primedTotal) * 100);
  const totalUdhaar = state.customers.reduce((s, c) => s + c.balance, 0);
  const daily = state.dailySummary || {
    revenue: 0,
    expenses: 0,
    cashIn: 0,
    upiIn: 0,
    creditGiven: 0,
    netCashBalance: 0,
  };
  const lowStockCount = state.catalogue.filter((i) => (i.stock ?? 0) <= (i.lowStockThreshold ?? 5)).length;

  const reminderFullUrl =
    parseResult?.reminder?.promise?.token
      ? `${window.location.origin}/promise/${parseResult.reminder.promise.token}`
      : '';

  return (
    <div className="app-shell">
      {/* Midnight Hero Header + KPI Strip */}
      <header className="hero-header">
        <div className="topbar">
          <div className="brand">
            <div className="brand-badge">M</div>
            <div>
              <h1>Munim · {state.shopName}</h1>
              <p>Two-way voice kirana credit book · India Runs on Voice</p>
            </div>
          </div>

          <div className="topbar-actions">
            <select
              className="glass-btn"
              value={state.language}
              onChange={(e) => handleLanguageChange(e.target.value)}
            >
              {(sarvamStatus.languages?.length > 0
                ? sarvamStatus.languages
                : [{ code: 'hi-IN', label: 'Hindi / Hinglish' }, { code: 'kn-IN', label: 'Kannada' }]
              ).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <a className="glass-btn" href="/api/dictionary.csv" download>
              Flow CSV
            </a>
            <button className="glass-btn" onClick={() => setShowBuildLog((v) => !v)}>
              Build Log
            </button>
            <button className="glass-btn" onClick={handleResetDemo}>
              Reset
            </button>
          </div>
        </div>

        <div className="hero-kpis">
          <div className="hero-kpi">
            <div className="hero-kpi-label">Typed Chars</div>
            <div className="hero-kpi-val num">{state.metrics.typedChars}</div>
            <div className="hero-kpi-sub">Voice Share: {voiceShare}%</div>
          </div>
          <div className="hero-kpi">
            <div className="hero-kpi-label">Market Udhaar</div>
            <div className="hero-kpi-val num">₹{totalUdhaar}</div>
            <div className="hero-kpi-sub">{state.promises.filter((p) => p.status === 'promised').length} Active Promises</div>
          </div>
          <div className="hero-kpi">
            <div className="hero-kpi-label">Voice Speed</div>
            <div className="hero-kpi-val num">{state.metrics.avgVoiceSeconds}s</div>
            <div className="hero-kpi-sub">4.4× faster than typing</div>
          </div>
          <div className="hero-kpi">
            <div className="hero-kpi-label">Dict Accuracy</div>
            <div className="hero-kpi-val num">{plainPct}% → {primedPct}%</div>
            <div className="hero-kpi-sub">+{primedPct - plainPct}% primed gain</div>
          </div>
        </div>
      </header>

      {showBuildLog && (
        <div className="card">
          <h2>
            Spoken Build Log (Hands-Free with Wispr Flow)
            <button className="chip" onClick={() => setShowBuildLog(false)}>Close</button>
          </h2>
          {state.buildLog.map((b, idx) => (
            <div className="list-row" key={idx}>
              <span><strong>{b.time}</strong> — {b.note}</span>
            </div>
          ))}
        </div>
      )}

      {/* Voice Command Console (Always accessible on Home tab or Desktop) */}
      <div className={mobileTab !== 'home' ? 'mobile-section-hidden' : ''}>
        <section className="dictation-hero">
          <div className="pipeline-bar">
            <span className={`pipe-step ${pipeStage >= 1 ? 'active' : ''}`}>1. Flow / Sarvam Speech</span>
            <span>→</span>
            <span className={`pipe-step ${pipeStage >= 2 ? 'active' : ''}`}>2. Intent &amp; JSON</span>
            <span>→</span>
            <span className={`pipe-step ${pipeStage >= 3 ? 'active' : ''}`}>3. Deterministic Math</span>
            <span>→</span>
            <span className={`pipe-step ${pipeStage >= 4 ? 'done' : ''}`}>4. TTS "Haan" Confirm</span>
          </div>

          <div className="mode-tabs">
            {[
              ['auto', 'Auto'],
              ['sale', 'Sale / Udhaar'],
              ['stock', 'Inventory'],
              ['expense', 'Expense'],
              ['shelf', 'Shelf Walk'],
              ['query', 'Query'],
              ['reminder', 'Reminder'],
            ].map(([key, label]) => (
              <button
                key={key}
                className={`tab-btn ${mode === key ? 'active' : ''}`}
                onClick={() => {
                  setMode(key);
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
              placeholder='Speak via Wispr Flow or Sarvam Mic: "Raju ko 2 kilo cheeni, 90... nahi, 95 rupaye..."'
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <div className="dictation-actions">
              <SarvamMicButton
                language={state.language}
                label="Sarvam Mic"
                onTranscript={(text) => {
                  setTranscript(text);
                  handleParse(text);
                }}
              />
              <button className="btn btn-primary" onClick={() => handleParse()}>
                Process
              </button>
            </div>
          </div>

          <div className="chips-scroll">
            {DEMO_CHIPS.map((c) => (
              <button
                key={c.label}
                className="chip"
                onClick={() => {
                  setTranscript(c.text);
                  handleParse(c.text, c.label === 'Shelf Walk' ? 'shelf' : 'auto');
                }}
              >
                {c.label}
              </button>
            ))}
          </div>

          {parseResult && (
            <div className={`confirm-banner ${parseResult.valid ? 'valid' : 'invalid'}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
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

                {['sale', 'shelf', 'payment', 'stock', 'expense'].includes(parseResult.intent) && parseResult.valid && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-green" onClick={handleConfirm}>
                      "Haan" — Save
                    </button>
                    <button className="btn btn-outline" onClick={() => { setParseResult(null); setPipeStage(1); }}>
                      Cancel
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
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--muted)' }}>Scan on Phone 2</div>
                  </div>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontSize: 12, marginBottom: 8 }}>
                      <span className="badge mock" style={{ marginRight: 6 }}>MOCKED WHATSAPP SHARE</span>
                      {parseResult.reminder.message}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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

        {/* Daily Business Summary */}
        <section className="card">
          <h2>
            <span>Daily Business Summary</span>
            <button
              className="chip"
              onClick={() =>
                speakText(
                  `Today you sold ₹${daily.revenue}. Cash ₹${daily.cashIn}. UPI ₹${daily.upiIn}. Credit ₹${daily.creditGiven}. Expenses ₹${daily.expenses}.`,
                  state.language
                )
              }
            >
              Read Aloud
            </button>
          </h2>
          <div className="daily-strip">
            <div className="mini-stat">
              <div className="mini-stat-label">Revenue</div>
              <div className="mini-stat-val num">₹{daily.revenue}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Cash In</div>
              <div className="mini-stat-val num" style={{ color: 'var(--emerald)' }}>₹{daily.cashIn}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">UPI In</div>
              <div className="mini-stat-val num" style={{ color: 'var(--primary)' }}>₹{daily.upiIn}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Credit</div>
              <div className="mini-stat-val num" style={{ color: 'var(--saffron)' }}>₹{daily.creditGiven}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Expenses</div>
              <div className="mini-stat-val num" style={{ color: 'var(--red)' }}>₹{daily.expenses}</div>
            </div>
          </div>
        </section>
      </div>

      {/* Main 2-Column Bento */}
      <div className="grid-2">
        {/* Left Column: Customers + Ledger */}
        <div className={mobileTab !== 'home' && mobileTab !== 'khata' ? 'mobile-section-hidden' : ''}>
          <div className="card">
            <h2>
              Customer Khata &amp; Promises
              <span className="badge">{state.customers.length} Customers</span>
            </h2>
            {state.customers.map((c) => {
              const latestPromise = state.promises.find((p) => p.customerId === c.id);
              return (
                <div className="customer-row" key={c.id}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <div className="avatar">{c.name.charAt(0)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div>
                        <strong>{c.name}</strong> <span className="badge">{c.language}</span>
                      </div>
                      {latestPromise && (
                        <div style={{ fontSize: 11, marginTop: 4 }}>
                          {latestPromise.status === 'promised' && (
                            <span className="badge amber">
                              PENDING: ₹{latestPromise.amount} ({latestPromise.dateLabel})
                            </span>
                          )}
                          {latestPromise.status === 'fulfilled' && (
                            <span className="badge green">FULFILLED</span>
                          )}
                          {latestPromise.status === 'overdue' && (
                            <span className="badge red">
                              OVERDUE: ₹{latestPromise.amount} ({latestPromise.dueDate})
                            </span>
                          )}
                          {latestPromise.status === 'awaiting_customer' && (
                            <a href={`/promise/${latestPromise.token}`} target="_blank" rel="noreferrer">
                              Awaiting Phone 2 Promise ↗
                            </a>
                          )}
                          {latestPromise.status === 'promised' && (
                            <button
                              className="chip"
                              style={{ marginLeft: 6 }}
                              onClick={() => handleSimulateOverdue(latestPromise.id)}
                            >
                              Sim Overdue
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <strong className="num" style={{ fontSize: 16 }}>₹{c.balance}</strong>
                    <button
                      className="chip"
                      onClick={() => handleParse(`${c.name} ko reminder bhej do`, 'reminder')}
                    >
                      Remind
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card">
            <h2>
              Recent Ledger Entries
              <span className="badge">{state.transactions.length}</span>
            </h2>
            {state.transactions.slice(0, 6).map((tx) => (
              <div className="list-row" key={tx.id}>
                <div style={{ minWidth: 0 }}>
                  <strong>{tx.customerName}</strong> —{' '}
                  {tx.items?.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ') || 'Sale'}
                  <div style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    "{tx.rawTranscript}"
                  </div>
                </div>
                <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <strong className="num">₹{tx.total}</strong>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    C ₹{tx.cash || 0} · U ₹{tx.upi || 0} · Cr ₹{tx.credit || 0}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Column: Inventory + Expenses + Mishear Accuracy Proof */}
        <div>
          <div className={mobileTab !== 'home' && mobileTab !== 'stock' ? 'mobile-section-hidden' : ''}>
            <div className="card">
              <h2>
                Voice Inventory
                <span className={`badge ${lowStockCount > 0 ? 'red' : 'green'}`}>
                  {lowStockCount} Low Stock · {state.catalogue.length} SKUs
                </span>
              </h2>
              {state.catalogue.map((item) => {
                const isLow = (item.stock ?? 0) <= (item.lowStockThreshold ?? 5);
                return (
                  <div className="list-row" key={item.id}>
                    <span>
                      <strong>{item.name}</strong> ({item.unit}) · ₹{item.price}
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {isLow && <span className="badge red">LOW</span>}
                      <strong className="num">{item.stock ?? 0} {item.unit}</strong>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="card">
              <h2>
                Shop Expenses
                <span className="badge">{(state.expenses || []).length}</span>
              </h2>
              {(state.expenses || []).slice(0, 4).map((exp) => (
                <div className="list-row" key={exp.id}>
                  <span>
                    <strong>{exp.title}</strong> ({exp.paymentMode?.toUpperCase()})
                  </span>
                  <strong className="num" style={{ color: 'var(--red)' }}>-₹{exp.amount}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className={mobileTab !== 'home' && mobileTab !== 'proof' ? 'mobile-section-hidden' : ''}>
            <div className="card">
              <h2>
                Wispr Flow Dictionary Proof
                <span className="badge green">{primedPct}% Primed</span>
              </h2>
              <div className="acc-bar-wrap">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>Plain Dictation</span>
                  <strong className="num">{plainPct}% ({state.metrics.plainCorrect}/{state.metrics.plainTotal})</strong>
                </div>
                <div className="acc-track">
                  <div className="acc-fill-plain" style={{ width: `${plainPct}%` }} />
                </div>
              </div>
              <div className="acc-bar-wrap" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>Shop Dictionary + Mishear Memory</span>
                  <strong className="num" style={{ color: 'var(--emerald)' }}>
                    {primedPct}% ({state.metrics.primedCorrect}/{state.metrics.primedTotal})
                  </strong>
                </div>
                <div className="acc-track">
                  <div className="acc-fill-primed" style={{ width: `${primedPct}%` }} />
                </div>
              </div>

              {state.mishears.map((mh) => (
                <div className="list-row" key={mh.id}>
                  <span>
                    <span style={{ textDecoration: 'line-through', color: 'var(--red)' }}>{mh.wrong}</span>
                    {' → '}
                    <strong style={{ color: 'var(--emerald)' }}>{mh.right}</strong>
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }}>{mh.context}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav">
        {[
          ['home', 'Home'],
          ['khata', 'Khata'],
          ['stock', 'Inventory'],
          ['proof', 'Flow Proof'],
        ].map(([tab, label]) => (
          <button
            key={tab}
            className={`mobile-nav-btn ${mobileTab === tab ? 'active' : ''}`}
            onClick={() => setMobileTab(tab)}
          >
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {toast && <div className="toast-live">{toast}</div>}
    </div>
  );
}
