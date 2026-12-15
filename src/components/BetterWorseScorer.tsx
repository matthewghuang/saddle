import React from 'react';
import type { ConfidenceLevel } from '../domain/goldenSection';

export type BinaryChoice = 'A' | 'B' | 'tie';

interface BetterWorseScorerProps {
  metricLabel: string;
  labelA: string;
  labelB: string;
  overallChoice: BinaryChoice | null;
  cadenceChoice: BinaryChoice | null;
  confidence: ConfidenceLevel;
  onChangeOverall: (next: BinaryChoice) => void;
  onChangeCadence: (next: BinaryChoice) => void;
  onChangeConfidence: (next: ConfidenceLevel) => void;
  onSubmitIteration: () => void;
  onFinishEarly: () => void;
}

const CONFIDENCE_OPTIONS: Array<{ value: ConfidenceLevel; label: string }> = [
  { value: 'low', label: 'Unsure' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export function combineHeightChoices(
  overall: BinaryChoice | null,
  cadence: BinaryChoice | null,
): { winner: BinaryChoice; strength: number } | null {
  if (!overall && !cadence) return null;
  const toNum = (c: BinaryChoice | null) =>
    c === 'A' ? -1 : c === 'B' ? 1 : 0;
  const count = (overall ? 1 : 0) + (cadence ? 1 : 0);
  const sum = toNum(overall) + toNum(cadence);

  if (sum < 0) return { winner: 'A', strength: Math.abs(sum) / count };
  if (sum > 0) return { winner: 'B', strength: Math.abs(sum) / count };
  return { winner: 'tie', strength: 1 };
}

export const BetterWorseScorer: React.FC<BetterWorseScorerProps> = ({
  metricLabel,
  labelA,
  labelB,
  overallChoice,
  cadenceChoice,
  confidence,
  onChangeOverall,
  onChangeCadence,
  onChangeConfidence,
  onSubmitIteration,
  onFinishEarly,
}) => {
  const combined = combineHeightChoices(overallChoice, cadenceChoice);

  const statusText = !combined
    ? `Select overall feel and/or high cadence ability.`
    : combined.winner === 'A'
      ? `${metricLabel} A (${labelA}) leads${combined.strength < 1 ? ' (slight)' : ''}`
      : combined.winner === 'B'
        ? `${metricLabel} B (${labelB}) leads${combined.strength < 1 ? ' (slight)' : ''}`
        : 'Tie — both feel equal overall';

  return (
    <section className="card scorer-card">
      <div className="scorer-header">
        <h3>{metricLabel} Comparison</h3>
        <p className="muted-sm">
          Compare <strong>A ({labelA})</strong> and <strong>B ({labelB})</strong>.
        </p>
      </div>

      <div className="scorer-item">
        <strong>Overall Feel (Better or Worse)</strong>
        <div className="choice-grid" role="group" aria-label="Overall feel comparison">
          <button
            type="button"
            className={`choice-btn choice-a ${overallChoice === 'A' ? 'is-selected' : ''}`}
            aria-pressed={overallChoice === 'A'}
            onClick={() => onChangeOverall('A')}
          >
            <span className="choice-title">A Better</span>
            <span className="choice-sub">{labelA}</span>
          </button>

          <button
            type="button"
            className={`choice-btn choice-tie ${overallChoice === 'tie' ? 'is-selected' : ''}`}
            aria-pressed={overallChoice === 'tie'}
            onClick={() => onChangeOverall('tie')}
          >
            <span className="choice-title">Tie</span>
            <span className="choice-sub">Same feel</span>
          </button>

          <button
            type="button"
            className={`choice-btn choice-b ${overallChoice === 'B' ? 'is-selected' : ''}`}
            aria-pressed={overallChoice === 'B'}
            onClick={() => onChangeOverall('B')}
          >
            <span className="choice-title">B Better</span>
            <span className="choice-sub">{labelB}</span>
          </button>
        </div>
      </div>

      <div className="scorer-item">
        <strong>High Cadence Ability</strong>
        <p className="muted-xs">Smooth high-RPM spin without bouncing or hip rocking</p>
        <div className="choice-grid" role="group" aria-label="High cadence ability comparison">
          <button
            type="button"
            className={`choice-btn choice-a ${cadenceChoice === 'A' ? 'is-selected' : ''}`}
            aria-pressed={cadenceChoice === 'A'}
            onClick={() => onChangeCadence('A')}
          >
            <span className="choice-title">A Smoother</span>
            <span className="choice-sub">{labelA}</span>
          </button>

          <button
            type="button"
            className={`choice-btn choice-tie ${cadenceChoice === 'tie' ? 'is-selected' : ''}`}
            aria-pressed={cadenceChoice === 'tie'}
            onClick={() => onChangeCadence('tie')}
          >
            <span className="choice-title">Tie</span>
            <span className="choice-sub">Same spin</span>
          </button>

          <button
            type="button"
            className={`choice-btn choice-b ${cadenceChoice === 'B' ? 'is-selected' : ''}`}
            aria-pressed={cadenceChoice === 'B'}
            onClick={() => onChangeCadence('B')}
          >
            <span className="choice-title">B Smoother</span>
            <span className="choice-sub">{labelB}</span>
          </button>
        </div>
      </div>

      <div className="confidence-row">
        <span className="muted-xs">Confidence</span>
        <div className="confidence-pills" role="group" aria-label="Comparison confidence">
          {CONFIDENCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`conf-pill ${confidence === opt.value ? 'is-selected' : ''}`}
              aria-pressed={confidence === opt.value}
              onClick={() => onChangeConfidence(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="composite-banner" role="status">
        <span>Combined Selection</span>
        <strong>{statusText}</strong>
      </div>

      <div className="scorer-actions">
        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={!combined}
          onClick={onSubmitIteration}
        >
          Lock Choice & Next Iteration
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-full"
          onClick={onFinishEarly}
        >
          Finish & Show Best Estimate
        </button>
      </div>
    </section>
  );
};
