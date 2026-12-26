import { execFileSync } from 'node:child_process';
import { lstat, readFile, readlink, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { sha256Hex } from '../packages/core-contracts/src/index.js';

function gitRead(directory: string, args: string[]) {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY']) delete env[key];
  return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', '-C', directory, ...args],
    { env, maxBuffer: 32 * 1024 * 1024, stdio: 'pipe', windowsHide: true });
}

export async function verifyCheckout(directory: string, label: string, expected: string) {
  const fail = (reason: string) => new Error(`${label} ${reason}: ${directory}`);
  if (!directory.trim()) throw fail('MISSING');
  const info = await stat(directory).catch((error: NodeJS.ErrnoException) => {
    throw fail(error.code === 'ENOENT' ? 'MISSING' : `UNREADABLE ${error.code}`);
  });
  if (!info.isDirectory()) throw fail('NOT_REPOSITORY');
  let top: string;
  try {
    top = gitRead(directory, ['rev-parse', '--show-toplevel']).toString().trim();
  } catch (error) {
    throw fail(`NOT_REPOSITORY or inaccessible (${String(error)})`);
  }
  if (path.relative(await realpath(directory), await realpath(top))) throw fail('NOT_ROOT');
  let head: string;
  try {
    head = gitRead(directory, ['rev-parse', '--verify', 'HEAD^{commit}']).toString().trim();
  } catch { throw fail('MISSING_COMMIT'); }
  if (head !== expected) throw fail(`REVISION expected ${expected} got ${head}`);
  const tracked = gitRead(directory, ['ls-files', '-t', '-z']).toString();
  if (!tracked || /(?:^|\0)S /.test(tracked) || gitRead(directory, ['ls-files', '--deleted', '-z']).length) {
    throw fail('INCOMPLETE');
  }
  return head;
}

// Presence only. The gate still verifies each report against freshly rebuilt artifacts.
export async function missingReports(directory: string, files: string[]) {
  const missing: string[] = [];
  for (const file of files) {
    try {
      const info = await lstat(path.join(directory, file));
      if (!info.isFile() || !info.size) missing.push(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      missing.push(file);
    }
  }
  return missing;
}

export async function legacyState(includeFileDigests = false) {
  const legacy33 = process.env.KAIWU_V33_ROOT ?? 'D:/gemini库/开物v3.3';
  const legacy35 = process.env.KAIWU_V35_ROOT ?? 'D:/orca库/开物v3.5/开物v3.5';
  const legacy32File = process.env.KAIWU_SCROLLTIDE_FILE ?? 'D:/gemini库/开物v3.2代码审查/Scrolltide3DComponents.tsx';
  const [v35, v33, reference] = await Promise.allSettled([
    verifyCheckout(legacy35, 'v3.5', 'bfc3736d81f9789cb39a87677e463c75b5a38828'),
    verifyCheckout(legacy33, 'v3.3', '2557835e013e898bf61414165bb83e0811e214d7'),
    readFile(legacy32File).then(bytes => {
      const digest = sha256Hex(bytes);
      if (digest !== '18dbcd1f3cdd02649ab7cc9efc2b989e1a8d91eec951aa1b8a21cda6df1e43d4') {
        throw new Error(`Scrolltide SHA-256 mismatch: ${legacy32File}`);
      }
      return digest;
    }),
  ]);
  if (v35.status === 'rejected' || v33.status === 'rejected' || reference.status === 'rejected') {
    throw new Error([v35, v33, reference].flatMap(result =>
      result.status === 'rejected' ? [String(result.reason)] : []).join('\n'));
  }
  async function snapshot(directory: string, head: string) {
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
      head,
      status: gitRead(directory, ['status', '--porcelain=v1', '--untracked-files=all', '-z']).toString('utf8'),
      trackedDiff: sha256Hex(gitRead(directory, ['diff', '--no-ext-diff', '--no-textconv', '--binary', 'HEAD'])),
      ...(includeFileDigests && { fileDigests }),
    };
  }
  return {
    v33: await snapshot(legacy33, v33.value),
    v35: await snapshot(legacy35, v35.value),
    scrolltide: reference.value,
  };
}
