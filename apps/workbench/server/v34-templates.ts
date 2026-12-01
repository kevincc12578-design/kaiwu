import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EUContractGraphSchema,
  KAIWU_PROTOCOL_VERSION,
  hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import { KAIWU_FONTS_ANCHOR, injectFontsLink, injectInlineFonts } from '@kaiwu/fonts';

interface V34TemplateManifestEntry {
  projectId: string;
  sourceCase: string;
  title: string;
  group: string;
  primaryBranch: EUContractGraph['primaryBranch'];
  recipeId: EUContractGraph['recipeId'];
  admission: string;
  passedRules: number;
  totalRules: number;
  euCount: number;
  tokenCount: number;
}

interface V34TemplateManifestFile {
  schemaVersion: string;
  count: number;
  templates: V34TemplateManifestEntry[];
}

const BRIDGE_PLACEHOLDER = '<!-- KAIWU_V35_BRIDGE_SCRIPT -->';
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const templatesRoot = path.resolve(currentDir, '..', 'templates', 'v34');

let cachedContracts: EUContractGraph[] | null = null;
let cachedHtmlByProjectId: Map<string, string> | null = null;

function buildV35SandboxBridgeScript(controlOrigin: string, revision: string): string {
  const safeControlOrigin = JSON.stringify(controlOrigin);
  const safeRevision = JSON.stringify(revision);
  const safeProto = JSON.stringify(KAIWU_PROTOCOL_VERSION);
  return `<script>
(function () {
  var CONTROL_ORIGIN = ${safeControlOrigin};
  var CURRENT_REV = ${safeRevision};
  var PROTO = ${safeProto};
  var channelPort = null;
  var handshakeConfirmed = false;

  function findEuElement(euId) {
    if (!euId) return null;
    return Array.from(document.querySelectorAll('[data-eu-id]')).find(function (el) {
      return el.getAttribute('data-eu-id') === euId;
    }) || null;
  }

  function readActiveWebGLContexts() {
    var attr = document.documentElement.getAttribute('data-webgl-active-contexts');
    var parsed = attr !== null ? Number(attr) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  function postTelemetry() {
    if (!channelPort) return;
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    channelPort.postMessage({
      proto: PROTO,
      rev: CURRENT_REV,
      type: 'RUNTIME_TELEMETRY',
      activeWebGLContexts: readActiveWebGLContexts(),
      scrollProgress: Number(progress.toFixed(3))
    });
  }

  window.addEventListener('scroll', postTelemetry, { passive: true });
  if (typeof MutationObserver === 'function') {
    new MutationObserver(function () { postTelemetry(); }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-webgl-active-contexts']
    });
  }

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    var euEl = target.closest('[data-eu-id]');
    if (!euEl || !channelPort) return;
    var euId = euEl.getAttribute('data-eu-id');
    if (euId) {
      channelPort.postMessage({
        proto: PROTO,
        rev: CURRENT_REV,
        type: 'SELECT_EU',
        euId: euId
      });
    }
  });

  function bindChannelPort(port, sendAckOnPort) {
    if (channelPort) {
      try { channelPort.close(); } catch (_) {}
    }
    channelPort = port;
    channelPort.onmessage = function (ev) {
      var msg = ev.data;
      if (!msg || typeof msg !== 'object' || msg.proto !== PROTO) return;
      if (msg.type === 'HANDSHAKE_INIT') {
        if (typeof msg.rev === 'string' && msg.rev.length > 0) CURRENT_REV = msg.rev;
        handshakeConfirmed = true;
        postTelemetry();
        return;
      }
      if (msg.type === 'HIGHLIGHT_EU') {
        document.querySelectorAll('[data-kw-highlighted="true"]').forEach(function (n) {
          n.removeAttribute('data-kw-highlighted');
        });
        var found = findEuElement(msg.euId);
        if (found) {
          found.setAttribute('data-kw-highlighted', 'true');
          found.scrollIntoView({ behavior: 'auto', block: 'center' });
        }
      } else if (msg.type === 'SET_SIMULATION') {
        document.documentElement.setAttribute('data-reduced-motion', msg.reducedMotion ? 'true' : 'false');
        document.documentElement.setAttribute('data-low-gpu', msg.lowGpu ? 'true' : 'false');
        if (msg.theme === 'light' || msg.theme === 'dark') {
          document.documentElement.setAttribute('data-theme', msg.theme);
        }
        setTimeout(postTelemetry, 30);
      }
    };
    if (sendAckOnPort) {
      handshakeConfirmed = true;
      channelPort.postMessage({ proto: PROTO, rev: CURRENT_REV, type: 'HANDSHAKE_ACK' });
      postTelemetry();
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== CONTROL_ORIGIN) return;
    var data = event.data;
    if (!data || typeof data !== 'object' || data.proto !== PROTO || data.type !== 'HANDSHAKE_INIT') return;
    var port = event.ports && event.ports[0];
    if (!port) return;
    if (typeof data.rev === 'string' && data.rev.length > 0) CURRENT_REV = data.rev;
    bindChannelPort(port, true);
  });

  function initiateSandboxHandshake(attempt) {
    if (handshakeConfirmed || !window.parent || window.parent === window) return;
    if (window.origin !== 'null') return;
    try {
      var ch = new MessageChannel();
      bindChannelPort(ch.port1, false);
      window.parent.postMessage(
        { proto: PROTO, rev: CURRENT_REV, type: 'HANDSHAKE_ACK' },
        CONTROL_ORIGIN,
        [ch.port2]
      );
    } catch (_) {
      return;
    }
    if (attempt < 5) {
      setTimeout(function () {
        if (!handshakeConfirmed) initiateSandboxHandshake(attempt + 1);
      }, 90);
    }
  }

  if (window.origin === 'null' && window.parent && window.parent !== window) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { initiateSandboxHandshake(1); });
    } else {
      initiateSandboxHandshake(1);
    }
  }
})();
</script>`;
}

