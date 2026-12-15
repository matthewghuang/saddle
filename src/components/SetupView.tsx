import React, { useState } from 'react';
import { Play } from 'lucide-react';
import type { FitMode } from '../domain/goldenSection';
import type { AxisLock3D, SaddleBounds3D } from '../domain/pbo3d';

export type SetupMode = FitMode | 'saddle3d';

interface SetupViewProps {
  defaultTolerance: number;
  onStart1D: (options: {
    mode: FitMode;
    low: number;
    high: number;
    tolerance: number;
  }) => void;
  onStart3D: (bounds: SaddleBounds3D, locked: AxisLock3D) => void;
}

const MODE_DEFAULTS: Record<FitMode, { low: string; high: string; label: string }> = {
  setback: { low: '40', high: '90', label: 'Setback' },
  height: { low: '700', high: '760', label: 'Height' },
};

export const SetupView: React.FC<SetupViewProps> = ({
  defaultTolerance,
  onStart1D,
  onStart3D,
}) => {
  const [mode, setMode] = useState<SetupMode>('setback');
  const [low, setLow] = useState(MODE_DEFAULTS.setback.low);
  const [high, setHigh] = useState(MODE_DEFAULTS.setback.high);
  const [tolerance, setTolerance] = useState(String(defaultTolerance));

  // 3D active dimensions & bounds
  const [activeAxes, setActiveAxes] = useState({
    height: true,
    setback: true,
    tilt: true,
  });
  const [hLow, setHLow] = useState('700');
  const [hHigh, setHHigh] = useState('760');
  const [sLow, setSLow] = useState('40');
  const [sHigh, setSHigh] = useState('90');
  const [tLow, setTLow] = useState('-3');
  const [tHigh, setTHigh] = useState('2');
  const [error, setError] = useState<string | null>(null);

  const handleModeChange = (nextMode: SetupMode) => {
    setMode(nextMode);
    if (nextMode !== 'saddle3d') {
      setLow(MODE_DEFAULTS[nextMode].low);
      setHigh(MODE_DEFAULTS[nextMode].high);
    }
    setError(null);
  };

  const toggleAxis = (axis: keyof typeof activeAxes) => {
    setActiveAxes((prev) => {
      const next = { ...prev, [axis]: !prev[axis] };
      if (!next.height && !next.setback && !next.tilt) {
        return prev; // Keep at least one dimension selected
      }
      return next;
    });
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'saddle3d') {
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
      setError(null);
      onStart3D(bounds, locked);
      return;
    }

    const lowNum = Number(low);
    const highNum = Number(high);
    const tolNum = Number(tolerance);

    if (!Number.isFinite(lowNum) || !Number.isFinite(highNum) || lowNum >= highNum) {
      setError(`Minimum ${MODE_DEFAULTS[mode].label.toLowerCase()} must be less than maximum.`);
      return;
    }
    if (!Number.isFinite(tolNum) || tolNum <= 0) {
      setError('Stopping tolerance must be greater than 0 mm.');
      return;
    }

    setError(null);
    onStart1D({ mode, low: lowNum, high: highNum, tolerance: tolNum });
  };

  const title =
    mode === 'saddle3d'
      ? 'New Multi-Axis Saddle Search'
      : `New Saddle ${MODE_DEFAULTS[mode].label} Search`;

  return (
    <section className="card setup-card">
      <div className="compare-tabs tabs-3" role="tablist" aria-label="Fit measurement type">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'setback'}
          className={`tab-btn ${mode === 'setback' ? 'active' : ''}`}
          onClick={() => handleModeChange('setback')}
        >
          Setback
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'height'}
          className={`tab-btn ${mode === 'height' ? 'active' : ''}`}
          onClick={() => handleModeChange('height')}
        >
          Height
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'saddle3d'}
          className={`tab-btn ${mode === 'saddle3d' ? 'active' : ''}`}
          onClick={() => handleModeChange('saddle3d')}
        >
          3D Saddle
        </button>
      </div>

      <h2>{title}</h2>
      <p className="muted-sm">
        {mode === 'saddle3d'
          ? 'Pick any combination of Height, Setback, and Tilt. You can also lock or unlock axes mid-session.'
          : mode === 'height'
            ? 'Uses Preferential Bayesian Optimization with overall feel and high cadence ability.'
            : 'Uses Preferential Bayesian Optimization to find the peak of your comfort & power curve with minimal adjustments.'}
      </p>

      <form onSubmit={handleSubmit} className="setup-form">
        {mode === 'saddle3d' ? (
          <>
            <div className="confidence-row">
              <span className="muted-xs">Dimensions</span>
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
              <div className="field-row">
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
              </div>
            )}

            {activeAxes.setback && (
              <div className="field-row">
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
              </div>
            )}

            {activeAxes.tilt && (
              <div className="field-row">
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
              </div>
            )}
          </>
        ) : (
          <>
            <div className="field-row">
              <label className="text-field">
                <span>Min {MODE_DEFAULTS[mode].label} (mm)</span>
                <input
                  type="number"
                  step="0.5"
                  value={low}
                  onChange={(e) => setLow(e.target.value)}
                  required
                />
              </label>
              <label className="text-field">
                <span>Max {MODE_DEFAULTS[mode].label} (mm)</span>
                <input
                  type="number"
                  step="0.5"
                  value={high}
                  onChange={(e) => setHigh(e.target.value)}
                  required
                />
              </label>
            </div>

            <label className="text-field">
              <span>Stopping Tolerance (mm)</span>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value)}
                required
              />
              <span className="muted-xs">
                Search finishes when the credible interval is within this width.
              </span>
            </label>
          </>
        )}

        {error && <p className="error-text" role="alert">{error}</p>}

        <button type="submit" className="btn btn-primary btn-full">
          <Play size={16} /> Start Bisecting
        </button>
      </form>
    </section>
  );
};
