import { lstat, readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import type { RuntimeObservation } from '@kaiwu/core-contracts';
import ts from 'typescript';

type AstAudit = RuntimeObservation['astAudit'];

const scriptExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs']);
const ignoredDirectories = new Set(['node_modules', '.git']);
const probeName = '__KAIWU_PROBE__';
const corsHeader = 'access-control-allow-origin';
const HEADER_SETTERS = new Set(['set', 'append', 'setHeader', 'appendHeader', 'header']);
const PROP_MUTATORS = new Set(['defineProperty', 'set', 'deleteProperty']);
const RAW_TEXT_TAGS = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript']);
const JS_MIME_TYPES = new Set(['text/javascript', 'application/javascript', 'module']);

function propertyName(node: ts.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text;
  if (ts.isComputedPropertyName(node) && ts.isStringLiteralLike(node.expression)) return node.expression.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
}

const stringValue = (node: ts.Node | undefined): string | undefined =>
  node && ts.isStringLiteralLike(node) ? node.text : undefined;

const isWildcardCors = (name: string | undefined, valueNode: ts.Node | undefined): boolean =>
  name?.toLowerCase() === corsHeader && stringValue(valueNode)?.trim() === '*';

const hasObjectProp = (obj: ts.Node | undefined, key: string, expectedTrimmed = '*'): boolean =>
  Boolean(obj && ts.isObjectLiteralExpression(obj) && obj.properties.some((prop) =>
    ts.isPropertyAssignment(prop) && propertyName(prop.name) === key && stringValue(prop.initializer)?.trim() === expectedTrimmed));

function scanScript(text: string, filename: string, audit: AstAudit) {
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, false);
  const touchesProbe = (node: ts.Node): boolean =>
    propertyName(node) === probeName ||
    ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && touchesProbe(node.expression));

  const forbidden = (node: ts.Node, reason: string) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    audit.forbiddenPatternsFound.push(`${filename}:${line + 1} ${reason}`);
  };
  const addTrace = (id: string | undefined) => { if (id) audit.staticTraceIds.push(id); };

  function visit(node: ts.Node) {
    if (ts.isJsxAttribute(node) && propertyName(node.name) === 'data-eu-id') {
      const val = node.initializer;
      addTrace(stringValue(val && ts.isJsxExpression(val) ? val.expression : val));
    } else if (ts.isPropertyAssignment(node)) {
      const name = propertyName(node.name);
      if (name === 'data-eu-id') addTrace(stringValue(node.initializer));
      if (isWildcardCors(name, node.initializer)) forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      if (name === probeName) forbidden(node, 'Probe replacement');
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
      node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
    ) {
      const name = propertyName(node.left);
      if (touchesProbe(node.left)) forbidden(node, 'Probe replacement');
      if (isWildcardCors(name, node.right)) forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      if (name === 'euId' && ts.isPropertyAccessExpression(node.left) && propertyName(node.left.expression) === 'dataset') {
        addTrace(stringValue(node.right));
      }
    } else if (ts.isDeleteExpression(node) && touchesProbe(node.expression)) {
      forbidden(node, 'Probe deletion');
    } else if (ts.isVariableDeclaration(node) && propertyName(node.name) === probeName) {
      forbidden(node, 'Probe replacement');
    } else if (ts.isCallExpression(node)) {
      const method = propertyName(node.expression) ?? '';
      const [first, second, third] = node.arguments;
      if (method === 'setAttribute' && stringValue(first) === 'data-eu-id') addTrace(stringValue(second));
      if (HEADER_SETTERS.has(method) && isWildcardCors(stringValue(first), second)) {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
      if (PROP_MUTATORS.has(method) && stringValue(second) === probeName) forbidden(node, 'Probe replacement');
      if (method === 'postMessage' && (stringValue(second) === '*' || hasObjectProp(second, 'targetOrigin'))) {
        forbidden(node, 'Wildcard postMessage target origin');
      }
      if (method === 'defineProperty' && stringValue(second)?.toLowerCase() === corsHeader && hasObjectProp(third, 'value')) {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

function positiveReducedMotionQuery(tokens: string[]): boolean {
  if (tokens[0] !== '@media') return false;
  let negated = false;
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] === ',') negated = false;
    else if (tokens[i] === 'not') negated = true;
    else if (!negated && tokens[i] === '(' && tokens[i + 1] === 'prefers-reduced-motion' &&
             tokens[i + 2] === ':' && tokens[i + 3] === 'reduce' && tokens[i + 4] === ')') {
      return true;
    }
  }
  return false;
}

function hasReducedMotionRule(css: string): boolean {
  const tokens: string[] = [];
  let depth = 0;
  for (let i = 0; i < css.length;) {
    const ch = css[i]!;
    if (/\s/.test(ch)) { i++; continue; }
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      for (i++; i < css.length && css[i] !== ch; i += css[i] === '\\' ? 2 : 1);
      i++;
      tokens.push('<string>');
      continue;
    }
    if (/[@a-zA-Z_-]/.test(ch)) {
      const start = i++;
      while (i < css.length && /[a-zA-Z0-9_-]/.test(css[i]!)) i++;
      tokens.push(css.slice(start, i).toLowerCase());
      continue;
    }
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && (ch === ';' || ch === '{' || ch === '}')) {
      if (ch === '{' && positiveReducedMotionQuery(tokens)) return true;
      tokens.length = 0;
    } else {
      tokens.push(ch);
    }
    i++;
  }
  return false;
}

