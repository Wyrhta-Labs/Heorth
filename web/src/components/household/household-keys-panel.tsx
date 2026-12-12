import { useTranslation } from 'react-i18next';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Badge } from '@/components/ui/badge';
import { MemberAvatar } from '@/components/ui/member-avatar';
import { DataTable, type Column } from '@/components/ui/data-table';
import { useHouseholdKeys, useRevokeHouseholdKey } from '@/hooks/use-api-keys';
import { useToast } from '@/components/ui/toast';
import { Skeleton } from '@/components/ui/skeleton';
import { useFormatters } from '@/hooks/use-formatters';
import { isStaleKey } from '@/lib/api-key-staleness';
import type { HouseholdApiKey } from '@/lib/types';

interface Props {
  /** Never set by the registry today (the tab is admin-only); honoured anyway. */
  readOnly?: boolean;
}

/** Group keys by owner, keeping the API's order (by member name, then age). */
function byMember(keys: HouseholdApiKey[]): Array<{ member: HouseholdApiKey['member']; keys: HouseholdApiKey[] }> {
  const groups = new Map<string, { member: HouseholdApiKey['member']; keys: HouseholdApiKey[] }>();
  for (const key of keys) {
    const group = groups.get(key.member.id) ?? { member: key.member, keys: [] };
    group.keys.push(key);
    groups.set(key.member.id, group);
  }
  return [...groups.values()];
}

/**
 * Admin overview of every member's API keys: spot forgotten ones and revoke
 * them. The secret is never shown here — members mint and copy their own keys
 * on their profile.
 */
export default function HouseholdKeysPanel({ readOnly = false }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { formatDate } = useFormatters();
  const { data, isLoading } = useHouseholdKeys();
  const revoke = useRevokeHouseholdKey();
  const groups = byMember(data?.data ?? []);

  const handleRevoke = async (key: HouseholdApiKey) => {
    if (!confirm(t('settings.householdKeys.revokeConfirm', { member: key.member.displayName, name: key.name }))) return;
    await revoke.mutateAsync(key.id);
    toast(t('settings.apiKeys.revoked'), 'success');
  };

  // One table per member section, in the API's order (member name, then age).
  // No sort control: re-sorting inside a group would fight that order.
  const columns: Column<HouseholdApiKey>[] = [
    { id: 'name', header: t('settings.apiKeys.headerName'), cell: (k) => k.name },
    { id: 'prefix', header: t('settings.apiKeys.headerPrefix'), cell: (k) => <code className="text-xs bg-linen px-1.5 py-0.5 rounded">{k.prefix}…</code> },
    { id: 'created', header: t('settings.householdKeys.headerCreated'), className: 'text-ash', cell: (k) => <time dateTime={k.createdAt}>{formatDate(k.createdAt)}</time> },
    {
      id: 'lastUsed', header: t('settings.apiKeys.headerLastUsed'), className: 'text-ash',
      cell: (k) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          {k.lastUsedAt ? <time dateTime={k.lastUsedAt}>{formatDate(k.lastUsedAt)}</time> : t('settings.apiKeys.never')}
          {isStaleKey(k) && (
            <Badge variant="warning" title={t('settings.householdKeys.staleHint')}>{t('settings.householdKeys.stale')}</Badge>
          )}
        </span>
      ),
    },
  ];
  if (!readOnly) {
    columns.push({
      id: 'actions', header: t('common.actions'), hideHeader: true, className: 'w-12',
      cell: (k) => (
        <Button
          variant="ghost" size="icon" className="text-danger"
          aria-label={t('settings.householdKeys.revokeLabel', { name: k.name })}
          onClick={() => handleRevoke(k)} disabled={revoke.isPending}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      ),
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ash">{t('settings.householdKeys.intro')}</p>
      {isLoading ? (
        <Skeleton variant="table" columns={5} />
      ) : groups.length === 0 ? (
        <EmptyState compact className="items-center py-4 text-center" title={t('settings.householdKeys.none')} />
      ) : (
        groups.map(({ member, keys }) => (
          <section key={member.id} aria-labelledby={`keys-${member.id}`}>
            <div className="flex items-center gap-2 mb-1">
              <MemberAvatar name={member.displayName} color={member.avatarColor} size="sm" />
              <h3 id={`keys-${member.id}`} className="font-medium text-ink">{member.displayName}</h3>
              <span className="text-sm text-ash">{t('settings.householdKeys.keyCount', { count: keys.length })}</span>
            </div>
            <DataTable
              columns={columns}
              rows={keys}
              getRowKey={(k) => k.id}
              caption={t('settings.householdKeys.tableCaption', { name: member.displayName })}
            />
          </section>
        ))
      )}
    </div>
  );
}
