import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';

interface FlipStep {
  trigger: string;
  scope: string;
  stateScope?: string;
  attribute: string;
  value: string;
}

interface FlagshipProbe {
  reportFile: string;
  anchor: string;
  legacyFlip: boolean;
  legacy?: { anchor: string; interact(page: Page): Promise<number> };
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
const edithStage = '[data-eu-id="eu_L1_ed_stage"]';
const edithStream = 'button[data-eu-id="eu_L2_ed_stream_toggle"]';
const quadrupoleSpec = '[data-eu-id="eu_L1_qp_spec_dialog"]';
const quadrupoleTuning = '.qp-tuning-stage';
const kineticCatalog = '#kl-catalog';
const kineticDrawer = '[data-eu-id="eu_L1_kl_inspector"]';
const codeXrStage = '[data-eu-id="eu_L1_cx_stage"]';
const havenStage = '[data-eu-id="eu_L1_hv_stage"]';
const refractStage = '[data-eu-id="eu_L1_rf_stage"]';

async function visibleResponse(page: Page, selector: string) {
  const stamp = await page.waitForFunction((target) => {
    const element = document.querySelector(target);
    return element?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? performance.now() : false;
  }, selector);
  try {
    return await stamp.jsonValue() as number;
  } finally {
    await stamp.dispose();
  }
}

async function measureRoute(page: Page, selector: string) {
  await page.locator(selector).click();
  return visibleResponse(page, `${selector}[aria-current="page"]`);
}

async function restoreDefaultRoute(page: Page, selector: string) {
  const active = page.locator(`${selector}[aria-current="page"]`);
  if (!await active.isVisible()) await page.locator(selector).click();
  await active.waitFor();
}

function dialogProbe(anchor: string, trigger: string, dialog: string) {
  return {
    anchor, trigger, dialog,
    async interact(page: Page) {
      await page.locator(trigger).click();
      return visibleResponse(page, dialog);
    },
  };
}

function dialogLayoutProbe(config: {
  prefix: string; reportFile: string; anchor: string; trigger: string;
  layouts: readonly string[]; legacy: ReturnType<typeof dialogProbe>;
}) {
  const { prefix, reportFile, anchor, trigger, layouts, legacy } = config;
  const stage = `[data-eu-id="eu_L1_${prefix}_stage"]`;
  const dialog = `dialog[data-eu-id="eu_L1_${prefix}_dialog"][open]`;
  return {
    ...dialogProbe(anchor, trigger, dialog), stage, reportFile, legacy, legacyFlip: false,
    async prepareFlip(page: Page) {
      const modal = page.locator(dialog);
      if (await modal.isVisible()) await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden' });
    },
    flipSteps: layouts.map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: stage, stateScope: stage,
      attribute: 'data-layout', value,
    })),
  };
}

