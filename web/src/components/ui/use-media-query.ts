import { useCallback, useSyncExternalStore } from 'react';

/** Tailwind's `md` breakpoint (48rem): tables and matrices from here up, cards and stacks below. */
export const MD_UP = '(min-width: 48rem)';

/**
 * Whether a media query matches, kept live across resizes and rotations.
 * Where `matchMedia` does not exist (jsdom, very old engines) it returns
 * `fallback`; for `MD_UP` that is `true`, the desktop layout.
 */
export function useMediaQuery(query: string, fallback = true): boolean {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const subscribe = useCallback((onChange: () => void) => {
    if (!supported) return () => {};
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query, supported]);
  return useSyncExternalStore(
    subscribe,
    () => (supported ? window.matchMedia(query).matches : fallback),
    () => fallback,
  );
}
