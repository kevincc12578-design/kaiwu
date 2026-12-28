// node scripts/v37/verify-incoming-inspection.mjs --html <offline.html> [--fixture <sample.eu3.json>] [--shots-dir <dir>]
// The source assembly supplies the expected records and field names. No backend or sign-off is needed.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { html: { type: 'string' }, fixture: { type: 'string' }, 'shots-dir': { type: 'string' } },
});
const file = values.html ?? positionals[0];
assert.ok(file && positionals.length === (values.html ? 0 : 1), 'Specify --html <offline.html>');
const html = path.resolve(file);
const shots = path.resolve(values['shots-dir'] ?? path.join(root, 'build/verification/incoming-inspection'));
const fixture = path.resolve(values.fixture ?? path.join(root, 'skills/kaiwu-workbench/assets/incoming-inspection.eu3.json'));
const doc = JSON.parse((await readFile(fixture, 'utf8')).replace(/^\uFEFF/, ''));
const { table, detail, createModal, filters, header, metrics } = doc.support;
const { rows, rowKeyField, toneField } = table;
const locked = rows.find((row) => row[table.lockedField]);
const batchIds = rows.map((row) => row[rowKeyField]);
const accounts = doc.edges
  .filter((edge) => edge.kind === 'account' && edge.binding?.type === 'metric_accounts_records')
  .map((edge) => edge.binding);
const count = rows.length;
const failures = [];
const results = { html, sha256: createHash('sha256').update(await readFile(html)).digest('hex'),
  fixture, layout: [], completed: [], failures };
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const focus = (locator) => locator.and(locator.page().locator(':focus')).waitFor({ timeout: 1800 });
const capture = (page, label) => page.screenshot({ path: path.join(shots, label + '.png'), animations: 'disabled' });
const compact = (s) => s.replace(/[\s,，]/g, '');
const batchRows = (page) => page.getByRole('row').filter({ has: page.getByRole('cell') });

async function checkMetrics(page, records) {
  const strip = page.getByRole('region').filter({ has: page.getByRole('progressbar') });
  const text = compact(await strip.innerText());
  assert.equal(metrics.length, 4);
  assert.deepEqual(accounts.map((binding) => binding.formula).sort(),
    ['blocked_count', 'count', 'sum', 'verified_ratio']);
  for (const metric of metrics) {
    const binding = accounts.find((entry) => entry.metricId === metric.id);
    assert.ok(binding, 'Missing account edge for ' + metric.id);
    const { field, formula } = binding;
    const matching = (tone) => records.filter((row) => row[field ?? toneField] === tone).length;
    let value;
    switch (formula) {
      case 'count': value = records.length; break;
      case 'sum': value = records.reduce((sum, row) => sum + row[field], 0); break;
      case 'blocked_count': value = matching('blocked'); break;
      case 'verified_ratio': {
        const passed = matching('verified');
        value = Math.round(passed / records.length * 100);
        const note = strip.locator('.kwb-metric-card[data-formula="verified_ratio"] .kwb-metric-note');
        await note.waitFor({ state: 'visible' });
        assert.equal((await note.innerText()).trim().replace(/\s+/g, ' '),
          `${passed} / ${records.length} ${filters.countUnit}`);
        break;
      }
      default: assert.fail('Unsupported account formula ' + formula);
    }
    const tile = strip.locator('.kwb-metric-card[data-formula="' + formula + '"]');
    const note = compact(await tile.innerText());
    if (formula === 'blocked_count') {
      const blocked = records.filter((row) => row[field ?? toneField] === 'blocked');
      const blockedTotal = blocked.reduce((sum, row) => sum + row.quantity, 0);
      assert.ok(note.includes('涉及' + blockedTotal + '件'), 'Blocked subtotal does not match records');
    } else if (formula === 'count') {
      const frozen = records.filter((row) => row[table.lockedField] === true);
      assert.ok(note.includes('已锁定' + frozen.length + filters.countUnit), 'Locked count does not match records');
    } else if (formula === 'sum') {
      const max = Math.max(...records.map((row) => row[field]));
      assert.ok(note.includes('单批最高' + max + metric.unit), 'Peak quantity does not match records');
      assert.equal(await tile.locator('.kwb-metric-volumes rect').count(), records.length);
      assert.equal(await tile.locator('.kwb-metric-volumes rect[data-peak="true"]').count(),
        records.filter((row) => row[field] === max).length);
    }
    const expected = compact(metric.label + value + metric.unit);
    assert.ok(text.includes(expected), 'Expected ' + expected + ', got ' + text);
  }
}

