import React, { useState, useEffect, useRef } from 'react';

export default function AnimatedBarChart() {
  const [clickedMonth, setClickedMonth] = useState(null); // Explicit tap selection for mobile app
  const [hoveredMonth, setHoveredMonth] = useState(null); // Hover selection for pointer/desktop
  const [animationKey, setAnimationKey] = useState(0);
  const containerRef = useRef(null);

  const monthlyData = [
    { month: 'Jan', credit: 65, collection: 55, totalCredit: 65000, totalPaid: 55000 },
    { month: 'Feb', credit: 40, collection: 30, totalCredit: 40000, totalPaid: 30000 },
    { month: 'Mar', credit: 85, collection: 70, totalCredit: 85000, totalPaid: 70000 },
    { month: 'Apr', credit: 55, collection: 60, totalCredit: 55000, totalPaid: 60000 },
    { month: 'May', credit: 35, collection: 45, totalCredit: 35000, totalPaid: 45000 },
    { month: 'Jun', credit: 95, collection: 80, totalCredit: 95000, totalPaid: 80000 },
    { month: 'Jul', credit: 60, collection: 50, totalCredit: 60000, totalPaid: 50000 },
    { month: 'Aug', credit: 75, collection: 68, totalCredit: 75000, totalPaid: 68000 },
    { month: 'Sep', credit: 45, collection: 52, totalCredit: 45000, totalPaid: 52000 },
    { month: 'Oct', credit: 80, collection: 72, totalCredit: 80000, totalPaid: 72000 },
    { month: 'Nov', credit: 65, collection: 58, totalCredit: 65000, totalPaid: 58000 },
    { month: 'Dec', credit: 90, collection: 85, totalCredit: 90000, totalPaid: 85000 },
  ];

  // Total summary across the year
  const totalAnnualCredit = monthlyData.reduce((acc, d) => acc + d.totalCredit, 0);
  const totalAnnualPaid = monthlyData.reduce((acc, d) => acc + d.totalPaid, 0);

  // Trigger growing animation on mount / tab change
  useEffect(() => {
    setAnimationKey(prev => prev + 1);
  }, []);

  // Effective active month: hover takes priority while cursor is actively hovering; otherwise clicked month; otherwise null (general overview)
  const activeMonth = hoveredMonth || clickedMonth;
  const selected = activeMonth ? monthlyData.find(d => d.month === activeMonth) : null;

  return (
    <div 
      className="clean-chart-card" 
      ref={containerRef}
      onMouseLeave={() => {
        // When cursor leaves the entire graph card, reset hover state
        setHoveredMonth(null);
      }}
    >
      <div className="chart-top-bar">
        <div className="chart-heading">
          <h3>Monthly Credits vs Collections</h3>
          <p>Credit given vs recovered payments</p>
        </div>
        <div className="chart-legend-chips">
          <span className="legend-chip">
            <span className="legend-dot teal" /> Credit
          </span>
          <span className="legend-chip">
            <span className="legend-dot orange" /> Collections
          </span>
        </div>
      </div>

      {/* Overview bar: shows general "Overview" by default, and "[Month] Overview" when hovered or tapped */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 12px', backgroundColor: 'var(--bg-card-selected)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--sage-green)' }}>
        <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--forest-green)' }}>
          {selected ? `${selected.month} Overview` : 'Overview'}
        </span>
        <div style={{ display: 'flex', gap: 14, fontSize: '0.78rem' }}>
          <span>
            {selected ? 'Credit: ' : 'Total Credit: '}
            <strong style={{ color: 'var(--forest-green)' }}>
              ₹{(selected ? selected.totalCredit : totalAnnualCredit).toLocaleString()}
            </strong>
          </span>
          <span>
            {selected ? 'Recovered: ' : 'Total Recovered: '}
            <strong style={{ color: 'var(--forest-green)' }}>
              ₹{(selected ? selected.totalPaid : totalAnnualPaid).toLocaleString()}
            </strong>
          </span>
        </div>
      </div>

      {/* Animated Bar Chart Grid with Hover + Click logic */}
      <div 
        key={animationKey} 
        className="bar-chart-grid"
        onMouseLeave={() => setHoveredMonth(null)}
      >
        {monthlyData.map((item, idx) => {
          const isSelected = item.month === activeMonth;
          return (
            <div 
              key={idx} 
              className={`bar-col-group ${isSelected ? 'active' : ''}`}
              onMouseEnter={() => setHoveredMonth(item.month)}
              onClick={() => {
                // Clicking toggles the clicked selection
                setClickedMonth(prev => prev === item.month ? null : item.month);
              }}
              title={`${item.month}: ₹${item.totalCredit} credit, ₹${item.totalPaid} paid`}
            >
              <div 
                className="bar-single teal" 
                style={{ 
                  height: `${item.credit}%`,
                  animationDelay: `${idx * 0.08}s`
                }} 
              />
              <div 
                className="bar-single orange" 
                style={{ 
                  height: `${item.collection}%`,
                  animationDelay: `${idx * 0.08 + 0.04}s`
                }} 
              />
            </div>
          );
        })}
      </div>

      {/* Month Labels below bars */}
      <div 
        className="bar-x-labels"
        onMouseLeave={() => setHoveredMonth(null)}
      >
        {monthlyData.map((item, idx) => (
          <span 
            key={idx} 
            className={`x-label ${item.month === activeMonth ? 'active' : ''}`}
            onMouseEnter={() => setHoveredMonth(item.month)}
            onClick={() => {
              setClickedMonth(prev => prev === item.month ? null : item.month);
            }}
            style={{ cursor: 'pointer' }}
          >
            {item.month}
          </span>
        ))}
      </div>
    </div>
  );
}
