import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

function build() {
  if (process.platform !== 'win32') {
    throw new Error('Native C++20 build currently requires Windows MSVC + Windows SDK (cpp/scripts/build.ps1).');
  }

  const { values } = parseArgs({
    options: {
      debug: { type: 'boolean' },
      clean: { type: 'boolean' },
      'run-tests': { type: 'boolean' },
      target: { type: 'string', default: 'all' },
      'bin-dir': { type: 'string' },
    },
  });

  const repoRoot = fileURLToPath(new URL('../', import.meta.url));
  const scriptPath = path.join(repoRoot, 'cpp', 'scripts', 'build.ps1');
  if (!statSync(scriptPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`C++20 build script not found: ${scriptPath}`);
  }

  const target = values.target || 'all';
  const args = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-Target',
    target,
  ];
  if (values.debug) args.push('-DebugBuild');
  if (values.clean) args.push('-Clean');
  if (values['run-tests']) args.push('-RunTests');
  if (values['bin-dir']) args.push('-BinDir', path.resolve(repoRoot, values['bin-dir']));

  const result = spawnSync('powershell', args, {
    cwd: repoRoot,
    env: process.env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.signal) throw new Error(`C++20 build terminated by ${result.signal}.`);
  if (result.status !== 0) return result.status ?? 1;

  const binDir = values['bin-dir']
    ? path.resolve(repoRoot, values['bin-dir'])
    : path.join(repoRoot, 'cpp', 'bin');
  const kaiwuExe = path.join(binDir, 'kaiwu.exe');
  if ((target === 'all' || target === 'cli') && !statSync(kaiwuExe, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Expected C++20 native binary missing after build: ${kaiwuExe}`);
  }
  if (target === 'all' || target === 'cli') {
    console.log(`[kaiwu] Built ${kaiwuExe}`);
  }
  return 0;
}

try {
  process.exitCode = build();
} catch (error) {
  console.error(`[kaiwu] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
