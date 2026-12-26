import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MB = 1024 * 1024;
export const GFLOW_MODELS = ['nano3', 'nano2', 'nano2-lite', 'nano-pro'];
export const GFLOW_ASPECTS = ['2:3', '3:4', '9:16', '1:1', '4:3'];
export const GFLOW_THINKING_LEVELS = ['low', 'medium', 'high'];
export const GFLOW_SVG_ASPECTS = ['auto', '2:3', '3:4', '9:16', '1:1', '4:3', '16:9'];

const fixes = {
  GFLOW_NOT_FOUND: '请确认本机已安装 gflow 并加入 PATH',
  GFLOW_AUTH_EXPIRED: '在终端运行 gflow auth login --profile <profile>',
  GFLOW_EXEC_FAILED: '请检查 gflow 命令输出、网络和可用积分后重试',
  GFLOW_BAD_SVG: 'gflow 返回的 SVG 内容无效或为空，请重试',
};

function failure(errorCode, message) {
  return Object.assign(new Error(message), { errorCode });
}

function describe(error, profile) {
  const errorCode = error.errorCode || 'GFLOW_EXEC_FAILED';
  const template = fixes[errorCode] || fixes.GFLOW_EXEC_FAILED;
  return {
    errorCode,
    message: error.message,
    remediation: template.replace('<profile>', () => profile || '<profile>'),
  };
}

function decodeXmlEntities(text) {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    colon: ':', tab: '\t', newline: '\n', nbsp: ' ',
  };
  return text.replace(/&(?:#x([0-9a-fA-F]+)|#([0-9]+)|([a-zA-Z]+));/g, (full, hex, dec, name) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    return named[name.toLowerCase()] ?? full;
  });
}

function normalizeForProtocolCheck(value) {
  return decodeXmlEntities(value).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
}

function hasDangerousUri(value) {
  const normalized = normalizeForProtocolCheck(value);
  return /^(?:javascript|vbscript):/.test(normalized)
    || /^data:text\/html/.test(normalized)
    || normalized.includes('javascript:')
    || normalized.includes('vbscript:');
}

function hasDangerousStyle(value) {
  const decoded = decodeXmlEntities(value).replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();
  const compact = decoded.replace(/[\u0000-\u0020]+/g, '');
  return /javascript:|vbscript:|expression\(|@import\b|data:text\/html/.test(compact);
}

function extractSvgTextNodes(svgText) {
  const nodes = [];
  const pattern = /<text\b([^>]*)>([\s\S]*?)<\/text\s*>/gi;
  let match;
  while ((match = pattern.exec(svgText)) !== null) {
    const attrs = match[1] || '';
    const idMatch = /\bid\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const plain = decodeXmlEntities(match[2].replace(/<[^>]+>/g, '')).trim();
    nodes.push({
      index: nodes.length,
      text: plain,
      layerId: idMatch ? (idMatch[1] ?? idMatch[2] ?? null) : null,
    });
  }
  return nodes;
}

export function sanitizeSvg(rawSvg) {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) {
    throw failure('GFLOW_BAD_SVG', 'SVG 文本为空');
  }
  let cleaned = rawSvg;
  let strippedCount = 0;

  // Strip XML entity definitions (XXE / entity expansion protection).
  cleaned = cleaned.replace(/<!ENTITY\b[^>]*>/gi, () => {
    strippedCount++;
    return '';
  });

  // Iteratively strip dangerous element blocks & orphan tags to defeat nested bypasses.
  const blockPattern = /<(?:[a-zA-Z0-9_-]+:)?(script|iframe|foreignObject|object|embed)\b[^>]*>[\s\S]*?<\/(?:[a-zA-Z0-9_-]+:)?\1\s*>/gi;
  const orphanPattern = /<\/?(?:[a-zA-Z0-9_-]+:)?(?:script|iframe|foreignObject|object|embed)\b[^>]*\/?>/gi;
  for (let pass = 0; pass < 8; pass++) {
    const before = cleaned;
    cleaned = cleaned.replace(blockPattern, () => {
      strippedCount++;
      return '';
    });
    cleaned = cleaned.replace(orphanPattern, () => {
      strippedCount++;
      return '';
    });
    if (cleaned === before) break;
  }

  // Inspect every remaining start tag for event handlers, dangerous URIs, dangerous styles, and SMIL injections.
  const attrPattern = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  cleaned = cleaned.replace(/<([a-zA-Z][\w:-]*)(\s+[^<>]*?)?(\s*\/?)>/g, (full, tagName, attrChunk, closing) => {
    if (!attrChunk) return full;
    const localTag = tagName.includes(':') ? tagName.split(':').pop().toLowerCase() : tagName.toLowerCase();
    const isSmil = ['animate', 'set', 'animatemotion', 'animatetransform'].includes(localTag);
    const kept = [];
    let dropTag = false;
    attrPattern.lastIndex = 0;
    let m;
    while ((m = attrPattern.exec(attrChunk)) !== null) {
      const name = m[1];
      const lowerName = name.toLowerCase();
      const rawVal = m[2] ?? m[3] ?? m[4];
      if (/^on[a-z]/i.test(lowerName)) {
        strippedCount++;
        continue;
      }
      if (rawVal !== undefined) {
        if (isSmil && lowerName === 'attributename' && /^(?:(?:xlink:)?href|on[a-z]+)$/i.test(rawVal.trim())) {
          dropTag = true;
          continue;
        }
        if (hasDangerousUri(rawVal)) {
          if (isSmil) dropTag = true;
          else strippedCount++;
          continue;
        }
        if (lowerName === 'style' && hasDangerousStyle(rawVal)) {
          strippedCount++;
          continue;
        }
      }
      kept.push(m[0]);
    }
    if (dropTag) {
      strippedCount++;
      return '';
    }
    return '<' + tagName + (kept.length ? ' ' + kept.join(' ') : '') + (closing || '') + '>';
  });

  if (!/<svg\b/i.test(cleaned)) {
    throw failure('GFLOW_BAD_SVG', '返回内容缺少有效的 <svg> 根节点');
  }
  const warningCode = strippedCount > 0 ? 'SVG_XSS_STRIPPED' : null;
  return {
    svgText: cleaned,
    sanitized: true,
    strippedCount,
    warningCode,
    textNodes: extractSvgTextNodes(cleaned),
    bytes: Buffer.byteLength(cleaned, 'utf8'),
  };
}

