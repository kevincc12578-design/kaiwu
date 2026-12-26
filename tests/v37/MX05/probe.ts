import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { resolveLocalChromiumPath } from '../../../packages/verifier/src/chromium.js';
import { compileMotionStudio37 } from '../../../packages/compiler/src/v37-motion/studio.js';

const run = process.argv[2]!;
const artifact = join(run, 'studio37/index.html');
const source = await readFile('demos/motion-craft-studio/index.html', 'utf8');
assert.equal(await readFile(artifact, 'utf8'), compileMotionStudio37(source), 'stale build');
const browser = await chromium.launch({ executablePath: resolveLocalChromiumPath() });
try {
  const p = await browser.newPage({ hasTouch: true, viewport: { width: 1440, height: 1000 } });
  await p.route(/^https?:/, r => r.abort());
  const errors: string[] = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(pathToFileURL(artifact).href);
  const card = p.locator('[data-eu-id=eu_demo_checkout]');
  const tabs = card.getByRole('tab');
  const slider = card.locator('[role=tablist] > span');
  await card.scrollIntoViewIfNeeded();
  await card.evaluate(el => {
    const events: unknown[] = [];
    Object.assign(window, { events });
    for (const type of ['focusin','focusout','pointerdown','pointermove','pointerup','pointercancel','keydown','keyup','click']) {
      el.addEventListener(type, e => events.push([performance.now(), type, (e.target as HTMLElement).textContent,
        e.isTrusted, (e as KeyboardEvent).key]), true);
    }
  });
  const selected = async (index: number) => {
    assert.equal(await tabs.nth(index).getAttribute('aria-selected'), 'true');
    assert.ok(await tabs.nth(index).evaluate(e => e === document.activeElement));
  };
  await tabs.first().press('Enter');
  await selected(0);
  // Pause the actual browser effect at 48ms, then inspect the new effect
  // without importing the production spring evaluator.
  const curve = await slider.evaluate(async el => {
    const a = el.getAnimations()[0]!;
    a.pause();
    await a.ready;
    a.currentTime = 48;
    return (a.effect as KeyframeEffect).getKeyframes().map(k => parseFloat(String(k.transform).split('(')[1]!));
  });
  await tabs.last().press('Enter');
  await selected(1);
  const reversed = await slider.evaluate(el => {
    const effects = el.getAnimations();
    if (effects.length !== 1) throw Error('conflicting writers');
    return (effects[0]!.effect as KeyframeEffect).getKeyframes().map(k => parseFloat(String(k.transform).split('(')[1]!));
  });
  assert.ok(Math.abs(curve[12]! - reversed[0]!) < 0.001);
  const incoming = (curve[13]! - curve[11]!) / 2;
  const outgoing = (-3 * reversed[0]! + 4 * reversed[1]! - reversed[2]!) / 2;
  assert.ok(incoming < -1 && Math.abs(incoming - outgoing) < 0.08);
  assert.equal(reversed.at(-1), 100);
  await p.keyboard.down('Tab');
  await p.keyboard.up('Tab');
  assert.equal(await card.evaluate(el => document.activeElement === el.querySelector('button:not([role])')), true);
  await tabs.first().focus();
  await p.keyboard.down('Enter');
  await p.keyboard.down('Enter');
  await p.keyboard.up('Enter');
  await p.waitForTimeout(700);
  await selected(0);
  const amount = await card.evaluate(el => [...el.querySelectorAll('span')].filter(s =>
    s.style.gridArea && getComputedStyle(s).display !== 'none' && getComputedStyle(s).opacity === '1'
  ).map(s => s.textContent));
  assert.deepEqual(amount, ['$250.00']);
  assert.equal(await slider.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41), 0);
  const box = (await tabs.first().boundingBox())!;
  await p.mouse.move(box.x + 15, box.y + 12);
  await p.mouse.down();
  await p.mouse.move(box.x + 35, box.y + 12);
  await p.keyboard.press('Escape');
  await p.mouse.move(box.x - 35, box.y);
  await p.mouse.up();
  await p.mouse.wheel(0, 100);
  await p.waitForTimeout(700);
  await selected(0);
  assert.equal(await card.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  const touch = await p.context().newCDPSession(p);
  const other = (await tabs.last().boundingBox())!;
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: other.x + 20, y: other.y + 10 }] });
  await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await p.waitForTimeout(600);
  await selected(0);
  assert.equal(await tabs.last().evaluate(el => getComputedStyle(el).scale), '1');
  await tabs.last().press('Enter');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.waitForTimeout(100);
  assert.equal(await card.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
  await selected(1);
  const events = await p.evaluate(() => (window as unknown as { events: unknown[][] }).events);
  assert.ok(events.some(e => e[1] === 'pointercancel' && e[3]));
  assert.equal(events.filter(e => e[1] === 'click').length, 4);
  assert.deepEqual(errors, []);
  await writeFile(join(run, 'interrupt.json'), JSON.stringify({ events, curve, reversed, incoming, outgoing, amount, errors }));
  console.log({ incoming, outgoing, amount, events: events.length, errors });
} finally {
  await browser.close();
}
