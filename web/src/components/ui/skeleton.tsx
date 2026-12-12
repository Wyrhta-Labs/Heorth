import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

/** One shimmering placeholder block. */
export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-control bg-surface-3 motion-reduce:animate-none', className)} />;
}

interface SkeletonProps {
  /** What is loading: table rows, list rows or a card grid. */
  variant: 'table' | 'list' | 'cards';
  /** How many rows (or cards) to draw. */
  rows?: number;
  /** Table only: how many columns per row. */
  columns?: number;
  /** Accessible name of the busy region; defaults to "Loading…". */
  label?: string;
  className?: string;
}

/**
 * Loading placeholders for the three data idioms. The region is `aria-busy`
 * with an accessible label; the shapes themselves are hidden from assistive
 * technology.
 */
export function Skeleton({ variant, rows = 3, columns = 4, label, className }: SkeletonProps) {
  const { t } = useTranslation();
  const items = Array.from({ length: rows }, (_, i) => i);
  return (
    <div role="status" aria-busy="true" aria-label={label ?? t('common.loading')} data-variant={variant} className={className}>
      {variant === 'table' && (
        <div className="divide-y divide-line rounded-control border border-line">
          {items.map((i) => (
            <div key={i} data-skeleton-row className="flex min-h-11 items-center gap-4 px-3">
              {Array.from({ length: columns }, (_, c) => (
                <SkeletonBlock key={c} className={cn('h-4', c === 0 ? 'flex-[2]' : 'flex-1')} />
              ))}
            </div>
          ))}
        </div>
      )}
      {variant === 'list' && (
        <div className="space-y-1">
          {items.map((i) => (
            <div key={i} data-skeleton-row className="flex min-h-11 items-center gap-3 rounded-control border border-line px-3">
              <SkeletonBlock className="h-4 w-4 shrink-0" />
              <SkeletonBlock className="h-4 flex-1" />
            </div>
          ))}
        </div>
      )}
      {variant === 'cards' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <div key={i} data-skeleton-row className="space-y-3 rounded-card border border-line p-4">
              <SkeletonBlock className="h-5 w-2/3" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