function runCli({ gflowBin, gflowStub }, args, timeout, children, job) {
  return new Promise((resolve, reject) => {
    const child = spawn(gflowStub ? process.execPath : gflowBin, gflowStub ? [gflowStub, ...args] : args, {
      env: { ...process.env, GFLOW_CLI_UPDATE_CHECK: '0' },
      windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    children.add(child);
    if (job) job.child = child;
    let stdout = '', stderr = '', timedOut = false, launchError;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeout);
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout = (stdout + chunk).slice(-MB); });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr = (stderr + chunk).slice(-MB); });
    child.on('error', error => { launchError = error; });
    child.once('close', code => {
      clearTimeout(timer);
      children.delete(child);
      if (job) job.child = null;
      if (timedOut) return reject(new Error('gflow 运行超时 (' + timeout + ' ms)'));
      if (launchError) return reject(launchError.code === 'ENOENT'
        ? failure('GFLOW_NOT_FOUND', launchError.message) : launchError);
      const tail = (stderr.trim() || stdout.trim()).split(/\r?\n/).at(-1).slice(-600);
      let data;
      try { data = JSON.parse(stdout); } catch {
        // Image/SVG output may only be present on disk. Status probes always require JSON.
        data = null;
      }
      const detail = tail || 'gflow 退出码 ' + code;
      // Credits, image counts and project names can also contain "401".
      const diagnostic = data && typeof data === 'object' && code === 0
        ? JSON.stringify([data.status, data.error, data.message, data.code, data.errorCode, data.statusCode])
        : stdout;
      if (data?.authenticated === false || /auth-expired|AuthExpiredError|google_session_only|\b401\b/i.test(stderr + '\n' + diagnostic)) {
        return reject(failure('GFLOW_AUTH_EXPIRED', detail));
      }
      if (code !== 0 || data?.status === 'error' || data?.ok === false) return reject(new Error(detail));
      resolve({ data, tail });
    });
  });
}

