import type { CausalEdge, EUContractGraph, InteractionReplayResult, ReplayPlanStep } from '@kaiwu/core-contracts';
import type { ElementHandle, Locator, Page } from 'playwright-core';

const replayable = new Set<CausalEdge['edgeType']>([
  'TRIGGERS_STATE', 'FILTERS_VIEW', 'RESTORES_FOCUS', 'SCROLLS_INDEPENDENTLY', 'MODULATES_NEIGHBOR',
]);
const controlSelector = 'button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="switch"],[tabindex]';
const actionTimeout = 1_200;
type BoundElement = ElementHandle<HTMLElement | SVGElement>;

export async function waitForFrames(page: Page, frames = 3) {
  await page.evaluate(async (count) => {
    for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame);
  }, frames);
}

export async function findBoundElement(page: Page, id: string): Promise<BoundElement | null> {
  const handle = await page.evaluateHandle((euId) => {
    const matches = Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-eu-id]'))
      .filter((element) => element.getAttribute('data-eu-id') === euId);
    return matches.length === 1 ? matches[0]! : null;
  }, id);
  const element = handle.asElement();
  if (!element) await handle.dispose();
  return element;
}

function snapshot(page: Page, id: string) {
  return page.evaluate((euId) => {
    const matches = Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-eu-id]'))
      .filter((element) => element.getAttribute('data-eu-id') === euId);
    if (matches.length !== 1) return null;
    const element = matches[0]!;
    const visible = element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().height > 0 &&
      element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const scope = [element, ...element.querySelectorAll('button,input,select,[role],[data-state],[data-kaiwu-state]')];
    const accessibilityState = scope.map((node) => Array.from(node.attributes)
      .filter(({ name }) => ['aria-expanded', 'aria-hidden', 'aria-selected', 'aria-checked', 'aria-pressed',
        'aria-current', 'aria-disabled', 'aria-valuenow', 'aria-valuetext', 'data-state', 'data-kaiwu-state', 'open', 'hidden'].includes(name))
      .map(({ name, value }) => [name, value]));
    const transforms = [element, ...element.querySelectorAll('*')].slice(0, 150).map((node) => {
      const style = getComputedStyle(node);
      return [style.transform, style.scale, style.translate, style.rotate].join('|');
    }).join('\n');
    return {
      visible, focused: element.contains(document.activeElement),
      intersectsViewport: visible && element.getBoundingClientRect().bottom > 0 &&
        element.getBoundingClientRect().top < window.innerHeight && element.getBoundingClientRect().right > 0 &&
        element.getBoundingClientRect().left < window.innerWidth,
      state: element.getAttribute('data-state') ?? element.getAttribute('data-kaiwu-state'),
      text: element.textContent,
      content: JSON.stringify([visible, visible && ('innerText' in element ? element.innerText : element.textContent),
        accessibilityState, visible && element.querySelectorAll('*').length]),
      transforms,
    };
  }, id);
}

async function until(check: () => Promise<boolean>, page: Page, timeout = 650) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return true;
    await page.waitForTimeout(32);
  } while (Date.now() < end);
  return false;
}

