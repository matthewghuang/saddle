import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import {
  formatMm,
  getBestEstimate,
  type SearchSession,
} from '../domain/goldenSection';

interface SummaryViewProps {
  session: SearchSession;
  decimals: number;
  onReset: () => void;
  onContinue: () => void;
}

export const SummaryView: React.FC<SummaryViewProps> = ({
  session,
  decimals,
  onReset,
  onContinue,
}) => {
  const { midpoint, uncertainty } = getBestEstimate(session);
  const metricTitle = session.mode === 'height' ? 'Saddle Height' : 'Saddle Setback';

  return (
    <section className="card summary-card">
      <div className="summary-hero">
        <CheckCircle2 size={32} className="success-icon" />
        <span className="muted-sm">Recommended {metricTitle}</span>
        <h2 className="hero-value">{formatMm(midpoint, decimals)}</h2>
        <p className="muted-sm">
          ± {formatMm(uncertainty, decimals)} · Bracket [{formatMm(session.low, decimals)},{' '}
          {formatMm(session.high, decimals)}]
        </p>
      </div>

      {session.history.length > 0 && (
        <div className="history-block">
          <h3>Iteration History ({session.history.length})</h3>
          <div className="history-list">
            {session.history.map((rec) => (
              <div key={rec.iteration} className="history-row">
                <div className="history-main">
                  <strong>#{rec.iteration}</strong>
                  <span>
                    A {formatMm(rec.pointA.value, decimals)} vs B{' '}
                    {formatMm(rec.pointB.value, decimals)}
                  </span>
                </div>
                <div className="history-meta">
                  <span className={`winner-pill winner-${rec.winner}`}>
                    {rec.winner === 'tie' ? 'Tie' : `Winner: ${rec.winner}`}
                  </span>
                  {rec.compositeScore !== null && (
                    <span className="muted-xs">
                      Score {rec.compositeScore.toFixed(2)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="summary-actions">
        {!session.converged && (
          <button type="button" className="btn btn-secondary btn-full" onClick={onContinue}>
            Continue Narrowing
          </button>
        )}
        <button type="button" className="btn btn-primary btn-full" onClick={onReset}>
          <RotateCcw size={16} /> Start New Session
        </button>
      </div>
    </section>
  );
};
