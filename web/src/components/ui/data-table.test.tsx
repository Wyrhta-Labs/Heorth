import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DataTable, nextSort, type Column, type SortState } from './data-table';
import { EmptyState } from './empty-state';

interface Row { id: string; name: string; amount: number }
const rows: Row[] = [
  { id: 'a', name: 'Bread', amount: 3 },
  { id: 'b', name: 'Apples', amount: 12 },
];
const columns: Column<Row>[] = [
  { id: 'name', header: 'Name', cell: (r) => r.name, sortable: true },
  { id: 'amount', header: 'Amount', cell: (r) => r.amount, numeric: true, sortable: true },
  { id: 'actions', header: 'Actions', hideHeader: true, cell: (r) => <button type="button">Delete {r.name}</button> },
];

/** Below md: matchMedia reports the md query as not matching. */
function phone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** A caller that sorts its fully loaded rows. */
function Sorted() {
  const [sort, setSort] = useState<SortState | null>(null);
  const sorted = sort
    ? [...rows].sort((a, b) => {
        const k = sort.id as 'name' | 'amount';
        return (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (sort.dir === 'asc' ? 1 : -1);
      })
    : rows;
  return <DataTable columns={columns} rows={sorted} getRowKey={(r) => r.id} sort={sort} onSortChange={setSort} caption="Groceries" />;
}

const names = () => screen.getAllByRole('rowheader').map((h) => h.textContent);

describe('DataTable (table layout, md and up)', () => {
  it('renders column headers with scope, an sr-only caption and the first cell as row header', () => {
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} caption="Groceries" />);
    expect(screen.getByRole('table', { name: 'Groceries' })).toBeInTheDocument();
    for (const h of screen.getAllByRole('columnheader')) expect(h).toHaveAttribute('scope', 'col');
    expect(screen.getByRole('rowheader', { name: 'Bread' })).toHaveAttribute('scope', 'row');
    // The actions column is named for assistive technology only.
    expect(screen.getByRole('columnheader', { name: 'Actions' }).querySelector('.sr-only')).not.toBeNull();
  });

  it('right-aligns numeric cells with tabular figures and keeps the type-scale floor', () => {
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} />);
    const cell = screen.getByRole('cell', { name: '12' });
    expect(cell).toHaveClass('text-right', 'tabular-nums');
    expect(screen.getByRole('table')).toHaveClass('text-sm');
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveClass('text-xs');
  });

  it('gives rows ≥44px by default and ≥40px when compact; zebra is opt-in', () => {
    const { unmount } = render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} />);
    expect(screen.getByRole('rowheader', { name: 'Bread' }).closest('tr')).toHaveClass('h-11');
    expect(screen.getAllByRole('rowgroup')[1]).not.toHaveClass('zebra');
    unmount();
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} density="compact" zebra />);
    expect(screen.getByRole('rowheader', { name: 'Bread' }).closest('tr')).toHaveClass('h-10');
    expect(screen.getAllByRole('rowgroup')[1]).toHaveClass('zebra');
  });

  it('sortable headers are buttons; aria-sort sits only on the sorted th and cycles ascending → descending → off', async () => {
    const user = userEvent.setup();
    render(<Sorted />);
    const th = screen.getByRole('columnheader', { name: 'Amount' });
    const button = within(th).getByRole('button', { name: 'Amount' });
    expect(th).not.toHaveAttribute('aria-sort');
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort');
    expect(names()).toEqual(['Bread', 'Apples']);

    await user.click(button);
    expect(th).toHaveAttribute('aria-sort', 'ascending');
    expect(names()).toEqual(['Bread', 'Apples']);

    // Keyboard works on the header button like on any button.
    button.focus();
    await user.keyboard('{Enter}');
    expect(th).toHaveAttribute('aria-sort', 'descending');
    expect(names()).toEqual(['Apples', 'Bread']);

    await user.keyboard(' ');
    expect(th).not.toHaveAttribute('aria-sort');

    // Sorting another column resets the first.
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');
    expect(th).not.toHaveAttribute('aria-sort');
    expect(names()).toEqual(['Apples', 'Bread']);
  });

  it('never makes a column with a hidden header sortable', () => {
    const hidden: Column<Row>[] = [columns[0]!, { ...columns[2]!, sortable: true }];
    render(<DataTable columns={hidden} rows={rows} getRowKey={(r) => r.id} sort={{ id: 'actions', dir: 'asc' }} onSortChange={() => {}} />);
    const th = screen.getByRole('columnheader', { name: 'Actions' });
    expect(within(th).queryByRole('button')).toBeNull();
    expect(th).not.toHaveAttribute('aria-sort');
  });

  it('offers no sort button and no aria-sort without onSortChange (honest sorting)', () => {
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} />);
    expect(screen.queryByRole('button', { name: 'Name' })).toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort');
  });

  it('makes interactive rows a real button that works from the keyboard', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} onRowClick={onRowClick} />);
    expect(screen.getByRole('rowheader', { name: 'Bread' }).closest('tr')).not.toHaveAttribute('onclick');
    await user.tab();
    expect(screen.getByRole('button', { name: 'Bread' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    // Cell actions stay in the tab order after the row button.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Delete Bread' })).toHaveFocus();
  });

  it('renders the given empty state, and skeleton rows while loading', () => {
    const { unmount } = render(
      <DataTable columns={columns} rows={[]} getRowKey={(r) => r.id} empty={<EmptyState title="Nothing bought yet" />} />,
    );
    expect(screen.getByText('Nothing bought yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    unmount();
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} loading caption="Groceries" />);
    expect(screen.getByRole('status', { name: 'Groceries: Loading…' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Bread')).toBeNull();
  });

  it('makes the header sticky when asked', () => {
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} stickyHeader />);
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveClass('sticky', 'top-0');
  });
});