async function status(run) {
  const result = { ok: false, available: true, authenticated: false, profile: null, email: null,
    credits: null, defaultProjectId: null, projects: [] };
  const probes = await Promise.allSettled([
    run(['credits', 'user', '--json'], 15000),
    run(['project', 'list', '--limit', '15', '--json'], 10000),
  ]);
  const user = probes[0].value?.data;
  if (typeof user?.profile === 'string') result.profile = user.profile;
  if (typeof user?.email === 'string') result.email = user.email;
  try {
    const failed = probes.find(p => p.reason?.errorCode === 'GFLOW_AUTH_EXPIRED')
      ?? probes.find(p => p.status === 'rejected');
    if (failed) throw failed.reason;
    const list = probes[1].value.data;
    if (user?.authenticated !== true || !Number.isFinite(user.credits) || !Array.isArray(list?.projects)) {
      throw new Error('gflow 返回的积分或项目清单格式异常');
    }
    const projects = list.projects.map(({ project_id, title, image_count }) => {
      if (typeof project_id !== 'string' || typeof title !== 'string' || !Number.isFinite(image_count)) {
        throw new Error('gflow 项目字段格式异常');
      }
      return { projectId: project_id, title, imageCount: image_count };
    });
    return { ...result, ok: true, authenticated: true, credits: user.credits, projects,
      defaultProjectId: projects[0]?.projectId ?? null, errorCode: null, message: '已连接 gflow', remediation: null };
  } catch (error) {
    return { ...result, available: error.errorCode !== 'GFLOW_NOT_FOUND', ...describe(error, result.profile) };
  }
}

function imageType(buf) {
  if (buf.length >= 4 && buf.readUInt32BE() === 0x89504e47) return 'png';
  if (buf.length >= 3 && buf.readUIntBE(0, 3) === 0xffd8ff) return 'jpeg';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
}

function dimensions(buf, type) {
  if (type === 'png' && buf.length >= 24) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (type === 'jpeg') {
    let pos = 2;
    while (pos + 8 < buf.length && buf[pos] === 0xff) {
      while (buf[pos] === 0xff) pos++;
      const marker = buf[pos++];
      if (pos + 7 > buf.length || marker === 0xda || marker === 0xd9) break;
      const length = buf.readUInt16BE(pos);
      if (length < 2 || pos + length > buf.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 7) {
        return [buf.readUInt16BE(pos + 5), buf.readUInt16BE(pos + 3)];
      }
      pos += length;
    }
  }
  return [null, null];
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 22 * MB) {
      req.resume();
      throw failure('GFLOW_BAD_IMAGE', '请求体超过 22 MB');
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { throw failure('GFLOW_BAD_PARAMS', '请求必须是 JSON'); }
}

function parseImageDataUrl(imageDataUrl) {
  const prefix = typeof imageDataUrl === 'string' && /^data:image\/(png|jpeg|webp);base64,/.exec(imageDataUrl);
  const encoded = prefix && imageDataUrl.slice(prefix[0].length);
  if (!encoded || encoded.length > 20 * MB || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw failure('GFLOW_BAD_IMAGE', '请上传不超过 15 MB 的 PNG、JPEG 或 WebP');
  }
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.length > 15 * MB || bytes.toString('base64') !== encoded || imageType(bytes) !== prefix[1]) {
    throw failure('GFLOW_BAD_IMAGE', '图片内容与声明格式不符');
  }
  return { bytes, ext: prefix[1] === 'jpeg' ? 'jpg' : prefix[1] };
}

async function requestData(req) {
  const body = await readJsonBody(req);
  const { prompt, model, aspect, thinkingLevel, count, projectId, imageDataUrl } = body ?? {};
  const thinkingOk = thinkingLevel === undefined || thinkingLevel === null
    || GFLOW_THINKING_LEVELS.includes(thinkingLevel);
  if (!GFLOW_MODELS.includes(model) || !GFLOW_ASPECTS.includes(aspect) || !thinkingOk ||
      ![1, 2].includes(count) || typeof prompt !== 'string' || !prompt.trim() ||
      prompt.length > 6000 || prompt.includes('\0') ||
      (projectId != null && (typeof projectId !== 'string' || projectId.includes('\0')))) {
    throw failure('GFLOW_BAD_PARAMS', '请检查模型、画幅、思考档、张数、提示词和项目 ID');
  }
  const { bytes, ext } = parseImageDataUrl(imageDataUrl);
  return {
    prompt, model, aspect,
    thinkingLevel: thinkingLevel ?? null,
    count, projectId: projectId || null,
    bytes, ext,
  };
}

