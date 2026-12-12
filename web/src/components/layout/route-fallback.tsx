import { ErrorComponent, type ErrorComponentProps } from '@tanstack/react-router';

/*
 * Router fallbacks: TanStack's stock output, plus the route's one h1 where
 * nothing else provides it.
 *
 * Not-found keeps the router's default (fuzzy) placement: it renders in the
 * Outlet of the deepest matched layout, so the surrounding chrome survives as
 * on main. Root and the pathless auth layout render no h1, so their fallback
 * carries a visually hidden one (`NotFoundWithHeading`, the router default).
 * A layout that already renders a PageHeader (Household) uses the
 * paragraph-only `StockNotFound`, keeping its own h1 the only one.
 *
 * Errors: the root route's error component catches descendant errors and
 * renders the stock panel with the one h1.
 */
const FallbackHeading = () => <h1 className="sr-only">Heorth</h1>;

/** Stock not-found output, for a layout whose PageHeader already owns the h1. */
export function StockNotFound() {
  return <p>Not Found</p>;
}

/** Stock not-found output plus the route's one h1 (root and pathless layouts). */
export function NotFoundWithHeading() {
  return (
    <>
      <FallbackHeading />
      <StockNotFound />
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

/** Router options: the default not-found for layouts without their own h1. */
export const routerFallbackOptions = {
  defaultNotFoundComponent: NotFoundWithHeading,
} as const;

/** Root-route options: the error screen for the root and every descendant. */
export const rootFallbackOptions = {
  errorComponent: RootError,
} as const;
