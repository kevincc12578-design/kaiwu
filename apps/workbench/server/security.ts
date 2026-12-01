import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

export const PROJECT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,63}$/;
export const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MiB

export class WorkbenchHttpError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'WorkbenchHttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function generateSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function isValidProjectId(projectId: string): boolean {
  return PROJECT_ID_REGEX.test(projectId);
}

export function isAllowedControlHost(hostHeader: string | undefined, controlPort: number): boolean {
  if (!hostHeader) return false;
  const normalized = hostHeader.trim().toLowerCase();
  return (
    normalized === `127.0.0.1:${controlPort}` ||
    normalized === `localhost:${controlPort}`
  );
}

export function isAllowedControlOrigin(
  originHeader: string | undefined,
  controlUrl: string,
): boolean {
  if (!originHeader) return false;
  return originHeader.trim() === controlUrl;
}

export function hasValidSessionToken(
  headerValue: string | string[] | undefined,
  expectedToken: string,
): boolean {
  if (typeof headerValue !== 'string' || headerValue.length === 0) {
    return false;
  }
  const actualBuf = Buffer.from(headerValue, 'utf8');
  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function buildPreviewCspHeader(controlUrl: string): string {
  return `default-src 'self' 'unsafe-inline' blob: data:; connect-src 'none'; frame-ancestors ${controlUrl};`;
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function injectWorkbenchMeta(
  html: string,
  sessionToken: string,
  previewOrigin: string,
): string {
  const safeToken = escapeHtmlAttr(sessionToken);
  const safeOrigin = escapeHtmlAttr(previewOrigin);
  const sessionTag = `<meta name="kaiwu-session" content="${safeToken}" />`;
  const originTag = `<meta name="kaiwu-preview-origin" content="${safeOrigin}" />`;

  let next = html;
  if (/<meta\s+name="kaiwu-session"[^>]*>/i.test(next)) {
    next = next.replace(/<meta\s+name="kaiwu-session"[^>]*>/i, sessionTag);
  } else if (next.includes('</head>')) {
    next = next.replace('</head>', `  ${sessionTag}\n</head>`);
  } else {
    next = `${sessionTag}\n${next}`;
  }

  if (/<meta\s+name="kaiwu-preview-origin"[^>]*>/i.test(next)) {
    next = next.replace(/<meta\s+name="kaiwu-preview-origin"[^>]*>/i, originTag);
  } else if (next.includes('</head>')) {
    next = next.replace('</head>', `  ${originTag}\n</head>`);
  } else {
    next = `${originTag}\n${next}`;
  }

  return next;
}

export function resolveSafeStaticPath(rootDir: string, requestPath: string): string | null {
  const decoded = decodeURIComponent(requestPath);
  const normalized = decoded.replaceAll('\\', '/').replace(/^\/+/, '');
  const resolvedRoot = path.resolve(rootDir);
  const candidate = path.resolve(resolvedRoot, normalized);
  const rel = path.relative(resolvedRoot, candidate);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null;
  }
  return candidate;
}

export async function readJsonBody(
  req: IncomingMessage,
  maxBytes: number = MAX_BODY_BYTES,
): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  return new Promise<unknown>((resolve, reject) => {
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        req.pause();
        fail(
          new WorkbenchHttpError(
            413,
            'PAYLOAD_TOO_LARGE',
            `Request payload exceeds the ${maxBytes} byte limit.`,
          ),
        );
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      fail(new WorkbenchHttpError(400, 'BAD_REQUEST', 'Failed to read request body.'));
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (totalBytes === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (raw.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new WorkbenchHttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.'));
      }
    });
  });
}

export function applySecurityHeaders(res: ServerResponse, extra?: Record<string, string>): void {
  res.removeHeader('Access-Control-Allow-Origin');
  res.removeHeader('Access-Control-Allow-Credentials');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      res.setHeader(key, value);
    }
  }
}

export function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>,
): void {
  applySecurityHeaders(res, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
}

export function sendApiError(
  res: ServerResponse,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  sendJson(res, statusCode, {
    ok: false,
    error: details !== undefined ? { code, message, details } : { code, message },
  });
}
