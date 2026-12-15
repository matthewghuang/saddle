import React from 'react';
import { Lock, Undo2, Unlock } from 'lucide-react';
import type { AxisLock3D } from '../domain/pbo3d';
import type { Saddle3DSession } from '../domain/saddle3dSession';

interface Saddle3DPanelProps {
  session: Saddle3DSession;
  onToggleLock: (axis: keyof AxisLock3D) => void;
  onUndo: () => void;
}

const AXES: Array<{
  key: keyof AxisLock3D;
  label: string;
  unit: string;
}> = [
  { key: 'height', label: 'Height', unit: 'mm' },
  { key: 'setback', label: 'Setback', unit: 'mm' },
  { key: 'tilt', label: 'Tilt', unit: '°' },
];

export const Saddle3DPanel: React.FC<Saddle3DPanelProps> = ({
  session,
  onToggleLock,
  onUndo,
}) => {
  const pct = (val: number, [lo, hi]: [number, number]) =>
    hi > lo ? Math.max(0, Math.min(100, ((val - lo) / (hi - lo)) * 100)) : 50;

  return (
    <div className="interval-card">
      <div className="interval-meta">
        <span>
          3D Saddle · Iteration <strong>#{session.iteration}</strong>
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

      <div className="axis-bars">
        {AXES.map(({ key, label, unit }) => {
          const bounds = session.bounds[key];
          const valA = session.pointA.coords[key];
          const valB = session.pointB.coords[key];
          const valBest = session.bestEstimate[key];
          const isLocked = session.locked[key];

          return (
            <div key={key} className="axis-row">
              <div className="axis-row-top">
                <div className="axis-label-group">
                  <strong>{label}</strong>
                  <span className="muted-xs">
                    Est {valBest.toFixed(1)}
                    {unit}
                  </span>
                </div>
                <button
                  type="button"
                  className={`lock-pill ${isLocked ? 'is-locked' : ''}`}
                  onClick={() => onToggleLock(key)}
                  aria-label={`${isLocked ? 'Unlock' : 'Lock'} ${label}`}
                >
                  {isLocked ? <Lock size={12} /> : <Unlock size={12} />}
                  {isLocked ? 'Locked' : 'Active'}
                </button>
              </div>

              <div className="interval-track">
                {session.history.length > 0 && (
                  <div
                    className="axis-best-tick"
                    style={{ left: `${pct(valBest, bounds)}%` }}
                    title={`Best: ${valBest.toFixed(1)}${unit}`}
                  />
                )}
                <div
                  className="interval-dot dot-a"
                  style={{ left: `${pct(valA, bounds)}%` }}
                  title={`A: ${valA.toFixed(1)}${unit}`}
                >
                  <span>A</span>
                </div>
                <div
                  className="interval-dot dot-b"
                  style={{ left: `${pct(valB, bounds)}%` }}
                  title={`B: ${valB.toFixed(1)}${unit}`}
                >
                  <span>B</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
