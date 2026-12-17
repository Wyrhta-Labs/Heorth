import { useTranslation } from 'react-i18next';
import { DataTable, type Column } from '@/components/ui/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { useLedgerPages } from '@/hooks/use-feoh';
import { useFormatters } from '@/hooks/use-formatters';
import type { LedgerEntry } from '@/lib/types';

interface Props { accountId: string; }

/**
 * Paginated ledger table. Paging, and the restart at offset 0 after a
 * reconciliation or another ledger write, live in useLedgerPages. Rows keep
 * the server's order (date, created, id ascending) with its running
 * balances: the list is paginated, so there is no client sort control.
 */
export default function LedgerView({ accountId }: Props) {
  const { t } = useTranslation();
  const { formatMoney, formatDate } = useFormatters();
  const { items: entries, meta, hasMore, loadMore, isLoading, isFetching, isError, reset } = useLedgerPages(accountId);

  const columns: Column<LedgerEntry>[] = [
    { id: 'date', header: t('feoh.form.date'), cell: (e) => <time dateTime={e.date}>{formatDate(e.date)}</time> },
    { id: 'payee', header: t('feoh.form.payee'), cell: (e) => e.payee },
    { id: 'delta', header: t('feoh.accounts.ledger'), numeric: true, cell: (e) => formatMoney(e.delta) },
    { id: 'balance', header: t('feoh.accounts.balance'), numeric: true, cell: (e) => formatMoney(e.balance) },
  ];

  // A failed load - including the offset-0 reload after a reconciliation -
  // leaves pages that may be stale: offer only a retry, which restarts at
  // offset 0, never a Load more on top of them.
  if (isError) return <ErrorState compact message={t('common.loadFailed')} onRetry={() => void reset()} />;

  return (
    <div className="space-y-2">
      {meta && (
        <div className="text-xs text-ash">{t('feoh.accounts.openingBalance')}: {formatMoney(meta.openingBalance)}</div>
      )}
      <DataTable
        columns={columns}
        rows={entries}
        getRowKey={(e) => e.transactionId}
        loading={isLoading}
        empty={<EmptyState compact title={t('feoh.accounts.noTransactions')} />}
        caption={t('feoh.accounts.ledger')}
        density="compact"
        stickyHeader
      />
      {hasMore && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={loadMore} disabled={isFetching}>
            {t('feoh.accounts.loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}
