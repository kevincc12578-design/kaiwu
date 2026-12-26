import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/index.js';
import { withLocalPage } from '../../v36-phase2-browser.js';

// Additional evidence from the actual exported file. The signed Rust plan is checked separately.
export async function captureFocus(file: string, [trigger, close, selector]: [string, string, string]) {
  const executablePath = resolveLocalChromiumPath();
  assert.ok(executablePath);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-unsafe-swiftshader'] });
  try {
    return await withLocalPage(browser, pathToFileURL(file).href, async (page, open) => {
      await open();
      const events = await page.evaluateHandle(target => {
        const log: object[] = [];
        for (const name of ['keydown', 'keyup'] as const) {
          document.addEventListener(name, e => {
            if (e.key === 'Shift') log.push({ type: e.type, code: e.code, trusted: e.isTrusted,
              shift: e.shiftKey, focused: document.activeElement?.matches(target) });
          }, true);
        }
        return log;
      }, selector);
      const button = page.locator(trigger);
      await button.click();
      await page.locator(close).waitFor();
      const expanded = await button.getAttribute('aria-expanded');
      assert.equal(expanded, 'true');
      await page.locator(close).press('Escape');
      // Locator.press would focus its own target. Require restoration first, then send the key globally.
      await page.locator(selector + '[aria-expanded="false"]').waitFor();
      await page.keyboard.press('Shift');
      const collapsed = await page.locator(selector).getAttribute('aria-expanded');
      const log = await events.jsonValue();
      assert.equal(collapsed, 'false');
      assert.deepEqual(log, ['keydown', 'keyup'].map(type => ({
        type, code: 'ShiftLeft', trusted: true, shift: type === 'keydown', focused: true,
      })));
      return { selector, expanded, collapsed, log };
    }, { offline: true });
  } finally { await browser.close(); }
}
