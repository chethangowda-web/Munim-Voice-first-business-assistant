import React from 'react';
import { ReceiptIcon } from './Icons.jsx';

export default function ExpensesCard({ expenses = [] }) {
  return (
    <section className="card" aria-label="Shop Expenses">
      <h2>
        <span className="card-title-group">
          <ReceiptIcon size={17} />
          <span>Shop Expenses</span>
        </span>
        <span className="badge">{expenses.length}</span>
      </h2>

      {expenses.length === 0 ? (
        <div className="empty-state">No shop expenses recorded today.</div>
      ) : (
        expenses.slice(0, 4).map((exp) => (
          <div className="list-row" key={exp.id}>
            <span style={{ minWidth: 0 }}>
              <strong>{exp.title}</strong> ({exp.paymentMode?.toUpperCase()})
            </span>
            <strong className="num" style={{ color: 'var(--red)', flexShrink: 0 }}>
              -₹{exp.amount}
            </strong>
          </div>
        ))
      )}
    </section>
  );
}
