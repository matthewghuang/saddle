import { describe, expect, it } from 'vitest';
import { createSaddle3DSession } from './saddle3dSession';
import type { SaddleBounds3D } from './pbo3d';

const BOUNDS: SaddleBounds3D = {
  height: [700, 760],
  setback: [40, 90],
  tilt: [-3, 2],
};

describe('createSaddle3DSession', () => {
  it('sets point A to the provided starting position and picks a distinct point B within bounds', () => {
    const startPoint = { height: 735, setback: 65, tilt: -1 };
    const session = createSaddle3DSession(
      BOUNDS,
      { height: false, setback: false, tilt: false },
      startPoint,
    );

    expect(session.iteration).toBe(1);
    expect(session.pointA.coords).toEqual(startPoint);
    expect(session.pointB.coords).not.toEqual(startPoint);

    expect(session.pointB.coords.height).toBeGreaterThanOrEqual(BOUNDS.height[0]);
    expect(session.pointB.coords.height).toBeLessThanOrEqual(BOUNDS.height[1]);
    expect(session.pointB.coords.setback).toBeGreaterThanOrEqual(BOUNDS.setback[0]);
    expect(session.pointB.coords.setback).toBeLessThanOrEqual(BOUNDS.setback[1]);
    expect(session.pointB.coords.tilt).toBeGreaterThanOrEqual(BOUNDS.tilt[0]);
    expect(session.pointB.coords.tilt).toBeLessThanOrEqual(BOUNDS.tilt[1]);
  });

  it('supports partial starting positions and keeps locked axes fixed', () => {
    const session = createSaddle3DSession(
      BOUNDS,
      { height: false, setback: false, tilt: true },
      { height: 720, tilt: -0.5 },
    );

    expect(session.pointA.coords.height).toBe(720);
    expect(session.pointA.coords.tilt).toBe(-0.5);
    expect(session.pointB.coords.tilt).toBe(-0.5);
    expect(session.pointB.coords.height).not.toBe(720);
  });

  it('throws when an active axis starting position is outside its bounds', () => {
    expect(() =>
      createSaddle3DSession(
        BOUNDS,
        { height: false, setback: false, tilt: false },
        { height: 800 },
      ),
    ).toThrow(/within/i);
  });
});
