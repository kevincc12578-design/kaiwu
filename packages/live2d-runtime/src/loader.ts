import { createPlayer, type WebFramework } from './web.js';

export interface CheckedFile {
  path: string;
  sha256: string;
  kind: 'material' | 'model' | 'texture' | 'voice';
}

// Supplied by a trusted host, never deserialized from model metadata.
export interface PreviewGrant {
  entry: string;
  package: {
    files: readonly CheckedFile[];
    groups: readonly { name: string; target: string; ids: string[] }[];
  };
  sdk: string;
  core: number;
  expiresAt: number; // UTC milliseconds
  revoked: AbortSignal;
  read(file: Readonly<CheckedFile>, signal: AbortSignal): Promise<ArrayBuffer>;
}

export interface PreviewHost {
  still: HTMLElement;
  canvas: HTMLCanvasElement;
  status: HTMLElement;
  authorize(signal: AbortSignal): Promise<PreviewGrant | null>;
  framework?: WebFramework;
  lipSync?: { manual?: Parameters<ReturnType<typeof createPlayer>['bind']>[1] };
}

interface References {
  Moc: string;
  Textures: string[];
  Motions?: Record<string, { File: string; Sound?: string }[]>;
  Expressions?: { Name: string; File: string }[];
  Physics?: string;
  Pose?: string;
}

class Failure extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new Failure(message);
}

async function unpack(grant: PreviewGrant, signal: AbortSignal) {
  const entry = grant.entry;
  const files = new Map<string, CheckedFile>();
  for (const item of grant.package.files) {
    const f = Object.freeze({ ...item });
    check(f.path.split('/').every(p => p && !/[. ]$|[\\:%?#<>"|*\x00-\x1f]/.test(p))
      && /^[a-f0-9]{64}$/.test(f.sha256), '预检清单无效');
    const old = files.get(f.path);
    check(!old || (old.sha256 === f.sha256 && old.kind === f.kind), '清单冲突');
    files.set(f.path, f);
  }
  const bytes = new Map<string, ArrayBuffer>();
  async function read(path: string, kind: CheckedFile['kind']) {
    const f = files.get(path);
    check(f?.kind === kind, '资源未预检 · ' + path);
    const cached = bytes.get(path);
    if (cached) return cached;
    signal.throwIfAborted();
    let data: ArrayBuffer;
    try {
      data = (await grant.read(f, signal)).slice(0);
    } catch {
      throw new Failure('资源缺失 · ' + path);
    }
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    signal.throwIfAborted();
    check(Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') === f.sha256,
      '摘要不符 · ' + path);
    bytes.set(path, data);
    return data;
  }

  check(entry.endsWith('.model3.json'), '入口无效');
  const json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await read(entry, 'material')));
  const refs: References = json.FileReferences;
  check(json.Version === 3 && Array.isArray(refs.Textures) && refs.Textures.length, '模型配置无效');
  const base = entry.slice(0, entry.lastIndexOf('/') + 1);
  const resource = (name: string, kind: CheckedFile['kind'] = 'material') => read(base + name, kind);
  const moc = await resource(refs.Moc, 'model');
  const textures = [];
  for (const name of refs.Textures) textures.push({ path: base + name, data: await resource(name, 'texture') });
  const expressions = new Map<string, ArrayBuffer>();
  const motions = new Map<string, ArrayBuffer>();
  for (const { Name, File } of refs.Expressions ?? []) {
    check(!expressions.has(Name), '表情重名');
    expressions.set(Name, await resource(File));
  }
  for (const [group, list] of Object.entries(refs.Motions ?? {})) {
    for (const [index, motion] of list.entries()) {
      motions.set(group + '/' + index, await resource(motion.File));
    }
  }
  // Also verify optional resources without starting audio or executing configuration.
  for (const f of files.values()) await read(f.path, f.kind);
  return { moc, textures, expressions, motions, files: [...files.values()],
    physics: refs.Physics ? bytes.get(base + refs.Physics) : undefined,
    pose: refs.Pose ? bytes.get(base + refs.Pose) : undefined };
}

const mounted = new WeakMap<HTMLCanvasElement, () => void>();

