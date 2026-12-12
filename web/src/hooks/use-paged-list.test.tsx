import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { usePagedList, restartPagedList, type PageRequest } from './use-paged-list';

interface Row { id: string; }

/** A server of `total` rows named `${prefix}${n}`, answering limit/offset like the real list endpoints. */
function server(rows: () => { prefix: string; total: number }) {
  return vi.fn(({ limit, offset }: PageRequest) => {
    const { prefix, total } = rows();
    const data = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => ({ id: `${prefix}${offset + i}` }));
    return Promise.resolve({ data, meta: { total } });
  });
}

function setup<P extends { scope: string; restart?: boolean }>(fetchPage: ReturnType<typeof server>, initial: P) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const hook = renderHook(
    ({ scope, restart }: P) => usePagedList<Row>({
      queryKey: ['rows', scope],
      fetchPage,
      limit: 2,
      restartOnInvalidate: restart,
    }),
    { wrapper, initialProps: initial },
  );
  return { qc, ...hook };
}

const ids = (items: Row[]) => items.map((r) => r.id);
const offsets = (fn: ReturnType<typeof server>) => fn.mock.calls.map(([req]) => req.offset);

describe('usePagedList', () => {
  it('fetches the first page at offset 0, then appends at offset + rows received', async () => {
    const fetchPage = server(() => ({ prefix: 'r', total: 5 }));
    const { result } = setup(fetchPage, { scope: 'a' });

    await waitFor(() => expect(ids(result.current.items)).toEqual(['r0', 'r1']));
    expect(result.current.total).toBe(5);
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['r0', 'r1', 'r2', 'r3']));
    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']));

    expect(result.current.hasMore).toBe(false);
    expect(offsets(fetchPage)).toEqual([0, 2, 4]);
    expect(fetchPage.mock.calls.every(([req]) => req.limit === 2)).toBe(true);
  });

  it('stops at an empty page even when meta.total claims more rows', async () => {
    const fetchPage = vi.fn(() => Promise.resolve({ data: [] as Row[], meta: { total: 3 } }));
    const { result } = setup(fetchPage, { scope: 'a' });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(false);
  });

  it('starts a new scope at offset 0, and a revisited scope at offset 0 even though its pages are cached', async () => {
    const fetchPage = server(() => ({ prefix: 'r', total: 6 }));
    const { result, rerender } = setup(fetchPage, { scope: 'a' });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));

    rerender({ scope: 'b' });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(fetchPage.mock.calls.at(-1)![0].offset).toBe(0);

    // Back to the cached scope: only its first page shows, and Load more
    // continues from there rather than after the four rows seen before.
    rerender({ scope: 'a' });
    expect(result.current.items).toHaveLength(2);
    expect(result.current.hasMore).toBe(true);
    // The stale first page refetches on its own (offset 0); let it settle.
    await waitFor(() => expect(fetchPage.mock.calls.length).toBe(4));
    await waitFor(() => expect(result.current.isFetchingMore).toBe(false));
    expect(offsets(fetchPage).at(-1)).toBe(0);
    expect(result.current.items).toHaveLength(2);
    const before = fetchPage.mock.calls.length;
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    expect(fetchPage.mock.calls.slice(before).map(([req]) => req.offset)).toEqual([2]);
  });

  it('refetches every loaded page on an ordinary invalidation', async () => {
    let prefix = 'old';
    const fetchPage = server(() => ({ prefix, total: 6 }));
    const { qc, result } = setup(fetchPage, { scope: 'a' });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));

    prefix = 'new';
    await act(() => qc.invalidateQueries({ queryKey: ['rows'] }));
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
  });

  it('with restartOnInvalidate, an invalidation with several pages loaded reloads only the first page, and load more continues from it', async () => {
    let state = { prefix: 'old', total: 6 };
    const fetchPage = server(() => state);
    const { qc, result } = setup(fetchPage, { scope: 'a', restart: true });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(6));

    state = { prefix: 'new', total: 5 };
    const before = fetchPage.mock.calls.length;
    await act(() => qc.invalidateQueries({ queryKey: ['rows'] }));

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(fetchPage.mock.calls.slice(before).map(([req]) => req.offset)).toEqual([0]);
    expect(result.current.total).toBe(5);

    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
    expect(fetchPage.mock.calls.slice(before).map(([req]) => req.offset)).toEqual([0, 2]);
  });

  it('restartPagedList and reset() restart a list that does not restart on invalidation', async () => {
    let prefix = 'old';
    const fetchPage = server(() => ({ prefix, total: 6 }));
    const { qc, result } = setup(fetchPage, { scope: 'a' });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));

    prefix = 'mid';
    let before = fetchPage.mock.calls.length;
    await act(() => restartPagedList(qc, ['rows']));
    await waitFor(() => expect(ids(result.current.items)).toEqual(['mid0', 'mid1']));
    expect(fetchPage.mock.calls.slice(before).map(([req]) => req.offset)).toEqual([0]);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));

    prefix = 'new';
    before = fetchPage.mock.calls.length;
    await act(() => result.current.reset());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(fetchPage.mock.calls.slice(before).map(([req]) => req.offset)).toEqual([0]);
  });

  it('leaves plain (non-paged) queries under the same key intact when restarting', async () => {
    const fetchPage = server(() => ({ prefix: 'r', total: 6 }));
    const { qc, result } = setup(fetchPage, { scope: 'a' });
    qc.setQueryData(['rows', 'plain'], { data: [{ id: 'x' }], meta: { total: 1 } });

    await waitFor(() => expect(result.current.items).toHaveLength(2));
    await act(() => restartPagedList(qc, ['rows']));
    expect(qc.getQueryData(['rows', 'plain'])).toEqual({ data: [{ id: 'x' }], meta: { total: 1 } });
  });
});
