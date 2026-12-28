import { constants, copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { resolveLocalChromiumPath } from '../packages/verifier/src/chromium.js';
import { writeAtomicFile } from './atomic-file.js';

export interface SyncHostOptions {
  repoRoot?: string;
  checkOnly?: boolean;
  dryRun?: boolean;
  antigravityMcpPath?: string;
  codexConfigPath?: string;
  skillsTargetDir?: string;
  /** @deprecated Host MCP entries now use kaiwuExecutable. */
  nodeExecutable?: string;
  kaiwuExecutable?: string;
  allowMissingBinary?: boolean;
  chromeExecutable?: string | null;
  skipAntigravity?: boolean;
  skipCodex?: boolean;
  skipSkills?: boolean;
}

interface CodexMcpEntry {
  command: string;
  args: string[];
  cwd: string;
  startupTimeoutSec: number;
  toolTimeoutSec: number;
  env: Record<string, string>;
}

interface SyncStatus {
  path: string;
  changed: boolean;
  backupPath?: string;
  skipped?: boolean;
  detail?: string;
}

interface SyncHostResult {
  antigravity: SyncStatus;
  codex: SyncStatus;
  skills: SyncStatus;
}

const defaultRepoRoot = fileURLToPath(new URL('../', import.meta.url));
const serverName = 'kaiwu-mcp';
const skillName = 'kaiwu-workbench';
const tomlKey = /[A-Za-z0-9_-]+|'[^']*'|"(?:[^"\\]|\\.)*"/;
const dottedKey = `(?:${tomlKey.source})(?:[\t ]*\\.[\t ]*(?:${tomlKey.source}))*`;
const tomlHeader = new RegExp(`^[\t ]*\\[(\\[?)\\s*(${dottedKey})\\s*\\](\\]?)[\t ]*(?:#.*)?$`);

function quotedKey(key: string) {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key);
}

function tomlString(value: string) {
  // Literal strings preserve Windows backslashes. Basic strings cover apostrophes and control characters.
  return /['\u0000-\u0008\u000a-\u001f\u007f]/.test(value)
    ? JSON.stringify(value).replace(/\u007f/g, '\\u007f') : `'${value}'`;
}

function tomlFloat(value: number) {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`Invalid MCP timeout: ${value}`);
  const text = String(value);
  return /[.e]/i.test(text) ? text : `${text}.0`;
}

function headerPath(header: RegExpExecArray) {
  return (header[2]!.match(new RegExp(tomlKey.source, 'g')) ?? []).map((key) => {
    if (key.startsWith("'")) return key.slice(1, -1);
    if (key.startsWith('"')) {
      const basic = key.replace(/\\(?:\\|U[0-9A-Fa-f]{8})/g, (escape) => escape === '\\\\' ? escape
        : JSON.stringify(String.fromCodePoint(Number.parseInt(escape.slice(2), 16))).slice(1, -1));
      return JSON.parse(basic) as string;
    }
    return key;
  });
}

interface TomlLineState {
  multiline?: '"' | "'";
  arrayDepth: number;
}

function scanTomlLine(line: string, state: TomlLineState) {
  for (let index = 0; index < line.length; index++) {
    const char = line[index]!;
    if (state.multiline) {
      if (state.multiline === '"' && char === '\\') index++;
      else if (line.startsWith(state.multiline.repeat(3), index)) {
        while (line[index + 1] === state.multiline) index++;
        state.multiline = undefined;
      }
      continue;
    }
    if (char === '#') return index;
    if (char === '[') state.arrayDepth++;
    if (char === ']') state.arrayDepth--;
    if (char !== '"' && char !== "'") continue;
    if (line.startsWith(char.repeat(3), index)) {
      state.multiline = char;
      index += 2;
      continue;
    }
    while (++index < line.length && line[index] !== char) {
      if (char === '"' && line[index] === '\\') index++;
    }
  }
  return -1;
}

