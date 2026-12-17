import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface PageHeaderProps {
  /** The page's title. Rendered as the page's single `<h1>`. */
  title: ReactNode;
  /** One line under the title. */
  subtitle?: ReactNode;
  /** Page-level actions, right-aligned on wide screens, wrapping below on a phone. */
  actions?: ReactNode;
  /** An optional back affordance (a link or button) shown above the title. */
  back?: ReactNode;
  /** Keep the h1 for assistive technology but hide it visually — for routes
   *  whose only visible title is the top bar's route name. Renders no
   *  subtitle, actions or back slot. */
  visuallyHidden?: boolean;
  className?: string;
}

/**
 * The one page header: title, optional subtitle, optional back link and the
 * page's actions. Every page in the app shell renders exactly one of these,
 * so the document has exactly one `<h1>` and titles look alike everywhere.
 */
export function PageHeader({ title, subtitle, actions, back, visuallyHidden, className }: PageHeaderProps) {
  if (visuallyHidden) return <h1 className="sr-only">{title}</h1>;
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-2', className)}>
      <div className="min-w-0 space-y-1">
        {back && <div className="text-sm">{back}</div>}
        <h1 className="text-2xl leading-tight text-fg">{title}</h1>
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
