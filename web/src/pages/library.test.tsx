import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

const okList = { data: { data: [], meta: { total: 0 } }, isError: false, isLoading: false, refetch: vi.fn() };
const mutation = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false };

vi.mock('@/hooks/use-library', () => ({
  useConnections: () => ({ ...okList, data: { data: [
    { id: 'c1', memberId: 'm1', provider: 'trakt', label: 'Anna’s Trakt', externalRef: 'anna',
      status: 'active', lastSyncedAt: null, lastSyncError: null, itemCount: 12 },
  ] } }),
  useLibraryItems: (params: unknown) => useLibraryItemsMock(params),
  useSearchLibrary: () => ({ ...okList }),
  useCreateLibraryThing: () => mutation,
  useSyncConnection: () => mutation,
  useDeleteConnection: () => mutation,
  useImportFile: () => mutation,
  useStartTraktDevice: () => mutation,
  usePollTraktDevice: () => mutation,
}));
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import LibraryPage from './library';

const itemParams: unknown[] = [];
function useLibraryItemsMock(params: unknown): unknown { itemParams.push(params); return libraryItemsState.current; }
const libraryItemsState: { current: unknown } = { current: okList };

beforeEach(() => {
  localStorage.clear();
  libraryItemsState.current = okList;
});

describe('LibraryPage', () => {
  it('keeps exactly one h1 when the shelf fails to load', () => {
    libraryItemsState.current = { data: undefined, isError: true, isLoading: false, refetch: vi.fn() };
    render(<LibraryPage />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('renders exactly one h1, through PageHeader', () => {
    render(<LibraryPage />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('labels each shelf filter', () => {
    render(<LibraryPage />);
    expect(screen.getByRole('combobox', { name: 'Type' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'List' })).toBeInTheDocument();
  });

  it('renders connected accounts and an empty shelf', () => {
    render(<LibraryPage />);
    expect(screen.getByText(/Anna.s Trakt/)).toBeInTheDocument();
    expect(screen.getByText(/12/)).toBeInTheDocument();
  });

  it('remembers the shelf filters in this browser, but not the search text', () => {
    const first = render(<LibraryPage />);
    const [type, status, list] = screen.getAllByRole('combobox') as HTMLSelectElement[];
    fireEvent.change(type, { target: { value: 'movie' } });
    fireEvent.change(status, { target: { value: 'watched' } });
    fireEvent.change(list, { target: { value: 'favorites' } });
    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'dune' } });
    first.unmount();

    render(<LibraryPage />);
    expect((screen.getAllByRole('combobox') as HTMLSelectElement[]).map((s) => s.value))
      .toEqual(['movie', 'watched', 'favorites']);
    expect(screen.getByPlaceholderText(/search/i)).toHaveValue('');
  });

  it('ignores a remembered filter value the page no longer offers', () => {
    localStorage.setItem('heorth:ui:library:mediaType', '"vinyl"');
    render(<LibraryPage />);
    expect((screen.getAllByRole('combobox')[0] as HTMLSelectElement).value).toBe('');
  });
});

/**
 * New behaviour in Slice 4 (FilterBar): a count of the search matches among
 * the loaded entries, honest about the 200-entry load cap, and a Reset.
 */
describe('LibraryPage filter bar', () => {
  const item = (id: string, title: string, creators: string[] = []) => ({
    id, title, creators, coverUrl: null, mediaType: 'book', status: 'read', lists: [], tags: [],
  });
  const loaded = (rows: unknown[], total: number) => ({ ...okList, data: { data: rows, meta: { total } } });
  const rows = [item('1', 'Dune', ['Frank Herbert']), item('2', 'Emma', ['Jane Austen']), item('3', 'Children of Dune', ['Frank Herbert'])];

  it('labels the search box', () => {
    render(<LibraryPage />);
    expect(screen.getByRole('searchbox', { name: 'Search title or author' })).toBeInTheDocument();
  });

  it('counts the matches among the loaded entries, after the debounce', async () => {
    libraryItemsState.current = loaded(rows, 3);
    render(<LibraryPage />);
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 loaded entries');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dune' } });
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 loaded entries');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2 of 3 loaded entries'));
    expect(screen.queryByText('Emma')).not.toBeInTheDocument();
  });

  it('says so when the shelf holds more entries than were loaded', () => {
    libraryItemsState.current = loaded(rows, 250);
    render(<LibraryPage />);
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 loaded entries (only the first 3 of 250 are loaded)');
  });

  it('shows no count before the entries arrive', () => {
    libraryItemsState.current = { data: undefined, isError: false, isLoading: true, refetch: vi.fn() };
    render(<LibraryPage />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('counts the matches among the 200 loaded entries when the shelf holds more', async () => {
    // The real cap: one request with limit 200, the server reports 250.
    const full = Array.from({ length: 200 }, (_, i) =>
      item(String(i), i % 10 === 0 ? `Dune ${i}` : `Book ${i}`, ['Someone']));
    libraryItemsState.current = loaded(full, 250);
    itemParams.length = 0;
    render(<LibraryPage />);
    expect(itemParams.at(-1)).toMatchObject({ limit: 200 });
    expect(screen.getByRole('status')).toHaveTextContent('200 of 200 loaded entries (only the first 200 of 250 are loaded)');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dune' } });
    await waitFor(() => expect(screen.getByRole('status'))
      .toHaveTextContent('20 of 200 loaded entries (only the first 200 of 250 are loaded)'));
  });

  it('Reset clears the search and the shelf filters', async () => {
    libraryItemsState.current = loaded(rows, 3);
    render(<LibraryPage />);
    const reset = screen.getByRole('button', { name: 'Reset' });
    expect(reset).toBeDisabled();
    const [type, status, list] = screen.getAllByRole('combobox') as HTMLSelectElement[];
    fireEvent.change(type!, { target: { value: 'movie' } });
    fireEvent.change(status!, { target: { value: 'watched' } });
    fireEvent.change(list!, { target: { value: 'favorites' } });
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'dune' } });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2 of 3'));

    fireEvent.click(reset);
    expect(box).toHaveValue('');
    expect([type, status, list].map((s) => s!.value)).toEqual(['', '', '']);
    expect(screen.getByRole('status')).toHaveTextContent('3 of 3 loaded entries');
    expect(localStorage.getItem('heorth:ui:library:mediaType')).toBe('""');
    expect(reset).toBeDisabled();
  });
});

