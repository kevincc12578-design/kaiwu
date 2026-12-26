import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { accessSync, constants, existsSync, linkSync, mkdirSync, readFileSync, readdirSync,
  renameSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const worker = fileURLToPath(new URL('seethrough_worker.py', import.meta.url));
const depthWorker = fileURLToPath(new URL('depth_worker.py', import.meta.url));
const providers = ['auto', 'gflow-nano-pro', 'colab-depth-anything'];
const archive = 'live2d-parts.tar.gz';
const failure = (code, message, details) => Object.assign(new Error(message), { code, details });

function executable(name) {
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(directory)) continue;
    const candidate = join(directory, process.platform === 'win32' ? name + '.exe' : name);
    try {
      accessSync(candidate, constants.X_OK);
      if (statSync(candidate).isFile()) return candidate;
    } catch { /* Continue searching PATH. */ }
  }
}

function run(argv, seconds, signal) {
  return new Promise((accept, reject) => {
    const child = spawn(argv[0], argv.slice(1), {
      windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal,
      env: { ...process.env, PYTHONUTF8: '1' },
    });
    let tail = '';
    const record = chunk => { tail = (tail + chunk).slice(-8192); };
    child.stdout.on('data', record);
    child.stderr.on('data', record);
    const timer = setTimeout(() => child.kill('SIGKILL'), seconds * 1000);
    child.on('error', reject);
    child.on('close', status => {
      clearTimeout(timer);
      if (status === 0) return accept(tail);
      if (/No module named ['"]PIL['"]/.test(tail))
        return reject(failure('PILLOW_UNAVAILABLE', 'Install Pillow for the local Python interpreter.'));
      const auth = /invalid_grant|unauthori[sz]ed|\b401\b|oauth|credentials|authentication|accounts\.google\.com/i.test(tail);
      const code = auth ? 'COLAB_AUTH_REQUIRED' : child.killed ? 'COLAB_TIMEOUT' : 'COLAB_FAILED';
      // Never relay a raw CLI log (it can contain credentials or a sign-in URL).
      const error = failure(code, auth ? 'Authenticate the local Colab CLI.' : argv[3] + ' failed');
      error.quota = /backend rejected accelerator|\b400\b/i.test(tail) && !auth;
      reject(error);
    });
  });
}

function buildPlan(options, input, out, colab, python, size) {
  const depthOnly = options['depth-only'] ?? false;
  const includeDepthMap = options['include-depth'];
  const depthProvider = options['depth-provider'];
  if (!providers.includes(depthProvider) || (depthOnly && !includeDepthMap))
    throw failure('INVALID_ARGUMENT', 'Invalid depth provider or conflicting depth flags.');
  const gflow = executable('gflow');
  // Reuse the decomposition GPU when possible. Never retry a paid request on another service.
  const selected = depthProvider === 'auto'
    ? (depthOnly && gflow ? 'gflow-nano-pro' : 'colab-depth-anything') : depthProvider;
  const depthSource = includeDepthMap ? selected : null;
  const needsColab = !depthOnly || depthSource === 'colab-depth-anything';
  if (!options['dry-run']) {
    if (needsColab && !colab) throw failure('COLAB_UNAVAILABLE', 'Colab CLI not found on PATH.');
    if (depthSource === 'gflow-nano-pro' && !gflow) throw failure('GFLOW_UNAVAILABLE', 'gflow not found on PATH.');
  }
  const gpu = options.gpu;
  const sessionName = options.session ?? 'kw37-st-' + randomBytes(4).toString('hex');
  if (!/^kw37-st-[a-f0-9]{8}$/.test(sessionName) || !['L4', 'T4', 'A100'].includes(gpu))
    throw failure('INVALID_ARGUMENT', 'Invalid dedicated session or GPU.');
  // Colab CLI 0.8 new can overwrite a name. Never use the user's default session store.
  const nonce = randomUUID();
  const config = join(homedir(), '.config', 'colab-cli', 'kaiwu', nonce, 'sessions.json');
  const stage = join(dirname(out), '.kw37-st-' + nonce);
  const cmd = (command, ...args) => [colab ?? 'colab', '--config', config, command, '-s', sessionName, ...args];
  const setup = needsColab ? [cmd('new', '--gpu', gpu), cmd('upload', input, '/content/in.png')] : [];
  const pack = depthOnly ? [] : [
    cmd('exec', '-f', worker, '--timeout', '1800', '--env', 'KW_INPUT=/content/in.png',
      '--env', 'KW_OUT=/content/out', '--env', 'KW_RESOLUTION=1280',
      '--env', 'KW_NAME_HEX=' + Buffer.from(basename(input)).toString('hex')),
    cmd('download', '/content/out/' + archive, join(stage, archive)),
    [python, '-B', worker, '--verify-pack', '--input', input, '--out-dir', stage,
      '--archive-sha256', '<KW_PACK_SHA256>'],
  ];
  const png = join(stage, 'depth.png');
  const verify = [python, '-B', depthWorker, '--verify-depth', '--input', input, '--depth', png];
  const depth = [];
  if (depthSource === 'colab-depth-anything') {
    depth.push(cmd('exec', '-f', depthWorker, '--timeout', '1800', '--env', 'KW_INPUT=/content/in.png',
      '--env', 'KW_DEPTH=/content/depth.png'), cmd('download', '/content/depth.png', png), verify);
  } else if (depthSource === 'gflow-nano-pro') {
    const ratios = { '16:9': 16/9, '4:3': 4/3, '1:1': 1, '3:4': 3/4, '9:16': 9/16 };
    const distance = ratio => Math.abs(Math.log(size.width / size.height / ratios[ratio]));
    const aspect = Object.keys(ratios).sort((a, b) => distance(a) - distance(b))[0];
    const raw = join(stage, 'gflow.png');
    depth.push([gflow ?? 'gflow', 'image', 'gen',
      'Convert the reference into a dense grayscale depth map. White near, black far. Preserve framing and exact contours. No texture, lighting, text or borders.',
      '--ref', input, '--model', 'nano-pro', '--aspect', aspect, '--count', '1', '--out-file', raw, '--json'],
      [...verify, '--normalize', raw]);
  }
  const commands = [...setup, ...pack, ...depth];
  const plan = { includeDepthMap, depthOnly, depthProvider, depthSource, needsColab, commands, stage, out };
  if (!needsColab) return { ...plan, finally: { action: 'none' }, fallback: null };
  return { ...plan, sessionName, gpu, config,
    fallback: gpu === 'L4' ? cmd('new', '--gpu', 'T4') : null,
    finally: { action: gpu === 'T4' ? 'stop' : 'retain', stop: cmd('stop'),
      policy: 'Stop T4. Retain L4/A100 pending user confirmation, including on failure.' } };
}

async function generateDepth(plan, invoke, signal, session) {
  const { commands, depthSource, stage, out } = plan;
  let expected;
  if (depthSource === 'colab-depth-anything') {
    const receipt = await invoke(commands.at(-3), 2100, signal);
    expected = /KW_DEPTH_SHA256=([a-f0-9]{64})/.exec(receipt)?.[1];
    if (!expected) throw failure('COLAB_FAILED', 'Missing remote depth checksum.');
    session.gpuModel = /KW_DEPTH_GPU=([^\r\n]+)/.exec(receipt)?.[1] ?? session.gpuModel;
    await invoke(commands.at(-2), 300, signal);
  } else {
    try {
      await invoke(commands.at(-2), 1800, signal);
    } catch {
      throw failure('GFLOW_FAILED', 'gflow nano-pro depth generation failed. Check job status before retrying.');
    }
  }
  let stats;
  try {
    stats = JSON.parse(await invoke(commands.at(-1), 180, signal));
    if (!stats.ok || !stats.sha256 || (expected && stats.sha256 !== expected)) throw new Error();
  } catch {
    throw failure('INVALID_DEPTH_MAP', 'Invalid depth PNG, checksum, contrast or edge alignment.');
  }
  if (depthSource === 'gflow-nano-pro') rmSync(join(stage, 'gflow.png'));
  return { depthMapPath: join(out, 'depth.png'), depthSource, depthMap: { ...stats, file: 'depth.png', source: depthSource } };
}

export async function executePlan(plan, invoke = run) {
  const { commands, sessionName, config, stage, out, needsColab } = plan;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const session = needsColab ? { sessionName, config, gpu: plan.gpu, status: 'allocation-unconfirmed' } : undefined;
  let problem;
  let result;
  if (needsColab) {
    mkdirSync(dirname(dirname(config)), { recursive: true, mode: 0o700 });
    mkdirSync(dirname(config), { mode: 0o700 });
  }
  mkdirSync(stage, { mode: 0o700 });
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  try {
    if (needsColab) {
      // Do not interrupt an assignment before the CLI has persisted its endpoint.
      try {
        await invoke(commands[0], 180);
      } catch (error) {
        if (!plan.fallback || !error.quota || controller.signal.aborted || existsSync(config)) throw error;
        session.gpu = 'T4';
        session.fallbackReason = 'L4_QUOTA_REJECTED';
        await invoke(plan.fallback, 180);
      }
      session.status = 'retained';
      controller.signal.throwIfAborted();
      await invoke(commands[1], 300, controller.signal);
    }
    result = { ok: true, session };
    const files = [];
    if (!plan.depthOnly) {
      const receipt = await invoke(commands[2], 5400, controller.signal);
      const digest = /KW_PACK_SHA256=([a-f0-9]{64})/.exec(receipt)?.[1];
      if (!digest) throw failure('COLAB_FAILED', 'Worker did not return an archive checksum.');
      await invoke(commands[3], 900, controller.signal);
      try {
        await invoke([...commands[4].slice(0, -1), digest], 180, controller.signal);
      } catch {
        throw failure('INVALID_PACK', 'Archive, manifest, PSD or part verification failed.');
      }
      const manifest = JSON.parse(readFileSync(join(stage, 'manifest.json'), 'utf8'));
      session.gpuModel = manifest.colabGpuUsed;
      files.push(...manifest.parts.map(p => p.file), manifest.psdFile, archive, 'manifest.json');
      Object.assign(result, { archiveSha256: digest, manifestPath: join(out, 'manifest.json'),
        psdPath: join(out, manifest.psdFile), parts: manifest.parts });
    }
    if (plan.includeDepthMap) {
      Object.assign(result, await generateDepth(plan, invoke, controller.signal, session));
      files.push('depth.png');
    }
    if (existsSync(out)) {
      // Windows cannot rename over an empty directory. Move verified members exclusively.
      for (const file of files)
        linkSync(join(stage, file), join(out, file));
    } else renameSync(stage, out);
  } catch (error) {
    problem = error;
  } finally {
    // A private config also makes cleanup safe after a partially failed allocation.
    if (session?.status === 'allocation-unconfirmed' && !existsSync(config)) {
      rmSync(dirname(config), { recursive: true, force: true });
    } else if (session?.gpu === 'T4') {
      try {
        const reply = await invoke(plan.finally.stop, 120);
        if (/not found/i.test(reply)) throw new Error('Stop unconfirmed');
        session.status = 'stopped';
        rmSync(dirname(config), { recursive: true, force: true });
      } catch {
        session.status = 'stop-unconfirmed';
        problem = failure('COLAB_STOP_FAILED', 'Check private session before retrying.',
          { cause: problem?.code });
      }
    }
    process.off('SIGINT', cancel);
    process.off('SIGTERM', cancel);
    rmSync(stage, { recursive: true, force: true });
  }
  if (problem) throw failure(problem.code ?? 'COLAB_FAILED', problem.message, { ...problem.details, session });
  return result;
}

async function main() {
  const { values } = parseArgs({ allowNegative: true,
    args: process.argv.slice(2).map(arg => arg === '--include-depth=false' ? '--no-include-depth'
      : arg === '--include-depth=true' ? '--include-depth' : arg), options: {
    'include-depth': { type: 'boolean', default: true }, 'depth-only': { type: 'boolean' },
    'depth-provider': { type: 'string', default: 'auto' },
    input: { type: 'string' }, out: { type: 'string' }, gpu: { type: 'string', default: 'L4' },
    session: { type: 'string' }, 'dry-run': { type: 'boolean' }, json: { type: 'boolean' },
  } });
  const python = executable('python') ?? executable('python3');
  if (!python) throw failure('PYTHON_UNAVAILABLE', 'Python 3.11+ with Pillow required.');
  const input = resolve(values.input ?? '');
  let size;
  try {
    size = JSON.parse(await run([python, '-B', worker, '--probe', '--input', input], 30));
  } catch (error) {
    if (error.code === 'PILLOW_UNAVAILABLE') throw error;
    throw failure('INVALID_IMAGE', 'Expected a readable PNG, JPEG or WebP file.');
  }
  if (!values.out) throw failure('INVALID_ARGUMENT', '--out is required.');
  const colab = executable('colab');
  const out = resolve(values.out);
  const plan = buildPlan(values, input, out, colab, python, size);
  if (values['dry-run']) return { ok: true, dryRun: true, ...plan, plan };
  if (existsSync(out) && (!statSync(out).isDirectory() || readdirSync(out).length))
    throw failure('OUTPUT_CONFLICT', 'Choose a new or empty output directory.');
  mkdirSync(dirname(out), { recursive: true });
  return executePlan(plan);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().then(result => console.log(JSON.stringify(result))).catch(error => {
    console.error(JSON.stringify({ ok: false, error: {
      code: error.code ?? 'COLAB_FAILED', message: error.message, details: error.details,
    } }));
    process.exitCode = 1;
  });
}
