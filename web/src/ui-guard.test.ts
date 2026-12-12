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

/** Raw h1 allowed: the two routes above, and the router's root fallbacks (stock output + one h1). */
const RAW_H1_ALLOWED = new Set([...NO_PAGE_HEADER, 'components/layout/route-fallback.tsx']);

/** Semantic table markup: only the shared DataTable, and the meal week planner's matrix. */
const RAW_TABLE_ALLOWED = new Set(['components/ui/data-table.tsx', 'components/meals/week-planner.tsx']);
const TABLE_TAGS = ['table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td'];

/** The pre-DataTable wrapper, deleted in Slice 3; nothing may bring it back. */
const OLD_TABLE_WRAPPER = /^components\/ui\/table(\.tsx?)?$/;

const rawTableTags = (s: Source) => jsxTags(s.sf)
  .filter((t) => TABLE_TAGS.includes(tagName(t)))
  .map((t) => `${where(s, t)} <${tagName(t)}>`);

const oldTableImports = (s: Source) => importSpecifiers(s.sf)
  .filter((spec) => OLD_TABLE_WRAPPER.test(resolveImport(s, spec.text) ?? ''))
  .map((spec) => `${where(s, spec)} ${spec.text}`);

/** What components/ui/ may import inside src/: itself and neutral visual helpers. */
const UI_ALLOWED_LIBS = new Set(['lib/utils.ts', 'lib/avatar-palette.ts']);

/** Slice 5: the surfaces migrated onto EntityList / ListRow. */
const ENTITY_LIST_SURFACES = [
  'pages/tasks.tsx',
  'components/weorc/occurrence-list.tsx',
  'components/feoh/import-inbox.tsx',
  'components/feoh/import-rules.tsx',
  'components/gewrit/documents-panel.tsx',
];

/** A SYNTAX GUARD, not a rendering check: a <ul>/<ol> JSX tag whose className
 *  source text (literal or expression) mentions `zebra`. A zebra class built
 *  elsewhere (a constant, a helper) and passed in by name is not seen. */
const handRolledZebraLists = (s: Source) => jsxTags(s.sf)
  .filter((t) => ['ul', 'ol'].includes(tagName(t)) && /\bzebra\b/.test(attrValue(attr(t, 'className')) ?? ''))
  .map((t) => `${where(s, t)} <${tagName(t)}>`);

const rawSelects = (s: Source) => jsxTags(s.sf).filter((t) => tagName(t) === 'select').map((t) => where(s, t));

/** Local names the shared Select is bound to in a file (`Select`, or an alias). */
function selectNames(s: Source): Set<string> {
  const names = new Set<string>();
  for (const st of s.sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    if (resolveImport(s, st.moduleSpecifier.text) !== 'components/ui/select.tsx') continue;
    const bindings = st.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) {
        if ((el.propertyName ?? el.name).text === 'Select') names.add(el.name.text);
      }
    }
  }
  return names;
}

/** A static string attribute value, or undefined when it is an expression. */
function literal(a: ts.JsxAttribute | undefined): string | undefined {
  const init = a?.initializer;
  if (!init) return undefined;
  if (ts.isStringLiteral(init)) return init.text;
  if (ts.isJsxExpression(init) && init.expression
    && (ts.isStringLiteral(init.expression) || ts.isNoSubstitutionTemplateLiteral(init.expression))) return init.expression.text;
  return undefined;
}

/**
 * A SYNTAX HEURISTIC for "this Select has a label", not an accessibility
 * check — the page tests assert real accessible names with
 * getByRole('combobox', { name }). Accepted: a non-empty aria-label; an
 * aria-labelledby whose value some element in the same file uses as its id;
 * a surrounding <Field>; or an id that a Label/label htmlFor in the same file
 * points at (an id alone is not enough). Values are compared as source text.
 */
