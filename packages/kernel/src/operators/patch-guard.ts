import { sha256Hex, StylePatchSchema } from '@kaiwu/core-contracts';
import type { EUContractGraph } from '@kaiwu/core-contracts';
import { generate, ident, lexer, parse, string, tokenize, tokenTypes, walk } from 'css-tree';
import type { CssNode, Identifier, StringNode } from 'css-tree';

export interface StylePatchAuditResult {
  ok: boolean;
  violations: Array<{
    code: 'FORBIDDEN_GLOBAL_SELECTOR' | 'FORBIDDEN_AT_RULE' | 'FORBIDDEN_IMPORTANT' |
      'FORBIDDEN_SHARED_TOKEN_OVERRIDE' | 'FORBIDDEN_EXTERNAL_URL' | 'FORBIDDEN_SCRIPT_INJECTION' | 'LOCKED_TARGET';
    detail: string;
  }>;
  scopedCss: string;
}

const LOCAL_GROUPS = new Set(['media', 'supports', 'container', 'starting-style']);
const SCRIPT_SYNTAX = /<script|<\/style\b|javascript:|expression\(/i;
const isKeyframes = (name: string) => name === 'keyframes' || name === '-webkit-keyframes';
const decodedName = (name: string) => ident.decode(name).toLowerCase();
const isExternal = (value: string) => /^(?:https?:|\/\/)/i.test(value.trim().replace(/[\t\r\n]/g, ''));

function commentFree(css: string): string {
  const tokens: string[] = [];
  tokenize(css, (type, start, end) => {
    tokens.push(type === tokenTypes.Comment ? ' ' : css.slice(start, end));
  });
  return tokens.join('');
}

function keyframeName(node: CssNode | null | undefined): node is Identifier | StringNode {
  return node?.type === 'Identifier' || node?.type === 'String';
}

function readName(node: Identifier | StringNode): string {
  return node.type === 'Identifier' ? ident.decode(node.name) : node.value;
}

function rename(node: Identifier | StringNode, name: string) {
  if (node.type === 'Identifier') node.name = ident.encode(name);
  else node.value = name;
}

function rewriteKeyframes(sheet: CssNode, definitions: Array<Identifier | StringNode>, suffix: string) {
  const names = new Map(definitions.map((node) => [readName(node), readName(node) + '_' + suffix]));
  if (names.size === 0) return;
  for (const node of definitions) rename(node, names.get(readName(node))!);
  walk(sheet, {
    visit: 'Declaration',
    enter({ property, value }) {
      const animationProperty = decodedName(property).replace(/^-webkit-/, '');
      if (value.type !== 'Value' || (animationProperty !== 'animation' && animationProperty !== 'animation-name')) return;
      const match = animationProperty === 'animation' ? lexer.matchProperty(animationProperty, value) : null;
      for (const node of value.children) {
        if (keyframeName(node) && (!match?.matched || match.isType(node, 'keyframes-name'))) {
          const replacement = names.get(readName(node));
          if (replacement) rename(node, replacement);
        }
      }
    },
  });
}

export function auditAndScopeStylePatch({ contract, targetEuId, css }: {
  contract: EUContractGraph;
  targetEuId: string;
  css: string;
}): StylePatchAuditResult {
  const violations: StylePatchAuditResult['violations'] = [];
  const add = (code: StylePatchAuditResult['violations'][number]['code'], detail: string) => {
    if (!violations.some((violation) => violation.code === code && violation.detail === detail)) violations.push({ code, detail });
  };
  const rejected = (): StylePatchAuditResult => ({ ok: false, violations, scopedCss: '' });
  const target = contract.nodes.find(({ id }) => id === targetEuId);
  if (!target || target.mutable === 'LOCKED') {
    add('LOCKED_TARGET', targetEuId);
    return rejected();
  }
  if (!StylePatchSchema.safeParse({ targetEuId, css }).success) {
    add('FORBIDDEN_AT_RULE', 'Invalid stylesheet size.');
    return rejected();
  }
  const stripped = commentFree(css);
  if (/CSS\s*\.\s*registerProperty\b/i.test(stripped)) add('FORBIDDEN_AT_RULE', 'CSS.registerProperty');
  if (SCRIPT_SYNTAX.test(stripped)) add('FORBIDDEN_SCRIPT_INJECTION', 'Script or HTML syntax in stylesheet.');

  const definitions: Array<Identifier | StringNode> = [];
  let rewrittenCss: string;
  try {
    const sheet = parse(css, {
      parseCustomProperty: true,
      onParseError: (error) => add('FORBIDDEN_AT_RULE', error.message),
    });
    walk(sheet, (node, item, list) => {
      switch (node.type) {
        case 'Comment':
          list?.remove(item);
          break;
        case 'Raw':
          add('FORBIDDEN_AT_RULE', 'Unsupported stylesheet syntax.');
          break;
        case 'Atrule': {
          const name = decodedName(node.name);
          if (isKeyframes(name)) {
            const prelude = node.prelude?.type === 'AtrulePrelude' ? node.prelude.children : null;
            if (node.block && prelude?.size === 1 && keyframeName(prelude.first)) definitions.push(prelude.first);
            else add('FORBIDDEN_AT_RULE', 'Invalid keyframes declaration.');
          } else if (!LOCAL_GROUPS.has(name) || !node.block) {
            add('FORBIDDEN_AT_RULE', '@' + name);
          }
          break;
        }
        case 'TypeSelector':
          if (/^(?:html|body)$/.test(decodedName(node.name).split('|').at(-1) ?? '')) {
            add('FORBIDDEN_GLOBAL_SELECTOR', node.name);
          }
          break;
        case 'PseudoClassSelector':
          if (decodedName(node.name) === 'root') add('FORBIDDEN_GLOBAL_SELECTOR', ':' + node.name);
          break;
        case 'Declaration':
          if (node.important) add('FORBIDDEN_IMPORTANT', node.property);
          if (/^--(?:kw|vx)-/i.test(ident.decode(node.property))) add('FORBIDDEN_SHARED_TOKEN_OVERRIDE', node.property);
          break;
        case 'Function': {
          const name = decodedName(node.name);
          if (name === 'expression') add('FORBIDDEN_SCRIPT_INJECTION', node.name);
          if (['url', 'image-set', '-webkit-image-set'].includes(name)) {
            for (const child of node.children) {
              if (child.type === 'String' && isExternal(child.value)) add('FORBIDDEN_EXTERNAL_URL', child.value);
            }
          }
          break;
        }
        case 'Url':
          if (isExternal(node.value)) add('FORBIDDEN_EXTERNAL_URL', node.value);
          if (SCRIPT_SYNTAX.test(node.value)) add('FORBIDDEN_SCRIPT_INJECTION', node.value);
          break;
        case 'String':
          if (SCRIPT_SYNTAX.test(node.value)) add('FORBIDDEN_SCRIPT_INJECTION', node.value);
          break;
      }
    });
    if (violations.length > 0) return rejected();
    rewriteKeyframes(sheet, definitions, sha256Hex(JSON.stringify([targetEuId, css])).slice(0, 12));
    rewrittenCss = generate(sheet);
  } catch {
    add('FORBIDDEN_AT_RULE', 'Invalid stylesheet syntax.');
    return rejected();
  }
  const scopeRoot = string.encode(targetEuId).replace(/</g, '\\3c ');
  return {
    ok: true,
    violations,
    scopedCss: '@layer patch-eu {\n@scope ([data-eu-id=' + scopeRoot + ']) to ([data-eu-mutable="LOCKED"]) {\n' +
      rewrittenCss + '\n}\n}',
  };
}
