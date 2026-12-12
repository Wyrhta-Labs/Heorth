import { ErrorComponent, type ErrorComponentProps } from '@tanstack/react-router';

/*
 * Router fallbacks: TanStack's stock output, plus the route's one h1.
 *
 * Both render at the ROOT route, which replaces every page (and with it every
 * other h1), so the heading count stays one however deep the failing route is:
 * - not-found: the router runs with notFoundMode 'root', so an unmatched path
 *   under a layout (/household/members/extra) does not render beneath that
 *   layout's own h1;
 * - errors: every non-root route rethrows (`BubbleRouteError`), so an error in
 *   a child route lands on the root route's boundary.
 * The h1 is visually hidden: the visible output stays the stock one.
 */
const FallbackHeading = () => <h1 className="sr-only">Heorth</h1>;

/** Stock not-found output (`<p>Not Found</p>`) with the route's one h1. */
export function RootNotFound() {
  return (
    <>
      <FallbackHeading />
      <p>Not Found</p>
    </>
  );
}

/** Stock error panel (Show/Hide Error) with the route's one h1. */
export function RootError({ error }: ErrorComponentProps) {
  return (
    <>
      <FallbackHeading />
      <ErrorComponent error={error} />
    </>
  );
}

/** Non-root routes hand their error up to the root route's boundary. */
export function BubbleRouteError({ error }: ErrorComponentProps): never {
  throw error;
}

/** Router options that put both fallbacks at the root. */
export const routerFallbackOptions = {
  notFoundMode: 'root',
  defaultErrorComponent: BubbleRouteError,
} as const;

/** Root-route options that render the fallbacks. */
export const rootFallbackOptions = {
  notFoundComponent: RootNotFound,
  errorComponent: RootError,
} as const;
