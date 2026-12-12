import { Trash2, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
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

export default function MembersTable({ members, canManage, onEdit, onRole, onDelete }: Props) {
  const { t } = useTranslation();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('settings.members.header.member')}</TableHead>
          <TableHead>{t('settings.members.header.email')}</TableHead>
          <TableHead>{t('settings.members.header.role')}</TableHead>
          <TableHead className="w-24"></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((m) => (
          <TableRow key={m.id}>
            <TableCell>
              <div className="flex items-center gap-2">
                <MemberAvatar name={m.displayName} color={m.avatarColor} size="sm" />
                <span className="font-medium">{m.displayName}</span>
              </div>
            </TableCell>
            <TableCell className="text-sm text-ash">{m.email}</TableCell>
            <TableCell>
              {canManage ? (
                <Select aria-label={t('settings.members.roleFor', { name: m.displayName })} value={m.role} onChange={(e) => onRole(m.id, e.target.value as Role)}
                  className="h-8 w-auto px-2 text-xs">
                  {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{t(r.labelKey)}</option>)}
                </Select>
              ) : <Badge variant="outline">{m.role}</Badge>}
            </TableCell>
            <TableCell>
              {canManage && (
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => onEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="text-danger" onClick={() => onDelete(m)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