export function openPreview(host: PreviewHost) {
  const { canvas, still, status, framework } = host;
  mounted.get(canvas)?.();
  const stop = new AbortController();
  const { signal } = stop;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let player: ReturnType<typeof createPlayer> | undefined;
  let frame = 0;
  let timer = 0;
  let last: number | undefined;
  let expires = 0;
  let active = false;
  let paused = false;

  function close(reason = '已退出') {
    if (signal.aborted) return;
    active = false;
    mounted.delete(canvas);
    stop.abort();
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    canvas.hidden = true;
    still.hidden = false;
    try { player?.dispose(); } catch { reason += ' · 释放异常'; }
    player = undefined;
    status.textContent = '静态展示 · ' + reason;
  }
  function valid() {
    if (Date.now() >= expires) close('许可过期');
    return !signal.aborted;
  }
  function scheduleExpiry() {
    if (valid()) timer = window.setTimeout(scheduleExpiry, Math.min(expires - Date.now(), 2147483647));
  }
  function tick(now: number) {
    if (!valid() || !player || document.hidden) return;
    try {
      player.draw(paused || last === undefined ? 0 : Math.min(0.1, (now - last) / 1000));
      last = now;
      frame = requestAnimationFrame(tick);
    } catch { close(player.contextLost() ? '图形上下文丢失' : '绘制失败'); }
  }
  function select(track: 'motion' | 'expression', name: string) {
    if (!active || document.hidden || !valid()) return false;
    try { return player?.select(track, name) ?? false; }
    catch { close('切换失败'); return false; }
  }

  mounted.set(canvas, close);
  canvas.hidden = true;
  still.hidden = false;
  status.textContent = '正在检查角色资源';
  const stopped = new Promise<null>(resolve => {
    signal.addEventListener('abort', () => resolve(null), { once: true });
  });
  const loading = (async () => {
    try {
      const reduced = () => { if (reduce.matches) close('减少动效'); };
      reduce.addEventListener('change', reduced, { signal });
      reduced();
      if (signal.aborted) return null;
      timer = window.setTimeout(() => close('加载超时'), 30000);
      const grant = await host.authorize(signal);
      signal.throwIfAborted();
      check(grant && !grant.revoked.aborted && Number.isSafeInteger(grant.expiresAt), '未获许可');
      grant.revoked.addEventListener('abort', () => close('许可撤销'), { signal });
      expires = grant.expiresAt;
      if (!valid()) return null;
      clearTimeout(timer);
      timer = window.setTimeout(() => close(Date.now() >= expires ? '许可过期' : '加载超时'),
        Math.min(30000, expires - Date.now()));
      check(framework && grant.sdk.trim() && framework.version === grant.sdk
        && Number.isSafeInteger(grant.core) && grant.core > 0 && framework.coreVersion() === grant.core,
        'SDK 或 Core 不匹配');
      const input = await unpack(grant, signal);
      if (!valid()) return null;
      canvas.addEventListener('webglcontextlost', () => close('图形上下文丢失'), { signal });
      player = createPlayer(canvas, framework);
      await player.load(input, signal);
      if (!valid()) return null;
      if (host.lipSync) {
        try { player.bind(grant.package.groups, host.lipSync.manual); }
        catch { throw new Failure('请手工校准口型参数、闭口基准和开口范围'); }
      }
      if (!valid()) return null;
      clearTimeout(timer);
      scheduleExpiry();
      player.draw(0);
      if (!valid()) return null;
      active = true;
      canvas.hidden = false;
      still.hidden = true;
      status.textContent = '角色预览 · ' + framework.version;
      document.addEventListener('visibilitychange', () => {
        cancelAnimationFrame(frame);
        last = undefined;
        if (!document.hidden && valid()) frame = requestAnimationFrame(tick);
      }, { signal });
      if (!document.hidden) frame = requestAnimationFrame(tick);
      return { sdk: grant.sdk, core: grant.core, entry: grant.entry, files: input.files,
        motions: [...input.motions.keys()], expressions: [...input.expressions.keys()] };
    } catch (error) {
      close(player?.contextLost() ? '图形上下文丢失'
        : error instanceof Failure ? error.message : '模型加载失败');
      return null;
    }
  })();
  return {
    setLevel(level: number) { if (active) player?.setLevel(level); },
    setPaused(value: boolean) { paused = value; },
    ready: Promise.race([stopped, loading]),
    dispose: () => close(),
    motion: (name: string) => select('motion', name),
    expression: (name: string) => select('expression', name),
    get active() { return active; },
  };
}