// Measure what the user sees. A scrollable table can have fully off-screen columns,
// but a partially painted word at the right edge must not pass as a readable column.
async function layout(page, label) {
  const report = await page.evaluate(({ metricLabels, prefix, totalCount, unit, batchIds, initial }) => {
    const issues = [];
    const all = (scope, selector) => Array.from(scope.querySelectorAll(selector));
    const main = document.querySelector('main');
    const search = main.querySelector('[role=search]');
    const box = (el) => el.getBoundingClientRect();
    const visible = (el) => box(el).width > 1 && box(el).height > 1 && getComputedStyle(el).visibility !== 'hidden';
    const framed = (el) => {
      const css = getComputedStyle(el);
      return ['Top', 'Bottom', 'Left', 'Right'].every((side) => parseFloat(css['border' + side + 'Width']) > 0);
    };
    const ids = all(document, '[data-eu-id]').map((el) => el.dataset.euId);
    if (!ids.length || new Set(ids).size !== ids.length) issues.push('missing or duplicate EU identities');
    if (document.documentElement.scrollWidth > innerWidth || main.scrollWidth > main.clientWidth + 1)
      issues.push('horizontal page overflow');
    const top = document.querySelector('header');
    if (Math.abs(box(top).height - 48) > 1) issues.push('unexpected header height');
    if (all(top, 'button[aria-pressed]').filter(visible).length >= 3) issues.push('persistent skin choices');
    for (let e = main; e; e = e.parentElement) {
      const grid = ['', '::before', '::after'].some((pseudo) =>
        (getComputedStyle(e, pseudo || null).backgroundImage.match(/linear-gradient\(/g) ?? []).length >= 2);
      if (grid) { issues.push('grid background'); break; }
    }
    const tiles = metricLabels.map((name) => all(main, '*').find((el) =>
      el.textContent.trim() === name && visible(el)));
    if (tiles.some((el) => !el)) issues.push('missing metric label');
    else if (tiles.every((label) => {
      for (let el = label.parentElement; el && el !== main; el = el.parentElement) {
        if (tiles.some((other) => other !== label && el.contains(other))) break;
        if (framed(el) || getComputedStyle(el).boxShadow !== 'none') return true;
      }
      return false;
    })) issues.push('separately framed metrics');
    for (let el = search; el && !el.contains(main.querySelector('table')); el = el.parentElement) {
      if (framed(el)) { issues.push('extra filter frame'); break; }
    }
    // select.innerText includes even options hidden by the browser. Count only
    // the active choice and any independent, painted count outside that choice.
    const selected = all(search, 'button[aria-pressed=true], select[aria-label="状态筛选"]').filter(visible);
    if (selected.length !== 1) issues.push('expected exactly one status control');
    const counts = all(search, '[role=status]').filter(visible);
    const selectedText = selected[0]?.selectedOptions?.[0]?.text ?? selected[0]?.innerText ?? '';
    const duplicates = counts.filter((el) => !selected[0]?.contains(el));
    if (counts.length > 1 || (selectedText.includes(String(totalCount)) &&
      duplicates.some((el) => el.innerText.replace(/\s/g, '').includes(totalCount + unit)))) {
      issues.push('duplicate count in toolbar');
    }
    const controls = [...all(search, 'input,button,select'), ...all(top, 'button')].filter(visible);
    for (const el of controls) {
      const rect = box(el);
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      if (rect.left < -1 || rect.right > innerWidth + 1 || (rect.bottom <= innerHeight && !el.contains(hit)))
        issues.push('clipped or covered control ' + (el.getAttribute('aria-label') || el.innerText));
    }
    const records = all(main, 'tr,[role=row]').filter((el) => visible(el) && el.innerText.includes(prefix));
    // Measure the identifier text, not the row box. A visible top border alone is not a readable batch.
    const firstScreenBatches = [];
    for (const row of records) {
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const id = batchIds.find((value) => node.data.includes(value));
        if (!id || !visible(node.parentElement)) continue;
        const range = document.createRange();
        const start = node.data.indexOf(id);
        range.setStart(node, start);
        range.setEnd(node, start + id.length);
        const readable = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (readable.length && readable.every((r) =>
          r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
          [r.left + 1, r.right - 1].every((x) =>
            node.parentElement.contains(document.elementFromPoint(x, (r.top + r.bottom) / 2))))) {
          firstScreenBatches.push(id);
        }
        break;
      }
    }
    if (initial && innerWidth === 320 && innerHeight === 844 && !firstScreenBatches.length)
      issues.push('no complete batch identifier visible before scrolling');
    const heights = records.map((el) => Math.round(box(el).height));
    const regular = heights.slice(2).sort((a, b) => a - b);
    if (innerWidth >= 1200 && heights[0] > regular[Math.floor(regular.length / 2)] + 2)
      issues.push('lock makes first row taller');
    const split = new Set();
    for (const cell of all(main, 'td,th,[role=cell],[role=columnheader]').filter(visible)) {
      let left = 0, right = innerWidth;
      for (let el = cell; el; el = el.parentElement) {
        if (getComputedStyle(el).overflowX !== 'visible') {
          left = Math.max(left, box(el).left);
          right = Math.min(right, box(el).right);
        }
      }
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim() || !visible(node.parentElement)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const line of range.getClientRects()) {
          if (line.right > left + 1 && line.left < right - 1 &&
              (line.left < left - 1 || line.right > right + 1)) split.add(node.textContent.trim());
        }
      }
    }
    if (split.size) issues.push('cut column text: ' + [...split].slice(0, 4).join(', '));
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const toMs = (value) => value.split(',').map((duration) =>
      parseFloat(duration) * (duration.trim().endsWith('ms') ? 1 : 1000));
    const motionMs = Math.max(0, ...all(document, 'button, input, select, .kwb-tr').filter(visible).flatMap((el) => {
      const css = getComputedStyle(el);
      return [...toMs(css.transitionDuration), ...toMs(css.animationDuration)];
    }));
    if (reducedMotion && motionMs > 0.011) issues.push('motion remains enabled: ' + motionMs + 'ms');
    return { width: innerWidth, height: innerHeight, reducedMotion, motionMs, firstScreenBatches,
      theme: document.querySelector('[data-theme]')?.dataset.theme,
      header: box(top).height, euIds: ids.length, rowHeights: heights, issues };
  }, { metricLabels: metrics.map((m) => m.label), prefix: createModal.idPrefix, totalCount: count,
    unit: filters.countUnit, batchIds, initial: label.endsWith('-default') });
  results.layout.push({ label, ...report });
  failures.push(...report.issues.map((issue) => label + ': ' + issue));
  await capture(page, label);
}

