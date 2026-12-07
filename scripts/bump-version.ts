import { closeSync, lstatSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageAtomicFile, writeAtomicFile } from './atomic-file.js';

const versionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const protocolFile = 'packages/core-contracts/src/protocol.ts';
const skillFile = 'skills/kaiwu-workbench/SKILL.md';
const cargoWorkspaceFile = 'rust/Cargo.toml';
const rustProtocolFile = 'rust/crates/kaiwu-contracts/src/protocol.rs';
const protocolMarker = /^(export const KAIWU_VERSION = ')([^'\r\n]*)';[\t ]*\r?$/m;
const skillMarker = /^(\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n<!-- kaiwu-version: )([^\s]*)(?: -->)(?=\r?\n|$)/;
// Stop at the next TOML table so only the inherited workspace package version is changed.
const cargoWorkspaceMarker = /^(\uFEFF?[\t ]*\[[\t ]*workspace\.package[\t ]*\][\t ]*(?:#[^\r\n]*)?\r?\n(?:(?!^[\t ]*\[)[^\r\n]*\r?\n)*?[\t ]*version[\t ]*=[\t ]*")([^"\r\n]*)"[\t ]*(?:#[^\r\n]*)?\r?$/m;
const rustProtocolMarker = /^([\t ]*pub const KAIWU_VERSION: &str = ")([^"\r\n]*)";[\t ]*(?:\/\/[^\r\n]*)?\r?$/m;

interface VersionSpan {
  version: string;
  start: number;
  end: number;
}

function workspacePackageFiles(repoRoot: string) {
  const files: string[] = [];
  for (const parent of ['apps', 'packages', 'packages/domains']) {
    const directory = path.join(repoRoot, parent);
    if (!statSync(directory, { throwIfNoEntry: false })) continue;
    for (const child of readdirSync(directory, { withFileTypes: true })) {
      if (!child.isDirectory()) continue;
      const manifest = `${parent}/${child.name}/package.json`;
      if (statSync(path.join(repoRoot, manifest), { throwIfNoEntry: false })) files.push(manifest);
    }
  }
  const rustFiles = [cargoWorkspaceFile, rustProtocolFile]
    .filter((file) => statSync(path.join(repoRoot, file), { throwIfNoEntry: false }));
  return ['package.json', ...files.sort(), protocolFile, skillFile, ...rustFiles];
}

function packageVersionSpan(source: string): VersionSpan | null {
  try {
    JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
  // Locate the top-level value without rewriting the rest of the manifest.
  let depth = 0;
  let version: VersionSpan | null = null;
  for (const token of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)) {
    const text = token[0];
    if (text === '{' || text === '[') depth++;
    if (text === '}' || text === ']') depth--;
    if (depth !== 1 || text[0] !== '"' || JSON.parse(text) !== 'version') continue;
    const afterKey = token.index + text.length;
    const separator = /^\s*:\s*/.exec(source.slice(afterKey));
    if (!separator) continue;
    if (version) return null;
    const start = afterKey + separator[0].length;
    const value = /^"(?:[^"\\]|\\.)*"/.exec(source.slice(start));
    if (!value) return null;
    version = { version: JSON.parse(value[0]), start, end: start + value[0].length };
  }
  return version;
}

function versionSpan(file: string, source: string): VersionSpan | null {
  if (file.endsWith('package.json')) return packageVersionSpan(source);
  const markers: Record<string, RegExp> = {
    [protocolFile]: protocolMarker,
    [skillFile]: skillMarker,
    [cargoWorkspaceFile]: cargoWorkspaceMarker,
    [rustProtocolFile]: rustProtocolMarker,
  };
  const match = markers[file]?.exec(source);
  if (!match) return null;
  const version = match[2]!;
  const start = match.index + match[1]!.length;
  return { version, start, end: start + version.length };
}

export function checkVersionConsistency(repoRoot: string) {
  const versions = workspacePackageFiles(repoRoot).map((file) => {
    try {
      const source = readFileSync(path.join(repoRoot, file), 'utf8');
      return { file, version: versionSpan(file, source)?.version ?? null };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      return { file, version: null };
    }
  });
  const expectedVersion = versions[0]?.version ?? '';
  const mismatches = versions.flatMap(({ file, version }) =>
    version !== null && versionPattern.test(version) && version === expectedVersion
      ? [] : [{ file, actual: version, expected: expectedVersion }]);
  return { ok: mismatches.length === 0, expectedVersion, versions, mismatches };
}

export function bumpRepoVersion(repoRoot: string, targetVersion: string): string[] {
  if (!versionPattern.test(targetVersion)) throw new Error(`Invalid target version: ${targetVersion}`);
  const root = realpathSync(repoRoot);
  const lock = path.join(root, '.kaiwu-version.lock');
  const lockHandle = openSync(lock, 'wx');
  const staged: Array<{ file: string; absolute: string; temporary: string; original: string; mode: number }> = [];
  const replaced: typeof staged = [];
  try {
    for (const file of workspacePackageFiles(root)) {
      const absolute = path.join(root, file);
      const stat = lstatSync(absolute);
      if (!stat.isFile()) throw new Error(`Expected a regular file: ${file}`);
      const original = readFileSync(absolute, 'utf8');
      const current = versionSpan(file, original);
      if (!current) throw new Error(`Missing or invalid version marker in ${file}`);
      if (current.version === targetVersion) continue;
      const value = file.endsWith('package.json') ? JSON.stringify(targetVersion) : targetVersion;
      const next = original.slice(0, current.start) + value + original.slice(current.end);
      const mode = stat.mode & 0o777;
      staged.push({ file, absolute, temporary: stageAtomicFile(absolute, next, mode), original, mode });
    }
    for (const entry of staged) {
      if (readFileSync(entry.absolute, 'utf8') !== entry.original) throw new Error(`File changed during version bump: ${entry.file}`);
      renameSync(entry.temporary, entry.absolute);
      replaced.push(entry);
    }
    return replaced.map(({ file }) => file);
  } catch (error) {
    const rollbackErrors: unknown[] = [];
    for (const entry of replaced.reverse()) {
      try {
        writeAtomicFile(entry.absolute, entry.original, entry.mode);
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], 'Version bump and rollback failed');
    throw error;
  } finally {
    try {
      for (const { temporary } of staged) rmSync(temporary, { force: true });
    } finally {
      closeSync(lockHandle);
      rmSync(lock);
    }
  }
}

async function main(args: string[]) {
  const repoRoot = fileURLToPath(new URL('../', import.meta.url));
  if (args.length === 1 && args[0] === '--check') {
    const result = checkVersionConsistency(repoRoot);
    if (result.ok) {
      console.log(`[PASS] ${result.versions.length} version markers match ${result.expectedVersion}`);
      return;
    }
    for (const { file, actual, expected } of result.mismatches) {
      console.error(`[FAIL] ${file} has ${actual === null ? '(missing or invalid)' : JSON.stringify(actual)}; expected ${expected || '(valid root version)'}`);
    }
    process.exitCode = 1;
    return;
  }
  const [version, flag] = args;
  if (!version || version.startsWith('--') || args.length > 2 || (flag !== undefined && flag !== '--sync')) {
    throw new Error('Usage: tsx scripts/bump-version.ts --check | <targetVersion> [--sync]');
  }
  const changed = bumpRepoVersion(repoRoot, version);
  console.log(`[PASS] ${version} (${changed.length} files updated)`);
  if (flag === '--sync') {
    const { printSyncResult, syncHostIntegrations } = await import('./sync-host-integrations.js');
    printSyncResult(syncHostIntegrations({ repoRoot }));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  void main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
