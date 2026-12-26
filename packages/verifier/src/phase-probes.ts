import { readFile } from 'node:fs/promises';
import type { EUContractGraph, KitSliderProbeResult, ScrollProbeResult } from '@kaiwu/core-contracts';
import type { ElementHandle, Page } from 'playwright-core';
import ts from 'typescript';
import type { BrowserWebGLSnapshot, GlyphStabilitySample } from './browser-probe.js';
import { findBoundElement, waitForFrames } from './interactions.js';

/** Register before navigation so the probe can observe the artifact from startup. */
export async function installBrowserProbeOnPage(page: Page): Promise<void> {
  const source = await readFile(new URL('./browser-probe.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: 'browser-probe.ts',
  });
  await page.addInitScript({ content: `(() => { const exports = {};\n${outputText}\nexports.installBrowserProbe(); })();` });
}

export const measureGlyphStability = (page: Page, selector?: string): Promise<GlyphStabilitySample[]> =>
  page.evaluate((target) => window.__KAIWU_PROBE__.measureGlyphStability(target), selector);

export const readWebGL = (page: Page): Promise<BrowserWebGLSnapshot> =>
  page.evaluate(() => window.__KAIWU_PROBE__.webglSnapshot());

export async function measureScroll(
  page: Page,
  contract: EUContractGraph,
  sampleProjection: () => Promise<void>,
): Promise<ScrollProbeResult> {
  const expected = new Set(contract.nodes.flatMap(({ spatial }) => (spatial?.scrollAnchor ? [spatial.scrollAnchor.chapterId] : [])));
  const expectsProgress = contract.edges.some(({ edgeType }) => edgeType === 'DRIVES_SCROLL_PROGRESS');
  const samples: ScrollProbeResult['samples'] = [];
  let measuredExtent = 0;

  for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
    await page.evaluate((fraction) => {
      const root = document.scrollingElement ?? document.documentElement;
      window.scrollTo({ left: 0, top: Math.max(0, root.scrollHeight - root.clientHeight) * fraction, behavior: 'instant' });
    }, ratio);
    await waitForFrames(page, 5);

    const { scrollY, max, values } = await page.evaluate(() => {
      const root = document.scrollingElement ?? document.documentElement;
      return {
        scrollY: Math.max(0, window.scrollY),
        max: Math.max(0, root.scrollHeight - root.clientHeight),
        values: Array.from(document.querySelectorAll('[data-scroll-chapter]'), (el) => [
          el.getAttribute('data-scroll-chapter') || el.closest('[data-eu-id]')?.getAttribute('data-eu-id'),
          el.getAttribute('data-scroll-progress'),
        ] as const),
      };
    });

    const chapters = new Map<string, number>();
    for (const [chapter, raw] of values) {
      const progress = raw?.trim() ? Number(raw) : NaN;
      if (!chapter || !Number.isFinite(progress) || progress < 0 || progress > 1 || chapters.has(chapter)) {
        throw new Error(`Unmeasurable or duplicate data-scroll-progress at chapter ${chapter}`);
      }
      expected.add(chapter);
      chapters.set(chapter, progress);
    }
    measuredExtent = max;
    samples.push({ scrollY, chapters: Object.fromEntries(chapters) });
    await sampleProjection();
  }

  if (expectsProgress && expected.size === 0) throw new Error('No scroll progress chapters were available');
  for (const chapter of expected) {
    if (samples.some(({ chapters }) => !Object.hasOwn(chapters, chapter))) {
      throw new Error(`Scroll chapter is missing from one or more samples: ${chapter}`);
    }
  }

  const monotonic = samples.every((sample, index) => {
    if (!index) return true;
    const prev = samples[index - 1]!;
    return sample.scrollY >= prev.scrollY && [...expected].every((id) => sample.chapters[id]! >= prev.chapters[id]!);
  });
  const last = samples.at(-1)!;
  const reachedEnd = last.scrollY >= measuredExtent - 1 &&
    (expected.size === 0 || (measuredExtent > 0 && [...expected].every((id) => last.chapters[id]! >= 0.995)));

  return { samples, monotonic, reachedEnd, detail: 'Document offsets and data-scroll-progress at 0/25/50/75/100%' };
}

export async function measureHiddenDraws(page: Page) {
  try {
    await page.evaluate(() => window.__KAIWU_PROBE__.setStageHidden(true));
    await waitForFrames(page, 5);
    const before = await readWebGL(page);
    await waitForFrames(page, 8);
    return before.drawCalls === (await readWebGL(page)).drawCalls;
  } finally {
    await page.evaluate(() => window.__KAIWU_PROBE__.setStageHidden(false));
  }
}

