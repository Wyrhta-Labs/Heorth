import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { CheckboxRow } from '@/components/ui/checkbox-row';
import { FilterBar } from '@/components/patterns/filter-bar';
import { retryOf } from '@/lib/query-error';
import { cn } from '@/lib/utils';
import { shadeFor, toneCard } from '@/components/ui/section-tone';
import { useFormatters } from '@/hooks/use-formatters';
import { usePersistedState } from '@/hooks/use-persisted-state';
import { useEthelAssetPages, useCreateAsset, usePlaces } from '@/hooks/use-ethel';
import AssetForm from '@/components/ethel/asset-form';
import AssetDetail from '@/components/ethel/asset-detail';
import PlacePicker from '@/components/ethel/place-picker';
import PlaceManager from '@/components/ethel/place-manager';
import { placePath } from '@/lib/place-tree';
import { lifecycleLine } from '@/components/ethel/lifecycle';
import type { EthelAsset } from '@/lib/types';

const STATUS_FILTERS = ['', 'active', 'decommissioned'] as const;
const StatusFilter = z.enum(STATUS_FILTERS);
const PlaceFilter = z.string().nullable();

export default function EthelPage() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const { formatDate, formatMoney } = useFormatters();
  // The filters are remembered per browser; search text and paging are not.
  const [status, setStatus] = usePersistedState('ethel:status', StatusFilter, '');
  const [q, setQ] = useState('');
  const [placeId, setPlaceId] = usePersistedState('ethel:placeId', PlaceFilter, null);
  const [includeDescendants, setIncludeDescendants] = usePersistedState('ethel:includeDescendants', z.boolean(), false);
  const [hasFacility, setHasFacility] = usePersistedState('ethel:hasFacility', z.boolean(), false);
  // Set from the place manager's "systems serving this place" link. Unlike
  // placeId this is not "where the asset lives" but "what it serves", so the
  // two are independent filters and can be combined.
  const [servesPlaceId, setServesPlaceId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [placesOpen, setPlacesOpen] = useState(false);
  const [selected, setSelected] = useState<EthelAsset | null>(null);

  // Search and the status filter are SERVER-side: a client-side filter would
  // only ever search the pages already loaded. Paging (ETHEL_PAGE_SIZE per
  // request, within the server's cap of 100) lives in useEthelAssetPages.
  const assetsQuery = useEthelAssetPages({
    status: status || undefined,
    q: q || undefined,
    placeId: placeId ?? undefined,
    // Sent only WITH a place: the server answers 400 VALIDATION_ERROR for
    // includeDescendants without placeId, and the toggle below is disabled in
    // that state so the combination cannot be constructed at all.
    includeDescendants: placeId && includeDescendants ? 'true' : undefined,
    // Only ever the string 'true' - an unset filter is omitted rather than
    // sent as 'false', so the query string carries no dead params.
    hasFacility: hasFacility ? 'true' : undefined,
    servesPlaceId: servesPlaceId ?? undefined,
  });
  const assets = assetsQuery.items;
  const createAsset = useCreateAsset();
  const placesQuery = usePlaces();
  const places = placesQuery.data?.data ?? [];
  // Retrying restarts the list at offset 0: after a failed load the loaded
  // pages may be stale, so appending to them could duplicate or skip rows.
  const retry = retryOf({ isError: assetsQuery.isError, refetch: assetsQuery.reset });

  // A remembered place may have been deleted since: once the places are
  // known, drop it (and the toggle that only makes sense with a place)
  // instead of filtering by an id that no longer exists.
  useEffect(() => {
    if (!placesQuery.isSuccess || !placeId) return;
    if (!places.some((p) => p.id === placeId)) {
      setPlaceId(null);
      setIncludeDescendants(false);
    }
  }, [placesQuery.isSuccess, places, placeId, setPlaceId, setIncludeDescendants]);

  if (retry) {
    return (
      <div className="space-y-6">
        <PageHeader title={t('ethel.title')} />
        <ErrorState message={t('common.loadFailed')} onRetry={retry} />
      </div>
    );
  }

  // Prefer the freshly refetched row over the plain `selected` snapshot, so
  // the open detail view picks up server-side changes (e.g. decommission)
  // as soon as the list query refetches, instead of staying stale until the
  // dialog is closed and reopened.
  const displayedAsset = selected ? (assets.find((i) => i.id === selected.id) ?? selected) : null;

  const submitCreate = async (input: Parameters<typeof createAsset.mutateAsync>[0]) => {
    try {
      await createAsset.mutateAsync(input);
      setFormOpen(false);
    } catch (e) {
      toast((e as Error).message || t('ethel.title'), 'error');
    }
  };

  // The filters that reach the request (and so the usePagedList scope).
  // includeDescendants is only sent with a place, so a remembered toggle
  // without one changes nothing on the server.
  const requestFiltered = status !== '' || q !== '' || placeId !== null || hasFacility || servesPlaceId !== null;
  const filtered = requestFiltered || includeDescendants;
  // Back to the unfiltered list from offset 0. Clearing a filter that reaches
  // the request is a new usePagedList scope, which restarts on entry; when
  // the request does not change (only unsent search text or an orphaned
  // toggle was cleared) the scope stays, so restart it here.
  const resetFilters = () => {
    setStatus('');
    setQ('');
    setPlaceId(null);
    setIncludeDescendants(false);
    setHasFacility(false);
    setServesPlaceId(null);
    if (!requestFiltered) void assetsQuery.reset();
  };

  const filterLabel = (s: (typeof STATUS_FILTERS)[number]) => {
    if (s === 'active') return t('ethel.filterActive');
    if (s === 'decommissioned') return t('ethel.filterDecommissioned');
    return t('ethel.filterAll');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('ethel.title')}
        actions={(
          <>
            <Button variant="outline" onClick={() => setPlacesOpen(true)}>{t('ethel.places.manage')}</Button>
            <Button onClick={() => setFormOpen(true)}><Plus className="h-4 w-4 mr-1" /> {t('ethel.addAsset')}</Button>
          </>
        )}
      />

      <FilterBar
        // Debounced: the server is asked once typing pauses, not per keystroke.
        // The term is part of the query key, so a new term starts at offset 0.
        search={{ value: q, onChange: setQ, label: t('ethel.search'), placeholder: t('ethel.search') }}
        // The server's total for the current filters, not the loaded rows -
        // and only once a page for this scope has arrived (a paused offline
        // first load has no meta, and must not read as "0 assets").
        count={assetsQuery.meta ? t('ethel.count', { count: assetsQuery.meta.total }) : undefined}
        onReset={resetFilters}
        active={filtered}
        // The "serves place" chip is both the statement that the filter is on
        // and the way out of it, so a member who followed the link from the
        // place manager is not stranded in a filtered list.
        chips={servesPlaceId ? [{
          id: 'servesPlace',
          label: `${t('ethel.places.servingThis')}: ${placePath(places, servesPlaceId)}`,
          onClear: () => setServesPlaceId(null),
        }] : []}
      >
        <div className="flex gap-1">
          {STATUS_FILTERS.map((s) => (
            <button
              key={s || 'all'}
              type="button"
              onClick={() => setStatus(s)}
              className={cn(
                'px-3 py-1 rounded-full text-sm font-medium transition-colors',
                status === s ? 'bg-ember text-on-primary' : 'bg-linen text-ink hover:bg-tan',
              )}
            >
              {filterLabel(s)}
            </button>
          ))}
        </div>
        <div className="w-56">
          <PlacePicker
            id="ethel-filter-place"
            places={places}
            value={placeId}
            onChange={(id) => {
              setPlaceId(id);
              // Clearing the place clears the toggle too, so the next
              // selection does not silently inherit a stale "include
              // contents" from a place the member has left.
              if (!id) setIncludeDescendants(false);
            }}
            label={t('ethel.places.place')}
          />
        </div>
        <CheckboxRow
          rowClassName="items-center gap-2"
          label={t('ethel.places.includeContents')}
          checked={includeDescendants}
          // Disabled without a place: the server 400s
          // includeDescendants-without-placeId, so the UI must not be able
          // to send it.
          disabled={!placeId}
          onChange={(e) => setIncludeDescendants(e.target.checked)}
        />
        <CheckboxRow
          rowClassName="items-center gap-2"
          label={t('ethel.filterFacilities')}
          checked={hasFacility}
          onChange={(e) => setHasFacility(e.target.checked)}
        />
      </FilterBar>

      {assets.length === 0 ? (
        <EmptyState title={t('ethel.empty')} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {assets.map((asset) => (
            <Card key={asset.id} className={cn('cursor-pointer', toneCard('sage', shadeFor(asset.category)))} onClick={() => setSelected(asset)}>
              <CardContent className="p-4 space-y-1">
                <p className="font-medium">{asset.name}</p>
                <p className="text-xs text-muted">
                  {[asset.category, asset.placeId ? placePath(places, asset.placeId) : null].filter(Boolean).join(' · ') || '—'}
                </p>
                {(() => {
                  const line = lifecycleLine(asset, t, formatDate, formatMoney);
                  return line ? <p className="text-xs text-muted">{line}</p> : null;
                })()}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {assetsQuery.hasMore && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={assetsQuery.loadMore} disabled={assetsQuery.isFetching}>
            {t('ethel.loadMore')}
          </Button>
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('ethel.addAsset')}</DialogTitle>
            <DialogClose onClose={() => setFormOpen(false)} />
          </DialogHeader>
          <AssetForm places={places} onSubmit={submitCreate} onCancel={() => setFormOpen(false)} isLoading={createAsset.isPending} />
        </DialogContent>
      </Dialog>

      <AssetDetail asset={displayedAsset} places={places} onClose={() => setSelected(null)} />

      <PlaceManager
        open={placesOpen}
        onClose={() => setPlacesOpen(false)}
        onShowServing={(id) => {
          setServesPlaceId(id);
          setPlacesOpen(false);
        }}
      />
    </div>
  );
}
