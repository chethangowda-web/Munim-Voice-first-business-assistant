import React from 'react';
import { FileTextIcon } from './Icons.jsx';

export default function LedgerList({ transactions = [] }) {
  return (
    <section className="card" aria-label="Recent Ledger Entries">
      <h2>
        <span className="card-title-group">
          <FileTextIcon size={17} />
          <span>Recent Ledger Entries</span>
        </span>
        <span className="badge">{transactions.length}</span>
      </h2>

      {transactions.length === 0 ? (
        <div className="empty-state">No ledger entries yet. Speak a sale or payment to start.</div>
      ) : (
        transactions.slice(0, 6).map((tx) => (
          <div className="list-row" key={tx.id}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <strong>{tx.customerName}</strong> —{' '}
              {tx.items?.map((i) => `${i.qty} ${i.unit} ${i.name}`).join(', ') || 'Sale'}
              <div
                style={{
                  fontSize: 12,
                  color: 'var(--muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                &quot;{tx.rawTranscript}&quot;
              </div>
            </div>
            <div style={{ textAlign: 'right', whiteSpace: 'nowrap', flexShrink: 0 }}>
              <strong className="num">₹{tx.total}</strong>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                C ₹{tx.cash || 0} · U ₹{tx.upi || 0} · Cr ₹{tx.credit || 0}
              </div>
            </div>
          </div>
        ))
      )}
    </section>
  );
}
