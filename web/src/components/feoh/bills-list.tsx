import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useFormatters } from '@/hooks/use-formatters';
import OccurrenceStrip, { OverdueBadge } from '@/components/feoh/occurrence-strip';
import type { RecurringBill } from '@/lib/types';
import { EmptyState } from '@/components/ui/empty-state';

interface Props { bills: RecurringBill[]; onRemove: (id: string) => void; }

export default function BillsList({ bills, onRemove }: Props) {
  const { t } = useTranslation();
  const { formatMoney, formatDate } = useFormatters();
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-end"><OverdueBadge /></div>
      {bills.length === 0 ? (
        <EmptyState compact className="items-center py-4 text-center" title={t('feoh.noRecurringBills')} />
      ) : (
        <ul className="zebra space-y-2">
          {bills.map((b) => (
            <li key={b.id} className="rounded-lg border border-tan bg-card px-3 py-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-ink">{b.payee}</div>
                  <div className="text-xs text-ash">{t('feoh.nextDue', { date: formatDate(b.nextDue), cadence: b.cadence })}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm">{formatMoney(b.amount)}</span>
                  <Button variant="ghost" size="icon" onClick={() => onRemove(b.id)}><Trash2 className="h-3.5 w-3.5 text-danger" /></Button>
                </div>
              </div>
              <OccurrenceStrip billId={b.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