async function operate(source: BoundElement, page: Page, rawEvent: string): Promise<boolean> {
  const event = rawEvent.toLowerCase().replace(/[\s_-]+/g, '');
  const control = await source.evaluate((element, selector) => element.matches(selector), controlSelector)
    ? source : (await source.$(controlSelector)) ?? source;
  switch (event) {
    case 'click':
    case 'activate':
    case 'toggle':
    case 'openpalette':
    case 'submit':
      await control.click({ timeout: actionTimeout });
      return true;
    case 'hover':
    case 'mouseenter':
    case 'pointerenter':
    case 'pointermove':
    case 'mousemove':
      await control.hover({ timeout: actionTimeout });
      return true;
    case 'change':
    case 'input':
    case 'filter':
    case 'filterquery':
    case 'clearfilter': {
      const selector = 'select,textarea,input';
      const input = await source.evaluate((element, selectors) => element.matches(selectors), selector)
        ? source : await source.$(selector);
      if (!input) {
        await control.click({ timeout: actionTimeout });
        return true;
      }
      const alternative = await input.evaluate((element) => {
        if (!(element instanceof HTMLSelectElement)) return null;
        return Array.from(element.options).find((option) => !option.disabled && option.value !== element.value)?.value;
      });
      if (alternative !== null) {
        if (alternative === undefined) return false;
        await input.selectOption(alternative, { timeout: actionTimeout });
        return true;
      }
      const type = await input.getAttribute('type');
      if (type === 'checkbox' || type === 'radio') await input.click({ timeout: actionTimeout });
      else await input.fill(event === 'clearfilter' ? '' : 'kaiwu-filter-unmatched', { timeout: actionTimeout });
      return true;
    }
    case 'escape':
    case 'esc':
    case 'escapeclose':
      await page.keyboard.press('Escape');
      return true;
    case 'tab':
    case 'shifttab':
      await page.keyboard.press(event === 'tab' ? 'Tab' : 'Shift+Tab');
      return true;
    case 'enter':
    case 'space':
    case 'arrowleft':
    case 'arrowright':
    case 'arrowup':
    case 'arrowdown': {
      const key = event.startsWith('arrow') ? 'Arrow' + event[5]!.toUpperCase() + event.slice(6)
        : event[0]!.toUpperCase() + event.slice(1);
      await control.press(key, { timeout: actionTimeout });
      return true;
    }
  }
  return false;
}

type Outcome = Pick<InteractionReplayResult, 'executed' | 'passed' | 'detail' | 'metrics'>;

function skipped(detail: string): Outcome {
  return { executed: false, passed: false, detail, metrics: {} };
}

async function restoreFocus(page: Page, edge: CausalEdge, contract: EUContractGraph): Promise<Outcome> {
  if (!(await snapshot(page, edge.sourceEuId))?.visible) {
    const openerId = contract.edges.find((candidate) =>
      candidate.edgeType === 'TRIGGERS_STATE' && candidate.targetEuId === edge.sourceEuId)?.sourceEuId ?? edge.targetEuId;
    const opener = await findBoundElement(page, openerId);
    if (!opener) return skipped('No uniquely bound control opens the focus scope');
    try { await operate(opener, page, 'click'); } finally { await opener.dispose(); }
  }
  if (!await until(async () => (await snapshot(page, edge.sourceEuId))?.visible === true, page)) {
    return skipped('The source focus scope did not open');
  }
  const initial = await snapshot(page, edge.sourceEuId);
  let focusStayedInside = initial?.focused === true;
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    focusStayedInside = (await snapshot(page, edge.sourceEuId))?.focused === true && focusStayedInside;
  }
  await page.keyboard.press('Escape');
  const focusRestored = await until(async () => {
    const target = await snapshot(page, edge.targetEuId);
    const after = await snapshot(page, edge.sourceEuId);
    return target?.focused === true && !after?.visible;
  }, page);
  return {
    executed: true, passed: focusStayedInside && focusRestored,
    detail: 'Tab/Shift+Tab in the focus scope followed by Escape and target focus readback',
    metrics: { focusStayedInside, focusRestored },
  };
}

async function liveScroller(source: BoundElement, excluded?: BoundElement): Promise<BoundElement | null> {
  const handle = await source.evaluateHandle((element, omit) => {
    return [element, ...element.querySelectorAll<HTMLElement>('*')].find((candidate) => {
      if (omit?.contains(candidate)) return false;
      const { overflowX, overflowY } = getComputedStyle(candidate);
      return (['auto', 'scroll', 'overlay'].includes(overflowX) && candidate.scrollWidth > candidate.clientWidth) ||
        (['auto', 'scroll', 'overlay'].includes(overflowY) && candidate.scrollHeight > candidate.clientHeight);
    }) ?? null;
  }, excluded);
  const element = handle.asElement();
  if (!element) await handle.dispose();
  return element as BoundElement | null;
}

