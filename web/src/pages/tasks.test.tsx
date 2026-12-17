import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('@/api/tasks', () => ({
  listTasks: vi.fn(),
  createTask: vi.fn(),
  completeTask: vi.fn(),
  listAvailableLists: vi.fn(),
  getAllowlist: vi.fn(),
  setAllowlist: vi.fn(),
  setHouseholdList: vi.fn(),
}));

vi.mock('@/api/auth', () => ({
  whoami: vi.fn(),
}));

import {
  listTasks, completeTask, listAvailableLists, getAllowlist, setAllowlist, setHouseholdList,
} from '@/api/tasks';
import { whoami } from '@/api/auth';
import TasksPage from './tasks';

/**
 * Local wrapper — no shared render utility exists in this repo
 * (see web/src/hooks/use-i18n.test.tsx). Uses RTL's `wrapper` option so
 * QueryClientProvider survives across rerenders.
 */
function renderWithProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  });
}

const mocked = (fn: unknown) => fn as unknown as ReturnType<typeof vi.fn>;

function whoamiResponse(role: 'admin' | 'adult' | 'child') {
  return {
    data: {
      id: 'm1', createdAt: '', updatedAt: '', email: 'a@example.com', handle: 'anna',
      role, displayName: 'Anna', avatarColor: 'ember',
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocked(listTasks).mockResolvedValue({ data: [], meta: { total: 0 } });
  mocked(setAllowlist).mockResolvedValue({ data: [] });
  mocked(setHouseholdList).mockResolvedValue({ data: null });
  mocked(whoami).mockResolvedValue(whoamiResponse('adult'));
});

describe('TasksPage list settings', () => {
  it('keeps exactly one h1 when the task list fails to load', async () => {
    mocked(listTasks).mockRejectedValue(new Error('down'));
    renderWithProviders(<TasksPage />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tasks');
  });

  it('gives the completion checkbox (only) a 44px hit area on touch', async () => {
    mocked(listTasks).mockResolvedValue({ data: [
      { id: 't1', title: 'Water plants', dueAt: null, listName: null },
    ], meta: { total: 1 } });
    renderWithProviders(<TasksPage />);
    const box = await screen.findByRole('checkbox', { name: /water plants/i });
    const target = box.closest('[data-touch-target]')!;
    expect(target).toHaveClass('pointer-coarse:size-11');
    // 44px box, 16px checkbox: 12px horizontal offsets match the row's 12px
    // padding and 12px gap, so the hit area stops at the title (no -m-3.5).
    expect(target).toHaveClass('pointer-coarse:-mx-3');
    expect(target.className).not.toMatch(/pointer-coarse:-m(x|r)?-3\.5/);
    expect(target.closest('li')).toHaveClass('gap-3', 'px-3');
    // The title is not part of the completion target.
    expect(screen.getByText('Water plants').closest('label')).toBeNull();
  });

  it('completes a task from its checkbox only: tapping the title does nothing', async () => {
    mocked(listTasks).mockResolvedValue({ data: [
      { id: 't1', title: 'Water plants', dueAt: null, listName: null },
    ], meta: { total: 1 } });
    mocked(completeTask).mockResolvedValue({ data: { id: 't1' } });
    renderWithProviders(<TasksPage />);
    await userEvent.click(await screen.findByText('Water plants'));
    expect(completeTask).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('checkbox', { name: /water plants/i }));
    await waitFor(() => expect(completeTask).toHaveBeenCalledTimes(1));
    expect(mocked(completeTask).mock.calls[0]![0]).toBe('t1');
  });

  it('renders exactly one h1, through PageHeader', async () => {
    renderWithProviders(<TasksPage />);
    await waitFor(() => expect(listTasks).toHaveBeenCalled());
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('submits the full desired selection, provider-tagged', async () => {
    mocked(listAvailableLists).mockResolvedValue({ data: [
      { provider: 'google', id: 'g-1', name: 'Groceries', enabled: true },
      { provider: 'google', id: 'g-2', name: 'Chores', enabled: false },
    ] });
    mocked(getAllowlist).mockResolvedValue({ data: [
      { id: 'a1', provider: 'google', memberId: 'm1', listId: 'g-1', listName: 'Groceries', isHousehold: false },
    ] });

    renderWithProviders(<TasksPage />);
    await userEvent.click(screen.getByRole('button', { name: /Lists/i }));
    await userEvent.click(await screen.findByLabelText('Chores'));

    await waitFor(() => expect(setAllowlist).toHaveBeenCalledWith([
      { provider: 'google', listId: 'g-1' },
      { provider: 'google', listId: 'g-2' },
    ]));
  });

  it('preserves an already-enabled other-provider list when toggling this one on', async () => {
    mocked(listAvailableLists).mockResolvedValue({ data: [
      { provider: 'm365', id: 'm-1', name: 'Work', enabled: true },
      { provider: 'google', id: 'g-1', name: 'Groceries', enabled: false },
    ] });
    mocked(getAllowlist).mockResolvedValue({ data: [
      { id: 'a1', provider: 'm365', memberId: 'm1', listId: 'm-1', listName: 'Work', isHousehold: false },
    ] });

    renderWithProviders(<TasksPage />);
    await userEvent.click(screen.getByRole('button', { name: /Lists/i }));
    await userEvent.click(await screen.findByLabelText('Groceries'));

    await waitFor(() => expect(setAllowlist).toHaveBeenCalledWith([
      { provider: 'm365', listId: 'm-1' },
      { provider: 'google', listId: 'g-1' },
    ]));
  });

  it('designates the household list when the radio is picked, for an adult', async () => {
    mocked(listAvailableLists).mockResolvedValue({ data: [
      { provider: 'google', id: 'g-1', name: 'Groceries', enabled: true },
    ] });
    mocked(getAllowlist).mockResolvedValue({ data: [
      { id: 'a1', provider: 'google', memberId: 'm1', listId: 'g-1', listName: 'Groceries', isHousehold: false },
    ] });

    renderWithProviders(<TasksPage />);
    await userEvent.click(screen.getByRole('button', { name: /Lists/i }));
    await userEvent.click(await screen.findByRole('radio'));

    await waitFor(() => expect(setHouseholdList).toHaveBeenCalledWith('google', 'g-1'));
  });

  it('hides the household-list radio for a child', async () => {
    mocked(whoami).mockResolvedValue(whoamiResponse('child'));
    mocked(listAvailableLists).mockResolvedValue({ data: [
      { provider: 'google', id: 'g-1', name: 'Groceries', enabled: true },
    ] });
    mocked(getAllowlist).mockResolvedValue({ data: [
      { id: 'a1', provider: 'google', memberId: 'm1', listId: 'g-1', listName: 'Groceries', isHousehold: false },
    ] });

    renderWithProviders(<TasksPage />);
    await userEvent.click(screen.getByRole('button', { name: /Lists/i }));
    await screen.findByLabelText('Groceries');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });
});
