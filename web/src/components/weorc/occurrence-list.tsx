import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { RoutineView, WeorcOccurrence } from '@/lib/types';
import { EntityList, ListRow } from '@/components/patterns/entity-list';

// Appearance on top of ListRow's shared layout (flex, gap, padding, 44px on touch).
const ROW_CLASS = 'border-tan bg-card';
const HIGHLIGHT_ROW_CLASS = 'border-ember bg-ember/10';

export interface OccurrenceEntry {
  routine: RoutineView;
  occurrence: WeorcOccurrence;
}

interface Props {
  entries: OccurrenceEntry[];
  emptyMessage: string;
  formatDate: (d: string | null | undefined) => string;
  /** Present only on the "Due now" list — "Coming up" rows render plainly,
   *  with no action to complete work that is not due yet. */
  onComplete?: (occurrenceId: string) => void;
  onSkip?: (occurrenceId: string) => void;
  /** Off where space is tight (the start page) — the Weorc page keeps it. */
  showProjectionProblem?: boolean;
  /** Highlight the occurrences due on this day (the start page's focused day). */
  highlightDueOn?: string;
  /** "Done" asks to be pressed a second time before it completes (the start page). */
  confirmComplete?: boolean;
}

/** Rows for one occurrence bucket ("Due now" / "Coming up"). A `projectionError`
 *  is surfaced as a quiet note next to the row, never as an alert — in the demo
 *  stack every occurrence is unprojected, permanently, and that is not a fault. */
export default function OccurrenceList(
  { entries, emptyMessage, formatDate, onComplete, onSkip, showProjectionProblem = true, highlightDueOn, confirmComplete = false }: Props,
) {
  const { t } = useTranslation();

  return (
    <EntityList
      items={entries}
      getKey={({ occurrence }) => occurrence.id}
      empty={{ compact: true, className: 'py-2', title: emptyMessage }}
      className="space-y-2"
      renderItem={({ routine, occurrence }) => (
        <ListRow
          // A stable, positively-asserted hook for "this row is rendering
          // plainly" — the row's classes never change when `projectionError`
          // is set, so a test needs something other than "no error class
          // present" to pin that the plain state is actually what shipped.
          data-projection={occurrence.projectionError ? 'error' : 'ok'}
          data-highlight={highlightDueOn && occurrence.dueOn === highlightDueOn ? 'true' : undefined}
          // The plain row's class list stays exactly as it is: the Weorc tests
          // pin it to prove a projectionError adds no visual alarm.
          className={highlightDueOn && occurrence.dueOn === highlightDueOn ? HIGHLIGHT_ROW_CLASS : ROW_CLASS}
          primary={<span className="text-sm font-medium">{routine.name}</span>}
          secondary={(
            <>
              <span className="block">{formatDate(occurrence.dueOn)}</span>
              {showProjectionProblem && occurrence.projectionError && (
                <span className="block text-ash">{t('weorc.projectionProblem')}</span>
              )}
            </>
          )}
          trailing={(onComplete || onSkip) && (
            <div className="flex shrink-0 gap-2">
              {onComplete && (confirmComplete
                ? <ConfirmDoneButton onConfirm={() => onComplete(occurrence.id)} />
                : <Button size="sm" onClick={() => onComplete(occurrence.id)}>{t('weorc.complete')}</Button>
              )}
              {onSkip && (
                <Button size="sm" variant="outline" onClick={() => onSkip(occurrence.id)}>{t('weorc.skip')}</Button>
              )}
            </div>
          )}
        />
      )}
    />
  );
}

const CONFIRM_WINDOW_MS = 4000;

/**
 * "Done" that needs a second press: the first arms it ("Sure?"), the second
 * completes. It disarms by itself after a few seconds, and stays disabled once
 * sent so a third tap cannot complete the same occurrence twice before the
 * list refreshes.
 */
function ConfirmDoneButton({ onConfirm }: { onConfirm: () => void }) {
  const { t } = useTranslation();
  const [state, setState] = useState<'idle' | 'armed' | 'sent'>('idle');

  useEffect(() => {
    if (state !== 'armed') return;
    const timer = setTimeout(() => setState('idle'), CONFIRM_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Button
      size="sm"
      variant={state === 'idle' ? 'default' : 'warning'}
      disabled={state === 'sent'}
      onBlur={() => state === 'armed' && setState('idle')}
      onClick={() => {
        if (state === 'idle') return setState('armed');
        setState('sent');
        onConfirm();
      }}
    >
      {state === 'idle' ? t('weorc.complete') : t('weorc.confirmComplete')}
    </Button>
  );
}