function selectsWithoutLabelSyntax(s: Source): string[] {
  const names = selectNames(s);
  if (names.size === 0) return [];
  const tags = jsxTags(s.sf);
  const htmlFors = new Set(
    tags.filter((t) => ['Label', 'label'].includes(tagName(t)))
      .map((t) => attrValue(attr(t, 'htmlFor'))).filter(Boolean),
  );
  const ids = new Set(tags.map((t) => attrValue(attr(t, 'id'))).filter(Boolean));
  return tags.filter((t) => names.has(tagName(t))).filter((t) => {
    // <Select/> sits directly in its parent element; <Select>…</Select> is
    // wrapped in its own JsxElement first.
    const parentEl = ts.isJsxSelfClosingElement(t) ? t.parent : t.parent?.parent;
    const wrappedInField = !!parentEl && ts.isJsxElement(parentEl) && parentEl.openingElement.tagName.getText() === 'Field';
    const ariaLabel = attr(t, 'aria-label');
    const namedByAria = !!ariaLabel && literal(ariaLabel)?.trim() !== '' && !!ariaLabel.initializer;
    const labelledBy = attrValue(attr(t, 'aria-labelledby'));
    const namedByRef = !!labelledBy && ids.has(labelledBy);
    const id = attrValue(attr(t, 'id'));
    return !(wrappedInField || namedByAria || namedByRef || (id && htmlFors.has(id)));
  }).map((t) => where(s, t));
}

/** Every module specifier a file pulls in: static, `import type`, re-exports,
 *  dynamic import() and `typeof import('…')` type queries. */
function importSpecifiers(sf: ts.SourceFile): ts.StringLiteralLike[] {
  const out: ts.StringLiteralLike[] = [];
  walk(sf, (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) out.push(n.moduleSpecifier);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) out.push(n.arguments[0]);
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteralLike(n.argument.literal)) out.push(n.argument.literal);
  });
  return out;
}

function uiBoundaryViolations(s: Source): string[] {
  return importSpecifiers(s.sf)
    .map((spec) => resolveImport(s, spec.text))
    .filter((target): target is string => !!target && !target.startsWith('components/ui/') && !UI_ALLOWED_LIBS.has(target))
    .map((target) => `${s.rel} -> ${target}`);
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

  it('label-syntax heuristic: rejects an id alone, an empty aria-label and a dangling aria-labelledby', () => {
    const imp = "import { Select } from '@/components/ui/select';\n";
    const check = (code: string) => selectsWithoutLabelSyntax(fixture(imp + code));
    expect(check('const a = <Select id="x" />;')).toHaveLength(1);
    expect(check('const a = <Select aria-label="" />;')).toHaveLength(1);
    expect(check("const a = <Select aria-label={''} />;")).toHaveLength(1);
    expect(check('const a = <Select aria-labelledby="nowhere" />;')).toHaveLength(1);
    expect(check('const a = <><span id="lbl">X</span><Select aria-labelledby="lbl" /></>;')).toHaveLength(0);
    expect(check('const a = <><Label htmlFor="x">X</Label><Select id="x" /></>;')).toHaveLength(0);
    expect(check('const a = <Select aria-label="X" />;')).toHaveLength(0);
    expect(check('const a = <Select aria-label={t(\'k\')} />;')).toHaveLength(0);
    expect(check('const a = <Field label="X"><Select /></Field>;')).toHaveLength(0);
  });

  it('label-syntax heuristic follows an aliased Select import', () => {
    const code = "import { Select as Picker } from '@/components/ui/select';\nconst a = <Picker id=\"x\" />;";
    expect(selectsWithoutLabelSyntax(fixture(code))).toHaveLength(1);
  });

  it('sees every kind of raw table cell and imports of the old table wrapper', () => {
    expect(rawTableTags(fixture('const a = <table><colgroup><col /></colgroup><tbody><tr><td /><th>x</th></tr></tbody></table>;'))).toHaveLength(7);
    expect(rawTableTags(fixture("const s = '<td>'; // <table>"))).toHaveLength(0);
    expect(oldTableImports(fixture("import { Table } from '@/components/ui/table';"))).toHaveLength(1);
    expect(oldTableImports(fixture("import { DataTable } from '@/components/ui/data-table';"))).toHaveLength(0);
  });

  it('zebra syntax guard: sees `zebra` in a <ul>/<ol> className literal or expression, not on a <div> or in a string', () => {
    expect(handRolledZebraLists(fixture('const a = <ul className="zebra space-y-1" />;'))).toHaveLength(1);
    expect(handRolledZebraLists(fixture("const a = <ol className={cn('zebra', x)}><li /></ol>;"))).toHaveLength(1);
    expect(handRolledZebraLists(fixture('const a = <div className="zebra" />;'))).toHaveLength(0);
    expect(handRolledZebraLists(fixture("const s = '<ul className=\"zebra\">';"))).toHaveLength(0);
  });

  it('import boundary sees dynamic import() and type-only imports', () => {
    const ui = (code: string): Source => ({ ...fixture(code), rel: 'components/ui/x.tsx', path: join(SRC, 'components/ui/x.tsx') });
    expect(uiBoundaryViolations(ui("const m = import('@/api/client');"))).toHaveLength(1);
    expect(uiBoundaryViolations(ui("import type { Task } from '@/lib/types';"))).toHaveLength(1);
    expect(uiBoundaryViolations(ui("type C = typeof import('@/lib/constants');"))).toHaveLength(1);
    expect(uiBoundaryViolations(ui("import { cn } from '@/lib/utils';"))).toHaveLength(0);
  });
});

