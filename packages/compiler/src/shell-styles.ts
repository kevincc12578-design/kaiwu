import type { EUContractGraph } from '@kaiwu/core-contracts';
import { getShellStyleBundle, type ShellStyleBundle } from '@kaiwu/registry';

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function escapeHtmlAttr(value: string): string {
  return escapeHtmlText(value).replace(/'/g, '&#39;');
}

export function collectShellStyleBundles(componentIds: readonly string[]): ShellStyleBundle[] {
  const bundles = new Map<string, ShellStyleBundle>();
  for (const id of componentIds) {
    const bundle = getShellStyleBundle(id);
    if (bundle) bundles.set(bundle.componentId, bundle);
  }
  return [...bundles.values()];
}

type ShellParams = Readonly<Record<string, number | string | boolean>>;

export function resolveShellMode(
  recipeId: EUContractGraph['recipeId'], params: ShellParams, bundle: ShellStyleBundle | undefined,
): 'light' | 'dark' {
  if (params.theme === 'light' || params.theme === 'dark') return params.theme;
  const themeAttr = bundle?.htmlAttrMap.theme;
  const defaultMode = themeAttr ? bundle?.defaultHtmlAttrs[themeAttr] : undefined;
  if (defaultMode === 'light' || defaultMode === 'dark') return defaultMode;
  return recipeId === 'tactile-editorial' ? 'dark' : 'light';
}

export function buildHtmlOpenTag(
  bundle: ShellStyleBundle | undefined, params: ShellParams, mode: 'light' | 'dark',
  extraAttrs: Readonly<Record<string, string>> = {},
): string {
  const attrs = new Map(Object.entries(bundle?.defaultHtmlAttrs ?? {}));
  for (const [paramKey, attrName] of Object.entries(bundle?.htmlAttrMap ?? {})) {
    const value = paramKey === 'theme' ? mode : params[paramKey];
    if (typeof value === 'string' && value.trim()) attrs.set(attrName, value.trim());
  }
  for (const [name, value] of Object.entries(extraAttrs)) attrs.set(name, value);
  const serialized = [...attrs].map(([name, value]) => ` ${name}="${escapeHtmlAttr(value)}"`).join('');
  return `<html lang="${escapeHtmlAttr(bundle?.htmlLang ?? 'zh-CN')}"${serialized}>`;
}
