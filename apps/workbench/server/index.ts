import { readFile } from 'node:fs/promises';
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ChangeInputEUSchema,
  DEFAULT_CONTROL_PORT,
  DEFAULT_PREVIEW_PORT,
  KAIWU_VERSION,
  ParamValueSchema,
  PolicyIdSchema,
  SESSION_HEADER_NAME,
} from '@kaiwu/core-contracts';
import { resolveFontAsset } from '@kaiwu/fonts';
import { z } from 'zod';
import { buildEu3BaselineApiPayload, formatProjectDetailResponse, parsePreviewQueryContext } from './eu-assembly-routes.js';
import { BLOCKED_PERMISSIONS, createStubWorkbenchBackend, type WorkbenchBackendDeps } from './runtime-bridge.js';
import {
  WorkbenchHttpError,
  applySecurityHeaders,
  buildPreviewCspHeader,
  generateSessionToken,
  hasValidSessionToken,
  injectWorkbenchMeta,
  isAllowedControlHost,
  isAllowedControlOrigin,
  isValidProjectId,
  readJsonBody,
  resolveSafeStaticPath,
  sendApiError,
  sendJson,
} from './security.js';

export type { ProjectListItem, StubBackendOptions, WorkbenchBackendDeps } from './runtime-bridge.js';
export { createStubWorkbenchBackend } from './runtime-bridge.js';
export { createRealWorkbenchBackend, type RealWorkbenchBackendOptions } from './real-backend.js';

export interface WorkbenchServerOptions {
  controlPort?: number;
  previewPort?: number;
  staticUiDir?: string;
  deps: WorkbenchBackendDeps;
}

export interface RunningWorkbench {
  controlUrl: string;
  previewOrigin: string;
  sessionToken: string;
  close(): Promise<void>;
}

const AssumptionsBodySchema = z.object({
  action: z.enum(['confirm', 'confirm_all', 'reset']),
  assumptionId: z.string().min(1).optional(),
  expectedRevision: z.string().min(1),
});

const VerifyBodySchema = z.object({
  forceRebuild: z.boolean().optional(),
  policyId: PolicyIdSchema.optional(),
});

const VisualReviewBodySchema = z.object({
  expectedRevision: z.string().min(1),
  status: z.enum(['SIGNED_OFF', 'REJECTED']),
  reviewer: z.string().min(1).max(64),
  notes: z.string().max(500).default(''),
}).strict();

