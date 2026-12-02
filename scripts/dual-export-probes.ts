import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';

interface FlipStep {
  trigger: string;
  scope: string;
  attribute: string;
  value: string;
}

interface FlagshipProbe {
  reportFile: string;
  anchor: string;
  legacyFlip: boolean;
  interact(page: Page): Promise<number>;
  prepareFlip?(page: Page): Promise<void>;
  flipSteps: readonly FlipStep[];
}

declare global {
  interface Window {
    __kaiwuBenchFlip?: Promise<number[]>;
  }
}

const veltrixAnchor = '[data-eu-id="eu_L2_vx_hero_mrr"]';
const talmoTheme = '[data-eu-id="eu_L2_tm_theme_toggle"]';

export const flagshipProbes: Readonly<Record<string, FlagshipProbe>> = {
  'flagship-veltrix-revenue': {
    reportFile: 'veltrix-dual-bench.json',
    anchor: veltrixAnchor,
    legacyFlip: true,
    async interact(page) {
      const selector = `${veltrixAnchor} .vx-kpi-val`;
      const previous = (await page.locator(selector).innerText()).trim();
      assert.ok(previous, 'Missing Veltrix first-fold metric');
      await page.getByRole('tab', { name: '7D', exact: true }).click();
      const stamp = await page.waitForFunction(({ selector, previous }) => {
        const active = document.querySelector('[role="tab"][aria-selected="true"]')?.textContent?.trim();
        const text = document.querySelector(selector)?.textContent?.trim();
        return active === '7D' && text && text !== previous ? performance.now() : false;
      }, { selector, previous });
      try {
        return await stamp.jsonValue() as number;
      } finally {
        await stamp.dispose();
      }
    },
    async prepareFlip(page) {
      const dialog = page.getByRole('dialog', { name: 'Customize', exact: true });
      if (!await dialog.isVisible()) await page.getByRole('button', { name: 'Customize', exact: true }).click();
      await dialog.waitFor({ state: 'visible' });
    },
    flipSteps: ['spotlight', 'analyst'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: '.vx-dashboard', attribute: 'data-layout', value,
    })),
  },
  'flagship-talmo-studio': {
    reportFile: 'talmo-dual-bench.json',
    anchor: '[data-eu-id="eu_L2_tm_planner_board"]',
    legacyFlip: false,
    async interact(page) {
      const before = await page.locator('html').getAttribute('data-theme');
      assert.ok(before === 'light' || before === 'dark', `Unexpected initial Talmo theme: ${before}`);
      const next = before === 'light' ? 'dark' : 'light';
      await page.locator(`button${talmoTheme}, ${talmoTheme} button`).click();
      const stamp = await page.waitForFunction((mode) =>
        document.documentElement.dataset.theme === mode ? performance.now() : false, next);
      try {
        return await stamp.jsonValue() as number;
      } finally {
        await stamp.dispose();
      }
    },
    flipSteps: [
      { trigger: 'button[data-view-choice="planner"]', scope: '[data-eu-id="eu_L1_tm_stage"]', attribute: 'data-view', value: 'planner' },
      { trigger: '#plan-mode button[data-mode="agenda"]', scope: '[data-eu-id="eu_L1_tm_stage"]', attribute: 'data-board-mode', value: 'agenda' },
    ],
  },
};

async function measureFlip(page: Page, step: FlipStep): Promise<number[]> {
  assert.notEqual(await page.locator('html').getAttribute(step.attribute), step.value, 'FLIP needs a different starting layout');
  await page.evaluate(`(() => {
    const step = ${JSON.stringify(step)};
    window.__kaiwuBenchFlip = new Promise((resolve, reject) => {
      const onClick = (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(step.trigger)) return;
        document.removeEventListener('click', onClick, true);
        const started = performance.now();
        const frames = [];
        let last = started;
        const tick = (now) => {
          const scope = document.querySelector(step.scope);
          const active = document.getAnimations().some((animation) => {
            if (!(animation.playState === 'running' || animation.pending) ||
                animation instanceof CSSAnimation || animation instanceof CSSTransition ||
                !(animation.effect instanceof KeyframeEffect) ||
                !scope?.contains(animation.effect.target)) return false;
            return animation.effect.getKeyframes().some((frame) =>
              typeof frame.transform === 'string' && frame.transform !== 'none');
          });
          if (document.documentElement.getAttribute(step.attribute) === step.value && active) {
            if (now > last) frames.push(now - last);
            last = Math.max(last, now);
          } else if (frames.length) {
            resolve(frames);
            return;
          }
          if (now - started > 2000) {
            reject(new Error('No complete WAAPI FLIP observed for ' + step.trigger));
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      };
      document.addEventListener('click', onClick, true);
    });
    void window.__kaiwuBenchFlip.catch(() => undefined);
  })()`);
  await page.locator(step.trigger).click();
  const frames = await page.evaluate(() => window.__kaiwuBenchFlip!);
  assert.ok(frames.length >= 3, `Only ${frames.length} WAAPI FLIP frames for ${step.trigger}`);
  assert.equal(await page.locator('html').getAttribute(step.attribute), step.value);
  return frames;
}

export async function measureFlagshipFlip(page: Page, projectId: string): Promise<number[]> {
  const probe = flagshipProbes[projectId];
  assert.ok(probe, `Missing interaction probes for ${projectId}`);
  await probe.prepareFlip?.(page);
  const frames: number[] = [];
  for (const step of probe.flipSteps) frames.push(...await measureFlip(page, step));
  return frames;
}
