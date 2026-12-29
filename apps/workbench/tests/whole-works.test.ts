import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SESSION_HEADER_NAME } from '@kaiwu/core-contracts';
import { WHOLE_WORKS, readWholeWork, wholeWorkSummary } from '@kaiwu/registry';
import { describe, expect, it } from 'vitest';
import { createRealWorkbenchBackend, startWorkbenchServers } from '../server/index.js';
import { createWorkLibrary } from '../server/work-library.js';
import { DEFAULT_TEMPLATE_ROOT } from '../server/v34-templates.js';
import { projectLocation } from '../src/lib/project-route.js';
import { matchesWholeWork } from '../src/lib/whole-work.js';

describe('整页作品与可编辑模板共用工作台', () => {
  it('按编号和原件摘要验证链接，不接受另一份作品、重复摘要或丢失的摘要', () => {
    const work = WHOLE_WORKS[0]!;
    const entry = wholeWorkSummary(work);
    const detail = { work, format: work.format, revision: work.revision, contentDigest: work.contentDigest, previewUrl: '' };
    const location = new URL(projectLocation('http://127.0.0.1:4360/?library=works', work.projectId));
    expect(location.searchParams.has('library')).toBe(false);
    expect(matchesWholeWork(entry, detail, location.search)).toBe(true);
    location.searchParams.set('contentDigest', work.contentDigest);
    expect(matchesWholeWork(entry, detail, location.search)).toBe(true);
    expect(matchesWholeWork(entry, { ...detail, work: WHOLE_WORKS[1]! }, location.search)).toBe(false);
    expect(matchesWholeWork(entry, { ...detail, contentDigest: '' }, location.search)).toBe(false);
    location.searchParams.append('contentDigest', work.contentDigest);
    expect(matchesWholeWork(entry, detail, location.search)).toBe(false);
    expect(() => readWholeWork({ ...work, projectId: '../outside' })).toThrow();
    expect(() => readWholeWork({ ...work, contentDigest: WHOLE_WORKS[1]!.contentDigest })).toThrow();
  });

  it('其他模板根不带出原作，已有同名工程优先', async () => {
    const foreign = createWorkLibrary(path.join(tmpdir(), 'external'), async () => false);
    expect(foreign.summaries(new Set())).toEqual([]);
    const id = WHOLE_WORKS[0]!.projectId;
    const library = createWorkLibrary(DEFAULT_TEMPLATE_ROOT, async key => key === id);
    expect(await library.getWholeWork(id)).toBeUndefined();
    expect(await library.render(id)).toBeUndefined();
    expect((await library.listRegistry({ q: id })).works).toEqual([]);
    expect(library.summaries(new Set([id]))).toHaveLength(2);
  });

  it('工作台双端口读取、检索、预览与下载同一份原作', async () => {
    const scratch = await mkdtemp(path.join(tmpdir(), 'kaiwu-works-'));
    const deps = createRealWorkbenchBackend({
      dataDir: path.join(scratch, 'projects'), trustRootDir: path.join(scratch, 'trust'),
    });
    const server = await startWorkbenchServers({ controlPort: 0, previewPort: 0, deps });
    try {
      const auth = { [SESSION_HEADER_NAME]: server.sessionToken, Origin: server.controlUrl };
      const request = (url: string, body?: object) => fetch(server.controlUrl + '/api/v1/' + url, {
        headers: { ...auth, 'Content-Type': 'application/json' },
        ...(body && { method: 'POST', body: JSON.stringify(body) }),
      });
      const projects = (await (await request('projects')).json()).data.projects;
      expect(projects).toHaveLength(34);
      const registry = (await (await request('registry')).json()).data;
      expect(registry.components).toHaveLength(88);
      expect(registry.eu3Baseline).toHaveLength(17);
      expect(registry.works).toEqual(WHOLE_WORKS);
      expect(registry.works.map((w: { componentIds: string[] }) => w.componentIds.length)).toEqual([7, 7, 6]);
      const componentId = '@kaiwu/mo-revenue-trend';
      const part = await fetch(server.previewOrigin + '/preview/comp-mo-revenue-trend');
      expect(part.status).toBe(200);
      expect(part.headers.get('X-Kaiwu-Revision')).toBe('comp-3.6.0');
      expect(await part.text()).toContain('eu-comp-mo-revenue-trend');
      const params = { goal: 640000, finish: '实色' };
      for (const target of ['react-source','single-file-html'] as const) {
        const result = await request('registry/export', { componentId, target, paramOverrides: params });
        expect(result.status).toBe(200);
        const files = (await result.json()).data.files as { path: string; content: string }[];
        const main = target === 'react-source' ? files.find(f => f.path === 'components/index.ts') : files[0];
        expect(main?.content).toContain('640000');
        expect(main?.content).toContain('实色');
        const invalid = await request('registry/export', { componentId, target, paramOverrides: { goal: -1 } });
        expect(invalid.status).toBe(422);
        expect((await invalid.json()).error.code).toBe('INVALID_COMPONENT_PARAM');
      }
      const filtered = (await (await request('registry?q=' + encodeURIComponent('毛玻璃'))).json()).data;
      expect(filtered.works).toEqual([WHOLE_WORKS[2]]);
      for (const work of WHOLE_WORKS) {
        const { projectId, contentDigest } = work;
        const detail = (await (await request('projects/' + projectId)).json()).data;
        expect(detail).toMatchObject({ work, latestWitness: null, witnessVerifiedOffline: false, contentDigest });
        expect(detail).not.toHaveProperty('contract');
        const original = await readFile(new URL('../../../demos/' + projectId + '/index.html', import.meta.url), 'utf8');
        const preview = await fetch(detail.previewUrl);
        expect(preview.headers.get('X-Kaiwu-Artifact-Hash')).toBe(contentDigest);
        expect(await preview.text()).toBe(original.replaceAll('\r\n', '\n'));
        const output = (await (await request('registry/export', { projectId, target: 'single-file-html' })).json()).data;
        expect(output.artifactHash).toBe(contentDigest);
        expect(output.files[0].content).toBe(original.replaceAll('\r\n', '\n'));
        const invalid = await request('registry/export', { projectId, target: 'react-source' });
        expect(invalid.status).toBe(422);
        expect((await invalid.json()).error.code).toBe('WORK_HTML_ONLY');
      }
    } finally {
      await server.close();
      await rm(scratch, { recursive: true, force: true });
    }
  }, 60_000);
});