export async function measureReducedMotion(page: Page, reload: () => Promise<void>) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await reload();
    for (const canvas of await page.locator('canvas').all()) {
      if (!(await canvas.isVisible())) continue;
      await canvas.scrollIntoViewIfNeeded({ timeout: 1_200 });
      await waitForFrames(page, 4);
      const before = await canvas.screenshot({ timeout: 1_200, scale: 'css' });
      await waitForFrames(page, 4);
      if (!before.equals(await canvas.screenshot({ timeout: 1_200, scale: 'css' }))) return false;
    }
    const before = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotion());
    const baselineStyles = JSON.stringify(before.styles);
    let still = before.enabled && before.animated === 0;
    for (let i = 0; i < 3; i++) {
      await waitForFrames(page, 4);
      const after = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotion());
      still &&= after.enabled && after.animated === 0 && JSON.stringify(after.styles) === baselineStyles;
    }
    return still;
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
}

const parameterControls = 'input[type="range"],input[data-kaiwu-param],select[data-kaiwu-param]';

async function applyControlExtreme(control: ElementHandle<Element>, preset: 'min' | 'max') {
  const controlType = await control.evaluate((el) => (el instanceof HTMLInputElement ? el.type : el.tagName.toLowerCase()));
  if (controlType === 'range') {
    await control.press(preset === 'min' ? 'Home' : 'End', { timeout: 1_200 });
    const applied = await control.evaluate((el, p) => {
      const input = el as HTMLInputElement;
      const ref = input.cloneNode() as HTMLInputElement;
      ref.value = p === 'min' ? input.min || '0' : input.max || '100';
      return input.valueAsNumber === ref.valueAsNumber;
    }, preset);
    if (!applied) throw new Error(`Range control did not reach its ${preset} setting`);
    return;
  }
  if (controlType === 'checkbox') {
    await control.setChecked(preset === 'max', { timeout: 1_200 });
    return;
  }
  if (controlType === 'select') {
    const index = await control.evaluate((el, p) => {
      const enabled = Array.from((el as HTMLSelectElement).options).filter((opt) => !opt.matches(':disabled'));
      return enabled.at(p === 'min' ? 0 : -1)?.index;
    }, preset);
    if (index === undefined) throw new Error('Select control has no enabled parameter options');
    await control.selectOption({ index }, { timeout: 1_200 });
    if ((await control.evaluate((el) => (el as HTMLSelectElement).selectedIndex)) !== index) {
      throw new Error(`Select control did not reach its ${preset} setting`);
    }
    return;
  }
  throw new Error(`Unsupported parameter control element: ${controlType}`);
}

export async function measureKitExtremes(
  page: Page,
  euId: string,
  componentId: string,
  reload: () => Promise<void>,
  readMetrics: () => Promise<{ overflowPx: number; defensiveMicrocopyHits: string[] }>,
  consoleErrorCount: () => number,
): Promise<KitSliderProbeResult> {
  const styleOutsideScope = () =>
    page.evaluate((id) => {
      const scope = [...document.querySelectorAll('[data-eu-id]')].find((el) => el.getAttribute('data-eu-id') === id);
      if (!scope) throw new Error(`Missing component scope during slider audit: ${id}`);
      return Array.from(document.querySelectorAll('*'))
        .filter((el) => !scope.contains(el))
        .map((el) => Array.from(el.computedStyleMap(), ([prop, vals]) => [prop, ...Array.from(vals, String)]).join('\0'));
    }, euId);

  const extremesTested: KitSliderProbeResult['extremesTested'] = [];
  let globalStyleLeaks = 0;

  for (const preset of ['default', 'min', 'max'] as const) {
    const errorStart = consoleErrorCount();
    await reload();
    const scope = await findBoundElement(page, euId);
    if (!scope) throw new Error(`No unique binding for component ${euId}`);
    try {
      const originalStyles = await styleOutsideScope();
      const controls = await scope.$$(parameterControls);
      if (!controls.length) throw new Error(`Component exposes no runtime parameter controls: ${euId}`);
      try {
        if (preset !== 'default') {
          for (const control of controls) await applyControlExtreme(control, preset);
        }
      } finally {
        await Promise.all(controls.map((c) => c.dispose()));
      }
      await waitForFrames(page, 5);
      const styles = await styleOutsideScope();
      const styleChanges = styles.filter((s, i) => s !== originalStyles[i]).length + Math.max(0, originalStyles.length - styles.length);
      globalStyleLeaks = Math.max(globalStyleLeaks, styleChanges);
      const { overflowPx, defensiveMicrocopyHits } = await readMetrics();
      const consoleErrors = consoleErrorCount() - errorStart;
      extremesTested.push({
        preset,
        consoleErrors,
        overflowPx,
        passed: overflowPx === 0 && consoleErrors === 0 && defensiveMicrocopyHits.length === 0 && styleChanges === 0,
      });
    } finally {
      await scope.dispose();
    }
  }
  return { componentId, extremesTested, globalStyleLeaks };
}
