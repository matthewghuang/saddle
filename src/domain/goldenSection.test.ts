import { describe, expect, it } from 'vitest';
import {
  advanceSearch,
  advanceSearchByWinner,
  computeCompositeScore,
  createSearchSession,
  getBestEstimate,
  undoLastIteration,
  type MeasureScores,
  type MeasureWeights,
} from './goldenSection';

const EQUAL_WEIGHTS: MeasureWeights = {
  muscleEngagement: 1,
  hipFunction: 1,
  backAngle: 1,
  stability: 1,
};

describe('search session domain (PBO)', () => {
  it('initializes two interior points with golden ratio spacing', () => {
    const session = createSearchSession({
      low: 40,
      high: 90,
      tolerance: 2,
    });

    expect(session.mode).toBe('setback');
    expect(session.low).toBe(40);
    expect(session.high).toBe(90);
    expect(session.iteration).toBe(1);
    expect(session.converged).toBe(false);
    expect(session.pointA.value).toBeGreaterThan(40);
    expect(session.pointB.value).toBeLessThan(90);
    expect(session.pointA.value).toBeLessThan(session.pointB.value);
    expect(session.pointA.reused).toBe(false);
    expect(session.pointB.reused).toBe(false);
    expect(session.pointA.value - 40).toBeCloseTo(90 - session.pointB.value, 5);
  });

  it('rejects invalid range or tolerance', () => {
    expect(() => createSearchSession({ low: 80, high: 40, tolerance: 2 })).toThrow();
    expect(() => createSearchSession({ low: 40, high: 40, tolerance: 2 })).toThrow();
    expect(() => createSearchSession({ low: 40, high: 90, tolerance: 0 })).toThrow();
  });

  it('computes weighted composite score across all 4 measures including stability', () => {
    const scores: MeasureScores = {
      muscleEngagement: -4,
      hipFunction: 2,
      backAngle: 4,
      stability: 2,
    };

    // Equal weights: (-4 + 2 + 4 + 2) / 4 = 1
    expect(computeCompositeScore(scores, EQUAL_WEIGHTS)).toBeCloseTo(1, 5);
    expect(
      computeCompositeScore(scores, {
        muscleEngagement: 5,
        hipFunction: 1,
        backAngle: 0,
        stability: 0,
      }),
    ).toBeCloseTo(-3, 5);
    expect(
      computeCompositeScore(scores, {
        muscleEngagement: 0,
        hipFunction: 0,
        backAngle: 0,
        stability: 0,
      }),
    ).toBeCloseTo(1, 5);
  });

  it('reuses the winning point and orders A < B on the next iteration', () => {
    const s1 = createSearchSession({ low: 40, high: 90, tolerance: 2 });
    const s2 = advanceSearch(
      s1,
      { muscleEngagement: -3, hipFunction: -2, backAngle: -1, stability: -2 },
      EQUAL_WEIGHTS,
      'high',
    );

    expect(s2.iteration).toBe(2);
    expect(s2.pointA.value).toBeLessThan(s2.pointB.value);
    const reused = [s2.pointA, s2.pointB].find((p) => p.reused);
    expect(reused?.id).toBe(s1.pointA.id);
    expect(s2.history).toHaveLength(1);
    expect(s2.history[0].winner).toBe('A');
    expect(s2.history[0].confidence).toBe('high');
  });

  it('restores the previous iteration cleanly on undo', () => {
    const s1 = createSearchSession({ low: 40, high: 90, tolerance: 2 });
    const s2 = advanceSearchByWinner(s1, 'B', undefined, 'low');
    const undone = undoLastIteration(s2);

    expect(undone.iteration).toBe(1);
    expect(undone.history).toHaveLength(0);
    expect(undone.pointA.id).toBe(s1.pointA.id);
    expect(undone.pointB.id).toBe(s1.pointB.id);
  });

  it('converges near the peak of a bell curve', () => {
    const peak = 63.5;
    const bell = (x: number) => Math.exp(-((x - peak) ** 2) / (2 * 10 ** 2));

    let session = createSearchSession({ low: 40, high: 90, tolerance: 1.5 });
    for (let steps = 0; steps < 10; steps++) {
      const diff = bell(session.pointB.value) - bell(session.pointA.value);
      const scaled = Math.max(-5, Math.min(5, diff * 10));
      session = advanceSearch(
        session,
        {
          muscleEngagement: scaled,
          hipFunction: scaled,
          backAngle: scaled,
          stability: scaled,
        },
        EQUAL_WEIGHTS,
        'high',
      );
    }

    const estimate = getBestEstimate(session);
    expect(Math.abs(estimate.midpoint - peak)).toBeLessThanOrEqual(3);
  });

  it('supports saddle height mode with direct better/worse winner selection', () => {
    const s1 = createSearchSession({
      mode: 'height',
      low: 700,
      high: 760,
      tolerance: 2,
    });

    expect(s1.mode).toBe('height');
    const s2 = advanceSearchByWinner(s1, 'B', undefined, 'medium', 0.5);
    expect(s2.iteration).toBe(2);
    expect(s2.history[0].winner).toBe('B');
    expect(s2.history[0].confidence).toBe('medium');
    expect(s2.history[0].strength).toBe(0.5);
    expect(s2.history[0].compositeScore).toBeNull();
    const reused = [s2.pointA, s2.pointB].find((p) => p.reused);
    expect(reused?.id).toBe(s1.pointB.id);
  });
});