export const phaseAProbes = {
  'v34-defined-aurora': dialogLayoutProbe({
    prefix: 'df', reportFile: 'aurora-dual-bench.json', anchor: '#df-hero-title', trigger: '#df-lab-trigger',
    layouts: ['matrix', 'compact', 'editorial'], legacy: dialogProbe('#masthead', '#openNavDrawerBtn', '#navDrawer[open]'),
  }),
  'flagship-kevin-fde': dialogLayoutProbe({
    prefix: 'kf', reportFile: 'kevin-dual-bench.json', anchor: '#kf-hero-title', trigger: '#kf-lab-trigger',
    layouts: ['matrix', 'compact', 'chronicle'], legacy: dialogProbe('#masthead', '#open-command', '#field-command[open]'),
  }),
  'flagship-atelier-os': dialogLayoutProbe({
    prefix: 'at', reportFile: 'atelier-dual-bench.json', anchor: '#at-workspace-title', trigger: '#at-cmd-trigger',
    layouts: ['focus', 'compact', 'studio'], legacy: dialogProbe('.topbar', '#command-trigger', '#atelier-dialog[open]'),
  }),
  'flagship-kinetix-studio': dialogLayoutProbe({
    prefix: 'kx', reportFile: 'kinetix-dual-bench.json', anchor: '#kx-studio-title', trigger: '#kx-cmd-trigger',
    layouts: ['focus', 'compact', 'telemetry'], legacy: dialogProbe('.topbar', '#open-command', '#command-dialog[open]'),
  }),
  'flagship-spatial-editorial': dialogLayoutProbe({
    prefix: 'ae', reportFile: 'aether-dual-bench.json', anchor: '#ae-hero-title', trigger: '#ae-cmd-trigger',
    layouts: ['matrix', 'compact', 'monograph'], legacy: dialogProbe('.studio-nav', '#command-trigger', '#command-dialog[open]'),
  }),
  'flagship-scrolltide-3d': dialogLayoutProbe({
    prefix: 'st', reportFile: 'scrolltide-dual-bench.json', anchor: '#st-studio-title', trigger: '#st-jsx-trigger',
    layouts: ['focus', 'compact', 'gallery'], legacy: dialogProbe('.top-bar', 'button[data-jsx="all"]', '#jsx-modal[open]'),
  }),
  'v34-ui-moments-36': dialogLayoutProbe({
    prefix: 'um', reportFile: 'ui-moments-dual-bench.json', anchor: '#um-gallery-title', trigger: '#um-specs-trigger',
    layouts: ['spotlight', 'compact', 'matrix'], legacy: dialogProbe('.um-topbar', '#openInspectorBtn', '#inspectorDialog[open]'),
  }),
};

