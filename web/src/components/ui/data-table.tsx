import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { Skeleton } from './skeleton';
import { MD_UP, useMediaQuery } from './use-media-query';

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right' | 'center';
  /** Right-aligned with tabular figures (amounts, counts). */
  numeric?: boolean;
  /** Offers a sort control when the table has onSortChange. Ignored with hideHeader. */
  sortable?: boolean;
  className?: string;
  /** The header names the column for assistive technology only (e.g. row actions); never sortable. */
  hideHeader?: boolean;
}

export interface SortState { id: string; dir: 'asc' | 'desc' }

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  /**
   * The current sort. DataTable renders `rows` in the order given; the caller
   * sorts them (client-side only when the list is fully loaded, otherwise on
   * the server).
   */
  sort?: SortState | null;
  onSortChange?: (next: SortState | null) => void;
  empty?: ReactNode;
  loading?: boolean;
  /** Makes the first cell of each row a button that opens the row. */
  onRowClick?: (row: T) => void;
  /** Accessible name of each row's button; defaults to the first cell's text. */
  rowLabel?: (row: T) => string;
  stickyHeader?: boolean;
  /** Odd/even row grounds; opt-in. */
  zebra?: boolean;
  /** comfortable: ≥44px rows (touch, default); compact: ≥40px (desktop-first tables). */
  density?: 'comfortable' | 'compact';
  /** Extra classes for one row (table row or card), e.g. a state ground. */
  rowClassName?: (row: T) => string | undefined;
  /** Visually hidden table caption; also names the card list below md. */
  caption?: string;
  className?: string;
}

/** asc → desc → unsorted (the list's own order). */
export function nextSort(current: SortState | null | undefined, id: string): SortState | null {
  if (current?.id !== id) return { id, dir: 'asc' };
  return current.dir === 'asc' ? { id, dir: 'desc' } : null;
}

const alignOf = (c: Column<unknown>) => c.align ?? (c.numeric ? 'right' : 'left');
const alignClass = (c: Column<unknown>) => {
  const align = alignOf(c);
  return cn(align === 'left' && 'text-left', align === 'right' && 'text-right', align === 'center' && 'text-center', c.numeric && 'tabular-nums');
};

function SortIcon({ dir }: { dir?: 'asc' | 'desc' }) {
  const Icon = dir === 'asc' ? ArrowUp : dir === 'desc' ? ArrowDown : ChevronsUpDown;
  return <Icon aria-hidden className={cn('h-3.5 w-3.5 shrink-0', !dir && 'text-faint')} />;
}

/**
 * The one row-oriented data table. From md up it is a semantic table
 * (column headers with scope, sortable headers as buttons with aria-sort on
 * the th, the first cell as the row header). Below md every row becomes a
 * definition-list card — first column as the title, the others as
 * label/value pairs — so a phone never scrolls a table sideways. Only one
 * layout is in the DOM at a time.
 */
export function DataTable<T>({
  columns, rows, getRowKey, sort, onSortChange, empty, loading, onRowClick, rowLabel,
  stickyHeader, zebra, density = 'comfortable', rowClassName, caption, className,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const wide = useMediaQuery(MD_UP);
  const cols = columns as Column<unknown>[];
  const [first, ...rest] = cols;

  if (loading) {
    return <Skeleton variant={wide ? 'table' : 'list'} columns={Math.min(columns.length, 5)} label={caption ? `${caption}: ${t('common.loading')}` : undefined} className={className} />;
  }
  if (rows.length === 0 && empty) return <>{empty}</>;

  const titleOf = (row: T) => {
    const content = first!.cell(row);
    if (!onRowClick) return content;
    return (
      <button
        type="button"
        onClick={() => onRowClick(row)}
        aria-label={rowLabel?.(row)}
        className="-mx-1 min-h-10 w-[calc(100%+0.5rem)] rounded-control px-1 text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        {content}
      </button>
    );
  };

  const sortable = (c: Column<unknown>) => !!c.sortable && !c.hideHeader && !!onSortChange;

  if (!wide) {
    const sortCols = cols.filter(sortable);
    return (
      <div className={cn('space-y-2', className)} data-layout="cards">
        {sortCols.length > 0 && (
          <div role="group" aria-label={t('common.sortBy')} className="flex flex-wrap items-center gap-1.5 text-sm">
            <span aria-hidden className="text-muted">{t('common.sortBy')}</span>
            {sortCols.map((c) => {
              const dir = sort?.id === c.id ? sort.dir : undefined;
              return (
                <button
                  key={c.id} type="button" aria-pressed={!!dir}
                  onClick={() => onSortChange!(nextSort(sort, c.id))}
                  className={cn('inline-flex min-h-11 items-center gap-1 rounded-control border border-line px-3', dir && 'border-primary text-primary')}
                >
                  {c.header}
                  <SortIcon dir={dir} />
                  {dir && <span className="sr-only">{t(dir === 'asc' ? 'common.sortAscending' : 'common.sortDescending')}</span>}
                </button>
              );
            })}
          </div>
        )}
        <ul aria-label={caption} className="space-y-2">
          {rows.map((row) => (
            <li key={getRowKey(row)} data-row className={cn('rounded-card border border-line bg-surface p-3', rowClassName?.(row))}>
              <div className={cn('font-medium text-fg', first!.className)}>{titleOf(row)}</div>
              {rest.length > 0 && (
                <dl className="mt-1.5 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                  {rest.map((c) => (
                    <div key={c.id} className="contents">
                      <dt className={cn('text-muted', c.hideHeader && 'sr-only')}>{c.header}</dt>
                      <dd className={cn('m-0 min-w-0 break-words', c.hideHeader && 'col-span-2', c.numeric && 'tabular-nums', c.className)}>{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const rowHeight = density === 'compact' ? 'h-10' : 'h-11';
  return (
    <div
      data-layout="table"
      className={cn('w-full overflow-x-auto rounded-control border border-line', stickyHeader && 'max-h-[70dvh] overflow-y-auto', className)}
    >
      <table className="w-full border-collapse text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {cols.map((c) => {
              const dir = sort?.id === c.id ? sort.dir : undefined;
              // aria-sort only on the header the rows are actually sorted by.
              const ariaSort = sortable(c) && dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined;
              return (
                <th
                  key={c.id} scope="col" aria-sort={ariaSort}
                  className={cn(
                    'h-10 whitespace-nowrap border-b-[1.5px] border-line bg-surface-2 px-3 text-xs font-bold uppercase tracking-[0.4px] text-muted',
                    alignClass(c), stickyHeader && 'sticky top-0 z-10',
                  )}
                >
                  {c.hideHeader ? <span className="sr-only">{c.header}</span> : sortable(c) ? (
                    <button
                      type="button"
                      onClick={() => onSortChange!(nextSort(sort, c.id))}
                      className={cn('inline-flex min-h-10 items-center gap-1 uppercase hover:text-fg', alignOf(c) === 'right' && 'flex-row-reverse')}
                    >
                      {c.header}
                      <SortIcon dir={dir} />
                    </button>
                  ) : c.header}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className={cn(zebra && 'zebra')}>
          {rows.map((row) => (
            <tr key={getRowKey(row)} className={cn('border-b border-line transition-colors last:border-0 hover:bg-surface-2', rowHeight, rowClassName?.(row))}>
              {cols.map((c, i) => {
                const cls = cn('px-3 py-1.5 align-middle', alignClass(c), c.className);
                return i === 0
                  ? <th key={c.id} scope="row" className={cn(cls, 'font-medium text-fg')}>{titleOf(row)}</th>
                  : <td key={c.id} className={cls}>{c.cell(row)}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
