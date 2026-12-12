import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/** How long the search box waits after the last keystroke before it commits. */
export const SEARCH_DEBOUNCE_MS = 300;

/** An active filter shown as a chip; clicking the chip clears that filter. */
export interface FilterChip {
  /** Stable React key. */
  id: string;
  /** What is filtered, as the member reads it ("Serving this place: Garage").
   *  Also part of the chip's accessible name ("Clear filter: …"). */
  label: string;
  onClear: () => void;
}

export interface FilterBarSearch {
  /** The committed search term: what the page currently queries with. */
  value: string;
  /** Called with the typed term once typing has paused for the debounce. */
  onChange: (value: string) => void;
  /** The input's accessible label (rendered visually hidden). */
  label: string;
  placeholder?: string;
  /** Defaults to SEARCH_DEBOUNCE_MS. */
  debounceMs?: number;
}

export interface FilterBarProps {
  /** A labelled, debounced search box, first in the row. */
  search?: FilterBarSearch;
  /** The filter controls (selects, pills, checkbox rows), in display order. */
  children?: ReactNode;
  /** Active-filter chips, each one also the way out of its filter. */
  chips?: FilterChip[];
  /** The result count. The page owns what it counts and how its label says
   *  so; the bar only places it and announces changes politely. Pass it only
   *  for committed results (never per keystroke); undefined leaves the live
   *  region mounted but empty. */
  count?: string;
  /** Shows a Reset button. The bar first clears the visible search text and
   *  cancels a pending debounce; the page then resets its filters and paging. */
  onReset?: () => void;
  /** Whether the page has anything to reset (a filter or a committed search).
   *  Reset is enabled while this is true or the search box holds text.
   *  Defaults to true. */
  active?: boolean;
  className?: string;
}

/**
 * The one filter bar: search, filters and active-filter chips in one row on a
 * wide screen, wrapping on a phone, with the count and Reset at the end. Pages
 * own the domain: the query parameters, what the count measures and what a
 * reset clears.
 */
export function FilterBar({ search, children, chips, count, onReset, active = true, className }: FilterBarProps) {
  const { t } = useTranslation();
  const searchId = useId();
  const committed = search?.value ?? '';
  const [text, setText] = useState(committed);
  // The last value this bar committed (or was given), so a page-side change
  // of `search.value` can be told apart from the echo of our own onChange.
  const lastCommitted = useRef(committed);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSearchChange = search?.onChange;
  const debounceMs = search?.debounceMs ?? SEARCH_DEBOUNCE_MS;

  const cancelPending = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };

  // The page changed the committed value itself: show it and drop whatever
  // was still waiting to be committed.
  useEffect(() => {
    if (committed === lastCommitted.current) return;
    lastCommitted.current = committed;
    cancelPending();
    setText(committed);
  }, [committed]);

  // Nothing may commit after the bar is gone.
  useEffect(() => cancelPending, []);

  const type = (next: string) => {
    setText(next);
    cancelPending();
    timer.current = setTimeout(() => {
      timer.current = null;
      if (next === lastCommitted.current) return;
      lastCommitted.current = next;
      onSearchChange?.(next);
    }, debounceMs);
  };

  const reset = () => {
    cancelPending();
    setText('');
    onReset?.();
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} data-testid="filter-bar">
      {search && (
        <div className="w-56 max-sm:w-full">
          <label htmlFor={searchId} className="sr-only">{search.label}</label>
          <Input
            id={searchId}
            type="search"
            placeholder={search.placeholder}
            value={text}
            onChange={(e) => type(e.target.value)}
          />
        </div>
      )}
      {children}
      {chips?.map((chip) => (
        <button
          key={chip.id}
          type="button"
          aria-label={t('filterBar.clearFilter', { label: chip.label })}
          onClick={chip.onClear}
          className="rounded-full bg-ember px-3 py-1 text-sm font-medium text-on-primary"
        >
          {chip.label} <span aria-hidden>×</span>
        </button>
      ))}
      <div className="ml-auto flex items-center gap-2">
        {/* Always mounted, so assistive technology has registered the live
            region before its first text arrives and announces every change. */}
        <span role="status" aria-live="polite" className="text-sm text-muted">{count ?? ''}</span>
        {onReset && (
          <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={!active && text === ''}>
            {t('filterBar.reset')}
          </Button>
        )}
      </div>
    </div>
  );
}
