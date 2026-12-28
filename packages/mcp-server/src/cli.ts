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
  'kaiwu eu archetypes [--meta-slot <slot>]',
  'kaiwu eu verify --file <assembly.eu3.json>',
  'kaiwu eu compile --file <assembly.eu3.json> [--target dual|react-source|single-file-html] [--out <dir>] [--font-mode inline|link|external|none] [--render-mode prerender|csr] [--register] [--data-dir <dir>] [--expected-base-revision <rev>] [--expected-content-digest <sha256>] [--control-origin <origin>] [--verify] [--shots-dir <dir>]',
  'kaiwu mcp [--legacy]',
  '',
  'KAIWU_RUNTIME_MODULE selects the local module that supplies the runtime services.',
].join('\n');

function parseFlags(args: string[], required: string[], optional: string[] = [], switches: string[] = []) {
  const values = new Map<string, string>();
  const toggles = new Set<string>();
  const allowedValues = new Set([...required, ...optional]);
  const allowedSwitches = new Set(switches);

  for (let i = 0; i < args.length; i += 1) {
    const key = args[i]!;
    if (allowedSwitches.has(key) && !toggles.has(key)) {
      toggles.add(key);
      continue;
    }
    const value = args[i + 1];
    if (!allowedValues.has(key) || values.has(key) || !value || value.startsWith('--')) {
      throw new Error(`Invalid flag: ${key}\n${usage}`);
    }
    values.set(key, value);
    i += 1;
  }
  for (const key of required) {
    if (!values.has(key)) throw new Error(`Missing flag: ${key}\n${usage}`);
  }
  return { values, toggles };
}

export async function runKaiwuCli(
  args: string[],
  deps: KaiwuRuntimeDeps,
  write: (line: string) => void = (line) => process.stdout.write(line),
): Promise<void> {
  const [command, ...rest] = args;
  const print = (data: object) => write(`${JSON.stringify(data, null, 2)}\n`);

  switch (command) {
    case undefined:
    case '--help':
    case '-h':
      write(`${usage}\n`);
      return;
    case 'registry':
      if (rest.length === 1 && rest[0] === 'list') { print(await deps.registrySearch({})); return; }
      break;
    case 'templates':
      if (rest.length === 1 && rest[0] === 'list') { print(await deps.templatesList({})); return; }
      break;
    case 'add': {
      const [slug, ...flags] = rest;
      if (!slug || !/^(?:@kaiwu\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) break;
      const { values } = parseFlags(flags, ['--out']);
      print(await deps.installComponents({
        componentIds: [slug.startsWith('@kaiwu/') ? slug : `@kaiwu/${slug}`],
        recipeId: 'pro-workbench',
        outDir: resolve(values.get('--out')!),
      }));
      return;
    }
    case 'verify': {
      const { values } = parseFlags(rest, ['--contract', '--artifact'], ['--source']);
      const { EUContractGraphSchema, ScopedProofWitnessSchema } = await import('@kaiwu/core-contracts');
      const contract = EUContractGraphSchema.parse(JSON.parse(await readFile(resolve(values.get('--contract')!), 'utf8')));
      const artifactDir = resolve(values.get('--artifact')!);
      const witness = await deps.verifyRun({ contract, artifactDir, sourceDir: resolve(values.get('--source') ?? artifactDir) });
      print(ScopedProofWitnessSchema.parse(witness));
      return;
    }
    case 'eu': {
      const [subcommand, ...subArgs] = rest;
      const { runEuArchetypesList, runEuAssemblyCompile, runEuAssemblyVerify } = await import('./eu-assembly-tools.js');
      if (subcommand === 'archetypes') {
        const { values } = parseFlags(subArgs, [], ['--meta-slot', '--media-family']);
        const metaSlot = values.get('--meta-slot') as NonNullable<Parameters<typeof runEuArchetypesList>[0]>['metaSlot'];
        const mediaFamily = values.get('--media-family') as NonNullable<Parameters<typeof runEuArchetypesList>[0]>['mediaFamily'];
        print(runEuArchetypesList({ ...(metaSlot ? { metaSlot } : {}), ...(mediaFamily ? { mediaFamily } : {}) }));
        return;
      }
      if (subcommand === 'verify') {
        const { values } = parseFlags(subArgs, ['--file']);
        print(await runEuAssemblyVerify({ assemblyPath: resolve(values.get('--file')!) }));
        return;
      }
      if (subcommand === 'compile') {
        const { values, toggles } = parseFlags(
          subArgs,
          ['--file'],
          ['--target', '--out', '--font-mode', '--render-mode', '--skin', '--theme', '--data-dir', '--shots-dir',
            '--expected-base-revision', '--expected-content-digest', '--control-origin'],
          ['--register', '--verify'],
        );
        type CompileIn = Parameters<typeof runEuAssemblyCompile>[0];
        const optPath = (flag: string) => (values.has(flag) ? resolve(values.get(flag)!) : undefined);
        print(await runEuAssemblyCompile(
          {
            assemblyPath: resolve(values.get('--file')!),
            target: (values.get('--target') as CompileIn['target']) ?? 'dual',
            ...(optPath('--out') ? { outDir: optPath('--out') } : {}),
            fontMode: (values.get('--font-mode') as CompileIn['fontMode']) ?? 'inline',
            renderMode: (values.get('--render-mode') as CompileIn['renderMode']) ?? 'prerender',
            ...(values.has('--skin') ? { skin: values.get('--skin') as CompileIn['skin'] } : {}),
            ...(values.has('--theme') ? { theme: values.get('--theme') as CompileIn['theme'] } : {}),
            ...(toggles.has('--register') ? { registerInWorkbench: true } : {}),
            expectedBaseRevision: values.get('--expected-base-revision'),
            expectedContentDigest: values.get('--expected-content-digest'),
            controlOrigin: values.get('--control-origin'),
            ...(optPath('--data-dir') ? { dataDir: optPath('--data-dir') } : {}),
            ...(toggles.has('--verify') ? { runVerify: true } : {}),
            ...(optPath('--shots-dir') ? { shotsDir: optPath('--shots-dir') } : {}),
          },
          { dataDir: deps.dataDir, trustRootDir: deps.trustRootDir },
        ));
        return;
      }
      break;
    }
    case 'mcp': {
      const legacy = rest.length === 1 && rest[0] === '--legacy';
      if (rest.length && !legacy) break;
      const { startKaiwuMcpServer } = await import('./server.js');
      await startKaiwuMcpServer(deps, { legacy });
      return;
    }
  }
  throw new Error(`Invalid Kaiwu command\n${usage}`);
}

async function executable() {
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
    if (!deps || typeof deps !== 'object') throw new Error(`Invalid Kaiwu runtime module: ${modulePath}`);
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
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
