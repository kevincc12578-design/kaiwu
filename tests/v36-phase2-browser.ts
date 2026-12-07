import assert from 'node:assert/strict';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { startArtifactServer } from '../packages/verifier/src/artifact-server.js';

type OpenPage = (url?: string) => ReturnType<Page['goto']>;
type PageCheck<T> = (page: Page, open: OpenPage) => Promise<T>;

export async function withLocalPage<T>(
  browser: Browser, url: string, check: PageCheck<T>, options: BrowserContextOptions = {},
): Promise<T> {
  const origin = new URL(url).origin;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block', ...options,
  });
  const external: string[] = [];
  const errors: string[] = [];
  try {
    await context.route('**/*', async (route) => {
      const target = new URL(route.request().url());
      if (target.origin === origin || target.protocol === 'data:' || target.protocol === 'blob:') await route.continue();
      else {
        external.push(target.href);
        await route.abort();
      }
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('pageerror', (error) => errors.push(error.message));
    const result = await check(page, async (next = url) => {
      const response = await page.goto(next, { waitUntil: 'load' });
      assert.ok(response?.ok(), `${next} returned HTTP ${response?.status()}`);
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      return response;
    });
    assert.deepEqual(errors, [], `${url} console errors`);
    assert.deepEqual(external, [], `${url} external requests`);
    return result;
  } finally {
    await context.close();
  }
}

export async function withArtifactPage<T>(
  browser: Browser, artifactDir: string, check: PageCheck<T>, options?: BrowserContextOptions,
): Promise<T> {
  const blocked: string[] = [];
  const server = await startArtifactServer(artifactDir, (url) => blocked.push(url));
  try {
    const result = await withLocalPage(browser, `${server.origin}/index.html`, check, options);
    assert.deepEqual(blocked, [], `${artifactDir} external requests`);
    return result;
  } finally {
    await server.close();
  }
}

export function assertInternalResources(html: string) {
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  assert.doesNotMatch(markup, /\b(?:src|href)\s*=\s*['"]\s*(?:https?:)?\/\//i);
  assert.doesNotMatch(markup, /(?:url\(\s*['"]?|@import\s+['"])(?:https?:)?\/\//i);
}
