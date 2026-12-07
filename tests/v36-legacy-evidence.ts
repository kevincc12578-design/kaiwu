import { execFileSync } from 'node:child_process';
import { lstat, readFile, readlink } from 'node:fs/promises';
import path from 'node:path';
import { sha256Hex } from '../packages/core-contracts/src/index.js';

const legacy33 = 'D:/gemini库/开物v3.3';
const legacy35 = 'D:/orca库/开物v3.5/开物v3.5';
const legacy32File = 'D:/gemini库/开物v3.2代码审查/Scrolltide3DComponents.tsx';

function gitRead(directory: string, args: string[]) {
  return execFileSync('git', ['--no-optional-locks', '-C', directory, ...args], { maxBuffer: 32 * 1024 * 1024 });
}

export async function legacyState(includeFileDigests = false) {
  async function snapshot(directory: string) {
    const fileDigests: Array<[string, string]> = [];
    if (includeFileDigests) {
      const files = gitRead(directory, ['ls-files', '--cached', '--others', '--exclude-standard', '-z']).toString('utf8');
      for (const file of [...new Set(files.split('\0').filter(Boolean))].sort()) {
        const location = path.join(directory, file);
        const bytes = (await lstat(location)).isSymbolicLink() ? await readlink(location) : await readFile(location);
        fileDigests.push([file, sha256Hex(bytes)]);
      }
    }
    return {
      head: gitRead(directory, ['rev-parse', 'HEAD']).toString('utf8').trim(),
      status: gitRead(directory, ['status', '--porcelain=v1', '--untracked-files=all', '-z']).toString('utf8'),
      trackedDiff: sha256Hex(gitRead(directory, ['diff', '--no-ext-diff', '--no-textconv', '--binary', 'HEAD'])),
      ...(includeFileDigests && { fileDigests }),
    };
  }
  return {
    v33: await snapshot(legacy33),
    v35: await snapshot(legacy35),
    scrolltide: sha256Hex(await readFile(legacy32File)),
  };
}
