import { Trash2, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DataTable, type Column } from '@/components/ui/data-table';
import { MemberAvatar } from '@/components/ui/member-avatar';
import { ROLE_OPTIONS } from '@/lib/constants';
import type { Member, Role } from '@/lib/types';
import { Select } from '@/components/ui/select';

interface Props {
  members: Member[];
  canManage: boolean;
  onEdit: (m: Member) => void;
  onRole: (id: string, role: Role) => void;
  onDelete: (m: Member) => void;
}

/** Household members in the API's order; a short, fully loaded list with no sort control (none existed). */
export default function MembersTable({ members, canManage, onEdit, onRole, onDelete }: Props) {
  const { t } = useTranslation();
  const columns: Column<Member>[] = [
    {
      id: 'member', header: t('settings.members.header.member'),
      cell: (m) => (
        <span className="flex items-center gap-2">
          <MemberAvatar name={m.displayName} color={m.avatarColor} size="sm" />
          <span className="font-medium">{m.displayName}</span>
        </span>
      ),
    },
    { id: 'email', header: t('settings.members.header.email'), className: 'text-ash', cell: (m) => m.email },
    {
      id: 'role', header: t('settings.members.header.role'),
      cell: (m) => canManage ? (
        <Select aria-label={t('settings.members.roleFor', { name: m.displayName })} value={m.role} onChange={(e) => onRole(m.id, e.target.value as Role)}
          className="h-9 w-auto px-2 text-sm">
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{t(r.labelKey)}</option>)}
        </Select>
      ) : <Badge variant="outline">{m.role}</Badge>,
    },
  ];
  if (canManage) {
    columns.push({
      id: 'actions', header: t('common.actions'), hideHeader: true, className: 'w-24',
      cell: (m) => (
        <span className="flex gap-1">
          <Button variant="ghost" size="icon" aria-label={t('settings.members.editLabel', { name: m.displayName })} onClick={() => onEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="text-danger" aria-label={t('settings.members.removeLabel', { name: m.displayName })} onClick={() => onDelete(m)}><Trash2 className="h-3.5 w-3.5" /></Button>
        </span>
      ),
    });
  }
  return <DataTable columns={columns} rows={members} getRowKey={(m) => m.id} caption={t('settings.tabs.members')} />;
}
