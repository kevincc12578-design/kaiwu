import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { WORK_COMPONENT_MANIFESTS } from './work-components.js';

// Original self-contained works have no editable EU graph. Keep them separate from
// the signed template manifest, component IDs and user-created project revisions.
export const WholeWorkSchema = z.object({
  projectId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1),
  aliases: z.string(),
  componentIds: z.array(z.string().regex(/^@kaiwu\/[a-z0-9-]+$/)).min(1),
  group: z.literal('整页作品'),
  primaryBranch: z.literal('APP_WORKBENCH'),
  format: z.literal('standalone-html'),
  contentDigest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
  revision: z.string().min(1),
  sortOrder: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
}).strict();
export type WholeWork = z.infer<typeof WholeWorkSchema>;

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const builtInRoot = resolve(repo, 'apps/workbench/templates/v34');
const work = (projectId: string, title: string, aliases: string, hash: string, sortOrder: number, height = 900) =>
  WholeWorkSchema.parse({
    projectId, title, aliases, group: '整页作品', primaryBranch: 'APP_WORKBENCH', format: 'standalone-html',
    contentDigest: 'sha256:' + hash, revision: 'html-' + hash.slice(0, 12), sortOrder, width: 1440, height,
    componentIds: WORK_COMPONENT_MANIFESTS.filter(item => item.sourceWorkId === projectId).map(item => item.id),
  });

export const WHOLE_WORKS = [
  work('mo-crm-dashboard', 'Mo CRM · 液态玻璃工作台', 'MoCRM Liquid Silk Glass 客户关系 销售 商机',
    'ed9aefdc465aee269ff2524eb35ab657dc5ef8053f9ae935de581668f8e7bb99', 32),
  work('financial-strength-dashboard', '雕塑金融驾驶舱', 'Financial Strength Finance Cockpit 金融 财务 仪表盘 信用卡',
    'be64997a311c6de19a452893383aa6b664b47ad9fc86012a830501cae820bad1', 33, 960),
  work('glassmorphic-studio-menu', '毛玻璃导航工作室', 'Studio Glassmorphic Workspace Menu 玻璃导航 菜单 项目管理',
    '1abd98dbf72b31e59efa2b4a9c8a42d6a7fd567fc65a3d2f224b109a02c8b888', 34),
];

export function searchWholeWorks(templatesRoot: string, query?: string) {
  if (resolve(templatesRoot) !== builtInRoot) return [];
  const needle = query?.trim().toLowerCase();
  return WHOLE_WORKS.filter((entry) => !needle ||
    [entry.projectId, entry.title, entry.aliases, entry.group].some(s => s.toLowerCase().includes(needle)));
}

export function wholeWorkSummary(entry: WholeWork) {
  return {
    ...entry, tier: 'sample' as const, activeDomains: [], openAssumptions: 0, updatedAt: '',
    admission: 'BLOCKED' as const, policyId: 'standard_v36' as const,
    engineering: 'UNKNOWN' as const, visual: 'PENDING' as const, witnessVerifiedOffline: false,
    permissions: { preview: true, stagingShare: false, productionExport: false },
  };
}

export function readWholeWork(entry: WholeWork) {
  const known = WHOLE_WORKS.find(row => row.projectId === entry.projectId);
  if (!known || known.contentDigest !== entry.contentDigest) throw Error('未登记的整页作品。');
  const demoRoot = join(repo, 'demos');
  const directory = join(demoRoot, known.projectId);
  const file = join(directory, 'index.html');
  if (!lstatSync(demoRoot).isDirectory() || !lstatSync(directory).isDirectory() || !lstatSync(file).isFile()) {
    throw Error('作品原件不可用。');
  }
  const html = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const artifactHash = 'sha256:' + createHash('sha256').update(html).digest('hex');
  if (artifactHash !== known.contentDigest) throw Error('作品原件与登记版本不一致。');
  return { html, artifactHash, revision: known.revision };
}
