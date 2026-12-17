import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Field } from './field';
import { Input } from './input';
import { Select } from './select';

describe('Field', () => {
  it('wires the label to the control', () => {
    render(<Field label="Pattern"><Input /></Field>);
    expect(screen.getByLabelText('Pattern')).toBeInstanceOf(HTMLInputElement);
  });

  it('keeps an id the control already has', () => {
    render(<Field label="Envelope"><Select id="rule-envelope"><option>a</option></Select></Field>);
    expect(screen.getByLabelText('Envelope')).toHaveAttribute('id', 'rule-envelope');
  });

  it('uses the id prop when given', () => {
    render(<Field id="tz" label="Time zone"><Input /></Field>);
    expect(screen.getByLabelText('Time zone')).toHaveAttribute('id', 'tz');
  });

  it('describes the control with its hint', () => {
    render(<Field label="Priority" hint="Higher wins"><Input /></Field>);
    expect(screen.getByLabelText('Priority')).toHaveAccessibleDescription('Higher wins');
  });

  it('marks the control invalid and announces the error', () => {
    render(<Field label="Name" error="Required"><Input /></Field>);
    const input = screen.getByLabelText('Name');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Required');
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });

  it('shows a required marker and makes the control required', () => {
    render(<Field label="Title" required><Input /></Field>);
    const input = screen.getByRole('textbox', { name: 'Title' });
    expect(input).toBeRequired();
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden');
  });
});
