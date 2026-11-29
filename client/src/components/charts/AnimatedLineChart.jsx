import React, { useState, useEffect } from 'react';

export default function AnimatedLineChart({
  data = [],
  title = "Cash Flow Trend",
  subtitle = "Monthly cash flow & balance overview"
}) {
  const [hoverIndex, setHoverIndex] = useState(null);
  const [animationKey, setAnimationKey] = useState(0);

  // Realistic month-by-month cash flow with ups and downs
  const points = data.length > 0 ? data : [
    { month: 'Jan', value: 45000, inflow: 51000 },
    { month: 'Feb', value: 38500, inflow: 42000 }, // down
    { month: 'Mar', value: 52000, inflow: 58000 }, // up
    { month: 'Apr', value: 46000, inflow: 51500 }, // down
    { month: 'May', value: 61000, inflow: 67000 }, // up
    { month: 'Jun', value: 54500, inflow: 60000 }, // down
    { month: 'Jul', value: 58000, inflow: 64000 }, // up
    { month: 'Aug', value: 49000, inflow: 55000 }, // down
    { month: 'Sep', value: 64000, inflow: 71000 }, // up
    { month: 'Oct', value: 56500, inflow: 62000 }, // down
    { month: 'Nov', value: 69000, inflow: 76000 }, // up
    { month: 'Dec', value: 62450, inflow: 71800 }, // down
  ];

  // Re-trigger drawing line path whenever mounting or viewing tab
  useEffect(() => {
    setAnimationKey(prev => prev + 1);
  }, []);

  const width = 500;
  const height = 190;
  const paddingX = 25;
  const paddingY = 25;

  const minVal = Math.min(...points.map(p => p.value)) * 0.9;
  const maxVal = Math.max(...points.map(p => p.value)) * 1.05;

  const getX = (idx) => paddingX + (idx / (points.length - 1)) * (width - paddingX * 2);
  const getY = (val) => height - paddingY - ((val - minVal) / (maxVal - minVal)) * (height - paddingY * 2);

  const pathD = points.reduce((acc, curr, idx, arr) => {
    const x = getX(idx);
    const y = getY(curr.value);
    if (idx === 0) return `M ${x} ${y}`;
    const prevX = getX(idx - 1);
    const prevY = getY(arr[idx - 1].value);
    const cpX1 = prevX + (x - prevX) / 2;
    const cpY1 = prevY;
    const cpX2 = prevX + (x - prevX) / 2;
    const cpY2 = y;
    return `${acc} C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${x} ${y}`;
  }, '');

  const areaD = `${pathD} L ${getX(points.length - 1)} ${height - 10} L ${getX(0)} ${height - 10} Z`;

  const activeIdx = hoverIndex !== null ? hoverIndex : points.length - 1;
  const activePoint = points[activeIdx];
  const activeX = getX(activeIdx);
  const activeY = getY(activePoint.value);

  const isRight = activeX > width * 0.6;
  const tooltipWidth = 110;
  const tooltipHeight = 44;
  const tooltipX = isRight ? activeX - tooltipWidth - 12 : activeX + 12;
  const tooltipY = Math.max(10, activeY - tooltipHeight / 2);

  return (
    <div className="clean-chart-card">
      <div className="chart-top-bar">
        <div className="chart-heading">
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <div className="chart-legend-chips">
          <span className="legend-chip">
            <span className="legend-dot teal" /> Inflow Trend
          </span>
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg 
          key={animationKey}
          viewBox={`0 0 ${width} ${height}`} 
          style={{ width: '100%', height: 'auto', display: 'block' }}
        >
          <defs>
            <linearGradient id="mintTealGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9EE86F" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#BBEAA3" stopOpacity="0.0" />
            </linearGradient>
            <filter id="lightShadow" x="-10%" y="-10%" width="130%" height="130%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#062F27" floodOpacity="0.08" />
            </filter>
          </defs>

          {/* Minimal grid lines */}
          <line x1={paddingX} y1={height * 0.3} x2={width - paddingX} y2={height * 0.3} stroke="#E2ECE5" strokeDasharray="3 3" />
          <line x1={paddingX} y1={height * 0.65} x2={width - paddingX} y2={height * 0.65} stroke="#E2ECE5" strokeDasharray="3 3" />

          {/* Animated Area Fill */}
          <path d={areaD} fill="url(#mintTealGradient)" className="chart-animated-area" />

          {/* Animated Forest Green Line Path that draws from Jan to Dec */}
          <path 
            d={pathD} 
            fill="none" 
            stroke="#062F27" 
            strokeWidth="3.2" 
            strokeLinecap="round" 
            className="chart-animated-path"
          />

          {/* Vertical tracker indicator */}
          <line 
            x1={activeX} 
            y1={10} 
            x2={activeX} 
            y2={height - 10} 
            stroke="#74887A" 
            strokeWidth="1.2" 
            strokeDasharray="3 3" 
          />

          {/* Active Glowing Dot (Lime green with Forest green border) */}
          <circle cx={activeX} cy={activeY} r="5" fill="#9EE86F" stroke="#062F27" strokeWidth="3" />

          {/* Clean Light-mode Tooltip */}
          <g filter="url(#lightShadow)">
            <rect
              x={tooltipX}
              y={tooltipY}
              width={tooltipWidth}
              height={tooltipHeight}
              rx="6"
              fill="#FFFFFF"
              stroke="#D4E5C9"
              strokeWidth="1"
            />
            <text x={tooltipX + 8} y={tooltipY + 16} fill="#74887A" fontSize="9" fontWeight="600">
              {activePoint.month.toUpperCase()} BALANCE
            </text>
            <text x={tooltipX + 8} y={tooltipY + 34} fill="#062F27" fontSize="13" fontWeight="700">
              ₹{activePoint.value.toLocaleString()}
            </text>
          </g>

          {/* Interactive touch targets */}
          {points.map((p, idx) => {
            const colWidth = width / points.length;
            return (
              <rect
                key={idx}
                x={idx * colWidth}
                y={0}
                width={colWidth}
                height={height}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIndex(idx)}
                onTouchStart={() => setHoverIndex(idx)}
                onClick={() => setHoverIndex(idx)}
              />
            );
          })}
        </svg>
      </div>

      <div className="bar-x-labels">
        {points.map((p, idx) => (
          <span 
            key={idx} 
            className={`x-label ${idx === activeIdx ? 'active' : ''}`}
            onClick={() => setHoverIndex(idx)}
            style={{ cursor: 'pointer' }}
          >
            {p.month}
          </span>
        ))}
      </div>
    </div>
  );
}
