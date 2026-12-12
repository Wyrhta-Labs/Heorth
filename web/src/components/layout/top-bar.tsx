import { Link } from '@tanstack/react-router';
import { MemberAvatar } from '@/components/ui/member-avatar';
import QuickCapture from '@/components/capture/quick-capture';
import { useWhoami } from '@/hooks/use-household';

/** The section name and, top right, the quick-capture menu. The member and
 *  sign-out live in the sidebar footer; on phone widths, where the sidebar is
 *  hidden, the avatar stays here. The name is a label, not a heading: each
 *  page's PageHeader renders the document's single level-1 heading. */
export default function TopBar({ title }: { title: string }) {
  const me = useWhoami().data?.data;
  return (
    <header className="z-[2] flex h-[52px] shrink-0 items-center gap-3.5 border-b border-line bg-surface px-4 shadow-card md:px-5">
      <p className="font-sans text-[15px] font-bold text-fg">{title}</p>
      <div className="ml-auto flex items-center gap-2">
        <QuickCapture />
        {me && (
          <Link to="/profile" className="md:hidden" title={me.displayName}>
            <MemberAvatar name={me.displayName} color={me.avatarColor} size="sm" />
          </Link>
        )}
      </div>
    </header>
  );
}
