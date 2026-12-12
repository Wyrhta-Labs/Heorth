import * as React from 'react';
import { cn } from '@/lib/utils';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {}

/** The class string of the one styled native select. Exported only for the
 *  rare control that must look like a select without being one. */
export const selectStyles =
  'h-9 w-full rounded-control border border-line-strong bg-surface px-2.5 text-sm text-fg transition-colors focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary-border disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:h-11';

/**
 * The one styled native `<select>`. Native on purpose: the platform picker is
 * the best one on a phone and on the wall. Full width by default; pass
 * `className="w-auto"` for an inline filter.
 */
const Select = React.forwardRef<HTMLSelectElement, SelectProps>(({ className, ...props }, ref) => (
  <select ref={ref} className={cn(selectStyles, className)} {...props} />
));
Select.displayName = 'Select';

export { Select };
