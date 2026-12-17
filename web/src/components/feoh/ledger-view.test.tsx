import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { LedgerEntry, LedgerMeta } from '@/lib/types';

const getAccountLedger = vi.fn();

vi.mock('@/api/feoh', () => ({
  getAccountLedger: (...args: unknown[]) => getAccountLedger(...args),
}));

import LedgerView from './ledger-view';
import { restartPagedList } from '@/hooks/use-paged-list';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  getAccountLedger.mockReset();
});

function renderWithClient(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

const meta = (over: Partial<LedgerMeta> = {}): LedgerMeta => ({
  total: 2, limit: 50, offset: 0, openingBalance: 100, endBalance: -650, ...over,
});
const page1: LedgerEntry[] = [
  { transactionId: 't1', date: '2026-08-01', payee: 'Market', memo: null, delta: 150, balance: 250 },
];
const page2: LedgerEntry[] = [
  { transactionId: 't2', date: '2026-07-01', payee: 'Rent', memo: null, delta: -900, balance: -650 },
];

describe('LedgerView', () => {
  it('fetches the first page with offset 0 and renders its rows', async () => {
    getAccountLedger.mockResolvedValue({ data: page1, meta: meta({ offset: 0 }) });
    renderWithClient(<LedgerView accountId="a1" />);

    await waitFor(() => expect(getAccountLedger).toHaveBeenCalledWith('a1', { limit: 50, offset: 0 }));
    expect(await screen.findByText('Market')).toBeInTheDocument();
  });

  it('load more fetches the NEXT page at offset + rows received and appends its rows without re-fetching page 1', async () => {
    getAccountLedger.mockImplementation((_id: string, params: { limit?: number; offset?: number } = {}) => {
      if ((params.offset ?? 0) === 0) return Promise.resolve({ data: page1, meta: meta({ offset: 0 }) });
      return Promise.resolve({ data: page2, meta: meta({ offset: 50 }) });
    });
    renderWithClient(<LedgerView accountId="a1" />);

    expect(await screen.findByText('Market')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    // The first page held 1 of 2 rows, so the next page starts at offset 1
    // (with full pages that is offset 50, one LEDGER_PAGE_SIZE further).
    await waitFor(() => expect(getAccountLedger).toHaveBeenCalledWith('a1', { limit: 50, offset: 1 }));
    expect(await screen.findByText('Rent')).toBeInTheDocument();
    // Both pages' rows are present at once — page 1 was appended to, not replaced.
    expect(screen.getByText('Market')).toBeInTheDocument();
    // Never re-requested with the already-loaded offset 0 a second time.
    expect(getAccountLedger.mock.calls.filter((c) => c[1]?.offset === 0)).toHaveLength(1);
  });

  it('hides load more once every row has been fetched', async () => {
    getAccountLedger.mockResolvedValue({ data: page1, meta: meta({ total: 1, offset: 0 }) });
    renderWithClient(<LedgerView accountId="a1" />);

    await screen.findByText('Market');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('replaces stale rows when an invalidation refetch (e.g. after reconciling) delivers a fresh page for an already-loaded offset', async () => {
    const reconciledPage: LedgerEntry[] = [
      { transactionId: 't3', date: '2026-08-16', payee: 'Kassensturz adjustment', memo: null, delta: -50, balance: 200 },
    ];
    let call = 0;
    getAccountLedger.mockImplementation(() => {
      call += 1;
      if (call === 1) return Promise.resolve({ data: page1, meta: meta({ total: 1, offset: 0, endBalance: 250 }) });
      return Promise.resolve({ data: reconciledPage, meta: meta({ total: 1, offset: 0, endBalance: 200 }) });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><LedgerView accountId="a1" /></QueryClientProvider>);

    expect(await screen.findByText('Market')).toBeInTheDocument();
    // Give the first fetch's dataUpdatedAt a distinct timestamp from the refetch below.
    await new Promise((resolve) => setTimeout(resolve, 5));

    // Simulate useReconcileAccount's onSuccess (use-feoh.ts), which restarts
    // the ledger key while this page is mounted.
    await act(() => restartPagedList(qc, ['ledger', 'a1']));

    expect(await screen.findByText('Kassensturz adjustment')).toBeInTheDocument();
    expect(screen.queryByText('Market')).not.toBeInTheDocument();
  });

  it('restarts at page 0 (no lost rows, no offset desync) when an invalidation refetch lands on a later, already-loaded page, and load more still works afterward', async () => {
    let reconciled = false;
    const preOffset0: LedgerEntry[] = [
      { transactionId: 't1', date: '2026-08-01', payee: 'Market', memo: null, delta: 150, balance: 250 },
    ];
    const preOffset1: LedgerEntry[] = [
      { transactionId: 't2', date: '2026-07-01', payee: 'Rent', memo: null, delta: -900, balance: -650 },
    ];
    const postOffset0: LedgerEntry[] = [
      { transactionId: 't3', date: '2026-08-16', payee: 'Kassensturz adjustment', memo: null, delta: -50, balance: 200 },
    ];
    const postOffset1: LedgerEntry[] = [
      { transactionId: 't4', date: '2026-06-01', payee: 'Utilities', memo: null, delta: -80, balance: 120 },
    ];

    // One row per page: the second page of either version starts at offset 1.
    // Any other offset is a desynced request and fails the fetch.
    getAccountLedger.mockImplementation((_id: string, params: { limit?: number; offset?: number } = {}) => {
      const off = params.offset ?? 0;
      const [first, second] = reconciled ? [postOffset0, postOffset1] : [preOffset0, preOffset1];
      if (off === 0) return Promise.resolve({ data: first, meta: meta({ total: 2, offset: 0 }) });
      if (off === 1) return Promise.resolve({ data: second, meta: meta({ total: 2, offset: 1 }) });
      return Promise.reject(new Error(`unexpected offset ${off}`));
    });
    const offsets = () => getAccountLedger.mock.calls.map((c) => (c[1] as { offset: number }).offset);

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(<QueryClientProvider client={qc}><LedgerView accountId="a1" /></QueryClientProvider>);

    expect(await screen.findByText('Market')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Rent')).toBeInTheDocument();
    // Both pre-reconcile pages visible together (100 rows' worth in the real app).
    expect(screen.getByText('Market')).toBeInTheDocument();
    expect(offsets()).toEqual([0, 1]);

    await new Promise((resolve) => setTimeout(resolve, 5));
    reconciled = true;
    // Reconcile restarts the ledger key (useReconcileAccount's onSuccess calls
    // restartPagedList) while a later page - NOT just page 0 - is loaded.
    await act(() => restartPagedList(qc, ['ledger', 'a1']));

    // The view restarts at page 0 with fresh data: no gap, no rows left over
    // from either pre-reconcile page, offset math reset to the top.
    await waitFor(() => expect(screen.getByText('Kassensturz adjustment')).toBeInTheDocument());
    expect(screen.queryByText('Market')).not.toBeInTheDocument();
    expect(screen.queryByText('Rent')).not.toBeInTheDocument();
    // Only the first page was reloaded.
    expect(offsets()).toEqual([0, 1, 0]);

    // Load more still works after the reset.
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Utilities')).toBeInTheDocument();
    expect(screen.getByText('Kassensturz adjustment')).toBeInTheDocument();
    expect(offsets()).toEqual([0, 1, 0, 1]);
  });

  it('shows a retry instead of Load more when the offset-0 reload after a reconciliation fails, and retrying restarts at offset 0', async () => {
    let phase: 'before' | 'down' | 'after' = 'before';
    getAccountLedger.mockImplementation((_id: string, params: { offset?: number } = {}) => {
      const off = params.offset ?? 0;
      if (phase === 'down') return Promise.reject(new Error('server down'));
      const rows = phase === 'before' ? page1.concat(page2) : [
        { transactionId: 't3', date: '2026-08-16', payee: 'Kassensturz adjustment', memo: null, delta: -50, balance: 200 },
        { transactionId: 't4', date: '2026-06-01', payee: 'Utilities', memo: null, delta: -80, balance: 120 },
      ];
      return Promise.resolve({ data: rows.slice(off, off + 1), meta: meta({ total: 2, offset: off }) });
    });
    const offsets = () => getAccountLedger.mock.calls.map((c) => (c[1] as { offset: number }).offset);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><LedgerView accountId="a1" /></QueryClientProvider>);

    expect(await screen.findByText('Market')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Rent')).toBeInTheDocument();

    phase = 'down';
    await act(() => restartPagedList(qc, ['ledger', 'a1']));
    const retry = await screen.findByRole('button', { name: /try again/i });
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
    expect(offsets()).toEqual([0, 1, 0]);

    phase = 'after';
    fireEvent.click(retry);
    expect(await screen.findByText('Kassensturz adjustment')).toBeInTheDocument();
    expect(offsets()).toEqual([0, 1, 0, 0]);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(await screen.findByText('Utilities')).toBeInTheDocument();
    expect(offsets()).toEqual([0, 1, 0, 0, 1]);
  });

  it('shows an empty state instead of an empty table when the account has no transactions', async () => {
    getAccountLedger.mockResolvedValue({ data: [], meta: meta({ total: 0, offset: 0 }) });
    renderWithClient(<LedgerView accountId="a1" />);
    expect(await screen.findByText('No transactions in this account yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('keeps the server order with running balances and offers no sort control', async () => {
    getAccountLedger.mockResolvedValue({ data: [...page1, ...page2], meta: meta({ total: 2, offset: 0 }) });
    renderWithClient(<LedgerView accountId="a1" />);
    const table = await screen.findByRole('table', { name: 'Ledger' });
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
      expect.stringContaining('2026'), expect.stringContaining('2026'),
    ]);
    expect(within(table).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent)).toEqual(['Market', 'Rent']);
    expect(within(table).queryAllByRole('button')).toHaveLength(0);
    expect(table.querySelector('time[datetime="2026-08-01"]')).not.toBeNull();
  });

  it('renders one card per entry below md, with Load more still below', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    getAccountLedger.mockResolvedValue({ data: page1, meta: meta({ total: 2, offset: 0 }) });
    renderWithClient(<LedgerView accountId="a1" />);
    const list = await screen.findByRole('list', { name: 'Ledger' });
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(list).getByRole('listitem')).toHaveTextContent('Market');
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument();
  });
});
