#!/usr/bin/env node
// Wraps user-facing French strings in tr('…') (src/i18n/tr.ts).
//
//   node scripts/i18n-wrap.mjs            → rewrite files, print a summary
//   node scripts/i18n-wrap.mjs --dry      → only list what would be wrapped
//   node scripts/i18n-wrap.mjs --check    → list tr() keys missing from en.strings.ts
//
// Heuristics (TypeScript AST): JSX text, JSX attributes such as placeholder /
// title / label, and string or template literals that look like a sentence.
// Left alone: imports, Supabase/router/logger arguments, comparisons, object
// keys, identifiers-like values (snake_case, lowercase tokens), URLs, paths.
import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODE = process.argv.includes('--check') ? 'check' : process.argv.includes('--dry') ? 'dry' : 'write';
const TR_MODULE = path.join(ROOT, 'src/i18n/tr');

const INCLUDE_DIRS = ['app', 'components', 'src/components', 'src/context', 'src/hooks'];
const INCLUDE_FILES = ['src/lib/errorBoundary.tsx', 'src/lib/rpc.ts', 'src/lib/payments.ts', 'src/utils/stripeWebShim.tsx'];
const LABEL_ONLY_FILES = ['src/lib/database.types.ts']; // domain values stay French, only display labels
const EXCLUDE = [/components\/ui\//, /\.d\.ts$/, /__tests__/];

const SKIP_CALLEES = new Set([
  'from', 'select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'or', 'not', 'order', 'limit',
  'range', 'match', 'filter', 'contains', 'rpc', 'channel', 'on', 'invoke', 'upsert', 'removeChannel', 'textSearch',
  'push', 'replace', 'navigate', 'setParams', 'href', 'require', 'getItem', 'setItem', 'removeItem', 'addListener',
  'addEventListener', 'removeEventListener', 'captureError', 'warn', 'info', 'error', 'debug', 'log', 'trace',
  'split', 'includes', 'startsWith', 'endsWith', 'indexOf', 'match', 'test', 'padStart', 'padEnd', 'join',
  'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString', 'Intl', 'RegExp', 'encodeURIComponent',
  'decodeURIComponent', 'callAction', 'tr', 't', 'useLocalSearchParams', 'Date', 'getBundleUrl', 'Platform',
  'emit', 'setOptions', 'useState', 'createContext', 'makeRedirectUri', 'digestStringAsync', 'openURL',
  'canOpenURL', 'openAuthSessionAsync', 'openBrowserAsync', 'printAsync', 'changeLanguage', 'storage',
]);
const LOGGER_OBJECTS = new Set(['logger', 'console', 'supabase', 'AsyncStorage', 'router', 'Linking', 'Sentry']);

const TEXT_PROPS = new Set([
  'placeholder', 'title', 'label', 'accessibilityLabel', 'accessibilityHint', 'text', 'subtitle', 'description',
  'message', 'confirmText', 'cancelText', 'emptyText', 'buttonText', 'header', 'headerTitle', 'tabBarLabel', 'hint',
  'desc', 'body', 'cta', 'tooltip', 'caption', 'helper', 'error', 'sub', 'name', 'tagline', 'heading', 'note',
  'confirm', 'empty', 'question', 'answer', 'q', 'a', 'value_label', 'displayDiscount', 'unit', 'suffix', 'prefix',
]);
const NON_TEXT_KEYS = new Set([
  'id', 'key', 'type', 'value', 'code', 'icon', 'ionicon', 'route', 'href', 'path', 'pathname', 'screen', 'color',
  'bg', 'envKey', 'status', 'role', 'kind', 'objective', 'category', 'niche', 'sector', 'platform', 'style',
  'testID', 'nativeID', 'keyboardType', 'autoCapitalize', 'autoComplete', 'textContentType', 'returnKeyType',
  'resizeMode', 'source', 'uri', 'url', 'link', 'flag', 'emoji', 'image', 'avatar', 'cover', 'currency', 'locale',
  'fontFamily', 'fontWeight', 'mode', 'variant', 'size', 'position', 'animationType', 'presentationStyle',
  'pointerEvents', 'accessibilityRole', 'textAlign', 'tone', 'to', 'from', 'field', 'column', 'table', 'event',
  'schema', 'filter', 'scope', 'context_type', 'payment_method', 'price_type', 'gradient', 'edges', 'barStyle',
  'className', 'cacheKey',
]);
// Arrays of plain values (saved to the database or compared): translate at display time instead
const VALUE_LIST_NAME = /LANG|FILTER|NICHE|SECTOR|TAG|ICON|AVATAR|IMAGE|COLOR|STYLE/;

const LETTER = /[A-Za-zÀ-ÿ]/;
const ACCENT = /[À-ÿŒœ€]/;

function looksLikeText(s) {
  const v = s.trim();
  if (!v || !LETTER.test(v)) return false;
  if (/^(https?:|mailto:|tel:|data:|file:|\/|\.\/|\.\.\/|#[0-9a-f]{3,8}$|@\/)/i.test(v)) return false;
  if (/^[a-z0-9_.:\-\/]+$/.test(v)) return false;        // ids, enum values, paths
  if (/^[A-Za-z]+_[A-Za-z0-9_]+$/.test(v)) return false; // snake_case
  if (/^[a-z]+[A-Z][A-Za-z0-9]*$/.test(v)) return false; // camelCase
  if (/^[A-Z0-9_]+$/.test(v)) return false;             // CONSTANTS
  if (/^[a-z]{2}-[A-Z]{2}$/.test(v)) return false;       // fr-FR
  if (/\b(rgba?|hsla?)\(/.test(v)) return false;
  return /\s/.test(v) || ACCENT.test(v) || /^[A-ZÀ-Ý][a-zà-ÿ]/.test(v);
}

function propName(node) {
  if (!node) return null;
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isNumericLiteral(node)) return node.text;
  return null;
}

function calleeName(call) {
  const e = call.expression;
  if (ts.isIdentifier(e)) return { name: e.text, obj: null };
  if (ts.isPropertyAccessExpression(e)) {
    let root = e.expression;
    while (ts.isPropertyAccessExpression(root) || ts.isCallExpression(root)) root = ts.isCallExpression(root) ? root.expression : root.expression;
    return { name: e.name.text, obj: ts.isIdentifier(root) ? root.text : null };
  }
  return { name: null, obj: null };
}

/** Should this literal (string/template) be wrapped? */
function shouldWrapLiteral(node, labelOnly) {
  const parent = node.parent;
  if (!parent) return false;
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isImportTypeNode?.(parent)) return false;
  if (ts.isLiteralTypeNode(parent) || ts.isTypeNode(parent)) return false;
  if (ts.isCaseClause(parent)) return false;
  if (ts.isArrayLiteralExpression(parent) && ts.isVariableDeclaration(parent.parent)
      && ts.isIdentifier(parent.parent.name) && VALUE_LIST_NAME.test(parent.parent.name.text)) return false;
  if (ts.isElementAccessExpression(parent)) return false;
  if (ts.isBinaryExpression(parent)) {
    const op = parent.operatorToken.kind;
    if ([ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.InKeyword].includes(op)) return false;
  }
  if (ts.isPropertyAssignment(parent) && parent.name === node) return false;
  if (ts.isPropertyAssignment(parent)) {
    const key = propName(parent.name);
    if (key && NON_TEXT_KEYS.has(key)) return false;
    if (labelOnly && !(key && TEXT_PROPS.has(key))) return false;
  } else if (labelOnly) {
    return false;
  }
  if (ts.isJsxExpression(parent) && ts.isJsxAttribute(parent.parent) && NON_TEXT_KEYS.has(parent.parent.name.getText())) return false;
  if (ts.isNewExpression(parent) && parent.expression.getText() === 'Error') return false;
  if (ts.isJsxAttribute(parent)) {
    const name = parent.name.getText();
    if (NON_TEXT_KEYS.has(name)) return false;
    if (!TEXT_PROPS.has(name) && !/\s/.test(node.text ?? '')) return false;
  }
  // Arguments of technical calls
  let p = node.parent, child = node;
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isArrayLiteralExpression(p) && false)) { child = p; p = p.parent; }
  if (p && (ts.isCallExpression(p) || ts.isNewExpression(p)) && p.arguments?.includes(child)) {
    const { name, obj } = ts.isCallExpression(p) ? calleeName(p) : { name: p.expression.getText(), obj: null };
    if (name && SKIP_CALLEES.has(name)) return false;
    if (obj && LOGGER_OBJECTS.has(obj)) return false;
  }
  return true;
}

