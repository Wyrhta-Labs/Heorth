import { format, parseISO } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@/hooks/use-formatters';
import { MD_UP, useMediaQuery } from '@/components/ui/use-media-query';
import { MEAL_SLOTS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { MealPlanEntry, MealSlot } from '@/lib/types';

interface Props {
  /** The week's seven household dates (`YYYY-MM-DD`), Monday first. */
  days: string[];
  entries: MealPlanEntry[];
  onAssign: (date: string, slot: MealSlot) => void;
}

/**
 * The household's week of meals. From md up (desktop, wall) a matrix with
 * the days as columns and the meal slots as row headers, so the week reads
 * at a glance. Below md seven stacked day sections with one full-width row
 * per slot — no sideways scrolling on a phone. Either way every cell is one
 * button that opens the picker for its date and slot, named with the full
 * weekday and date, the slot and what is planned.
 */
export default function WeekPlanner({ days, entries, onAssign }: Props) {
  const { t } = useTranslation();
  const { dayLabel, locale } = useFormatters();
  const wide = useMediaQuery(MD_UP);
  const cell = (iso: string, slot: MealSlot) => entries.find((e) => e.date === iso && e.slot === slot);

  const button = (iso: string, slot: (typeof MEAL_SLOTS)[number], className: string) => {
    const entry = cell(iso, slot.value);
    // What is planned, decided before any display fallback: the entry carries
    // its recipe (the recipe list is paged and would miss it), else free text.
    const content = entry?.recipe?.title || entry?.freeText || null;
    const shown = content ?? (entry ? '—' : '+');
    const name = t('meals.cellLabel', {
      day: format(parseISO(iso), 'PPPP', { locale }),
      slot: t(slot.labelKey),
      content: content ?? t('meals.notPlanned'),
    });
    return (
      <button type="button" aria-label={name} onClick={() => onAssign(iso, slot.value)}
        // Lets the picker return focus to this date and slot even if a
        // rotation swapped the layout (and this element) while it was open.
        data-focus-key={`meal-cell:${iso}:${slot.value}`}
        className={cn('w-full rounded-lg border p-1.5 text-left break-words [overflow-wrap:anywhere]', className,
          content ? 'border-ember/40 bg-ember/5 text-ink' : 'border-dashed border-tan text-ash')}>
        {shown}
      </button>
    );
  };

  if (!wide) {
    return (
      <div className="space-y-4" data-layout="stacked">
        {days.map((iso) => {
          const { dow, dom } = dayLabel(parseISO(iso));
          const headingId = `meal-day-${iso}`;
          return (
            <section key={iso} aria-labelledby={headingId} className="space-y-1.5">
              <h2 id={headingId} className="text-sm font-semibold text-ink">{dow} {dom}</h2>
              {MEAL_SLOTS.map((s) => (
                <div key={s.value} className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2">
                  <span aria-hidden className="text-xs uppercase text-ash">{t(s.labelKey)}</span>
                  {button(iso, s, 'min-h-11 text-sm')}
                </div>
              ))}
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-2" data-layout="matrix">
        <thead>
          <tr>
            <td className="w-24" />
            {days.map((iso) => {
              const { dow, dom } = dayLabel(parseISO(iso));
              return <th key={iso} scope="col" className="text-center text-xs text-ash font-medium">{dow} {dom}</th>;
            })}
          </tr>
        </thead>
        <tbody>
          {MEAL_SLOTS.map((s) => (
            <tr key={s.value}>
              <th scope="row" className="text-left text-xs font-normal uppercase text-ash pr-2 whitespace-nowrap">{t(s.labelKey)}</th>
              {days.map((iso) => <td key={iso}>{button(iso, s, 'min-h-16 text-xs')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
