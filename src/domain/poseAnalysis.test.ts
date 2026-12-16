import { describe, expect, it } from 'vitest';
import {
  computeAlignedCropBox,
  computeBackAngle,
  computeJointAngle,
  median,
  type RiderLandmarks,
} from './poseAnalysis';

describe('poseAnalysis geometry', () => {
  it('computes joint angles accurately', () => {
    // 90 degrees
    expect(
      computeJointAngle({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 }),
    ).toBeCloseTo(90, 4);
    // 180 degrees (straight leg)
    expect(
      computeJointAngle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }),
    ).toBeCloseTo(180, 4);
  });

  it('computes back angle relative to horizontal regardless of rider facing direction', () => {
    expect(computeBackAngle({ x: 0.6, y: 0.3 }, { x: 0.4, y: 0.5 })).toBeCloseTo(45, 4);
    expect(computeBackAngle({ x: 0.2, y: 0.3 }, { x: 0.4, y: 0.5 })).toBeCloseTo(45, 4);
    expect(computeBackAngle({ x: 0.6, y: 0.5 }, { x: 0.4, y: 0.5 })).toBeCloseTo(0, 4);
  });

  it('computes scale-invariant aligned crop box centered on rider torso/hip', () => {
    const lmNear: RiderLandmarks = {
      shoulder: { x: 0.6, y: 0.3 },
      hip: { x: 0.4, y: 0.5 },
      knee: { x: 0.5, y: 0.7 },
      ankle: { x: 0.45, y: 0.9 },
      side: 'right',
    };
    const lmFar: RiderLandmarks = {
      shoulder: { x: 0.55, y: 0.4 },
      hip: { x: 0.45, y: 0.5 },
      knee: { x: 0.5, y: 0.6 },
      ankle: { x: 0.48, y: 0.7 },
      side: 'right',
    };

    const boxNear = computeAlignedCropBox(lmNear, 1000, 1000);
    const boxFar = computeAlignedCropBox(lmFar, 1000, 1000);
    // Farther rider has half the torso length -> half the crop box width
    expect(boxNear.sw / boxFar.sw).toBeCloseTo(2, 3);
  });

  it('computes median of odd and even arrays', () => {
    expect(median([10, 2, 8])).toBe(8);
    expect(median([10, 2, 8, 4])).toBe(6);
  });
});
