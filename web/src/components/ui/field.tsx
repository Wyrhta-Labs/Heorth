import * as React from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldProps {
  /** The visible label, wired to the control with `htmlFor`. */
  label: React.ReactNode;
  /** The control's id. Generated when omitted; the control receives it. */
  id?: string;
  /** Helper text under the control. */
  hint?: React.ReactNode;
  /** Validation message; marks the control `aria-invalid`. */
  error?: React.ReactNode;
  /** Shows a required marker and sets `required` on the control. */
  required?: boolean;
  /** One form control element (Input, Select, Textarea, …). */
  children: React.ReactElement;
  className?: string;
}

type ControlProps = {
  id?: string;
  required?: boolean;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
};

/**
 * Label + control + hint + error. The label points at the control, hint and
 * error are attached with `aria-describedby`, and an error marks the control
 * invalid — so every form field is announced the same way.
 */
export function Field({ label, id, hint, error, required, children, className }: FieldProps) {
  const generated = React.useId();
  const child = children as React.ReactElement<ControlProps>;
  const controlId = id ?? child.props.id ?? generated;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [child.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  const control = React.cloneElement(child, {
    id: controlId,
    ...(required ? { required: true } : {}),
    ...(describedBy ? { 'aria-describedby': describedBy } : {}),
    ...(error ? { 'aria-invalid': true } : {}),
  });

  return (
    <div className={cn('space-y-1', className)}>
      <Label htmlFor={controlId}>
        {label}
        {required && <span aria-hidden className="ml-0.5 text-danger">*</span>}
      </Label>
      {control}
      {hint && <p id={hintId} className="text-xs text-muted">{hint}</p>}
      {error && <p id={errorId} role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
