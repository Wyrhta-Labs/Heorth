import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/components/ui/toast';
import { useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/constants';
import { useMembers } from '@/hooks/use-household';
import { useIntegrationsStatus } from '@/hooks/use-m365';
import { triggerIntegrationsSync } from '@/api/m365';
import { useFormatters } from '@/hooks/use-formatters';
import type { Member } from '@/lib/types';
import type { IntegrationConnection } from '@/api/m365';
import type { FeedStatus } from '@/lib/hearth';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';

interface Props {
  /** Presentation only — `POST /integrations/sync` is admin-gated server-side. */
  readOnly?: boolean;
}

/**
 * Household-wide overview of integration connections (any provider) and their
 * feed health, plus a manual "sync now" trigger. Who may mount this panel is
 * the caller's decision; `readOnly` hides the sync trigger for a viewer who
 * may not trigger a sync (`POST /integrations/sync` is admin-gated
 * server-side). Reads the raw `connections` array from `GET
 * /integrations/status`, joined against the raw member list for display
 * names — the neutral `ProviderConnection` shape used on /profile does not
 * apply here. Members without a connection are deliberately not listed. Each
 * row now carries a `provider` field, since with two providers a bare list of
 * account labels no longer says which service a dead connection belongs to.
 */
export default function ConnectionsPanel({ readOnly = false }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { formatDate, formatTime } = useFormatters();
  const membersQuery = useMembers();
  const statusQuery = useIntegrationsStatus();
  const [syncing, setSyncing] = useState(false);

  const membersById = new Map<string, Member>((membersQuery.data?.data ?? []).map((m) => [m.id, m]));
  const connections = statusQuery.data?.data.connections ?? [];
  const feeds = statusQuery.data?.data.feeds ?? [];

  const syncNow = async () => {
    setSyncing(true);
    try {
      const res = await triggerIntegrationsSync();
      const count = res.data.results.length;
      toast(t('settings.connectionsPanel.syncSummary', { count }), 'success');
      qc.invalidateQueries({ queryKey: QUERY_KEYS.integrationsStatus });
    } catch (e) {
      toast((e as Error).message || t('settings.connectionsPanel.syncFailed'), 'error');
    } finally {
      setSyncing(false);
    }
  };

  const lastSync = (iso: string | null) => (iso ? `${formatDate(iso)} ${formatTime(iso)}` : t('settings.connectionsPanel.none'));
  const syncTime = (iso: string | null) => (iso ? <time dateTime={iso}>{lastSync(iso)}</time> : lastSync(iso));
  const statusLabel = (status: string) => t(`settings.connectionsPanel.status.${status}`, { defaultValue: status });

  // A failed request with no earlier answer; a failed background refetch keeps the last data.
  const failed = statusQuery.isError && !statusQuery.data;

  // Read-only health overview in the API's order; nothing to sort today.
  const connectionColumns: Column<IntegrationConnection>[] = [
    { id: 'member', header: t('settings.connectionsPanel.member'), cell: (c) => membersById.get(c.memberId)?.displayName ?? c.memberId },
    { id: 'provider', header: t('settings.connectionsPanel.provider'), cell: (c) => <Badge variant="outline">{c.provider}</Badge> },
    { id: 'account', header: t('settings.connectionsPanel.account'), cell: (c) => c.accountLabel },
    { id: 'status', header: t('settings.connectionsPanel.statusHeader'), cell: (c) => statusLabel(c.status) },
    { id: 'lastSync', header: t('settings.connectionsPanel.lastSync'), cell: (c) => syncTime(c.lastRefreshSuccessAt) },
    { id: 'lastError', header: t('settings.connectionsPanel.lastError'), cell: (c) => c.lastRefreshError ?? t('settings.connectionsPanel.none') },
  ];
  const feedColumns: Column<FeedStatus>[] = [
    { id: 'feed', header: t('settings.connectionsPanel.feed'), className: 'break-all', cell: (f) => f.feedKey },
    {
      id: 'status', header: t('settings.connectionsPanel.feedStatus'),
      cell: (f) => f.consecutiveFailures > 0
        ? <Badge variant="destructive">{t('settings.connectionsPanel.feedFailing')}</Badge>
        : <Badge variant="success">{t('settings.connectionsPanel.feedOk')}</Badge>,
    },
    { id: 'lastSync', header: t('settings.connectionsPanel.lastSync'), cell: (f) => syncTime(f.lastSuccessAt) },
    { id: 'lastError', header: t('settings.connectionsPanel.lastError'), cell: (f) => f.lastError ?? t('settings.connectionsPanel.none') },
    { id: 'failures', header: t('settings.connectionsPanel.consecutiveFailures'), numeric: true, cell: (f) => f.consecutiveFailures },
  ];

  return (
    <div className="space-y-4">
      {!readOnly && (
        <div className="flex justify-end">
          <Button size="sm" onClick={syncNow} disabled={syncing}>
            <RefreshCw className="h-4 w-4 mr-1" /> {t('settings.connectionsPanel.syncNow')}
          </Button>
        </div>
      )}

      {failed ? (
        // No answer yet: neither list may claim to be empty. One shared retry.
        <ErrorState compact message={t('common.loadFailed')} onRetry={() => void statusQuery.refetch()} />
      ) : (<>
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">{t('settings.connectionsPanel.title')}</CardTitle></CardHeader>
          <CardContent>
            <DataTable
              columns={connectionColumns}
              rows={connections}
              getRowKey={(c) => `${c.memberId}:${c.provider}`}
              loading={statusQuery.isLoading}
              empty={<EmptyState compact title={t('settings.connectionsPanel.noConnections')} />}
              caption={t('settings.connectionsPanel.title')}
              density="compact"
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">{t('settings.connectionsPanel.feedsTitle')}</CardTitle></CardHeader>
          <CardContent>
            <DataTable
              columns={feedColumns}
              rows={feeds}
              getRowKey={(f) => f.feedKey}
              loading={statusQuery.isLoading}
              empty={<EmptyState compact title={t('settings.connectionsPanel.noFeeds')} />}
              rowClassName={(f) => (f.consecutiveFailures > 0 ? 'bg-danger-bg' : undefined)}
              caption={t('settings.connectionsPanel.feedsTitle')}
              density="compact"
            />
          </CardContent>
        </Card>
      </>)}
    </div>
  );
}