async function independentScroll(page: Page, source: BoundElement, target: BoundElement): Promise<Outcome> {
  const scroller = await liveScroller(source);
  if (!scroller) return skipped('Source has no scrollable region');
  const targetScroller = await liveScroller(target, scroller);
  const other = targetScroller ?? target;
  try {
    await scroller.hover({ timeout: actionTimeout });
    const start = await scroller.evaluate((element) => ({
      y: element.scrollTop, x: element.scrollLeft,
      maxY: element.scrollHeight - element.clientHeight, maxX: element.scrollWidth - element.clientWidth,
    }));
    const targetStart = await other.evaluate((element) => [element.scrollLeft, element.scrollTop, window.scrollX, window.scrollY]);
    const room = start.maxY > 1 ? start.maxY - start.y : start.maxX - Math.abs(start.x);
    const amount = room > 1 ? Math.min(100, room) : -Math.min(100, start.maxY > 1 ? start.y : Math.abs(start.x));
    await page.mouse.wheel(start.maxY > 1 ? 0 : amount, start.maxY > 1 ? amount : 0);
    await until(async () => scroller.evaluate((element, before) =>
      element.scrollTop !== before.y || element.scrollLeft !== before.x, start), page);
    await waitForFrames(page, 4);
    const sourceDelta = await scroller.evaluate((element, before) =>
      Math.max(Math.abs(element.scrollTop - before.y), Math.abs(element.scrollLeft - before.x)), start);
    const targetDelta = await other.evaluate((element, before) =>
      Math.max(...[element.scrollLeft, element.scrollTop, window.scrollX, window.scrollY]
        .map((value, index) => Math.abs(value - before[index]!))), targetStart);
    return {
      executed: true, passed: sourceDelta > 0 && targetDelta === 0,
      detail: 'Trusted wheel input and independent source, neighbor and document scroll offsets',
      metrics: { sourceDelta, targetDelta },
    };
  } finally {
    await scroller.dispose();
    await targetScroller?.dispose();
  }
}

async function modulateNeighbor(page: Page, edge: CausalEdge, source: BoundElement): Promise<Outcome> {
  const viewport = page.viewportSize();
  const bounds = await source.boundingBox();
  if (!viewport || !bounds) return skipped('Hover source is not visible');
  const outside = [[viewport.width - 1, viewport.height - 1], [0, 0], [0, viewport.height - 1], [viewport.width - 1, 0]]
    .find(([x, y]) => x! < bounds.x || x! >= bounds.x + bounds.width || y! < bounds.y || y! >= bounds.y + bounds.height);
  if (!outside) return skipped('No pointer position is outside the hover source');
  await page.mouse.move(outside[0]!, outside[1]!);
  await waitForFrames(page);
  const baseline = await snapshot(page, edge.targetEuId);
  if (!baseline?.visible) return skipped('Neighbor is not rendered');
  await source.hover({ timeout: actionTimeout });
  const modulated = await until(async () => (await snapshot(page, edge.targetEuId))?.transforms !== baseline.transforms, page);
  await page.mouse.move(outside[0]!, outside[1]!);
  const reset = await until(async () => (await snapshot(page, edge.targetEuId))?.transforms === baseline.transforms, page);
  return {
    executed: true, passed: modulated && reset,
    detail: 'Computed transform changes on pointer entry and returns on pointer exit',
    metrics: { modulated, reset },
  };
}