export const dialogLayoutProbes = {
  ...phaseAProbes,
  'v34-linear-workspace': dialogLayoutProbe({
    prefix: 'ln', reportFile: 'linear-dual-bench.json', anchor: '#ln-workspace-title', trigger: '#ln-new-issue-trigger',
    layouts: ['focus', 'compact'], legacy: dialogProbe('.ln-topbar', '#openIssueBtn', '#issueDialog[open]'),
  }),
  'v34-screen-studio': dialogLayoutProbe({
    prefix: 'ss', reportFile: 'screen-studio-dual-bench.json', anchor: '#ss-studio-title', trigger: '#ss-export-trigger',
    layouts: ['timeline', 'compact'], legacy: dialogProbe('.ss-topbar', '#openExportBtn', '#exportDialog[open]'),
  }),
  'v34-family-fluid': dialogLayoutProbe({
    prefix: 'fm', reportFile: 'family-dual-bench.json', anchor: '#fm-account-title', trigger: '#fm-vault-trigger',
    layouts: ['tray', 'compact'], legacy: dialogProbe('.fm-topbar', '#openVaultBtn', '#fmDialog[open]'),
  }),
  'v34-poolsuite-os': dialogLayoutProbe({
    prefix: 'ps', reportFile: 'poolsuite-dual-bench.json', anchor: '#ps-os-title', trigger: '#ps-about-trigger',
    layouts: ['deck', 'compact'], legacy: dialogProbe('.ps-menubar', '#openSysBtn', '#psDialog[open]'),
  }),
  'v34-axiom-hud': dialogLayoutProbe({
    prefix: 'ax', reportFile: 'axiom-dual-bench.json', anchor: '#ax-hero-title', trigger: '#ax-token-trigger',
    layouts: ['stream', 'compact'], legacy: dialogProbe('.ax-topbar', '#openDialogTopBtn', '#queryDialog[open]'),
  }),
  'v34-resend-dev': dialogLayoutProbe({
    prefix: 'rs', reportFile: 'resend-dual-bench.json', anchor: '#rs-hero-title', trigger: '#rs-key-trigger',
    layouts: ['preview', 'compact'], legacy: dialogProbe('.rs-topbar', '#openApiBtn', '#apiDialog[open]'),
  }),
  'v34-raycast-cmd': dialogLayoutProbe({
    prefix: 'ry', reportFile: 'raycast-dual-bench.json', anchor: '#ry-hero-title', trigger: '#ry-hotkey-trigger',
    layouts: ['keymatrix', 'compact'], legacy: dialogProbe('.ry-topbar', '#openHotkeyBtn', '#hotkeyDialog[open]'),
  }),
  'v34-nothing-dot': dialogLayoutProbe({
    prefix: 'nd', reportFile: 'nothing-dual-bench.json', anchor: '#nd-os-header', trigger: '#nd-diag-trigger',
    layouts: ['telemetry', 'compact'], legacy: dialogProbe('.nd-topbar', '#openDiagBtn', '#ndDialog[open]'),
  }),
  'v34-rauno-craft': dialogLayoutProbe({
    prefix: 'rn', reportFile: 'rauno-dual-bench.json', anchor: '#rn-hero-title', trigger: '#rn-curves-trigger',
    layouts: ['spotlight', 'compact'], legacy: dialogProbe('.rn-topbar', '#openInspectorBtn', '#inspectorDialog[open]'),
  }),
  'v34-amie-collab': dialogLayoutProbe({
    prefix: 'am', reportFile: 'amie-dual-bench.json', anchor: '#am-workspace-title', trigger: '#am-new-block-trigger',
    layouts: ['planner', 'compact'], legacy: dialogProbe('.am-topbar', '#openEventBtn', '#eventDialog[open]'),
  }),
  'v34-weeksync-paper': dialogLayoutProbe({
    prefix: 'ws', reportFile: 'weeksync-dual-bench.json', anchor: '#ws-workspace-title', trigger: '#ws-schedule-trigger',
    layouts: ['days', 'compact'], legacy: dialogProbe('.paper-title', '#openNewTaskBtn', '#taskDialog[open]'),
  }),
  'v34-daylight-eink': dialogLayoutProbe({
    prefix: 'dl', reportFile: 'daylight-dual-bench.json', anchor: '#dl-workspace-title', trigger: '#dl-annotate-trigger',
    layouts: ['analytics', 'compact'], legacy: dialogProbe('.dl-topbar', '#openNoteBtn', '#dlDialog[open]'),
  }),
  'v34-knob-hardware': dialogLayoutProbe({
    prefix: 'kb', reportFile: 'knob-dual-bench.json', anchor: '#kb-hero-title', trigger: '#kb-order-trigger',
    layouts: ['specs', 'compact'], legacy: dialogProbe('#kbHeroTitle', '#kbOrderBtn', '#kbDialog[open]'),
  }),
  'v34-nogood-brutal': dialogLayoutProbe({
    prefix: 'ng', reportFile: 'nogood-dual-bench.json', anchor: '#ng-hero-title', trigger: '#ng-cart-trigger',
    layouts: ['manifesto', 'compact'], legacy: dialogProbe('#ngHeroTitle', '#ngCartBtn', '#ngDialog[open]'),
  }),
  'fluxbeam-kinetix': dialogLayoutProbe({
    prefix: 'fb', reportFile: 'fluxbeam-dual-bench.json', anchor: '#fb-workspace-title', trigger: '#fb-links-trigger',
    layouts: ['focus', 'compact'], legacy: dialogProbe('#peer-name', '#all-links', '#sheet[open]'),
  }),
  'v34-data-charts-12': dialogLayoutProbe({
    prefix: 'dc', reportFile: 'data-charts-dual-bench.json', anchor: '#dc-gallery-title', trigger: '#dc-specs-trigger',
    layouts: ['spotlight', 'compact'], legacy: dialogProbe('.dc-title', '#openInspectorBtn', '#inspectorDialog[open]'),
  }),
  'v34-live-activities': dialogLayoutProbe({
    prefix: 'la', reportFile: 'live-activities-dual-bench.json', anchor: '#la-wall-title', trigger: '#la-specs-trigger',
    layouts: ['focus', 'compact'], legacy: dialogProbe('.la-title', '#openInspectorBtn', '#inspectorDialog[open]'),
  }),
};

