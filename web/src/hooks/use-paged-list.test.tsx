import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { usePagedList, restartPagedList, type PageRequest, type PagedResponse } from './use-paged-list';

interface Row { id: string; }
type Page = PagedResponse<Row>;

/**
 * A server of `total` rows named `${version}${n}`, answering limit/offset like
 * the real list endpoints. With `hold` set, a request answers only when
 * `release()` is called, with the rows as they were WHEN IT WAS MADE - i.e. a
 * slow response from before a write.
 */
function server(initial: { version: string; total: number }) {
  const state = { ...initial, hold: false, fail: false };
  const held: Array<() => void> = [];
  const answer = ({ limit, offset }: PageRequest): Page => ({
    data: Array.from({ length: Math.max(0, Math.min(limit, state.total - offset)) }, (_, i) => ({ id: `${state.version}${offset + i}` })),
    meta: { total: state.total },
  });
  const fetchPage = vi.fn((req: PageRequest) => {
    if (state.fail) return Promise.reject(new Error('server down'));
    const page = answer(req);
    if (!state.hold) return Promise.resolve(page);
    return new Promise<Page>((resolve) => held.push(() => resolve(page)));
  });
  const offsets = () => fetchPage.mock.calls.map(([req]) => req.offset);
  const release = async () => {
    await act(async () => { for (const r of held.splice(0)) r(); });
  };
  return { state, fetchPage, offsets, release };
}

function setup(srv: ReturnType<typeof server>, initialScope = 'a', staleTime?: number) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const hook = renderHook(
    ({ scope }: { scope: string }) => usePagedList<Row>({
      queryKey: ['rows', scope],
      fetchPage: srv.fetchPage,
      limit: 2,
      staleTime,
    }),
    { wrapper, initialProps: { scope: initialScope } },
  );
  return { qc, ...hook };
}

const ids = (items: Row[]) => items.map((r) => r.id);

/** Load the first page and append until `n` rows are shown. */
async function loadRows(result: { current: ReturnType<typeof usePagedList<Row>> }, n: number) {
  await waitFor(() => expect(result.current.items.length).toBeGreaterThan(0));
  while (result.current.items.length < n) {
    const before = result.current.items.length;
    await waitFor(() => expect(result.current.isFetching).toBe(false));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items.length).toBeGreaterThan(before));
  }
}

afterEach(() => {
  act(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });
});

