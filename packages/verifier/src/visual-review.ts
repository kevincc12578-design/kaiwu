import { mkdir, mkdtemp, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256Hex, type RuntimeObservation } from '@kaiwu/core-contracts';
import type { Page } from 'playwright-core';
import { settleAnimations } from './interactions.js';
import { viewports } from './observation.js';

type VisualShot = NonNullable<RuntimeObservation['visualShots']>[number];

const ACTIVATABLE_SELECTORS = [
  'button[aria-expanded="false"], [role="button"][aria-expanded="false"]',
  '[data-layout-choice][aria-pressed="false"], [role="tab"][aria-selected="false"]',
  'button:not([type="submit"]), [role="button"], input[type="checkbox"]',
] as const;

const ASSEMBLY = '.kwb-assembly-stage[data-assembly-id]';
const RECORDS = `${ASSEMBLY} :is(tr.kwb-tr--clickable, button.kwb-board-card)`;
const DETAIL = '[data-eu-component="DetailDrawer"][role="dialog"]';
const AVAILABLE = ':not([aria-pressed="true"], [aria-selected="true"], :checked, [inert], [inert] *)';

async function clickFirst(page: Page, selectors: readonly string[]) {
  for (const selector of selectors) {
    const controls = page.locator(selector);
    const count = Math.min(await controls.count(), 12);
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i);
      if (!(await control.isVisible()) || !(await control.isEnabled())) continue;
      try {
        await control.click({ timeout: 300 });
        return true;
      } catch { /* try next control */ }
    }
  }
  return false;
}

async function activateControl(page: Page) {
  if (!(await page.locator(ASSEMBLY).count())) {
    return await clickFirst(page, ACTIVATABLE_SELECTORS) ? 'generic' : 'none';
  }
  // A record click must actually open a previously closed drawer. Do not mask a
  // broken binding with a second click on a theme or a different control.
  if (await page.locator(`${DETAIL}[aria-hidden="true"]`).count()
    && !(await page.locator(`${DETAIL}[aria-hidden="false"]`).count())
    && await clickFirst(page, [RECORDS + AVAILABLE])) return 'detail';
  const fallback = ACTIVATABLE_SELECTORS.map(selector => `:is(${selector})${AVAILABLE}`);
  return await clickFirst(page, fallback) ? 'fallback' : 'none';
}

export async function captureVisualReview(
  page: Page,
  shotsDir: string,
  result: RuntimeObservation,
  visualContractHash: string,
  reload: () => Promise<void>,
): Promise<VisualShot[]> {
  const [desktop, tablet, mobile] = viewports;
  const capture = async (label: string, vp: (typeof viewports)[number], action?: () => Promise<unknown>) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await reload();
    if (action) {
      await action();
      await settleAnimations(page, 650);
    }
    const image = await page.screenshot({ type: 'png', scale: 'css', timeout: 2_500 });
    return { image, evidence: { label, file: `${label}.png`, sha256: sha256Hex(image) } };
  };

  const defaultShot = await capture('1440_default', desktop);
  const tabletShot = await capture('768_tablet', tablet);
  const mobileShot = await capture('390_mobile', mobile);
  const alternateShot = await capture('1440_alt_theme', desktop, () =>
    page.evaluate(() => {
      // Exercise the actual EU control so the button, document and rendered theme agree.
      const toggle = document.querySelector<HTMLButtonElement>('.kwb-topbar button[data-kw-theme-toggle]');
      if (toggle && !toggle.disabled) { toggle.click(); return; }
      // Legacy templates without a theme control use their declared theme, if present.
      const scopes = [...document.querySelectorAll('[data-theme], [data-kw-mode]')];
      const current = scopes.flatMap(el => [el.getAttribute('data-theme'), el.getAttribute('data-kw-mode')])
        .find(value => value === 'light' || value === 'dark');
      const alternate = current === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', alternate);
      for (const el of scopes) {
        if (el.hasAttribute('data-theme')) el.setAttribute('data-theme', alternate);
        if (el.hasAttribute('data-kw-mode')) el.setAttribute('data-kw-mode', alternate);
      }
    }),
  );
  let action: string = 'none';
  const interactiveShot = await capture('1440_interactive', desktop, async () => {
    action = await activateControl(page);
  });
  const controlActivated = action === 'generic' || (action !== 'none'
    && defaultShot.evidence.sha256 !== interactiveShot.evidence.sha256
    && (action !== 'detail' || await page.locator(`${DETAIL}[aria-hidden="false"]`).evaluateAll(drawers =>
      drawers.some(drawer => {
        const rect = drawer.getBoundingClientRect();
        return drawer.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
          && rect.width > 0 && rect.height > 0 && rect.left < innerWidth && rect.top < innerHeight
          && rect.right > 0 && rect.bottom > 0 && !drawer.closest('[inert]');
      }))));

  const captured = [defaultShot, interactiveShot, alternateShot, tabletShot, mobileShot];
  const shots = captured.map(({ evidence }) => evidence);
  const report = `${JSON.stringify({
    artifactHash: result.artifactHash,
    visualContractHash,
    observedAt: result.observedAt,
    controlActivated,
    shots,
  }, null, 2)}\n`;

  const staging = await mkdtemp(join(shotsDir, '.visual-'));
  try {
    for (const { evidence, image } of captured) await writeFile(join(staging, evidence.file), image);
    const reportFile = 'visual-report.json';
    await writeFile(join(staging, reportFile), report);
    const lock = join(shotsDir, '.visual-publish');
    await mkdir(lock);
    try {
      await unlink(join(shotsDir, reportFile)).catch((err: NodeJS.ErrnoException) => {
        if (err.code !== 'ENOENT') throw err;
      });
      for (const { file } of shots) await rename(join(staging, file), join(shotsDir, file));
      await rename(join(staging, reportFile), join(shotsDir, reportFile));
    } finally {
      await rmdir(lock);
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
  return shots;
}