export const flagshipProbes: Readonly<Record<string, FlagshipProbe>> = {
  ...dialogLayoutProbes,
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
  'flagship-edith-monitor': {
    reportFile: 'edith-dual-bench.json',
    anchor: '#ed-brand-title',
    legacyFlip: false,
    legacy: {
      anchor: '#routing-stage',
      async interact(page) {
        await page.locator('#stream-toggle').click();
        return visibleResponse(page, '#routing-stage[data-state="paused"]');
      },
    },
    async interact(page) {
      await page.locator(edithStream).click();
      return visibleResponse(page, `${edithStage}[data-state="paused"]`);
    },
    flipSteps: ['trace', 'matrix', 'hall'].map((value) => ({
      trigger: `button[data-view-choice="${value}"]`, scope: edithStage, stateScope: edithStage,
      attribute: 'data-view', value,
    })),
  },
  'flagship-quadrupole-field': {
    reportFile: 'quadrupole-dual-bench.json',
    anchor: '#qp-hero-heading',
    legacyFlip: false,
    legacy: {
      anchor: '#aperture-title',
      async interact(page) {
        await page.getByRole('button', { name: 'Specs', exact: true }).click();
        return visibleResponse(page, '#field-spec[open]');
      },
    },
    async interact(page) {
      await page.locator('#qp-spec-trigger').click();
      return visibleResponse(page, `dialog${quadrupoleSpec}[open]`);
    },
    async prepareFlip(page) {
      const dialog = page.locator(quadrupoleSpec);
      if (await dialog.isVisible()) await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      await page.locator('button[data-layout-choice="matrix"]').scrollIntoViewIfNeeded();
    },
    flipSteps: ['matrix', 'split'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: quadrupoleTuning, stateScope: quadrupoleTuning,
      attribute: 'data-layout', value,
    })),
  },
  'flagship-kinetic-loaders-18': {
    reportFile: 'kinetic-loaders-dual-bench.json',
    anchor: '#kl-gallery-title',
    legacyFlip: false,
    legacy: {
      anchor: '[data-eu-id="eu_L2_kl_brand"]',
      async interact(page) {
        await page.locator('button[data-category="mechanics"]').click();
        return visibleResponse(page, '[data-category="mechanics"] [data-group="mechanics"]:not([hidden])');
      },
    },
    async interact(page) {
      await page.locator(`${kineticCatalog} button[data-loader-id="01"]`).click();
      return visibleResponse(page, `${kineticDrawer}[data-state="open"] [role="dialog"]`);
    },
    async prepareFlip(page) {
      const drawer = page.locator(kineticDrawer);
      if (await drawer.isVisible()) await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
    },
    flipSteps: ['compare', 'blueprint', 'matrix'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: kineticCatalog,
      attribute: 'data-layout', value,
    })),
  },
  'v34-code-xr': {
    reportFile: 'code-xr-dual-bench.json',
    anchor: '#cx-greeting-title',
    legacyFlip: false,
    legacy: {
      anchor: '#workspace',
      async interact(page) {
        if (await page.locator('#opening:not([hidden])').count()) {
          await page.keyboard.press('Escape');
          await page.locator('#opening[hidden]').waitFor({ state: 'attached' });
        }
        await page.locator('.rail-toggle').click();
        return visibleResponse(page, '#workspace.collapsed');
      },
    },
    interact: (page) => measureRoute(page, '[data-eu-id="eu_L4_cx_route_team"]'),
    prepareFlip: (page) => restoreDefaultRoute(page, '[data-eu-id="eu_L4_cx_route_dashboard"]'),
    flipSteps: ['focus', 'compact', 'studio'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: codeXrStage, stateScope: codeXrStage,
      attribute: 'data-layout', value,
    })),
  },
  'v34-haven-admin': {
    reportFile: 'haven-dual-bench.json',
    anchor: '#hv-stage-title',
    legacyFlip: false,
    legacy: {
      anchor: '.hv-rail',
      // The frozen legacy rail uses data-rail for route IDs.
      interact: (page) => measureRoute(page, '.hv-rail :is([data-route="orders"], [data-rail="orders"])'),
    },
    interact: (page) => measureRoute(page, '[data-eu-id="eu_L4_hv_route_orders"]'),
    prepareFlip: (page) => restoreDefaultRoute(page, '[data-eu-id="eu_L4_hv_route_overview"]'),
    flipSteps: ['focus', 'ops', 'bento'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: havenStage, stateScope: havenStage,
      attribute: 'data-layout', value,
    })),
  },
  'v34-refract-crm': {
    reportFile: 'refract-dual-bench.json',
    anchor: '#rf-stage-title',
    legacyFlip: false,
    legacy: {
      anchor: '.sidebar',
      interact: (page) => measureRoute(page, '.sidebar [data-route="pipeline"]'),
    },
    interact: (page) => measureRoute(page, '[data-eu-id="eu_L4_rf_route_pipeline"]'),
    prepareFlip: (page) => restoreDefaultRoute(page, '[data-eu-id="eu_L4_rf_route_overview"]'),
    flipSteps: ['focus', 'compact', 'pipeline'].map((value) => ({
      trigger: `button[data-layout-choice="${value}"]`, scope: refractStage, stateScope: refractStage,
      attribute: 'data-layout', value,
    })),
  },
};

