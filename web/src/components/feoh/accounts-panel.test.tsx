import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import type { Account, Envelope, LedgerEntry, LedgerMeta } from '@/lib/types';
import { ApiError } from '@/api/client';

const useAccounts = vi.fn();
const useEnvelopes = vi.fn();
const useLedgerPages = vi.fn();
const reconcileMutateAsync = vi.fn();

vi.mock('@/hooks/use-feoh', () => ({
  useAccounts: (...args: unknown[]) => useAccounts(...args),
  useEnvelopes: (...args: unknown[]) => useEnvelopes(...args),
  useLedgerPages: (...args: unknown[]) => useLedgerPages(...args),
  useReconcileAccount: () => ({ mutateAsync: reconcileMutateAsync, isPending: false }),
}));

vi.mock('@/hooks/use-household', () => ({ useHousehold: () => ({ data: { data: { timezone: 'UTC' } }, isError: false }) }));

import AccountsPanel from './accounts-panel';

afterEach(() => {
  cleanup();
  useAccounts.mockReset();
  useEnvelopes.mockReset();
  useLedgerPages.mockReset();
  reconcileMutateAsync.mockReset();
});

const checking: Account = {
  id: 'a1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  name: 'Checking', kind: 'asset', openingBalance: '100',
};
const creditCard: Account = {
  id: 'a2', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  name: 'Credit Card', kind: 'liability', openingBalance: '0',
};
const groceries: Envelope = {
  id: 'e1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  name: 'Groceries', monthlyBudget: '400', tone: 'sage',
};

const ledgerMeta = (over: Partial<LedgerMeta> = {}): LedgerMeta => ({
  total: 1, limit: 50, offset: 0, openingBalance: 100, endBalance: 250, ...over,
});
const ledgerEntry = (over: Partial<LedgerEntry> = {}): LedgerEntry => ({
  transactionId: 't1', date: '2026-08-01', payee: 'Market', memo: null, delta: 150, balance: 250, ...over,
});

function setup(opts: {
  accounts?: Account[];
  ledger?: { data: LedgerEntry[]; meta: LedgerMeta };
  envelopes?: Envelope[];
} = {}) {
  const accounts = opts.accounts ?? [checking];
  const ledger = opts.ledger ?? { data: [ledgerEntry()], meta: ledgerMeta() };
  const envelopes = opts.envelopes ?? [groceries];
  useAccounts.mockReturnValue({ data: { data: accounts }, isError: false, isLoading: false });
  useEnvelopes.mockReturnValue({ data: { data: envelopes }, isError: false, isLoading: false });
  useLedgerPages.mockReturnValue({ items: ledger.data, meta: ledger.meta, hasMore: false, loadMore: vi.fn(), isFetching: false });
  return { accounts, ledger, envelopes };
}

describe('AccountsPanel', () => {
  it('lists accounts with the end balance from the ledger meta', () => {
    setup();
    render(<AccountsPanel />);
    expect(screen.getByText('Checking')).toBeInTheDocument();
    expect(screen.getByText('$250.00')).toBeInTheDocument();
  });

  it('renders ledger rows when an account is expanded', async () => {
    setup();
    render(<AccountsPanel />);

    fireEvent.click(screen.getByText('Checking'));

    expect(await screen.findByText('Market')).toBeInTheDocument();
    // delta and running balance both render as $150.00 / $250.00.
    expect(screen.getByText('$150.00')).toBeInTheDocument();
    expect(screen.getAllByText('$250.00').length).toBeGreaterThan(0);
  });

  it('reads the header balance and the expanded ledger from one paged query', async () => {
    setup();
    render(<AccountsPanel />);
    expect(useLedgerPages).toHaveBeenCalledWith('a1');
    const headerCalls = useLedgerPages.mock.calls.length;

    fireEvent.click(screen.getByText('Checking'));
    await screen.findByText('Market');
    expect(useLedgerPages.mock.calls.slice(headerCalls).every(([id]) => id === 'a1')).toBe(true);
  });

  it('shows the Kassensturz button only on asset accounts', () => {
    setup({ accounts: [checking, creditCard] });
    render(<AccountsPanel />);
    const reconcileButtons = screen.getAllByRole('button', { name: 'Kassensturz' });
    expect(reconcileButtons).toHaveLength(1);
  });

  it('reconciles an account and shows "no difference" when the counts match', async () => {
    setup();
    reconcileMutateAsync.mockResolvedValue({ data: { difference: 0, transaction: null } });
    render(<AccountsPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Kassensturz' }));
    fireEvent.change(await screen.findByLabelText('Counted amount'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));

    await waitFor(() => expect(reconcileMutateAsync).toHaveBeenCalledWith({
      id: 'a1',
      input: { countedBalance: 250, date: expect.any(String), envelopeId: 'e1', memo: null },
    }));
    expect(await screen.findByText('Counts match - nothing to book.')).toBeInTheDocument();
  });

  it('shows the later-transactions message on a 409 error', async () => {
    setup();
    reconcileMutateAsync.mockRejectedValue(new ApiError(409, 'LATER_TRANSACTIONS_EXIST', 'later'));
    render(<AccountsPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Kassensturz' }));
    fireEvent.change(await screen.findByLabelText('Counted amount'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));

    expect(await screen.findByText("There are newer transactions - reconcile with today's date.")).toBeInTheDocument();
  });

  it('never submits reconcileAccount without an envelope: the select always carries a valid envelopeId', async () => {
    // Regression: the dialog used to offer a blank "-" option and would
    // submit `envelopeId: ''`, which the backend rejects with a generic 400
    // VALIDATION_ERROR (envelope is required). It must default to — and only
    // ever offer — a real envelope id.
    setup();
    reconcileMutateAsync.mockResolvedValue({ data: { difference: 0, transaction: null } });
    render(<AccountsPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Kassensturz' }));
    const select = await screen.findByLabelText('Book difference to');
    expect(select).toHaveValue('e1');
    expect(screen.queryByRole('option', { name: '-' })).not.toBeInTheDocument();

    fireEvent.change(await screen.findByLabelText('Counted amount'), { target: { value: '250' } });
    fireEvent.click(screen.getByRole('button', { name: 'Record' }));

    await waitFor(() => expect(reconcileMutateAsync).toHaveBeenCalled());
    expect(reconcileMutateAsync.mock.calls[0][0].input.envelopeId).toBe('e1');
  });

  it('disables Record (and never calls reconcileAccount) when there is no envelope to book the difference into', async () => {
    setup({ envelopes: [] });
    render(<AccountsPanel />);

    fireEvent.click(screen.getByRole('button', { name: 'Kassensturz' }));
    fireEvent.change(await screen.findByLabelText('Counted amount'), { target: { value: '250' } });
    expect(screen.getByRole('button', { name: 'Record' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(reconcileMutateAsync).not.toHaveBeenCalled();
  });
});
