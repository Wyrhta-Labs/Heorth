import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  createRootRoute, createRoute, createRouter, createMemoryHistory, Outlet, RouterProvider,
} from '@tanstack/react-router';
import { PageHeader } from '@/components/ui/page-header';
import { rootFallbackOptions, routerFallbackOptions } from './route-fallback';

/** Same shape as the app: root -> pathless auth layout -> /household layout -> $tab. */
function renderAt(path: string) {
  const root = createRootRoute({ ...rootFallbackOptions, component: () => <Outlet /> });
  const auth = createRoute({ getParentRoute: () => root, id: 'auth', component: () => <main><Outlet /></main> });
  const household = createRoute({
    getParentRoute: () => auth,
    path: '/household',
    component: () => (<div><PageHeader title="Household" /><Outlet /></div>),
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
    routeTree: root.addChildren([auth.addChildren([household.addChildren([tab])])]),
    history: createMemoryHistory({ initialEntries: [path] }),
    ...routerFallbackOptions,
  });
  render(<RouterProvider router={router} />);
}

const h1s = () => screen.getAllByRole('heading', { level: 1 });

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

  it('an unmatched path under a layout shows the stock Not Found at the root, not under the layout h1', async () => {
    renderAt('/household/members/extra');
    expect(await screen.findByText('Not Found')).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
    expect(screen.queryByText('Household')).not.toBeInTheDocument();
  });

  it('a child route render error shows the stock error panel at the root with one h1', async () => {
    renderAt('/household/render-boom');
    expect(await screen.findByText('Something went wrong!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /(show|hide) error/i })).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });

  it('a child route loader error shows the stock error panel at the root with one h1', async () => {
    renderAt('/household/loader-boom');
    expect(await screen.findByText('Something went wrong!')).toBeInTheDocument();
    expect(h1s()).toHaveLength(1);
  });
});
