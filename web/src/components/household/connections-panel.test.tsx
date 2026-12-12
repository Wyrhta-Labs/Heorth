import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ConnectionsPanel from './connections-panel';

const syncNow = vi.fn();
const toast = vi.fn();

vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/hooks/use-household', () => ({
  useMembers: () => ({ data: { data: [
    { id: 'a', role: 'admin', displayName: 'Admin' },
    { id: 'b', role: 'adult', displayName: 'Anna' },
  ] } }),
}));
vi.mock('@/api/m365', () => ({
  getIntegrationsStatus: vi.fn(),
  triggerIntegrationsSync: (...args: unknown[]) => syncNow(...args),
}));
const status = vi.hoisted(() => ({ current: null as unknown }));
const fullStatus = {
    data: { data: {
      connections: [{
        provider: 'm365', memberId: 'b', accountLabel: 'anna@example.com', status: 'active',
        lastRefreshSuccessAt: '2026-08-04T10:00:00Z', lastRefreshError: null,
      }],
      feeds: [
        { feedKey: 'm365:calendar:member:b', lastSuccessAt: '2026-08-04T10:00:00Z', lastError: null, consecutiveFailures: 0, updatedAt: '' },
        { feedKey: 'm365:todo:member:b:list1', lastSuccessAt: null, lastError: 'needs_reauth', consecutiveFailures: 3, updatedAt: '' },
      ],
    } },
    isLoading: false,
};
vi.mock('@/hooks/use-m365', () => ({ useIntegrationsStatus: () => status.current }));

beforeEach(() => { status.current = fullStatus; });
afterEach(() => { cleanup(); syncNow.mockReset(); toast.mockReset(); vi.unstubAllGlobals(); });

// ConnectionsPanel calls useQueryClient() (to invalidate the M365 status query
// after a manual sync), so it needs a QueryClientProvider ancestor — the
// brief's test snippet predates that wiring and omitted it (same fix as
// provider-card.test.tsx).
function renderPanel(props: { readOnly?: boolean } = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
  const view = render(
    <QueryClientProvider client={qc}>
      <ConnectionsPanel {...props} />
    </QueryClientProvider>,
  );
  return { ...view, invalidateSpy };
}

/** A promise plus its resolver, for asserting UI state while a call is in flight. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

describe('ConnectionsPanel', () => {
  it('shows the connection against its member display name', () => {
    renderPanel();
    expect(screen.getByText('Anna')).toBeInTheDocument();
    expect(screen.getByText('anna@example.com')).toBeInTheDocument();
  });

  it('shows which provider a connection row belongs to', () => {
    renderPanel();
    expect(screen.getByText('m365')).toBeInTheDocument();
  });

  it('lists every feed and flags the failing one', () => {
    renderPanel();
    expect(screen.getByText('m365:calendar:member:b')).toBeInTheDocument();
    expect(screen.getByText('m365:todo:member:b:list1')).toBeInTheDocument();
    expect(screen.getByText(/needs_reauth/)).toBeInTheDocument();
  });

  it('triggers a manual sync, toasts the result summary, and invalidates the status query', async () => {
    syncNow.mockResolvedValue({ data: { results: [{ feedKey: 'm365:calendar:member:b', status: 'ok' }] } });
    const { invalidateSpy } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: /sync/i }));

    await waitFor(() => expect(syncNow).toHaveBeenCalled());
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('1'), 'success'));
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['integrations', 'status'] });
  });

  it('disables the sync button while a sync is in flight', async () => {
    const { promise, resolve } = deferred<{ data: { results: unknown[] } }>();
    syncNow.mockReturnValue(promise);
    renderPanel();

    const button = screen.getByRole('button', { name: /sync/i });
    fireEvent.click(button);

    await waitFor(() => expect(button).toBeDisabled());

    resolve({ data: { results: [] } });
    await waitFor(() => expect(button).not.toBeDisabled());
  });

  it('hides the sync trigger when read-only', () => {
    renderPanel({ readOnly: true });
    expect(screen.queryByRole('button', { name: /sync now/i })).not.toBeInTheDocument();
    // The read-only view still shows the data it exists to show.
    expect(screen.getByText('anna@example.com')).toBeInTheDocument();
  });

  it('shows the sync trigger by default', () => {
    renderPanel();
    expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();
  });

  it('renders both lists as shared tables and marks the failing feed row', () => {
    renderPanel();
    const conns = screen.getByRole('table', { name: 'Connections' });
    expect(within(conns).getByRole('rowheader', { name: 'Anna' })).toBeInTheDocument();
    const feeds = screen.getByRole('table', { name: 'Feed health' });
    expect(within(feeds).getByRole('rowheader', { name: 'm365:todo:member:b:list1' }).closest('tr')).toHaveClass('bg-danger-bg');
    expect(within(feeds).getByRole('rowheader', { name: 'm365:calendar:member:b' }).closest('tr')).not.toHaveClass('bg-danger-bg');
  });

  it('shows empty states for no connections and no feeds instead of empty tables', () => {
    status.current = { data: { data: { connections: [], feeds: [] } }, isLoading: false };
    renderPanel();
    expect(screen.getByText('No members have connected an account yet.')).toBeInTheDocument();
    expect(screen.getByText('No feeds have synced yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows skeleton rows, not the empty states, while the status loads', () => {
    status.current = { data: undefined, isLoading: true };
    renderPanel();
    expect(screen.getByRole('status', { name: 'Connections: Loading…' })).toBeInTheDocument();
    expect(screen.queryByText('No feeds have synced yet.')).toBeNull();
  });

  it('shows one retry, not the empty states, when the first status request fails', () => {
    const refetch = vi.fn();
    status.current = { data: undefined, isLoading: false, isError: true, refetch };
    renderPanel();
    expect(screen.queryByText('No feeds have synced yet.')).toBeNull();
    expect(screen.queryByText('No members have connected an account yet.')).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t load this right now.');
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalled();
    // The sync trigger stays available.
    expect(screen.getByRole('button', { name: /sync now/i })).toBeInTheDocument();
  });

  it('keeps the last answer when a background refetch fails', () => {
    status.current = { ...fullStatus, isError: true, refetch: vi.fn() };
    renderPanel();
    expect(screen.getByText('anna@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('below md, renders connections and feeds as cards without a table', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    renderPanel();
    expect(screen.queryByRole('table')).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Connections' })).getAllByRole('listitem')).toHaveLength(1);
    expect(within(screen.getByRole('list', { name: 'Feed health' })).getAllByRole('listitem')).toHaveLength(2);
  });
});
