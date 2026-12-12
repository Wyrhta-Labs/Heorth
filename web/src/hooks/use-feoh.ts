import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS, LEDGER_PAGE_SIZE } from '@/lib/constants';
import * as api from '@/api/feoh';
import type { LedgerEntry, LedgerMeta } from '@/lib/types';
import { usePagedList } from '@/hooks/use-paged-list';

export function useAccounts() { return useQuery({ queryKey: QUERY_KEYS.accounts, queryFn: () => api.listAccounts() }); }
export function useEnvelopes() { return useQuery({ queryKey: QUERY_KEYS.envelopes, queryFn: () => api.listEnvelopes() }); }
export function useSummary(month: string, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: QUERY_KEYS.summary(month), queryFn: () => api.getSummary(month), ...opts });
}
export function useTransactions(params: Parameters<typeof api.listTransactions>[0] = {}) {
  return useQuery({ queryKey: [...QUERY_KEYS.transactions, params], queryFn: () => api.listTransactions(params) });
}
export function useBills() { return useQuery({ queryKey: QUERY_KEYS.bills, queryFn: () => api.listBills() }); }
export function useItemCosts(itemId: string) {
  return useQuery({ queryKey: QUERY_KEYS.itemCosts(itemId), queryFn: () => api.getItemCosts(itemId), enabled: !!itemId });
}
export function useOccurrences(params: Parameters<typeof api.listOccurrences>[0] = {}) {
  return useQuery({ queryKey: [...QUERY_KEYS.occurrences, params], queryFn: () => api.listOccurrences(params) });
}
export function useLedger(accountId: string, params: Parameters<typeof api.getAccountLedger>[1] = {}) {
  return useQuery({
    queryKey: [...QUERY_KEYS.ledger(accountId), params],
    queryFn: () => api.getAccountLedger(accountId, params),
    enabled: !!accountId,
    // AccountsPanel fires one of these per visible account (no batch-balance
    // endpoint exists; household account counts are single-digit, so this is
    // a deliberate, small per-account cost). staleTime keeps unrelated
    // re-renders (toggling a sibling row, toasts, etc.) from re-firing every
    // account's balance query within the window.
    staleTime: 30_000,
  });
}

/**
 * An account's ledger, LEDGER_PAGE_SIZE rows at a time, oldest first. Running
 * balances stay correct across pages because the backend computes `balance`
 * over the full account history, not per page.
 *
 * Any invalidation of the ledger key (reconciling, every bank-import write)
 * restarts the view at offset 0: those writes change balances and can shift
 * rows between pages, so refetching the loaded pages in place would show a
 * spliced list. The first page is seeded from AccountsPanel's offset-0 query
 * (same limit), so expanding an account does not request it a second time.
 */
export function useLedgerPages(accountId: string) {
  const qc = useQueryClient();
  const firstPageKey = [...QUERY_KEYS.ledger(accountId), { limit: LEDGER_PAGE_SIZE, offset: 0 }];
  return usePagedList<LedgerEntry, LedgerMeta>({
    queryKey: [...QUERY_KEYS.ledger(accountId), 'pages'],
    fetchPage: ({ limit, offset }) => api.getAccountLedger(accountId, { limit, offset }),
    limit: LEDGER_PAGE_SIZE,
    enabled: !!accountId,
    staleTime: 30_000,
    restartOnInvalidate: true,
    initialPage: () => {
      const state = qc.getQueryState<{ data: LedgerEntry[]; meta: LedgerMeta }>(firstPageKey);
      return state?.data ? { page: state.data, updatedAt: state.dataUpdatedAt } : undefined;
    },
  });
}

export function useCreateAccount() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.AccountInput) => api.createAccount(i), onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEYS.accounts }) });
}
export function useCreateEnvelope() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.EnvelopeInput) => api.createEnvelope(i), onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEYS.envelopes }) });
}
export function useRecordTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: api.TransactionInput) => api.recordTransaction(i),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.transactions });
      qc.invalidateQueries({ queryKey: ['summary'] });
    },
  });
}
export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.BillInput) => api.createBill(i), onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEYS.bills }) });
}
export function useDeleteBill() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => api.deleteBill(id), onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEYS.bills }) });
}
export function useCreateItemCost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (i: api.CreateItemCostInput) => api.createItemCost(i),
    onSuccess: (_, vars) => qc.invalidateQueries({ queryKey: QUERY_KEYS.itemCosts(vars.itemId) }),
  });
}
export function useDeleteItemCost(itemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteItemCost(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEYS.itemCosts(itemId) }),
  });
}
function invalidateOccurrences(qc: ReturnType<typeof useQueryClient>) {
  return () => qc.invalidateQueries({ queryKey: QUERY_KEYS.occurrences });
}
export function useLinkOccurrence() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.LinkOccurrenceInput) => api.linkOccurrence(i), onSuccess: invalidateOccurrences(qc) });
}
export function useSkipOccurrence() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.OccurrenceRefInput) => api.skipOccurrence(i), onSuccess: invalidateOccurrences(qc) });
}
export function useUnskipOccurrence() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.OccurrenceRefInput) => api.unskipOccurrence(i), onSuccess: invalidateOccurrences(qc) });
}
export function useUnlinkOccurrence() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.OccurrenceRefInput) => api.unlinkOccurrence(i), onSuccess: invalidateOccurrences(qc) });
}
export function useOverrideOccurrence() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (i: api.OverrideOccurrenceInput) => api.overrideOccurrence(i), onSuccess: invalidateOccurrences(qc) });
}
export function useReconcileAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: api.ReconcileInput }) => api.reconcileAccount(id, input),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.ledger(vars.id) });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.transactions });
      // A booked difference posts to an envelope, same as useRecordTransaction.
      qc.invalidateQueries({ queryKey: ['summary'] });
    },
  });
}
export function useImportCsv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (csv: string) => api.importCsv(csv),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.transactions });
      qc.invalidateQueries({ queryKey: ['summary'] });
    },
  });
}
