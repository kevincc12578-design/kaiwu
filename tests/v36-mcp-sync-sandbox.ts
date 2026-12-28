import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bumpRepoVersion, checkVersionConsistency } from '../scripts/bump-version.js';
import { syncHostIntegrations, upsertCodexMcpToml } from '../scripts/sync-host-integrations.js';

export function runSyncScript(repoRoot: string, scratch: string, file: string, args: string[]) {
  const result = spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), path.join(repoRoot, 'scripts', file), ...args], {
    cwd: scratch,
    env: { ...process.env, HOME: scratch, USERPROFILE: scratch, TSX_DISABLE_CACHE: '1' },
    encoding: 'utf8', timeout: 30_000, windowsHide: true,
  });
  if (result.error) throw result.error;
  return { status: result.status, output: result.stdout + result.stderr };
}

export async function checkVersionSandbox(scratch: string) {
  const root = path.join(scratch, 'version-fixture');
  const initial = new Map([
    ['package.json', '{"name":"root","version":"3.6.0-phase2"}\n'],
    ['apps/new-app/package.json', '{"name":"app","version":"3.5.0-phase1"}\n'],
    ['packages/new-package/package.json', '{\r\n  "nested": { "version": "unchanged" },\r\n  "version": "3.6.0-phase2"\r\n}\r\n'],
    ['packages/domains/new-domain/package.json', '{"version":"3.6.0-phase1"}\n'],
    ['packages/core-contracts/src/protocol.ts', "export const KAIWU_VERSION = '3.6.0-phase2';\n"],
    ['skills/kaiwu-workbench/SKILL.md', '---\nname: kaiwu-workbench\n---\n<!-- kaiwu-version: 3.6.0-phase2 -->\n# Skill\n'],
    ['cpp/src/contracts/protocol.hpp', 'inline constexpr std::string_view KAIWU_VERSION = "3.6.0-phase2";\n'],
    ['cpp/src/cli/config.hpp', 'inline constexpr const char* kKaiwuVersion = "3.6.0-phase2";\n'],
  ]);
  for (const [file, contents] of initial) {
    const destination = path.join(root, file);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, contents);
  }
  const first = checkVersionConsistency(root);
  assert.equal(first.ok, false);
  assert.equal(first.expectedVersion, '3.6.0-phase2');
  assert.equal(first.versions.length, initial.size);
  assert.deepEqual(first.mismatches.map(({ file, actual }) => [file, actual]), [
    ['apps/new-app/package.json', '3.5.0-phase1'], ['packages/domains/new-domain/package.json', '3.6.0-phase1'],
  ]);
  assert.throws(() => bumpRepoVersion(root, 'v3.6.0'), /version/i);
  const skill = 'skills/kaiwu-workbench/SKILL.md';
  await writeFile(path.join(root, skill), 'missing version marker\n');
  assert.throws(() => bumpRepoVersion(root, '4.0.0-rc.1'), /SKILL\.md/);
  for (const [file, contents] of initial) {
    if (file !== skill) assert.equal(await readFile(path.join(root, file), 'utf8'), contents, file);
  }
  await writeFile(path.join(root, skill), initial.get(skill)!);
  bumpRepoVersion(root, '4.0.0-rc.1');
  const final = checkVersionConsistency(root);
  assert.equal(final.ok, true);
  assert.equal(final.expectedVersion, '4.0.0-rc.1');
  assert.equal(final.versions.length, initial.size);
  assert.equal(await readFile(path.join(root, 'packages/new-package/package.json'), 'utf8'),
    '{\r\n  "nested": { "version": "unchanged" },\r\n  "version": "4.0.0-rc.1"\r\n}\r\n');
}

