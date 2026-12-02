#!/usr/bin/env node
import { readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { KaiwuRuntimeDeps } from './runtime.js';

const usage = [
  'kaiwu registry list',
  'kaiwu templates list',
  'kaiwu add <slug> --out <dir>',
  'kaiwu verify --contract <file> --artifact <dir> [--source <dir>]',
  'kaiwu mcp',
  '',
  'KAIWU_RUNTIME_MODULE selects the local module that supplies the runtime services.',
].join('\n');

function parseFlags(args: string[], required: string[], optional: string[] = []) {
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const key = args[index]!;
    const value = args[index + 1];
    if ((!required.includes(key) && !optional.includes(key)) || values.has(key) || !value || value.startsWith('--')) {
      throw new Error('Invalid flag: ' + key + '\n' + usage);
    }
    values.set(key, value);
  }
  for (const key of required) if (!values.has(key)) throw new Error('Missing flag: ' + key + '\n' + usage);
  return values;
}

export async function runKaiwuCli(
  args: string[],
  deps: KaiwuRuntimeDeps,
  write: (line: string) => void = (line) => process.stdout.write(line),
): Promise<void> {
  const [command, ...rest] = args;
  const print = (data: object) => { write(JSON.stringify(data, null, 2) + '\n'); };
  switch (command) {
    case undefined:
    case '--help':
    case '-h':
      write(usage + '\n');
      return;
    case 'registry':
      if (rest.length !== 1 || rest[0] !== 'list') break;
      print(await deps.registrySearch({}));
      return;
    case 'templates':
      if (rest.length !== 1 || rest[0] !== 'list') break;
      print(await deps.templatesList({}));
      return;
    case 'add': {
      const [slug, ...flags] = rest;
      if (!slug || !/^(?:@kaiwu\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) break;
      const options = parseFlags(flags, ['--out']);
      print(await deps.installComponents({
        componentIds: [slug.startsWith('@kaiwu/') ? slug : '@kaiwu/' + slug],
        recipeId: 'pro-workbench', outDir: resolve(options.get('--out')!),
      }));
      return;
    }
    case 'verify': {
      const options = parseFlags(rest, ['--contract', '--artifact'], ['--source']);
      const { EUContractGraphSchema, ScopedProofWitnessSchema } = await import('@kaiwu/core-contracts');
      const contract = EUContractGraphSchema.parse(JSON.parse(await readFile(resolve(options.get('--contract')!), 'utf8')));
      const artifactDir = resolve(options.get('--artifact')!);
      const witness = await deps.verifyRun({ contract, artifactDir, sourceDir: resolve(options.get('--source') ?? artifactDir) });
      print(ScopedProofWitnessSchema.parse(witness));
      return;
    }
    case 'mcp': {
      if (rest.length) break;
      const { startKaiwuMcpServer } = await import('./server.js');
      await startKaiwuMcpServer(deps);
      return;
    }
  }
  throw new Error('Invalid Kaiwu command\n' + usage);
}

async function executable() {
  // The workspace publishes a .ts bin. Load its .js-specifier imports even when invoked as plain node.
  const { register } = await import('tsx/esm/api');
  register();
  const { createKaiwuRuntimeDeps } = await import('./runtime.js');
  const modulePath = process.env.KAIWU_RUNTIME_MODULE;
  let deps: Partial<KaiwuRuntimeDeps> | undefined;
  if (modulePath) {
    const runtime = await import(pathToFileURL(resolve(modulePath)).href) as {
      createKaiwuRuntimeDeps?: () => KaiwuRuntimeDeps | Promise<KaiwuRuntimeDeps>;
      default?: Partial<KaiwuRuntimeDeps>;
    };
    deps = runtime.createKaiwuRuntimeDeps ? await runtime.createKaiwuRuntimeDeps() : runtime.default;
    if (!deps || typeof deps !== 'object') throw new Error('Invalid Kaiwu runtime module: ' + modulePath);
  } else {
    const { createLiveKaiwuRuntimeDeps } = await import('./live-runtime.js');
    deps = createLiveKaiwuRuntimeDeps();
  }
  await runKaiwuCli(process.argv.slice(2), createKaiwuRuntimeDeps(deps));
}

if (process.argv[1] && pathToFileURL(await realpath(process.argv[1]).catch(() => resolve(process.argv[1]!))).href === import.meta.url) {
  try {
    await executable();
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  }
}
