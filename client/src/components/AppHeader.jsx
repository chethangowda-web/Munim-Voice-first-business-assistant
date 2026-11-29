import React from 'react';
import {
  BarChartIcon,
  DownloadIcon,
  FileTextIcon,
  HomeIcon,
  PackageIcon,
  RotateCcwIcon,
  UsersIcon,
} from './Icons.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Overview', Icon: HomeIcon },
  { id: 'khata', label: 'Khata', Icon: UsersIcon },
  { id: 'stock', label: 'Inventory', Icon: PackageIcon },
  { id: 'proof', label: 'Flow Proof', Icon: BarChartIcon },
];

export default function AppHeader({
  shopName,
  language,
  languages,
  onLanguageChange,
  onToggleBuildLog,
  onResetDemo,
  activeTab,
  onChangeTab,
  metrics,
  totalUdhaar,
  activePromisesCount,
  voiceShare,
  plainPct,
  primedPct,
}) {
  return (
    <header className="hero-header">
      <div className="topbar">
        <div className="brand">
          <div className="brand-badge" aria-hidden="true">M</div>
          <div className="brand-text">
            <h1>Munim · {shopName}</h1>
            <p>Two-way voice kirana credit book · India Runs on Voice</p>
          </div>
        </div>

        <div className="topbar-actions">
          <select
            className="glass-btn"
            aria-label="Select language"
            value={language}
            onChange={(e) => onLanguageChange(e.target.value)}
          >
            {(languages?.length > 0
              ? languages
              : [
                  { code: 'hi-IN', label: 'Hindi / Hinglish' },
                  { code: 'kn-IN', label: 'Kannada' },
                ]
            ).map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          <a className="glass-btn" href="/api/dictionary.csv" download>
            <DownloadIcon size={15} />
            <span>Flow CSV</span>
          </a>

          <button type="button" className="glass-btn" onClick={onToggleBuildLog}>
            <FileTextIcon size={15} />
            <span>Build Log</span>
          </button>

          <button type="button" className="glass-btn" onClick={onResetDemo}>
            <RotateCcwIcon size={15} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <nav className="desktop-nav" aria-label="Dashboard sections">
        {NAV_ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`desktop-nav-btn ${activeTab === id ? 'active' : ''}`}
            aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => onChangeTab(id)}
          >
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <div className="hero-kpis">
        <div className="hero-kpi">
          <div className="hero-kpi-label">Typed Chars</div>
          <div className="hero-kpi-val num">{metrics.typedChars}</div>
          <div className="hero-kpi-sub">Voice Share: {voiceShare}%</div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Market Udhaar</div>
          <div className="hero-kpi-val num">₹{totalUdhaar}</div>
          <div className="hero-kpi-sub">{activePromisesCount} Active Promises</div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Voice Speed</div>
          <div className="hero-kpi-val num">{metrics.avgVoiceSeconds}s</div>
          <div className="hero-kpi-sub">4.4× faster than typing</div>
        </div>
        <div className="hero-kpi">
          <div className="hero-kpi-label">Dict Accuracy</div>
          <div className="hero-kpi-val num">
            {plainPct}% → {primedPct}%
          </div>
          <div className="hero-kpi-sub">+{primedPct - plainPct}% primed gain</div>
        </div>
      </div>
    </header>
  );
}
