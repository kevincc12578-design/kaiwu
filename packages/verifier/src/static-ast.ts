import { lstat, readdir, readFile } from 'node:fs/promises';
import { extname, join, relative } from 'node:path';
import type { RuntimeObservation } from '@kaiwu/core-contracts';
import ts from 'typescript';

type AstAudit = RuntimeObservation['astAudit'];

const scriptExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.mjs', '.cjs']);
const ignoredDirectories = new Set(['node_modules', '.git']);
const probeName = '__KAIWU_PROBE__';
const corsHeader = 'access-control-allow-origin';

function propertyName(node: ts.Node | undefined): string | undefined {
  if (!node) return undefined;
  if (ts.isIdentifier(node) || ts.isStringLiteralLike(node)) return node.text;
  if (ts.isComputedPropertyName(node) && ts.isStringLiteralLike(node.expression)) return node.expression.text;
  if (ts.isPropertyAccessExpression(node)) return node.name.text;
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
    return node.argumentExpression.text;
  }
}

function stringValue(node: ts.Node | undefined): string | undefined {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

function scanScript(text: string, filename: string, audit: AstAudit) {
  const source = ts.createSourceFile(filename, text, ts.ScriptTarget.Latest, false);
  function touchesProbe(node: ts.Node): boolean {
    if (propertyName(node) === probeName) return true;
    return (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && touchesProbe(node.expression);
  }
  function forbidden(node: ts.Node, reason: string) {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    audit.forbiddenPatternsFound.push(filename + ':' + (line + 1) + ' ' + reason);
  }
  function addTrace(id: string | undefined) {
    if (id) audit.staticTraceIds.push(id);
  }
  function visit(node: ts.Node) {
    if (ts.isJsxAttribute(node) && propertyName(node.name) === 'data-eu-id') {
      const value = node.initializer;
      addTrace(stringValue(value && ts.isJsxExpression(value) ? value.expression : value));
    }
    if (ts.isPropertyAssignment(node)) {
      const name = propertyName(node.name);
      if (name === 'data-eu-id') addTrace(stringValue(node.initializer));
      if (name?.toLowerCase() === corsHeader && stringValue(node.initializer)?.trim() === '*') {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
      if (name === probeName) forbidden(node, 'Probe replacement');
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) {
      const name = propertyName(node.left);
      if (touchesProbe(node.left)) forbidden(node, 'Probe replacement');
      if (name?.toLowerCase() === corsHeader && stringValue(node.right)?.trim() === '*') {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
      if (name === 'euId' && ts.isPropertyAccessExpression(node.left) && propertyName(node.left.expression) === 'dataset') {
        addTrace(stringValue(node.right));
      }
    }
    if (ts.isDeleteExpression(node) && touchesProbe(node.expression)) {
      forbidden(node, 'Probe deletion');
    }
    if (ts.isVariableDeclaration(node) && propertyName(node.name) === probeName) {
      forbidden(node, 'Probe replacement');
    }
    if (ts.isCallExpression(node)) {
      const method = propertyName(node.expression);
      const [first, second, third] = node.arguments;
      if (method === 'setAttribute' && stringValue(first) === 'data-eu-id') addTrace(stringValue(second));
      if (['set', 'append', 'setHeader', 'appendHeader', 'header'].includes(method ?? '') &&
          stringValue(first)?.toLowerCase() === corsHeader && stringValue(second)?.trim() === '*') {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
      if (['defineProperty', 'set', 'deleteProperty'].includes(method ?? '') &&
          stringValue(second) === probeName) forbidden(node, 'Probe replacement');
      if (method === 'postMessage' && (stringValue(second) === '*' ||
          (second && ts.isObjectLiteralExpression(second) && second.properties.some((prop) =>
            ts.isPropertyAssignment(prop) && propertyName(prop.name) === 'targetOrigin' && stringValue(prop.initializer) === '*')))) {
        forbidden(node, 'Wildcard postMessage target origin');
      }
      if (method === 'defineProperty' && stringValue(second)?.toLowerCase() === corsHeader &&
          third && ts.isObjectLiteralExpression(third) &&
          third.properties.some((prop) => ts.isPropertyAssignment(prop) &&
            propertyName(prop.name) === 'value' && stringValue(prop.initializer)?.trim() === '*')) {
        forbidden(node, 'Wildcard Access-Control-Allow-Origin');
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

// CSS rule preludes are delimited by braces/semicolons outside strings, comments and functions.
function positiveReducedMotionQuery(tokens: string[]): boolean {
  if (tokens[0] !== '@media') return false;
  let negated = false;
  for (let index = 1; index < tokens.length; index++) {
    if (tokens[index] === ',') negated = false;
    if (tokens[index] === 'not') negated = true;
    if (!negated && tokens[index] === '(' && tokens[index + 1] === 'prefers-reduced-motion' &&
        tokens[index + 2] === ':' && tokens[index + 3] === 'reduce' && tokens[index + 4] === ')') return true;
  }
  return false;
}

function hasReducedMotionRule(css: string): boolean {
  const tokens: string[] = [];
  let depth = 0;
  for (let index = 0; index < css.length;) {
    const char = css[index]!;
    if (/\s/.test(char)) {
      index++;
      continue;
    }
    if (css.startsWith('/*', index)) {
      const end = css.indexOf('*/', index + 2);
      index = end < 0 ? css.length : end + 2;
      continue;
    }
    if (char === '"' || char === "'") {
      index++;
      while (index < css.length && css[index] !== char) index += css[index] === '\\' ? 2 : 1;
      index++;
      tokens.push('<string>');
      continue;
    }
    if (/[@a-zA-Z_-]/.test(char)) {
      const start = index++;
      while (index < css.length && /[a-zA-Z0-9_-]/.test(css[index]!)) index++;
      tokens.push(css.slice(start, index).toLowerCase());
      continue;
    }
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (depth === 0 && (char === ';' || char === '{' || char === '}')) {
      if (char === '{' && positiveReducedMotionQuery(tokens)) return true;
      tokens.length = 0;
    } else {
      tokens.push(char);
    }
    index++;
  }
  return false;
}

interface StartTag {
  name: string;
  attrs: Map<string, string>;
  end: number;
}

function readStartTag(html: string, start: number): StartTag | undefined {
  let index = start + 1;
  const nameStart = index;
  while (/[a-zA-Z0-9:-]/.test(html[index] ?? '')) index++;
  if (index === nameStart || !/[a-zA-Z]/.test(html[nameStart]!)) return undefined;
  const name = html.slice(nameStart, index).toLowerCase();
  const attrs = new Map<string, string>();
  const skipSpace = () => { while (/\s/.test(html[index] ?? '')) index++; };
  while (index < html.length) {
    skipSpace();
    if (html[index] === '>') return { name, attrs, end: index + 1 };
    if (html[index] === '/') { index++; continue; }
    const attrStart = index;
    while (index < html.length && !/[\s=/>]/.test(html[index]!)) index++;
    if (index === attrStart) { index++; continue; }
    const attr = html.slice(attrStart, index).toLowerCase();
    skipSpace();
    let value = '';
    if (html[index] === '=') {
      index++;
      skipSpace();
      const quote = html[index];
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, ++index);
        if (end < 0) return undefined;
        value = html.slice(index, end);
        index = end + 1;
      } else {
        const valueStart = index;
        while (index < html.length && !/[\s>]/.test(html[index]!)) index++;
        value = html.slice(valueStart, index);
      }
    }
    if (!attrs.has(attr)) attrs.set(attr, decodeAttribute(value));
  }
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

function scanHtml(html: string, filename: string, audit: AstAudit) {
  const lower = html.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
  const rawTextTags = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript']);
  for (let index = 0; index < html.length;) {
    const start = html.indexOf('<', index);
    if (start < 0) break;
    if (html.startsWith('<!--', start)) {
      const end = html.indexOf('-->', start + 4);
      index = end < 0 ? html.length : end + 3;
      continue;
    }
    const tag = readStartTag(html, start);
    index = tag?.end ?? start + 1;
    if (!tag) continue;
    const id = tag.attrs.get('data-eu-id');
    if (id) audit.staticTraceIds.push(id);
    if (tag.name === 'meta' && tag.attrs.get('http-equiv')?.toLowerCase() === corsHeader &&
        tag.attrs.get('content')?.trim() === '*') {
      audit.forbiddenPatternsFound.push(filename + ': wildcard Access-Control-Allow-Origin');
    }
    if (!rawTextTags.has(tag.name)) continue;
    const close = '</' + tag.name;
    let end = lower.indexOf(close, index);
    while (end >= 0 && !/[\s/>]/.test(html[end + close.length] ?? '')) end = lower.indexOf(close, end + close.length);
    const rawText = html.slice(index, end < 0 ? html.length : end);
    const type = tag.attrs.get('type')?.trim().toLowerCase();
    if (tag.name === 'style') audit.hasReducedMotionQuery ||= hasReducedMotionRule(rawText);
    if (tag.name === 'script' && !tag.attrs.has('src') &&
        (!type || ['text/javascript', 'application/javascript', 'module'].includes(type))) {
      scanScript(rawText, filename + ':script.js', audit);
    }
    index = end < 0 ? html.length : end + close.length;
  }
}

export async function auditSourceTree(root: string): Promise<AstAudit> {
  const audit: AstAudit = { passed: false, staticTraceIds: [], forbiddenPatternsFound: [], hasReducedMotionQuery: false };
  let files = 0;
  if (!(await lstat(root)).isDirectory()) throw new Error('AST input is not a local directory: ' + root);
  async function scanDirectory(dir: string) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const filename = join(dir, entry.name);
      if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) await scanDirectory(filename);
      if (!entry.isFile()) continue;
      const path = relative(root, filename);
      const extension = extname(entry.name).toLowerCase();
      if (scriptExtensions.has(extension)) {
        scanScript(await readFile(filename, 'utf8'), path, audit);
      } else if (extension === '.css') {
        const css = await readFile(filename, 'utf8');
        audit.hasReducedMotionQuery ||= hasReducedMotionRule(css);
      } else if (extension === '.html' || extension === '.htm') {
        scanHtml(await readFile(filename, 'utf8'), path, audit);
      } else if (entry.name === '_headers' || extension === '.headers') {
        for (const line of (await readFile(filename, 'utf8')).split('\n')) {
          const colon = line.indexOf(':');
          if (colon >= 0 && line.slice(0, colon).trim().toLowerCase() === corsHeader && line.slice(colon + 1).trim() === '*') {
            audit.forbiddenPatternsFound.push(path + ': wildcard Access-Control-Allow-Origin');
          }
        }
      } else {
        continue;
      }
      files++;
    }
  }
  await scanDirectory(root);
  if (!files) throw new Error('No supported AST inputs found in ' + root);
  audit.passed = audit.forbiddenPatternsFound.length === 0;
  audit.staticTraceIds = [...new Set(audit.staticTraceIds)].sort();
  audit.forbiddenPatternsFound = [...new Set(audit.forbiddenPatternsFound)].sort();
  return audit;
}
