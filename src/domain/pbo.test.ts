import { describe, expect, it } from 'vitest';
import { fitPreferentialGP, selectNextChallenger, type PairwiseObservation } from './pbo';

describe('Preferential Bayesian Optimization (PBO)', () => {
  it('returns flat prior when there are no observations', () => {
    const post = fitPreferentialGP(40, 90, []);
    expect(post.mean.every((m) => m === 0)).toBe(true);
    expect(post.credibleLow).toBe(40);
    expect(post.credibleHigh).toBe(90);
  });

  it('scales posterior shift by confidence level', () => {
    const lowObs: PairwiseObservation[] = [
      { a: 55, b: 75, winner: 'B', strength: 1, confidence: 'low' },
    ];
    const highObs: PairwiseObservation[] = [
      { a: 55, b: 75, winner: 'B', strength: 1, confidence: 'high' },
    ];

    const postLow = fitPreferentialGP(40, 90, lowObs);
    const postHigh = fitPreferentialGP(40, 90, highObs);

    const maxLow = Math.max(...postLow.mean);
    const maxHigh = Math.max(...postHigh.mean);
    expect(maxHigh).toBeGreaterThan(maxLow);
  });

  it('recovers from an early noisy/wrong pick and converges near the true peak', () => {
    const peak = 64;
    const bell = (x: number) => Math.exp(-((x - peak) ** 2) / (2 * 10 ** 2));

    const observations: PairwiseObservation[] = [
      // Deliberate noisy mistake on iteration 1 with low confidence (says 55 > 70, even though 70 is closer to 64)
      { a: 55, b: 70, winner: 'A', strength: 1, confidence: 'low' },
    ];

    let incumbent = 55;
    for (let step = 0; step < 10; step++) {
      const post = fitPreferentialGP(40, 90, observations);
      const challenger = selectNextChallenger(post, incumbent, 1.5);
      const winner = bell(challenger) > bell(incumbent) ? 'B' : 'A';
      observations.push({
        a: incumbent,
        b: challenger,
        winner,
        strength: 1,
        confidence: 'high',
      });
      if (winner === 'B') {
        incumbent = challenger;
      }
    }

    const finalPost = fitPreferentialGP(40, 90, observations);
    expect(Math.abs(finalPost.bestValue - peak)).toBeLessThanOrEqual(3);
  });
});
