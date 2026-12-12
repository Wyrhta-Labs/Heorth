import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { PageHeader } from '@/components/ui/page-header';
import { ErrorState } from '@/components/ui/error-state';
import { FilterBar } from '@/components/patterns/filter-bar';
import { retryOf } from '@/lib/query-error';
import { usePersistedState } from '@/hooks/use-persisted-state';
import { useConnections, useLibraryItems } from '@/hooks/use-library';
import ConnectionsPanel from '@/components/library/connections-panel';
import ConnectDialog from '@/components/library/connect-dialog';
import Shelf from '@/components/library/shelf';
import ItemDetail from '@/components/library/item-detail';
import type { LibraryItem, LibraryMediaType, LibraryItemStatus, LibraryList } from '@/lib/types';

const TYPES: LibraryMediaType[] = ['book', 'ebook', 'movie', 'series'];
const STATUSES: LibraryItemStatus[] = ['unread', 'reading', 'read', 'watching', 'watched'];
const LISTS: LibraryList[] = ['later', 'favorites'];
/** The server's page cap; the shelf loads one page. */
const LIBRARY_LIMIT = 200;

// A remembered filter is '' (all) or one of the options this page still offers.
const filterOf = (opts: readonly string[]) => z.string().refine((v) => v === '' || opts.includes(v));
const TypeFilter = filterOf(TYPES);
const StatusFilter = filterOf(STATUSES);
const ListFilter = filterOf(LISTS);

export default function LibraryPage() {
  const { t } = useTranslation();
  const [connectOpen, setConnectOpen] = useState(false);
  const [selected, setSelected] = useState<LibraryItem | null>(null);
  const [mediaType, setMediaType] = usePersistedState('library:mediaType', TypeFilter, '');
  const [status, setStatus] = usePersistedState('library:status', StatusFilter, '');
  const [list, setList] = usePersistedState('library:list', ListFilter, '');
  const [q, setQ] = useState('');

  const connectionsQuery = useConnections();
  const itemsQuery = useLibraryItems({
    mediaType: mediaType || undefined, status: status || undefined, list: list || undefined,
    tag: undefined, limit: LIBRARY_LIMIT,
  });
  const retry = retryOf(connectionsQuery, itemsQuery);

  if (retry) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('library.pageTitle')} />
        <ErrorState message={t('library.loadError')} onRetry={retry} />
      </div>
    );
  }

  const connections = connectionsQuery.data?.data ?? [];
  const allItems = itemsQuery.data?.data ?? [];
  const items = q ? allItems.filter((i) =>
    i.title.toLowerCase().includes(q.toLowerCase()) ||
    i.creators.some((cr) => cr.toLowerCase().includes(q.toLowerCase()))) : allItems;

  // The search runs over the loaded entries only (one request, at most
  // LIBRARY_LIMIT), so the count says so, and says when the shelf holds more
  // than were loaded. meta.total is the server's count for the same filters.
  const loaded = allItems.length;
  const serverTotal = itemsQuery.data?.meta.total ?? loaded;
  const count = itemsQuery.data === undefined
    ? undefined
    : serverTotal > loaded
      ? t('library.countCapped', { count: items.length, loaded, total: serverTotal })
      : t('library.count', { count: items.length, loaded });

  // The library has no paging: one request per filter set.
  const resetFilters = () => {
    setMediaType('');
    setStatus('');
    setList('');
    setQ('');
  };

  function dropdown<T extends LibraryMediaType | LibraryItemStatus | LibraryList>(
    value: string,
    set: (v: string) => void,
    opts: readonly T[],
    label: string,
    allLabel: string,
    labelOf: (o: T) => string,
  ) {
    return (
      <Select value={value} onChange={(e) => set(e.target.value)} aria-label={label} className="w-auto">
        <option value="">{allLabel}</option>
        {opts.map((o) => <option key={o} value={o}>{labelOf(o)}</option>)}
      </Select>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('library.pageTitle')}
        actions={<Button onClick={() => setConnectOpen(true)}><Plus className="h-4 w-4 mr-1" /> {t('library.connect')}</Button>}
      />

      <ConnectionsPanel connections={connections} />

      <FilterBar
        search={{ value: q, onChange: setQ, label: t('library.searchPlaceholder'), placeholder: t('library.searchPlaceholder') }}
        count={count}
        onReset={resetFilters}
        active={mediaType !== '' || status !== '' || list !== '' || q !== ''}
      >
        {dropdown(mediaType, setMediaType, TYPES, t('library.filters.typeLabel'), t('library.filters.allTypes'), (o) => t(`library.mediaType.${o}`))}
        {dropdown(status, setStatus, STATUSES, t('library.filters.statusLabel'), t('library.filters.allStatuses'), (o) => t(`library.status.${o}`))}
        {dropdown(list, setList, LISTS, t('library.filters.listLabel'), t('library.filters.allLists'), (o) => t(`library.list.${o}`))}
      </FilterBar>

      <Shelf items={items} onOpen={setSelected} />

      <ConnectDialog open={connectOpen} onClose={() => setConnectOpen(false)} />
      <ItemDetail item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
