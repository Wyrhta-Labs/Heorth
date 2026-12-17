import { describe, it, expect, vi } from 'vitest';
import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckboxRow } from './checkbox-row';

describe('CheckboxRow', () => {
  it('labels the checkbox so clicking the label toggles it', async () => {
    const onChange = vi.fn();
    render(<CheckboxRow label="Include contents" onChange={(e) => onChange(e.target.checked)} />);
    await userEvent.setup().click(screen.getByText('Include contents'));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole('checkbox', { name: 'Include contents' })).toBeChecked();
  });

  it('renders the optional description', () => {
    render(<CheckboxRow label="Show retired" description="Assets you no longer have" />);
    expect(screen.getByText('Assets you no longer have')).toBeInTheDocument();
  });

  it('can render a radio row', () => {
    render(<CheckboxRow type="radio" name="target" label="Default list" />);
    expect(screen.getByRole('radio', { name: 'Default list' })).toBeInTheDocument();
  });

  it('forwards its ref to the input (react-hook-form register)', () => {
    const ref = createRef<HTMLInputElement>();
    render(<CheckboxRow ref={ref} label="All day" />);
    expect(ref.current).toBe(screen.getByRole('checkbox'));
  });

  it('is a 44px row on a touch screen', () => {
    render(<CheckboxRow label="All day" />);
    expect(screen.getByText('All day').closest('label')).toHaveClass('pointer-coarse:min-h-11');
  });

  it('passes disabled to the input', () => {
    render(<CheckboxRow label="Locked" disabled />);
    expect(screen.getByRole('checkbox', { name: 'Locked' })).toBeDisabled();
  });
});
