import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

describe('Saddle Fit optometrist flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('selects axes, compares A vs B, supports undo, and shows summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Deselect Tilt so only Height + Setback are active
    await user.click(screen.getByRole('button', { name: /^Tilt$/i }));
    expect(screen.queryByLabelText(/Min Tilt/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Min Height/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Min Setback/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Start$/i }));

    expect(screen.getByText('Saddle A')).toBeInTheDocument();
    expect(screen.getByText('Saddle B')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Unlock Tilt/i })).toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /Next Comparison/i });
    expect(nextBtn).toBeDisabled();

    // Pick B is better and advance
    await user.click(screen.getByRole('button', { name: /B is better/i }));
    expect(nextBtn).toBeEnabled();
    await user.click(nextBtn);

    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText(/Reused \(no tool change\)/i)).toBeInTheDocument();

    // Undo returns to #1
    await user.click(screen.getByRole('button', { name: /Undo last iteration/i }));
    expect(screen.getByText('#1')).toBeInTheDocument();

    // Pick About the same and finish
    await user.click(screen.getByRole('button', { name: /About the same/i }));
    await user.click(screen.getByRole('button', { name: /Next Comparison/i }));
    await user.click(screen.getByRole('button', { name: /Finish & Show Best/i }));

    expect(screen.getByText(/Recommended Saddle Position/i)).toBeInTheDocument();
    expect(screen.getByText(/Comparison History \(1\)/i)).toBeInTheDocument();
  });
});
