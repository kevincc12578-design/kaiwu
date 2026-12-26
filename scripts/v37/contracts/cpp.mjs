import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

function ensureContractsBinary() {
  const exe = path.join(repoRoot, 'cpp', 'bin', process.platform === 'win32' ? 'test_contracts.exe' : 'test_contracts');
  if (existsSync(exe)) return exe;
  const buildScript = path.join(repoRoot, 'cpp', 'scripts', 'build.ps1');
  if (process.platform !== 'win32' || !existsSync(buildScript)) {
    throw new Error(`C++20 contracts test binary not found: ${exe}. Run "pnpm build:cpp" first.`);
  }
  const built = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', buildScript, '-Target', 'contracts'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  if (built.error) throw built.error;
  if (built.status !== 0 || !existsSync(exe)) {
    throw new Error(`Failed to build C++20 contracts test binary (exit ${built.status ?? 1}).`);
  }
  return exe;
}

export function runCppContractsVerification() {
  const exe = ensureContractsBinary();
  const cppRun = spawnSync(exe, [], {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (cppRun.error) throw cppRun.error;
  if (cppRun.stdout) process.stdout.write(cppRun.stdout);
  if (cppRun.stderr) process.stderr.write(cppRun.stderr);
  if (cppRun.status !== 0) {
    throw new Error(`test_contracts failed with exit code ${cppRun.status ?? 1}`);
  }

  for (const required of [
    '[PASS] v37_r01_shared_cases',
    '[PASS] v37_k02_project_reads',
    '[PASS] v37_c01_graphic_project_and_b04',
    '[PASS] v37_generated_ts_parity',
  ]) {
    assert.ok(cppRun.stdout.includes(required), `Missing required C++20 contract test pass: ${required}`);
  }

  // Run the TypeScript R01 wire verifier and compare against the frozen R01 cross-language fixture results.
  const tsOutput = execFileSync(process.execPath, ['--import', 'tsx', 'tests/v37/R01/verify.ts'], {
    cwd: repoRoot,
    encoding: 'utf8',
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const match = tsOutput.match(/^R01_RESULTS (.+)$/m);
  assert.ok(match, 'TS R01 wire verifier did not emit R01_RESULTS');
  const tsResults = JSON.parse(match[1]);
  const frozen = JSON.parse(readFileSync(path.join(repoRoot, 'docs/v37/evidence/R01/results.json'), 'utf8'));
  assert.deepEqual(tsResults, frozen, 'R01 results drifted from frozen evidence');

  const entries = Object.entries(tsResults);
  assert.ok(entries.length >= 60, `Expected >= 60 R01 cases, got ${entries.length}`);
  const accepted = entries.filter(([, value]) => typeof value === 'string' && value.startsWith('sha256:')).length;
  console.log(`R01_RESULTS ${JSON.stringify(tsResults)}`);
  console.log(`[PASS] C++20 <-> TS v37 wire contracts verified (${entries.length} R01 cases: ${accepted} accepted, ${entries.length - accepted} rejected; K02/C01/32-schema parity passed)`);
  return tsResults;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    runCppContractsVerification();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
