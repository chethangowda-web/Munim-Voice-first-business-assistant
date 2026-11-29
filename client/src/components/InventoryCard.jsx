import React from 'react';
import { AlertTriangleIcon, PackageIcon } from './Icons.jsx';

export default function InventoryCard({ catalogue = [] }) {
  const lowStockCount = catalogue.filter((i) => (i.stock ?? 0) <= (i.lowStockThreshold ?? 5)).length;

  return (
    <section className="card" aria-label="Voice Inventory">
      <h2>
        <span className="card-title-group">
          <PackageIcon size={17} />
          <span>Voice Inventory</span>
        </span>
        <span className={`badge ${lowStockCount > 0 ? 'red' : 'green'}`}>
          {lowStockCount > 0 && <AlertTriangleIcon size={12} />}
          <span>
            {lowStockCount} Low Stock · {catalogue.length} SKUs
          </span>
        </span>
      </h2>

      {catalogue.length === 0 ? (
        <div className="empty-state">No inventory items yet. Say &quot;10 kilo rice stock add maadu&quot;.</div>
      ) : (
        catalogue.map((item) => {
          const isLow = (item.stock ?? 0) <= (item.lowStockThreshold ?? 5);
          return (
            <div className="list-row" key={item.id}>
              <span style={{ minWidth: 0 }}>
                <strong>{item.name}</strong> ({item.unit}) · ₹{item.price}
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {isLow && (
                  <span className="badge red">
                    <AlertTriangleIcon size={11} />
                    <span>LOW</span>
                  </span>
                )}
                <strong className="num">
                  {item.stock ?? 0} {item.unit}
                </strong>
              </span>
            </div>
          );
        })
      )}
    </section>
  );
}