export function upsertCodexMcpToml(existingToml: string, name: string, entry: CodexMcpEntry): string {
  const base = `mcp_servers.${quotedKey(name)}`;
  const sections = [
    { header: `[${base}]`, values: [
      `command = ${tomlString(entry.command)}`,
      `args = [${entry.args.map(tomlString).join(', ')}]`,
      `cwd = ${tomlString(entry.cwd)}`,
      `startup_timeout_sec = ${tomlFloat(entry.startupTimeoutSec)}`,
      `tool_timeout_sec = ${tomlFloat(entry.toolTimeoutSec)}`,
    ] },
    { header: `[${base}.env]`, values: Object.entries(entry.env).map(([key, value]) =>
      `${quotedKey(key)} = ${tomlString(value)}`) },
  ];
  const newline = existingToml.match(/\r?\n/)?.[0] ?? '\n';
  const bom = existingToml.startsWith('\uFEFF') ? '\uFEFF' : '';
  const lines = existingToml.slice(bom.length).match(/[^\n]*\n|[^\n]+$/g) ?? [];
  const state: TomlLineState = { arrayDepth: 0 };
  const seen = new Set<number>();
  const output: string[] = [];
  let replacing = false;
  for (const raw of lines) {
    const line = raw.replace(/\r?\n$/, '');
    const header = state.multiline || state.arrayDepth !== 0 ? null : tomlHeader.exec(line);
    if (header && header[1] === header[3]) {
      const keys = headerPath(header);
      const isTarget = !header[1] && keys[0] === 'mcp_servers' && keys[1] === name;
      const index = !isTarget ? -1 : keys.length === 2 ? 0 : keys.length === 3 && keys[2] === 'env' ? 1 : -1;
      const section = sections[index];
      replacing = section !== undefined;
      output.push(raw);
      if (section) {
        if (seen.has(index)) throw new Error(`Duplicate Codex TOML table: ${section.header}`);
        seen.add(index);
        if (!raw.endsWith('\n')) output.push(newline);
        if (section.values.length) output.push(section.values.join(newline) + newline);
      }
      continue;
    }
    const startsInString = state.multiline !== undefined;
    const comment = scanTomlLine(line, state);
    if (!replacing || (!startsInString && (!line.trim() || /^\s*#/.test(line)))) output.push(raw);
    else if (comment >= 0) output.push((/^\s*/.exec(line)?.[0] ?? '') + line.slice(comment) + (raw.endsWith('\n') ? raw.slice(line.length) : newline));
  }
  if (state.multiline || state.arrayDepth !== 0) throw new Error('Codex TOML contains an unterminated string or array');

  let updated = output.join('');
  for (const [index, section] of sections.entries()) {
    if (seen.has(index)) continue;
    if (updated && !updated.endsWith('\n')) updated += newline;
    if (updated && !/\r?\n\r?\n$/.test(updated)) updated += newline;
    updated += [section.header, ...section.values].join(newline) + newline;
  }
  return bom + updated;
}

function jsonRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Expected an object in ${label}`);
  return value as Record<string, unknown>;
}

function upsertAntigravityMcp(source: string, entry: Omit<CodexMcpEntry, 'startupTimeoutSec' | 'toolTimeoutSec'>) {
  const bom = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  const config = source ? jsonRecord(JSON.parse(source.slice(bom.length)), 'Antigravity mcp_config.json') : {};
  const servers = config.mcpServers === undefined ? {} : jsonRecord(config.mcpServers, 'Antigravity mcpServers');
  const newline = source.match(/\r?\n/)?.[0] ?? '\n';
  const updated = JSON.stringify({ ...config, mcpServers: { ...servers, [serverName]: entry } }, null, 2);
  return bom + updated.replace(/\n/g, newline) + newline;
}

function backupConfig(file: string) {
  const now = Date.now();
  for (let offset = 0; ; offset++) {
    const timestamp = new Date(now + offset * 1000).toISOString().slice(0, 19).replace(/\D/g, '');
    const destination = `${file}.bak-${timestamp}`;
    try {
      copyFileSync(file, destination, constants.COPYFILE_EXCL);
      return destination;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}

function configPlan(file: string, skip: boolean | undefined, upsert: (source: string) => string) {
  const status: SyncStatus = { path: file, changed: false };
  if (skip) return { status: { ...status, skipped: true }, apply() {} };
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat && !stat.isFile()) throw new Error(`Expected a regular config file: ${file}`);
  const original = stat ? readFileSync(file, 'utf8') : '';
  const updated = upsert(original);
  status.changed = updated !== original;
  return {
    status,
    apply() {
      if (!status.changed) return;
      if (stat ? readFileSync(file, 'utf8') !== original : lstatSync(file, { throwIfNoEntry: false })) {
        throw new Error(`Configuration changed during sync: ${file}`);
      }
      mkdirSync(path.dirname(file), { recursive: true });
      if (stat) status.backupPath = backupConfig(file);
      writeAtomicFile(file, updated, stat && (stat.mode & 0o777));
    },
  };
}

type SkillEntry = { kind: 'directory' | 'link' } | { kind: 'file'; bytes: Buffer };

function skillEntries(root: string, source: boolean) {
  const entries = new Map<string, SkillEntry>();
  const stat = lstatSync(root, { throwIfNoEntry: false });
  if (!stat && !source) return entries;
  if (!stat?.isDirectory()) throw new Error(`Expected a skill directory: ${root}`);
  function visit(directory: string) {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const relative = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        entries.set(relative, { kind: 'directory' });
        visit(relative);
      } else if (entry.isFile()) {
        entries.set(relative, { kind: 'file', bytes: readFileSync(path.join(root, relative)) });
      } else if (entry.isSymbolicLink() && !source) {
        entries.set(relative, { kind: 'link' });
      } else {
        throw new Error(`Unsupported skill entry: ${path.join(root, relative)}`);
      }
    }
  }
  visit('');
  return entries;
}

function inside(directory: string, other: string) {
  const relative = path.relative(directory, other);
  return !relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function skillPlan(source: string, target: string, skip: boolean | undefined) {
  const status: SyncStatus = { path: target, changed: false };
  if (skip) return { status: { ...status, skipped: true }, apply() {} };
  if (inside(source, target) || inside(target, source)) throw new Error('Skill source and destination must be separate directories');
  const wanted = skillEntries(source, true);
  const current = skillEntries(target, false);
  const removed = [...current].filter(([file, entry]) => wanted.get(file)?.kind !== entry.kind).reverse();
  const updated = [...wanted].filter(([file, entry]) => {
    const existing = current.get(file);
    return entry.kind === 'file' ? existing?.kind !== 'file' || !entry.bytes.equals(existing.bytes) : existing?.kind !== entry.kind;
  });
  status.changed = updated.length > 0 || removed.length > 0;
  if (status.changed) status.detail = `${updated.length} to write, ${removed.length} to remove`;
  return {
    status,
    apply() {
      if (!status.changed) return;
      for (const [file, entry] of removed) {
        const destination = path.join(target, file);
        if (entry.kind === 'directory') rmdirSync(destination);
        else unlinkSync(destination);
      }
      for (const [file, entry] of updated) {
        const destination = path.join(target, file);
        if (entry.kind === 'directory') mkdirSync(destination, { recursive: true });
        if (entry.kind === 'file') {
          mkdirSync(path.dirname(destination), { recursive: true });
          writeAtomicFile(destination, entry.bytes);
        }
      }
    },
  };
}

export function syncHostIntegrations(options: SyncHostOptions = {}): SyncHostResult {
  const repoRoot = path.resolve(options.repoRoot ?? defaultRepoRoot);
  const binName = process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu';
  const kaiwuExecutable = path.resolve(repoRoot, options.kaiwuExecutable ?? path.join('cpp', 'bin', binName));
  const writing = !options.checkOnly && !options.dryRun;
  const syncMcp = !options.skipAntigravity || !options.skipCodex;
  if (writing && syncMcp && !options.allowMissingBinary && !statSync(kaiwuExecutable, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`[kaiwu] Native C++20 binary not found at ${kaiwuExecutable}. Run "pnpm build:cpp" first.`);
  }
  const gemini = path.join(homedir(), '.gemini', 'config');
  const chrome = syncMcp && options.chromeExecutable === undefined
    ? resolveLocalChromiumPath()
    : options.chromeExecutable;
  const entry = {
    command: kaiwuExecutable,
    args: ['mcp'],
    cwd: repoRoot,
    env: {
      KAIWU_REPO_ROOT: repoRoot,
      KAIWU_TEMPLATES_ROOT: path.join(repoRoot, 'apps', 'workbench', 'templates', 'v34'),
      ...(chrome ? { PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH: chrome } : {}),
    },
  };
  const antigravity = configPlan(path.resolve(options.antigravityMcpPath ?? path.join(gemini, 'mcp_config.json')),
    options.skipAntigravity, (original) => upsertAntigravityMcp(original, entry));
  const codex = configPlan(path.resolve(options.codexConfigPath ?? path.join(homedir(), '.codex', 'config.toml')),
    options.skipCodex, (original) => upsertCodexMcpToml(original, serverName, { ...entry, startupTimeoutSec: 30, toolTimeoutSec: 300 }));
  const skills = skillPlan(path.join(repoRoot, 'skills', skillName),
    path.resolve(options.skillsTargetDir ?? path.join(gemini, 'skills', skillName)), options.skipSkills);
  if (writing) {
    for (const plan of [antigravity, codex, skills]) plan.apply();
  }
  return { antigravity: antigravity.status, codex: codex.status, skills: skills.status };
}

export function printSyncResult(result: SyncHostResult, checkOnly = false, dryRun = false) {
  for (const [name, status] of Object.entries(result)) {
    const action = status.skipped ? 'skipped' : !status.changed ? 'unchanged' : checkOnly ? 'out of sync' : dryRun ? 'would update' : 'updated';
    const details = [status.detail, status.backupPath && `backupPath=${status.backupPath}`].filter(Boolean);
    console.log(`[${name}] ${action} ${status.path}${details.length ? ` (${details.join(', ')})` : ''}`);
  }
  if (checkOnly && Object.values(result).every(({ changed }) => !changed)) console.log('[PASS] Host integrations are in sync');
}

function main() {
  const { values } = parseArgs({ options: {
    check: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    'antigravity-mcp': { type: 'string' },
    'codex-config': { type: 'string' },
    'skills-dir': { type: 'string' },
    'skills-only': { type: 'boolean' },
  } });
  const checkOnly = values.check ?? false;
  const dryRun = values['dry-run'] ?? false;
  const result = syncHostIntegrations({
    checkOnly, dryRun, antigravityMcpPath: values['antigravity-mcp'], codexConfigPath: values['codex-config'], skillsTargetDir: values['skills-dir'],
    skipAntigravity: values['skills-only'], skipCodex: values['skills-only'],
  });
  printSyncResult(result, checkOnly, dryRun);
  if (checkOnly && Object.values(result).some(({ changed }) => changed)) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    main();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}
