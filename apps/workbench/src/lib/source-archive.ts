import lock from './source-archive-lock.json' with { type: 'json' };
import type { ExportArtifactDto } from './api-client.js';

const utf8 = new TextEncoder();
const manifestPath = 'kaiwu-source-manifest.json';

function checkPaths(paths: string[]) {
  const files = new Set<string>();
  const directories = new Map<string, string>();
  for (const path of paths) {
    const parts = path.split('/');
    let prefix = '';
    for (const [index, part] of parts.entries()) {
      if (!part || /[. ]$|[<>:"\\|?*\x00-\x1f\ud800-\udfff]/u.test(part) ||
          /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]) *(\.|$)/i.test(part)) {
        throw new Error(`不安全的源码路径：${path}`);
      }
      prefix = prefix ? prefix + '/' + part : part;
      const key = prefix.normalize('NFC').toUpperCase();
      const last = index === parts.length - 1;
      if (files.has(key) || (directories.has(key) && (last || directories.get(key) !== prefix))) {
        throw new Error(`源码路径重复或冲突：${path}`);
      }
      if (last) files.add(key);
      else directories.set(key, prefix);
    }
  }
}

// JSON is a YAML subset. Keep the original package.json byte-for-byte.
function scaffoldLock(content: string) {
  const pkg = JSON.parse(content);
  function resolve(group: Record<string, string> = {}) {
    return Object.fromEntries(Object.entries(group).map(([name, range]) => {
      const pinned = lock.direct[name as keyof typeof lock.direct];
      if (!Object.hasOwn(lock.direct, name) || pinned.specifier !== range) {
        throw new Error(`缺少匹配的依赖锁：${name}@${range}`);
      }
      return [name, pinned];
    }));
  }
  const root = { dependencies: resolve(pkg.dependencies), devDependencies: resolve(pkg.devDependencies) };
  return JSON.stringify({
    lockfileVersion: '9.0',
    settings: { autoInstallPeers: true, excludeLinksFromLockfile: false },
    importers: { '.': root },
    packages: lock.packages,
    snapshots: lock.snapshots,
  }, null, 2) + '\n';
}

const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

// ZIP32 STORE, UTF-8 names, fixed DOS date 1980-01-01, no data descriptors.
function zip(entries: { path: string; data: Uint8Array<ArrayBuffer> }[]) {
  const body: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const { path, data } of entries) {
    const name = utf8.encode(path);
    if (name.length >= 65536 || entries.length >= 65535 ||
        offset + directorySize + 76 + name.length * 2 + data.length >= 0xffffffff) {
      throw new Error('源码包超出 ZIP32 限制');
    }
    let crc = -1;
    for (const byte of data) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]!;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, ~crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    body.push(local, name, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer).set(new Uint8Array(local.buffer, 4), 6);
    central.setUint32(42, offset, true);
    directory.push(central, name);
    offset += 30 + name.length + data.length;
    directorySize += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end], { type: 'application/zip' });
}

export async function createSourceArchive(result: ExportArtifactDto, scope: 'registry' | 'legacy-html' | 'v36-dual') {
  if (result.target !== 'react-source') throw new Error('请选择 React 源码产物');
  const files = [...result.files];
  const paths = files.map(file => file.path);
  checkPaths([...paths, manifestPath]);
  if (!files.length) throw new Error('缺少源码文件');
  const component = scope === 'registry';
  for (const required of component ? [] : ['package.json', 'index.html', 'src/main.tsx', 'src/App.tsx', 'tsconfig.json', 'vite.config.ts']) {
    if (!paths.includes(required)) throw new Error(`缺少源码文件：${required}`);
  }
  if (!component && !paths.includes('pnpm-lock.yaml')) {
    checkPaths([...paths, manifestPath, 'pnpm-lock.yaml']);
    files.push({ path: 'pnpm-lock.yaml', content: scaffoldLock(files.find(f => f.path === 'package.json')!.content) });
  }
  const entries = files.map(({ path, content }) => {
    if (typeof content !== 'string' || /[\ud800-\udfff]/u.test(content)) throw new Error(`无效 UTF-8 内容：${path}`);
    return { path, data: utf8.encode(content) };
  });
  const manifest = {
    schemaVersion: '3.7.0',
    target: result.target,
    artifactHash: result.artifactHash,
    scope: component ? '组件源码，需接入宿主项目' : scope === 'legacy-html' ? '旧版 HTML 契约骨架，不含原站完整实现' : 'React 源码',
    rebuild: component ? [] : ['pnpm install --frozen-lockfile', 'pnpm run build', 'pnpm exec vite preview'],
    files: await Promise.all(entries.map(async ({ path, data }) => {
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
      const sha256 = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
      return { path, bytes: data.length, sha256 };
    })),
  };
  entries.push({ path: manifestPath, data: utf8.encode(JSON.stringify(manifest, null, 2) + '\n') });
  return zip(entries);
}
