import React from 'react';
import { ReceiptIcon, TrendingUpIcon, Volume2Icon, WalletIcon } from './Icons.jsx';

export default function CashFlowSummary({ daily, onReadAloud }) {
  const netCash = (daily.cashIn ?? 0) + (daily.upiIn ?? 0) - (daily.expenses ?? 0);
  const netPositive = netCash >= 0;

  return (
    <section className="card" aria-label="Cash flow and daily business summary">
      <h2>
        <span className="card-title-group">
          <span>Cash Flow Summary</span>
        </span>
        <button type="button" className="chip" onClick={onReadAloud}>
          <Volume2Icon size={14} />
          <span>Read Aloud</span>
        </button>
      </h2>

      <div className="cf-grid">
        <div className="cf-card emerald">
          <div className="cf-card-head">
            <span>Total Revenue</span>
            <TrendingUpIcon size={16} className="cf-icon" />
          </div>
          <div className="cf-card-val num">₹{daily.revenue}</div>
          <div className="cf-card-sub">Today&apos;s billed sales</div>
        </div>

        <div className="cf-card red">
          <div className="cf-card-head">
            <span>Total Expenses</span>
            <ReceiptIcon size={16} className="cf-icon" />
          </div>
          <div className="cf-card-val num">₹{daily.expenses}</div>
          <div className="cf-card-sub">Shop outgoings today</div>
        </div>

        <div className={`cf-card ${netPositive ? 'blue' : 'amber'}`}>
          <div className="cf-card-head">
            <span>Net Cash + UPI</span>
            <WalletIcon size={16} className="cf-icon" />
          </div>
          <div className="cf-card-val num">₹{netCash}</div>
          <div className="cf-card-sub">
            {netPositive ? 'Cash + UPI minus expenses' : 'Expenses exceed cash in'}
          </div>
        </div>
      </div>

      <div className="cf-breakdown">
        <div className="mini-stat">
          <div className="mini-stat-label">Cash In</div>
          <div className="mini-stat-val num" style={{ color: 'var(--emerald)' }}>
            ₹{daily.cashIn}
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">UPI In</div>
          <div className="mini-stat-val num" style={{ color: 'var(--primary)' }}>
            ₹{daily.upiIn}
          </div>
        </div>
        <div className="mini-stat">
          <div className="mini-stat-label">Credit Given</div>
          <div className="mini-stat-val num" style={{ color: 'var(--saffron)' }}>
            ₹{daily.creditGiven}
          </div>
        </div>
      </div>
    </section>
  );
}
