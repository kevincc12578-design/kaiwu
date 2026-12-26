import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { legacyState, verifyCheckout, missingReports } from '../../v36-legacy-evidence.js';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'kw-a02-'));
  vi.stubEnv('KAIWU_V33_ROOT', path.join(root, 'missing33'));
  vi.stubEnv('KAIWU_V35_ROOT', path.join(root, 'missing35'));
  vi.stubEnv('KAIWU_SCROLLTIDE_FILE', path.join(root, 'reference'));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

it('honours the configured v3.5 path and reports its absence independently', async () => {
  await expect(legacyState()).rejects.toThrow(/v3\.5.*MISSING.*missing35/);
});
it('identifies all failed sources even when one repository is absent', async () => {
  await writeFile(path.join(root, 'reference'), 'untrusted');
  await expect(legacyState()).rejects.toThrow(/missing35[\s\S]*missing33[\s\S]*Scrolltide SHA-256 mismatch/);
});
it('rejects a repository without a commit', async () => {
  execFileSync('git', ['init', '-q', root]);
  await expect(verifyCheckout(root, 'v3.5', '0'.repeat(40))).rejects.toThrow('MISSING_COMMIT');
});
it('rejects an empty folder inside a real checkout', async () => {
  execFileSync('git', ['init', '-q', root]);
  const nested = path.join(root, 'empty');
  await mkdir(nested);
  await expect(verifyCheckout(nested, 'v3.5', '0'.repeat(40))).rejects.toThrow('NOT_ROOT');
});
it('rejects a non-repository', async () => {
  await expect(verifyCheckout(root, 'v3.5', '0'.repeat(40))).rejects.toThrow('NOT_REPOSITORY');
});
it('checks the actual commit and refuses a missing tracked file on reopen', async () => {
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args]).toString().trim();
  git('init', '-q');
  const file = path.join(root, 'sample');
  await writeFile(file, 'sample');
  git('add', 'sample');
  git('-c', 'user.name=A02', '-c', 'user.email=a02@example.invalid', '-c', 'commit.gpgSign=false', 'commit', '-qm', 'fixture');
  const head = git('rev-parse', 'HEAD');
  await expect(verifyCheckout(root, 'v3.5', '0'.repeat(40))).rejects.toThrow('REVISION');
  await expect(verifyCheckout(root, 'v3.5', head)).resolves.toBe(head);
  await rm(file);
  await expect(verifyCheckout(root, 'v3.5', head)).rejects.toThrow('INCOMPLETE');
});
it('reports every absent, empty or directory-shaped report', async () => {
  await mkdir(path.join(root, 'dir'));
  await writeFile(path.join(root, 'empty'), '');
  await writeFile(path.join(root, 'present'), 'nonempty');
  expect(await missingReports(root, ['missing', 'dir', 'empty', 'present'])).toEqual(['missing', 'dir', 'empty']);
});
