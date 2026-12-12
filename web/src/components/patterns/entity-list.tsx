import { Fragment, type HTMLAttributes, type ReactNode } from 'react';
import { EmptyState, type EmptyStateProps } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface ListRowProps extends Omit<HTMLAttributes<HTMLLIElement>, 'onClick' | 'children'> {
  /** Before the body, e.g. a completion checkbox. Rendered as the row's own
   *  flex child(ren), so negative-margin hit areas line up with the row. */
  leading?: ReactNode;
  /** The row's title. */
  primary: ReactNode;
  /** Quieter lines under the title (meta, dates, notes). */
  secondary?: ReactNode;
  /** After the body: badges, amounts, row actions. Also the row's own flex
   *  child(ren), so several items keep the row's gap. */
  trailing?: ReactNode;
  /** Makes the body (primary + secondary) a real `<button>`: keyboard
   *  reachable, activated by Enter/Space. Never put on the `<li>`; leading
   *  and trailing controls stay outside the button. */
  onClick?: () => void;
  /** Extra classes for the body (the button or div around primary/secondary). */
  bodyClassName?: string;
  /** Full-width content under the main line, e.g. an inline form. */
  children?: ReactNode;
}

/**
 * One row of an `EntityList`. At least 44px high on a touch screen. Hover
 * feedback uses Tailwind's `hover:` variant, which v4 emits only under
 * `@media (hover: hover)`, so touch devices never get a stuck hover.
 */
export function ListRow({
  leading, primary, secondary, trailing, onClick, bodyClassName, children, className, ...rest
}: ListRowProps) {
  const body = (
    <>
      <span data-slot="list-row-primary" className={cn('block', onClick && 'group-hover/row:underline')}>{primary}</span>
      {secondary && <span data-slot="list-row-secondary" className="block text-xs text-muted">{secondary}</span>}
    </>
  );
  return (
    <li
      data-slot="list-row"
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface px-3 py-2 pointer-coarse:min-h-11',
        className,
      )}
      {...rest}
    >
      {leading}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className={cn(
            'group/row min-w-0 flex-1 rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary pointer-coarse:min-h-11',
            bodyClassName,
          )}
        >
          {body}
        </button>
      ) : (
        <div className={cn('min-w-0 flex-1', bodyClassName)}>{body}</div>
      )}
      {trailing}
      {children && <div className="basis-full">{children}</div>}
    </li>
  );
}

export interface EntityListProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  /** Renders one item, normally as a `ListRow`. */
  renderItem: (item: T) => ReactNode;
  /** Shown instead of the list when `items` is empty. Omit to render
   *  nothing, when the page owns a wider empty condition. */
  empty?: EmptyStateProps;
  /** Draws list-row skeletons instead of the items. */
  loading?: boolean;
  /** How many skeleton rows to draw while loading. */
  loadingRows?: number;
  /** Odd/even row grounds (the `zebra` utility). On by default. */
  zebra?: boolean;
  /** Classes for the `<ul>`, e.g. row spacing; defaults to `space-y-1`. */
  className?: string;
  'aria-label'?: string;
}

/**
 * The shared list for surfaces that are not tables: wraps the `<ul>` (with
 * the optional zebra ground), the shared empty state and the list skeleton.
 */
export function EntityList<T>({
  items, getKey, renderItem, empty, loading, loadingRows, zebra = true, className, 'aria-label': ariaLabel,
}: EntityListProps<T>) {
  if (loading) return <Skeleton variant="list" rows={loadingRows} />;
  if (items.length === 0) return empty ? <EmptyState {...empty} /> : null;
  return (
    <ul data-slot="entity-list" aria-label={ariaLabel} className={cn(zebra && 'zebra', 'space-y-1', className)}>
      {items.map((item) => <Fragment key={getKey(item)}>{renderItem(item)}</Fragment>)}
    </ul>
  );
}
