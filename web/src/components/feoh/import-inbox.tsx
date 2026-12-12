import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useFormatters } from '@/hooks/use-formatters';
import { useEnvelopes, useAccounts } from '@/hooks/use-feoh';
import { useImportInbox, useImportAccounts, useConfirmInboxRow, useDismissInboxRow } from '@/hooks/use-feoh-import';
import type { ImportedTransaction } from '@/lib/types';
import { ApiError } from '@/api/client';
import { EntityList, ListRow } from '@/components/patterns/entity-list';
import { Select } from '@/components/ui/select';


/**
 * The shared `formatMoney` is fixed to the household's display currency; an
 * imported line carries ITS OWN currency (that is the whole point of the
 * foreign-currency rule), so format with the row's code and fall back to a
 * plain decimal + code for codes Intl does not know.
 */
export function formatAmount(amount: string | number, currency: string, localeCode: string): string {
  const n = Number(amount);
  try {
    return new Intl.NumberFormat(localeCode, { style: 'currency', currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

interface Props { householdCurrency: string }

function InboxRow({ row, householdCurrency, mappedAccountId }: { row: ImportedTransaction; householdCurrency: string; mappedAccountId: string | undefined }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { formatDate, locale } = useFormatters();
  const localeCode = locale.code ?? 'en-US';
  const envelopes = useEnvelopes().data?.data ?? [];
  const accounts = useAccounts().data?.data ?? [];
  const confirm = useConfirmInboxRow();
  const dismiss = useDismissInboxRow();
  const [envelopeId, setEnvelopeId] = useState('');
  const [accountId, setAccountId] = useState('');

  const foreign = row.currency !== householdCurrency;
  const unmapped = !mappedAccountId;
  const canBook = !foreign && envelopeId !== '' && (!unmapped || accountId !== '');

  const book = async () => {
    try {
      await confirm.mutateAsync({ id: row.id, input: unmapped ? { envelopeId, accountId } : { envelopeId } });
    } catch (e) {
      toast(e instanceof ApiError ? e.message : (e as Error).message, 'error');
    }
  };

  const dismissRow = async () => {
    try {
      await dismiss.mutateAsync(row.id);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : (e as Error).message, 'error');
    }
  };

  return (
    <ListRow
      wrap
      className="items-baseline gap-2 border-tan bg-transparent p-3"
      primary={<span className="font-medium">{row.payee}</span>}
      secondary={<>{formatDate(row.date)}{row.memo ? ` · ${row.memo}` : ''}</>}
      trailing={(
        <div className="flex items-center gap-2">
          <Badge variant="outline">{t(`feoh.import.inbox.${row.direction}`)}</Badge>
          <span className="font-mono">{row.direction === 'out' ? '−' : '+'}{formatAmount(row.amount, row.currency, localeCode)}</span>
        </div>
      )}
    >
      <div className="space-y-2">
        {foreign && (
          <p className="text-sm text-warning">{t('feoh.import.inbox.foreignCurrency', { currency: row.currency, household: householdCurrency })}</p>
        )}
        {!foreign && unmapped && (
          <p className="text-sm text-warning">{t('feoh.import.inbox.unmapped', { source: row.sourceAccountId })}</p>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="space-y-1">
            <Label htmlFor={`env-${row.id}`}>{t('feoh.import.inbox.envelope')}</Label>
            <Select id={`env-${row.id}`} value={envelopeId} onChange={(e) => setEnvelopeId(e.target.value)} disabled={foreign}>
              <option value="">{t('feoh.import.inbox.pickEnvelope')}</option>
              {envelopes.map((en) => <option key={en.id} value={en.id}>{en.name}</option>)}
            </Select>
          </div>
          {unmapped && !foreign && (
            <div className="space-y-1">
              <Label htmlFor={`acc-${row.id}`}>{t('feoh.import.inbox.account')}</Label>
              <Select id={`acc-${row.id}`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">{t('feoh.import.inbox.pickAccount')}</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
          )}
          <div className="flex gap-2">
            <Button size="sm" onClick={book} disabled={!canBook || confirm.isPending}>{t('feoh.import.inbox.book')}</Button>
            <Button size="sm" variant="outline" onClick={dismissRow} disabled={dismiss.isPending}>{t('feoh.import.inbox.dismiss')}</Button>
          </div>
        </div>
      </div>
    </ListRow>
  );
}

export default function ImportInbox({ householdCurrency }: Props) {
  const { t } = useTranslation();
  const inbox = useImportInbox({ status: 'pending', limit: 50 });
  const mappings = useImportAccounts().data?.data ?? [];
  const accountFor = new Map(mappings.map((m) => [m.sourceAccountId, m.accountId]));
  const rows = inbox.data?.data ?? [];

  return (
    <div className="space-y-3">
      <h4 className="font-medium">{t('feoh.import.inbox.title')}</h4>
      <EntityList
        items={rows}
        getKey={(row) => row.id}
        empty={{ compact: true, title: t('feoh.import.inbox.empty') }}
        className="space-y-2"
        renderItem={(row) => (
          <InboxRow row={row} householdCurrency={householdCurrency} mappedAccountId={accountFor.get(row.sourceAccountId)} />
        )}
      />
    </div>
  );
}
