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
  return <MobileShopkeeperApp />;
}

function MobileShopkeeperApp() {
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('home'); // 'home' | 'khata' | 'stock' | 'proof'
  const [mode, setMode] = useState('auto');
  const [transcript, setTranscript] = useState('');
  const [parseResult, setParseResult] = useState(null);
  const [toast, setToast] = useState('');
  const [sarvamLanguages, setSarvamLanguages] = useState([]);
  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);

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
      const s = await sarvamRes.json();
      setSarvamLanguages(s.languages || []);
    }
  }

  useEffect(() => {
    fetchState();
    const es = new EventSource('/api/events');
    es.addEventListener('state_updated', (e) => setState(JSON.parse(e.data)));
    es.addEventListener('promise_received', (e) => {
      const p = JSON.parse(e.data).promise;
      const msg = `Live Promise! ${p.customerName} promised ₹${p.amount} on ${p.dateLabel}`;
      setToast(msg);
      speakText(msg, state?.language);
      setTimeout(() => setToast(''), 5000);
    });
    setTimeout(() => inputRef.current?.focus(), 200);
    return () => es.close();
  }, []);

  function handleKeyDown(e) {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const now = Date.now();
      if (now - lastKeyTimeRef.current > 40) typedBurstRef.current += 1;
      lastKeyTimeRef.current = now;
    }
    if (e.key === 'Enter') handleParse();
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
        speakText('Cancel kar diya.', state?.language);
        return;
      }
    }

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
    setVoiceSheetOpen(true);
    if (data.readBackText) speakText(data.readBackText, state?.language);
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
      setVoiceSheetOpen(false);
      inputRef.current?.focus();
    }
  }

  async function handleResetDemo() {
    await fetch('/api/demo/reset', { method: 'POST' });
    setParseResult(null);
    setTranscript('');
    setVoiceSheetOpen(false);
    typedBurstRef.current = 0;
    setToast('Demo reset cleanly!');
    setTimeout(() => setToast(''), 2500);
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
    return (
      <div className="mobile-viewport">
        <div className="mobile-frame items-center justify-center p-6 text-slate-500 font-semibold">
          Loading Munim...
        </div>
      </div>
    );
  }

  const totalChars = state.metrics.typedChars + state.metrics.voiceChars;
  const voiceShare = totalChars > 0 ? Math.round((state.metrics.voiceChars / totalChars) * 100) : 100;
  const plainPct = Math.round((state.metrics.plainCorrect / state.metrics.plainTotal) * 100);
  const primedPct = Math.round((state.metrics.primedCorrect / state.metrics.primedTotal) * 100);
  const totalUdhaar = state.customers.reduce((s, c) => s + c.balance, 0);
  const daily = state.dailySummary || { revenue: 0, cashIn: 0, upiIn: 0, creditGiven: 0, expenses: 0 };
  const lowStockCount = state.catalogue.filter((i) => (i.stock ?? 0) <= (i.lowStockThreshold ?? 5)).length;
  const reminderFullUrl = parseResult?.reminder?.promise?.token
    ? `${window.location.origin}/promise/${parseResult.reminder.promise.token}`
    : '';

  return (
    <div className="mobile-viewport">
      <div className="mobile-frame">
        {/* Compact Native App Header */}
        <header className="m-header">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white font-extrabold text-lg grid place-items-center shadow-lg">
                M
              </div>
              <div>
                <h1 className="text-base font-extrabold leading-tight m-0">Munim</h1>
                <p className="text-[11px] text-slate-300 m-0">{state.shopName}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                className="bg-white/15 text-white text-[11px] font-bold rounded-lg px-2 py-1.5 border border-white/20 outline-none max-w-[118px]"
                value={state.language}
                onChange={(e) => handleLanguageChange(e.target.value)}
              >
                {(sarvamLanguages.length > 0
                  ? sarvamLanguages
                  : [{ code: 'hi-IN', label: 'Hindi / Hinglish' }, { code: 'kn-IN', label: 'Kannada' }]
                ).map((l) => (
                  <option key={l.code} value={l.code} className="text-slate-900 bg-white">
                    {l.label}
                  </option>
                ))}
              </select>
              <button
                onClick={handleResetDemo}
                className="bg-white/15 text-white text-[11px] font-bold rounded-lg px-2.5 py-1.5 border border-white/20"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Horizontal Swipeable KPI Stories */}
          <div className="h-scroll mt-3.5">
            <div className="kpi-pill">
              <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Market Udhaar</div>
              <div className="text-xl font-extrabold num mt-0.5">₹{totalUdhaar}</div>
              <div className="text-[10px] text-emerald-300 font-semibold">
                {state.promises.filter((p) => p.status === 'promised').length} Active Promises
              </div>
            </div>
            <div className="kpi-pill">
              <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Today's Sales</div>
              <div className="text-xl font-extrabold num mt-0.5">₹{daily.revenue}</div>
              <div className="text-[10px] text-sky-300 font-semibold">
                C ₹{daily.cashIn} · U ₹{daily.upiIn}
              </div>
            </div>
            <div className="kpi-pill">
              <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Typed Chars</div>
              <div className="text-xl font-extrabold num mt-0.5">{state.metrics.typedChars}</div>
              <div className="text-[10px] text-emerald-300 font-semibold">Voice {voiceShare}%</div>
            </div>
            <div className="kpi-pill">
              <div className="text-[10px] uppercase tracking-wider text-slate-300 font-bold">Dict Accuracy</div>
              <div className="text-xl font-extrabold num mt-0.5">{primedPct}%</div>
              <div className="text-[10px] text-amber-300 font-semibold">Up from {plainPct}%</div>
            </div>
          </div>
        </header>

        {/* Scrollable App Body */}
        <main className="p-3.5 space-y-3.5 flex-1">
          {/* Always-Ready Quick Voice Bar on Home */}
          {tab === 'home' && (
            <>
              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wide">
                    Wispr Flow / Sarvam Voice
                  </span>
                  <span className="badge bg-orange-50 text-orange-600 border border-orange-200">
                    0 Typing Mode
                  </span>
                </div>
                <input
                  ref={inputRef}
                  className="dictation-input"
                  placeholder='Speak: "Raju ko 2 kilo cheeni, 90... nahi, 95..."'
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <div className="flex gap-2 mt-2.5">
                  <SarvamMicButton
                    language={state.language}
                    label="Sarvam Mic"
                    onTranscript={(t) => {
                      setTranscript(t);
                      handleParse(t);
                    }}
                  />
                  <button className="btn btn-primary flex-1" onClick={() => handleParse()}>
                    Process Voice
                  </button>
                </div>

                <div className="h-scroll mt-2.5">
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
              </div>

              {/* Daily Business Summary Mini Grid */}
              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-sm font-extrabold m-0">Daily Business Summary</h2>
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
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Cash In</div>
                    <div className="text-base font-extrabold text-emerald-600 num">₹{daily.cashIn}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">UPI In</div>
                    <div className="text-base font-extrabold text-blue-600 num">₹{daily.upiIn}</div>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                    <div className="text-[10px] font-bold text-slate-500 uppercase">Expenses</div>
                    <div className="text-base font-extrabold text-red-600 num">₹{daily.expenses}</div>
                  </div>
                </div>
              </div>

              {/* Recent Ledger Feed */}
              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-extrabold m-0">Recent Ledger</h2>
                  <span className="badge bg-blue-50 text-blue-700">{state.transactions.length} entries</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.transactions.slice(0, 4).map((tx) => (
                    <div key={tx.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">
                          {tx.customerName} · {tx.items?.map((i) => `${i.qty} ${i.name}`).join(', ') || 'Sale'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">"{tx.rawTranscript}"</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-extrabold num">₹{tx.total}</div>
                        <div className="text-[10px] text-slate-400">
                          C ₹{tx.cash || 0} · U ₹{tx.upi || 0} · Cr ₹{tx.credit || 0}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Khata & Promises Tab */}
          {tab === 'khata' && (
            <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-extrabold m-0">Customer Khata &amp; Promises</h2>
                <span className="badge bg-blue-50 text-blue-700">{state.customers.length}</span>
              </div>
              <div className="divide-y divide-slate-100">
                {state.customers.map((c) => {
                  const latestPromise = state.promises.find((p) => p.customerId === c.id);
                  return (
                    <div key={c.id} className="py-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 font-extrabold grid place-items-center shrink-0">
                          {c.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <strong className="text-sm">{c.name}</strong>
                            <span className="badge bg-slate-100 text-slate-600">{c.language}</span>
                          </div>
                          {latestPromise && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {latestPromise.status === 'promised' && (
                                <span className="badge bg-amber-50 text-amber-700">
                                  PENDING: ₹{latestPromise.amount} ({latestPromise.dateLabel})
                                </span>
                              )}
                              {latestPromise.status === 'fulfilled' && (
                                <span className="badge bg-emerald-50 text-emerald-700">FULFILLED</span>
                              )}
                              {latestPromise.status === 'overdue' && (
                                <span className="badge bg-red-50 text-red-700">
                                  OVERDUE: ₹{latestPromise.amount}
                                </span>
                              )}
                              {latestPromise.status === 'awaiting_customer' && (
                                <a
                                  href={`/promise/${latestPromise.token}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[11px] font-bold text-orange-600 underline"
                                >
                                  Open Phone 2 ↗
                                </a>
                              )}
                              {latestPromise.status === 'promised' && (
                                <button
                                  className="chip py-0.5 px-2 text-[10px]"
                                  onClick={() => handleSimulateOverdue(latestPromise.id)}
                                >
                                  Sim Overdue
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-extrabold num">₹{c.balance}</div>
                        <button
                          className="chip mt-1 py-0.5 px-2.5 text-[11px]"
                          onClick={() => handleParse(`${c.name} ko reminder bhej do`, 'reminder')}
                        >
                          Remind
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Inventory & Expenses Tab */}
          {tab === 'stock' && (
            <>
              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-sm font-extrabold m-0">Voice Inventory</h2>
                  <span className={`badge ${lowStockCount > 0 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {lowStockCount} Low Stock
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.catalogue.map((item) => {
                    const isLow = (item.stock ?? 0) <= (item.lowStockThreshold ?? 5);
                    return (
                      <div key={item.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <strong className="text-sm">{item.name}</strong>
                          <span className="text-xs text-slate-500"> · ₹{item.price}/{item.unit}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {isLow && <span className="badge bg-red-50 text-red-700">LOW</span>}
                          <strong className="text-sm num">{item.stock ?? 0} {item.unit}</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <h2 className="text-sm font-extrabold m-0 mb-2">Shop Expenses</h2>
                <div className="divide-y divide-slate-100">
                  {(state.expenses || []).map((exp) => (
                    <div key={exp.id} className="py-2 flex items-center justify-between">
                      <span className="text-sm font-semibold">{exp.title} ({exp.paymentMode?.toUpperCase()})</span>
                      <strong className="text-sm text-red-600 num">-₹{exp.amount}</strong>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Flow Proof & Mishear Memory Tab */}
          {tab === 'proof' && (
            <>
              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-extrabold m-0">Wispr Flow Dictionary Proof</h2>
                  <a href="/api/dictionary.csv" download className="chip">
                    Export CSV
                  </a>
                </div>
                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Plain Dictation</span>
                      <span className="num">{plainPct}% ({state.metrics.plainCorrect}/{state.metrics.plainTotal})</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-slate-400 rounded-full" style={{ width: `${plainPct}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>Shop Dictionary + Mishear Memory</span>
                      <span className="text-emerald-600 num">{primedPct}% ({state.metrics.primedCorrect}/{state.metrics.primedTotal})</span>
                    </div>
                    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${primedPct}%` }} />
                    </div>
                  </div>
                </div>

                <h3 className="text-xs font-extrabold uppercase text-slate-500 mt-4 mb-2">Mishear Memory</h3>
                <div className="divide-y divide-slate-100">
                  {state.mishears.map((mh) => (
                    <div key={mh.id} className="py-2 flex items-center justify-between text-xs">
                      <span>
                        <span className="line-through text-red-500">{mh.wrong}</span> →{' '}
                        <strong className="text-emerald-600">{mh.right}</strong>
                      </span>
                      <span className="text-slate-400">{mh.context}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl p-3.5 shadow-sm border border-slate-200">
                <h2 className="text-sm font-extrabold m-0 mb-2">Spoken Build Log</h2>
                <div className="space-y-1.5 text-xs text-slate-600">
                  {state.buildLog.map((b, i) => (
                    <div key={i}><strong>{b.time}</strong> — {b.note}</div>
                  ))}
                </div>
              </div>
            </>
          )}
        </main>

        {/* Native Mobile Bottom Navigation with Raised Center Voice FAB */}
        <nav className="m-bottom-nav">
          <button className={`m-nav-btn ${tab === 'home' ? 'active' : ''}`} onClick={() => setTab('home')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            </svg>
            <span>Home</span>
          </button>
          <button className={`m-nav-btn ${tab === 'khata' ? 'active' : ''}`} onClick={() => setTab('khata')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
            </svg>
            <span>Khata</span>
          </button>

          <button
            className="m-voice-fab"
            onClick={() => {
              setVoiceSheetOpen(true);
              setTimeout(() => inputRef.current?.focus(), 150);
            }}
            title="Voice Command"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
            </svg>
          </button>

          <button className={`m-nav-btn ${tab === 'stock' ? 'active' : ''}`} onClick={() => setTab('stock')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
            </svg>
            <span>Stock</span>
          </button>
          <button className={`m-nav-btn ${tab === 'proof' ? 'active' : ''}`} onClick={() => setTab('proof')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            <span>Proof</span>
          </button>
        </nav>

        {/* Slide-Up Bottom Sheet for Voice Input, Confirmation & QR Share */}
        {voiceSheetOpen && (
          <div className="sheet-backdrop" onClick={() => setVoiceSheetOpen(false)}>
            <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-handle" />
              <div className="flex items-center justify-between mb-2">
                <strong className="text-sm">Voice Command &amp; Confirm</strong>
                <button className="text-xs font-bold text-slate-400" onClick={() => setVoiceSheetOpen(false)}>
                  Close
                </button>
              </div>

              <div className="h-scroll mb-2.5">
                {[
                  ['auto', 'Auto'],
                  ['sale', 'Sale'],
                  ['stock', 'Stock'],
                  ['expense', 'Expense'],
                  ['query', 'Query'],
                  ['reminder', 'Remind'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    className={`chip ${mode === k ? '!bg-slate-900 !text-white !border-slate-900' : ''}`}
                    onClick={() => setMode(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <input
                className="dictation-input mb-2.5"
                placeholder='Speak via Wispr Flow or Sarvam Mic...'
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                onKeyDown={handleKeyDown}
              />

              <div className="flex gap-2 mb-3">
                <SarvamMicButton
                  language={state.language}
                  label="Sarvam Mic"
                  onTranscript={(t) => {
                    setTranscript(t);
                    handleParse(t);
                  }}
                />
                <button className="btn btn-primary flex-1" onClick={() => handleParse()}>
                  Process
                </button>
              </div>

              {parseResult && (
                <div className={`p-3.5 rounded-2xl border ${parseResult.valid ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                    {parseResult.intent}
                  </div>
                  <div className="text-sm font-bold text-slate-900 mb-2.5">{parseResult.readBackText}</div>

                  {['sale', 'shelf', 'payment', 'stock', 'expense'].includes(parseResult.intent) && parseResult.valid && (
                    <div className="flex gap-2">
                      <button className="btn btn-green flex-1" onClick={handleConfirm}>
                        "Haan" — Save
                      </button>
                      <button className="btn btn-outline" onClick={() => setParseResult(null)}>
                        Cancel
                      </button>
                    </div>
                  )}

                  {parseResult.intent === 'reminder' && parseResult.valid && parseResult.reminder && (
                    <div className="mt-3 pt-3 border-t border-emerald-200 flex flex-col items-center text-center gap-2.5">
                      <div className="bg-white p-2 rounded-xl border border-slate-200">
                        <img
                          src={`https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(reminderFullUrl)}`}
                          alt="Scan on Phone 2"
                          width={130}
                          height={130}
                        />
                      </div>
                      <div className="text-[11px] text-slate-600">{parseResult.reminder.message}</div>
                      <div className="flex gap-2 w-full">
                        <a
                          className="btn btn-green flex-1"
                          href={parseResult.reminder.whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          WhatsApp
                        </a>
                        <a
                          className="btn btn-accent flex-1"
                          href={`/promise/${parseResult.reminder.promise.token}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open Phone 2
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {toast && <div className="toast-live">{toast}</div>}
      </div>
    </div>
  );
}