async function replay(page: Page, edge: CausalEdge, contract: EUContractGraph): Promise<Outcome> {
  if (edge.edgeType === 'RESTORES_FOCUS') return restoreFocus(page, edge, contract);
  const source = await findBoundElement(page, edge.sourceEuId);
  if (!source) return skipped('Source EU is missing or has duplicate bindings: ' + edge.sourceEuId);
  try {
    if (edge.edgeType === 'SCROLLS_INDEPENDENTLY') {
      const target = await findBoundElement(page, edge.targetEuId);
      if (!target) return skipped('Neighbor EU is missing or has duplicate bindings: ' + edge.targetEuId);
      try { return await independentScroll(page, source, target); } finally { await target.dispose(); }
    }
    if (edge.edgeType === 'MODULATES_NEIGHBOR') return await modulateNeighbor(page, edge, source);
    const transition = contract.nodes.find(({ id }) => id === edge.sourceEuId)?.fsm?.transitions.find(({ causalEdge, targetEuId }) =>
      causalEdge === edge.edgeType && targetEuId === edge.targetEuId);
    const event = transition?.on ?? (edge.edgeType === 'FILTERS_VIEW' ? 'change' : 'click');
    await source.scrollIntoViewIfNeeded({ timeout: actionTimeout });
    const startTarget = await snapshot(page, edge.targetEuId);
    const startSource = await snapshot(page, edge.sourceEuId);
    if (!await operate(source, page, event)) return skipped('Could not dispatch declared event: ' + event);
    const passed = await until(async () => {
      const target = await snapshot(page, edge.targetEuId);
      const source = await snapshot(page, edge.sourceEuId);
      if (!startTarget && !target) return false;
      const targetChanged = target?.content !== startTarget?.content;
      if (edge.edgeType === 'FILTERS_VIEW') return targetChanged;
      const sourceChanged = source?.content !== startSource?.content;
      if (transition && (target?.state != null || source?.state != null)) {
        return (targetChanged && target?.state === transition.target) || (sourceChanged && source?.state === transition.target);
      }
      const focusMovedToTarget = edge.sourceEuId !== edge.targetEuId && target?.focused === true && !startTarget?.focused;
      const targetScrolledIntoView = edge.sourceEuId !== edge.targetEuId &&
        target?.intersectsViewport === true && !startTarget?.intersectsViewport;
      return targetChanged || sourceChanged || focusMovedToTarget || targetScrolledIntoView;
    }, page);
    return {
      executed: true, passed, detail: event + ' followed by a causal DOM/ARIA state readback',
      metrics: { event, ...(transition && { expectedState: transition.target }) },
    };
  } finally {
    await source.dispose();
  }
}

async function planControl(page: Page, source: Locator, step: ReplayPlanStep): Promise<Locator> {
  if (step.selector !== undefined) {
    const scoped = source.locator(step.selector);
    return await scoped.count() > 0 ? scoped : page.locator(step.selector);
  }
  const selector = step.action === 'input' ? 'input,textarea,[contenteditable]:not([contenteditable="false"])' : controlSelector;
  if (await source.evaluate((element, controls) => element.matches(controls), selector, { timeout: actionTimeout })) return source;
  const first = source.locator(selector).first();
  return await first.count() > 0 ? first : source;
}

async function performStep(page: Page, control: Locator, step: ReplayPlanStep): Promise<void> {
  const options = { timeout: actionTimeout };
  switch (step.action) {
    case 'click': return control.click(options);
    case 'hover': return control.hover(options);
    case 'input': return control.fill(step.inputValue ?? '', options);
    case 'keypress':
      await control.focus(options);
      return page.keyboard.press(step.key ?? 'Enter');
    case 'drag': {
      await control.scrollIntoViewIfNeeded(options);
      const box = await control.boundingBox(options);
      if (!box) throw new Error('Drag target is not visible');
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const { dx, dy } = step.dragDelta ?? { dx: 40, dy: 0 };
      await page.mouse.move(x, y);
      await page.mouse.down();
      try {
        await page.mouse.move(x + dx, y + dy, { steps: 6 });
      } finally {
        await page.mouse.up();
      }
    }
  }
}

async function checkStep(
  step: ReplayPlanStep, control: Locator, target: Locator,
  before: Awaited<ReturnType<typeof snapshot>>, after: Awaited<ReturnType<typeof snapshot>>,
): Promise<string | undefined> {
  const attribute = step.expectAttr;
  if (attribute !== undefined) {
    const matches = async (element: Locator) => {
      if (await element.count() !== 1) return false;
      const value = await element.getAttribute(attribute, { timeout: actionTimeout });
      return value !== null && (step.expectAttrValue === undefined || value === step.expectAttrValue);
    };
    if (!await matches(target) && !await matches(control)) return `Expected attribute ${attribute} was missing or mismatched`;
  }
  if (step.expectTextDelta === true) {
    return after && (before?.text ?? '') !== (after.text ?? '') ? undefined : 'Target EU text did not change';
  }
  if (attribute === undefined && before?.visible === after?.visible && before?.content === after?.content &&
      before?.transforms === after?.transforms) return 'Target EU visibility, content, and transform did not change';
}

