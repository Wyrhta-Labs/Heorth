import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EntityList, ListRow } from './entity-list';

interface Item { id: string; name: string }
const ITEMS: Item[] = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Bravo' }];

describe('ListRow', () => {
  it('renders the four slots in order inside one list item', () => {
    render(
      <ul>
        <ListRow
          leading={<input type="checkbox" aria-label="Done" />}
          primary="Water plants"
          secondary="Tomorrow"
          trailing={<span>Garden</span>}
        />
      </ul>,
    );
    const li = screen.getByRole('listitem');
    expect(li.textContent).toBe('Water plantsTomorrowGarden');
    expect(within(li).getByRole('checkbox', { name: 'Done' })).toBeInTheDocument();
    expect(li).toHaveClass('pointer-coarse:min-h-11');
    // A plain row has no button.
    expect(within(li).queryByRole('button')).toBeNull();
  });

  it('makes the body a real button that the keyboard reaches and activates; the <li> has no handler', async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <ul>
        <ListRow primary="Manual" secondary="Viessmann" onClick={onClick} trailing={<button type="button">Other</button>} />
      </ul>,
    );
    const body = screen.getByRole('button', { name: /Manual/ });
    expect(body).toHaveAttribute('type', 'button');
    expect(body.tagName).toBe('BUTTON');
    expect(body).toHaveTextContent('ManualViessmann');
    // Trailing controls sit outside the row button (no nested buttons).
    expect(within(body).queryByRole('button', { name: 'Other' })).toBeNull();

    await user.tab();
    expect(body).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);

    // Clicking a trailing control does not activate the row.
    await user.click(screen.getByRole('button', { name: 'Other' }));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('passes data attributes and merges row classes', () => {
    render(<ul><ListRow primary="X" data-highlight="true" className="border-tan bg-card" /></ul>);
    const li = screen.getByRole('listitem');
    expect(li).toHaveAttribute('data-highlight', 'true');
    expect(li).toHaveClass('border-tan', 'bg-card');
    expect(li).not.toHaveClass('border-line', 'bg-surface');
  });

  it('wrap: the body keeps its intrinsic width, stays within the row and breaks long tokens', () => {
    render(<ul><ListRow wrap primary="averyveryverylongunbreakablepayee" trailing={<span>€1,234.56</span>} /></ul>);
    const li = screen.getByRole('listitem');
    expect(li).toHaveClass('flex-wrap');
    const body = li.querySelector('[data-slot="list-row-body"]')!;
    expect(body).toHaveClass('flex-auto', 'max-w-full', 'min-w-0', 'wrap-anywhere');
    expect(body).not.toHaveClass('flex-1');
  });

  it('without wrap the body shrinks next to the trailing content', () => {
    render(<ul><ListRow primary="Title" trailing={<span>x</span>} /></ul>);
    const body = screen.getByRole('listitem').querySelector('[data-slot="list-row-body"]')!;
    expect(body).toHaveClass('flex-1', 'min-w-0');
    expect(body).not.toHaveClass('wrap-anywhere');
  });

  it('renders children full width under the main line', () => {
    render(<ul><ListRow primary="Payee"><form aria-label="Book" /></ListRow></ul>);
    const form = screen.getByRole('form', { name: 'Book' });
    expect(form.parentElement).toHaveClass('basis-full');
  });
});

describe('EntityList', () => {
  const renderList = (props: Partial<React.ComponentProps<typeof EntityList<Item>>> = {}) => render(
    <EntityList<Item>
      items={ITEMS}
      getKey={(i) => i.id}
      renderItem={(i) => <ListRow primary={i.name} />}
      {...props}
    />,
  );

  it('renders the items in order in a zebra list by default', () => {
    renderList({ 'aria-label': 'Things' });
    const list = screen.getByRole('list', { name: 'Things' });
    // Explicit role: Preflight's list-style: none makes Safari/VoiceOver drop it.
    expect(list.tagName).toBe('UL');
    expect(list).toHaveAttribute('role', 'list');
    expect(list).toHaveClass('zebra');
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Alpha', 'Bravo']);
  });

  it('can turn the zebra ground off and take list classes', () => {
    renderList({ zebra: false, className: 'space-y-2' });
    const list = screen.getByRole('list');
    expect(list).not.toHaveClass('zebra');
    expect(list).toHaveClass('space-y-2');
    expect(list).not.toHaveClass('space-y-1');
  });

  it('renders the shared empty state when there are no items', () => {
    const { container } = renderList({ items: [], empty: { title: 'Nothing due', compact: true } });
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getByText('Nothing due')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="empty-state"]')).not.toBeNull();
  });

  it('renders nothing when empty without an empty state (the page owns it)', () => {
    const { container } = renderList({ items: [] });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the list skeleton while loading', () => {
    renderList({ loading: true, loadingRows: 2 });
    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('data-variant', 'list');
    expect(status.querySelectorAll('[data-skeleton-row]')).toHaveLength(2);
    expect(screen.queryByText('Alpha')).toBeNull();
  });
});
