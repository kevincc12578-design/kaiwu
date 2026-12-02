import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries } from '../apps/workbench/server/v34-templates.js';
import { assertTemplateAgnostic } from './template-agnostic.js';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const serverDir = path.join(repoRoot, 'apps', 'workbench', 'server');

async function checkManifest() {
  const entries = loadTemplateManifestEntries();
  const directories = (await readdir(DEFAULT_TEMPLATE_ROOT, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  assert.deepEqual(entries.map((entry) => entry.projectId).sort(), directories, 'Template directories and manifest entries differ');
  assert.equal(entries.filter(({ tier }) => tier === 'chief_flagship').length, 1);
  assert.equal(entries[0]?.tier, 'chief_flagship');
  for (const [index, entry] of entries.entries()) {
    assert.equal(entry.sortOrder, index + 1, `Invalid sort order for ${entry.projectId}`);
    for (const basename of ['contract.json', 'template.html']) {
      assert.ok((await stat(path.join(DEFAULT_TEMPLATE_ROOT, entry.projectId, basename))).isFile(), `${entry.projectId}/${basename}`);
    }
  }
  console.log(`[PASS] Template manifest and ${directories.length} directories match`);
}

async function checkRegistryConsumers() {
  const disallowed = /\b(?:FLAGSHIP_ORDER|ORIGINAL_FLAGSHIP_IDS|CLASSIC_FLAGSHIP_IDS)\b/;
  const consumers = [
    'apps/workbench/server/real-backend.ts',
    'apps/workbench/server/dual-project-runner.ts',
    'apps/workbench/src/components/TopBar.tsx',
  ];
  const invalid = [];
  for (const file of consumers) {
    if (disallowed.test(await readFile(path.join(repoRoot, file), 'utf8'))) invalid.push(file);
  }
  assert.deepEqual(invalid, [], 'Registry consumers contain hard-coded flagship groups or ordering');
  console.log('[PASS] Backend and TopBar consume the single template registry');
}

async function checkModuleSizes() {
  const previewModules = (await readdir(path.join(serverDir, 'preview'))).filter((file) => file.endsWith('.ts'));
  for (const module of ['token-css', 'shell-renderer', 'spatial-renderer', 'bridge-injector']) {
    assert.ok(previewModules.includes(`${module}.ts`), `Preview module missing: ${module}`);
  }
  const modules = [
    ...previewModules.map((file) => ({ file: `preview/${file}`, limit: 550 })),
    { file: 'preview-renderer.ts', limit: 150 },
    { file: 'index.ts', limit: 550 },
    { file: 'real-backend.ts', limit: 550 },
    { file: 'dual-project-runner.ts', limit: 550 },
    { file: 'template-store.ts', limit: 550 },
    { file: 'v34-templates.ts', limit: 550 },
  ];
  for (const { file, limit } of modules) {
    const source = await readFile(path.join(serverDir, file), 'utf8');
    const lines = source.replace(/\r?\n$/, '').split(/\r?\n/).length;
    assert.ok(lines <= limit, `${file} has ${lines} lines (maximum ${limit})`);
    console.log(`[PASS] ${file} ${lines}/${limit} lines`);
  }
}

async function checkCompilerTemplateAgnostic() {
  await assertTemplateAgnostic(repoRoot, ['packages/compiler/src'], /\b(?:veltrix|talmo|VELTRIX_REGISTRY_ID|WEBGL_REGISTRY_IDS)\b/i);
  console.log('[PASS] Compiler uses template-neutral registry metadata');
}

async function checkEnginesTemplateAgnostic() {
  await assertTemplateAgnostic(repoRoot, ['packages/theme-engine/src', 'packages/layout-engine/src'], /\b(?:veltrix|talmo)\b|--(?:vx|tm)-/i);
  console.log('[PASS] Theme and layout engines contain no template identifiers');
}

for (const check of [
  checkManifest, checkRegistryConsumers, checkModuleSizes, checkCompilerTemplateAgnostic, checkEnginesTemplateAgnostic,
]) {
  try {
    await check();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
