import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KAIWU_VERSION } from '../packages/core-contracts/src/protocol.js';
import { ART_DIRECTION_RECIPES } from '../packages/registry/src/recipes.js';
import { WHOLE_WORKS, readWholeWork } from '../packages/registry/src/whole-works.js';
import { buildEu3BaselineApiPayload } from '../apps/workbench/server/eu-assembly-routes.js';
import {
  REGISTRY_MANIFESTS,
  SELF_CONTAINED_SHELL_IDS,
  SHELL_STYLE_BUNDLES,
} from '../packages/registry/src/runtime.js';

const relativePath = 'cpp/assets/registry-catalog.json';
const catalogPath = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));

function catalogJson(): string {
  for (const work of WHOLE_WORKS) readWholeWork(work);
  const catalog = {
    schemaVersion: '3.6.0',
    kaiwuVersion: KAIWU_VERSION,
    componentCount: REGISTRY_MANIFESTS.length,
    recipeCount: Object.keys(ART_DIRECTION_RECIPES).length,
    shellStyleCount: Object.keys(SHELL_STYLE_BUNDLES).length,
    components: REGISTRY_MANIFESTS,
    eu3Baseline: buildEu3BaselineApiPayload(),
    works: WHOLE_WORKS,
    recipes: ART_DIRECTION_RECIPES,
    shellStyleBundles: SHELL_STYLE_BUNDLES,
    selfContainedShellIds: [...SELF_CONTAINED_SHELL_IDS],
  };
  const json = JSON.stringify(catalog, (_key, value: unknown) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return value;
    const entries = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(entries).sort().map((key) => [key, entries[key]]));
  }, 2);
  return `${json}\n`;
}

function readCatalog(): Buffer | undefined {
  try {
    return readFileSync(catalogPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

function checkCatalog(actual: Buffer | undefined, expected: string): void {
  if (!actual) {
    console.error(`${relativePath} is missing. Run pnpm exec tsx scripts/export-cpp-catalog.ts.`);
    process.exitCode = 1;
    return;
  }

  // Git can materialize the checked-in LF asset as CRLF on Windows.
  const normalized = Buffer.from(actual.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
  const generated = Buffer.from(expected, 'utf8');
  if (normalized.equals(generated)) {
    console.log(`${relativePath} is up to date.`);
    return;
  }

  process.exitCode = 1;
  const position = normalized.findIndex((byte, index) => byte !== generated[index]);
  const offset = position === -1 ? normalized.length : position;
  const byteLabel = (byte: number | undefined) => byte === undefined
    ? 'EOF' : `0x${byte.toString(16).padStart(2, '0')}`;
  console.error(`${relativePath} differs at byte offset ${offset} (expected ${byteLabel(generated[offset])}, found ${byteLabel(normalized[offset])}).`);
  spawnSync('git', [
    '--no-pager', '-c', 'core.autocrlf=false', 'diff', '--no-index', '--no-ext-diff', '--no-textconv', '--no-color',
    '--ignore-cr-at-eol', '--', relativePath, '-',
  ], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    input: expected,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}

function writeCatalog(expected: string): void {
  const assetDir = dirname(catalogPath);
  mkdirSync(assetDir, { recursive: true });
  const tempDir = mkdtempSync(join(assetDir, '.registry-catalog-'));
  const temporary = join(tempDir, 'registry-catalog.json');
  try {
    writeFileSync(temporary, expected, 'utf8');
    renameSync(temporary, catalogPath);
  } finally {
    rmSync(temporary, { force: true });
    rmdirSync(tempDir);
  }
}

const args = process.argv.slice(2);
if (args.length === 0) {
  const expected = catalogJson();
  if (!readCatalog()?.equals(Buffer.from(expected, 'utf8'))) writeCatalog(expected);
  console.log(`Exported ${relativePath}.`);
} else if (args.length === 1 && args[0] === '--check') {
  checkCatalog(readCatalog(), catalogJson());
} else {
  console.error('Usage: pnpm exec tsx scripts/export-cpp-catalog.ts [--check]');
  process.exitCode = 1;
}
