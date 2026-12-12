import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Key, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose, DialogFooter } from '@/components/ui/dialog';
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '@/hooks/use-api-keys';
import { useToast } from '@/components/ui/toast';
import { useFormatters } from '@/hooks/use-formatters';
import type { ApiKey } from '@/lib/types';

interface Props {
  /**
   * Never set today — the profile page gives admins and adults full
   * self-service on their OWN keys (the endpoint is self-scoped). Honoured anyway.
   */
  readOnly?: boolean;
}

export default function ApiKeysPanel({ readOnly = false }: Props) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { formatDate } = useFormatters();
  const { data, isLoading } = useApiKeys();
  const create = useCreateApiKey();
  const revoke = useRevokeApiKey();
  const keys = data?.data ?? [];

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => () => setCreatedKey(null), []);

  const handleCreate = async () => {
    if (!name.trim()) return;
    const res = await create.mutateAsync(name.trim());
    setCreatedKey(res.data.key); // raw key returned once
    setName('');
    setShowCreate(false);
    toast(t('settings.apiKeys.created'), 'success');
  };

  const handleCopy = async () => {
    if (!createdKey) return;
    await navigator.clipboard.writeText(createdKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRevoke = async (id: string, keyName: string) => {
    if (!confirm(t('settings.apiKeys.revokeConfirm', { name: keyName }))) return;
    await revoke.mutateAsync(id);
    toast(t('settings.apiKeys.revoked'), 'success');
  };

  // The member's own keys in the API's order; no sort control (none existed).
  const columns: Column<ApiKey>[] = [
    { id: 'name', header: t('settings.apiKeys.headerName'), cell: (k) => k.name },
    { id: 'prefix', header: t('settings.apiKeys.headerPrefix'), cell: (k) => <code className="text-xs bg-linen px-1.5 py-0.5 rounded">{k.prefix}…</code> },
    {
      id: 'lastUsed', header: t('settings.apiKeys.headerLastUsed'), className: 'text-ash',
      cell: (k) => k.lastUsedAt ? <time dateTime={k.lastUsedAt}>{formatDate(k.lastUsedAt)}</time> : t('settings.apiKeys.never'),
    },
  ];
  if (!readOnly) {
    columns.push({
      id: 'actions', header: t('common.actions'), hideHeader: true, className: 'w-12',
      cell: (k) => (
        <Button variant="ghost" size="icon" className="text-danger" aria-label={t('settings.apiKeys.revokeLabel', { name: k.name })}
          onClick={() => handleRevoke(k.id, k.name)} disabled={revoke.isPending}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      ),
    });
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-sm text-ash">{t('settings.apiKeys.mintPrefix')} <code className="text-xs">he_</code> {t('settings.apiKeys.mintSuffix')}</p>
        {!readOnly && (
          <Button size="sm" onClick={() => setShowCreate(true)}><Plus className="h-4 w-4" /> {t('settings.apiKeys.newKey')}</Button>
        )}
      </div>
      <DataTable
        columns={columns}
        rows={keys}
        getRowKey={(k) => k.id}
        loading={isLoading}
        empty={<EmptyState compact className="items-center py-4 text-center" title={t('settings.apiKeys.none')} />}
        caption={t('settings.apiKeys.title')}
      />

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t('settings.apiKeys.createTitle')}</DialogTitle><DialogClose onClose={() => setShowCreate(false)} /></DialogHeader>
          <div className="space-y-1">
            <Label htmlFor="keyName">{t('settings.apiKeys.nameLabel')}</Label>
            <Input id="keyName" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('settings.apiKeys.namePlaceholder')} autoFocus />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>{t('settings.apiKeys.cancel')}</Button>
            <Button onClick={handleCreate} disabled={!name.trim() || create.isPending}>{t('settings.apiKeys.create')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!createdKey} onOpenChange={(open) => !open && setCreatedKey(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Key className="h-5 w-5 text-ember" /> {t('settings.apiKeys.created')}</DialogTitle>
            <DialogClose onClose={() => setCreatedKey(null)} />
          </DialogHeader>
          <div className="space-y-4">
            <div className="bg-amber/10 border border-amber/40 rounded-lg p-3 text-sm text-ink">{t('settings.apiKeys.copyWarning')}</div>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-linen px-3 py-2 rounded-lg text-sm font-mono break-all">{createdKey}</code>
              <Button variant="outline" size="icon" onClick={handleCopy}>{copied ? <Check className="h-4 w-4 text-sage" /> : <Copy className="h-4 w-4" />}</Button>
            </div>
          </div>
          <DialogFooter><Button onClick={() => setCreatedKey(null)}>{t('settings.apiKeys.done')}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
