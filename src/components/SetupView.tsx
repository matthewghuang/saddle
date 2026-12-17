import React, { useState } from 'react';
import { Play } from 'lucide-react';
import type { AxisLock3D, SaddleBounds3D, SaddlePoint3D } from '../domain/pbo3d';

interface SetupViewProps {
  onStart: (
    bounds: SaddleBounds3D,
    locked: AxisLock3D,
    startPoint?: Partial<SaddlePoint3D>,
  ) => void;
}

export const SetupView: React.FC<SetupViewProps> = ({ onStart }) => {
  const [activeAxes, setActiveAxes] = useState({
    height: true,
    setback: true,
    tilt: true,
  });
  const [hLow, setHLow] = useState('700');
  const [hHigh, setHHigh] = useState('760');
  const [hStart, setHStart] = useState('');
  const [sLow, setSLow] = useState('40');
  const [sHigh, setSHigh] = useState('90');
  const [sStart, setSStart] = useState('');
  const [tLow, setTLow] = useState('-3');
  const [tHigh, setTHigh] = useState('2');
  const [tStart, setTStart] = useState('');
  const [error, setError] = useState<string | null>(null);
  const toggleAxis = (axis: keyof typeof activeAxes) => {
    setActiveAxes((prev) => {
      const next = { ...prev, [axis]: !prev[axis] };
      if (!next.height && !next.setback && !next.tilt) {
        return prev;
      }
      return next;
    });
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const bounds: SaddleBounds3D = {
      height: [Number(hLow), Number(hHigh)],
      setback: [Number(sLow), Number(sHigh)],
      tilt: [Number(tLow), Number(tHigh)],
    };
    const locked: AxisLock3D = {
      height: !activeAxes.height,
      setback: !activeAxes.setback,
      tilt: !activeAxes.tilt,
    };
    if (
      (activeAxes.height && bounds.height[0] >= bounds.height[1]) ||
      (activeAxes.setback && bounds.setback[0] >= bounds.setback[1]) ||
      (activeAxes.tilt && bounds.tilt[0] >= bounds.tilt[1])
    ) {
      setError('Each selected dimension minimum must be less than its maximum.');
      return;
    }
    const startPoint: Partial<SaddlePoint3D> = {};
    const startInputs: Array<[keyof SaddlePoint3D, boolean, string, [number, number]]> = [
      ['height', activeAxes.height, hStart, bounds.height],
      ['setback', activeAxes.setback, sStart, bounds.setback],
      ['tilt', activeAxes.tilt, tStart, bounds.tilt],
    ];
    for (const [axis, active, raw, [lo, hi]] of startInputs) {
      if (!active || raw.trim() === '') continue;
      const val = Number(raw);
      if (!Number.isFinite(val) || val < lo || val > hi) {
        setError('Each starting position must be within its min and max bounds.');
        return;
      }
      startPoint[axis] = val;
    }

    setError(null);
    onStart(bounds, locked, Object.keys(startPoint).length > 0 ? startPoint : undefined);
  };

  return (
    <section className="card setup-card">
      <h2>Saddle Fit Search</h2>
      <p className="muted-sm">
        Pick which axes to tune. Each round compares Saddle A vs. Saddle B—just
        pick which feels better.
      </p>

      <form onSubmit={handleSubmit} className="setup-form">
        <div className="confidence-row">
          <span className="muted-xs">Axes to tune</span>
          <div className="confidence-pills" role="group" aria-label="Select dimensions to optimize">
            <button
              type="button"
              className={`conf-pill ${activeAxes.height ? 'is-selected' : ''}`}
              aria-pressed={activeAxes.height}
              onClick={() => toggleAxis('height')}
            >
              Height
            </button>
            <button
              type="button"
              className={`conf-pill ${activeAxes.setback ? 'is-selected' : ''}`}
              aria-pressed={activeAxes.setback}
              onClick={() => toggleAxis('setback')}
            >
              Setback
            </button>
            <button
              type="button"
              className={`conf-pill ${activeAxes.tilt ? 'is-selected' : ''}`}
              aria-pressed={activeAxes.tilt}
              onClick={() => toggleAxis('tilt')}
            >
              Tilt
            </button>
          </div>
        </div>

        {activeAxes.height && (
          <div className="field-row field-row-3">
            <label className="text-field">
              <span>Min Height (mm)</span>
              <input
                type="number"
                step="0.5"
                value={hLow}
                onChange={(e) => setHLow(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Max Height (mm)</span>
              <input
                type="number"
                step="0.5"
                value={hHigh}
                onChange={(e) => setHHigh(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Start Height (mm)</span>
              <input
                type="number"
                step="0.5"
                placeholder="Auto"
                value={hStart}
                onChange={(e) => setHStart(e.target.value)}
              />
            </label>
          </div>
        )}

        {activeAxes.setback && (
          <div className="field-row field-row-3">
            <label className="text-field">
              <span>Min Setback (mm)</span>
              <input
                type="number"
                step="0.5"
                value={sLow}
                onChange={(e) => setSLow(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Max Setback (mm)</span>
              <input
                type="number"
                step="0.5"
                value={sHigh}
                onChange={(e) => setSHigh(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Start Setback (mm)</span>
              <input
                type="number"
                step="0.5"
                placeholder="Auto"
                value={sStart}
                onChange={(e) => setSStart(e.target.value)}
              />
            </label>
          </div>
        )}

        {activeAxes.tilt && (
          <div className="field-row field-row-3">
            <label className="text-field">
              <span>Min Tilt (°)</span>
              <input
                type="number"
                step="0.5"
                value={tLow}
                onChange={(e) => setTLow(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Max Tilt (°)</span>
              <input
                type="number"
                step="0.5"
                value={tHigh}
                onChange={(e) => setTHigh(e.target.value)}
                required
              />
            </label>
            <label className="text-field">
              <span>Start Tilt (°)</span>
              <input
                type="number"
                step="0.5"
                placeholder="Auto"
                value={tStart}
                onChange={(e) => setTStart(e.target.value)}
              />
            </label>
          </div>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}

        <button type="submit" className="btn btn-primary btn-full">
          <Play size={16} /> Start
        </button>
      </form>
    </section>
  );
};
