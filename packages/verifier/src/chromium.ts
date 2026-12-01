import { readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

export function localPath(path: string): string {
  if (process.platform === 'win32' && (path.startsWith('\\\\') || path.startsWith('//'))) {
    throw new Error('Expected a local filesystem path: ' + path);
  }
  return resolve(path);
}

function existingFile(path: string | undefined): string | undefined {
  if (!path) return undefined;
  try {
    const resolved = localPath(path);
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
        // The cached headless shell avoids the full desktop browser's profile services.
        const headless = existingFile(join(cache, 'chromium_headless_shell-' + version,
          'chrome-headless-shell-win64', 'chrome-headless-shell.exe'));
        if (headless) return headless;
        for (const directory of ['chrome-win64', 'chrome-win', 'chrome-win32']) {
          const candidate = existingFile(join(cache, 'chromium-' + version, directory, 'chrome.exe'));
          if (candidate) return candidate;
        }
      }
    } catch {
      // A missing or unreadable standard cache still permits Playwright's configured cache.
    }
  }
  return existingFile(chromium.executablePath());
}
