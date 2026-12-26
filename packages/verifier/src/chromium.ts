import { readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';

export function localPath(target: string): string {
  if (process.platform === 'win32' && (target.startsWith('\\\\') || target.startsWith('//'))) {
    throw new Error(`Expected a local filesystem path: ${target}`);
  }
  return resolve(target);
}

export function isPathInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function existingFile(candidate: string | undefined): string | undefined {
  if (!candidate) return undefined;
  try {
    const resolved = localPath(candidate);
    return isAbsolute(resolved) && statSync(resolved, { throwIfNoEntry: false })?.isFile() ? resolved : undefined;
  } catch {
    return undefined;
  }
}

export function resolveLocalChromiumPath(): string | undefined {
  const configured = existingFile(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH);
  if (configured) return configured;

  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const cache = join(process.env.LOCALAPPDATA, 'ms-playwright');
    try {
      const versions = readdirSync(cache, { withFileTypes: true })
        .filter(({ name }) => /^chromium-\d+$/.test(name))
        .map(({ name }) => Number(name.slice('chromium-'.length)))
        .sort((a, b) => b - a);
      for (const version of versions) {
        const candidates = [
          join(cache, `chromium_headless_shell-${version}`, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
          ...['chrome-win64', 'chrome-win', 'chrome-win32'].map((dir) => join(cache, `chromium-${version}`, dir, 'chrome.exe')),
        ];
        for (const candidate of candidates) {
          const hit = existingFile(candidate);
          if (hit) return hit;
        }
      }
    } catch { /* fall through to Playwright's default executable lookup */ }
  }
  return existingFile(chromium.executablePath());
}