export async function checkHostSync(repoRoot: string, scratch: string) {
  const sandbox = path.join(scratch, 'host-integrations');
  const antigravityMcpPath = path.join(sandbox, 'mcp_config.json');
  const codexConfigPath = path.join(sandbox, 'config.toml');
  const skillsTargetDir = path.join(sandbox, 'kaiwu-workbench');
  const options = { repoRoot, antigravityMcpPath, codexConfigPath, skillsTargetDir };
  const flags = ['--antigravity-mcp', antigravityMcpPath, '--codex-config', codexConfigPath, '--skills-dir', skillsTargetDir];
  const otherServers = {
    'solidworks-automation': { command: 'python', args: ['solidworks.py'], env: { KEEP: '1' } },
    'gezhi-mcp': { command: 'node', args: ['gezhi.js'], cwd: 'C:\\Geo' },
    'nx-mcp': { command: 'python', args: ['nx.py'] },
  };
  const initialJson = JSON.stringify({
    preserved: { nested: true },
    mcpServers: { ...otherServers, 'kaiwu-mcp': { command: 'old', env: { TSX_DISABLE_CACHE: '1' } } },
  }, null, 2) + '\n';
  const before = [
    '# Keep the prologue', 'instructions = """', '[mcp_servers.kaiwu-mcp]', 'unchanged inside literal content', '"""',
    "[mcp_servers.'solidworks-automation']", "command = 'C:\\Tools\\solidworks.exe'", '',
    '[mcp_servers.gezhi-mcp]', "command = 'C:\\Tools\\gezhi.exe'", "args = ['mcp']", '',
  ].join('\r\n') + '\r\n';
  const after = [
    '[mcp_servers.nx-mcp]', "command = 'python'", '',
    "[projects.'C:\\Work']", 'trust_level = "trusted"', '# Keep the hooks comment',
    '[[hooks.before_tool]]', "command = 'verify-hook'", '',
  ].join('\r\n');
  const initialToml = before + [
    '[mcp_servers . "kaiwu-mcp"] # Keep the server comment', "command = 'old' # Keep the inline comment",
    'args = [', '  [1],', ']', '# Keep the adjacent table comment', '',
    '[mcp_servers.kaiwu-mcp.env]', 'TSX_DISABLE_CACHE = "1"', "STALE = 'old'", '',
  ].join('\r\n') + '\r\n' + after;

  const skillSource = path.join(repoRoot, 'skills', 'kaiwu-workbench');
  await mkdir(sandbox, { recursive: true });
  await cp(skillSource, skillsTargetDir, { recursive: true });
  await writeFile(path.join(skillsTargetDir, 'SKILL.md'), 'stale skill');
  await unlink(path.join(skillsTargetDir, 'references', 'cli-and-rules.md'));
  await writeFile(path.join(skillsTargetDir, 'references', 'obsolete.md'), 'old reference');
  await writeFile(antigravityMcpPath, initialJson);
  await writeFile(codexConfigPath, initialToml);

  const mismatch = runSyncScript(repoRoot, sandbox, 'sync-host-integrations.ts', ['--check', ...flags]);
  assert.equal(mismatch.status, 1, mismatch.output);
  assert.match(mismatch.output, /mcp_config\.json/);
  const dryRun = syncHostIntegrations({ ...options, dryRun: true });
  assert.ok(Object.values(dryRun).every(({ changed, backupPath }) => changed && backupPath === undefined));
  assert.equal(await readFile(antigravityMcpPath, 'utf8'), initialJson);
  assert.equal(await readFile(codexConfigPath, 'utf8'), initialToml);
  assert.equal(await readFile(path.join(skillsTargetDir, 'SKILL.md'), 'utf8'), 'stale skill');
  assert.ok((await readdir(sandbox)).every((file) => !file.includes('.bak-')));

  const missingExecutable = path.join(sandbox, process.platform === 'win32' ? 'missing.exe' : 'missing');
  assert.throws(() => syncHostIntegrations({ ...options, kaiwuExecutable: missingExecutable, nodeExecutable: process.execPath }),
    (error) => error instanceof Error && error.message.includes(missingExecutable) && error.message.includes('pnpm build:cpp'));
  assert.equal(await readFile(antigravityMcpPath, 'utf8'), initialJson);
  assert.equal(await readFile(codexConfigPath, 'utf8'), initialToml);
  assert.equal(await readFile(path.join(skillsTargetDir, 'SKILL.md'), 'utf8'), 'stale skill');
  assert.ok((await readdir(sandbox)).every((file) => !file.includes('.bak-')));

  // Updating only the local skill must work before the native build, without
  // reading or rewriting either host configuration.
  const skillsOnly = path.join(sandbox, 'skills-only', 'kaiwu-workbench');
  const separate = syncHostIntegrations({
    ...options, skillsTargetDir: skillsOnly, kaiwuExecutable: missingExecutable,
    skipAntigravity: true, skipCodex: true,
  });
  assert.ok(separate.antigravity.skipped && separate.codex.skipped && separate.skills.changed);
  assert.deepEqual(await readFile(path.join(skillsOnly, 'assets', 'incoming-inspection.eu3.json')),
    await readFile(path.join(skillSource, 'assets', 'incoming-inspection.eu3.json')));
  assert.equal(await readFile(antigravityMcpPath, 'utf8'), initialJson);
  assert.equal(await readFile(codexConfigPath, 'utf8'), initialToml);

  const first = syncHostIntegrations({ ...options, allowMissingBinary: true });
  assert.ok(Object.values(first).every(({ changed }) => changed));
  const backups = (await readdir(sandbox)).filter((name) => /\.bak-\d{14}$/.test(name)).sort();
  assert.equal(backups.length, 2);
  for (const [backup, original] of [[first.antigravity.backupPath, initialJson], [first.codex.backupPath, initialToml]]) {
    assert.ok(backup);
    assert.equal(await readFile(backup, 'utf8'), original);
  }
  const json = JSON.parse(await readFile(antigravityMcpPath, 'utf8'));
  const { 'kaiwu-mcp': entry, ...remainingServers } = json.mcpServers;
  assert.deepEqual(remainingServers, otherServers);
  assert.deepEqual(json.preserved, { nested: true });
  assert.equal(entry.command, path.join(repoRoot, 'cpp', 'bin', process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu'));
  assert.deepEqual(entry.args, ['mcp']);
  assert.equal(entry.cwd, repoRoot);
  assert.equal(entry.env.KAIWU_REPO_ROOT, repoRoot);
  assert.equal(entry.env.KAIWU_TEMPLATES_ROOT, path.join(repoRoot, 'apps', 'workbench', 'templates', 'v34'));
  assert.equal(Object.hasOwn(entry.env, 'TSX_DISABLE_CACHE'), false);

  const toml = await readFile(codexConfigPath, 'utf8');
  assert.ok(toml.startsWith(before) && toml.endsWith(after));
  for (const line of ['# Keep the server comment', '# Keep the inline comment', '# Keep the adjacent table comment',
    '[mcp_servers.kaiwu-mcp.env]', 'startup_timeout_sec = 30.0', 'tool_timeout_sec = 300.0', "args = ['mcp']",
    `KAIWU_REPO_ROOT = '${entry.env.KAIWU_REPO_ROOT}'`, `KAIWU_TEMPLATES_ROOT = '${entry.env.KAIWU_TEMPLATES_ROOT}'`]) {
    assert.ok(toml.includes(line), line);
  }
  assert.ok(toml.includes(`command = '${entry.command}'`) && toml.includes(`cwd = '${repoRoot}'`));
  assert.doesNotMatch(toml, /TSX_DISABLE_CACHE|STALE|\[1\]|command = 'old'/);
  const expectedFiles = (await readdir(skillSource, { recursive: true, withFileTypes: true })).filter((item) => item.isFile());
  for (const file of expectedFiles) {
    const source = path.join(file.parentPath, file.name);
    assert.deepEqual(await readFile(path.join(skillsTargetDir, path.relative(skillSource, source))), await readFile(source));
  }
  const targetFiles = (await readdir(skillsTargetDir, { recursive: true, withFileTypes: true })).filter((item) => item.isFile());
  assert.equal(targetFiles.length, expectedFiles.length);

  const second = syncHostIntegrations({ ...options, allowMissingBinary: true });
  assert.ok(Object.values(second).every(({ changed, backupPath }) => !changed && backupPath === undefined));
  assert.deepEqual((await readdir(sandbox)).filter((name) => name.includes('.bak-')).sort(), backups);
  const synced = runSyncScript(repoRoot, sandbox, 'sync-host-integrations.ts', ['--check', ...flags]);
  assert.equal(synced.status, 0, synced.output);
  assert.match(synced.output, /\[PASS\]/);

  const windowsEntry = { command: "C:\\O'Brien\\node.exe", args: [], cwd: 'C:\\Work', startupTimeoutSec: 30, toolTimeoutSec: 300, env: {} };
  const appended = upsertCodexMcpToml(after, 'kaiwu-mcp', windowsEntry);
  assert.ok(appended.startsWith(after + '\r\n'));
  assert.match(appended, /command = "C:\\\\O'Brien\\\\node\.exe"/);
  assert.equal(upsertCodexMcpToml(appended, 'kaiwu-mcp', windowsEntry), appended);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-sync-sandbox-'));
  try {
    await checkVersionSandbox(scratch);
    await checkHostSync(path.resolve(fileURLToPath(new URL('../', import.meta.url))), scratch);
    console.log('[PASS] Version bump and host integration sandboxes');
  } finally {
    await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}