async function replayPlan(page: Page, edge: CausalEdge, steps: ReplayPlanStep[]): Promise<Outcome> {
  const selectors = await page.evaluate(([sourceId, targetId]) => ({
    source: `[data-eu-id="${CSS.escape(sourceId)}"]`, target: `[data-eu-id="${CSS.escape(targetId)}"]`,
  }), [edge.sourceEuId, edge.targetEuId] as const);
  const source = page.locator(selectors.source);
  const target = page.locator(selectors.target);
  for (const [index, step] of steps.entries()) {
    let reason: string | undefined;
    try {
      const control = await planControl(page, source, step);
      const before = await snapshot(page, edge.targetEuId);
      await performStep(page, control, step);
      await waitForFrames(page, 3);
      reason = await checkStep(step, control, target, before, await snapshot(page, edge.targetEuId));
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    }
    if (reason !== undefined) return {
      executed: true, passed: false, detail: `Replay step ${index + 1} (${step.action}): ${reason}`,
      metrics: { planSteps: steps.length, stepsPassed: index, failedStep: index + 1 },
    };
  }
  return { executed: true, passed: true, detail: 'All replay plan steps passed',
    metrics: { planSteps: steps.length, stepsPassed: steps.length } };
}

export function interactionEdges(contract: EUContractGraph) {
  return contract.edges.filter((edge) => edge.replayPlan?.steps.length || replayable.has(edge.edgeType));
}

export async function replayInteraction(page: Page, edge: CausalEdge, contract: EUContractGraph): Promise<InteractionReplayResult> {
  const steps = edge.replayPlan?.steps;
  const outcome = steps?.length ? await replayPlan(page, edge, steps) : await replay(page, edge, contract);
  return { edgeId: edge.edgeId, edgeType: edge.edgeType, ...outcome };
}

export async function measureKeyboardReachability(page: Page, contract: EUContractGraph): Promise<{
  sampled: boolean; results: InteractionReplayResult[];
}> {
  const slots = contract.nodes.filter(({ rendered, templateSlot, assertions }) => rendered && (templateSlot ||
    assertions.some(({ ruleId, params }) => ruleId === 'UI-03' &&
      (params.requireKeyboardFocus === true || params.requireFocusRing === true))
  )).map(({ id }) => id);
  const candidates = await page.evaluate(({ slots, selector }) => {
    return Array.from(document.querySelectorAll<HTMLElement>(selector)).flatMap((element) => {
      if (element.tabIndex < 0 || element.matches(':disabled') || !element.checkVisibility({ checkVisibilityCSS: true })) return [];
      const scope = element.closest('[data-eu-id]');
      if (!scope) return [];
      for (let parent: Element | null = scope; parent; parent = parent.parentElement?.closest('[data-eu-id]') ?? null) {
        const id = parent.getAttribute('data-eu-id')!;
        if (slots.includes(id)) return [id];
      }
      return slots.length ? [] : [scope.getAttribute('data-eu-id')!];
    });
  }, { slots, selector: controlSelector });
  const observed = new Set<string>();
  const tabLimit = await page.locator(controlSelector).count() + 2;
  for (let i = 0; i < tabLimit && candidates.some((id) => !observed.has(id)); i++) {
    await page.keyboard.press('Tab');
    const ids = await page.evaluate(() => {
      const ids: string[] = [];
      for (let element = document.activeElement; element; element = element.parentElement) {
        const id = element.getAttribute('data-eu-id');
        if (id) ids.push(id);
      }
      return ids;
    });
    for (const id of ids) observed.add(id);
  }
  return {
    sampled: slots.length > 0 || candidates.length > 0,
    results: slots.map((euId) => ({
      edgeId: 'keyboard-focus:' + euId,
      edgeType: 'RESTORES_FOCUS',
      executed: true,
      passed: observed.has(euId),
      detail: 'Native Tab traversal to the rendered EU',
      metrics: { euId, focusReached: observed.has(euId) },
    })),
  };
}
