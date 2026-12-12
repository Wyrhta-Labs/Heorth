import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '@/i18n';
import { weekOfIso } from '@/lib/format';
import type { MealPlanEntry, Recipe } from '@/lib/types';
import WeekPlanner from './week-planner';
import { de, enUS, type Locale } from 'date-fns/locale';

// The date-fns locale comes from the household's I18nProvider; stand it in here.
const dateLocale = vi.hoisted(() => ({ current: null as Locale | null }));
vi.mock('@/hooks/use-i18n', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-i18n')>()),
  useDateFnsLocale: () => dateLocale.current ?? enUS,
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); dateLocale.current = null; });

function phone() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} }));
}

const zucchini: Recipe = {
  id: 'r-zucchini', createdAt: '', updatedAt: '', title: 'Zucchini bake', servings: 2,
  ingredients: [], steps: [], tags: [], createdBy: 'm1',
};
// Week of Mon 20 – Sun 26 July 2026.
const entries: MealPlanEntry[] = [
  { id: 'p1', createdAt: '', updatedAt: '', date: '2026-07-22', slot: 'supper', recipeId: zucchini.id, freeText: null, cook: null, helper: null, recipe: zucchini },
  { id: 'p2', createdAt: '', updatedAt: '', date: '2026-07-23', slot: 'lunch', recipeId: null, freeText: 'Leftovers', cook: null, helper: null },
];
const days = weekOfIso('2026-07-22');

const RECIPE = 'Wednesday, July 22nd, 2026, Supper: Zucchini bake';
const FREE_TEXT = 'Thursday, July 23rd, 2026, Lunch: Leftovers';
const EMPTY = 'Monday, July 20th, 2026, Breakfast: not planned';

describe.each([
  ['matrix (md and up)', () => {}],
  ['stacked days (below md)', phone],
])('WeekPlanner – %s', (_layout, setup) => {
  it('names empty, recipe and free-text cells with weekday, date, slot and content, and assigns that date and slot', async () => {
    setup();
    const onAssign = vi.fn();
    const user = userEvent.setup();
    render(<WeekPlanner days={days} entries={entries} onAssign={onAssign} />);
    expect(screen.getAllByRole('button')).toHaveLength(21);

    // The recipe label comes from the entry, not from the paged recipe list.
    const recipe = screen.getByRole('button', { name: RECIPE });
    expect(recipe).toHaveTextContent('Zucchini bake');
    await user.click(recipe);
    expect(onAssign).toHaveBeenLastCalledWith('2026-07-22', 'supper');

    const freeText = screen.getByRole('button', { name: FREE_TEXT });
    expect(freeText).toHaveTextContent('Leftovers');
    freeText.focus();
    await user.keyboard('{Enter}');
    expect(onAssign).toHaveBeenLastCalledWith('2026-07-23', 'lunch');

    const empty = screen.getByRole('button', { name: EMPTY });
    expect(empty).toHaveTextContent('+');
    await user.click(empty);
    expect(onAssign).toHaveBeenLastCalledWith('2026-07-20', 'breakfast');
  });

  it('localizes the cell names', async () => {
    setup();
    await i18n.changeLanguage('de');
    dateLocale.current = de;
    render(<WeekPlanner days={days} entries={entries} onAssign={() => {}} />);
    expect(screen.getByRole('button', { name: 'Mittwoch, 22. Juli 2026, Abendessen: Zucchini bake' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Montag, 20. Juli 2026, Frühstück: nicht geplant' })).toBeInTheDocument();
  });
});

describe('WeekPlanner cell content', () => {
  it('treats a real "—" as planned content, and only an entry without content as not planned', () => {
    const dash: MealPlanEntry[] = [
      { id: 'd1', createdAt: '', updatedAt: '', date: '2026-07-24', slot: 'lunch', recipeId: null, freeText: '—', cook: null, helper: null },
      { id: 'd2', createdAt: '', updatedAt: '', date: '2026-07-25', slot: 'lunch', recipeId: null, freeText: null, cook: null, helper: null },
    ];
    render(<WeekPlanner days={days} entries={dash} onAssign={() => {}} />);
    const planned = screen.getByRole('button', { name: 'Friday, July 24th, 2026, Lunch: —' });
    expect(planned).toHaveTextContent('—');
    expect(planned).toHaveClass('bg-ember/5');
    // An entry with neither recipe nor text keeps its "—" mark but is not planned.
    const bare = screen.getByRole('button', { name: 'Saturday, July 25th, 2026, Lunch: not planned' });
    expect(bare).toHaveTextContent('—');
    expect(bare).toHaveClass('border-dashed');
  });

  it('lets long words wrap, and matrix cells grow from a minimum height', () => {
    const long: MealPlanEntry[] = [
      { id: 'l1', createdAt: '', updatedAt: '', date: '2026-07-22', slot: 'supper', recipeId: null, freeText: 'Donaudampfschifffahrtsgesellschaftseintopf', cook: null, helper: null },
    ];
    render(<WeekPlanner days={days} entries={long} onAssign={() => {}} />);
    const b = screen.getByRole('button', { name: /Donaudampf/ });
    expect(b).toHaveClass('break-words', '[overflow-wrap:anywhere]', 'min-h-16');
    expect(b).not.toHaveClass('h-16');
  });
});

describe('WeekPlanner layouts', () => {
  it('on md and up keeps the matrix: days as column headers, slots as row headers', () => {
    render(<WeekPlanner days={days} entries={entries} onAssign={() => {}} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(
      ['Mon 20', 'Tue 21', 'Wed 22', 'Thu 23', 'Fri 24', 'Sat 25', 'Sun 26'],
    );
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Breakfast', 'Lunch', 'Supper']);
    for (const h of within(table).getAllByRole('rowheader')) expect(h).toHaveAttribute('scope', 'row');
  });

  it('below md stacks seven day sections, each with three full-width ≥44px slot buttons and no table', () => {
    phone();
    render(<WeekPlanner days={days} entries={entries} onAssign={() => {}} />);
    expect(screen.queryByRole('table')).toBeNull();
    const sections = screen.getAllByRole('region');
    expect(sections.map((s) => s.getAttribute('aria-labelledby') && within(s).getByRole('heading').textContent)).toEqual(
      ['Mon 20', 'Tue 21', 'Wed 22', 'Thu 23', 'Fri 24', 'Sat 25', 'Sun 26'],
    );
    const wednesday = screen.getByRole('region', { name: 'Wed 22' });
    const buttons = within(wednesday).getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Wednesday, July 22nd, 2026, Breakfast: not planned',
      'Wednesday, July 22nd, 2026, Lunch: not planned',
      RECIPE,
    ]);
    for (const b of buttons) expect(b).toHaveClass('w-full', 'min-h-11');
  });
});