function ensureLoaded(): void {
  if (cachedContracts && cachedHtmlByProjectId) return;
  cachedContracts = [];
  cachedHtmlByProjectId = new Map();

  const manifestPath = path.join(templatesRoot, 'manifest.json');
  if (!existsSync(manifestPath)) return;

  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as V34TemplateManifestFile;
  for (const entry of manifest.templates ?? []) {
    const dir = path.join(templatesRoot, entry.projectId);
    const contractPath = path.join(dir, 'contract.json');
    const htmlPath = path.join(dir, 'template.html');
    if (!existsSync(contractPath) || !existsSync(htmlPath)) continue;
    const contract = EUContractGraphSchema.parse(JSON.parse(readFileSync(contractPath, 'utf8')));
    const html = readFileSync(htmlPath, 'utf8');
    cachedContracts.push(contract);
    cachedHtmlByProjectId.set(entry.projectId, html);
  }
}

export function loadV34TemplateContracts(): EUContractGraph[] {
  ensureLoaded();
  return (cachedContracts ?? []).map((c) => structuredClone(c));
}

export function hasV34Template(projectId: string): boolean {
  ensureLoaded();
  return cachedHtmlByProjectId?.has(projectId) ?? false;
}

interface V34TemplateRenderOptions {
  projectId: string;
  controlOrigin: string;
  revision: string;
}

interface RenderedV34Template {
  html: string;
  artifactHash: string;
}

function getTemplateHtml(projectId: string): string | undefined {
  ensureLoaded();
  return cachedHtmlByProjectId?.get(projectId);
}

function renderTemplateWithBridge(options: V34TemplateRenderOptions): string | null {
  const template = getTemplateHtml(options.projectId);
  if (!template) return null;
  const bridge = buildV35SandboxBridgeScript(options.controlOrigin, options.revision);
  return template.includes(BRIDGE_PLACEHOLDER)
    ? template.replace(BRIDGE_PLACEHOLDER, () => bridge)
    : template.replace(/<\/body>/i, () => `${bridge}\n</body>`);
}

function hashTemplateHtml(
  html: string,
  projectId: string,
  revision: string,
  standalone?: true,
): RenderedV34Template {
  return { html, artifactHash: hashCanonical({ html, projectId, revision, standalone }) };
}

export function renderV34TemplatePreviewHtml(
  options: V34TemplateRenderOptions & { fontMode?: 'link' | 'none' },
): RenderedV34Template | null {
  const bridgedHtml = renderTemplateWithBridge(options);
  if (!bridgedHtml) return null;
  const html = options.fontMode === 'none'
    ? bridgedHtml.replace(KAIWU_FONTS_ANCHOR, () => '')
    : injectFontsLink(bridgedHtml);
  return hashTemplateHtml(html, options.projectId, options.revision);
}

export async function renderV34TemplateVerifiedHtml(
  options: V34TemplateRenderOptions,
): Promise<RenderedV34Template | null> {
  const bridgedHtml = renderTemplateWithBridge(options);
  if (!bridgedHtml) return null;
  const { html } = await injectInlineFonts(bridgedHtml);
  return hashTemplateHtml(html, options.projectId, options.revision);
}

export function renderV34TemplateStandaloneHtml(
  projectId: string,
  revision: string,
): RenderedV34Template | null {
  const template = getTemplateHtml(projectId);
  if (!template) return null;
  const html = template.replace(BRIDGE_PLACEHOLDER, () => '').replace(KAIWU_FONTS_ANCHOR, () => '');
  return hashTemplateHtml(html, projectId, revision, true);
}

export async function renderV34TemplateStandaloneHtmlWithFonts(
  projectId: string,
  revision: string,
): Promise<RenderedV34Template | null> {
  const template = getTemplateHtml(projectId);
  if (!template) return null;
  const { html } = await injectInlineFonts(template.replace(BRIDGE_PLACEHOLDER, () => ''));
  return hashTemplateHtml(html, projectId, revision, true);
}