async function measureFlip(page: Page, step: FlipStep): Promise<number[]> {
  const stateScope = step.stateScope ?? 'html';
  assert.notEqual(await page.locator(stateScope).first().getAttribute(step.attribute), step.value, 'FLIP needs a different starting layout');
  await page.evaluate(`(() => {
    const step = ${JSON.stringify({ ...step, stateScope })};
    window.__kaiwuBenchFlip = new Promise((resolve, reject) => {
      let raf;
      const deadline = setTimeout(() => {
        document.removeEventListener('click', onClick, true);
        cancelAnimationFrame(raf);
        reject(new Error('No complete WAAPI FLIP observed for ' + step.trigger));
      }, 2500);
      const onClick = (event) => {
        if (!(event.target instanceof Element) || !event.target.closest(step.trigger)) return;
        document.removeEventListener('click', onClick, true);
        const started = performance.now();
        const previousAnimations = new Set(document.getAnimations());
        const frames = [];
        let last = started;
        const tick = (now) => {
          const scope = document.querySelector(step.scope);
          const active = document.getAnimations().some((animation) => {
            if (!(animation.playState === 'running' || animation.pending) ||
                previousAnimations.has(animation) ||
                animation instanceof CSSAnimation || animation instanceof CSSTransition ||
                !(animation.effect instanceof KeyframeEffect) ||
                !scope?.contains(animation.effect.target) ||
                !Number.isFinite(animation.effect.getComputedTiming().activeDuration)) return false;
            return animation.effect.getKeyframes().some((frame) =>
              typeof frame.transform === 'string' && frame.transform !== 'none');
          });
          if (document.querySelector(step.stateScope)?.getAttribute(step.attribute) === step.value && active) {
            if (now > last) frames.push(now - last);
            last = Math.max(last, now);
          } else if (frames.length) {
            clearTimeout(deadline);
            resolve(frames);
            return;
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      };
      document.addEventListener('click', onClick, true);
    });
    void window.__kaiwuBenchFlip.catch(() => undefined);
  })()`);
  await page.locator(step.trigger).click();
  const frames = await page.evaluate(() => window.__kaiwuBenchFlip!);
  assert.ok(frames.length >= 3, `Only ${frames.length} WAAPI FLIP frames for ${step.trigger}`);
  assert.equal(await page.locator(stateScope).first().getAttribute(step.attribute), step.value);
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