async function requestSvgData(req) {
  const body = await readJsonBody(req);
  const { prompt, aspect, projectId, imageDataUrl } = body ?? {};
  const aspectOk = aspect === undefined || aspect === null || aspect === ''
    || GFLOW_SVG_ASPECTS.includes(aspect);
  if (!aspectOk || typeof prompt !== 'string' || !prompt.trim() ||
      prompt.length > 6000 || prompt.includes('\0') ||
      (projectId != null && (typeof projectId !== 'string' || projectId.includes('\0')))) {
    throw failure('GFLOW_BAD_PARAMS', '请检查 SVG 画幅、提示词和项目 ID');
  }
  const { bytes, ext } = parseImageDataUrl(imageDataUrl);
  // gflow 0.118.0 `image svg` accepts 1:1|9:16|16:9|3:4|4:3; map 2:3 -> 3:4, omit for 'auto'.
  const requestedAspect = aspect || 'auto';
  const effectiveAspect = requestedAspect === 'auto' ? null
    : requestedAspect === '2:3' ? '3:4' : requestedAspect;
  return {
    prompt, requestedAspect, effectiveAspect,
    projectId: projectId || null,
    bytes, ext,
  };
}

async function collectFiles(dir, base = dir, acc = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await collectFiles(full, base, acc);
    else if (entry.isFile()) acc.push(path.relative(base, full));
  }
  return acc;
}

