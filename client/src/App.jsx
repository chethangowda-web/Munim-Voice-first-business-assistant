import React, { useState, useEffect } from 'react';
import AnimatedLineChart from './components/charts/AnimatedLineChart';
import AnimatedBarChart from './components/charts/AnimatedBarChart';
import AnimatedDonutChart from './components/charts/AnimatedDonutChart';
import VoiceMicCenter from './components/VoiceMicCenter';
import CustomerPromisePage from './components/CustomerPromisePage.jsx';
import NotificationDrawer from './components/NotificationDrawer.jsx';
import { parseVoiceIntent } from './voiceAiBridge';

export default function App() {
  const pathMatch = typeof window !== 'undefined' && window.location.pathname.match(/^\/promise\/([A-Za-z0-9-]+)$/);
  if (pathMatch) {
    return <CustomerPromisePage token={pathMatch[1]} />;
  }

  const [activeTab, setActiveTab] = useState('home');
  const [language, setLanguage] = useState('hi');
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsedPromise, setParsedPromise] = useState(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [notifications, setNotifications] = useState([
    {
      id: 'n-overdue-1',
      type: 'overdue',
      icon: '⚠️',
      title: 'Overdue Udhaar Alert',
      message: 'Anil Gupta owes ₹1,450 (overdue by 4 days). Send a voice reminder?',
      time: '10m ago',
      read: false,
      actionLabel: 'Open Khata',
      targetTab: 'khata',
    },
    {
      id: 'n-promise-1',
      type: 'info',
      icon: '🤝',
      title: 'Repayment Promise Pending',
      message: 'Rakesh Sharma promised ₹500 for Saturday (Atta & Oil).',
      time: '1h ago',
      read: false,
      actionLabel: 'View Promise',
      targetTab: 'khata',
    },
    {
      id: 'n-stock-1',
      type: 'info',
      icon: '📦',
      title: 'Low Stock Warning',
      message: 'Parle-G (4 packets) & Rice (3 kg) are below threshold.',
      time: '2h ago',
      read: true,
      actionLabel: 'Check Stock',
      targetTab: 'stock',
    },
  ]);

  const pushNotification = ({ type = 'info', icon = '🔔', title, message, actionLabel, targetTab }) => {
    setNotifications((prev) => [
      {
        id: `n-${Date.now()}`,
        type,
        icon,
        title,
        message,
        time: 'Just now',
        read: false,
        actionLabel,
        targetTab,
      },
      ...prev,
    ]);
    setToastMsg(`${icon} ${message}`);
    setTimeout(() => setToastMsg(''), 4000);
  };

  // Dynamic state for Khata Ledgers so voice commands add or cut out entries automatically
  const [khataLedgers, setKhataLedgers] = useState([
    { id: 1, customer: 'Rakesh Sharma', amount: 500, status: 'pending', note: 'Promise: Saturday • Atta & Oil', time: '11:30 AM' },
    { id: 2, customer: 'Suresh Verma', amount: 200, status: 'paid', note: 'Cleared: Today 2:15 PM • Cash', time: '2:15 PM' },
    { id: 3, customer: 'Anil Gupta', amount: 1450, status: 'overdue', note: 'Due: Overdue by 4 days', time: 'Yesterday' },
    { id: 4, customer: 'Pooja Devi', amount: 850, status: 'paid', note: 'UPI Ref: #98324 • Daily Essentials', time: 'Yesterday' }
  ]);

  // Dynamic daily financial metrics updated whenever khata is modified
  const [metrics, setMetrics] = useState({
    todayTotal: 8450,
    todayUdhaar: 2150,
    pendingCustomersCount: 14,
    todayNet: 6300
  });

  // Connect to SSE or Backend Events if available (for real server speech recognition)
  useEffect(() => {
    let evtSource;
    try {
      evtSource = new EventSource('/api/events');
      evtSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'transcript') {
            handleVoiceTranscriptReceived(data.text);
          } else if (data.type === 'promise') {
            setParsedPromise(data.payload);
          }
        } catch (e) {
          console.error("SSE parse error", e);
        }
      };
    } catch (e) {
      // Offline fallback
    }

    return () => {
      if (evtSource) evtSource.close();
    };
  }, []);

  /**
   * Central processor for spoken input.
   * When any AI (Speech-to-text / LLM / Whisper) delivers transcript,
   * this automatically detects if it's "udhaar liya" or "de diya" (payment settlement).
   */
  const handleVoiceTranscriptReceived = (text) => {
    setTranscript(text);
    const intent = parseVoiceIntent(text);
    if (!intent) return;

    if (intent.type === 'payment') {
      // "Ramesh ne 500 de diya" -> Cuts out from Khata / settles balance
      setParsedPromise({
        action: 'cut_payment',
        type: 'payment',
        customer: intent.customer,
        amount: intent.amount,
        promiseDate: 'Payment cleared today'
      });
    } else {
      // "Ramesh ne 500 udhaar liya" -> Adds credit to Khata
      setParsedPromise({
        action: 'add_credit',
        type: 'credit',
        customer: intent.customer,
        amount: intent.amount,
        promiseDate: 'Added to customer Udhaar'
      });
    }
  };

  /**
   * Browser Web Speech API fallback for real microphone recording
   * Works immediately in Chrome/Edge, or simulates realistic test voice entry
   */
  const handleStartListening = () => {
    setIsListening(true);
    setTranscript('सुन रहा हूँ... (Listening...)');

    // Check if browser native SpeechRecognition is supported
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      try {
        const recognition = new SpeechRecognition();
        recognition.lang = language === 'en' ? 'en-IN' : 'hi-IN';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          const spoken = event.results[0][0].transcript;
          handleVoiceTranscriptReceived(spoken);
          setIsListening(false);
        };

        recognition.onerror = () => {
          // Fallback simulation if mic is blocked in sandbox or permissions denied
          runSimulatedVoiceTurn();
        };

        recognition.start();
        return;
      } catch (err) {
        // Fallback simulation
      }
    }

    runSimulatedVoiceTurn();
  };

  const runSimulatedVoiceTurn = () => {
    setTimeout(() => {
      // Simulates real spoken input "Ramesh ne 500 de diya" or "Ramesh ne 500 udhaar liya"
      const samplePhases = [
        'Ramesh ne 500 de diya',
        'Ramesh ne 500 udhaar liya, agle somvaar dega',
        'Suresh ne 200 de diya cash me'
      ];
      // Pick phrase alternating based on current khata
      const chosen = khataLedgers.some(k => k.customer === 'Ramesh' && k.status === 'pending')
        ? 'Ramesh ne 500 de diya'
        : 'Ramesh ne 500 udhaar liya';

      handleVoiceTranscriptReceived(chosen);
      setIsListening(false);
    }, 2200);
  };

  const handleStopListening = () => {
    setIsListening(false);
  };

  /**
   * Confirms the AI-parsed promise and updates the Khata ledger live
   */
  const handleConfirmPromise = () => {
    if (!parsedPromise) return;

    if (parsedPromise.action === 'cut_payment') {
      // "Ramesh ne de diya": Cut out/settle existing debt or add settled payment row
      setKhataLedgers(prev => {
        let matched = false;
        const updated = prev.map(k => {
          if (!matched && k.customer.toLowerCase().includes(parsedPromise.customer.toLowerCase()) && k.status !== 'paid') {
            matched = true;
            return {
              ...k,
              status: 'paid',
              note: `Cleared: ₹${parsedPromise.amount} paid by voice`,
              time: 'Just now'
            };
          }
          return k;
        });

        if (!matched) {
          // Add as direct cleared payment
          return [
            {
              id: Date.now(),
              customer: parsedPromise.customer,
              amount: parsedPromise.amount,
              status: 'paid',
              note: 'Payment received via voice',
              time: 'Just now'
            },
            ...prev
          ];
        }
        return updated;
      });

      // Update financial metrics (cut out from udhaar, add to today net)
      setMetrics(prev => ({
        ...prev,
        todayNet: prev.todayNet + parsedPromise.amount,
        todayTotal: prev.todayTotal + parsedPromise.amount
      }));

      pushNotification({
        type: 'success',
        icon: '✅',
        title: 'Payment Received (Voice)',
        message: `Received ₹${parsedPromise.amount} from ${parsedPromise.customer}. Balance settled!`,
        actionLabel: 'View Khata',
        targetTab: 'khata',
      });
    } else {
      // "Ramesh ne udhaar liya": Add new credit debt entry to Khata
      const newEntry = {
        id: Date.now(),
        customer: parsedPromise.customer,
        amount: parsedPromise.amount,
        status: 'pending',
        note: `Udhaar recorded by Voice (${parsedPromise.promiseDate})`,
        time: 'Just now'
      };

      setKhataLedgers(prev => [newEntry, ...prev]);

      // Update financial metrics (increase today udhaar)
      setMetrics(prev => ({
        ...prev,
        todayUdhaar: prev.todayUdhaar + parsedPromise.amount,
        todayTotal: prev.todayTotal + parsedPromise.amount,
        pendingCustomersCount: prev.pendingCustomersCount + 1
      }));

      pushNotification({
        type: 'info',
        icon: '📝',
        title: 'New Udhaar Recorded',
        message: `Added ₹${parsedPromise.amount} Udhaar for ${parsedPromise.customer}.`,
        actionLabel: 'View Khata',
        targetTab: 'khata',
      });
    }

    setParsedPromise(null);
    setTranscript('');
  };

  const handleRejectPromise = () => {
    setParsedPromise(null);
    setTranscript('');
  };

  return (
    <div className="app-phone-container">
      {/* Top Header matching reference */}
      <header className="app-top-bar">
        <div className="app-brand">
          <div className="app-brand-icon">
            <span style={{ fontWeight: 800, fontSize: '1.15rem' }}>M</span>
            <svg className="brand-leaf" width="11" height="11" viewBox="0 0 24 24" fill="#9EE86F">
              <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
              <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
            </svg>
          </div>
          <div className="app-brand-text">
            <h1>Munim Kirana</h1>
            <p>Voice-First Business OS</p>
          </div>
        </div>

        <div className="app-top-actions">
          <button 
            className="app-icon-btn" 
            title="Notifications" 
            type="button"
            onClick={() => setNotifOpen(true)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {notifications.filter((n) => !n.read).length > 0 && (
              <span className="notif-badge">{notifications.filter((n) => !n.read).length}</span>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Pane */}
      <main className="app-content-scroll">
        {/* TAB 1: HOME */}
        {activeTab === 'home' && (
          <div key="home" className="tab-content-animated">
            {/* Top Statistics 2x2 Grid */}
            <section className="app-kpi-grid">
              <div className="app-kpi-card">
                <div className="app-kpi-header">
                  <span className="app-kpi-label">Today's Total</span>
                  <div className="app-kpi-icon teal">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="12" y1="1" x2="12" y2="23" />
                      <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                  </div>
                </div>
                <div className="app-kpi-value">₹{metrics.todayTotal.toLocaleString()}</div>
              </div>

              <div className="app-kpi-card">
                <div className="app-kpi-header">
                  <span className="app-kpi-label">Today's Udhaar</span>
                  <div className="app-kpi-icon orange">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                    </svg>
                  </div>
                </div>
                <div className="app-kpi-value">₹{metrics.todayUdhaar.toLocaleString()}</div>
              </div>

              <div className="app-kpi-card">
                <div className="app-kpi-header">
                  <span className="app-kpi-label">Pending Khata</span>
                  <div className="app-kpi-icon blue">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                    </svg>
                  </div>
                </div>
                <div className="app-kpi-value">{metrics.pendingCustomersCount} Customers</div>
              </div>

              <div className="app-kpi-card">
                <div className="app-kpi-header">
                  <span className="app-kpi-label">Today's Net</span>
                  <div className="app-kpi-icon green">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                      <polyline points="16 7 22 7 22 13" />
                    </svg>
                  </div>
                </div>
                <div className="app-kpi-value">+₹{metrics.todayNet.toLocaleString()}</div>
              </div>
            </section>

            {/* Voice Mic Hub */}
            <section>
              <VoiceMicCenter
                language={language}
                onLanguageChange={setLanguage}
                isListening={isListening}
                onStartListening={handleStartListening}
                onStopListening={handleStopListening}
                transcript={transcript}
                parsedPromise={parsedPromise}
                onConfirmPromise={handleConfirmPromise}
                onRejectPromise={handleRejectPromise}
              />
            </section>
          </div>
        )}

        {/* TAB 2: ANALYTICS */}
        {activeTab === 'analytics' && (
          <div key="analytics" className="tab-content-animated">
            <AnimatedLineChart />
            <AnimatedBarChart />
            <AnimatedDonutChart />
          </div>
        )}

        {/* TAB 3: KHATA (Dynamically connected to voice input) */}
        {activeTab === 'khata' && (
          <div key="khata" className="tab-content-animated">
            <section className="lower-card">
              <div className="lower-card-title">
                <h3>Customer Khata Ledgers</h3>
                <span className="view-all-link">{khataLedgers.length} Records</span>
              </div>

              <div className="khata-summary-list">
                {khataLedgers.map((item) => (
                  <div className="khata-row-item" key={item.id}>
                    <div className="khata-customer-info">
                      <span className="khata-customer-name">{item.customer}</span>
                      <span className="khata-customer-sub">{item.note} • {item.time}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div 
                        style={{ 
                          fontWeight: 700, 
                          color: item.status === 'paid' ? 'var(--color-success)' : 'var(--text-main)', 
                          fontSize: '0.9rem' 
                        }}
                      >
                        {item.status === 'paid' ? `+₹${item.amount}` : `₹${item.amount}`}
                      </div>
                      <span className={`khata-status-badge ${item.status}`}>
                        {item.status === 'paid' ? 'Paid' : item.status === 'overdue' ? 'Overdue' : 'Pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 4: CUSTOMERS */}
        {activeTab === 'customers' && (
          <div key="customers" className="tab-content-animated">
            <section className="lower-card">
              <div className="lower-card-title">
                <h3>Customer Profiles & Contact</h3>
                <span className="view-all-link">+ Add New</span>
              </div>

              <div className="khata-summary-list">
                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Rakesh Sharma</span>
                    <span className="khata-customer-sub">+91 98765-43210 • 12 Orders</span>
                  </div>
                  <button className="btn-confirm" onClick={() => alert("Calling Rakesh Sharma...")} type="button">
                    Call
                  </button>
                </div>

                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Suresh Verma</span>
                    <span className="khata-customer-sub">+91 91234-56789 • 8 Orders</span>
                  </div>
                  <button className="btn-confirm" onClick={() => alert("Calling Suresh Verma...")} type="button">
                    Call
                  </button>
                </div>

                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Anil Gupta</span>
                    <span className="khata-customer-sub">+91 94567-89012 • 24 Orders</span>
                  </div>
                  <button className="btn-confirm" onClick={() => alert("Calling Anil Gupta...")} type="button">
                    Call
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 5: STOCK */}
        {activeTab === 'stock' && (
          <div key="stock" className="tab-content-animated">
            <section className="lower-card">
              <div className="lower-card-title">
                <h3>Store Inventory & Stock</h3>
                <span className="view-all-link">6 SKUs</span>
              </div>

              <div className="khata-summary-list">
                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Aashirvaad Shudh Chakki Atta (10kg)</span>
                    <span className="khata-customer-sub">Price: ₹420 • Category: Grains</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>14 Bags</div>
                    <span className="khata-status-badge paid">In Stock</span>
                  </div>
                </div>

                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Fortune Sunlite Refined Oil (1L)</span>
                    <span className="khata-customer-sub">Price: ₹145 • Category: Cooking Oil</span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-error)' }}>2 Pouches</div>
                    <span className="khata-status-badge overdue">Low Stock</span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* TAB 6: SETTINGS */}
        {activeTab === 'settings' && (
          <div key="settings" className="tab-content-animated">
            <section className="lower-card">
              <div className="lower-card-title">
                <h3>Store Settings & Dialect</h3>
              </div>

              <div className="khata-summary-list">
                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">Default Spoken Language</span>
                    <span className="khata-customer-sub">Hindi & Hinglish Dialect</span>
                  </div>
                  <span className="khata-status-badge paid">Active</span>
                </div>

                <div className="khata-row-item">
                  <div className="khata-customer-info">
                    <span className="khata-customer-name">WhatsApp Payment Reminders</span>
                    <span className="khata-customer-sub">Send automated polite reminder on promise due date</span>
                  </div>
                  <span className="khata-status-badge paid">Enabled</span>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>

      {/* Bottom App Navigation Dock */}
      <nav className="app-bottom-dock">
        <button 
          className={`dock-tab-btn ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => setActiveTab('home')}
          type="button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <span>Home</span>
        </button>

        <button 
          className={`dock-tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
          onClick={() => setActiveTab('analytics')}
          type="button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 3v18h18" />
            <path d="m19 9-5 5-4-4-3 3" />
          </svg>
          <span>Analytics</span>
        </button>

        {/* Center Floating Mic Button */}
        <button 
          className={`dock-center-mic ${isListening ? 'listening' : ''}`}
          onClick={isListening ? handleStopListening : handleStartListening}
          title="Voice Mic Hub"
          type="button"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
        </button>

        <button 
          className={`dock-tab-btn ${activeTab === 'khata' ? 'active' : ''}`}
          onClick={() => setActiveTab('khata')}
          type="button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z" />
          </svg>
          <span>Khata</span>
        </button>

        <button 
          className={`dock-tab-btn ${activeTab === 'stock' || activeTab === 'customers' || activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => {
            if (activeTab === 'stock') setActiveTab('customers');
            else if (activeTab === 'customers') setActiveTab('settings');
            else setActiveTab('stock');
          }}
          type="button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>
            {activeTab === 'stock' ? 'Stock' : activeTab === 'customers' ? 'Cust.' : activeTab === 'settings' ? 'Settings' : 'More'}
          </span>
        </button>
      </nav>

      <NotificationDrawer
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        onMarkRead={(id) =>
          setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
        }
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onClearAll={() => setNotifications([])}
        onAction={(n) => {
          setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, read: true } : item)));
          if (n.targetTab) setActiveTab(n.targetTab);
          setNotifOpen(false);
        }}
      />

      {toastMsg && (
        <div className="app-toast" role="status">
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
