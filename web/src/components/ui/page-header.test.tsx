import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PageHeader } from './page-header';

describe('PageHeader', () => {
  it('renders the title as the single h1', () => {
    render(<PageHeader title="Tasks" />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tasks');
  });

  it('renders the subtitle, actions and back slot when given', () => {
    render(
      <PageHeader
        title="Weorc"
        subtitle="Routines that keep the house running"
        back={<a href="/">Back</a>}
        actions={<button type="button">New routine</button>}
      />,
    );
    expect(screen.getByText('Routines that keep the house running')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New routine' })).toBeInTheDocument();
  });

  it('renders no subtitle or actions wrapper when omitted', () => {
    const { container } = render(<PageHeader title="Library" />);
    expect(container.querySelectorAll('p')).toHaveLength(0);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('PageHeader visuallyHidden', () => {
  it('keeps the h1 for assistive technology but hides it and drops the slots', () => {
    render(<PageHeader visuallyHidden title="Calendar" actions={<button type="button">New</button>} />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Calendar' });
    expect(h1).toHaveClass('sr-only');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
