import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SummaryGraph } from './SummaryGraph';
import { advanceSaddle3D, createSaddle3DSession } from '../domain/saddle3dSession';
import type { SaddleBounds3D } from '../domain/pbo3d';

const BOUNDS: SaddleBounds3D = {
  height: [700, 760],
  setback: [40, 90],
  tilt: [-3, 2],
};

describe('SummaryGraph', () => {
  it('renders a 1D preference graph when 1 axis is active', () => {
    const base = createSaddle3DSession(BOUNDS, {
      height: false,
      setback: true,
      tilt: true,
    });
    const session = advanceSaddle3D(base, 'B');

    render(<SummaryGraph session={session} />);

    expect(
      screen.getByRole('img', { name: /1D saddle preference graph/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Height \(mm\)/i)).toBeInTheDocument();
  });

  it('renders a 2D preference graph when 2 axes are active', () => {
    const base = createSaddle3DSession(BOUNDS, {
      height: false,
      setback: false,
      tilt: true,
    });
    const session = advanceSaddle3D(base, 'A');

    render(<SummaryGraph session={session} />);

    expect(
      screen.getByRole('img', { name: /2D saddle preference graph/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Height \(mm\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Setback \(mm\)/i)).toBeInTheDocument();
  });

  it('renders a 3D preference graph when 3 axes are active', () => {
    const base = createSaddle3DSession(BOUNDS, {
      height: false,
      setback: false,
      tilt: false,
    });
    const session = advanceSaddle3D(base, 'B');

    render(<SummaryGraph session={session} />);

    expect(
      screen.getByRole('img', { name: /3D saddle preference graph/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Height/i)).toBeInTheDocument();
    expect(screen.getByText(/Setback/i)).toBeInTheDocument();
    expect(screen.getByText(/Tilt/i)).toBeInTheDocument();
  });
});