describe('DataTable (card fallback below md)', () => {
  it('renders each row as a definition-list card, no table', () => {
    phone();
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} caption="Groceries" />);
    expect(screen.queryByRole('table')).toBeNull();
    const list = screen.getByRole('list', { name: 'Groceries' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    // First column is the title; the others are label/value pairs.
    expect(cards[0]).toHaveTextContent(/^Bread/);
    expect(within(cards[0]!).getByText('Amount').tagName).toBe('DT');
    expect(within(cards[0]!).getByText('3').tagName).toBe('DD');
    expect(within(cards[0]!).getByText('Actions')).toHaveClass('sr-only');
  });

  it('keeps row buttons and cell actions keyboard reachable', async () => {
    phone();
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<DataTable columns={columns} rows={rows} getRowKey={(r) => r.id} onRowClick={onRowClick} />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Bread' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Delete Bread' })).toHaveFocus();
  });

  it('offers the sort as a button group and renders empty/loading', async () => {
    phone();
    render(<Sorted />);
    const group = screen.getByRole('group', { name: 'Sort by' });
    const amount = within(group).getByRole('button', { name: 'Amount' });
    expect(amount).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(amount);
    fireEvent.click(within(group).getByRole('button', { name: /Amount/ }));
    expect(within(group).getByRole('button', { name: /Amount/ })).toHaveAccessibleName('Amount descending');
    expect(screen.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual(['Apples', 'Bread']);
    cleanup();

    phone();
    render(<DataTable columns={columns} rows={[]} getRowKey={(r) => r.id} empty={<EmptyState title="Empty" />} />);
    expect(screen.getByText('Empty')).toBeInTheDocument();
  });
});

describe('nextSort', () => {
  it('cycles asc → desc → off and starts a new column at asc', () => {
    expect(nextSort(null, 'a')).toEqual({ id: 'a', dir: 'asc' });
    expect(nextSort({ id: 'a', dir: 'asc' }, 'a')).toEqual({ id: 'a', dir: 'desc' });
    expect(nextSort({ id: 'a', dir: 'desc' }, 'a')).toBeNull();
    expect(nextSort({ id: 'a', dir: 'desc' }, 'b')).toEqual({ id: 'b', dir: 'asc' });
  });
});
