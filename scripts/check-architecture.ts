import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries } from '../apps/workbench/server/v34-templates.js';
import { findRawEuDisplayNameViolations, type EUContractGraph, type EUContractNode } from '../packages/core-contracts/src/index.js';
import { WHOLE_WORKS, readWholeWork } from '../packages/registry/src/whole-works.js';
import { auditFlagshipSemantics } from './audit-flagship-semantics.js';
import { checkVersionConsistency } from './bump-version.js';
import { runAllUiuxGuards } from './check-uiux-guards.mjs';
import { expectedMcpToolNames } from './mcp-tool-contract.js';
import { assertTemplateAgnostic, compilerTemplateIdentifiers, engineTemplateIdentifiers } from './template-agnostic.js';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const serverDir = path.join(repoRoot, 'apps', 'workbench', 'server');
const readRepoText = (...segments: string[]) => readFile(path.join(repoRoot, ...segments), 'utf8');
const readTemplateContract = async (projectId: string) =>
  JSON.parse(await readFile(path.join(DEFAULT_TEMPLATE_ROOT, projectId, 'contract.json'), 'utf8')) as Pick<
    EUContractGraph,
    'rootId' | 'nodes'
  >;

async function checkManifest() {
  const entries = loadTemplateManifestEntries();
  const directories = (await readdir(DEFAULT_TEMPLATE_ROOT, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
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
  const ids = new Set(directories);
  for (const work of WHOLE_WORKS) {
    assert(!ids.has(work.projectId), 'Duplicate work ID: ' + work.projectId);
    ids.add(work.projectId);
    readWholeWork(work);
  }
  for (const id of ids) {
    const file = path.join(repoRoot, 'apps', 'workbench', 'public', 'works', id + '.jpg');
    assert.ok((await stat(file)).isFile(), 'Missing work cover: ' + id);
  }
  console.log(`[PASS] ${WHOLE_WORKS.length} verified HTML originals, ${ids.size} work covers`);
}

async function checkTemplateEuLevels() {
  const entries = loadTemplateManifestEntries();
  const violations: string[] = [];
  for (const { projectId } of entries) {
    const report = (id: string, detail: string) => violations.push(`${projectId}/${id}: ${detail}`);
    try {
      // Inspect the persisted tree independently of EUContractGraphSchema.
      const graph = await readTemplateContract(projectId);
      const nodes = new Map<string, EUContractNode>();
      for (const node of graph.nodes) {
        if (nodes.has(node.id)) report(node.id, 'duplicate EU identifier');
        nodes.set(node.id, node);
      }

      const visited = new Set<string>();
      const pending: Array<{ id: string; depth: number; parentId: string | null }> = [
        { id: graph.rootId, depth: 0, parentId: null },
      ];
      while (pending.length > 0) {
        const { id, depth, parentId } = pending.pop()!;
        const node = nodes.get(id);
        if (!node) {
          report(id, parentId === null ? 'missing root EU' : `missing child of ${parentId}`);
          continue;
        }
        if (visited.has(id)) {
          report(id, `cycle or repeated child reference from ${parentId}`);
          continue;
        }
        visited.add(id);
        if (node.parentId !== parentId) report(id, `parentId is ${node.parentId}, expected ${parentId}`);
        if (depth > 5) report(id, `depth ${depth} exceeds L5 (actual level ${node.level})`);
        else if (node.level !== `L${depth}`) report(id, `level ${node.level}, expected L${depth}`);
        for (const childId of node.childrenIds) pending.push({ id: childId, depth: depth + 1, parentId: id });
      }
      for (const id of nodes.keys()) {
        if (!visited.has(id)) report(id, `unreachable from root ${graph.rootId}`);
      }
    } catch (error) {
      report('contract.json', error instanceof Error ? error.message : String(error));
    }
  }
  assert.equal(violations.length, 0, `Template EU level continuity failed:\n${violations.join('\n')}`);
  console.log(`[PASS] All ${entries.length} templates satisfy strict EU level continuity (L0 -> L1 -> ... <= L5)`);
}

async function checkTemplateEuDisplayNames() {
  const entries = loadTemplateManifestEntries();
  const violations = (
    await Promise.all(entries.map(async ({ projectId }) =>
      findRawEuDisplayNameViolations(await readTemplateContract(projectId)).map(({ message }) => `${projectId}: ${message}`),
    ))
  ).flat();
  assert.equal(violations.length, 0, `Template EU display name check failed:\n${violations.join('\n')}`);
  console.log(`[PASS] All ${entries.length} templates use human-readable EU display names (0 raw eu_L* identifiers)`);
}

async function checkRegistryConsumers() {
  const disallowed = /\b(?:FLAGSHIP_ORDER|ORIGINAL_FLAGSHIP_IDS|CLASSIC_FLAGSHIP_IDS)\b/;
  const consumers = [
    'apps/workbench/server/real-backend.ts',
    'apps/workbench/server/dual-project-runner.ts',
    'apps/workbench/src/components/TopBar.tsx',
  ];
  const checks = await Promise.all(consumers.map(async (file) => (disallowed.test(await readRepoText(file)) ? file : null)));
  assert.deepEqual(checks.filter(Boolean), [], 'Registry consumers contain hard-coded flagship groups or ordering');
  console.log('[PASS] Backend and TopBar consume the single template registry');
}

async function checkModuleSizes() {
  const previewModules = (await readdir(path.join(serverDir, 'preview'))).filter((file) => file.endsWith('.ts'));
  for (const mod of ['token-css', 'shell-renderer', 'spatial-renderer', 'bridge-injector']) {
    assert.ok(previewModules.includes(`${mod}.ts`), `Preview module missing: ${mod}`);
  }
  const limits: ReadonlyArray<readonly [string, number]> = [
    ...previewModules.map((file) => [`preview/${file}`, 550] as const),
    ['preview-renderer.ts', 150],
    ['index.ts', 550],
    ['real-backend.ts', 550],
    ['dual-project-runner.ts', 550],
    ['template-store.ts', 550],
    ['v34-templates.ts', 550],
  ];
  for (const [file, limit] of limits) {
    const lines = (await readFile(path.join(serverDir, file), 'utf8')).replace(/\r?\n$/, '').split(/\r?\n/).length;
    assert.ok(lines <= limit, `${file} has ${lines} lines (maximum ${limit})`);
    console.log(`[PASS] ${file} ${lines}/${limit} lines`);
  }
}

async function checkCompilerTemplateAgnostic() {
  await assertTemplateAgnostic(repoRoot, ['packages/compiler/src'], compilerTemplateIdentifiers);
  console.log('[PASS] Compiler uses template-neutral registry metadata');
}

async function checkEnginesTemplateAgnostic() {
  await assertTemplateAgnostic(repoRoot, ['packages/theme-engine/src', 'packages/layout-engine/src'], engineTemplateIdentifiers);
  console.log('[PASS] Theme and layout engines contain no template identifiers');
}

async function checkVersionAndBuiltinSkill() {
  const version = checkVersionConsistency(repoRoot);
  const files = ['SKILL.md', 'references/spatial-flagship-sop.md', 'references/cli-and-rules.md'];
  const contents = await Promise.all(files.map((file) => readRepoText('skills', 'kaiwu-workbench', file)));
  files.forEach((file, index) => assert.ok(contents[index]?.trim(), `Built-in skill file is empty: ${file}`));
  for (const marker of ['4360', '4361', 'kaiwu-mcp']) {
    assert.ok(contents[0]?.includes(marker), `SKILL.md is missing ${marker}`);
  }
  const mismatches = version.mismatches.map(({ file, actual, expected }) => `${file}: ${actual ?? '(missing)'} (expected ${expected})`);
  assert.ok(version.ok, `Version drift:\n${mismatches.join('\n')}`);
  console.log(`[PASS] Built-in skill and all ${version.versions.length} version markers match ${version.expectedVersion}`);
}

async function checkMcpToolRegistration() {
  const { KAIWU_MCP_TOOL_NAMES } = await import('../packages/mcp-server/src/index.js');
  assert.ok(Array.isArray(KAIWU_MCP_TOOL_NAMES), 'MCP must export KAIWU_MCP_TOOL_NAMES');
  assert.equal(KAIWU_MCP_TOOL_NAMES.length, 10, 'MCP must register 10 tools');
  assert.deepEqual(KAIWU_MCP_TOOL_NAMES, expectedMcpToolNames, 'MCP tools differ from the sorted v3.6 contract');
  console.log('[PASS] MCP tool registration matches all 10 names');
}

function checkFlagshipSemantics() {
  const { strictCount, strictFailures, ok } = auditFlagshipSemantics();
  assert.ok(strictCount > 0, 'Expected v36-dual flagships to audit');
  const failures = strictFailures.map(({ projectId, error, health }) => {
    const issues = health?.issues.map(({ code, path: p }) => `${code} (${p})`).join(', ');
    return `${projectId}: ${error ?? `${health?.score ?? 0}/100 · ${issues}`}`;
  });
  assert.ok(ok, `Flagship semantic health gate failed:\n${failures.join('\n')}`);
  console.log(`[PASS] All ${strictCount} v36-dual flagships scored 100/100 for semantic health`);
}

async function checkCppEngineAndAssets() {
  assert.equal(existsSync(path.join(repoRoot, 'rust')), false, 'Legacy rust/ directory must be removed after C++20 cutover');

  const cppRoot = path.join(repoRoot, 'cpp');
  const buildScript = await readRepoText('cpp', 'scripts', 'build.ps1');
  for (const target of ['all', 'base', 'contracts', 'kernel', 'v37', 'server', 'cli', 'tests']) {
    assert.ok(buildScript.includes(`'${target}'`), `cpp/scripts/build.ps1 is missing target '${target}'`);
  }

  const expectedModules = [
    'base', 'cli', 'compiler', 'contracts', 'fonts', 'kernel',
    'knowledge', 'media', 'motion', 'preview', 'project', 'server', 'verifier',
  ];
  const srcRoot = path.join(cppRoot, 'src');
  const actualModules = (await readdir(srcRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(actualModules, expectedModules, 'C++20 engine src/ modules differ');
  for (const mod of expectedModules) {
    assert.ok((await readdir(path.join(srcRoot, mod))).length > 0, `C++20 module directory is empty: cpp/src/${mod}`);
  }

  for (const testFile of [
    'test_base.cpp', 'test_contracts.cpp', 'test_kernel_compiler.cpp',
    'test_v37_domain.cpp', 'test_verifier_server.cpp', 'test_cli.cpp',
  ]) {
    assert.ok((await stat(path.join(cppRoot, 'tests', testFile))).isFile(), `Missing C++20 native test suite: cpp/tests/${testFile}`);
  }

  const catalog = JSON.parse(await readRepoText('cpp', 'assets', 'registry-catalog.json'));
  assert.deepEqual(catalog.works, WHOLE_WORKS, 'Re-export the current whole works to the C++20 catalog');
  const pieces = (catalog.components as { id: string; sourceWorkId?: string }[]).filter(item => item.sourceWorkId);
  assert.equal(pieces.length, 20, 'Unexpected number of work components');
  assert.deepEqual(WHOLE_WORKS.map(work => work.componentIds.length), [7, 7, 6]);
  for (const work of WHOLE_WORKS) {
    assert.deepEqual(pieces.filter(item => item.sourceWorkId === work.projectId).map(item => item.id), work.componentIds);
  }
  for (const [field, expected] of Object.entries({ componentCount: 88, recipeCount: 2, shellStyleCount: 31 })) {
    assert.equal(catalog[field], expected, `C++20 registry catalog ${field} differs`);
  }
  assert.ok((await readRepoText('cpp', 'assets', 'browser-probe.js')).trim(), 'cpp/assets/browser-probe.js is empty');
  console.log(
    `[PASS] Pure C++20 ${expectedModules.length}-module engine, 6 native test suites, static assets (88/2/31 + probe), and 0 rust/ verified`,
  );
}

async function checkUiuxAndEu3Guards() {
  const result = await runAllUiuxGuards(repoRoot);
  const failures = Object.entries(result.gates).flatMap(([gateName, gate]) =>
    gate.ok ? [] : (gate.violations ?? []).map((v) => `[${gateName}/${v.rule}] ${v.file ?? ''}: ${v.message}`),
  );
  assert.equal(failures.length, 0, `UI/UX & EU 3.0 guards failed:\n${failures.join('\n')}`);
  console.log(
    `[PASS] UI/UX & EU 3.0 guards (G-CSS-01, G-SHELL-01, G-EU-01, G-EU-02: ${result.gates['G-EU-02'].filesScanned} assemblies verified)`,
  );
}

for (const check of [
  checkManifest, checkTemplateEuLevels, checkTemplateEuDisplayNames, checkRegistryConsumers, checkModuleSizes,
  checkCompilerTemplateAgnostic, checkEnginesTemplateAgnostic,
  checkVersionAndBuiltinSkill, checkMcpToolRegistration, checkFlagshipSemantics, checkCppEngineAndAssets,
  checkUiuxAndEu3Guards,
]) {
  try {
    await check();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
