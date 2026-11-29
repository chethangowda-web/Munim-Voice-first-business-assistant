import React from 'react';

export default function RecentTransactionsList({ transactions = [] }) {
  // Default sample transactions if none provided
  const list = transactions.length > 0 ? transactions : [
    { type: 'credit', customer: 'Rakesh Sharma', date: 'Today, 3:45 PM', amount: 500, note: 'Atta & Sugar' },
    { type: 'payment', customer: 'Suresh Verma', date: 'Today, 2:15 PM', amount: 200, note: 'Cash payment' },
    { type: 'credit', customer: 'Anil Gupta', date: 'Today, 11:30 AM', amount: 1450, note: 'Monthly groceries' },
    { type: 'expense', customer: 'Store Electricity', date: 'Yesterday', amount: 1200, note: 'Utility bill' },
    { type: 'payment', customer: 'Pooja Devi', date: 'Yesterday', amount: 850, note: 'UPI payment' },
  ];

  return (
    <div className="data-section-card">
      <div className="data-section-header">
        <h3>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
          </svg>
          Recent Transactions & Udhaar
        </h3>
        <span style={{ fontSize: '0.78rem', color: 'var(--cyan-primary)', cursor: 'pointer' }}>View All</span>
      </div>

      <table className="transaction-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Customer / Item</th>
            <th style={{ textAlign: 'right' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {list.map((tx, idx) => {
            const isCredit = tx.type === 'credit' || tx.type === 'udhaar';
            const isPayment = tx.type === 'payment' || tx.type === 'collection';
            return (
              <tr key={idx}>
                <td>
                  <span className={`badge-tag ${isPayment ? 'buy' : 'sell'}`}>
                    {isPayment ? '↓ Paid' : isCredit ? '↑ Udhaar' : '• Expense'}
                  </span>
                </td>
                <td>
                  <div className="customer-name-cell">{tx.customer}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    {tx.date} • {tx.note}
                  </div>
                </td>
                <td className="amount-cell" style={{ color: isPayment ? 'var(--teal-emerald)' : 'var(--coral-accent)' }}>
                  {isPayment ? '+' : '-'}₹{tx.amount.toLocaleString()}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
