import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

function sample() {
  render(
    <Table>
      <TableHeader><TableRow><TableHead>Name</TableHead></TableRow></TableHeader>
      <TableBody><TableRow><TableCell>Ada</TableCell></TableRow></TableBody>
    </Table>,
  );
}

describe('Table type scale', () => {
  it('sets body text to at least 14px', () => {
    sample();
    expect(screen.getByRole('table')).toHaveClass('text-sm');
    expect(screen.getByRole('table').className).not.toMatch(/text-\[1[0-3](\.\d+)?px\]/);
  });

  it('has no 10px headers', () => {
    sample();
    const th = screen.getByRole('columnheader', { name: 'Name' });
    expect(th).toHaveClass('text-xs');
    expect(th.className).not.toContain('text-[10px]');
  });

  it('gives rows the 44px touch minimum on a coarse pointer', () => {
    sample();
    expect(screen.getByRole('cell', { name: 'Ada' }).closest('tr')).toHaveClass('pointer-coarse:h-11');
  });
});
