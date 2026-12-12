import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useEnvelopes } from '@/hooks/use-feoh';
import { useImportRules, useCreateRule, useUpdateRule, useDeleteRule } from '@/hooks/use-feoh-import';
import { EntityList, ListRow } from '@/components/patterns/entity-list';
import { Select } from '@/components/ui/select';


export default function ImportRules() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const rules = useImportRules().data?.data ?? [];
  const envelopes = useEnvelopes().data?.data ?? [];
  const envelopeName = new Map(envelopes.map((e) => [e.id, e.name]));
  const create = useCreateRule();
  const update = useUpdateRule();
  const remove = useDeleteRule();
  const [pattern, setPattern] = useState('');
  const [envelopeId, setEnvelopeId] = useState('');
  const [priority, setPriority] = useState('0');

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pattern.trim() || !envelopeId) return;
    try {
      await create.mutateAsync({ pattern: pattern.trim(), envelopeId, priority: Number(priority) || 0 });
      setPattern(''); setPriority('0');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-3">
      <h4 className="font-medium">{t('feoh.import.rules.title')}</h4>
      <p className="text-sm text-muted">{t('feoh.import.rules.intro')}</p>
      <EntityList
        items={rules}
        getKey={(r) => r.id}
        empty={{ compact: true, title: t('feoh.import.rules.empty') }}
        className="space-y-0 divide-y divide-tan"
        renderItem={(r) => (
          <ListRow
            wrap
            className="justify-between gap-2 rounded-none border-0 bg-transparent px-2 py-2"
            primary={(
              <span className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-mono text-sm">{r.pattern}</span>
                <span className="text-sm">→ {envelopeName.get(r.envelopeId) ?? r.envelopeId}</span>
                <span className="text-xs text-muted">{t('feoh.import.rules.priority')} {r.priority}</span>
              </span>
            )}
            trailing={(
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => update.mutate({ id: r.id, input: { enabled: !r.enabled } }, { onError: (e) => toast((e as Error).message, 'error') })}
                >
                  {r.enabled ? t('feoh.import.rules.enabled') : t('feoh.import.rules.disabled')}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => remove.mutate(r.id, { onError: (e) => toast((e as Error).message, 'error') })}
                >
                  {t('feoh.import.rules.remove')}
                </Button>
              </div>
            )}
          />
        )}
      />
      <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
        <div className="space-y-1">
          <Label htmlFor="rule-pattern">{t('feoh.import.rules.pattern')}</Label>
          <Input id="rule-pattern" value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder={t('feoh.import.rules.patternPlaceholder')} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="rule-envelope">{t('feoh.import.rules.envelope')}</Label>
          <Select id="rule-envelope" value={envelopeId} onChange={(e) => setEnvelopeId(e.target.value)}>
            <option value="">{t('feoh.import.inbox.pickEnvelope')}</option>
            {envelopes.map((en) => <option key={en.id} value={en.id}>{en.name}</option>)}
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="rule-priority">{t('feoh.import.rules.priority')}</Label>
          <Input id="rule-priority" type="number" value={priority} onChange={(e) => setPriority(e.target.value)} />
        </div>
        <Button type="submit" size="sm" disabled={!pattern.trim() || !envelopeId || create.isPending}>{t('feoh.import.rules.add')}</Button>
      </form>
    </div>
  );
}
