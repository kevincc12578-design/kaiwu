import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdmissionStatusSchema,
  BranchIdSchema,
  EUContractGraphSchema,
  RecipeIdSchema,
  hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import { KAIWU_FONTS_ANCHOR, injectFontsLink, injectInlineFonts } from '@kaiwu/fonts';
import { z } from 'zod';
import { buildSandboxBridgeScript } from './preview/bridge-injector.js';
import { PROJECT_ID_REGEX } from './security.js';

const TemplateManifestEntrySchema = z.object({
  projectId: z.string().regex(PROJECT_ID_REGEX),
  sourceCase: z.string().min(1),
  title: z.string().min(1),
  group: z.string().min(1),
  tier: z.enum(['chief_flagship', 'original_flagship', 'classic_flagship', 'sample']),
  sortOrder: z.number().int().positive(),
  format: z.enum(['legacy-html', 'v36-dual']),
  primaryBranch: BranchIdSchema,
  recipeId: RecipeIdSchema,
  admission: AdmissionStatusSchema,
  passedRules: z.number().int().nonnegative(),
  totalRules: z.number().int().nonnegative(),
  euCount: z.number().int().nonnegative(),
  tokenCount: z.number().int().nonnegative(),
  witnessFile: z.string().nullable().optional(),
});

const TemplateManifestSchema = z.object({
  schemaVersion: z.literal('3.6.0'),
  count: z.number().int().nonnegative(),
  templates: z.array(TemplateManifestEntrySchema),
});

export type TemplateManifestEntry = z.infer<typeof TemplateManifestEntrySchema>;
export const DEFAULT_TEMPLATE_ROOT = fileURLToPath(new URL('../templates/v34', import.meta.url));

const BRIDGE_PLACEHOLDER = '<!-- KAIWU_V35_BRIDGE_SCRIPT -->';

export function loadTemplateManifestEntries(templatesRoot = DEFAULT_TEMPLATE_ROOT): TemplateManifestEntry[] {
  const manifest = TemplateManifestSchema.parse(JSON.parse(readFileSync(path.join(templatesRoot, 'manifest.json'), 'utf8')));
  if (manifest.count !== manifest.templates.length ||
      new Set(manifest.templates.map(({ projectId }) => projectId)).size !== manifest.templates.length) {
    throw new Error('Inconsistent template manifest count or duplicate project ID.');
  }
  return manifest.templates.sort((left, right) => left.sortOrder - right.sortOrder);
}

export function getTemplateManifestEntry(projectId: string, templatesRoot = DEFAULT_TEMPLATE_ROOT): TemplateManifestEntry | undefined {
  return loadTemplateManifestEntries(templatesRoot).find((entry) => entry.projectId === projectId);
}

export function readTemplateSource(entry: TemplateManifestEntry, templatesRoot = DEFAULT_TEMPLATE_ROOT) {
  const dir = path.join(templatesRoot, entry.projectId);
  const contractJson = readFileSync(path.join(dir, 'contract.json'), 'utf8');
  if (entry.format === 'v36-dual') {
    // The legacy HTML is kept as the benchmark comparison. Witness and manifest metadata are outputs.
    const digest = createHash('sha256').update('v36-dual\n').update(contractJson).digest('hex');
    return { contractJson, contentDigest: `sha256:${digest}` };
  }
  const html = readFileSync(path.join(dir, 'template.html'), 'utf8');
  const digest = createHash('sha256').update(contractJson).update('\n').update(html).digest('hex');
  return { contractJson, contentDigest: `sha256:${digest}` };
}

export function parseTemplateContract(entry: TemplateManifestEntry, contractJson: string): EUContractGraph {
  const contract = EUContractGraphSchema.parse(JSON.parse(contractJson));
  if (contract.projectId !== entry.projectId) {
    throw new Error(`Template at ${entry.projectId} declares project ${contract.projectId}.`);
  }
  return contract;
}

export function computeTemplateContentDigest(projectId: string, templatesRoot = DEFAULT_TEMPLATE_ROOT): string {
  const entry = getTemplateManifestEntry(projectId, templatesRoot);
  if (!entry) throw new Error(`Unknown template: ${projectId}`);
  return readTemplateSource(entry, templatesRoot).contentDigest;
}

export function loadV34TemplateContracts(templatesRoot = DEFAULT_TEMPLATE_ROOT): EUContractGraph[] {
  return loadTemplateManifestEntries(templatesRoot).map((entry) =>
    parseTemplateContract(entry, readTemplateSource(entry, templatesRoot).contractJson),
  );
}

export function hasV34Template(projectId: string, templatesRoot = DEFAULT_TEMPLATE_ROOT): boolean {
  return getTemplateManifestEntry(projectId, templatesRoot) !== undefined;
}

interface V34TemplateRenderOptions {
  projectId: string;
  controlOrigin: string;
  revision: string;
  templatesRoot?: string;
}

interface RenderedV34Template {
  html: string;
  artifactHash: string;
}

function getTemplateHtml(projectId: string, templatesRoot = DEFAULT_TEMPLATE_ROOT): string | undefined {
  if (getTemplateManifestEntry(projectId, templatesRoot)?.format !== 'legacy-html') return undefined;
  return readFileSync(path.join(templatesRoot, projectId, 'template.html'), 'utf8');
}

function renderTemplateWithBridge(options: V34TemplateRenderOptions): string | null {
  const template = getTemplateHtml(options.projectId, options.templatesRoot);
  if (!template) return null;
  const bridge = buildSandboxBridgeScript({ ...options, mode: 'template' });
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
  templatesRoot = DEFAULT_TEMPLATE_ROOT,
): RenderedV34Template | null {
  const template = getTemplateHtml(projectId, templatesRoot);
  if (!template) return null;
  const html = template.replace(BRIDGE_PLACEHOLDER, () => '').replace(KAIWU_FONTS_ANCHOR, () => '');
  return hashTemplateHtml(html, projectId, revision, true);
}

export async function renderV34TemplateStandaloneHtmlWithFonts(
  projectId: string,
  revision: string,
  templatesRoot = DEFAULT_TEMPLATE_ROOT,
): Promise<RenderedV34Template | null> {
  const template = getTemplateHtml(projectId, templatesRoot);
  if (!template) return null;
  const { html } = await injectInlineFonts(template.replace(BRIDGE_PLACEHOLDER, () => ''));
  return hashTemplateHtml(html, projectId, revision, true);
}
