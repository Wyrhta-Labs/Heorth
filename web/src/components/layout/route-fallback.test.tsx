import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createRootRoute, createRoute, createRouter, createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { RouteNotFound, RouteError } from './route-fallback';

function renderAt(path: string) {
  const root = createRootRoute();
  const ok = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>home</p> });
  const boom = createRoute({
    getParentRoute: () => root,
    path: '/boom',
    loader: () => { throw new Error('boom'); },
    component: () => <p>never</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([ok, boom]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultNotFoundComponent: RouteNotFound,
    defaultErrorComponent: RouteError,
  });
  render(<RouterProvider router={router} />);
}

describe('router fallback screens', () => {
  it('the not-found screen has exactly one h1 and a way home', async () => {
    renderAt('/nowhere');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to the start page' })).toHaveAttribute('href', '/');
  });

  it('the error screen has exactly one h1 and a retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderAt('/boom');
    expect(await screen.findByRole('heading', { level: 1, name: 'Something went wrong' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });
});
