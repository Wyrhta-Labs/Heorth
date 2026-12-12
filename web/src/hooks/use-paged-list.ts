import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  hashKey,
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
  /**
   * When true, invalidating this list's key (typically from a mutation's
   * onSuccess) discards the appended pages and reloads only the first page,
   * i.e. the view restarts at offset 0. When false, an invalidation refetches
   * every loaded page, which is TanStack Query's ordinary infinite-query
   * behaviour. Focus and remount refetches always refetch the loaded pages.
   */
  restartOnInvalidate?: boolean;
  /**
   * Seeds the first page from data already in hand (e.g. a plain query that
   * fetched the same `limit`/offset-0 page), so mounting the list does not
   * request that page again while it is fresh.
   */
  initialPage?: () => { page: PagedResponse<T, M>; updatedAt: number } | undefined;
}

export interface PagedList<T, M> {
  items: T[];
  /** `meta.total` of the most recently fetched page, 0 before the first page. */
  total: number;
  /** The most recently fetched page's meta. */
  meta: M | undefined;
  hasMore: boolean;
  loadMore: () => void;
  isLoading: boolean;
  isFetchingMore: boolean;
  isError: boolean;
  error: Error | null;
  /** Refetch every loaded page (what an error retry wants). */
  refetch: () => void;
  /** Drop the appended pages and reload the first page. */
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
 * Cut a cached paged list back to its first page, keeping every other bit of
 * query state (dataUpdatedAt, isInvalidated) as it was, so a stale or
 * invalidated list still refetches - now only that one page, at offset 0.
 */
function trimToFirstPage(query: Query): void {
  const data = query.state.data;
  if (!isPagedData(data) || data.pages.length <= 1) return;
  query.setState({ data: { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } });
}

/**
 * Restart every cached paged list under `queryKey` at offset 0: discard the
 * appended pages, then invalidate the key so active lists reload their first
 * page only. Plain (non-paged) queries under the same key are invalidated as
 * usual. Use from a mutation whose effect can shift rows between pages, when
 * the list does not opt into `restartOnInvalidate`.
 */
export function restartPagedList(qc: QueryClient, queryKey: QueryKey): Promise<void> {
  for (const query of qc.getQueryCache().findAll({ queryKey })) trimToFirstPage(query);
  return qc.invalidateQueries({ queryKey });
}

/**
 * Offset-paginated list on top of `useInfiniteQuery`. The next page is
 * requested at `offset + page.length` while the last page had rows and that
 * offset is below the server's `meta.total`.
 *
 * A scope is the query key: switching scope starts at offset 0, and so does
 * coming back to a scope that is still cached with several pages loaded (its
 * cached pages are cut back to the first one).
 */
export function usePagedList<T, M extends { total: number } = { total: number }>(
  options: UsePagedListOptions<T, M>,
): PagedList<T, M> {
  const { queryKey, fetchPage, limit, enabled = true, staleTime, restartOnInvalidate = false, initialPage } = options;
  const qc = useQueryClient();
  const hash = hashKey(queryKey);

  // Entering a scope (first render, or a key change) starts it at offset 0.
  // This runs before useInfiniteQuery subscribes, so the observer never reads
  // the extra cached pages, and a stale scope refetches the first page alone.
  const scopeRef = useRef<string | null>(null);
  if (scopeRef.current !== hash) {
    scopeRef.current = hash;
    const cached = qc.getQueryCache().get(hash);
    if (cached) trimToFirstPage(cached);
  }

  // `invalidate` is dispatched synchronously, before invalidateQueries starts
  // the refetch, and the refetch reads the cached pages when it starts: cutting
  // them here makes that refetch load the first page only.
  useEffect(() => {
    if (!restartOnInvalidate) return undefined;
    return qc.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'invalidate' && event.query.queryHash === hash) {
        trimToFirstPage(event.query);
      }
    });
  }, [qc, hash, restartOnInvalidate]);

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
    ...(initialPage
      ? {
          initialData: () => {
            const seed = initialPage();
            return seed ? { pages: [seed.page], pageParams: [0] } : undefined;
          },
          initialDataUpdatedAt: () => initialPage()?.updatedAt,
        }
      : {}),
  });

  const { data, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = query;
  const items = useMemo(() => data?.pages.flatMap((p) => p.data) ?? [], [data]);
  const last = data?.pages[data.pages.length - 1];

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  const keyRef = useRef(queryKey);
  keyRef.current = queryKey;
  const reset = useCallback(() => restartPagedList(qc, keyRef.current), [qc]);

  return {
    items,
    total: last?.meta.total ?? 0,
    meta: last?.meta,
    hasMore: hasNextPage,
    loadMore,
    isLoading: query.isLoading,
    isFetchingMore: isFetchingNextPage,
    isError: query.isError,
    error: query.error,
    refetch: () => void refetch(),
    reset,
  };
}
