import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  focusManager,
  hashKey,
  onlineManager,
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
  type Query,
  type QueryClient,
  type QueryKey,
} from '@tanstack/react-query';

/** One server page: the rows plus the list meta every paginated endpoint returns. */
export interface PagedResponse<T, M extends { total: number } = { total: number }> {
  data: T[];
  meta: M;
}

export interface PageRequest {
  limit: number;
  offset: number;
}

export interface UsePagedListOptions<T, M extends { total: number }> {
  /** Everything that defines the result set (account, filters, sort) belongs here. */
  queryKey: QueryKey;
  fetchPage: (req: PageRequest) => Promise<PagedResponse<T, M>>;
  /** Page size; sent as `limit` on every request. */
  limit: number;
  enabled?: boolean;
  staleTime?: number;
}

export interface PagedList<T, M> {
  items: T[];
  /** `meta.total` of the most recently fetched page, 0 before the first page. */
  total: number;
  /** The most recently fetched page's meta. */
  meta: M | undefined;
  /** The server has rows beyond the loaded ones, and the loaded pages are
   *  safe to append to (not errored). */
  hasMore: boolean;
  /** Append the next page. Does nothing while any request for this list is
   *  running, or while the list is errored or invalidated: the loaded pages
   *  may then be stale, and appending to them would duplicate or skip rows. */
  loadMore: () => void;
  isLoading: boolean;
  /** Any request for this list is running; Load more should be disabled. */
  isFetching: boolean;
  isError: boolean;
  error: Error | null;
  /** Drop the appended pages and reload the first page - also the retry for
   *  an error, which must not append to pages that may be stale. */
  reset: () => Promise<void>;
}

type PagedData = InfiniteData<PagedResponse<unknown>, number>;

function isPagedData(data: unknown): data is PagedData {
  return (
    typeof data === 'object' && data !== null
    && Array.isArray((data as PagedData).pages) && Array.isArray((data as PagedData).pageParams)
  );
}

/**
 * Restart every paged list under `queryKey` at offset 0, for a write that can
 * move rows between pages:
 *   1. cancel every running request under the key (an initial load, a Load
 *      more, a refetch) - cancelling reverts the cache synchronously, and no
 *      response from before the write can land afterwards;
 *   2. cut each cached paged list back to its first page;
 *   3. invalidate the key, so active lists reload that first page alone and
 *      inactive ones reload it when next shown. Plain (non-paged) queries under
 *      the key are cancelled and invalidated as usual.
 * Steps 1-2 run synchronously, so nothing can append in between.
 */
export function restartPagedList(qc: QueryClient, queryKey: QueryKey): Promise<void> {
  void qc.cancelQueries({ queryKey });
  for (const query of qc.getQueryCache().findAll({ queryKey })) {
    const data = query.state.data;
    if (isPagedData(data) && data.pages.length > 1) {
      qc.setQueryData<PagedData>(query.queryKey, { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) });
    }
  }
  return qc.invalidateQueries({ queryKey });
}

/** A request for the first page alone is running (not a Load more, and no
 *  appended pages that a refetch would reload too). */
function isReloadingFirstPage(query: Query): boolean {
  const data = query.state.data;
  return query.state.fetchStatus !== 'idle'
    && (query.state.fetchMeta as { fetchMore?: unknown } | null)?.fetchMore === undefined
    && (!isPagedData(data) || data.pages.length <= 1);
}

function isIdleAndStale(query: Query, staleTime: number): boolean {
  return query.state.fetchStatus === 'idle' && query.isStaleByTime(staleTime);
}

/**
 * Whether entering a scope (mount, key change) must restart it: it holds
 * appended pages, or a Load more for it is still running, or its first page is
 * stale. A fresh, idle single page is shown as it is; a running first-page
 * load is joined.
 */
function entryNeedsRestart(query: Query | undefined, staleTime: number): boolean {
  const data = query?.state.data;
  if (!query || !isPagedData(data)) return false;
  const appending = query.state.fetchStatus !== 'idle'
    && (query.state.fetchMeta as { fetchMore?: unknown } | null)?.fetchMore !== undefined;
  return data.pages.length > 1 || appending || isIdleAndStale(query, staleTime);
}

