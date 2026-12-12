import { useTranslation } from 'react-i18next';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { useLedgerPages } from '@/hooks/use-feoh';
import { useFormatters } from '@/hooks/use-formatters';

interface Props { accountId: string; }

/**
 * Paginated ledger table. Paging, and the restart at offset 0 after a
 * reconciliation or another ledger write, live in useLedgerPages.
 */
export default function LedgerView({ accountId }: Props) {
  const { t } = useTranslation();
  const { formatMoney, formatDate } = useFormatters();
  const { items: entries, meta, hasMore, loadMore, isFetching, isError, reset } = useLedgerPages(accountId);

  // A failed load - including the offset-0 reload after a reconciliation -
  // leaves pages that may be stale: offer only a retry, which restarts at
  // offset 0, never a Load more on top of them.
  if (isError) return <ErrorState compact message={t('common.loadFailed')} onRetry={() => void reset()} />;

  return (
    <div className="space-y-2">
      {meta && (
        <div className="text-xs text-ash">{t('feoh.accounts.openingBalance')}: {formatMoney(meta.openingBalance)}</div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('feoh.form.date')}</TableHead>
            <TableHead>{t('feoh.form.payee')}</TableHead>
            <TableHead className="text-right">{t('feoh.accounts.ledger')}</TableHead>
            <TableHead className="text-right">{t('feoh.accounts.balance')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map((e) => (
            <TableRow key={e.transactionId}>
              <TableCell>{formatDate(e.date)}</TableCell>
              <TableCell>{e.payee}</TableCell>
              <TableCell className="text-right">{formatMoney(e.delta)}</TableCell>
              <TableCell className="text-right">{formatMoney(e.balance)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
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
