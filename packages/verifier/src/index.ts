import { execFile, fork, type ChildProcess } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  collectorAttestationPayload, computeObservationCoreHash, computeVisualContractHash, EUContractGraphSchema,
  RuntimeObservationSchema, type EUContractGraph, type ProbeCapability, type RuntimeObservation,
} from '@kaiwu/core-contracts';
import { ensureTrustRoot, readTrustRootPublicKey, resolveTrustRootDir, verifyCanonicalSignature } from '@kaiwu/core-contracts/node-signing';
import { isPathInside, localPath, resolveLocalChromiumPath } from './chromium.js';
import { createObservation, DEFAULT_TIMEOUT_MS, markMissing, runtimeCapabilities, VERIFIER_REV } from './observation.js';
import { auditSourceTree } from './static-ast.js';

export { readTrustRootPublicKey, resolveLocalChromiumPath, VERIFIER_REV };
export type { GlyphStabilitySample } from './browser-probe.js';
export { installBrowserProbeOnPage, measureGlyphStability } from './phase-probes.js';

export interface VerifyRunOptions {
  contract: EUContractGraph;
  artifactDir: string;
  sourceDir?: string;
  artifactHash: string;
  trustRootDir?: string;
  timeoutMs?: number;
  executablePath?: string;
  includeKitSliderExtremes?: boolean;
  shotsDir?: string;
  selectedProbes?: ProbeCapability[];
  baseObservation?: RuntimeObservation | null;
}

export interface VerifierRunner {
  runIsolated(options: VerifyRunOptions): Promise<RuntimeObservation>;
  runStaticAstAudit(sourceDir: string, contract: EUContractGraph): Promise<RuntimeObservation['astAudit']>;
}

const INHERITED_ENV_KEYS = ['SystemRoot', 'SystemDrive', 'WINDIR', 'Path', 'PATH', 'ComSpec', 'PATHEXT', 'LANG', 'LC_ALL'] as const;

function workerEnvironment(scratch: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    TEMP: scratch, TMP: scratch, TMPDIR: scratch, TSX_DISABLE_CACHE: '1',
    XDG_CONFIG_HOME: scratch, XDG_CACHE_HOME: scratch,
  };
  for (const name of INHERITED_ENV_KEYS) {
    if (process.env[name] !== undefined) env[name] = process.env[name];
  }
  return env;
}

async function writableShotsDir(rawPath: string | undefined, trustRootDir: string) {
  if (rawPath === undefined) return undefined;
  try {
    const trustRoot = await realpath(trustRootDir);
    const safe = (candidate: string) =>
      !candidate.includes('*') && !isPathInside(candidate, trustRoot) && !isPathInside(trustRoot, candidate);
    const directory = localPath(rawPath);
    if (!safe(directory)) return undefined;
    await mkdir(directory, { recursive: true });
    const canonical = await realpath(directory);
    if (!safe(canonical)) return undefined;
    await access(canonical, constants.W_OK);
    return canonical;
  } catch {
    return undefined;
  }
}

async function terminateWorker(child: ChildProcess, browserPid: number | undefined) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (process.platform === 'win32') {
    const taskkill = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    await new Promise<void>((done) =>
      execFile(taskkill, ['/pid', String(child.pid), '/T', '/F'], { timeout: 2_000, windowsHide: true }, () => done()),
    );
  } else if (browserPid !== undefined) {
    try { process.kill(-browserPid, 'SIGKILL'); } catch { /* Chromium already exited */ }
  }
  if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
}

function validateWorkerObservation(
  raw: unknown,
  fallback: RuntimeObservation,
  options: VerifyRunOptions,
  visualContractHash: string,
  trustRoot: ReturnType<typeof readTrustRootPublicKey>,
): RuntimeObservation {
  const parsed = RuntimeObservationSchema.safeParse(raw);
  if (!parsed.success) throw new Error(`Invalid worker observation: ${parsed.error.message}`);
  const obs = parsed.data;
  if (
    obs.schemaVersion !== fallback.schemaVersion || obs.contractHash !== fallback.contractHash ||
    obs.artifactHash !== fallback.artifactHash || obs.verifierRev !== VERIFIER_REV
  ) {
    throw new Error('Worker observation does not match this verification run');
  }
  if (obs.reusedFromObservationHash != null || obs.reusedProbes?.length) {
    const selected = new Set<string>(options.selectedProbes);
    if (
      !selected.size || !obs.reusedProbes?.length || !obs.reusedFromObservationHash ||
      obs.reusedFromObservationHash !== options.baseObservation?.observationHash ||
      obs.reusedProbes.some((probe) => selected.has(probe))
    ) {
      throw new Error('Worker probe reuse does not match the requested parent observation and probe selection');
    }
  }
  const att = obs.collectorAttestation;
  if (!att || att.keyId !== trustRoot.keyId || att.signedAt !== obs.observedAt || obs.observationHash !== computeObservationCoreHash(obs)) {
    throw new Error('Invalid worker collector attestation or observation hash');
  }
  const sig = verifyCanonicalSignature(collectorAttestationPayload(obs, visualContractHash), att, trustRoot.publicKeyPem);
  if (!sig.ok) throw new Error(`Worker collector attestation verification failed: ${sig.reason}`);
  return obs;
}