async function verifyThemes(page, width) {
  const toggle = page.getByRole('banner').getByRole('button', { name: /切换至.*色/ });
  const theme = () => page.locator('[data-theme]').first().getAttribute('data-theme');
  const initialTheme = await theme();
  const activate = () => width < 768 ? toggle.tap() : toggle.click();
  await activate();
  assert.equal(await theme(), initialTheme === 'dark' ? 'light' : 'dark');
  await layout(page, width + '-alternate');
  await activate();
  assert.equal(await theme(), initialTheme);
}

async function flows(page, width) {
  const touch = width < 768;
  const activate = (control) => touch ? control.tap() : control.click();
  const search = page.getByRole('search');
  const query = search.getByRole('searchbox');
  const sort = search.getByRole('combobox', { name: /排序/ });
  const status = search.getByRole('combobox', { name: /状态/ });
  const dialog = page.getByRole('dialog');
  const data = batchRows(page);
  const rowFor = (text) => data.filter({ hasText: text });
  const newButton = button(page.getByRole('main'), header.primaryActionLabel).first();
  const close = async (returnTo) => {
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await focus(returnTo);
  };
  const state = async (value) => {
    if (await status.isVisible()) await status.selectOption(value);
    else await activate(search.getByRole('group').getByRole('button')
      .nth(filters.filterOptions.findIndex((entry) => entry.value === value)));
  };
  const palette = button(page.getByRole('banner'), '切换配色');
  for (const [name, skin] of [['深墨冷靛', 'linear-obsidian'], ['纸墨护眼', 'daylight-ink'], ['开物宣纸', 'kaiwu-paper']]) {
    await activate(palette);
    await activate(button(page.getByRole('banner'), name));
    assert.equal(await page.locator('[data-skin]').first().getAttribute('data-skin'), skin);
  }
  await activate(palette);
  await page.keyboard.press('Escape');
  await focus(palette);
  assert.equal(await button(page.getByRole('banner'), '深墨冷靛').isVisible(), false);
  if (!touch) {
    // Chromium does not expose a native IME to Playwright. Deliver a cancellable composing
    // keydown to the focused control and check both event consumption and the focus target.
    const composing = await palette.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', {
      key: '/', code: 'Slash', isComposing: true, bubbles: true, cancelable: true,
    })));
    assert.equal(composing, true, 'Search intercepted a composing slash');
    await focus(palette);
    await page.keyboard.press('/');
    await focus(query);
    assert.equal(await query.inputValue(), '');
    await page.keyboard.press('/');
    assert.equal(await query.inputValue(), '/', 'A slash typed in a search field must remain text');
    await query.fill('');
    await palette.focus();
    const cue = search.locator('kbd.kwb-search-key');
    await cue.click();
    await focus(query);
    assert.equal(await query.inputValue(), '');
    assert.equal(await cue.isVisible(), false);
  }
  const specimen = rows.find((row) => row.materialSpec &&
    rows.filter((candidate) => candidate.materialSpec === row.materialSpec).length === 1);
  assert.ok(specimen, 'The fixture must include a distinct material specification');
  const specimenRow = rowFor(specimen[rowKeyField]);
  const secondary = specimenRow.locator('.kwb-ledger-cell-secondary').filter({ hasText: specimen.materialSpec });
  await secondary.waitFor({ state: 'visible' });
  assert.equal((await secondary.innerText()).trim(), specimen.materialSpec);
  await query.fill(specimen.materialSpec);
  assert.equal(await data.count(), 1);
  assert.equal(await specimenRow.count(), 1, 'Searching the specification selected the wrong batch');
  const date = specimenRow.locator('.kwb-ledger-cell-secondary').filter({ hasText: specimen.arrivedAt });
  assert.equal((await date.innerText()).trim(), specimen.arrivedAt);
  await query.fill(specimen.arrivedAt);
  assert.equal(await data.count(), rows.filter((row) => row.arrivedAt === specimen.arrivedAt).length);
  assert.equal(await specimenRow.count(), 1);
  await query.fill('');
  assert.equal(await data.count(), count);
  await state('blocked');
  assert.equal(await data.count(), rows.filter((row) => row[toneField] === 'blocked').length);
  await state(filters.allFilterValue);
  for (const order of ['asc', 'desc']) {
    await sort.selectOption('quantity:' + order);
    const sorted = [...rows].sort((a, b) => order === 'asc' ? a.quantity - b.quantity : b.quantity - a.quantity);
    assert.deepEqual((await data.allInnerTexts()).map((text) => batchIds.find((id) => text.includes(id))),
      sorted.map((row) => row[rowKeyField]));
  }
  if (!touch) {
    const column = page.getByRole('columnheader', { name: table.columns.find((col) => col.key === rowKeyField).header });
    await activate(column.getByRole('button'));
    assert.equal(await column.getAttribute('aria-sort'), 'ascending');
    assert.equal(await sort.inputValue(), rowKeyField + ':asc');
    await activate(column.getByRole('button'));
    assert.equal(await sort.inputValue(), rowKeyField + ':desc');
  }
  await sort.selectOption(rowKeyField + ':asc');
  assert.ok((await data.first().innerText()).includes([...batchIds].sort()[0]));
  await sort.selectOption('quantity:desc');
  if (!touch) {
    const quantityHeader = table.columns.find((col) => col.key === 'quantity').header;
    assert.equal(await page.getByRole('columnheader', { name: quantityHeader }).getAttribute('aria-sort'), 'descending');
  }
  await query.fill(locked[rowKeyField]);
  assert.equal(await data.count(), 1);
  const match = touch
    ? await status.evaluate((input) => input.selectedOptions[0].text)
    : await search.getByRole('button', { pressed: true }).innerText();
  assert.ok(compact(match).includes('1/' + count), 'Missing result/total scope: ' + match);
  const record = rowFor(locked[rowKeyField]);
  if (touch) await record.getByRole('cell').filter({ hasText: locked[rowKeyField] }).tap();
  else await record.press('Enter');
  await dialog.waitFor();
  assert.ok((await dialog.innerText()).includes(locked.lockRationale));
  if (!touch) {
    const dismiss = dialog.getByRole('button', { name: '关闭详情抽屉' });
    await dismiss.focus();
    await page.keyboard.press('/');
    await focus(dismiss);
  }
  for (const action of detail.statusActions.filter((item) => item.blockedWhenLocked))
    assert.ok(await button(dialog, action.label).isDisabled(), 'Locked status writable: ' + action.id);
  // A Chrome tap highlight briefly paints the old row over the open drawer.
  // Wait for the browser effect only for this screenshot, never to decide pass/fail.
  if (touch) await page.waitForTimeout(350);
  await capture(page, width + '-locked');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await dialog.locator(':focus').count(), 'Focus left the dialog');
  await close(record);
  assert.equal(await query.inputValue(), locked[rowKeyField]);
  await query.fill('missing-999-qa');
  assert.equal(await data.count(), 0);
  assert.equal(await query.inputValue(), 'missing-999-qa');
  const empty = page.getByRole('status').filter({ has: page.getByRole('heading') });
  assert.equal(await empty.getByRole('button').count(), 1);
  assert.equal(await button(page.getByRole('main'), header.primaryActionLabel).count(), 1);
  await activate(button(empty, doc.support.emptyState.actionLabel));
  assert.equal(await data.count(), count);
  assert.equal(await query.inputValue(), '');
  await focus(query);
  results.completed.push(width + ': theme, skins, filters, sort, locked item, no results and reset');

  await activate(newButton);
  const cancel = button(dialog, createModal.cancelLabel);
  if (!touch) {
    await cancel.focus();
    await page.keyboard.press('/');
    await focus(cancel);
  }
  await activate(cancel);
  await focus(newButton);
  await activate(newButton);
  const textField = (key) => dialog.getByRole('textbox', {
    name: createModal.fields.find((field) => field.key === key).label, exact: true,
  });
  const material = '批次联测零件';
  const draft = { material, supplier: '试验供应商', inspector: '值班员' };
  if (!touch) {
    const input = textField('material');
    await input.fill('试验');
    await input.press('End');
    await page.keyboard.press('/');
    await focus(input);
    assert.equal(await input.inputValue(), '试验/');
  }
  for (const [field, value] of Object.entries(draft)) await textField(field).fill(value);
  const quantity = dialog.getByRole('spinbutton');
  const submit = button(dialog, createModal.confirmLabel);
  for (const invalid of ['', '-1', '0', '1.5']) {
    await quantity.fill(invalid);
    await activate(submit);
    await focus(quantity);
    assert.equal(await quantity.getAttribute('aria-invalid'), 'true');
    assert.ok((await dialog.getByRole('alert').first().innerText()).trim());
    assert.equal(await quantity.inputValue(), invalid);
    for (const [field, value] of Object.entries(draft)) assert.equal(await textField(field).inputValue(), value);
  }
  await capture(page, width + '-invalid');
  await quantity.fill('321');
  await activate(submit);
  await focus(newButton);
  await data.nth(count).waitFor();
  assert.equal(await data.count(), count + 1);
  const added = { ...createModal.defaultRecordValues, ...draft, quantity: 321 };
  await checkMetrics(page, [...rows, added]);
  const created = rowFor(material);
  assert.ok(compact(await created.innerText()).includes('321件'));
  const approve = detail.statusActions.find((action) => action.targetTone === 'verified');
  await query.fill(material);
  assert.equal(await data.count(), 1);
  const openNew = () => touch ? created.getByRole('cell').filter({ hasText: material }).tap() : created.press('Enter');
  await openNew();
  assert.ok((await dialog.innerText()).includes(draft.supplier));
  assert.ok(compact(await dialog.innerText()).includes('321件'));
  assert.ok((await dialog.innerText()).includes(createModal.defaultRecordValues.statusLabel));
  await close(created);
  await openNew();
  assert.ok((await dialog.innerText()).includes(createModal.defaultRecordValues.statusLabel));
  const block = detail.statusActions.find((action) => action.targetTone === 'blocked');
  await activate(button(dialog, block.label));
  assert.ok(await button(dialog, block.label).isDisabled());
  await close(created);
  assert.ok((await created.innerText()).includes(block.targetStatus));
  await checkMetrics(page, [...rows, { ...added, [toneField]: block.targetTone, [table.statusField]: block.targetStatus }]);
  await openNew();
  await activate(button(dialog, approve.label));
  assert.ok(await button(dialog, approve.label).isDisabled());
  await close(created);
  assert.ok((await created.innerText()).includes(approve.targetStatus));
  await checkMetrics(page, [...rows, { ...added, [toneField]: approve.targetTone, [table.statusField]: approve.targetStatus }]);
  await capture(page, width + '-approved');
  await page.reload();
  await data.nth(count - 1).waitFor();
  assert.equal(await data.count(), count);
  assert.equal(await created.count(), 0);
  await checkMetrics(page, rows);
  results.completed.push(width + ': invalid quantity, draft retention, +321, cancel, block, approve, KPI updates and reload');
}

