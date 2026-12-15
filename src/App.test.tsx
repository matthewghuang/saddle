import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

describe('Setback Bisect App flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('runs a PBO setback iteration with stability measure, weights, undo, and summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    const minInput = screen.getByLabelText(/Min Setback/i);
    const maxInput = screen.getByLabelText(/Max Setback/i);
    await user.clear(minInput);
    await user.type(minInput, '50');
    await user.clear(maxInput);
    await user.type(maxInput, '80');

    await user.click(screen.getByRole('button', { name: /Start Bisecting/i }));

    expect(screen.getByText('#1')).toBeInTheDocument();
    expect(screen.getByText('Setback A')).toBeInTheDocument();
    expect(screen.getByText('Setback B')).toBeInTheDocument();
    expect(screen.getByLabelText(/Stability relative score/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open preferences/i }));
    const stabilityWeight = screen.getByLabelText(/Stability weight/i);
    fireEvent.change(stabilityWeight, { target: { value: '7' } });
    await user.click(screen.getByRole('button', { name: /Done/i }));
    expect(screen.getByText('70% wt')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Stability relative score/i), {
      target: { value: '4' },
    });
    await user.click(screen.getByRole('button', { name: 'Unsure' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Position B.*leads/i);

    await user.click(
      screen.getByRole('button', { name: /Lock Score & Next Iteration/i }),
    );

    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText(/Reused \(no tool change\)/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo last iteration/i }));
    expect(screen.getByText('#1')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Stability relative score/i), {
      target: { value: '4' },
    });
    await user.click(
      screen.getByRole('button', { name: /Lock Score & Next Iteration/i }),
    );
    await user.click(
      screen.getByRole('button', { name: /Finish & Show Best Estimate/i }),
    );
    expect(screen.getByText(/Recommended Saddle Setback/i)).toBeInTheDocument();
    expect(screen.getByText(/Iteration History \(1\)/i)).toBeInTheDocument();
  });

  it('runs saddle height mode with overall feel and high cadence ability', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /^Height$/i }));
    await user.click(screen.getByRole('button', { name: /Start Bisecting/i }));

    expect(screen.getByText('Height A')).toBeInTheDocument();
    expect(screen.getByText('Height B')).toBeInTheDocument();
    expect(screen.getByText(/Overall Feel \(Better or Worse\)/i)).toBeInTheDocument();
    expect(screen.getByText('High Cadence Ability')).toBeInTheDocument();

    const lockBtn = screen.getByRole('button', {
      name: /Lock Choice & Next Iteration/i,
    });
    expect(lockBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /A Better/i }));
    await user.click(screen.getByRole('button', { name: /A Smoother/i }));
    expect(lockBtn).toBeEnabled();
    await user.click(lockBtn);

    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText(/Reused \(no tool change\)/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Finish & Show Best Estimate/i }),
    );
    expect(screen.getByText(/Recommended Saddle Height/i)).toBeInTheDocument();
    expect(screen.getByText(/Winner: A/i)).toBeInTheDocument();
  });

  it('runs joint 3D saddle mode with custom dimension selection, locking, and summary', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('tab', { name: /3D Saddle/i }));
    // Deselect Setback so only Height + Tilt are active
    await user.click(screen.getByRole('button', { name: /^Setback$/i }));
    expect(screen.queryByLabelText(/Min Setback/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Min Height/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Min Tilt/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Bisecting/i }));

    expect(screen.getByText('Saddle A')).toBeInTheDocument();
    expect(screen.getByText('Saddle B')).toBeInTheDocument();
    // Setback starts locked because it was deselected
    expect(screen.getByRole('button', { name: /Unlock Setback/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lock Tilt/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Stability relative score/i), {
      target: { value: '3' },
    });
    await user.click(
      screen.getByRole('button', { name: /Lock Score & Next Iteration/i }),
    );
    expect(screen.getByText('#2')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Finish & Show Best Estimate/i }),
    );
    expect(screen.getByText(/Recommended 3D Saddle Position/i)).toBeInTheDocument();
  });
});
