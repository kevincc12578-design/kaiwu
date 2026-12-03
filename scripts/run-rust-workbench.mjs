import { spawn } from 'node:child_process';
import { statSync } from 'node:fs';
import { constants } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const kaiwuBin = path.join(repoRoot, 'rust', 'bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu');
const buildHint = 'Run "pnpm build:rust" first.';

try {
  if (!statSync(kaiwuBin, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Native Rust binary not found at ${kaiwuBin}. ${buildHint}`);
  }
  const child = spawn(kaiwuBin, ['workbench', ...process.argv.slice(2)], { cwd: repoRoot, stdio: 'inherit' });
  child.once('error', (error) => {
    console.error(`[kaiwu] Could not launch ${kaiwuBin}. ${error.message} ${buildHint}`);
    process.exitCode = 1;
  });
  child.once('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 128 + constants.signals[signal] : 1);
  });
} catch (error) {
  console.error(`[kaiwu] ${error.message}`);
  process.exitCode = 1;
}