function observeChild(
  child: ChildProcess,
  options: VerifyRunOptions,
  timeoutMs: number,
  trustRoot: ReturnType<typeof readTrustRootPublicKey>,
): Promise<RuntimeObservation> {
  return new Promise((resolve) => {
    const fallback = createObservation(options);
    const visualContractHash = computeVisualContractHash(options.contract);
    let result: RuntimeObservation | undefined;
    let browserPid: number | undefined;
    let failure: unknown;
    let stderr = '';
    let termination: Promise<void> | undefined;

    child.stderr?.setEncoding('utf8').on('data', (chunk: string) => { stderr = (stderr + chunk).slice(-6_000); });
    child.stdout?.resume();
    child.on('message', (msg: unknown) => {
      if (!msg || typeof msg !== 'object') return;
      if ('browserPid' in msg && typeof msg.browserPid === 'number' && Number.isSafeInteger(msg.browserPid) && msg.browserPid > 0) {
        browserPid = msg.browserPid;
      }
      if ('observation' in msg) {
        try {
          result = validateWorkerObservation(msg.observation, fallback, options, visualContractHash, trustRoot);
        } catch (error) {
          failure = error;
        }
      }
    });

    const timer = setTimeout(() => {
      failure = new Error(`Verifier exceeded its ${timeoutMs} ms deadline`);
      termination = terminateWorker(child, browserPid);
    }, timeoutMs);

    child.once('error', (error) => { failure ??= error; });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      void (termination ?? Promise.resolve()).then(() => {
        if (code === 0 && result && !failure) return resolve(result);
        const reason = failure ?? new Error(`Verifier worker exited with ${signal ?? code} before returning an observation`);
        markMissing(fallback, reason, 'static-ast', ...runtimeCapabilities(options));
        if (stderr && !termination) fallback.consoleErrors.push(stderr.trim());
        resolve(fallback);
      });
    });
    child.send(options, (error) => {
      if (error) {
        failure ??= error;
        termination ??= terminateWorker(child, browserPid);
      }
    });
  });
}

async function runIsolated(input: VerifyRunOptions): Promise<RuntimeObservation> {
  EUContractGraphSchema.parse(input.contract);
  if (!input.artifactHash) throw new Error('artifactHash is required');
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new Error('timeoutMs must be a positive timer duration in milliseconds');
  }
  let scratch: string | undefined;
  try {
    const { trustRootDir, keyId, publicKeyPem } = ensureTrustRoot(localPath(resolveTrustRootDir(input.trustRootDir)));
    const shotsDir = await writableShotsDir(input.shotsDir, trustRootDir);
    const options: VerifyRunOptions = {
      ...input,
      trustRootDir,
      shotsDir,
      artifactDir: localPath(input.artifactDir),
      sourceDir: input.sourceDir === undefined ? undefined : localPath(input.sourceDir),
      executablePath: input.executablePath === undefined ? resolveLocalChromiumPath() : localPath(input.executablePath),
    };
    scratch = await mkdtemp(join(tmpdir(), 'kaiwu-verifier-'));
    const workerEntry = fileURLToPath(new URL('./worker-entry.ts', import.meta.url));
    const loader = pathToFileURL(createRequire(import.meta.url).resolve('tsx/esm')).href;
    const child = fork(workerEntry, [], {
      cwd: scratch,
      env: workerEnvironment(scratch),
      execArgv: [
        '--permission', '--allow-fs-read=*', `--allow-fs-write=${scratch}`,
        ...(shotsDir === undefined ? [] : [`--allow-fs-write=${shotsDir}`]),
        '--allow-child-process', '--allow-worker', '--import', loader,
      ],
      silent: true,
      windowsHide: true,
    });
    return await observeChild(child, options, timeoutMs, { keyId, publicKeyPem });
  } catch (error) {
    const result = createObservation(input);
    markMissing(result, error, 'static-ast', ...runtimeCapabilities(input));
    return result;
  } finally {
    if (scratch) await rm(scratch, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
  }
}

export function createVerifierRunner(): VerifierRunner {
  return {
    runIsolated,
    runStaticAstAudit: (sourceDir, _contract) => auditSourceTree(localPath(sourceDir)),
  };
}
