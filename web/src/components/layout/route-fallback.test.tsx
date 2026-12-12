import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  createRootRoute, createRoute, createRouter, createMemoryHistory, Outlet, RouterProvider,
} from '@tanstack/react-router';
import { PageHeader } from '@/components/ui/page-header';
import { rootFallbackOptions, routerFallbackOptions, StockNotFound } from './route-fallback';

/**
 * Same shape as the app: root -> pathless auth layout (nav + main, no h1) ->
 * a leaf (/calendar) and a /household layout with a PageHeader -> $tab.
 */
function renderAt(path: string) {
  const root = createRootRoute({ ...rootFallbackOptions, component: () => <Outlet /> });
  const auth = createRoute({
    getParentRoute: () => root,
    id: 'auth',
    component: () => (<><nav aria-label="App">nav</nav><main><Outlet /></main></>),
  });
  const calendar = createRoute({ getParentRoute: () => auth, path: '/calendar', component: () => <PageHeader title="Calendar" /> });
  const household = createRoute({
    getParentRoute: () => auth,
    path: '/household',
    notFoundComponent: StockNotFound,
    component: () => (<div><PageHeader title="Household" /><nav aria-label="Household tabs">tabs</nav><Outlet /></div>),
  });
  const tab = createRoute({
    getParentRoute: () => household,
    path: '$tab',
    loader: ({ params }) => { if (params.tab === 'loader-boom') throw new Error('loader boom'); },
    component: function Tab() {
      const { tab: name } = tab.useParams();
      if (name === 'render-boom') throw new Error('render boom');
      return <p>tab {name}</p>;
    },
  });
  const router = createRouter({
    routeTree: root.addChildren([auth.addChildren([calendar, household.addChildren([tab])])]),
    history: createMemoryHistory({ initialEntries: [path] }),
    ...routerFallbackOptions,
  });
  render(<RouterProvider router={router} />);
}

const h1s = () => screen.getAllByRole('heading', { level: 1 });
const appNav = () => screen.queryByRole('navigation', { name: 'App' });

describe('router fallbacks keep exactly one h1', () => {
  // The thrown test errors are expected; keep jsdom from reporting them as uncaught.
  const swallow = (e: ErrorEvent) => e.preventDefault();
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.addEventListener('error', swallow);
  });
  afterEach(() => {
    window.removeEventListener('error', swallow);
    vi.restoreAllMocks();
  });

  it('a matched nested route renders only its page h1', async () => {
    renderAt('/household/members');
    expect(await screen.findByText('tab members')).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });

  it('/nowhere: stock Not Found at the root with one (hidden) h1', async () => {
    renderAt('/nowhere');
    expect(await screen.findByText('Not Found')).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(appNav()).toBeNull();
  });

  it('/calendar/extra: stock Not Found inside the app layout, nav kept, one h1', async () => {
    renderAt('/calendar/extra');
    expect(await screen.findByText('Not Found')).toBeInTheDocument();
    expect(appNav()).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(screen.queryByRole('heading', { name: 'Calendar' })).toBeNull();
  });

  it('/household/members/extra: stock Not Found in the Household outlet under its own h1', async () => {
    renderAt('/household/members/extra');
    expect(await screen.findByText('Not Found')).toBeInTheDocument();
    expect(appNav()).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Household tabs' })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(h1s()[0]).toHaveTextContent('Household');
  });

  it('a child route render error shows the stock error panel with one h1', async () => {
    renderAt('/household/render-boom');
    expect(await screen.findByText('Something went wrong!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /(show|hide) error/i })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });

  it('a child route loader error shows the stock error panel with one h1', async () => {
    renderAt('/household/loader-boom');
    expect(await screen.findByText('Something went wrong!')).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });
});
