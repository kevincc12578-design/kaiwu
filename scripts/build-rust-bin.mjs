import { spawnSync } from 'node:child_process';
import { constants, copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, rmdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

function build() {
  const { values } = parseArgs({ options: { debug: { type: 'boolean' } } });
  const repoRoot = fileURLToPath(new URL('../', import.meta.url));
  const targetDir = path.resolve(repoRoot, process.env.CARGO_TARGET_DIR || '.shared-target');
  const args = ['build', '--manifest-path', 'rust/Cargo.toml', '-p', 'kaiwu-cli'];
  if (!values.debug) args.push('--release');
  const cargo = spawnSync('cargo', args, {
    cwd: repoRoot,
    env: { ...process.env, CARGO_TARGET_DIR: targetDir, CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS || '4' },
    stdio: 'inherit',
  });
  if (cargo.error) throw cargo.error;
  if (cargo.signal) throw new Error(`Cargo terminated by ${cargo.signal}.`);
  if (cargo.status !== 0) return cargo.status ?? 1;

  const binName = process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu';
  const artifact = path.join(targetDir, values.debug ? 'debug' : 'release', binName);
  const binDir = path.join(repoRoot, 'rust', 'bin');
  const destination = path.join(binDir, binName);
  mkdirSync(binDir, { recursive: true });
  const stagingDir = mkdtempSync(path.join(binDir, '.install-'));
  const staged = path.join(stagingDir, binName);
  try {
    copyFileSync(artifact, staged, constants.COPYFILE_EXCL);
    try {
      renameSync(staged, destination);
    } catch (error) {
      if (process.platform === 'win32' && ['EACCES', 'EPERM', 'EBUSY'].includes(error.code)) {
        throw new Error(`Cannot replace ${destination}. Close any Kaiwu processes using it and retry "pnpm build:rust".`, { cause: error });
      }
      throw error;
    }
  } finally {
    rmSync(staged, { force: true });
    rmdirSync(stagingDir);
  }
  console.log(`[kaiwu] Installed ${destination}`);
  return 0;
}

try {
  process.exitCode = build();
} catch (error) {
  console.error(`[kaiwu] ${error.message}`);
  process.exitCode = 1;
}
