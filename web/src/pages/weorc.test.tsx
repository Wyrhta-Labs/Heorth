import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as api from '@/api/weorc';
import { useHousehold, useHouseholdMembers } from '@/hooks/use-household';

vi.mock('@/api/weorc');
vi.mock('@/hooks/use-household');

import WeorcPage from './weorc';

function mockHouseholdTimeZone(timezone: string) {
  vi.mocked(useHousehold).mockReturnValue({ data: { data: { timezone } } } as never);
}

const TODAY = '2026-08-25';
const routine = (over = {}) => ({
  id: 'r1', name: 'Put the bins out', notes: null, mode: 'fixed',
  intervalUnit: 'week', intervalCount: 1, anchorDate: TODAY, leadDays: 0,
  ownerMemberId: null, anchorAssetId: null, anchorPlaceId: null, active: true,
  nextDueOn: TODAY, openOccurrence: null, ...over,
});
const occurrence = (over = {}) => ({
  id: 'o1', routineId: 'r1', dueOn: TODAY, status: 'due', completedAt: null,
  completedByMemberId: null, note: null, taskFeedKey: null,
  taskExternalId: null, projectionError: null, ...over,
});
const listing = (...rows: unknown[]) => ({ data: rows, meta: { total: rows.length } });

// The occurrence row's exact production class list (occurrence-list.tsx). A
// literal, not a synthetic test hook, so it actually tracks the row's real
// appearance: if a future change conditionally added error styling for
// `projectionError`, the affected row's class attribute would stop matching
// this literal and the assertions below would fail.
const ROW_CLASS = 'flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 pointer-coarse:min-h-11 border-tan bg-card';

function renderWeorc() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <WeorcPage />
    </QueryClientProvider>,
  );
}

