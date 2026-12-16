import React from 'react';
import type { ComparisonWinner } from '../domain/pbo3d';

interface OptometristPickerProps {
  labelA: string;
  labelB: string;
  choice: ComparisonWinner | null;
  onChangeChoice: (next: ComparisonWinner) => void;
  onSubmitIteration: () => void;
  onFinishEarly: () => void;
}

export const OptometristPicker: React.FC<OptometristPickerProps> = ({
  labelA,
  labelB,
  choice,
  onChangeChoice,
  onSubmitIteration,
  onFinishEarly,
}) => {
  const statusText =
    choice === 'A'
      ? `Saddle A (${labelA}) is better`
      : choice === 'B'
        ? `Saddle B (${labelB}) is better`
        : choice === 'tie'
          ? 'About the same'
          : 'Which saddle position feels better?';

  return (
    <section className="card scorer-card">
      <div className="scorer-header">
        <h3>Which Feels Better?</h3>
        <p className="muted-sm">
          Compare <strong>A</strong> and <strong>B</strong>, then pick one.
        </p>
      </div>

      <div className="choice-grid" role="group" aria-label="Saddle A vs B comparison">
        <button
          type="button"
          className={`choice-btn choice-a ${choice === 'A' ? 'is-selected' : ''}`}
          aria-pressed={choice === 'A'}
          onClick={() => onChangeChoice('A')}
        >
          <span className="choice-title">A is better</span>
          <span className="choice-sub">{labelA}</span>
        </button>

        <button
          type="button"
          className={`choice-btn choice-tie ${choice === 'tie' ? 'is-selected' : ''}`}
          aria-pressed={choice === 'tie'}
          onClick={() => onChangeChoice('tie')}
        >
          <span className="choice-title">About the same</span>
          <span className="choice-sub">Unsure / tie</span>
        </button>

        <button
          type="button"
          className={`choice-btn choice-b ${choice === 'B' ? 'is-selected' : ''}`}
          aria-pressed={choice === 'B'}
          onClick={() => onChangeChoice('B')}
        >
          <span className="choice-title">B is better</span>
          <span className="choice-sub">{labelB}</span>
        </button>
      </div>

      <div className="composite-banner" role="status">
        <span>Selection</span>
        <strong>{statusText}</strong>
      </div>

      <div className="scorer-actions">
        <button
          type="button"
          className="btn btn-primary btn-full"
          disabled={choice === null}
          onClick={onSubmitIteration}
        >
          Next Comparison
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-full"
          onClick={onFinishEarly}
        >
          Finish & Show Best
        </button>
      </div>
    </section>
  );
};
