import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** An active filter shown as a chip; clicking the chip clears that filter. */
export interface FilterChip {
  /** Stable React key. */
  id: string;
  /** What is filtered, as the member reads it ("Serving this place: Garage"). */
  label: ReactNode;
  onClear: () => void;
}

export interface FilterBarProps {
  /** The search control, first in the row. */
  search?: ReactNode;
  /** The filter controls (selects, pills, checkbox rows), in display order. */
  children?: ReactNode;
  /** Active-filter chips, each one also the way out of its filter. */
  chips?: FilterChip[];
  /** The result count. The page owns what it counts and how its label says
   *  so; the bar only places it. */
  count?: ReactNode;
  /** Shows a Reset button that clears the surface's filters. */
  onReset?: () => void;
  /** Disables Reset (e.g. when nothing is filtered). */
  resetDisabled?: boolean;
  className?: string;
}

/**
 * The one filter bar: search, filters and active-filter chips in one row on a
 * wide screen, wrapping on a phone, with the count and Reset at the end. Pages
 * own the domain: the query parameters, what the count measures and what a
 * reset clears.
 */
export function FilterBar({ search, children, chips, count, onReset, resetDisabled, className }: FilterBarProps) {
  const { t } = useTranslation();
  const hasEnd = count !== undefined || onReset !== undefined;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} data-testid="filter-bar">
      {search}
      {children}
      {chips?.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={chip.onClear}
          className="rounded-full bg-ember px-3 py-1 text-sm font-medium text-on-primary"
        >
          {chip.label} <span aria-hidden>×</span>
        </button>
      ))}
      {hasEnd && (
        <div className="ml-auto flex items-center gap-2">
          {count !== undefined && <span className="text-sm text-muted">{count}</span>}
          {onReset && (
            <Button type="button" variant="ghost" size="sm" onClick={onReset} disabled={resetDisabled}>
              {t('filterBar.reset')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
