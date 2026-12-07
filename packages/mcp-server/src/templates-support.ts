import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdmissionStatusSchema, BranchIdSchema, EUContractGraphSchema, PolicyIdSchema, ProjectIdSchema, RecipeIdSchema,
  RuntimeObservationSchema, ScopedProofWitnessSchema, hashCanonical,
} from '@kaiwu/core-contracts';
import { z } from 'zod';

const nonempty = z.string().min(1);
export const TemplateFormatSchema = z.enum(['legacy-html', 'v36-dual']);
export const TemplateTierSchema = z.enum(['chief_flagship', 'original_flagship', 'classic_flagship', 'sample']);

export const TemplateManifestEntrySchema = z.object({
  projectId: ProjectIdSchema,
  sourceCase: nonempty,
  title: nonempty,
  group: nonempty,
  tier: TemplateTierSchema,
  sortOrder: z.number().int().positive(),
  format: TemplateFormatSchema,
  primaryBranch: BranchIdSchema,
  recipeId: RecipeIdSchema,
  admission: AdmissionStatusSchema,
  passedRules: z.number().int().nonnegative(),
  totalRules: z.number().int().nonnegative(),
  euCount: z.number().int().nonnegative(),
  tokenCount: z.number().int().nonnegative(),
  witnessFile: z.string().nullable().optional(),
}).strict();
export type TemplateManifestEntry = z.infer<typeof TemplateManifestEntrySchema>;

const TemplateManifestSchema = z.object({
  schemaVersion: z.literal('3.6.0'),
  count: z.number().int().nonnegative(),
  templates: z.array(TemplateManifestEntrySchema),
}).strict();

export const WitnessBundleSchema = z.object({
  witness: ScopedProofWitnessSchema,
  contract: EUContractGraphSchema,
  observation: RuntimeObservationSchema.nullable().optional(),
  artifactHash: nonempty.optional(),
  expectedPolicyId: PolicyIdSchema.optional(),
});

export function resolveTemplatesRoot(override?: string): string {
  return path.resolve(override ?? process.env.KAIWU_TEMPLATES_ROOT ??
    fileURLToPath(new URL('../../../apps/workbench/templates/v34', import.meta.url)));
}

export function listTemplates(templatesRoot = resolveTemplatesRoot()): TemplateManifestEntry[] {
  let source: string;
  try {
    source = readFileSync(path.join(templatesRoot, 'manifest.json'), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const manifest = TemplateManifestSchema.parse(JSON.parse(source));
  if (manifest.count !== manifest.templates.length ||
      new Set(manifest.templates.map(({ projectId }) => projectId)).size !== manifest.templates.length) {
    throw new Error('Inconsistent template manifest count or duplicate project ID.');
  }
  return manifest.templates.sort((a, b) => a.sortOrder - b.sortOrder);
}

function readTemplateFile(projectId: string, name: string, templatesRoot: string) {
  return readFileSync(path.join(templatesRoot, ProjectIdSchema.parse(projectId), name), 'utf8');
}

export function loadTemplateContract(projectId: string, templatesRoot = resolveTemplatesRoot()) {
  const contract = EUContractGraphSchema.parse(JSON.parse(readTemplateFile(projectId, 'contract.json', templatesRoot)));
  if (contract.projectId !== projectId) throw new Error(`Template at ${projectId} declares project ${contract.projectId}.`);
  return contract;
}

export function readTemplateContentDigest(entry: TemplateManifestEntry, templatesRoot = resolveTemplatesRoot()): string {
  const contractJson = readTemplateFile(entry.projectId, 'contract.json', templatesRoot);
  const hash = createHash('sha256');
  if (entry.format === 'v36-dual') hash.update('v36-dual\n').update(contractJson);
  else hash.update(contractJson).update('\n').update(readTemplateFile(entry.projectId, 'template.html', templatesRoot));
  return `sha256:${hash.digest('hex')}`;
}

function legacyScopedRules(css: string, lockedEuIds: string[]) {
  // Legacy styles have no layers, so append the kernel's scoped rules in the same cascade.
  const scopes = css.replace(/^@layer patch-eu \{\n(@scope [\s\S]*?\n\})\n\}(?=\n|$)/gm, '$1');
  if (!lockedEuIds.length) return scopes;
  // Older markup binds EU IDs but has no data-eu-mutable attribute.
  const lockedSelectors = lockedEuIds.map((id) =>
    `[data-eu-id="${id.replace(/[^\w.-]/gu, (char) => '\\' + char.codePointAt(0)!.toString(16) + ' ')}"]`);
  return scopes.replace(/^(@scope .* to \(\[data-eu-mutable="LOCKED"\])\) \{$/gm,
    (_rule, prefix: string) => `${prefix}, ${lockedSelectors.join(', ')}) {`);
}

export function renderLegacyTemplateStandalone(
  projectId: string, revision: string, templatesRoot = resolveTemplatesRoot(), scopedPatchCss?: string, lockedEuIds: string[] = [],
) {
  const template = readTemplateFile(projectId, 'template.html', templatesRoot);
  let html = template.replaceAll('<!-- KAIWU_V35_BRIDGE_SCRIPT -->', '').replaceAll('<!-- KAIWU_FONTS_ANCHOR -->', '');
  if (scopedPatchCss) {
    const style = legacyScopedRules(scopedPatchCss, lockedEuIds).replace(/<\/style/gi, '<\\/style');
    html = html.replace(/<\/head>/i, () => `<style id="kaiwu-patch-eu">${style}</style>\n</head>`);
  }
  return { html, artifactHash: hashCanonical({ html, projectId, revision, standalone: true }) };
}

export function readTemplateWitnessBundle(entry: TemplateManifestEntry, templatesRoot = resolveTemplatesRoot()) {
  if (!entry.witnessFile) return null;
  if (!/^[\w-][\w.-]*\.json$/i.test(entry.witnessFile)) throw new Error('Expected a template-local Witness JSON filename.');
  const raw = readTemplateFile(entry.projectId, entry.witnessFile, templatesRoot);
  return WitnessBundleSchema.parse(JSON.parse(raw));
}
