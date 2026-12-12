import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import ts from 'typescript';

/**
 * Shared-UI invariants, in the spirit of colour-guard.test.ts. The sources are
 * parsed with the TypeScript compiler, so the guards see real JSX elements
 * (opening and self-closing) and real imports — not strings or comments.
 * That each rendered route has exactly one h1 is asserted at runtime, in the
 * page tests.
 */
const SRC = resolve(__dirname);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

interface Source { rel: string; path: string; sf: ts.SourceFile }

const sources: Source[] = files(SRC).map((path) => ({
  rel: relative(SRC, path).replaceAll('\\', '/'),
  path,
  sf: ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true,
    path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
}));

type JsxTag = ts.JsxOpeningElement | ts.JsxSelfClosingElement;

function walk(node: ts.Node, visit: (n: ts.Node) => void) {
  visit(node);
  ts.forEachChild(node, (c) => walk(c, visit));
}

function jsxTags(sf: ts.SourceFile): JsxTag[] {
  const out: JsxTag[] = [];
  walk(sf, (n) => { if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) out.push(n); });
  return out;
}

const tagName = (tag: JsxTag) => tag.tagName.getText();

function attr(tag: JsxTag, name: string): ts.JsxAttribute | undefined {
  return tag.attributes.properties.find(
    (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name,
  );
}
const attrValue = (a: ts.JsxAttribute | undefined) => a?.initializer?.getText();

const where = (s: Source, n: ts.Node) =>
  `${s.rel}:${s.sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;

/** Resolve an import specifier to a path relative to src/, or null for a package. */
function resolveImport(from: Source, spec: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = join(SRC, spec.slice(2));
  else if (spec.startsWith('.')) base = resolve(dirname(from.path), spec);
  else return null;
  const hit = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]
    .find((p) => existsSync(p) && statSync(p).isFile()) ?? base;
  return relative(SRC, hit).replaceAll('\\', '/');
}

/** Routes outside the app shell, with their own full-bleed layout and own h1. */
const NO_PAGE_HEADER = new Set(['pages/hearth.tsx', 'pages/login.tsx']);

/** Interim: semantic table markup allowed until Slice 3's DataTable. */
const RAW_TABLE_ALLOWED = new Set(['components/ui/table.tsx', 'components/meals/week-planner.tsx']);

/** What components/ui/ may import inside src/: itself and neutral visual helpers. */
const UI_ALLOWED_LIBS = new Set(['lib/utils.ts', 'lib/avatar-palette.ts']);

const rawSelects = (s: Source) => jsxTags(s.sf).filter((t) => tagName(t) === 'select').map((t) => where(s, t));

function unlabelledSelects(s: Source): string[] {
  const tags = jsxTags(s.sf);
  const htmlFors = new Set(
    tags.filter((t) => ['Label', 'label'].includes(tagName(t)))
      .map((t) => attrValue(attr(t, 'htmlFor'))).filter(Boolean),
  );
  return tags.filter((t) => tagName(t) === 'Select').filter((t) => {
    // <Select/> sits directly in its parent element; <Select>…</Select> is
    // wrapped in its own JsxElement first.
    const parentEl = ts.isJsxSelfClosingElement(t) ? t.parent : t.parent?.parent;
    const wrappedInField = !!parentEl && ts.isJsxElement(parentEl) && parentEl.openingElement.tagName.getText() === 'Field';
    const named = attr(t, 'aria-label') || attr(t, 'aria-labelledby');
    const id = attrValue(attr(t, 'id'));
    return !(wrappedInField || named || (id && htmlFors.has(id)));
  }).map((t) => where(s, t));
}

const fixture = (code: string): Source => ({
  rel: 'fixture.tsx', path: join(SRC, 'fixture.tsx'),
  sf: ts.createSourceFile('fixture.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
});

describe('shared UI guard (self-test)', () => {
  it('sees a self-closing <select/> but not the text "<select>" in a string or comment', () => {
    expect(rawSelects(fixture('const a = <select />;'))).toHaveLength(1);
    expect(rawSelects(fixture('const a = <select value="x"><option /></select>;'))).toHaveLength(1);
    expect(rawSelects(fixture("const s = '<select>'; // <select>"))).toHaveLength(0);
  });

  it('does not accept an id alone as a Select label', () => {
    expect(unlabelledSelects(fixture('const a = <Select id="x" />;'))).toHaveLength(1);
    expect(unlabelledSelects(fixture('const a = <><Label htmlFor="x">X</Label><Select id="x" /></>;'))).toHaveLength(0);
    expect(unlabelledSelects(fixture('const a = <Select aria-label="X" />;'))).toHaveLength(0);
    expect(unlabelledSelects(fixture('const a = <Field label="X"><Select /></Field>;'))).toHaveLength(0);
  });
});

describe('shared UI guard', () => {
  it('no raw <select> (opening or self-closing) outside components/ui/', () => {
    const offenders = sources.filter((s) => !s.rel.startsWith('components/ui/')).flatMap(rawSelects);
    expect(offenders).toEqual([]);
  });

  it('no raw table markup outside the table wrapper (week planner allowed until Slice 3)', () => {
    const offenders = sources
      .filter((s) => !RAW_TABLE_ALLOWED.has(s.rel))
      .flatMap((s) => jsxTags(s.sf)
        .filter((t) => ['table', 'thead', 'tbody', 'tr'].includes(tagName(t)))
        .map((t) => `${where(s, t)} <${tagName(t)}>`));
    expect(offenders).toEqual([]);
  });

  it('no local select class constant in pages or components', () => {
    const offenders: string[] = [];
    for (const s of sources.filter((x) => !x.rel.startsWith('components/ui/'))) {
      walk(s.sf, (n) => {
        if (ts.isVariableDeclaration(n) && /^select_?class(es)?$/i.test(n.name.getText())) offenders.push(where(s, n));
      });
    }
    expect(offenders).toEqual([]);
  });

  it('every Select is labelled: aria-label(ledby), a Field around it, or an id some Label/label points at', () => {
    const offenders = sources.filter((x) => !x.rel.startsWith('components/ui/')).flatMap(unlabelledSelects);
    expect(offenders).toEqual([]);
  });

  it('components/ui/ imports nothing from the domain (resolved paths)', () => {
    const offenders: string[] = [];
    for (const s of sources.filter((x) => x.rel.startsWith('components/ui/'))) {
      walk(s.sf, (n) => {
        const spec = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)
          ? n.moduleSpecifier.text : null;
        if (!spec) return;
        const target = resolveImport(s, spec);
        if (target && !target.startsWith('components/ui/') && !UI_ALLOWED_LIBS.has(target)) offenders.push(`${s.rel} -> ${target}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('every app-shell page uses PageHeader, and no raw <h1> exists outside components/ui/', () => {
    const pages = sources.filter((s) => s.rel.startsWith('pages/') && !NO_PAGE_HEADER.has(s.rel));
    expect(pages.length).toBeGreaterThan(0);
    const missing = pages.filter((s) => !jsxTags(s.sf).some((t) => tagName(t) === 'PageHeader')).map((s) => s.rel);
    const rawH1 = sources
      .filter((s) => !s.rel.startsWith('components/ui/') && !NO_PAGE_HEADER.has(s.rel))
      .flatMap((s) => jsxTags(s.sf).filter((t) => tagName(t) === 'h1').map((t) => where(s, t)));
    expect({ missing, rawH1 }).toEqual({ missing: [], rawH1: [] });
  });
});
