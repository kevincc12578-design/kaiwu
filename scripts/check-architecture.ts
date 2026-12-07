import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_TEMPLATE_ROOT, loadTemplateManifestEntries } from '../apps/workbench/server/v34-templates.js';
import { findRawEuDisplayNameViolations, type EUContractGraph, type EUContractNode } from '../packages/core-contracts/src/index.js';
import { auditFlagshipSemantics } from './audit-flagship-semantics.js';
import { checkVersionConsistency } from './bump-version.js';
import { expectedMcpToolNames } from './mcp-tool-contract.js';
import { assertTemplateAgnostic, compilerTemplateIdentifiers, engineTemplateIdentifiers } from './template-agnostic.js';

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

async function checkTemplateEuLevels() {
  const entries = loadTemplateManifestEntries();
  const violations: string[] = [];
  for (const { projectId } of entries) {
    const report = (id: string, detail: string) => violations.push(`${projectId}/${id}: ${detail}`);
    try {
      const source = await readFile(path.join(DEFAULT_TEMPLATE_ROOT, projectId, 'contract.json'), 'utf8');
      // Inspect the persisted tree independently of EUContractGraphSchema.
      const graph = JSON.parse(source) as Pick<EUContractGraph, 'rootId' | 'nodes'>;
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
  const perTemplate = await Promise.all(entries.map(async ({ projectId }) => {
    const source = await readFile(path.join(DEFAULT_TEMPLATE_ROOT, projectId, 'contract.json'), 'utf8');
    const graph = JSON.parse(source) as Pick<EUContractGraph, 'nodes'>;
    return findRawEuDisplayNameViolations(graph).map(({ message }) => `${projectId}: ${message}`);
  }));
  const violations = perTemplate.flat();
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
  await assertTemplateAgnostic(repoRoot, ['packages/compiler/src'], compilerTemplateIdentifiers);
  console.log('[PASS] Compiler uses template-neutral registry metadata');
}

async function checkEnginesTemplateAgnostic() {
  await assertTemplateAgnostic(repoRoot, ['packages/theme-engine/src', 'packages/layout-engine/src'], engineTemplateIdentifiers);
  console.log('[PASS] Theme and layout engines contain no template identifiers');
}

async function checkVersionAndBuiltinSkill() {
  const version = checkVersionConsistency(repoRoot);
  const files = [
    'SKILL.md', 'references/spatial-flagship-sop.md', 'references/cli-and-rules.md',
  ];
  const contents = await Promise.all(files.map((file) => readFile(path.join(repoRoot, 'skills', 'kaiwu-workbench', file), 'utf8')));
  for (const [index, file] of files.entries()) {
    assert.ok(contents[index]?.trim(), `Built-in skill file is empty: ${file}`);
  }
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
    const issues = health?.issues.map(({ code, path }) => `${code} (${path})`).join(', ');
    return `${projectId}: ${error ?? `${health?.score ?? 0}/100 · ${issues}`}`;
  });
  assert.ok(ok, `Flagship semantic health gate failed:\n${failures.join('\n')}`);
  console.log(`[PASS] All ${strictCount} v36-dual flagships scored 100/100 for semantic health`);
}

async function checkRustWorkspaceAndAssets() {
  const rustRoot = path.join(repoRoot, 'rust');
  const manifest = await readFile(path.join(rustRoot, 'Cargo.toml'), 'utf8');
  const workspace = /^\uFEFF?[\t ]*\[[\t ]*workspace[\t ]*\][\t ]*\r?\n((?:(?!^[\t ]*\[)[\s\S])*)/m
    .exec(manifest.replace(/#[^\r\n]*/g, ''))?.[1];
  const members = /^[\t ]*members[\t ]*=[\t ]*\[([^\]]*)\]/m.exec(workspace ?? '')?.[1];
  assert.ok(members, 'rust/Cargo.toml is missing [workspace] members');
  const expectedMembers = [
    'kaiwu-cli', 'kaiwu-compiler', 'kaiwu-contracts', 'kaiwu-fonts',
    'kaiwu-kernel', 'kaiwu-preview', 'kaiwu-server', 'kaiwu-verifier',
  ].map((crate) => `crates/${crate}`);
  const declaredMembers = members.trim().replace(/,$/, '').split(',').map((entry) => {
    const member = /^(['"])([^'"]+)\1$/.exec(entry.trim());
    assert.ok(member, `Invalid Rust workspace member: ${entry.trim()}`);
    return member[2];
  });
  assert.deepEqual(declaredMembers.sort(), expectedMembers, 'Rust workspace members differ');
  for (const member of expectedMembers) {
    assert.ok((await stat(path.join(rustRoot, member))).isDirectory(), `Rust crate directory missing: ${member}`);
  }

  const catalog = JSON.parse(await readFile(path.join(rustRoot, 'assets', 'registry-catalog.json'), 'utf8'));
  for (const [field, expected] of Object.entries({ componentCount: 50, recipeCount: 2, shellStyleCount: 31 })) {
    assert.equal(catalog[field], expected, `Rust registry catalog ${field} differs`);
  }
  const probe = await readFile(path.join(rustRoot, 'assets', 'browser-probe.js'), 'utf8');
  assert.ok(probe.trim(), 'rust/assets/browser-probe.js is empty');
  console.log('[PASS] Rust 8-crate workspace and static assets (50 components, 31 shells, probe) verified');
}

for (const check of [
  checkManifest, checkTemplateEuLevels, checkTemplateEuDisplayNames, checkRegistryConsumers, checkModuleSizes,
  checkCompilerTemplateAgnostic, checkEnginesTemplateAgnostic,
  checkVersionAndBuiltinSkill, checkMcpToolRegistration, checkFlagshipSemantics, checkRustWorkspaceAndAssets,
]) {
  try {
    await check();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
