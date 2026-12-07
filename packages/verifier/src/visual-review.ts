import { mkdir, mkdtemp, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sha256Hex, type RuntimeObservation } from '@kaiwu/core-contracts';
import type { Page } from 'playwright-core';
import { waitForFrames } from './interactions.js';
import { viewports } from './observation.js';

type VisualShot = NonNullable<RuntimeObservation['visualShots']>[number];

async function activateControl(page: Page) {
  for (const selector of ['button[aria-expanded="false"], [role="button"][aria-expanded="false"]',
    '[data-layout-choice][aria-pressed="false"], [role="tab"][aria-selected="false"]',
    'button:not([type="submit"]), [role="button"], input[type="checkbox"]']) {
    const controls = page.locator(selector);
    const count = Math.min(await controls.count(), 12);
    for (let index = 0; index < count; index++) {
      const control = controls.nth(index);
      if (!await control.isVisible() || !await control.isEnabled()) continue;
      try {
        await control.click({ timeout: 300 });
        return true;
      } catch {
        // Try the next rendered control if this one cannot receive a click.
      }
    }
  }
  return false;
}

export async function captureVisualReview(
  page: Page, shotsDir: string, result: RuntimeObservation, visualContractHash: string, reload: () => Promise<void>,
): Promise<VisualShot[]> {
  const [desktop, tablet, mobile] = viewports;
  async function capture(label: string, viewport: typeof desktop | typeof tablet | typeof mobile, action?: () => Promise<unknown>) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await reload();
    if (action) {
      await action();
      await waitForFrames(page, 4);
      await page.evaluate((budget) => {
        const pending = document.getAnimations()
          .filter((a) => a.playState === 'running' && Number.isFinite(a.effect?.getComputedTiming().activeDuration ?? Infinity))
          .map((a) => a.finished.catch(() => undefined));
        if (!pending.length) return;
        return Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, budget))]).then(() => undefined);
      }, 650);
      await waitForFrames(page, 2);
    }
    const image = await page.screenshot({ type: 'png', scale: 'css', timeout: 2_500 });
    return { image, evidence: { label, file: `${label}.png`, sha256: sha256Hex(image) } };
  }

  const defaultShot = await capture('1440_default', desktop);
  const tabletShot = await capture('768_tablet', tablet);
  const mobileShot = await capture('390_mobile', mobile);
  const lightShot = await capture('1440_alt_theme', desktop, () => page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    for (const element of document.querySelectorAll('[data-theme]')) element.setAttribute('data-theme', 'light');
  }));
  let controlActivated = false;
  const interactiveShot = await capture('1440_interactive', desktop, async () => { controlActivated = await activateControl(page); });
  const captured = [defaultShot, interactiveShot, lightShot, tabletShot, mobileShot];
  const shots = captured.map(({ evidence }) => evidence);
  const report = JSON.stringify({ artifactHash: result.artifactHash, visualContractHash, observedAt: result.observedAt, controlActivated, shots }, null, 2) + '\n';

  // Stage PNGs and serialize publication. The report is the last file published.
  const staging = await mkdtemp(join(shotsDir, '.visual-'));
  try {
    for (const { evidence, image } of captured) await writeFile(join(staging, evidence.file), image);
    const reportFile = 'visual-report.json';
    await writeFile(join(staging, reportFile), report);
    const lock = join(shotsDir, '.visual-publish');
    await mkdir(lock);
    try {
      await unlink(join(shotsDir, reportFile)).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; });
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