function relImport(file) {
  let rel = path.relative(path.dirname(file), TR_MODULE).split(path.sep).join('/');
  if (!rel.startsWith('.')) rel = './' + rel;
  return rel;
}

/** JSX whitespace semantics: trim lines, drop empty ones, join with a space */
function jsxCleanText(raw) {
  if (!raw.includes('\n')) return raw;
  const lines = raw.split(/\r?\n/);
  const out = [];
  lines.forEach((line, i) => {
    let l = line.replace(/\t/g, ' ');
    if (i !== 0) l = l.replace(/^\s+/, '');
    if (i !== lines.length - 1) l = l.replace(/\s+$/, '');
    if (l) out.push(l);
  });
  return out.join(' ');
}

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

function processFile(file, labelOnly) {
  const src = fs.readFileSync(file, 'utf8');
  if (/^\s*export \{ default \} from/m.test(src) && src.split('\n').length < 6) return { keys: [] };
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const keys = [];

  const visit = (node) => {
    // Never descend into tr()/t() calls or import/type declarations
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === 'tr' || node.expression.text === 't')) return;
    if (ts.isImportDeclaration(node) || ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) return;

    if (!labelOnly && ts.isJsxText(node)) {
      const cleaned = jsxCleanText(node.text);
      if (looksLikeText(cleaned) || (LETTER.test(cleaned) && cleaned.trim().length > 1 && /[a-zà-ÿ]/.test(cleaned))) {
        if (cleaned.trim()) {
          edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `{tr(${q(cleaned)})}` });
          keys.push(cleaned.trim());
        }
      }
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (looksLikeText(node.text) && shouldWrapLiteral(node, labelOnly)) {
        const inJsxAttr = ts.isJsxAttribute(node.parent);
        const call = `tr(${q(node.text)})`;
        edits.push({ start: node.getStart(sf), end: node.getEnd(), text: inJsxAttr ? `{${call}}` : call });
        keys.push(node.text.trim());
      }
    } else if (ts.isTemplateExpression(node)) {
      const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
      const staticText = parts.join(' ');
      if (looksLikeText(staticText.replace(/\s+/g, ' ')) && /[A-Za-zÀ-ÿ]{2}/.test(staticText) && shouldWrapLiteral(node, labelOnly)) {
        let fmt = node.head.text;
        const vars = [];
        node.templateSpans.forEach((span, i) => {
          fmt += `{${i}}` + span.literal.text;
          vars.push(`${i}: ${span.expression.getText(sf)}`);
        });
        // Skip technical templates (URLs, query strings, ids)
        if (!/^(https?:|\/|[a-z_]+\.)/.test(fmt) && !/[?&][a-z_]+=/.test(fmt) && !/^\{0\}$/.test(fmt.trim())) {
          const inJsxAttr = ts.isJsxAttribute(node.parent);
          const call = `tr(${q(fmt)}, { ${vars.join(', ')} })`;
          edits.push({ start: node.getStart(sf), end: node.getEnd(), text: inJsxAttr ? `{${call}}` : call });
          keys.push(fmt.trim());
          return; // expressions inside stay as they are
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (MODE === 'write' && edits.length) {
    let out = src;
    for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
    if (!/import \{[^}]*\btr\b[^}]*\} from ['"][^'"]*i18n\/tr['"]/.test(out)) {
      const importLine = `import { tr } from '${relImport(file)}';\n`;
      const m = [...out.matchAll(/^import[\s\S]*?;\s*$/gm)];
      const pos = m.length ? m[m.length - 1].index + m[m.length - 1][0].length + 1 : 0;
      out = out.slice(0, pos) + importLine + out.slice(pos);
    }
    fs.writeFileSync(file, out);
  }
  return { keys, count: edits.length };
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(tsx?|ts)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = [
  ...INCLUDE_DIRS.flatMap((d) => walk(path.join(ROOT, d))),
  ...INCLUDE_FILES.map((f) => path.join(ROOT, f)),
].filter((f) => !EXCLUDE.some((re) => re.test(f)));

if (MODE === 'check') {
  const en = fs.readFileSync(path.join(ROOT, 'src/i18n/locales/en.strings.ts'), 'utf8');
  const known = new Set([...en.matchAll(/^\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")\s*:/gm)].map((m) => eval(m[1])));
  const missing = new Set();
  for (const f of [...files, ...LABEL_ONLY_FILES.map((x) => path.join(ROOT, x))]) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\btr\(\s*('(?:[^'\\]|\\.)*')/g)) {
      const k = eval(m[1]).trim();
      if (!known.has(k)) missing.add(k);
    }
  }
  console.log(JSON.stringify([...missing].sort(), null, 1));
  console.error(`${missing.size} chaîne(s) sans traduction anglaise`);
  process.exit(missing.size ? 1 : 0);
}

let total = 0;
const allKeys = new Set();
for (const f of files) {
  const r = processFile(f, false);
  r.keys.forEach((k) => allKeys.add(k));
  if (r.count) { total += r.count; if (MODE === 'dry') console.log(`${r.count}\t${path.relative(ROOT, f)}`); }
}
for (const f of LABEL_ONLY_FILES.map((x) => path.join(ROOT, x))) {
  const r = processFile(f, true);
  r.keys.forEach((k) => allKeys.add(k));
  total += r.count ?? 0;
}
console.error(`${total} chaîne(s) ${MODE === 'write' ? 'enveloppées' : 'à envelopper'}, ${allKeys.size} clés uniques`);
if (MODE === 'dry') fs.writeFileSync(path.join(ROOT, '.i18n-keys.json'), JSON.stringify([...allKeys].sort(), null, 1));