async function readImages(outDir, data) {
  const names = new Set((await readdir(outDir, { withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => entry.name));
  // Only accept reported paths inside this job's output tree, even through links.
  JSON.stringify(data, (_, value) => {
    if (typeof value === 'string' && /\.(png|jpe?g|webp)$/i.test(value)) {
      const relative = path.relative(outDir, path.resolve(outDir, value));
      if (!path.isAbsolute(relative) && !relative.startsWith('..')) names.add(relative);
    }
    return value;
  });
  const root = await realpath(outDir);
  const images = [], seen = new Set();
  for (const name of [...names].sort()) {
    if (!/\.(png|jpe?g|webp)$/i.test(name)) continue;
    let file;
    try { file = await realpath(path.join(outDir, name)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!file.startsWith(root + path.sep) || seen.has(file)) continue;
    seen.add(file);
    const buf = await readFile(file);
    const type = imageType(buf);
    if (!type) continue;
    const [width, height] = dimensions(buf, type);
    const mimeType = 'image/' + type;
    images.push({ index: images.length, mimeType, dataUrl: 'data:' + mimeType + ';base64,' + buf.toString('base64'),
      width, height, bytes: buf.length });
  }
  return images;
}

async function readSvgArtifacts(outDir, data) {
  const diskFiles = await collectFiles(outDir);
  const reportedSvg = [];
  const reportedRaster = new Set();
  JSON.stringify(data, (_, value) => {
    if (typeof value === 'string') {
      const relative = path.relative(outDir, path.resolve(outDir, value));
      if (!path.isAbsolute(relative) && !relative.startsWith('..')) {
        if (/\.svg$/i.test(value)) reportedSvg.push(relative);
        else if (/\.(png|jpe?g|webp)$/i.test(value)) reportedRaster.add(relative);
      }
    }
    return value;
  });
  const root = await realpath(outDir);
  const svgCandidates = [...new Set([...reportedSvg, ...diskFiles.filter(f => /\.svg$/i.test(f)).sort()])];
  let svgFile = null;
  for (const rel of svgCandidates) {
    let resolved;
    try { resolved = await realpath(path.join(outDir, rel)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!resolved.startsWith(root + path.sep)) continue;
    svgFile = resolved;
    break;
  }
  if (!svgFile) return null;
  const info = await stat(svgFile);
  if (info.size > 20 * MB) throw failure('GFLOW_BAD_SVG', '生成的 SVG 文件超过 20 MB 上限');
  const rawSvg = await readFile(svgFile, 'utf8');
  const cleaned = sanitizeSvg(rawSvg);

  const rasterNames = new Set([...diskFiles.filter(f => /\.(png|jpe?g|webp)$/i.test(f)), ...reportedRaster]);
  const rasterLayers = [], seen = new Set();
  for (const rel of [...rasterNames].sort()) {
    let resolved;
    try { resolved = await realpath(path.join(outDir, rel)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!resolved.startsWith(root + path.sep) || seen.has(resolved)) continue;
    seen.add(resolved);
    const buf = await readFile(resolved);
    const type = imageType(buf);
    if (!type) continue;
    rasterLayers.push({ name: rel.replace(/\\/g, '/'), mimeType: 'image/' + type, bytes: buf.length });
  }
  return { ...cleaned, rasterLayers };
}

export async function startStudioServer({
  host = '127.0.0.1', port = 4388, htmlPath = path.join(import.meta.dirname, 'index.html'),
  gflowBin = process.env.GFLOW_BIN || 'gflow', gflowStub = null, jobTimeoutMs = 180000,
  tempRoot = path.join(tmpdir(), 'kaiwu-swiss-studio-jobs'),
} = {}) {
  if (host !== '127.0.0.1') throw new Error('仅允许监听 127.0.0.1');
  const mode = gflowStub ? 'stub' : 'live';
  const children = new Set(), jobs = new Map(), completed = [], pending = new Set(), dirs = new Set();
  let closing;
  function track(promise) {
    pending.add(promise);
    promise.then(() => pending.delete(promise), () => pending.delete(promise));
  }
  function run(args, timeout, job) {
    if (closing) return Promise.reject(new Error('服务关闭中'));
    return runCli({ gflowBin, gflowStub }, args, timeout, children, job);
  }
  function finish(job, state, extra = {}) {
    if (job.info.state !== 'running') return;
    Object.assign(job.info, { state, stage: state, elapsedMs: Date.now() - job.start }, extra);
    completed.push(job.info.jobId);
    if (completed.length > 20) jobs.delete(completed.shift());
  }
  async function generate(job, args, outDir) {
    try {
      const { data, tail } = await run(args, jobTimeoutMs, job);
      if (job.info.state !== 'running') return;
      job.info.stage = 'reading';
      const images = await readImages(outDir, data);
      if (!images.length) throw new Error('gflow 未生成图片 ' + tail);
      finish(job, 'succeeded', { images });
    } catch (error) {
      finish(job, 'failed', describe(error));
    }
  }
  async function generateSvg(job, args, outDir) {
    try {
      const { data, tail } = await run(args, jobTimeoutMs, job);
      if (job.info.state !== 'running') return;
      job.info.stage = 'sanitizing';
      const svg = await readSvgArtifacts(outDir, data);
      if (!svg) throw failure('GFLOW_BAD_SVG', 'gflow 未生成 SVG 文件 ' + tail);
      finish(job, 'succeeded', {
        svg,
        warningCode: svg.warningCode,
        message: svg.strippedCount > 0
          ? '已拦截并剥离 ' + svg.strippedCount + ' 处不安全 SVG 脚本或事件属性'
          : null,
      });
    } catch (error) {
      finish(job, 'failed', describe(error));
    }
  }
  async function prepareJobDir(bytes, ext) {
    const jobId = randomUUID();
    const dir = path.resolve(tempRoot, jobId);
    const ref = path.join(dir, 'ref.' + ext);
    const out = path.join(dir, 'out');
    await mkdir(tempRoot, { recursive: true });
    await mkdir(dir, { mode: 0o700 });
    dirs.add(dir);
    await mkdir(out);
    await writeFile(ref, bytes);
    return { jobId, ref, out };
  }
  async function enqueue({ bytes, ext, prompt, model, aspect, thinkingLevel, count, projectId }) {
    const { jobId, ref, out } = await prepareJobDir(bytes, ext);
    const info = {
      ok: true, jobId, kind: 'i2i', state: 'running', stage: 'generating', elapsedMs: 0,
      model, aspect, thinkingLevel, images: [], svg: null, warningCode: null,
      errorCode: null, message: null, remediation: null,
    };
    const job = { info, start: Date.now(), child: null };
    jobs.set(jobId, job);
    const args = [
      'image', 'i2i', prompt, '--ref', ref, '--model', model, '--aspect', aspect,
      ...(thinkingLevel ? ['--thinking-level', thinkingLevel] : []),
      '--count', String(count), '--out', out,
      ...(projectId ? ['--project', projectId] : []),
      '--json',
    ];
    track(generate(job, args, out));
    return { ok: true, jobId, state: 'running' };
  }
  async function enqueueSvg({ bytes, ext, prompt, requestedAspect, effectiveAspect, projectId }) {
    const { jobId, ref, out } = await prepareJobDir(bytes, ext);
    const info = {
      ok: true, jobId, kind: 'svg', state: 'running', stage: 'generating-svg', elapsedMs: 0,
      model: 'svg', aspect: effectiveAspect || 'auto', requestedAspect,
      thinkingLevel: null, images: [], svg: null, warningCode: null,
      errorCode: null, message: null, remediation: null,
    };
    const job = { info, start: Date.now(), child: null };
    jobs.set(jobId, job);
    const args = [
      'image', 'svg', prompt, '--image', ref,
      ...(effectiveAspect ? ['--aspect', effectiveAspect] : []),
      '--embed', '--out-dir', out,
      ...(projectId ? ['--project', projectId] : []),
      '--json',
    ];
    track(generateSvg(job, args, out));
    return { ok: true, jobId, state: 'running', kind: 'svg' };
  }

  async function handle(req, res) {
    const { origin, host: authority } = req.headers;
    const send = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    };
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Origin');
    const allowed = origin === 'null' || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin);
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') return res.writeHead(204).end();
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(authority) || (origin !== undefined && !allowed)) {
      return send(403, { ok: false, message: '仅允许本机访问' });
    }
    const route = req.method + ' ' + req.url.split('?')[0];
    if (route === 'GET /') {
      try {
        const html = await readFile(htmlPath);
        return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return send(404, { ok: false, message: '请先运行 node demos/swiss-overprint-studio/build.mjs' });
      }
    }
    if (route === 'GET /api/health') return send(200, { ok: true, bridgeVersion: '2.5.0', port, mode });
    if (route === 'GET /api/gflow/status') return send(200, await status(run));
    if (route === 'POST /api/gflow/generate') return send(202, await enqueue(await requestData(req)));
    if (route === 'POST /api/gflow/generate-svg') return send(202, await enqueueSvg(await requestSvgData(req)));
    const match = /^(GET \/api\/gflow\/job|POST \/api\/gflow\/cancel)\/([^/]+)$/.exec(route);
    const job = match && jobs.get(match[2]);
    if (!job) return send(404, { ok: false, message: '未找到请求的资源或作业' });
    const { info } = job;
    if (req.method === 'POST') {
      if (info.state === 'running') {
        finish(job, 'cancelled');
        job.child?.kill('SIGKILL');
      }
      return send(200, { ok: true, jobId: info.jobId, state: info.state });
    }
    if (info.state === 'running') info.elapsedMs = Date.now() - job.start;
    send(200, info);
  }

  const server = createServer((req, res) => {
    track(handle(req, res).catch(error => {
      const bad = ['GFLOW_BAD_PARAMS', 'GFLOW_BAD_IMAGE'].includes(error.errorCode);
      res.writeHead(bad ? 400 : 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, errorCode: error.errorCode || 'GFLOW_EXEC_FAILED', message: error.message }));
    }));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => { server.off('error', reject); resolve(); });
  });
  port = server.address().port;
  async function shutdown() {
    const stopped = new Promise(resolve => server.close(resolve));
    server.closeAllConnections();
    for (const child of children) child.kill('SIGKILL');
    await stopped;
    while (pending.size) await Promise.allSettled([...pending]);
    jobs.clear();
    await Promise.all([...dirs].map(dir => rm(dir, { recursive: true, force: true, maxRetries: 3 })));
  }
  return { server, host, port, baseUrl: 'http://' + host + ':' + port + '/', close: () => closing ??= shutdown() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({ options: {
    host: { type: 'string' }, port: { type: 'string', default: '4388' }, 'no-open': { type: 'boolean' },
    'gflow-bin': { type: 'string' }, 'gflow-stub': { type: 'string' },
  } });
  const gflowStub = values['gflow-stub'];
  const { port, baseUrl, close } = await startStudioServer({
    host: values.host, port: Number(values.port), gflowBin: values['gflow-bin'], gflowStub,
  });
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  console.log(JSON.stringify({ ready: true, url: baseUrl, port, mode: gflowStub ? 'stub' : 'live' }));
  if (!values['no-open'] && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', baseUrl], { detached: true, stdio: 'ignore' }).unref();
  }
}
