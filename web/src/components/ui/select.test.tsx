import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Select } from './select';

describe('Select', () => {
  it('is a native select that reports the chosen value', async () => {
    const onChange = vi.fn();
    render(
      <Select aria-label="Envelope" value="" onChange={(e) => onChange(e.target.value)}>
        <option value="">Pick one</option>
        <option value="food">Food</option>
      </Select>,
    );
    await userEvent.setup().selectOptions(screen.getByRole('combobox', { name: 'Envelope' }), 'food');
    expect(onChange).toHaveBeenCalledWith('food');
  });

  it('forwards its ref (react-hook-form register)', () => {
    const ref = createRef<HTMLSelectElement>();
    render(<Select ref={ref} aria-label="x"><option>a</option></Select>);
    expect(ref.current).toBeInstanceOf(HTMLSelectElement);
  });

  it('uses theme tokens, full width by default and lets a caller narrow it', () => {
    render(<Select aria-label="Type" className="w-auto"><option>a</option></Select>);
    const el = screen.getByRole('combobox');
    expect(el).toHaveClass('border-line-strong', 'bg-surface', 'text-fg', 'w-auto');
    expect(el).not.toHaveClass('w-full');
  });

  it('grows to the 44px touch minimum on a coarse pointer', () => {
    render(<Select aria-label="Type"><option>a</option></Select>);
    expect(screen.getByRole('combobox')).toHaveClass('pointer-coarse:h-11');
  });
});
