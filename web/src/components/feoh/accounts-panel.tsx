import { useState } from 'react';
import { ChevronDown, ChevronUp, Landmark } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { SectionTitle, toneCard } from '@/components/ui/section-tone';
import { Button } from '@/components/ui/button';
import { useAccounts, useLedgerPages } from '@/hooks/use-feoh';
import { useFormatters } from '@/hooks/use-formatters';
import LedgerView from '@/components/feoh/ledger-view';
import ReconcileDialog from '@/components/feoh/reconcile-dialog';
import type { Account } from '@/lib/types';

interface RowProps {
  account: Account;
  expanded: boolean;
  onToggle: () => void;
}

function AccountRow({ account, expanded, onToggle }: RowProps) {
  const { t } = useTranslation();
  const { formatMoney } = useFormatters();
  // The header balance and the expanded LedgerView read ONE paged query, so
  // they share its offset-0 request and cache entry: expanding the row sends
  // nothing while this page is fresh, and a reconciliation reloads it once.
  const { meta: ledgerMeta } = useLedgerPages(account.id);
  const endBalance = ledgerMeta?.endBalance;
  const [reconcileOpen, setReconcileOpen] = useState(false);

  return (
    <div className="rounded-lg border border-tan bg-card">
      <div className="flex items-center justify-between px-3 py-2">
        <button type="button" className="flex flex-1 items-center gap-2 text-left" onClick={onToggle}>
          {expanded ? <ChevronUp className="h-4 w-4 text-ash" /> : <ChevronDown className="h-4 w-4 text-ash" />}
          <span className="text-sm font-medium text-ink">{account.name}</span>
        </button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-ink">{endBalance !== undefined ? formatMoney(endBalance) : '…'}</span>
          {account.kind === 'asset' && (
            <Button variant="outline" size="sm" onClick={() => setReconcileOpen(true)}>
              {t('feoh.accounts.reconcile')}
            </Button>
          )}
        </div>
      </div>
      {expanded && (
        <div className="border-t border-tan px-3 py-2">
          <LedgerView accountId={account.id} />
        </div>
      )}
      {account.kind === 'asset' && (
        <ReconcileDialog open={reconcileOpen} onOpenChange={setReconcileOpen} accountId={account.id} />
      )}
    </div>
  );
}

export default function AccountsPanel() {
  const { t } = useTranslation();
  const acctQuery = useAccounts();
  const accounts = acctQuery.data?.data ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <Card className={toneCard('amber', 3)}>
      <CardHeader className="pb-3"><SectionTitle icon={Landmark} tone="amber">{t('feoh.accounts.title')}</SectionTitle></CardHeader>
      <CardContent className="space-y-2">
        {accounts.map((a) => (
          <AccountRow
            key={a.id}
            account={a}
            expanded={expandedId === a.id}
            onToggle={() => setExpandedId((cur) => (cur === a.id ? null : a.id))}
          />
        ))}
      </CardContent>
    </Card>
  );
}
