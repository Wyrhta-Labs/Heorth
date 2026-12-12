import { useState } from 'react';
import { Plus, Settings2, RefreshCw, ListTree } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { SectionTitle, toneCard } from '@/components/ui/section-tone';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { CheckboxRow } from '@/components/ui/checkbox-row';
import { EntityList, ListRow } from '@/components/patterns/entity-list';
import { useToast } from '@/components/ui/toast';
import { retryOf } from '@/lib/query-error';
import { useFormatters } from '@/hooks/use-formatters';
import {
  useTasks, useAvailableLists, useAllowlist, useCompleteTask, useCreateTask, useSetAllowlist, useSetHouseholdList,
} from '@/hooks/use-tasks';
import { useWhoami } from '@/hooks/use-household';
import { useHouseholdZone } from '@/hooks/use-household-zone';
import { PROVIDERS } from '@/lib/providers';
import type { AvailableTaskList, Task } from '@/lib/types';

type Bucket = 'overdue' | 'soon' | 'someday';

function bucketOf(t: Task, now: number): Bucket {
  if (!t.dueAt) return 'someday';
  const due = new Date(t.dueAt).getTime();
  if (due < now) return 'overdue';
  return 'soon';
}

export default function TasksPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  // Due dates are the household's: not shown until its zone is known.
  const { zone, ready } = useHouseholdZone();
  const BUCKET_LABELS: Record<Bucket, string> = {
    overdue: t('tasks.bucket.overdue'),
    soon: t('tasks.bucket.soon'),
    someday: t('tasks.bucket.someday'),
  };
  const [title, setTitle] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const { toast } = useToast();

  const openQuery = useTasks({ status: 'open' });
  const complete = useCompleteTask();
  const create = useCreateTask();

  const retry = retryOf(openQuery);
  if (retry) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('tasks.pageTitle')} />
        <ErrorState message={t('tasks.loadError')} onRetry={retry} />
      </div>
    );
  }

  const tasks = openQuery.data?.data ?? [];
  const now = Date.now();
  const buckets: Record<Bucket, Task[]> = { overdue: [], soon: [], someday: [] };
  for (const task of tasks) buckets[bucketOf(task, now)].push(task);

  const onAdd = async () => {
    const value = title.trim();
    if (!value) return;
    try {
      await create.mutateAsync({ title: value });
      setTitle('');
      toast(t('capture.taskAdded'), 'success');
    } catch (e) {
      toast((e as Error).message || t('capture.couldNotAddTask'), 'error');
    }
  };

  const onToggle = async (task: Task) => {
    try {
      await complete.mutateAsync({ id: task.id, completed: true });
    } catch (e) {
      toast((e as Error).message || t('today.couldNotUpdateTask'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tasks.pageTitle')}
        actions={(
          <Button variant="secondary" size="sm" onClick={() => setShowSettings((s) => !s)}>
            <Settings2 className="h-4 w-4 mr-1" /> {t('tasks.lists')}
          </Button>
        )}
      />

      {showSettings && <ListSettings />}

      <div className="flex gap-2">
        <Input
          placeholder={t('tasks.addPlaceholder')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') void onAdd(); }}
        />
        <Button onClick={() => void onAdd()} disabled={create.isPending || !title.trim()}>
          <Plus className="h-4 w-4 mr-1" /> {t('tasks.add')}
        </Button>
      </div>

      {tasks.length === 0 && <EmptyState title={t('tasks.noOpenTasksHint')} />}

      {(['overdue', 'soon', 'someday'] as Bucket[]).map((b) =>
        buckets[b].length > 0 ? (
          <section key={b} className="space-y-2">
            <h2 className={`text-sm font-semibold uppercase tracking-wide ${b === 'overdue' ? 'text-danger' : 'text-muted'}`}>
              {BUCKET_LABELS[b]}
            </h2>
            <EntityList
              items={buckets[b]}
              getKey={(task) => task.id}
              renderItem={(task) => (
                <ListRow
                  leading={(
                    // The wrapper widens only the checkbox's own hit area to 44px on
                    // touch; the title is deliberately not a completion target.
                    // Vertically it reaches into the 44px row; horizontally it
                    // takes 12px each side (the row's 12px padding on the left,
                    // the 12px gap on the right), so it ends where the title
                    // begins and never overlaps it.
                    <label data-touch-target className="flex shrink-0 items-center justify-center pointer-coarse:-mx-3 pointer-coarse:-my-3.5 pointer-coarse:size-11">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-line-strong accent-ember"
                        checked={false}
                        onChange={() => void onToggle(task)}
                        aria-label={t('tasks.completeAria', { title: task.title })}
                      />
                    </label>
                  )}
                  primary={<span className="text-sm">{task.title}</span>}
                  trailing={(
                    <>
                      {ready && task.dueAt && (
                        <span className={`text-xs ${b === 'overdue' ? 'text-danger' : 'text-muted'}`}>
                          {formatDate(task.dueAt, zone)}
                        </span>
                      )}
                      {task.listName && (
                        <span className="text-xs rounded bg-surface-3 px-2 py-0.5 text-muted">{task.listName}</span>
                      )}
                    </>
                  )}
                />
              )}
            />
          </section>
        ) : null,
      )}
    </div>
  );
}

function providerName(provider: string): string {
  return PROVIDERS.find((p) => p.id === provider)?.nameKey ?? provider;
}

function ListSettings() {
  const { t } = useTranslation();
  const listsQuery = useAvailableLists(true);
  const allowlistQuery = useAllowlist(true);
  const setAllowlist = useSetAllowlist();
  const setHouseholdList = useSetHouseholdList();
  const whoamiQuery = useWhoami();
  const { toast } = useToast();

  const lists = listsQuery.data?.data ?? [];
  const allowlist = allowlistQuery.data?.data ?? [];
  const role = whoamiQuery.data?.data.role;
  const canDesignate = role === 'admin' || role === 'adult';

  const householdListId = (provider: string): string | undefined =>
    allowlist.find((a) => a.provider === provider && a.isHousehold)?.listId;

  const byProvider = lists.reduce<Record<string, AvailableTaskList[]>>((acc, l) => {
    (acc[l.provider] ??= []).push(l);
    return acc;
  }, {});

  const toggle = async (provider: string, listId: string, enabled: boolean) => {
    const next = lists
      .filter((l) => (l.provider === provider && l.id === listId ? enabled : l.enabled))
      .map((l) => ({ provider: l.provider, listId: l.id }));
    try {
      await setAllowlist.mutateAsync(next);
      toast(t('tasks.syncedListsUpdated'), 'success');
    } catch (e) {
      toast((e as Error).message || t('tasks.couldNotUpdateLists'), 'error');
    }
  };

  const designate = async (provider: string, listId: string) => {
    try {
      await setHouseholdList.mutateAsync({ provider, listId });
      toast(t('tasks.householdListUpdated'), 'success');
    } catch (e) {
      toast((e as Error).message || t('tasks.couldNotUpdateHouseholdList'), 'error');
    }
  };

  return (
    <Card className={toneCard('sky', 2)}>
      <CardHeader className="flex-row items-center justify-between">
        <SectionTitle icon={ListTree} tone="sky">{t('tasks.syncedListsTitle')}</SectionTitle>
        <Button size="sm" variant="ghost" onClick={() => listsQuery.refetch()} disabled={listsQuery.isFetching}>
          <RefreshCw className="h-4 w-4" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {listsQuery.isError && (
          <p className="text-sm text-danger">
            {t('tasks.listsLoadError')}
          </p>
        )}
        {!listsQuery.isError && lists.length === 0 && (
          <EmptyState compact title={t('tasks.noListsFound')} />
        )}
        {Object.entries(byProvider).map(([provider, providerLists]) => (
          <div key={provider} className="space-y-2">
            <h3 className="text-sm font-semibold text-ink">{t(providerName(provider), { defaultValue: provider })}</h3>
            {providerLists.map((l) => (
              <div key={l.id} className="flex items-center gap-3 text-sm">
                <CheckboxRow
                  rowClassName="flex-1"
                  label={l.name}
                  checked={l.enabled}
                  onChange={(e) => void toggle(l.provider, l.id, e.target.checked)}
                />
                {canDesignate && l.enabled && (
                  <CheckboxRow
                    type="radio"
                    rowClassName="gap-1 text-xs text-muted"
                    name={`household-list-${provider}`}
                    label={t('tasks.householdListLabel')}
                    checked={householdListId(provider) === l.id}
                    onChange={() => void designate(l.provider, l.id)}
                  />
                )}
              </div>
            ))}
          </div>
        ))}
        <p className="pt-1 text-xs text-muted">
          {t('tasks.syncHint')}
        </p>
      </CardContent>
    </Card>
  );
}
