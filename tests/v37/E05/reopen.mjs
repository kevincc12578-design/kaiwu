// Browser readback of real batch files. No provider or project transport.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.env.E05_OUTPUT;
const rows = JSON.parse(await readFile(join(dir, 'last.json'), 'utf8'));
assert.equal(rows.length, 60);
const browser = await chromium.launch({ channel:'chrome', headless:true });
try {
  const page = await browser.newPage({ offline:true });
  for (const {line, size} of rows) {
    await page.setViewportSize({width:size.width, height:size.height});
    await page.goto(pathToFileURL(join(dir, `${line}-${size.id}.svg`)).href);
    const result = await page.evaluate(async () => {
      const svg = document.documentElement;
      for (const element of svg.querySelectorAll('image')) {
        const image = new Image();
        image.src = element.getAttribute('href');
        await image.decode();
      }
      return [...svg.querySelectorAll('text')].map(t => {
        const b = t.getBoundingClientRect();
        if (b.x < 0 || b.y < 0 || b.right > innerWidth || b.bottom > innerHeight || !b.width)
          throw Error(t.id);
        return t.textContent;
      });
    });
    const n = line - 1;
    assert.deepEqual(result, [`样品 & ${n}`, `KW-${String(n).padStart(3,'0')}`, `${n} mm`,
      '2026-12-13', `P${String(n).padStart(2,'0')}`]);
    if (line === 8) await page.screenshot({path:join(dir, `reopened-${size.id}.png`)});
  }
  console.log('Chrome offline: 60 SVG reopened, 300 text fields checked');
} finally {
  await browser.close();
}