await mkdir(shots, { recursive: true });
const executablePath = process.env.KAIWU_CHROME_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
try {
  for (const [width, height] of [[1440, 900], [1280, 900], [1024, 768], [768, 1024], [390, 844], [320, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 768,
      reducedMotion: width < 768 ? 'reduce' : 'no-preference', offline: true });
    page.setDefaultNavigationTimeout(30_000);
    page.setDefaultTimeout(8000);
    page.on('pageerror', (error) => failures.push(width + ': ' + error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') failures.push(width + ': ' + message.text());
    });
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) failures.push(width + ': offline request ' + new URL(request.url()).origin);
    });
    try {
      await page.goto(pathToFileURL(html).href);
      await page.getByRole('heading', { level: 1, name: header.title, exact: true }).waitFor();
      await page.evaluate(() => document.fonts.ready);
      await layout(page, width + '-default');
      assert.equal(results.layout.at(-1).reducedMotion, width < 768);
      await verifyThemes(page, width);
      assert.equal(await batchRows(page).count(), count);
      await checkMetrics(page, rows);
      if (width === 1440 || width === 390) await flows(page, width);
    } catch (error) {
      failures.push(width + ': ' + error.stack);
      await capture(page, width + '-failure').catch(() => {});
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await writeFile(path.join(shots, 'results.json'), JSON.stringify(results, null, 2));
}
for (const completed of results.completed) console.log('[PASS]', completed);
for (const failure of failures) console.error('[FAIL]', failure);
if (failures.length) process.exitCode = 1;
else console.log('PASS incoming inspection', results.sha256);
