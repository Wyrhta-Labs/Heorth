import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Skeleton } from './skeleton';

describe('Skeleton', () => {
  it('marks the region busy with an accessible label', () => {
    render(<Skeleton variant="list" />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(region).toHaveAccessibleName('Loading…');
  });

  it('accepts a caller-supplied label', () => {
    render(<Skeleton variant="cards" label="Loading assets" />);
    expect(screen.getByRole('status', { name: 'Loading assets' })).toBeInTheDocument();
  });

  it.each(['table', 'list', 'cards'] as const)('draws the requested number of %s rows', (variant) => {
    const { container } = render(<Skeleton variant={variant} rows={5} />);
    expect(container.querySelectorAll('[data-skeleton-row]')).toHaveLength(5);
  });

  it('draws one block per column in the table variant', () => {
    const { container } = render(<Skeleton variant="table" rows={1} columns={3} />);
    expect(container.querySelector('[data-skeleton-row]')!.children).toHaveLength(3);
  });

  it('keeps table and list rows at the 44px touch height', () => {
    const { container } = render(<Skeleton variant="table" rows={1} />);
    expect(container.querySelector('[data-skeleton-row]')).toHaveClass('min-h-11');
  });
});
