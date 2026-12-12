import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { FilterBar, SEARCH_DEBOUNCE_MS } from './filter-bar';

describe('FilterBar', () => {
  it('renders search, filters, chips, count and reset in that order in one wrapping row', () => {
    render(
      <FilterBar
        search={{ value: '', onChange: () => {}, label: 'Search' }}
        chips={[{ id: 'c', label: 'Serving: Garage', onClear: () => {} }]}
        count="3 assets"
        onReset={() => {}}
      >
        <select aria-label="Status" />
      </FilterBar>,
    );
    const bar = screen.getByTestId('filter-bar');
    expect(bar).toHaveClass('flex', 'flex-wrap');
    const order = [
      screen.getByRole('searchbox', { name: 'Search' }),
      screen.getByRole('combobox', { name: 'Status' }),
      screen.getByRole('button', { name: /Serving: Garage/ }),
      screen.getByText('3 assets'),
      screen.getByRole('button', { name: 'Reset' }),
    ];
    for (let i = 1; i < order.length; i++) {
      // DOCUMENT_POSITION_FOLLOWING: each element comes after the previous one.
      expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('clears a filter through its chip', async () => {
    const onClear = vi.fn();
    render(<FilterBar chips={[{ id: 'c', label: 'Serving: Garage', onClear }]} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /Serving: Garage/ }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('names the chip as a clear action that includes its visible label', () => {
    render(<FilterBar chips={[{ id: 'c', label: 'Serving: Garage', onClear: () => {} }]} />);
    expect(screen.getByRole('button', { name: 'Clear filter: Serving: Garage' })).toBeInTheDocument();
  });

  it('renders no count, reset or chips unless supplied', () => {
    render(<FilterBar><select aria-label="Status" /></FilterBar>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('calls onReset, and disables Reset while nothing is active', async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    const { rerender } = render(<FilterBar onReset={onReset} />);
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(onReset).toHaveBeenCalledTimes(1);
    rerender(<FilterBar onReset={onReset} active={false} />);
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });
});

/** New behaviour in Slice 4: debounced search, the count slot as a live
 *  region, and a Reset that also clears the search box. */
describe('FilterBar search, count and reset', () => {
  afterEach(() => { vi.useRealTimers(); });

  function Harness({ onSearch, onReset, active }: { onSearch: (v: string) => void; onReset?: () => void; active?: boolean }) {
    const [q, setQ] = useState('');
    return (
      <FilterBar
        search={{ value: q, onChange: (v) => { setQ(v); onSearch(v); }, label: 'Search assets', placeholder: 'Search' }}
        count={`q=${q}`}
        onReset={() => { setQ(''); onReset?.(); }}
        active={active ?? q !== ''}
      />
    );
  }

  it('labels the search box', () => {
    render(<Harness onSearch={() => {}} />);
    expect(screen.getByRole('searchbox', { name: 'Search assets' })).toBeInTheDocument();
  });

  it('commits the term once, 300ms after the last keystroke', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'd' } });
    act(() => { vi.advanceTimersByTime(200); });
    fireEvent.change(box, { target: { value: 'dr' } });
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1); });
    expect(onSearch).not.toHaveBeenCalled();
    expect(box).toHaveValue('dr');
    act(() => { vi.advanceTimersByTime(1); });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenCalledWith('dr');
  });

  it('does not commit when the text returns to the committed term', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'x' } });
    fireEvent.change(box, { target: { value: '' } });
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS); });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('keeps the live region mounted and empty until a count arrives, then fills the same node', () => {
    const { rerender } = render(<FilterBar />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
    rerender(<FilterBar count="3 assets" />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toHaveTextContent('3 assets');
    rerender(<FilterBar />);
    expect(screen.getByRole('status')).toBe(region);
    expect(region).toBeEmptyDOMElement();
  });

  it('does not change the count while typing, only when the term commits', () => {
    vi.useFakeTimers();
    render(<Harness onSearch={() => {}} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dr' } });
    expect(screen.getByRole('status')).toHaveTextContent(/^q=$/);
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS); });
    expect(screen.getByRole('status')).toHaveTextContent('q=dr');
  });

  it('announces the count politely', () => {
    render(<Harness onSearch={() => {}} />);
    expect(screen.getByRole('status')).toHaveTextContent('q=');
  });

  it('enables Reset while unsent search text is in the box', () => {
    vi.useFakeTimers();
    render(<Harness onSearch={() => {}} active={false} />);
    const reset = screen.getByRole('button', { name: 'Reset' });
    expect(reset).toBeDisabled();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dr' } });
    expect(reset).toBeEnabled();
  });

  it('Reset clears the visible text and cancels the pending commit', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const onReset = vi.fn();
    render(<Harness onSearch={onSearch} onReset={onReset} />);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'dr' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(box).toHaveValue('');
    expect(onReset).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS * 2); });
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('Reset after a committed search clears both the box and the term', () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<Harness onSearch={onSearch} />);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'drill' } });
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS); });
    expect(screen.getByRole('status')).toHaveTextContent('q=drill');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(box).toHaveValue('');
    expect(screen.getByRole('status')).toHaveTextContent(/^q=$/);
  });

  it('shows a term the page sets itself, dropping a pending one', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { rerender } = render(<FilterBar search={{ value: '', onChange, label: 'Search' }} />);
    const box = screen.getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'typed' } });
    rerender(<FilterBar search={{ value: 'from page', onChange, label: 'Search' }} />);
    expect(box).toHaveValue('from page');
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS); });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('commits nothing after unmount', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const { unmount } = render(<FilterBar search={{ value: '', onChange, label: 'Search' }} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'x' } });
    unmount();
    act(() => { vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS); });
    expect(onChange).not.toHaveBeenCalled();
  });
});
