import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Inbox } from 'lucide-react';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('renders the title and hint', () => {
    render(<EmptyState title="No open tasks" hint="Add one above." />);
    expect(screen.getByText('No open tasks')).toBeInTheDocument();
    expect(screen.getByText('Add one above.')).toBeInTheDocument();
  });

  it('renders a decorative icon hidden from assistive technology', () => {
    const { container } = render(<EmptyState title="Inbox empty" icon={Inbox} />);
    const svg = container.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden');
  });

  it('renders an optional action that stays operable', async () => {
    const onClick = vi.fn();
    render(<EmptyState title="No assets" action={<button type="button" onClick={onClick}>Add asset</button>} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Add asset' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('compact variant is left-aligned without the dashed frame', () => {
    const { container } = render(<EmptyState title="Nothing due" compact />);
    const root = container.firstElementChild!;
    expect(root).toHaveClass('items-start');
    expect(root).not.toHaveClass('border-dashed');
  });
});

describe('EmptyState titleClassName', () => {
  it('lets a display card style the title line', () => {
    render(<EmptyState compact title="Nothing planned yet" titleClassName="font-serif text-2xl" />);
    expect(screen.getByText('Nothing planned yet')).toHaveClass('font-serif', 'text-2xl');
  });
});
