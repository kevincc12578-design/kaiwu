/** Update just the current example. Both the original and the previous comparison stay frozen. */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildEuAssemblySingleFileHtml } from '../../packages/compiler/src/eu-assembly.js';
import { writeAtomicFile } from '../atomic-file.js';

const { values } = parseArgs({ options: { check: { type: 'boolean' } } });
const page = fileURLToPath(new URL('../../docs/design/开物前端基础设计规范.html', import.meta.url));
const asset = new URL('../../skills/kaiwu-workbench/assets/incoming-inspection.eu3.json', import.meta.url);
const [source, doc] = await Promise.all([readFile(page, 'utf8'), readFile(asset, 'utf8')]);
const { html, artifactHash } = await buildEuAssemblySingleFileHtml(JSON.parse(doc));
const pattern = /(<script type="application\/octet-stream" id="data-lean">)([A-Za-z0-9+/=]+)(<\/script>)/g;
const matches = [...source.matchAll(pattern)];
if (matches.length !== 1) throw new Error('预期设计规范中只有一份当前质检样例。');
const encoded = Buffer.from(html, 'utf8').toString('base64');
if (matches[0]![2] !== encoded) {
  if (values.check) throw new Error('规范中的示例与当前组件不一致，请运行 pnpm sync:design-example 并在规范中复测。');
  writeAtomicFile(page, source.replace(pattern, (_, start, _data, end) => start + encoded + end));
  console.log('[updated]', page);
}
console.log('[PASS] incoming-inspection', artifactHash);
