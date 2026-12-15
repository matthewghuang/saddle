import React from 'react';
import { X } from 'lucide-react';
import type { UserPreferences } from '../storage/preferences';

interface PreferencesModalProps {
  preferences: UserPreferences;
  onChange: (next: UserPreferences) => void;
  onClose: () => void;
}

export const PreferencesModal: React.FC<PreferencesModalProps> = ({
  preferences,
  onChange,
  onClose,
}) => {
  const { weights, defaultTolerance } = preferences;
  const total =
    weights.muscleEngagement +
    weights.hipFunction +
    weights.backAngle +
    weights.stability;

  const pct = (w: number) =>
    total > 0 ? Math.round((w / total) * 100) : 25;

  const updateWeight = (key: keyof typeof weights, value: number) => {
    onChange({
      ...preferences,
      weights: {
        ...weights,
        [key]: value,
      },
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Preferences">
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3>Measure Weights & Preferences</h3>
            <p className="muted-sm">
              Set how strongly each measure influences the composite score.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close preferences">
            <X size={20} />
          </button>
        </div>

        <div className="pref-list">
          <label className="slider-field">
            <div className="slider-label-row">
              <span>Muscle Engagement</span>
              <strong>
                {weights.muscleEngagement.toFixed(1)} ({pct(weights.muscleEngagement)}%)
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={weights.muscleEngagement}
              onChange={(e) => updateWeight('muscleEngagement', Number(e.target.value))}
              aria-label="Muscle Engagement weight"
            />
          </label>

          <label className="slider-field">
            <div className="slider-label-row">
              <span>Hip Function</span>
              <strong>
                {weights.hipFunction.toFixed(1)} ({pct(weights.hipFunction)}%)
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={weights.hipFunction}
              onChange={(e) => updateWeight('hipFunction', Number(e.target.value))}
              aria-label="Hip Function weight"
            />
          </label>

          <label className="slider-field">
            <div className="slider-label-row">
              <span>Back Angle</span>
              <strong>
                {weights.backAngle.toFixed(1)} ({pct(weights.backAngle)}%)
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={weights.backAngle}
              onChange={(e) => updateWeight('backAngle', Number(e.target.value))}
              aria-label="Back Angle weight"
            />
          </label>

          <label className="slider-field">
            <div className="slider-label-row">
              <span>Stability (Tilt)</span>
              <strong>
                {weights.stability.toFixed(1)} ({pct(weights.stability)}%)
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={weights.stability}
              onChange={(e) => updateWeight('stability', Number(e.target.value))}
              aria-label="Stability weight"
            />
          </label>

          <label className="slider-field">
            <div className="slider-label-row">
              <span>Default Stopping Tolerance</span>
              <strong>{defaultTolerance.toFixed(1)} mm</strong>
            </div>
            <input
              type="range"
              min={0.5}
              max={10}
              step={0.5}
              value={defaultTolerance}
              onChange={(e) =>
                onChange({ ...preferences, defaultTolerance: Number(e.target.value) })
              }
              aria-label="Default stopping tolerance"
            />
          </label>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              onChange({
                ...preferences,
                weights: {
                  muscleEngagement: 1,
                  hipFunction: 1,
                  backAngle: 1,
                  stability: 1,
                },
              })
            }
          >
            Reset Equal
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
