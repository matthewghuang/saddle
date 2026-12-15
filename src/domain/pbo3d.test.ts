import { describe, expect, it } from 'vitest';
import {
  fitPreferentialGP3D,
  selectNextChallenger3D,
  type Observation3D,
  type SaddleBounds3D,
  type SaddlePoint3D,
} from './pbo3d';

const BOUNDS: SaddleBounds3D = {
  height: [700, 760],
  setback: [40, 90],
  tilt: [-3, 2],
};

describe('3D Preferential Bayesian Optimization (pbo3d)', () => {
  it('keeps locked axes fixed when selecting the next challenger', () => {
    const incumbent: SaddlePoint3D = { height: 730, setback: 65, tilt: -1 };
    const obs: Observation3D[] = [
      {
        a: { height: 720, setback: 60, tilt: -1.5 },
        b: incumbent,
        winner: 'B',
        strength: 1,
        confidence: 'high',
      },
    ];

    const model = fitPreferentialGP3D(BOUNDS, obs);
    const next = selectNextChallenger3D(model, incumbent, {
      height: false,
      setback: false,
      tilt: true,
    });

    expect(next.tilt).toBe(incumbent.tilt);
    expect(
      next.height !== incumbent.height || next.setback !== incumbent.setback,
    ).toBe(true);
  });

  it('converges toward the peak of a 3D utility surface', () => {
    const target: SaddlePoint3D = { height: 735, setback: 62, tilt: -1 };
    const utility = (p: SaddlePoint3D) => {
      const dh = (p.height - target.height) / 15;
      const ds = (p.setback - target.setback) / 12;
      const dt = (p.tilt - target.tilt) / 1.5;
      return Math.exp(-0.5 * (dh * dh + ds * ds + dt * dt));
    };

    const obs: Observation3D[] = [];
    let incumbent: SaddlePoint3D = { height: 723, setback: 59, tilt: -1 };
    let challenger: SaddlePoint3D = { height: 737, setback: 71, tilt: 0 };

    for (let step = 0; step < 12; step++) {
      const winner = utility(challenger) > utility(incumbent) ? 'B' : 'A';
      obs.push({
        a: incumbent,
        b: challenger,
        winner,
        strength: 1,
        confidence: 'high',
      });
      if (winner === 'B') incumbent = challenger;
      const model = fitPreferentialGP3D(BOUNDS, obs);
      challenger = selectNextChallenger3D(model, incumbent, {
        height: false,
        setback: false,
        tilt: false,
      });
    }

    const finalModel = fitPreferentialGP3D(BOUNDS, obs);
    expect(Math.abs(finalModel.bestPoint.height - target.height)).toBeLessThanOrEqual(12);
    expect(Math.abs(finalModel.bestPoint.setback - target.setback)).toBeLessThanOrEqual(10);
    expect(Math.abs(finalModel.bestPoint.tilt - target.tilt)).toBeLessThanOrEqual(1.5);
  });
});
