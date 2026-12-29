// Run against a local workbench only. All visibility checks use fresh, disposable browser storage.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const origin = process.argv[2] || 'http://127.0.0.1:4360';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw new Error('Expected a loopback workbench origin.');
const evidence = path.resolve(process.argv[3] ?? 'build/works-qa');
await mkdir(evidence, { recursive: true });
const ids = ['mo-crm-dashboard', 'financial-strength-dashboard', 'glassmorphic-studio-menu'];
const firstTemplate = 'v34-defined-aurora';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
page.setDefaultTimeout(9000);
const errors = [];
const tests = [];
page.on('pageerror', e => errors.push(e.message));
page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url().split('?')[0]]); });
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 180)); });
const pass = name => { tests.push(name); console.log('PASS', name); };
const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
const card = id => page.locator('.kw-work-card[data-project="' + id + '"]');
const search = page.getByRole('searchbox', { name: '搜索整页作品' });
const shelf = origin + '/?library=works';
const picker = page.locator('#kw-project-picker');
const stage = page.locator('.kw-work-frame iframe');
const sha = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
async function shot(id) {
  await page.screenshot({ path: path.join(evidence, id + '.jpg'), quality: 90, animations: 'disabled' });
}
async function layout(w, h) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(170);
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll('body, .kw-topbar, .kw-works, .kw-works-head, .kw-works-filters, .kw-work-viewport[data-size=fit]')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.clientWidth, el.scrollWidth]));
  assert.deepEqual(overflow, [], 'Unexpected horizontal overflow at ' + w + ': ' + JSON.stringify(overflow));
}
async function ready(count) {
  await page.waitForFunction(n => document.querySelectorAll('.kw-work-card:enabled').length === n, count);
}
// Chrome's frame-coordinate hit testing in automation can ignore a parent CSS scale.
// Send a real pointer event at the painted centre and verify its effect inside the frame.
async function clickInWork(target) {
  await target.waitFor({ state: 'visible' });
  await target.evaluate(async el => {
    const pending = [];
    for (let current = el; current; current = current.parentElement) {
      for (const anim of current.getAnimations()) {
        if (anim.effect?.getComputedTiming().endTime < 1800) pending.push(anim.finished.catch(() => {}));
      }
    }
    await Promise.all(pending);
  });
  const [view, point] = await Promise.all([
    stage.evaluate(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, scale: r.width / el.offsetWidth }; }),
    target.evaluate(el => {
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      return { x, y, visible: el.contains(document.elementFromPoint(x, y)) };
    }),
  ]);
  assert(point.visible, 'The target is obscured within the work');
  await page.mouse.click(view.x + point.x * view.scale, view.y + point.y * view.scale);
}
async function checkFrame(id) {
  await page.locator('.kw-work-frame iframe[src*="/preview/' + id + '?"]').waitFor();
  assert.equal(await picker.inputValue(), id);
  assert.equal(new URL(page.url()).searchParams.get('projectId'), id);
  assert(!new URL(page.url()).searchParams.has('library'));
  assert(!String(await stage.getAttribute('sandbox')).includes('allow-same-origin'));
  assert.equal(await page.locator('[data-testid="kw-policy-select"], .kw-axis-trigger, .kw-pane-right').count(), 0);
  const frame = page.frameLocator('.kw-work-frame iframe');
  await frame.locator('body').evaluate(async body => {
    const doc = body.ownerDocument;
    if (doc.readyState !== 'complete') await new Promise(done => window.addEventListener('load', done, { once: true }));
    await doc.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await page.waitForTimeout(300);
  if (id === ids[0]) {
    await clickInWork(frame.locator('[data-tab="sales"]'));
    await frame.locator('[data-tab="sales"][aria-selected="true"]').waitFor();
    await clickInWork(frame.locator('#railQuickAddBtn'));
    await frame.locator('#newDealForm').waitFor();
    await clickInWork(frame.locator('#dealCloseBtn'));
    await frame.locator('#dealBackdrop[aria-hidden="true"]').waitFor({ state: 'attached' });
  } else if (id === ids[1]) {
    await clickInWork(frame.locator('[data-period="6m"]'));
    await frame.locator('[data-period="6m"][aria-selected="true"]').waitFor();
    await clickInWork(frame.locator('#addCardBtn'));
    await frame.locator('#addCardForm').waitFor();
    await clickInWork(frame.locator('#modalCloseBtn'));
  } else {
    await clickInWork(frame.locator('#navProjectsBtn'));
    await frame.locator('#navProjectsBtn[data-popover-open="true"]').waitFor();
    await clickInWork(frame.locator('#navProjectsBtn'));
    await clickInWork(frame.locator('#focusModeToggle'));
    await frame.locator('#focusModeToggle[aria-checked="true"]').waitFor();
  }
  const pending = page.waitForEvent('download');
  await button('下载 HTML').click();
  const download = await pending;
  assert.equal(download.suggestedFilename(), id + '.html');
  const saved = await readFile(await download.path());
  const raw = (await readFile(path.join('demos', id, 'index.html'), 'utf8')).replaceAll('\r\n', '\n');
  assert.equal(sha(saved), sha(raw));
  await button('原尺寸').click();
  await page.locator('.kw-work-viewport[data-size="actual"]').waitFor();
  assert.equal(await stage.evaluate(el => el.getBoundingClientRect().width), 1440);
  await button('适应窗口').click();
  await page.locator('.kw-work-viewport[data-size="fit"]').waitFor();
  await page.waitForTimeout(450);
  await shot(id);
  pass(id + ' interaction, original download, 1:1 and fit');
}
try {
  await page.goto(shelf);
  await ready(34);
  assert.deepEqual(await page.locator('.kw-work-card').evaluateAll(all => all.slice(0, 3).map(el => el.dataset.project)), ids);
  for (const image of await page.locator('.kw-work-cover img').all()) {
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(el => el.decode());
  }
  assert.equal(await page.locator('.kw-work-cover img').count(), 34);
  await page.locator('.kw-works').evaluate(el => { el.scrollTop = 0; });
  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]]) {
    await layout(w, h);
    await shot('shelf-' + w);
  }
  await button('切换工作台主题').click();
  await shot('shelf-dark');
  await button('切换工作台主题').click();
  await button(/^HTML 原作/).click();
  await ready(3);
  await search.fill('MoCRM');
  await ready(1);
  assert(await card(ids[0]).isVisible());
  await search.fill('金融');
  await ready(1);
  assert(await card(ids[1]).isVisible());
  await search.fill('毛玻璃');
  await ready(1);
  assert(await card(ids[2]).isVisible());
  await search.clear();
  await button(/^工作台模板/).click();
  await ready(31);
  await button(/^全部/).click();
  await ready(34);
  pass('34 decoded covers, shelf layouts, themes and search filters');
  await search.fill('no-match-9917');
  await page.getByText('没有匹配的作品', { exact: true }).waitFor();
  await button('清除搜索').click();
  await ready(34);
  await button(/^已移出/).click();
  await page.getByText('还没有移出的作品', { exact: true }).waitFor();
  await button(/^全部/).click();
  await button('整理').focus();
  await page.keyboard.press('Enter');
  await card(ids[0]).focus();
  await page.keyboard.press('Space');
  assert.equal(await card(ids[0]).getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Escape');
  await button('整理').waitFor();
  await ready(34);
  pass('empty search, empty archive, keyboard selection and Escape');
  await button('整理').click();
  await card(ids[2]).click();
  await button('取消').click();
  await ready(34);
  await button('整理').click();
  await button(/^HTML 原作/).click();
  await card(ids[2]).click();
  await button(/^工作台模板/).click();
  await card(firstTemplate).click();
  await button(/^全部/).click();
  assert.equal(await page.locator('.kw-work-card[aria-pressed=true]').count(), 2);
  await shot('organize');
  await button(/^移出所选并保存/).click();
  await ready(32);
  await page.reload();
  await ready(32);
  await card(ids[0]).click();
  await stage.waitFor();
  assert.equal(await picker.locator('option').count(), 32);
  await button('整页作品库').click();
  await button(/^已移出/).click();
  await ready(2);
  await card(ids[2]).click();
  await card(firstTemplate).click();
  await button(/^重新加入并保存/).click();
  await page.reload();
  await ready(34);
  pass('cancel, remove 2, save, reload, picker sync, restore 2, reload');
  await card(ids[0]).click();
  await checkFrame(ids[0]);
  assert.equal(await picker.locator('optgroup[label="整页作品"] option').count(), 3);
  await picker.selectOption(ids[1]);
  await checkFrame(ids[1]);
  await picker.selectOption(ids[2]);
  await checkFrame(ids[2]);
  await layout(390, 844);
  await shot('original-mobile');
  await button('原尺寸').click();
  const pan = await page.locator('.kw-work-viewport').evaluate(el => { el.scrollLeft = 260; return el.scrollLeft; });
  assert(pan > 0);
  await button('适应窗口').click();
  await layout(1440, 900);
  await button('整页作品库').click();
  await button('返回活体组件').click();
  await page.locator('.kw-pane-left').getByRole('button', { name: /整页作品/ }).click();
  await card(firstTemplate).click();
  await page.locator('.kw-pane-left').waitFor();
  await page.locator('.kw-pane-right').waitFor();
  await page.locator('[data-testid="kw-policy-select"]').waitFor();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('iframe')).some(f => f.src.includes('/preview/v34-defined-aurora')));
  assert.equal(await picker.inputValue(), firstTemplate);
  for (const w of [390, 768, 1361, 1440]) await layout(w, 900);
  await shot('template');
  pass('mobile pan, component navigation, legacy template and inspector');
  for (const id of ids) {
    const html = await readFile(path.join('demos', id, 'index.html'), 'utf8');
    await page.goto(origin + '/?projectId=' + id + '&contentDigest=' + encodeURIComponent(sha(html.replaceAll('\r\n', '\n'))));
    await stage.waitFor();
    assert.equal(await picker.inputValue(), id);
  }
  await page.goto(origin + '/?projectId=' + ids[0] + '&contentDigest=wrong');
  await page.getByText('作品与登记版本不一致', { exact: false }).first().waitFor();
  assert.equal(await stage.count(), 0);
  pass('checked direct links and mismatched version refusal');

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  mobile.setDefaultTimeout(9000);
  mobile.on('pageerror', e => errors.push(e.message));
  await mobile.goto(shelf);
  await mobile.getByRole('button', { name: '整理', exact: true }).tap();
  await mobile.locator('.kw-work-card').first().tap();
  await mobile.locator('.kw-work-card').last().tap();
  const commit = mobile.getByRole('button', { name: /^移出所选并保存/ });
  assert((await commit.boundingBox()).y < 140);
  // Simulate blocked browser storage in this disposable context. Keep both choices on failure.
  await mobile.evaluate(() => {
    const initial = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (key === 'kaiwu.workbench.hiddenWorks.v1') throw new DOMException('Quota', 'QuotaExceededError');
      return initial.call(this, key, value);
    };
  });
  await commit.tap();
  const alert = mobile.getByRole('alert').filter({ hasText: '当前浏览器无法保存' });
  await alert.waitFor();
  const message = await alert.boundingBox();
  assert(message.y > 0 && message.y + message.height < 844, 'Error is out of view');
  assert.equal(await mobile.locator('.kw-work-card[aria-pressed=true]').count(), 2);
  await mobile.getByRole('button', { name: '取消', exact: true }).tap();
  await mobile.reload();
  await mobile.waitForFunction(() => document.querySelectorAll('.kw-work-card:enabled').length === 34);
  await mobile.getByRole('button', { name: /^HTML 原作/ }).tap();
  await mobile.locator('.kw-work-card').first().tap();
  await mobile.locator('.kw-work-frame iframe').waitFor();
  await mobile.getByRole('button', { name: '原尺寸', exact: true }).tap();
  await mobile.locator('.kw-work-viewport[data-size=actual]').waitFor();
  await mobile.getByRole('button', { name: '整页作品库', exact: true }).tap();
  await mobile.waitForFunction(() => document.querySelectorAll('.kw-work-card:enabled').length === 34);
  await mobile.close();
  pass('touch, reduced motion, sticky actions and recoverable storage failure');
  assert.deepEqual(errors, []);
} catch (error) {
  console.error(String(error).slice(0, 950), errors);
  await shot('failure');
  process.exitCode = 1;
} finally {
  await writeFile(path.join(evidence, 'result.json'), JSON.stringify({ tests, errors, ok: !process.exitCode }, null, 2));
  await browser.close();
}