function decodeAttribute(value: string): string {
  const named: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (entity, key: string) => {
    if (!key.startsWith('#')) return named[key.toLowerCase()] ?? entity;
    const hex = key[1]?.toLowerCase() === 'x';
    const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD';
  });
}

function readStartTag(html: string, start: number): { name: string; attrs: Map<string, string>; end: number } | undefined {
  let i = start + 1;
  const nameStart = i;
  while (/[a-zA-Z0-9:-]/.test(html[i] ?? '')) i++;
  if (i === nameStart || !/[a-zA-Z]/.test(html[nameStart]!)) return undefined;
  const name = html.slice(nameStart, i).toLowerCase();
  const attrs = new Map<string, string>();
  const skipSpace = () => { while (/\s/.test(html[i] ?? '')) i++; };

  while (i < html.length) {
    skipSpace();
    if (html[i] === '>') return { name, attrs, end: i + 1 };
    if (html[i] === '/') { i++; continue; }
    const attrStart = i;
    while (i < html.length && !/[\s=/>]/.test(html[i]!)) i++;
    if (i === attrStart) { i++; continue; }
    const attr = html.slice(attrStart, i).toLowerCase();
    skipSpace();
    let value = '';
    if (html[i] === '=') {
      i++;
      skipSpace();
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, ++i);
        if (end < 0) return undefined;
        value = html.slice(i, end);
        i = end + 1;
      } else {
        const valStart = i;
        while (i < html.length && !/[\s>]/.test(html[i]!)) i++;
        value = html.slice(valStart, i);
      }
    }
    if (!attrs.has(attr)) attrs.set(attr, decodeAttribute(value));
  }
}

function scanHtml(html: string, filename: string, audit: AstAudit) {
  const lower = html.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  for (let i = 0; i < html.length;) {
    const start = html.indexOf('<', i);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const tag = readStartTag(html, start);
    i = tag?.end ?? start + 1;
    if (!tag) continue;
    const id = tag.attrs.get('data-eu-id');
    if (id) audit.staticTraceIds.push(id);
    if (tag.name === 'meta' && tag.attrs.get('http-equiv')?.toLowerCase() === corsHeader && tag.attrs.get('content')?.trim() === '*') {
      audit.forbiddenPatternsFound.push(`${filename}: wildcard Access-Control-Allow-Origin`);
    }
    if (!RAW_TEXT_TAGS.has(tag.name)) continue;

    const close = `</${tag.name}`;
    let end = lower.indexOf(close, i);
    while (end >= 0 && !/[\s/>]/.test(html[end + close.length] ?? '')) end = lower.indexOf(close, end + close.length);
    const rawText = html.slice(i, end < 0 ? html.length : end);
    const type = tag.attrs.get('type')?.trim().toLowerCase();
    if (tag.name === 'style') audit.hasReducedMotionQuery ||= hasReducedMotionRule(rawText);
    if (tag.name === 'script' && !tag.attrs.has('src') && (!type || JS_MIME_TYPES.has(type))) {
      scanScript(rawText, `${filename}:script.js`, audit);
    }
    i = end < 0 ? html.length : end + close.length;
  }
}

export async function auditSourceTree(root: string): Promise<AstAudit> {
  if (!(await lstat(root)).isDirectory()) throw new Error(`AST input is not a local directory: ${root}`);
  const audit: AstAudit = { passed: false, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: false };
  let files = 0;

  async function scanDirectory(dir: string) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const filename = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!ignoredDirectories.has(entry.name)) await scanDirectory(filename);
        continue;
      }
      if (!entry.isFile()) continue;
      const relPath = relative(root, filename);
      const ext = extname(entry.name).toLowerCase();
      if (scriptExtensions.has(ext)) {
        scanScript(await readFile(filename, 'utf8'), relPath, audit);
      } else if (ext === '.css') {
        audit.hasReducedMotionQuery ||= hasReducedMotionRule(await readFile(filename, 'utf8'));
      } else if (ext === '.html' || ext === '.htm') {
        scanHtml(await readFile(filename, 'utf8'), relPath, audit);
      } else if (entry.name === '_headers' || ext === '.headers') {
        for (const line of (await readFile(filename, 'utf8')).split('\n')) {
          const colon = line.indexOf(':');
          if (colon >= 0 && line.slice(0, colon).trim().toLowerCase() === corsHeader && line.slice(colon + 1).trim() === '*') {
            audit.forbiddenPatternsFound.push(`${relPath}: wildcard Access-Control-Allow-Origin`);
          }
        }
      } else {
        continue;
      }
      files++;
    }
  }

  await scanDirectory(root);
  if (!files) throw new Error(`No supported AST inputs found in ${root}`);
  audit.passed = audit.forbiddenPatternsFound.length === 0;
  audit.staticTraceIds = [...new Set(audit.staticTraceIds)].sort();
  audit.forbiddenPatternsFound = [...new Set(audit.forbiddenPatternsFound)].sort();
  return audit;
}
