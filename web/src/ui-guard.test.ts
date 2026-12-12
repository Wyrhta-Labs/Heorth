import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Shared-UI invariants, in the spirit of colour-guard.test.ts: cheap source
 * scans that keep pages on the shared primitives in components/ui/.
 */
const SRC = resolve(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const sources = files(SRC).map((path) => ({
  rel: relative(SRC, path).replaceAll('\\', '/'),
  text: readFileSync(path, 'utf8'),
}));

/** Pages outside the app shell, with their own full-bleed layout. */
const NO_PAGE_HEADER: Record<string, string> = {
  'pages/hearth.tsx': 'kiosk wall display outside the app shell; its h1 is the weekday',
  'pages/login.tsx': 'sign-in card outside the app shell; its h1 is the brand',
};

describe('shared UI guard', () => {
  it('no raw <select> outside components/ui/', () => {
    const offenders = sources
      .filter((f) => !f.rel.startsWith('components/ui/'))
      .filter((f) => /<select[\s>]/.test(f.text.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('no local selectClass constant in pages or components', () => {
    const offenders = sources
      .filter((f) => /\b(selectClass|SELECT_CLASS)\b/.test(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('every Select has a label (an id for a <Label htmlFor>, or an aria-label)', () => {
    const offenders: string[] = [];
    for (const f of sources.filter((x) => !x.rel.startsWith('components/ui/'))) {
      for (const m of f.text.matchAll(/<Select\b([^<]*)/g)) {
        if (!/\bid=|aria-label=|aria-labelledby=/.test(m[1]!)) offenders.push(`${f.rel}: ${m[0].slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('components/ui/ has no domain imports', () => {
    const offenders = sources
      .filter((f) => f.rel.startsWith('components/ui/'))
      .filter((f) => /from\s+['"]@\/(api\/|lib\/types)/.test(f.text))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('every app-shell page renders its title through PageHeader, never a raw <h1>', () => {
    const pages = sources.filter((f) => f.rel.startsWith('pages/') && !(f.rel in NO_PAGE_HEADER));
    expect(pages.length).toBeGreaterThan(0);
    const missing = pages.filter((f) => !f.text.includes('<PageHeader')).map((f) => f.rel);
    const rawH1 = sources
      .filter((f) => !f.rel.startsWith('components/ui/') && !(f.rel in NO_PAGE_HEADER))
      .filter((f) => /<h1[\s>]/.test(f.text))
      .map((f) => f.rel);
    expect({ missing, rawH1 }).toEqual({ missing: [], rawH1: [] });
  });
});
