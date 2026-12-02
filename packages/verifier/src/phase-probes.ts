import { readFile } from 'node:fs/promises';
import type { EUContractGraph, KitSliderProbeResult, ScrollProbeResult } from '@kaiwu/core-contracts';
import type { Page } from 'playwright-core';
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
  // Isolate the browser hooks from Node and bundler shims.
  await page.addInitScript({ content: ['(() => { const exports = {};', outputText, 'exports.installBrowserProbe(); })();'].join('\n') });
}

export function measureGlyphStability(page: Page, selector?: string): Promise<GlyphStabilitySample[]> {
  return page.evaluate((target) => window.__KAIWU_PROBE__.measureGlyphStability(target), selector);
}

export async function measureScroll(page: Page, contract: EUContractGraph, sampleProjection: () => Promise<void>): Promise<ScrollProbeResult> {
  const expected = new Set(contract.nodes.flatMap(({ spatial }) => spatial?.scrollAnchor ? [spatial.scrollAnchor.chapterId] : []));
  const expectsProgress = contract.edges.some(({ edgeType }) => edgeType === 'DRIVES_SCROLL_PROGRESS');
  const samples: ScrollProbeResult['samples'] = [];
  let measuredExtent = 0;
  for (const ratio of [0, 0.25, 0.5, 0.75, 1]) {
    await page.evaluate((fraction) => {
      const root = document.scrollingElement ?? document.documentElement;
      const max = Math.max(0, root.scrollHeight - root.clientHeight);
      window.scrollTo({ left: 0, top: max * fraction, behavior: 'instant' });
    }, ratio);
    await waitForFrames(page, 5);
    const { scrollY, max, values } = await page.evaluate(() => {
      const root = document.scrollingElement ?? document.documentElement;
      return {
        scrollY: Math.max(0, window.scrollY), max: Math.max(0, root.scrollHeight - root.clientHeight),
        values: Array.from(document.querySelectorAll('[data-scroll-chapter]'), (element) => [
          element.getAttribute('data-scroll-chapter') || element.closest('[data-eu-id]')?.getAttribute('data-eu-id'),
          element.getAttribute('data-scroll-progress'),
        ] as const),
      };
    });
    const chapters = new Map<string, number>();
    for (const [chapter, raw] of values) {
      const progress = raw?.trim() ? Number(raw) : NaN;
      if (!chapter || !Number.isFinite(progress) || progress < 0 || progress > 1 || chapters.has(chapter)) {
        throw new Error('Unmeasurable or duplicate data-scroll-progress at chapter ' + chapter);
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
      throw new Error('Scroll chapter is missing from one or more samples: ' + chapter);
    }
  }
  const monotonic = samples.every((sample, index) => {
    if (!index) return true;
    const previous = samples[index - 1]!;
    return sample.scrollY >= previous.scrollY &&
      [...expected].every((id) => sample.chapters[id]! >= previous.chapters[id]!);
  });
  const last = samples.at(-1)!;
  const reachedEnd = last.scrollY >= measuredExtent - 1 &&
    (expected.size === 0 || (measuredExtent > 0 && [...expected].every((id) => last.chapters[id]! >= 0.995)));
  return { samples, monotonic, reachedEnd, detail: 'Document offsets and data-scroll-progress at 0/25/50/75/100%' };
}

export function readWebGL(page: Page): Promise<BrowserWebGLSnapshot> {
  return page.evaluate(() => window.__KAIWU_PROBE__.webglSnapshot());
}

export async function measureHiddenDraws(page: Page) {
  try {
    await page.evaluate(() => window.__KAIWU_PROBE__.setStageHidden(true));
    await waitForFrames(page, 5);
    const before = await readWebGL(page);
    await waitForFrames(page, 8);
    const after = await readWebGL(page);
    return before.drawCalls === after.drawCalls;
  } finally {
    await page.evaluate(() => window.__KAIWU_PROBE__.setStageHidden(false));
  }
}

export async function measureReducedMotion(page: Page, reload: () => Promise<void>) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await reload();
    // Animated transforms and actual canvas pixels can change independently. A static scene may redraw.
    for (const canvas of await page.locator('canvas').all()) {
      if (!await canvas.isVisible()) continue;
      await canvas.scrollIntoViewIfNeeded({ timeout: 1_200 });
      await waitForFrames(page, 4);
      const before = await canvas.screenshot({ timeout: 1_200, scale: 'css' });
      await waitForFrames(page, 4);
      if (!before.equals(await canvas.screenshot({ timeout: 1_200, scale: 'css' }))) return false;
    }
    const before = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotion());
    let still = before.enabled && before.animated === 0;
    for (let index = 0; index < 3; index++) {
      await waitForFrames(page, 4);
      const after = await page.evaluate(() => window.__KAIWU_PROBE__.measureMotion());
      still &&= after.enabled && after.animated === 0 && JSON.stringify(after.styles) === JSON.stringify(before.styles);
    }
    return still;
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  }
}

