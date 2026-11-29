import React from 'react';
import { BarChartIcon } from './Icons.jsx';

export default function FlowProofCard({ metrics, mishears = [], plainPct, primedPct }) {
  return (
    <section className="card" aria-label="Wispr Flow Dictionary Proof">
      <h2>
        <span className="card-title-group">
          <BarChartIcon size={17} />
          <span>Wispr Flow Dictionary Proof</span>
        </span>
        <span className="badge green">{primedPct}% Primed</span>
      </h2>

      <div className="acc-bar-wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span>Plain Dictation</span>
          <strong className="num">
            {plainPct}% ({metrics.plainCorrect}/{metrics.plainTotal})
          </strong>
        </div>
        <div className="acc-track" role="progressbar" aria-valuenow={plainPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="acc-fill-plain" style={{ width: `${plainPct}%` }} />
        </div>
      </div>

      <div className="acc-bar-wrap" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <span>Shop Dictionary + Mishear Memory</span>
          <strong className="num" style={{ color: 'var(--emerald)' }}>
            {primedPct}% ({metrics.primedCorrect}/{metrics.primedTotal})
          </strong>
        </div>
        <div className="acc-track" role="progressbar" aria-valuenow={primedPct} aria-valuemin={0} aria-valuemax={100}>
          <div className="acc-fill-primed" style={{ width: `${primedPct}%` }} />
        </div>
      </div>

      {mishears.length === 0 ? (
        <div className="empty-state">No mishear corrections learned yet.</div>
      ) : (
        mishears.map((mh) => (
          <div className="list-row" key={mh.id}>
            <span>
              <span style={{ textDecoration: 'line-through', color: 'var(--red)' }}>{mh.wrong}</span>
              {' → '}
              <strong style={{ color: 'var(--emerald)' }}>{mh.right}</strong>
            </span>
            <span style={{ fontSize: 11, color: 'var(--muted)' }}>{mh.context}</span>
          </div>
        ))
      )}
    </section>
  );
}
