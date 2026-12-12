import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FilterBar } from './filter-bar';

describe('FilterBar', () => {
  it('renders search, filters, chips, count and reset in that order in one wrapping row', () => {
    render(
      <FilterBar
        search={<input aria-label="Search" />}
        chips={[{ id: 'c', label: 'Serving: Garage', onClear: () => {} }]}
        count="3 assets"
        onReset={() => {}}
      >
        <select aria-label="Status" />
      </FilterBar>,
    );
    const bar = screen.getByTestId('filter-bar');
    expect(bar).toHaveClass('flex', 'flex-wrap');
    const order = [
      screen.getByRole('textbox', { name: 'Search' }),
      screen.getByRole('combobox', { name: 'Status' }),
      screen.getByRole('button', { name: /Serving: Garage/ }),
      screen.getByText('3 assets'),
      screen.getByRole('button', { name: 'Reset' }),
    ];
    for (let i = 1; i < order.length; i++) {
      // DOCUMENT_POSITION_FOLLOWING: each element comes after the previous one.
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('clears a filter through its chip', async () => {
    const onClear = vi.fn();
    render(<FilterBar chips={[{ id: 'c', label: 'Serving: Garage', onClear }]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Serving: Garage/ }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('keeps the clear mark out of the chip’s accessible name', () => {
    render(<FilterBar chips={[{ id: 'c', label: 'Serving: Garage', onClear: () => {} }]} />);
    expect(screen.getByRole('button', { name: 'Serving: Garage' })).toBeInTheDocument();
  });

  it('renders no count, reset or chips unless supplied', () => {
    render(<FilterBar><select aria-label="Status" /></FilterBar>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('calls onReset, and not while disabled', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const { rerender } = render(<FilterBar onReset={onReset} />);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
    rerender(<FilterBar onReset={onReset} resetDisabled />);
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });
});