describe('the Weorc page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    // Default household timezone: UTC keeps every existing fixture's
    // browser-clock-era assumptions valid (noon UTC is the same calendar day
    // in UTC as it is on the frozen instant below). Tests that care about a
    // real household/browser split override this explicitly.
    mockHouseholdTimeZone('UTC');
    vi.mocked(useHouseholdMembers).mockReturnValue({ data: { data: [] } } as never);
    // Pin "today" to the date the fixtures below assume. Without this, the
    // "Coming up" fixture (`2026-09-08`) eventually becomes the PAST relative
    // to the real clock and the due/coming-up split test fails for a reason
    // that has nothing to do with the code under test.
    // `shouldAdvanceTime` lets real async work (userEvent's internal waits,
    // react-query's promises) keep progressing in real time even though
    // `Date`/`Date.now()` stay frozen.
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));
  });
  afterEach(() => {
    cleanup();
    // Restored even if an assertion above threw - afterEach always runs.
    vi.useRealTimers();
  });

  it('shows work due today under "Due now"', async () => {
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ openOccurrence: occurrence() })) as never);
    renderWeorc();
    await screen.findByText('Put the bins out');
    expect(within(screen.getByTestId('due-now')).getByText('Put the bins out')).toBeInTheDocument();
  });

  it('keeps exactly one h1 when the routines fail to load', async () => {
    vi.mocked(api.listRoutines).mockRejectedValue(new Error('down'));
    renderWeorc();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('renders exactly one h1, through PageHeader', async () => {
    vi.mocked(api.listRoutines).mockResolvedValue(listing() as never);
    renderWeorc();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('puts lead-window work under "Coming up", NOT under "Due now"', async () => {
    // A boiler service materialised 14 days early is not due today. Showing it
    // as due is the exact failure this test exists to prevent.
    const later = occurrence({ id: 'o2', dueOn: '2026-09-08' });
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ name: 'Service the boiler', openOccurrence: later })) as never);
    renderWeorc();
    await screen.findByText('Service the boiler');
    expect(within(screen.getByTestId('coming-up')).getByText('Service the boiler')).toBeInTheDocument();
    expect(within(screen.getByTestId('due-now')).queryByText('Service the boiler')).toBeNull();
  });

  it('ticking one calls completeOccurrence and clears it from Due now', async () => {
    // The refetch a terminate now triggers (fix for the stale-`nextDueOn`
    // card) must reflect the server's post-completion state, same as a real
    // backend would - the FIRST response is what renders before the click.
    vi.mocked(api.listRoutines)
      .mockResolvedValueOnce(listing(routine({ openOccurrence: occurrence() })) as never)
      .mockResolvedValue(listing(routine({ nextDueOn: '2026-09-01', openOccurrence: null })) as never);
    vi.mocked(api.completeOccurrence).mockResolvedValue({
      data: {
        occurrence: occurrence({ status: 'completed', completedAt: '2026-08-25T09:00:00Z' }),
        next: null, projection: { ok: true },
      },
    } as never);
    renderWeorc();
    await userEvent.click(await screen.findByRole('button', { name: /done/i }));
    expect(api.completeOccurrence).toHaveBeenCalledWith('o1', expect.anything());
    await waitFor(() => {
      expect(within(screen.getByTestId('due-now')).queryByText('Put the bins out')).toBeNull();
    });
  });

  it('refreshes the routine card so it stops showing the just-completed due date', async () => {
    // Optimistic patching only clears `openOccurrence` - it never touches the
    // routine's own `nextDueOn`, so the card must be refetched after a
    // terminate for the truth to reach it.
    vi.mocked(api.listRoutines)
      .mockResolvedValueOnce(listing(routine({ nextDueOn: TODAY, openOccurrence: occurrence() })) as never)
      .mockResolvedValue(listing(routine({ nextDueOn: '2026-09-01', openOccurrence: null })) as never);
    vi.mocked(api.completeOccurrence).mockResolvedValue({
      data: {
        occurrence: occurrence({ status: 'completed', completedAt: '2026-08-25T09:00:00Z' }),
        next: null, projection: { ok: true },
      },
    } as never);
    renderWeorc();
    await screen.findByText(/Next due Aug 25, 2026/);
    await userEvent.click(await screen.findByRole('button', { name: /done/i }));
    await waitFor(() => {
      expect(screen.getByText(/Next due Sep 1, 2026/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Next due Aug 25, 2026/)).toBeNull();
  });

  it('skipping calls skipOccurrence', async () => {
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ openOccurrence: occurrence() })) as never);
    vi.mocked(api.skipOccurrence).mockResolvedValue({
      data: { occurrence: occurrence({ status: 'skipped' }), next: null, projection: { ok: false } },
    } as never);
    renderWeorc();
    await userEvent.click(await screen.findByRole('button', { name: /skip/i }));
    expect(api.skipOccurrence).toHaveBeenCalledWith('o1', expect.anything());
  });

  it('renders an UNPROJECTED occurrence with no alert, no error copy, and no style different from a normal row', async () => {
    // In the demo stack EVERY occurrence is unprojected, permanently. Treating
    // that as a fault would make the whole page look broken.
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ openOccurrence: occurrence() })) as never);
    renderWeorc();
    const nameNode = await screen.findByText('Put the bins out');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/couldn't reach your task list/i)).toBeNull();
    // Appearance pin, not a state mirror: this is the row's REAL class
    // attribute, so it fails if any conditional (e.g. error) styling is ever
    // added for this case - see the matching assertion below on a row that
    // DOES carry a projectionError, which must render with the identical
    // class list.
    expect(nameNode.closest('li')).toHaveAttribute('class', ROW_CLASS);
  });

  it('surfaces a projection problem quietly, and still shows the chore as due', async () => {
    const failed = occurrence({ projectionError: 'needs_reauth' });
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ openOccurrence: failed })) as never);
    renderWeorc();
    expect(await screen.findByText(/couldn't reach your task list/i)).toBeInTheDocument();
    const nameNode = within(screen.getByTestId('due-now')).getByText('Put the bins out');
    expect(nameNode).toBeInTheDocument();
    // The other half of the pair above: a row that DOES have a
    // projectionError renders with the exact SAME class list as a plain row -
    // "surfaced quietly" means no visual alarm, not merely no ARIA alert role.
    expect(nameNode.closest('li')).toHaveAttribute('class', ROW_CLASS);
  });

  it('creates a routine with NO anchor — the normal case', async () => {
    vi.mocked(api.listRoutines).mockResolvedValue(listing() as never);
    vi.mocked(api.createRoutine).mockResolvedValue({ data: routine() } as never);
    renderWeorc();
    await userEvent.click(await screen.findByRole('button', { name: /new routine/i }));
    await userEvent.type(screen.getByLabelText(/name/i), 'Change the bedding');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(api.createRoutine).toHaveBeenCalled());
    expect(vi.mocked(api.createRoutine).mock.calls[0]![0]).toMatchObject({
      name: 'Change the bedding', anchorAssetId: null, anchorPlaceId: null,
    });
  });

  it('splits Due now / Coming up on the HOUSEHOLD timezone, not the browser one', async () => {
    // System instant: 2026-08-25T22:30:00Z. The test host's local zone
    // (whatever it is) must play no part - only the mocked household
    // timezone may decide "today". America/New_York (UTC-4 in August) reads
    // this instant as 2026-08-25 18:30 - still the 25th.
    vi.setSystemTime(new Date('2026-08-25T22:30:00Z'));
    mockHouseholdTimeZone('America/New_York');
    const tomorrow = occurrence({ id: 'o3', dueOn: '2026-08-26' });
    vi.mocked(api.listRoutines).mockResolvedValue(
      listing(routine({ name: 'Descale the kettle', openOccurrence: tomorrow })) as never,
    );
    renderWeorc();
    await screen.findByText('Descale the kettle');
    // Household-local today is still the 25th, so a chore due the 26th is
    // "Coming up" - a browser reading its own (later) local date would
    // wrongly show it as "Due now".
    expect(within(screen.getByTestId('coming-up')).getByText('Descale the kettle')).toBeInTheDocument();
    expect(within(screen.getByTestId('due-now')).queryByText('Descale the kettle')).toBeNull();
  });

  it('tells the maker when an edit only applies from the next cycle', async () => {
    const projected = occurrence({ taskFeedKey: 'todo:member:m:l', taskExternalId: 'ext-1' });
    vi.mocked(api.listRoutines).mockResolvedValue(listing(routine({ openOccurrence: projected })) as never);
    vi.mocked(api.updateRoutine).mockResolvedValue({
      data: { ...routine(), openOccurrenceUnchanged: true },
    } as never);
    renderWeorc();
    await userEvent.click(await screen.findByRole('button', { name: /edit/i }));
    await userEvent.clear(screen.getByRole('spinbutton', { name: 'Every' }));
    await userEvent.type(screen.getByRole('spinbutton', { name: 'Every' }), '2');
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(await screen.findByText(/applies from the next time it comes round/i)).toBeInTheDocument();
  });
});
