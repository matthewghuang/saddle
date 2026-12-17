import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import { formatSaddle3D } from '../domain/pbo3d';
import type { Saddle3DSession } from '../domain/saddle3dSession';
import { SummaryGraph } from './SummaryGraph';
interface Summary3DViewProps {
  session: Saddle3DSession;
  onReset: () => void;
  onContinue: () => void;
}

export const Summary3DView: React.FC<Summary3DViewProps> = ({
  session,
  onReset,
  onContinue,
}) => {
  const { height, setback, tilt } = session.bestEstimate;
  const tiltSign = tilt > 0 ? '+' : '';

  return (
    <section className="card summary-card">
      <div className="summary-hero">
        <CheckCircle2 size={32} className="success-icon" />
        <span className="muted-sm">Recommended Saddle Position</span>
        <div className="summary-3d-grid">
          <div className="summary-3d-stat">
            <span className="muted-xs">Height</span>
            <strong>{height.toFixed(1)} mm</strong>
          </div>
          <div className="summary-3d-stat">
            <span className="muted-xs">Setback</span>
            <strong>{setback.toFixed(1)} mm</strong>
          </div>
          <div className="summary-3d-stat">
            <span className="muted-xs">Tilt</span>
            <strong>
              {tiltSign}
              {tilt.toFixed(1)}°
            </strong>
          </div>
        </div>
      </div>

      <SummaryGraph session={session} />

      {session.history.length > 0 && (
        <div className="history-block">
          <h3>Comparison History ({session.history.length})</h3>
          <div className="history-list">
            {session.history.map((rec) => (
              <div key={rec.iteration} className="history-row">
                <div className="history-main">
                  <strong>#{rec.iteration}</strong>
                  <span className="muted-xs">
                    A: {formatSaddle3D(rec.pointA.coords, session.locked)}
                  </span>
                  <span className="muted-xs">
                    B: {formatSaddle3D(rec.pointB.coords, session.locked)}
                  </span>
                </div>
                <div className="history-meta">
                  <span className={`winner-pill winner-${rec.winner}`}>
                    {rec.winner === 'tie' ? 'Same' : `${rec.winner} better`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="summary-actions">
        <button type="button" className="btn btn-secondary btn-full" onClick={onContinue}>
          Continue Refining
        </button>
        <button type="button" className="btn btn-primary btn-full" onClick={onReset}>
          <RotateCcw size={16} /> Start New Session
        </button>
      </div>
    </section>
  );
};