const ExportBodySchema = z.object({
  projectId: z.string().min(1).optional(),
  componentId: z.string().min(1).optional(),
  paramOverrides: z.record(ParamValueSchema).optional(),
  target: z.enum(['react-source', 'single-file-html']),
});

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const FALLBACK_SHELL_HTML = `<!doctype html>
<html lang="zh-CN" data-theme="light">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>开物 v3.6 · 三域隔离实时调参工作台</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

function listenLoopback(server: Server, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      const addr = server.address() as AddressInfo | null;
      if (!addr) {
        reject(new Error('Failed to bind server port.'));
        return;
      }
      resolve(addr.port);
    });
  });
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

async function readStaticFile(
  staticUiDir: string,
  reqPath: string,
): Promise<{ content: Buffer; ext: string } | null> {
  const safePath = resolveSafeStaticPath(staticUiDir, reqPath);
  if (!safePath) return null;
  try {
    const content = await readFile(safePath);
    return { content, ext: path.extname(safePath).toLowerCase() };
  } catch {
    return null;
  }
}

function rawRequestPathname(requestTarget: string): string {
  return requestTarget.replace(/^https?:\/\/[^/?#]*/i, '').split(/[?#]/, 1)[0] ?? '/';
}

function sendFontAsset(res: ServerResponse, method: 'GET' | 'HEAD', pathname: string): void {
  const asset = resolveFontAsset(pathname);
  if (!asset) {
    applySecurityHeaders(res, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.statusCode = 404;
    res.end(method === 'HEAD' ? undefined : 'Font asset not found');
    return;
  }

  applySecurityHeaders(res, {
    'Content-Type': asset.contentType,
    'Cache-Control': asset.cacheControl,
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
  });
  res.statusCode = 200;
  res.end(method === 'HEAD' ? undefined : asset.content);
}

export async function startWorkbenchServers(
  options: WorkbenchServerOptions,
): Promise<RunningWorkbench> {
  const requestedControlPort = options.controlPort ?? DEFAULT_CONTROL_PORT;
  const requestedPreviewPort = options.previewPort ?? DEFAULT_PREVIEW_PORT;
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const staticUiDir = options.staticUiDir ?? path.resolve(currentDir, '..', 'dist');
  const sessionToken = generateSessionToken();
  const deps = options.deps;

  let actualControlPort = requestedControlPort;
  let actualPreviewPort = requestedPreviewPort;
  let controlUrl = `http://127.0.0.1:${actualControlPort}`;
  let previewOrigin = `http://127.0.0.1:${actualPreviewPort}`;

  const handleControlRequest = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      if (!isAllowedControlHost(req.headers.host, actualControlPort)) {
        sendApiError(res, 403, 'FORBIDDEN_HOST', 'Host header is not permitted by Control Server.');
        return;
      }

      const method = (req.method ?? 'GET').toUpperCase();
      const target = req.url ?? '/';
      const parsedUrl = new URL(target, controlUrl);
      const rawPathname = rawRequestPathname(target);
      // The URL parser normalizes dot segments. Keep font requests on their allowlisted route.
      const pathname = rawPathname.startsWith('/fonts/') ? rawPathname : parsedUrl.pathname;

      if (pathname.startsWith('/api/v1/')) {
        // 仅 /api/v1/health 免 session token，其余 API 强制校验
        if (pathname === '/api/v1/health') {
          if (method !== 'GET') {
            sendApiError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed for health check.');
            return;
          }
          const healthMeta = deps.getHealthMeta
            ? await deps.getHealthMeta()
            : { activeDomains: ['uiux', 'web', '3d', 'kit'], registeredRules: 16, registryCount: 12, policyIds: undefined, trustRootKeyId: undefined };
          sendJson(res, 200, {
            ok: true,
            data: {
              version: KAIWU_VERSION,
              controlPort: actualControlPort,
              previewOrigin,
              activeDomains: healthMeta.activeDomains,
              registeredRules: healthMeta.registeredRules,
              registryCount: healthMeta.registryCount,
              policyIds: healthMeta.policyIds ?? PolicyIdSchema.options,
              trustRootKeyId: healthMeta.trustRootKeyId ?? '',
            },
          });
          return;
        }

        if (!hasValidSessionToken(req.headers[SESSION_HEADER_NAME], sessionToken)) {
          sendApiError(res, 401, 'UNAUTHORIZED_SESSION', 'Missing or invalid X-Kaiwu-Session header.');
          return;
        }

        if (req.headers.origin !== undefined || method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
          if (!isAllowedControlOrigin(req.headers.origin, controlUrl)) {
            sendApiError(res, 403, 'FORBIDDEN_ORIGIN', 'Origin header does not match Control Server origin.');
            return;
          }
        }

        // GET /api/v1/projects
        if (pathname === '/api/v1/projects' && method === 'GET') {
          const projects = await deps.listProjects();
          sendJson(res, 200, { ok: true, data: { projects } });
          return;
        }

        // GET /api/v1/registry
        if (pathname === '/api/v1/registry' && method === 'GET') {
          const category = parsedUrl.searchParams.get('category') || undefined;
          const tier = parsedUrl.searchParams.get('tier') || undefined;
          const q = parsedUrl.searchParams.get('q') || undefined;
          const result = await deps.listRegistry({ category, tier, q });
          sendJson(res, 200, { ok: true, data: result });
          return;
        }
        if (pathname === '/api/v1/eu3-baseline' && method === 'GET') {
          sendJson(res, 200, { ok: true, data: buildEu3BaselineApiPayload() });
          return;
        }

        // POST /api/v1/registry/export
        if (pathname === '/api/v1/registry/export' && method === 'POST') {
          const raw = await readJsonBody(req);
          const parsed = ExportBodySchema.safeParse(raw);
          if (!parsed.success) {
            sendApiError(res, 400, 'INVALID_EXPORT_INPUT', 'Export request body failed schema validation.');
            return;
          }
          const exported = await deps.exportArtifact(parsed.data);
          sendJson(res, 200, { ok: true, data: exported });
          return;
        }

        // /api/v1/projects/:id[/:action]
        const projectMatch = /^\/api\/v1\/projects\/([^/]+)(?:\/(patch|verify|assumptions|visual-review))?$/.exec(pathname);
        if (projectMatch && projectMatch[1]) {
          const projectId = decodeURIComponent(projectMatch[1]);
          const action = projectMatch[2];
          if (!isValidProjectId(projectId)) {
            sendApiError(res, 400, 'INVALID_PROJECT_ID', 'Project identifier violates naming rules.');
            return;
          }

          if (!action && method === 'GET') {
            const work = await deps.getWholeWork?.(projectId);
            if (work) {
              sendJson(res, 200, { ok: true, data: {
                work, format: work.format, previewUrl: previewOrigin + '/preview/' + projectId,
                revision: work.revision, contentDigest: work.contentDigest, latestWitness: null, witnessVerifiedOffline: false,
              } });
              return;
            }
            const detail = await deps.getProject(projectId);
            if (!detail) {
              sendApiError(res, 404, 'PROJECT_NOT_FOUND', `Project "${projectId}" was not found.`);
              return;
            }
            sendJson(res, 200, { ok: true, data: formatProjectDetailResponse(detail, previewOrigin) });
            return;
          }

          if (action === 'patch' && method === 'POST') {
            const raw = await readJsonBody(req);
            const parsed = ChangeInputEUSchema.safeParse(raw);
            if (!parsed.success) {
              sendApiError(res, 400, 'INVALID_PATCH_BODY', 'ChangeInputEU failed validation.');
              return;
            }
            const result = await deps.patchProject(projectId, { ...parsed.data, actorRole: 'patch_agent' }, { controlOrigin: controlUrl });
            sendJson(res, 200, {
              ok: true,
              data: {
                contract: result.contract,
                deltaLedger: result.deltaLedger,
                previewUrl: `${previewOrigin}/preview/${projectId}?rev=${encodeURIComponent(result.contract.revision)}`,
                artifactHash: result.artifactHash,
              },
            });
            return;
          }

          if (action === 'verify' && method === 'POST') {
            const raw = await readJsonBody(req);
            const parsed = VerifyBodySchema.safeParse(raw);
            if (!parsed.success) {
              sendApiError(res, 400, 'INVALID_VERIFY_BODY', 'Verify payload failed validation.');
              return;
            }
            const verified = await deps.verifyProject(projectId, parsed.data);
            const executedProbes = Array.from(
              new Set(
                verified.witness.ruleResults
                  .filter((r) => r.verdict === 'PASS' || r.verdict === 'FAIL')
                  .map((r) => r.ruleId),
              ),
            );
            sendJson(res, 200, {
              ok: true,
              data: {
                witness: verified.witness,
                witnessVerifiedOffline: verified.witnessVerifiedOffline ?? false,
                observationSummary: {
                  executedProbes,
                  durationMs: verified.durationMs,
                  consoleErrorCount: verified.consoleErrorCount ?? 0,
                },
              },
            });
            return;
          }

          if (action === 'assumptions' && method === 'POST') {
            const raw = await readJsonBody(req);
            const parsed = AssumptionsBodySchema.safeParse(raw);
            if (!parsed.success) {
              sendApiError(res, 400, 'INVALID_ASSUMPTION_BODY', 'Assumption request body failed validation.');
              return;
            }
            const managed = await deps.manageAssumptions({
              projectId,
              expectedRevision: parsed.data.expectedRevision,
              action: parsed.data.action,
              assumptionId: parsed.data.assumptionId,
            });
            sendJson(res, 200, {
              ok: true,
              data: {
                revision: managed.contract.revision,
                assumptions: managed.contract.assumptions,
                admission: managed.witness?.admission ?? 'BLOCKED',
                engineering: managed.witness?.engineering ?? 'UNKNOWN',
                visual: managed.witness?.visual ?? 'PENDING',
                permissions: managed.witness?.permissions ?? BLOCKED_PERMISSIONS,
                witnessVerifiedOffline: managed.witnessVerifiedOffline ?? false,
                witness: managed.witness,
              },
            });
            return;
          }

          if (action === 'visual-review' && method === 'POST') {
            const parsed = VisualReviewBodySchema.safeParse(await readJsonBody(req));
            if (!parsed.success) {
              sendApiError(res, 400, 'INVALID_VISUAL_REVIEW_BODY', 'Visual review request body failed schema validation.');
              return;
            }
            const reviewed = await deps.submitVisualReview(projectId, parsed.data);
            const { witness } = reviewed;
            sendJson(res, 200, {
              ok: true,
              data: { ...reviewed, revision: witness.snapshotRevision, engineering: witness.engineering, visual: witness.visual },
            });
            return;
          }
        }

        sendApiError(res, 404, 'API_NOT_FOUND', 'Requested API endpoint does not exist.');
        return;
      }

      // 静态前端资源路由（仅支持 GET / HEAD）
      if (method !== 'GET' && method !== 'HEAD') {
        sendApiError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed for static UI routes.');
        return;
      }

      if (pathname === '/' || pathname === '/index.html') {
        const indexFile = await readStaticFile(staticUiDir, 'index.html');
        const baseHtml = indexFile ? indexFile.content.toString('utf8') : FALLBACK_SHELL_HTML;
        const injected = injectWorkbenchMeta(baseHtml, sessionToken, previewOrigin);
        applySecurityHeaders(res, {
          'Content-Type': 'text/html; charset=utf-8',
        });
        res.statusCode = 200;
        res.end(method === 'HEAD' ? undefined : injected);
        return;
      }

      if (pathname === '/favicon.ico') {
        applySecurityHeaders(res);
        res.statusCode = 204;
        res.end();
        return;
      }

      if (pathname.startsWith('/fonts/')) {
        sendFontAsset(res, method, rawPathname);
        return;
      }

      const staticAsset = await readStaticFile(staticUiDir, pathname);
      if (staticAsset) {
        const contentType = MIME_MAP[staticAsset.ext] ?? 'application/octet-stream';
        applySecurityHeaders(res, { 'Content-Type': contentType });
        res.statusCode = 200;
        res.end(method === 'HEAD' ? undefined : staticAsset.content);
        return;
      }

      sendApiError(res, 404, 'NOT_FOUND', 'Requested resource was not found.');
    } catch (error) {
      if (error instanceof WorkbenchHttpError) {
        sendApiError(res, error.statusCode, error.code, error.message, error.details);
        return;
      }
      sendApiError(res, 500, 'INTERNAL_ERROR', 'Internal workbench server error.');
    }
  };

  const handlePreviewRequest = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const cspHeader = buildPreviewCspHeader(controlUrl);
      const method = (req.method ?? 'GET').toUpperCase();
      const target = req.url ?? '/';
      const parsedUrl = new URL(target, previewOrigin);
      const rawPathname = rawRequestPathname(target);
      const pathname = rawPathname.startsWith('/fonts/') ? rawPathname : parsedUrl.pathname;

      applySecurityHeaders(res, {
        'Content-Security-Policy': cspHeader,
      });

      // 预览面严禁提供任何 /api/* 路由
      if (pathname.startsWith('/api/')) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            ok: false,
            error: { code: 'PREVIEW_API_FORBIDDEN', message: 'Preview origin does not serve API routes.' },
          }),
        );
        return;
      }

      if (method !== 'GET' && method !== 'HEAD') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Method Not Allowed');
        return;
      }

      if (pathname.startsWith('/fonts/')) {
        sendFontAsset(res, method, rawPathname);
        return;
      }

      const projectId = /^\/preview\/([^/]+)$/.exec(pathname)?.[1];
      if (!projectId || !isValidProjectId(projectId)) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Preview artifact not found');
        return;
      }

      const rendered = await deps.renderPreviewHtml(projectId, parsePreviewQueryContext(parsedUrl, controlUrl));
      if (!rendered) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Preview artifact not found');
        return;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Kaiwu-Artifact-Hash', rendered.artifactHash);
      res.setHeader('X-Kaiwu-Revision', rendered.revision);
      res.end(method === 'HEAD' ? undefined : rendered.html);
    } catch {
      applySecurityHeaders(res, {
        'Content-Security-Policy': buildPreviewCspHeader(controlUrl),
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.statusCode = 500;
      res.end('Preview render error');
    }
  };

  const controlServer = http.createServer((req, res) => {
    void handleControlRequest(req, res);
  });
  const previewServer = http.createServer((req, res) => {
    void handlePreviewRequest(req, res);
  });

  try {
    actualControlPort = await listenLoopback(controlServer, requestedControlPort);
    controlUrl = `http://127.0.0.1:${actualControlPort}`;
    actualPreviewPort = await listenLoopback(previewServer, requestedPreviewPort);
    previewOrigin = `http://127.0.0.1:${actualPreviewPort}`;
  } catch (err) {
    await Promise.allSettled([closeServer(controlServer), closeServer(previewServer)]);
    throw err;
  }

  return {
    controlUrl,
    previewOrigin,
    sessionToken,
    async close() {
      await Promise.all([closeServer(controlServer), closeServer(previewServer)]);
    },
  };
}

export function createWorkbenchServer(
  deps?: WorkbenchBackendDeps,
  options?: Omit<WorkbenchServerOptions, 'deps'>,
): Promise<RunningWorkbench> {
  const controlPort = options?.controlPort ?? DEFAULT_CONTROL_PORT;
  const resolvedDeps =
    deps ?? createStubWorkbenchBackend({ controlOrigin: `http://127.0.0.1:${controlPort}` });
  return startWorkbenchServers({
    ...options,
    controlPort,
    deps: resolvedDeps,
  });
}