/**
 * Offset-paginated list on top of `useInfiniteQuery`. The next page is
 * requested at `offset + page.length` while the last page had rows and that
 * offset is below the server's `meta.total`.
 *
 * The query key is the scope. Entering a scope - including coming back to one
 * that is still cached with pages appended - and regaining focus or the
 * network with stale or failed data start at offset 0 (see `restartPagedList`). An ordinary
 * invalidation refetches every loaded page; writes that can move rows between
 * pages call `restartPagedList` instead.
 */
export function usePagedList<T, M extends { total: number } = { total: number }>(
  options: UsePagedListOptions<T, M>,
): PagedList<T, M> {
  const { queryKey, fetchPage, limit, enabled = true } = options;
  const qc = useQueryClient();
  const hash = hashKey(queryKey);
  const defaultStale = qc.getDefaultOptions().queries?.staleTime;
  const staleTime = options.staleTime ?? (typeof defaultStale === 'number' ? defaultStale : 0);
  /** Restart this list (by the cached query's own key) when `needed` says so. */
  const restartIf = useCallback((needed: (query: Query) => boolean) => {
    const query = qc.getQueryCache().get(hash);
    if (query && needed(query)) void restartPagedList(qc, query.queryKey);
  }, [qc, hash]);

  // Scope entry. Declared before useInfiniteQuery so it runs before the
  // observer subscribes or switches key: a restart has then already cut the
  // cache to one invalidated page, and the observer's mount/key-change fetch
  // loads exactly that page.
  const enteredRef = useRef<string | null>(null);
  useEffect(() => {
    enteredRef.current = hash;
    if (enabled) restartIf((q) => entryNeedsRestart(q, staleTime));
  }, [hash, enabled, staleTime, restartIf]);

  // Regaining focus or the network with stale data - or after a failed load -
  // reloads from offset 0, as the hand-rolled lists did when a later page
  // refetched. The observer's own focus/reconnect refetches are off: they
  // would refetch every loaded page.
  useEffect(() => {
    if (!enabled) return undefined;
    const onRegain = (regained: boolean) => {
      if (regained) restartIf((q) => isIdleAndStale(q, staleTime));
    };
    const offFocus = focusManager.subscribe(onRegain);
    const offOnline = onlineManager.subscribe(onRegain);
    return () => { offFocus(); offOnline(); };
  }, [enabled, staleTime, restartIf]);

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage({ limit, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastOffset) => {
      const next = lastOffset + last.data.length;
      return last.data.length > 0 && next < last.meta.total ? next : undefined;
    },
    enabled,
    staleTime,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const { data, hasNextPage, isFetching, isError, fetchNextPage } = query;
  // Until the entry effect has run for this scope, show only the first cached
  // page, so a revisited scope does not flash the pages it is about to drop.
  const entering = enteredRef.current !== hash;
  const pages = useMemo(() => (entering ? data?.pages.slice(0, 1) : data?.pages) ?? [], [data, entering]);
  const items = useMemo(() => pages.flatMap((p) => p.data), [pages]);
  const last = pages[pages.length - 1];

  const loadMore = useCallback(() => {
    // Read the live state, not this render's: a restart may have started a
    // first-page reload since, and appending against the old pages would
    // duplicate or skip rows. cancelRefetch:false never cancels a reload.
    // An errored or invalidated list (e.g. a failed restart) may hold stale
    // pages: only a restart (`reset`) may continue it.
    const state = qc.getQueryCache().get(hash)?.state;
    if (!state || state.fetchStatus !== 'idle' || state.status === 'error' || state.isInvalidated || !hasNextPage) return;
    void fetchNextPage({ cancelRefetch: false });
  }, [qc, hash, hasNextPage, fetchNextPage]);
  const reset = useCallback(() => {
    const query = qc.getQueryCache().get(hash);
    if (!query) return Promise.resolve();
    // Already reloading the first page alone (e.g. a Retry clicked again while
    // the error UI is still up): join that request instead of cancelling and
    // restarting it.
    if (isReloadingFirstPage(query)) {
      return qc.refetchQueries({ queryKey: query.queryKey, exact: true }, { cancelRefetch: false });
    }
    return restartPagedList(qc, query.queryKey);
  }, [qc, hash]);

  return {
    items,
    total: last?.meta.total ?? 0,
    meta: last?.meta,
    hasMore: !isError && (entering ? (last ? last.data.length > 0 && last.data.length < last.meta.total : false) : hasNextPage),
    loadMore,
    isLoading: query.isLoading,
    isFetching,
    isError,
    error: query.error,
    reset,
  };
}
