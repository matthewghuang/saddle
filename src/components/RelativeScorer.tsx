import React from 'react';
import {
  computeCompositeScore,
  type ConfidenceLevel,
  type MeasureScores,
  type MeasureWeights,
} from '../domain/goldenSection';

interface RelativeScorerProps {
  labelA: string;
  labelB: string;
  scores: MeasureScores;
  weights: MeasureWeights;
  confidence: ConfidenceLevel;
  onChangeScores: (next: MeasureScores) => void;
  onChangeConfidence: (next: ConfidenceLevel) => void;
  onSubmitIteration: () => void;
  onFinishEarly: () => void;
}

const MEASURES: Array<{
  key: keyof MeasureScores;
  title: string;
  hint: string;
}> = [
  {
    key: 'muscleEngagement',
    title: 'Muscle Engagement',
    hint: 'Glute/hamstring/quad balance under load',
  },
  {
    key: 'hipFunction',
    title: 'Hip Function',
    hint: 'Smooth pedal stroke, no hip pinching',
  },
  {
    key: 'backAngle',
    title: 'Back Angle',
    hint: 'Torso angle vs fixed horizontal line',
  },
  {
    key: 'stability',
    title: 'Stability',
    hint: 'Pelvis planted on saddle, no sliding forward/back (tilt)',
  },
];

const CONFIDENCE_OPTIONS: Array<{ value: ConfidenceLevel; label: string }> = [
  { value: 'low', label: 'Unsure' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

function formatRelative(val: number): string {
  if (val === 0) return 'Tie (0)';
  return val < 0 ? `A +${Math.abs(val).toFixed(1)}` : `B +${val.toFixed(1)}`;
}

export const RelativeScorer: React.FC<RelativeScorerProps> = ({
  labelA,
  labelB,
  scores,
  weights,
  confidence,
  onChangeScores,
  onChangeConfidence,
  onSubmitIteration,
  onFinishEarly,
}) => {
  const composite = computeCompositeScore(scores, weights);
  const totalWeight =
    weights.muscleEngagement +
    weights.hipFunction +
    weights.backAngle +
    weights.stability;
  const pct = (w: number) =>
    totalWeight > 0 ? Math.round((w / totalWeight) * 100) : 25;

  const winnerText =
    composite < 0
      ? `Position A (${labelA}) leads by ${Math.abs(composite).toFixed(2)}`
      : composite > 0
        ? `Position B (${labelB}) leads by ${composite.toFixed(2)}`
        : 'Tie — both feel equal';

  return (
    <section className="card scorer-card">
      <div className="scorer-header">
        <h3>Relative Comparison</h3>
        <p className="muted-sm">
          Slide left for <strong>A ({labelA})</strong>, right for{' '}
          <strong>B ({labelB})</strong>.
        </p>
      </div>

      <div className="scorer-list">
        {MEASURES.map(({ key, title, hint }) => (
          <div key={key} className="scorer-item">
            <div className="slider-label-row">
              <div>
                <strong>{title}</strong>
                <span className="weight-tag">{pct(weights[key])}% wt</span>
              </div>
              <span className="score-badge">{formatRelative(scores[key])}</span>
            </div>
            <p className="muted-xs">{hint}</p>
            <div className="relative-slider-row">
              <span className="end-tag tag-a">A</span>
              <input
                type="range"
                min={-5}
                max={5}
                step={0.5}
                value={scores[key]}
                onChange={(e) =>
                  onChangeScores({
                    ...scores,
                    [key]: Number(e.target.value),
                  })
                }
                aria-label={`${title} relative score`}
              />
              <span className="end-tag tag-b">B</span>
            </div>
          </div>
        ))}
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
        <span>Weighted Result</span>
        <strong>{winnerText}</strong>
      </div>

      <div className="scorer-actions">
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onSubmitIteration}
        >
          Lock Score & Next Iteration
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
