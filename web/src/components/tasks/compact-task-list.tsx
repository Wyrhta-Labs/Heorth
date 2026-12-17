import { useTranslation } from 'react-i18next';
import { useFormatters } from '@/hooks/use-formatters';
import { useHouseholdZone } from '@/hooks/use-household-zone';
import { keepHighlighted } from '@/lib/day-focus';
import { todayInTimeZone } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { Task } from '@/lib/types';
import { EmptyState } from '@/components/ui/empty-state';

interface Props {
  tasks: Task[];
  limit?: number;
  onToggle: (task: Task) => void;
  /** Highlight (and keep in view) the tasks due on this household day. */
  highlightDay?: string;
}

/**
 * Compact due-soon task rows: due date sorted ascending (undated last), capped
 * at `limit`. Built for the phone Today screen but deliberately generic
 * (no phone-specific chrome) — the Hearth wall view (Task 2.5) can reuse this
 * for its "due tasks" column instead of re-deriving the sort/cap logic.
 */
export default function CompactTaskList({ tasks, limit = 5, onToggle, highlightDay }: Props) {
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  // Due dates are the household's: not shown until its zone is known.
  const { zone, ready } = useHouseholdZone();
  const sorted = [...tasks].sort((a, b) => {
    if (!a.dueAt && !b.dueAt) return 0;
    if (!a.dueAt) return 1;
    if (!b.dueAt) return -1;
    return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
  });
  // Which day a task is due on is the household's reading: nothing is highlighted before the zone is known.
  const isHighlighted = (task: Task) =>
    ready && !!highlightDay && !!task.dueAt && todayInTimeZone(zone, new Date(task.dueAt)) === highlightDay;
  const shown = keepHighlighted(sorted, limit, isHighlighted);

  if (shown.length === 0) return <EmptyState compact className="items-center py-2 text-center" title={t('tasks.noOpenTasks')} />;

  return (
    <ul className="zebra space-y-1.5">
      {shown.map((task) => (
        <li
          key={task.id}
          data-highlight={isHighlighted(task) ? 'true' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-lg border px-3 py-2 pointer-coarse:min-h-11',
            isHighlighted(task) ? 'border-ember bg-ember/10' : 'border-tan bg-card',
          )}
        >
          {/* 44px hit area for the checkbox alone on touch; the title is not a
              completion target. */}
          <label data-touch-target className="flex shrink-0 items-center justify-center pointer-coarse:-m-3 pointer-coarse:size-11">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-ember"
              checked={false}
              onChange={() => onToggle(task)}
              aria-label={t('tasks.completeAria', { title: task.title })}
            />
          </label>
          <span className="flex-1 text-sm text-ink truncate">{task.title}</span>
          {ready && task.dueAt && <span className="text-xs text-ash shrink-0">{formatDate(task.dueAt, zone)}</span>}
        </li>
      ))}
      {tasks.length > limit && (
        <li className="text-xs text-ash text-center pt-1">{t('tasks.more', { count: tasks.length - limit })}</li>
      )}
    </ul>
  );
}
