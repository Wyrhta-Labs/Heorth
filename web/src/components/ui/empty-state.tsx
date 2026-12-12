import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  /** The one line that says there is nothing here. */
  title: ReactNode;
  /** An optional icon above the title. */
  icon?: LucideIcon;
  /** A second, quieter line: what to do about it. */
  hint?: ReactNode;
  /** An optional call to action (usually a Button). */
  action?: ReactNode;
  /** Inline treatment inside a card or list: left-aligned, no padding. */
  compact?: boolean;
  /** Extra classes for the title line, e.g. on a dark or display card. */
  titleClassName?: string;
  className?: string;
}

/**
 * The one empty-state vocabulary: replaces the hand-written "Nothing here"
 * paragraphs each page used to carry.
 */
export function EmptyState({ title, icon: Icon, hint, action, compact, titleClassName, className }: EmptyStateProps) {
  return (
    <div
      data-slot="empty-state"
      className={cn(
        'flex flex-col gap-1',
        compact ? 'items-start text-left' : 'items-center justify-center gap-2 rounded-card border border-dashed border-line px-6 py-10 text-center',
        className,
      )}
    >
      {Icon && <Icon className={cn('text-faint', compact ? 'h-4 w-4' : 'h-7 w-7')} aria-hidden />}
      <p className={cn('text-muted', compact ? 'text-sm' : 'text-base font-medium text-fg', titleClassName)}>{title}</p>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {action && <div className={compact ? 'mt-1' : 'mt-2'}>{action}</div>}
    </div>
  );
}
