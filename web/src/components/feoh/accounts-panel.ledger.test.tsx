import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Account, Envelope, LedgerEntry, LedgerMeta } from '@/lib/types';

/**
 * AccountsPanel with the REAL hooks: the header balance and the expanded
 * LedgerView must share one offset-0 ledger request, and a reconciliation
 * must reload it once for both.
 */

const listAccounts = vi.fn();
const listEnvelopes = vi.fn();
const getAccountLedger = vi.fn();
const reconcileAccount = vi.fn();

vi.mock('@/api/feoh', () => ({
  listAccounts: (...a: unknown[]) => listAccounts(...a),
  listEnvelopes: (...a: unknown[]) => listEnvelopes(...a),
  getAccountLedger: (...a: unknown[]) => getAccountLedger(...a),
  reconcileAccount: (...a: unknown[]) => reconcileAccount(...a),
  listTransactions: () => Promise.resolve({ data: [], meta: { total: 0 } }),
}));
vi.mock('@/hooks/use-household', () => ({ useHousehold: () => ({ data: { data: { timezone: 'UTC' } }, isError: false }) }));

import AccountsPanel from './accounts-panel';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const checking: Account = {
  id: 'a1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  name: 'Checking', kind: 'asset', openingBalance: '100',
};
const groceries: Envelope = {
  id: 'e1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  name: 'Groceries', monthlyBudget: '400', tone: 'sage',
};
const meta = (endBalance: number): LedgerMeta => ({ total: 1, limit: 50, offset: 0, openingBalance: 100, endBalance });
const before: LedgerEntry = { transactionId: 't1', date: '2026-08-01', payee: 'Market', memo: null, delta: 150, balance: 250 };
const after: LedgerEntry = { transactionId: 't2', date: '2026-08-16', payee: 'Kassensturz adjustment', memo: null, delta: -50, balance: 200 };

function renderPanel() {
  listAccounts.mockResolvedValue({ data: [checking] });
  listEnvelopes.mockResolvedValue({ data: [groceries] });
  // staleTime 30s as in the app, so the header's page is fresh when expanding.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  render(<QueryClientProvider client={qc}><AccountsPanel /></QueryClientProvider>);
}

async function reconcile() {
  fireEvent.click(screen.getByRole('button', { name: 'Kassensturz' }));
  fireEvent.change(await screen.findByLabelText('Counted amount'), { target: { value: '200' } });
  fireEvent.click(screen.getByRole('button', { name: 'Record' }));
  await waitFor(() => expect(reconcileAccount).toHaveBeenCalled());
}

describe('AccountsPanel header and ledger share one first page', () => {
  it('expanding an account with a fresh header balance sends no second ledger request', async () => {
    getAccountLedger.mockResolvedValue({ data: [before], meta: meta(250) });
    renderPanel();
    expect(await screen.findByText('$250.00')).toBeInTheDocument();
    expect(getAccountLedger).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Checking'));
    expect(await screen.findByText('Market')).toBeInTheDocument();
    expect(getAccountLedger).toHaveBeenCalledTimes(1);
  });

  it('a reconciliation reloads the shared first page once, for the header and the open ledger', async () => {
    getAccountLedger.mockResolvedValue({ data: [before], meta: meta(250) });
    reconcileAccount.mockImplementation(() => {
      getAccountLedger.mockResolvedValue({ data: [after], meta: meta(200) });
      return Promise.resolve({ data: { difference: -50, transaction: null } });
    });
    renderPanel();
    fireEvent.click(await screen.findByText('Checking'));
    expect(await screen.findByText('Market')).toBeInTheDocument();

    await reconcile();
    expect(await screen.findByText('Kassensturz adjustment')).toBeInTheDocument();
    expect(screen.queryByText('Market')).not.toBeInTheDocument();
    expect(getAccountLedger).toHaveBeenCalledTimes(2);
    expect(getAccountLedger.mock.calls.map((c) => c[1])).toEqual([{ limit: 50, offset: 0 }, { limit: 50, offset: 0 }]);
  });

  it('expanding while the reconciliation reload is in flight shows the reloaded page, not the invalidated one', async () => {
    getAccountLedger.mockResolvedValue({ data: [before], meta: meta(250) });
    let release: () => void = () => {};
    reconcileAccount.mockImplementation(() => {
      getAccountLedger.mockImplementation(() => new Promise((resolve) => {
        release = () => resolve({ data: [after], meta: meta(200) });
      }));
      return Promise.resolve({ data: { difference: -50, transaction: null } });
    });
    renderPanel();
    expect(await screen.findByText('$250.00')).toBeInTheDocument();

    await reconcile();
    await waitFor(() => expect(getAccountLedger).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByText('Checking'));
    release();

    expect(await screen.findByText('Kassensturz adjustment')).toBeInTheDocument();
    expect(screen.queryByText('Market')).not.toBeInTheDocument();
    // The expanded ledger joined the running reload instead of starting another.
    expect(getAccountLedger).toHaveBeenCalledTimes(2);
  });
});
