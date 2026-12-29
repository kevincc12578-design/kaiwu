import type { ComponentCategory, SpatialTier } from '@kaiwu/core-contracts';
import {
  ART_DIRECTION_RECIPES, readWholeWork, searchRegistry, searchWholeWorks, wholeWorkSummary, type WholeWork,
} from '@kaiwu/registry';
import { augmentRegistryResponse } from './eu-assembly-routes.js';
import type { WorkbenchBackendDeps } from './runtime-bridge.js';
import { WorkbenchHttpError } from './security.js';

function original(item: WholeWork) {
  try { return readWholeWork(item); }
  catch { throw new WorkbenchHttpError(409, 'WORK_SOURCE_CHANGED', '作品原件缺失或与登记版本不一致。'); }
}

export function createWorkLibrary(root: string, taken: (id: string) => Promise<boolean>) {
  async function find(id: string) {
    const item = searchWholeWorks(root).find(row => row.projectId === id);
    return item && !await taken(id) ? item : undefined;
  }
  const listRegistry: WorkbenchBackendDeps['listRegistry'] = async query => {
    const components = searchRegistry({
      category: query.category as ComponentCategory | undefined,
      spatialTier: query.tier as SpatialTier | undefined,
      q: query.q,
    });
    const base = augmentRegistryResponse({ components, recipes: Object.values(ART_DIRECTION_RECIPES) });
    if (query.category || query.tier) return base;
    const works: WholeWork[] = [];
    for (const entry of searchWholeWorks(root, query.q)) {
      if (!await taken(entry.projectId)) works.push(entry);
    }
    return { ...base, works };
  };
  return {
    listRegistry,
    summaries: (existing: ReadonlySet<string>) =>
      searchWholeWorks(root).filter(item => !existing.has(item.projectId)).map(wholeWorkSummary),
    async getWholeWork(id: string) {
      const item = await find(id);
      if (item) original(item);
      return item;
    },
    async render(id: string) {
      const item = await find(id);
      if (item) return original(item);
    },
    async export(input: Parameters<WorkbenchBackendDeps['exportArtifact']>[0]) {
      if (input.componentId || !input.projectId) return;
      const item = await find(input.projectId);
      if (!item) return;
      if (input.target !== 'single-file-html' || input.paramOverrides !== undefined) {
        throw new WorkbenchHttpError(422, 'WORK_HTML_ONLY', '整页作品仅支持读取原版 HTML。');
      }
      const { html, artifactHash } = original(item);
      return { target: input.target, files: [{ path: item.projectId + '.standalone.html', content: html }], artifactHash };
    },
  };
}
