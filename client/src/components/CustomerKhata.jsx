import React from 'react';
import { BellIcon, UsersIcon } from './Icons.jsx';

export default function CustomerKhata({ customers = [], promises = [], onRemind, onSimulateOverdue }) {
  return (
    <section className="card" aria-label="Customer Khata and Promises">
      <h2>
        <span className="card-title-group">
          <UsersIcon size={17} />
          <span>Customer Khata &amp; Promises</span>
        </span>
        <span className="badge">{customers.length} Customers</span>
      </h2>

      {customers.length === 0 ? (
        <div className="empty-state">No customers in khata yet. Dictate a sale to add one.</div>
      ) : (
        customers.map((c) => {
          const latestPromise = promises.find((p) => p.customerId === c.id);
          return (
            <div className="customer-row" key={c.id}>
              <div className="customer-main">
                <div className="avatar" aria-hidden="true">
                  {c.name.charAt(0)}
                </div>
                <div className="customer-info">
                  <div>
                    <strong>{c.name}</strong> <span className="badge">{c.language}</span>
                  </div>
                  {latestPromise && (
                    <div style={{ fontSize: 11, marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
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
                          type="button"
                          className="chip"
                          onClick={() => onSimulateOverdue(latestPromise.id)}
                        >
                          Sim Overdue
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="customer-actions">
                <strong className="num" style={{ fontSize: 16 }}>
                  ₹{c.balance}
                </strong>
                <button
                  type="button"
                  className="chip"
                  aria-label={`Send reminder to ${c.name}`}
                  onClick={() => onRemind(c.name)}
                >
                  <BellIcon size={13} />
                  <span>Remind</span>
                </button>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
