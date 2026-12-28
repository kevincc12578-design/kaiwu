import { readdir, readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ArtDirectionRecipeSchema,
  ComponentManifestSchema,
  DEFAULT_FORBIDDEN_PHRASES,
  EUContractGraphSchema,
  FORBIDDEN_TREE_KIND_PREFIXES,
  KAIWU_PROTOCOL_VERSION,
  ScopedProofWitnessSchema,
  SESSION_HEADER_NAME,
} from '@kaiwu/core-contracts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createStubWorkbenchBackend,
  startWorkbenchServers,
  type RunningWorkbench,
} from '../server/index.js';
import { App } from '../src/App.js';
import {
  FLAGSHIP_PRO_WORKBENCH,
  FLAGSHIP_SPATIAL_SHOWCASE,
  SEED_PROJECTS,
} from '../src/fixtures/seed-projects.js';
import { SEED_COMPONENTS, SEED_RECIPES } from '../src/fixtures/seed-registry.js';
import { PreviewChannelBridge, assertExactOrigin } from '../src/lib/preview-channel.js';

interface RawHttpResult {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

function rawHttpRequest(options: {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<RawHttpResult> {
  const parsed = new URL(options.url);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: Number(parsed.port),
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method ?? 'GET',
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

async function collectFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectFiles(full)));
    } else if (entry.isFile() && /\.(ts|tsx|css|html)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('开物 v3.5 双端口三域安全隔离服务', () => {
  let running: RunningWorkbench;

  beforeAll(async () => {
    running = await startWorkbenchServers({
      controlPort: 0,
      previewPort: 0,
      deps: createStubWorkbenchBackend(),
    });
  });

  afterAll(async () => {
    if (running) {
      await running.close();
    }
  });

  it('Control Server 健康检查无需 Session 且严禁返回 Access-Control-Allow-Origin: *', async () => {
    const res = await fetch(`${running.controlUrl}/api/v1/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');

    const json = (await res.json()) as {
      ok: boolean;
      data: {
        version: string;
        previewOrigin: string;
        registeredRules: number;
        registryCount: number;
      };
    };
    expect(json.ok).toBe(true);
    expect(json.data.previewOrigin).toBe(running.previewOrigin);
    expect(json.data.registeredRules).toBe(16);
    expect(json.data.registryCount).toBe(12);
  });

  it('Control Server 拒绝非白名单 Host 头返回 403', async () => {
    const res = await rawHttpRequest({
      url: `${running.controlUrl}/api/v1/health`,
      headers: { Host: 'evil.attacker.local:4350' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    const json = JSON.parse(res.body) as { ok: false; error: { code: string } };
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe('FORBIDDEN_HOST');
  });

  it('缺失或错误的 X-Kaiwu-Session 访问受保护 API 一律返回 401', async () => {
    const noToken = await fetch(`${running.controlUrl}/api/v1/projects`);
    expect(noToken.status).toBe(401);
    expect(noToken.headers.get('access-control-allow-origin')).toBeNull();

    const wrongToken = await fetch(`${running.controlUrl}/api/v1/projects`, {
      headers: { [SESSION_HEADER_NAME]: '00000000000000000000000000000000' },
    });
    expect(wrongToken.status).toBe(401);
  });

  it('伪造 Origin 或缺失 Origin 的 POST 写请求一律返回 403', async () => {
    const forgedFromPreview = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/verify`,
      {
        method: 'POST',
        headers: {
          [SESSION_HEADER_NAME]: running.sessionToken,
          Origin: running.previewOrigin,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      },
    );
    expect(forgedFromPreview.status).toBe(403);
    expect(forgedFromPreview.headers.get('access-control-allow-origin')).toBeNull();

    const forgedEvil = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/patch`,
      {
        method: 'POST',
        headers: {
          [SESSION_HEADER_NAME]: running.sessionToken,
          Origin: 'http://evil.local:9999',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      },
    );
    expect(forgedEvil.status).toBe(403);
  });

  it('超过 2 MiB 的请求体返回 413 PAYLOAD_TOO_LARGE 且不泄漏堆栈', async () => {
    const hugePayload = JSON.stringify({ pad: 'a'.repeat(2 * 1024 * 1024 + 512) });
    const res = await fetch(`${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/patch`, {
      method: 'POST',
      headers: {
        [SESSION_HEADER_NAME]: running.sessionToken,
        Origin: running.controlUrl,
        'Content-Type': 'application/json',
      },
      body: hugePayload,
    });
    expect(res.status).toBe(413);
    const json = (await res.json()) as { ok: false; error: { code: string; message: string } };
    expect(json.ok).toBe(false);
    expect(json.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(JSON.stringify(json)).not.toContain('at ');
  });

  it('Control Server 首屏 HTML 注入 kaiwu-session 与 kaiwu-preview-origin 元标签', async () => {
    const res = await fetch(`${running.controlUrl}/`);
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    const html = await res.text();
    expect(html).toContain(`<meta name="kaiwu-session" content="${running.sessionToken}"`);
    expect(html).toContain(`<meta name="kaiwu-preview-origin" content="${running.previewOrigin}"`);
  });

  it('Preview Origin Server 拒绝 /api/v1/* 返回 404 且强制输出 connect-src none 与精确 frame-ancestors CSP', async () => {
    const apiAttempt = await fetch(`${running.previewOrigin}/api/v1/projects`);
    expect(apiAttempt.status).toBe(404);
    expect(apiAttempt.headers.get('access-control-allow-origin')).toBeNull();
    const apiCsp = apiAttempt.headers.get('content-security-policy') ?? '';
    expect(apiCsp).toContain("connect-src 'none'");
    expect(apiCsp).toContain(`frame-ancestors ${running.controlUrl}`);

    const traversal = await fetch(`${running.previewOrigin}/preview/..%2F..%2Fpackage.json`);
    expect(traversal.status).toBe(404);

    const previewRes = await fetch(`${running.previewOrigin}/preview/kaiwu-pro-workbench`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers.get('access-control-allow-origin')).toBeNull();
    const csp = previewRes.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'self' 'unsafe-inline' blob: data:");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).toContain(`frame-ancestors ${running.controlUrl}`);

    const html = await previewRes.text();
    expect(html).toContain('data-eu-id="eu-pro-root"');
    expect(html).toContain('data-eu-id="eu-pro-folder-shelf"');
    // 不允许任何外链资源请求
    expect(html).not.toMatch(/<(?:script|link|img)[^>]+(?:src|href)="https?:\/\//i);
    for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
      expect(html).not.toContain(phrase);
    }

    const spatialRes = await fetch(`${running.previewOrigin}/preview/kaiwu-spatial-showcase`);
    expect(spatialRes.status).toBe(200);
    const spatialHtml = await spatialRes.text();
    expect(spatialHtml).toContain('data-eu-3d-proxy="eu-sp-prism-stage"');
    expect(spatialHtml).toContain('data-kaiwu-fallback="true"');
    expect(spatialHtml).toContain('data-scroll-chapter=');
  });

  it('完整 API 闭环：读取项目、拦截 LOCKED 节点、合法 patch 推进修订、诚实 verify 与假设签认', async () => {
    const authHeaders = {
      [SESSION_HEADER_NAME]: running.sessionToken,
      Origin: running.controlUrl,
      'Content-Type': 'application/json',
    };

    // 1. 列出项目（初始均无 witness -> BLOCKED）
    const listRes = await fetch(`${running.controlUrl}/api/v1/projects`, {
      headers: { [SESSION_HEADER_NAME]: running.sessionToken },
    });
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      ok: true;
      data: { projects: Array<{ projectId: string; admission: string; revision: string }> };
    };
    expect(listJson.data.projects).toHaveLength(2);
    expect(listJson.data.projects.every((p) => p.admission === 'BLOCKED')).toBe(true);

    // 2. 尝试修改 LOCKED 节点 eu-pro-shell -> 403 LOCKED_NODE_VIOLATION
    const lockedPatch = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/patch`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          projectId: 'kaiwu-pro-workbench',
          expectedBaseRevision: 'rev-0001',
          writeSet: ['eu-pro-shell'],
          impactRefs: ['eu-pro-shell'],
          advisoryReferences: [],
          nodePatches: [
            { op: 'update', nodeId: 'eu-pro-shell', partial: { name: '非法改名' } },
          ],
          atomPatches: [],
        }),
      },
    );
    expect(lockedPatch.status).toBe(403);
    const lockedJson = (await lockedPatch.json()) as { ok: false; error: { code: string } };
    expect(lockedJson.error.code).toBe('LOCKED_NODE_VIOLATION');

    // 3. 合法修改 OPEN 节点 eu-pro-folder-shelf -> rev-0002
    const openPatch = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/patch`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          projectId: 'kaiwu-pro-workbench',
          expectedBaseRevision: 'rev-0001',
          writeSet: ['eu-pro-folder-shelf'],
          impactRefs: ['eu-pro-folder-shelf'],
          advisoryReferences: [],
          nodePatches: [
            {
              op: 'update',
              nodeId: 'eu-pro-folder-shelf',
              partial: {
                componentRef: {
                  registryId: '@kaiwu/magnetic-folder-card',
                  versionRange: '^3.5.0',
                  variant: 'archive',
                  paramOverrides: { flapTilt: -26, sheetLift: 28, stiffness: 260, damping: 28 },
                },
              },
            },
          ],
          atomPatches: [],
        }),
      },
    );
    expect(openPatch.status).toBe(200);
    const patchJson = (await openPatch.json()) as {
      ok: true;
      data: {
        contract: { revision: string };
        deltaLedger: { baseRevision: string; nextRevision: string; changedIds: string[] };
        artifactHash: string;
      };
    };
    expect(patchJson.data.contract.revision).toBe('rev-0002');
    expect(patchJson.data.deltaLedger.baseRevision).toBe('rev-0001');
    expect(patchJson.data.deltaLedger.nextRevision).toBe('rev-0002');
    expect(patchJson.data.deltaLedger.changedIds).toContain('eu-pro-folder-shelf');
    expect(patchJson.data.artifactHash.startsWith('sha256:')).toBe(true);

    // 4. 使用过期 revision 再次 patch -> 409 REVISION_CONFLICT
    const stalePatch = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/patch`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          projectId: 'kaiwu-pro-workbench',
          expectedBaseRevision: 'rev-0001',
          writeSet: ['eu-pro-folder-shelf'],
          impactRefs: [],
          advisoryReferences: [],
          nodePatches: [],
          atomPatches: [],
        }),
      },
    );
    expect(stalePatch.status).toBe(409);

    // 5. 触发 verify：stub 严守零伪验证红线，静态规则 PASS，运行时规则诚实 UNKNOWN -> BLOCKED
    const verifyRes = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/verify`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({}),
      },
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as { ok: true; data: { witness: unknown } };
    const witness = ScopedProofWitnessSchema.parse(verifyJson.data.witness);
    expect(witness.snapshotRevision).toBe('rev-0002');
    expect(witness.admission).toBe('BLOCKED');
    expect(witness.summary.unknown).toBeGreaterThan(0);

    // 6. 签认假设（绑定当前修订 rev-0002）
    const asmRes = await fetch(
      `${running.controlUrl}/api/v1/projects/kaiwu-pro-workbench/assumptions`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          action: 'confirm',
          assumptionId: 'asm-pro-async-latency',
          expectedRevision: 'rev-0002',
        }),
      },
    );
    expect(asmRes.status).toBe(200);
    const asmJson = (await asmRes.json()) as {
      ok: true;
      data: { assumptions: Array<{ assumptionId: string; status: string }> };
    };
    expect(asmJson.data.assumptions[0]?.status).toBe('confirmed');

    // 7. 组件库筛选与导出
    const regRes = await fetch(`${running.controlUrl}/api/v1/registry?category=tactile-3d`, {
      headers: { [SESSION_HEADER_NAME]: running.sessionToken },
    });
    expect(regRes.status).toBe(200);
    const regJson = (await regRes.json()) as {
      ok: true;
      data: { components: unknown[]; recipes: unknown[] };
    };
    expect(regJson.data.components).toHaveLength(5);
    expect(regJson.data.recipes).toHaveLength(2);

    const exportRes = await fetch(`${running.controlUrl}/api/v1/registry/export`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        componentId: '@kaiwu/synced-prism-stage',
        target: 'single-file-html',
      }),
    });
    expect(exportRes.status).toBe(200);
    const exportJson = (await exportRes.json()) as {
      ok: true;
      data: { files: Array<{ path: string; content: string }>; artifactHash: string };
    };
    expect(exportJson.data.files).toHaveLength(1);
    expect(exportJson.data.artifactHash.startsWith('sha256:')).toBe(true);
  });
});

describe('旗舰契约样板、活体组件库、MessageChannel 协议与前端安全红线', () => {
  it('2 个旗舰样板契约 100% 通过 Zod 校验且满足 GN-01..04 拓扑与双索引等价', () => {
    expect(SEED_PROJECTS).toHaveLength(2);
    expect(FLAGSHIP_PRO_WORKBENCH.projectId).toBe('kaiwu-pro-workbench');
    expect(FLAGSHIP_SPATIAL_SHOWCASE.projectId).toBe('kaiwu-spatial-showcase');
    expect(FLAGSHIP_PRO_WORKBENCH.assumptions.some((a) => a.status === 'open')).toBe(true);

    for (const contract of SEED_PROJECTS) {
      const parsed = EUContractGraphSchema.parse(contract);
      const nodeMap = new Map(parsed.nodes.map((n) => [n.id, n]));
      expect(nodeMap.has(parsed.rootId)).toBe(true);

      const seenSlots = new Set<string>();
      for (const node of parsed.nodes) {
        expect(node.childrenIds.length).toBeLessThanOrEqual(7);
        for (const prefix of FORBIDDEN_TREE_KIND_PREFIXES) {
          expect(node.nodeKind.startsWith(prefix)).toBe(false);
        }
        if (node.templateSlot) {
          expect(seenSlots.has(node.templateSlot)).toBe(false);
          seenSlots.add(node.templateSlot);
        }
        for (const childId of node.childrenIds) {
          expect(nodeMap.get(childId)?.parentId).toBe(node.id);
        }
      }

      // 校验 7 区段原子双索引严格等价（atomRefs ↔ usedBy）
      const atomUsers = new Map<string, string[]>();
      for (const section of [
        parsed.atoms.surface,
        parsed.atoms.typography,
        parsed.atoms.layout,
        parsed.atoms.motion,
        parsed.atoms.spatial3d,
        parsed.atoms.narrative,
        parsed.atoms.evidence,
      ]) {
        for (const [atomId, entry] of Object.entries(section)) {
          atomUsers.set(atomId, entry.usedBy);
          for (const nodeId of entry.usedBy) {
            expect(nodeMap.get(nodeId)?.atomRefs).toContain(atomId);
          }
        }
      }
      for (const node of parsed.nodes) {
        for (const atomId of node.atomRefs) {
          expect(atomUsers.get(atomId)).toContain(node.id);
        }
      }
    }
  });

  it('12 枚活体组件与 2 套精确 Hex 美学配方 100% 通过 Schema 校验', () => {
    expect(SEED_COMPONENTS).toHaveLength(12);
    for (const comp of SEED_COMPONENTS) {
      expect(() => ComponentManifestSchema.parse(comp)).not.toThrow();
    }
    const pro = ArtDirectionRecipeSchema.parse(SEED_RECIPES['pro-workbench']);
    const editorial = ArtDirectionRecipeSchema.parse(SEED_RECIPES['tactile-editorial']);
    expect(pro.modes.light['--kw-bg']).toBe('#F6F4EF');
    expect(pro.modes.dark['--kw-bg']).toBe('#0E1014');
    expect(pro.modes.light['--kw-accent']).toBe('#C84B31');
    expect(editorial.modes.dark['--kw-bg']).toBe('#090B10');
    expect(editorial.modes.dark['--kw-accent']).toBe('#3B82F6');
  });

  it('PreviewChannelBridge 严禁通配符 origin，严格校验 rev 并支持双向 MessageChannel 通信', async () => {
    expect(() => assertExactOrigin('*')).toThrow();
    expect(() => assertExactOrigin('')).toThrow();
    expect(assertExactOrigin('http://127.0.0.1:4351/')).toBe('http://127.0.0.1:4351');

    const selected: string[] = [];
    const statuses: string[] = [];
    let capturedOrigin = '';
    let capturedPort2: MessagePort | null = null;
    const receivedByPreview: unknown[] = [];

    const bridge = new PreviewChannelBridge({
      previewOrigin: 'http://127.0.0.1:4351',
      onSelectEu: (id) => selected.push(id),
      onTelemetry: () => {},
      onStatusChange: (s) => statuses.push(s),
    });

    const fakeIframe = {
      contentWindow: {
        postMessage(_msg: unknown, targetOrigin: string, transfer?: Transferable[]) {
          capturedOrigin = targetOrigin;
          capturedPort2 = (transfer?.[0] as MessagePort | undefined) ?? null;
          if (capturedPort2) {
            capturedPort2.onmessage = (ev) => receivedByPreview.push(ev.data);
          }
        },
      },
    } as unknown as HTMLIFrameElement;

    bridge.highlightEu('eu-pro-folder-shelf');
    bridge.connect(fakeIframe, 'rev-0001');

    expect(capturedOrigin).toBe('http://127.0.0.1:4351');
    expect(capturedPort2).not.toBeNull();

    // 模拟过期 rev 消息被静默丢弃
    capturedPort2!.postMessage({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: 'rev-stale',
      type: 'SELECT_EU',
      euId: 'eu-stale',
    });
    // 模拟正确 rev 握手 ACK 与 SELECT_EU
    capturedPort2!.postMessage({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: 'rev-0001',
      type: 'HANDSHAKE_ACK',
    });
    capturedPort2!.postMessage({
      proto: KAIWU_PROTOCOL_VERSION,
      rev: 'rev-0001',
      type: 'SELECT_EU',
      euId: 'eu-pro-data-panel',
    });

    // ACK and the queued highlight travel in opposite directions and can land
    // on different event-loop turns. Await both messages, even on a busy host.
    try {
      await vi.waitFor(() => {
        expect(statuses).toContain('connected');
        expect(selected).toEqual(['eu-pro-data-panel']);
        expect(receivedByPreview).toContainEqual(expect.objectContaining({
          type: 'HIGHLIGHT_EU',
          proto: KAIWU_PROTOCOL_VERSION,
          rev: 'rev-0001',
          euId: 'eu-pro-folder-shelf',
        }));
      });
    } finally {
      bridge.dispose();
      capturedPort2!.close();
    }
  });

  it('工作台 React UI 严格使用无 allow-same-origin 的 sandbox iframe，无 Witness 时诚实显示 BLOCKED，源码零禁词零 innerHTML', async () => {
    const markup = renderToStaticMarkup(React.createElement(App));
    expect(markup).toContain('sandbox="allow-scripts allow-forms allow-downloads"');
    expect(markup).not.toContain('allow-same-origin');
    expect(markup).not.toContain('allow-top-navigation');
    expect(markup).toContain('待实机证伪 · BLOCKED');
    expect(markup).not.toContain('0/0');

    const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
    const files = await collectFiles(srcDir);
    expect(files.length).toBeGreaterThan(5);

    for (const file of files) {
      const content = await readFile(file, 'utf8');
      expect(content, `${file} must not use dangerouslySetInnerHTML`).not.toContain(
        'dangerouslySetInnerHTML',
      );
      expect(content, `${file} must not use .innerHTML`).not.toMatch(/\.innerHTML\s*=/);
      expect(content, `${file} must not postMessage to wildcard '*'`).not.toMatch(
        /postMessage\([^)]*['"]\*['"]/,
      );
      for (const phrase of DEFAULT_FORBIDDEN_PHRASES) {
        expect(content, `${file} contains forbidden phrase "${phrase}"`).not.toContain(phrase);
      }
    }
  });
});
