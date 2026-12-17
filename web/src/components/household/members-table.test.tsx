import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MembersTable from './members-table';
import type { Member } from '@/lib/types';

const member = (over: Partial<Member>): Member => ({
  id: 'm1', createdAt: '', updatedAt: '', email: 'a@h.io', handle: null,
  role: 'adult', displayName: 'Ada', avatarColor: 'ember', ...over,
});

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function phone() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
}

describe('MembersTable', () => {
  it('shows a role dropdown when the caller can manage', () => {
    render(<MembersTable members={[member({})]} canManage onEdit={vi.fn()} onRole={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByRole('combobox', { name: 'Role for Ada' })).toBeInTheDocument();
  });

  it('shows a read-only role badge when the caller cannot manage', () => {
    render(<MembersTable members={[member({})]} canManage={false} onEdit={vi.fn()} onRole={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('adult')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();
  });

  it('renders the shared table with named row actions', async () => {
    const onEdit = vi.fn();
    render(<MembersTable members={[member({})]} canManage onEdit={onEdit} onRole={vi.fn()} onDelete={vi.fn()} />);
    const table = screen.getByRole('table', { name: 'Members' });
    expect(within(table).getByRole('rowheader', { name: /Ada/ })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Edit Ada' }));
    expect(onEdit).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Remove Ada' })).toBeInTheDocument();
  });

  it('below md, each member is a card whose role select and actions are reachable by keyboard', async () => {
    phone();
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<MembersTable members={[member({}), member({ id: 'm2', displayName: 'Ben', email: 'b@h.io' })]} canManage onEdit={vi.fn()} onRole={vi.fn()} onDelete={onDelete} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    await user.tab();
    expect(screen.getByRole('combobox', { name: 'Role for Ada' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Edit Ada' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Remove Ada' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1' }));
  });
});