const parameterControls = 'input[type="range"],input[data-kaiwu-param],select[data-kaiwu-param]';

export async function measureKitExtremes(
  page: Page,
  euId: string,
  componentId: string,
  reload: () => Promise<void>,
  readMetrics: () => Promise<{ overflowPx: number; defensiveMicrocopyHits: string[] }>,
  consoleErrorCount: () => number,
): Promise<KitSliderProbeResult> {
  async function styleOutsideScope() {
    return page.evaluate((id) => {
      const scope = [...document.querySelectorAll('[data-eu-id]')].find((element) => element.getAttribute('data-eu-id') === id);
      if (!scope) throw new Error('Missing component scope during slider audit: ' + id);
      return Array.from(document.querySelectorAll('*')).filter((element) => !scope.contains(element)).map((element) => {
        // Used sizes of 'auto' hosts naturally change when a component reflows.
        return Array.from(element.computedStyleMap(), ([property, values]) => [property, ...Array.from(values, String)]).join('\0');
      });
    }, euId);
  }
  const extremesTested: KitSliderProbeResult['extremesTested'] = [];
  let globalStyleLeaks = 0;
  for (const preset of ['default', 'min', 'max'] as const) {
    const errorStart = consoleErrorCount();
    await reload();
    const scope = await findBoundElement(page, euId);
    if (!scope) throw new Error('No unique binding for component ' + euId);
    try {
      const originalStyles = await styleOutsideScope();
      const controls = await scope.$$(parameterControls);
      if (!controls.length) throw new Error('Component exposes no runtime parameter controls: ' + euId);
      try {
        if (preset !== 'default') {
          for (const control of controls) {
            const controlType = await control.evaluate((element) => element instanceof HTMLInputElement ? element.type : element.tagName.toLowerCase());
            if (controlType === 'range') {
              await control.press(preset === 'min' ? 'Home' : 'End', { timeout: 1_200 });
              const applied = await control.evaluate((element, preset) => {
                const input = element as HTMLInputElement;
                const bound = preset === 'min' ? (input.min || '0') : (input.max || '100');
                const reference = input.cloneNode() as HTMLInputElement;
                reference.value = bound;
                return input.valueAsNumber === reference.valueAsNumber;
              }, preset);
              if (!applied) throw new Error('Range control did not reach its ' + preset + ' setting');
            } else if (controlType === 'checkbox') {
              await control.setChecked(preset === 'max', { timeout: 1_200 });
            } else if (controlType === 'select') {
              const index = await control.evaluate((element, preset) => {
                const select = element as HTMLSelectElement;
                const enabled = Array.from(select.options).filter((option) => !option.matches(':disabled'));
                return enabled.at(preset === 'min' ? 0 : -1)?.index;
              }, preset);
              if (index === undefined) throw new Error('Select control has no enabled parameter options');
              await control.selectOption({ index }, { timeout: 1_200 });
              if (await control.evaluate((element) => (element as HTMLSelectElement).selectedIndex) !== index) {
                throw new Error('Select control did not reach its ' + preset + ' setting');
              }
            } else {
              throw new Error('Unsupported parameter control element: ' + controlType);
            }
          }
        }
      } finally {
        await Promise.all(controls.map((control) => control.dispose()));
      }
      await waitForFrames(page, 5);
      const styles = await styleOutsideScope();
      const styleChanges = styles.filter((style, index) => style !== originalStyles[index]).length +
        Math.max(0, originalStyles.length - styles.length);
      globalStyleLeaks = Math.max(globalStyleLeaks, styleChanges);
      const { overflowPx, defensiveMicrocopyHits } = await readMetrics();
      const consoleErrors = consoleErrorCount() - errorStart;
      extremesTested.push({ preset, consoleErrors, overflowPx, passed: overflowPx === 0 && consoleErrors === 0 &&
        defensiveMicrocopyHits.length === 0 && styleChanges === 0 });
    } finally {
      await scope.dispose();
    }
  }
  return { componentId, extremesTested, globalStyleLeaks };
}
