import * as React from 'react';
import { cn } from '@/lib/utils';

export interface CheckboxRowProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** The visible label; clicking it toggles the control. */
  label: React.ReactNode;
  /** An optional quieter second line under the label. */
  description?: React.ReactNode;
  /** A radio row shares the same layout; checkbox is the default. */
  type?: 'checkbox' | 'radio';
  /** Classes for the row (the `<label>`); `className` goes to the input. */
  rowClassName?: string;
}

/**
 * A labelled checkbox (or radio) row: the whole row is the hit target, at
 * least 44px high on a touch screen. Forwards its ref to the input so it
 * works with react-hook-form's `register`.
 */
const CheckboxRow = React.forwardRef<HTMLInputElement, CheckboxRowProps>(
  ({ label, description, type = 'checkbox', className, rowClassName, disabled, ...props }, ref) => (
    <label
      className={cn(
        'flex min-h-8 items-start gap-2.5 py-1 text-sm text-fg pointer-coarse:min-h-11 pointer-coarse:items-center',
        disabled && 'cursor-not-allowed opacity-60',
        rowClassName,
      )}
    >
      <input
        ref={ref}
        type={type}
        disabled={disabled}
        className={cn('mt-0.5 h-4 w-4 shrink-0 rounded border-line-strong accent-ember pointer-coarse:mt-0', className)}
        {...props}
      />
      <span className="min-w-0">
        <span className="block">{label}</span>
        {description && <span className="block text-xs text-muted">{description}</span>}
      </span>
    </label>
  ),
);
CheckboxRow.displayName = 'CheckboxRow';

export { CheckboxRow };