describe('usePagedList', () => {
  it('fetches the first page at offset 0, then appends at offset + rows received', async () => {
    const srv = server({ version: 'r', total: 5 });
    const { result } = setup(srv);

    await waitFor(() => expect(ids(result.current.items)).toEqual(['r0', 'r1']));
    expect(result.current.total).toBe(5);
    expect(result.current.hasMore).toBe(true);
    await loadRows(result, 5);

    expect(ids(result.current.items)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(result.current.hasMore).toBe(false);
    expect(srv.offsets()).toEqual([0, 2, 4]);
    expect(srv.fetchPage.mock.calls.every(([req]) => req.limit === 2)).toBe(true);
  });

  it('stops at an empty page even when meta.total claims more rows', async () => {
    const fetchPage = vi.fn(() => Promise.resolve({ data: [] as Row[], meta: { total: 3 } }));
    const { result } = setup({ fetchPage } as unknown as ReturnType<typeof server>);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.hasMore).toBe(false);
  });

  it('starts a new scope at offset 0, and a revisited scope at offset 0 even though its pages are cached', async () => {
    const srv = server({ version: 'r', total: 6 });
    const { result, rerender } = setup(srv);
    await loadRows(result, 4);

    rerender({ scope: 'b' });
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(srv.offsets()).toEqual([0, 2, 0]);

    // Back to the cached scope: only its first page shows - from the first
    // render on - and it reloads that page alone.
    rerender({ scope: 'a' });
    expect(result.current.items).toHaveLength(2);
    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(srv.offsets()).toEqual([0, 2, 0, 0]);
    expect(result.current.items).toHaveLength(2);

    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    expect(srv.offsets()).toEqual([0, 2, 0, 0, 2]);
  });

  it('A -> B -> A while A\'s Load more is still pending: the old append never lands', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { result, rerender } = setup(srv);
    await loadRows(result, 2);

    srv.state.hold = true;
    act(() => result.current.loadMore()); // offset 2, held
    srv.state.hold = false;
    rerender({ scope: 'b' });
    await waitFor(() => expect(result.current.items).toHaveLength(2));

    srv.state.version = 'new';
    rerender({ scope: 'a' });
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    await srv.release(); // the pre-switch append answers now
    await waitFor(() => expect(result.current.isFetching).toBe(false));
    expect(ids(result.current.items)).toEqual(['new0', 'new1']);

    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
  });

  it('refetches every loaded page on an ordinary invalidation', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 4);

    srv.state.version = 'new';
    await act(() => qc.invalidateQueries({ queryKey: ['rows'] }));
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
  });

  it('restartPagedList with several pages loaded reloads only the first page, and Load more continues from it', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 6);

    srv.state.version = 'new';
    srv.state.total = 5;
    srv.fetchPage.mockClear();
    await act(() => restartPagedList(qc, ['rows']));

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0]);
    expect(result.current.total).toBe(5);

    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
    expect(srv.offsets()).toEqual([0, 2]);
  });

  it('offers no Load more while the restarted first page is still loading', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 4);

    srv.state.version = 'new';
    srv.state.hold = true;
    srv.fetchPage.mockClear();
    act(() => { void restartPagedList(qc, ['rows']); });
    await waitFor(() => expect(srv.offsets()).toEqual([0]));
    expect(result.current.isFetching).toBe(true);

    // A Load more now would append to the stale pages: it must do nothing.
    act(() => result.current.loadMore());
    expect(srv.offsets()).toEqual([0]);

    srv.state.hold = false;
    await srv.release();
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
    expect(srv.offsets()).toEqual([0, 2]);
  });

  it('a restart discards a first load that was still pending when the write happened', async () => {
    const srv = server({ version: 'old', total: 6 });
    srv.state.hold = true;
    const { qc, result } = setup(srv);
    await waitFor(() => expect(srv.offsets()).toEqual([0]));

    srv.state.version = 'new';
    srv.state.hold = false;
    await act(() => restartPagedList(qc, ['rows']));
    await srv.release(); // the pre-write response arrives late

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0, 0]);
    expect(qc.getQueryState(['rows', 'a'])?.isInvalidated).toBe(false);
  });

  it('a restart discards a Load more that was still pending when the write happened', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 2);

    srv.state.hold = true;
    act(() => result.current.loadMore());
    await waitFor(() => expect(srv.offsets()).toEqual([0, 2]));

    srv.state.version = 'new';
    srv.state.hold = false;
    await act(() => restartPagedList(qc, ['rows']));
    await srv.release();

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0, 2, 0]);
  });

  it('regaining focus with stale data and several pages loaded restarts at offset 0', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { result } = setup(srv);
    await loadRows(result, 4);

    srv.state.version = 'new';
    srv.fetchPage.mockClear();
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0]);
  });

  it('regaining focus with fresh data requests nothing', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { result } = setup(srv, 'a', 60_000);
    await loadRows(result, 4);

    srv.fetchPage.mockClear();
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(srv.offsets()).toEqual([]);
    expect(result.current.items).toHaveLength(4);
  });

  it('reset() restarts the list at offset 0', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { result } = setup(srv);
    await loadRows(result, 4);

    srv.state.version = 'new';
    srv.fetchPage.mockClear();
    await act(() => result.current.reset());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0]);
  });

  it('leaves plain (non-paged) queries under the same key intact when restarting', async () => {
    const srv = server({ version: 'r', total: 6 });
    const { qc, result } = setup(srv);
    qc.setQueryData(['rows', 'plain'], { data: [{ id: 'x' }], meta: { total: 1 } });

    await loadRows(result, 4);
    await act(() => restartPagedList(qc, ['rows']));
    expect(qc.getQueryData(['rows', 'plain'])).toEqual({ data: [{ id: 'x' }], meta: { total: 1 } });
  });

  it('after a failed restart, offers no Load more on the stale pages; retrying restarts at offset 0', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 4);

    srv.state.fail = true;
    srv.fetchPage.mockClear();
    await act(() => restartPagedList(qc, ['rows']));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.hasMore).toBe(false);

    act(() => result.current.loadMore());
    expect(srv.offsets()).toEqual([0]);

    srv.state.fail = false;
    srv.state.version = 'new';
    await act(() => result.current.reset());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(result.current.isError).toBe(false);
    act(() => result.current.loadMore());
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1', 'new2', 'new3']));
    expect(srv.offsets()).toEqual([0, 0, 2]);
  });

  it('regaining focus retries a first load that failed', async () => {
    const srv = server({ version: 'r', total: 6 });
    srv.state.fail = true;
    const { result } = setup(srv, 'a', 60_000);
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.items).toEqual([]);

    srv.state.fail = false;
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(ids(result.current.items)).toEqual(['r0', 'r1']));
    expect(srv.offsets()).toEqual([0, 0]);
  });

  it('coming back online with stale data and several pages loaded restarts at offset 0', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { result } = setup(srv);
    await loadRows(result, 4);

    srv.state.version = 'new';
    srv.fetchPage.mockClear();
    act(() => onlineManager.setOnline(false));
    act(() => onlineManager.setOnline(true));

    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(srv.offsets()).toEqual([0]);
  });

  it('Retry clicked again during the recovery reload joins it instead of restarting it', async () => {
    const srv = server({ version: 'old', total: 6 });
    const { qc, result } = setup(srv);
    await loadRows(result, 4);

    srv.state.fail = true;
    await act(() => restartPagedList(qc, ['rows']));
    await waitFor(() => expect(result.current.isError).toBe(true));

    srv.state.fail = false;
    srv.state.version = 'new';
    srv.state.hold = true;
    srv.fetchPage.mockClear();
    const signal = () => qc.getQueryCache().get('["rows","a"]')?.state.fetchStatus;
    act(() => { void result.current.reset(); });
    await waitFor(() => expect(signal()).toBe('fetching'));
    // The error UI is still up while the reload runs; more clicks must not
    // cancel and resend it.
    act(() => { void result.current.reset(); });
    act(() => { void result.current.reset(); });
    expect(srv.offsets()).toEqual([0]);

    srv.state.hold = false;
    await srv.release();
    await waitFor(() => expect(ids(result.current.items)).toEqual(['new0', 'new1']));
    expect(result.current.isError).toBe(false);
    expect(srv.offsets()).toEqual([0]);
  });
});
