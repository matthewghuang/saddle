import React, { useMemo } from 'react';
import { Undo2 } from 'lucide-react';
import {
  formatMm,
  getPosterior,
  type SearchSession,
} from '../domain/goldenSection';

interface BeliefChartProps {
  session: SearchSession;
  decimals: number;
  onUndo: () => void;
}

export const BeliefChart: React.FC<BeliefChartProps> = ({
  session,
  decimals,
  onUndo,
}) => {
  const posterior = useMemo(() => getPosterior(session), [session]);

  const width = 340;
  const height = 104;
  const padX = 12;
  const padY = 12;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const span = Math.max(0.001, session.initialHigh - session.initialLow);
  const toX = (val: number) =>
    padX + ((val - session.initialLow) / span) * plotW;

  const upper = posterior.mean.map((m, i) => m + posterior.std[i]);
  const lower = posterior.mean.map((m, i) => m - posterior.std[i]);
  const minY = Math.min(...lower, -1);
  const maxY = Math.max(...upper, 1);
  const ySpan = Math.max(0.001, maxY - minY);
  const toY = (v: number) => padY + plotH - ((v - minY) / ySpan) * plotH;

  const meanPath = posterior.grid
    .map((x, i) => `${i === 0 ? 'M' : 'L'}${toX(x).toFixed(1)},${toY(posterior.mean[i]).toFixed(1)}`)
    .join(' ');

  const bandPath =
    posterior.grid
      .map((x, i) => `${i === 0 ? 'M' : 'L'}${toX(x).toFixed(1)},${toY(upper[i]).toFixed(1)}`)
      .join(' ') +
    ' ' +
    posterior.grid
      .slice()
      .reverse()
      .map((x, revI) => {
        const i = posterior.grid.length - 1 - revI;
        return `L${toX(x).toFixed(1)},${toY(lower[i]).toFixed(1)}`;
      })
      .join(' ') +
    ' Z';

  const xA = toX(session.pointA.value);
  const xB = toX(session.pointB.value);
  const xBest = toX(posterior.bestValue);

  return (
    <div className="interval-card">
      <div className="interval-meta">
        <span>
          Iteration <strong>#{session.iteration}</strong>
        </span>
        <div className="belief-meta-right">
          <span>
            Est: <strong>{formatMm(posterior.bestValue, decimals)}</strong>{' '}
            <span className="muted-xs">
              ± {formatMm((posterior.credibleHigh - posterior.credibleLow) / 2, decimals)}
            </span>
          </span>
          {session.history.length > 0 && (
            <button
              type="button"
              className="btn-inline-undo"
              onClick={onUndo}
              aria-label="Undo last iteration"
            >
              <Undo2 size={13} /> Undo
            </button>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="belief-svg"
        role="img"
        aria-label="Preferential Bayesian belief curve"
      >
        {/* Uncertainty band */}
        <path d={bandPath} className="belief-band" />
        {/* Mean utility curve */}
        <path d={meanPath} className="belief-curve" />

        {/* Best estimate vertical guide */}
        {session.history.length > 0 && (
          <line
            x1={xBest}
            y1={padY}
            x2={xBest}
            y2={height - padY}
            className="belief-best-line"
          />
        )}

        {/* Current points A and B */}
        <line x1={xA} y1={padY} x2={xA} y2={height - padY} className="belief-line-a" />
        <circle cx={xA} cy={padY + 4} r={7} className="belief-dot-a" />
        <text x={xA} y={padY + 7} textAnchor="middle" className="belief-dot-text">
          A
        </text>

        <line x1={xB} y1={padY} x2={xB} y2={height - padY} className="belief-line-b" />
        <circle cx={xB} cy={padY + 4} r={7} className="belief-dot-b" />
        <text x={xB} y={padY + 7} textAnchor="middle" className="belief-dot-text">
          B
        </text>
      </svg>

      <div className="interval-bounds">
        <span>{formatMm(session.initialLow, decimals)}</span>
        <span>
          Credible: [{formatMm(posterior.credibleLow, decimals)} –{' '}
          {formatMm(posterior.credibleHigh, decimals)}]
        </span>
        <span>{formatMm(session.initialHigh, decimals)}</span>
      </div>
    </div>
  );
};
