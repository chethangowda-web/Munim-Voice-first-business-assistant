import React, { useState, useEffect } from 'react';

export default function AnimatedDonutChart() {
  const [activeSegment, setActiveSegment] = useState(0);
  const [animationKey, setAnimationKey] = useState(0);

  const assets = [
    { label: 'Kirana Udhaar (Khata)', pct: 45, color: '#062F27', amount: '₹84,200' },
    { label: 'Store Inventory', pct: 25, color: '#9EE86F', amount: '₹46,800' },
    { label: 'Cash in Register', pct: 15, color: '#BBEAA3', amount: '₹28,100' },
    { label: 'Daily Expenses', pct: 10, color: '#D4E5C9', amount: '₹18,700' },
    { label: 'Supplier Payable', pct: 5, color: '#74887A', amount: '₹9,400' },
  ];

  // Re-trigger revolving animation on mount or view
  useEffect(() => {
    setAnimationKey(prev => prev + 1);
  }, []);

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  const activeAsset = assets[activeSegment] || assets[0];

  return (
    <div className="lower-card">
      <div className="lower-card-title">
        <h3>Asset & Khata Overview</h3>
        <span className="view-all-link">Details</span>
      </div>

      <div className="donut-center-layout">
        <div className="donut-svg-box">
          <svg 
            key={animationKey}
            className="donut-entrance-svg"
            viewBox="0 0 140 140" 
            style={{ width: '100%', height: '100%' }}
          >
            {assets.map((item, idx) => {
              const strokeDasharray = `${(item.pct / 100) * circumference} ${circumference}`;
              const strokeDashoffset = -((cumulativePct / 100) * circumference);
              cumulativePct += item.pct;
              const isSelected = activeSegment === idx;

              return (
                <circle
                  key={idx}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="transparent"
                  stroke={item.color}
                  strokeWidth={isSelected ? 16 : 13}
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  className="donut-segment"
                  style={{
                    cursor: 'pointer',
                    transition: 'all 0.25s ease',
                    opacity: activeSegment !== null && !isSelected ? 0.75 : 1
                  }}
                  onClick={() => setActiveSegment(idx)}
                />
              );
            })}
          </svg>
          {/* Centered label inside revolving donut hole */}
          <div 
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              textAlign: 'center',
              pointerEvents: 'none'
            }}
          >
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-main)', lineHeight: 1 }}>
              {activeAsset.pct}%
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600, marginTop: 2 }}>
              Share
            </div>
          </div>
        </div>

        {/* Donut Legend Breakdown */}
        <div className="donut-list">
          {assets.map((item, idx) => {
            const isSelected = activeSegment === idx;
            return (
              <div 
                key={idx} 
                className={`donut-list-item ${isSelected ? 'active' : ''}`}
                onClick={() => setActiveSegment(idx)}
              >
                <div className="donut-item-left">
                  <span className="donut-item-dot" style={{ backgroundColor: item.color }} />
                  <span style={{ fontWeight: isSelected ? 600 : 500 }}>{item.label}</span>
                </div>
                <div className="donut-item-right">
                  <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{item.amount}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
