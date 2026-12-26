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

async function activateControl(page: Page) {
  for (const selector of ACTIVATABLE_SELECTORS) {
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

  let controlActivated = false;
  const defaultShot = await capture('1440_default', desktop);
  const tabletShot = await capture('768_tablet', tablet);
  const mobileShot = await capture('390_mobile', mobile);
  const lightShot = await capture('1440_alt_theme', desktop, () =>
    page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      for (const el of document.querySelectorAll('[data-theme]')) el.setAttribute('data-theme', 'light');
    }),
  );
  const interactiveShot = await capture('1440_interactive', desktop, async () => {
    controlActivated = await activateControl(page);
  });

  const captured = [defaultShot, interactiveShot, lightShot, tabletShot, mobileShot];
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