describe('shared UI guard', () => {
  it('no raw <select> (opening or self-closing) outside components/ui/', () => {
    const offenders = sources.filter((s) => !s.rel.startsWith('components/ui/')).flatMap(rawSelects);
    expect(offenders).toEqual([]);
  });

  it('no raw table markup outside DataTable (the meal week planner may use semantic table markup)', () => {
    const offenders = sources.filter((s) => !RAW_TABLE_ALLOWED.has(s.rel)).flatMap(rawTableTags);
    expect(offenders).toEqual([]);
  });

  it('nothing imports the old ui/table wrapper', () => {
    expect(sources.flatMap(oldTableImports)).toEqual([]);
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

  it('every Select has label syntax (heuristic; accessible names are asserted in the page tests)', () => {
    const offenders = sources.filter((x) => !x.rel.startsWith('components/ui/')).flatMap(selectsWithoutLabelSyntax);
    expect(offenders).toEqual([]);
  });

  it('the Slice 5 list surfaces use EntityList, and no <ul>/<ol> there has `zebra` in its className source (syntax guard)', () => {
    const surfaces = ENTITY_LIST_SURFACES.map((rel) => sources.find((s) => s.rel === rel));
    expect(surfaces.filter((s) => !s).length).toBe(0);
    const offenders = surfaces.flatMap((s) => handRolledZebraLists(s!));
    const withoutEntityList = surfaces.filter((s) => !jsxTags(s!.sf).some((t) => tagName(t) === 'EntityList')).map((s) => s!.rel);
    expect({ offenders, withoutEntityList }).toEqual({ offenders: [], withoutEntityList: [] });
  });

  it('components/ui/ imports nothing from the domain (resolved paths, incl. dynamic and type imports)', () => {
    const offenders = sources.filter((x) => x.rel.startsWith('components/ui/')).flatMap(uiBoundaryViolations);
    expect(offenders).toEqual([]);
  });

  it('every app-shell page uses PageHeader, and no raw <h1> exists outside components/ui/', () => {
    const pages = sources.filter((s) => s.rel.startsWith('pages/') && !NO_PAGE_HEADER.has(s.rel));
    expect(pages.length).toBeGreaterThan(0);
    const missing = pages.filter((s) => !jsxTags(s.sf).some((t) => tagName(t) === 'PageHeader')).map((s) => s.rel);
    const rawH1 = sources
      .filter((s) => !s.rel.startsWith('components/ui/') && !RAW_H1_ALLOWED.has(s.rel))
      .flatMap((s) => jsxTags(s.sf).filter((t) => tagName(t) === 'h1').map((t) => where(s, t)));
    expect({ missing, rawH1 }).toEqual({ missing: [], rawH1: [] });
  });
});
