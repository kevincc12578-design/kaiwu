import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSingleFileHtml, compileProjectScaffold, componentContract, createCompilerService, validWorkControls } from '@kaiwu/compiler';
import {
  DEFAULT_CONTROL_PORT,
  PolicyIdSchema,
  hashCanonical,
  type ChangeInputEU,
  type DomainId,
  type EUContractGraph,
  type PolicyId,
  type VisualReviewRecord,
} from '@kaiwu/core-contracts';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import { REGISTRY_MANIFESTS, getComponentManifest } from '@kaiwu/registry';
import { createWorkLibrary } from './work-library.js';
import type { VerifierRunner } from '@kaiwu/verifier';
import { createWitnessAuthority, createWitnessKernel } from '../../../packages/mcp-server/src/witness-runtime.js';
import { cloneSeedProjects } from '../src/fixtures/seed-projects.js';
import { renderComponentPreviewHtml, renderContractPreviewHtml } from './preview-renderer.js';
import { BLOCKED_PERMISSIONS, type ProjectListItem, type WorkbenchBackendDeps } from './runtime-bridge.js';
import { createTemplateSeeder } from './template-store.js';
import { WorkbenchHttpError } from './security.js';
import {
  compareLockedGeometry, createDualPatchCircuit, createScopedStyleStore, lockedGeometry, renderDualStandalone,
} from './dual-project-runner.js';
import {
  DEFAULT_TEMPLATE_ROOT,
  renderV34TemplatePreviewHtml,
  renderV34TemplateStandaloneHtmlWithFonts,
  renderV34TemplateVerifiedHtml,
  type TemplateManifestEntry,
} from './v34-templates.js';
import {
  buildEuAssemblyProjectListItem, checkAssemblySource, createEuAssemblyStore, isEuSnapshot,
  EU_ASSEMBLY_GROUP_LABEL, EU_ASSEMBLY_SORT_ORDER, type StoredEuAssemblyRecord,
} from './eu-assembly-store.js';
import { assemblyPath } from '../../../packages/mcp-server/src/eu-assembly-registration.js';
import { exportEuAssemblyArtifact, renderEuAssemblyPreview, renderEuAssemblyVerifyArtifact } from './eu-assembly-routes.js';

export interface RealWorkbenchBackendOptions {
  controlOrigin?: string;
  dataDir?: string;
  templatesRoot?: string;
  trustRootDir?: string;
  verifier?: VerifierRunner;
  includeKitSliderExtremes?: boolean;
  shotsDir?: string;
  /** 仅用于自动化门禁测试注入旧版合成契约 fixture；工作台运行态默认关闭 */
  includeFixtureSeeds?: boolean;
}

export function createRealWorkbenchBackend(
  options: RealWorkbenchBackendOptions = {},
): WorkbenchBackendDeps & { listEuProjects(): Promise<ProjectListItem[]> } {
  const controlOrigin = options.controlOrigin ?? `http://127.0.0.1:${DEFAULT_CONTROL_PORT}`;
  const dataDir = options.dataDir ?? path.resolve(process.cwd(), '.kaiwu-data', 'workbench-store');

  const kernel = createWitnessKernel();
  const integrity = kernel.assertIntegrity();
  const store = createNodeRevisionStore(dataDir);
  const compiler = createCompilerService();
  let verifier = options.verifier;
  const authority = createWitnessAuthority(kernel, options.trustRootDir);
  const templatesRoot = options.templatesRoot ?? DEFAULT_TEMPLATE_ROOT;
  const includeFixtureSeeds = options.includeFixtureSeeds ?? false;
  const legacySyntheticIds = new Set(['kaiwu-pro-workbench', 'kaiwu-spatial-showcase']);
  const ensureSeeded = createTemplateSeeder(store, templatesRoot, includeFixtureSeeds ? cloneSeedProjects() : []);
  const euAssemblyStore = createEuAssemblyStore(dataDir);
  const styles = createScopedStyleStore(dataDir);
  const patchCircuit = createDualPatchCircuit();
  const library = createWorkLibrary(templatesRoot, async id =>
    Boolean(await store.getSummary(id) || await euAssemblyStore.getRecord(id)));

  async function loadProject(projectId: string) {
    const euAssembly = await euAssemblyStore.getRecord(projectId);
    const [entry] = euAssembly ? [] : await ensureSeeded(projectId);
    const legacy = await checkAssemblySource(store, dataDir, projectId, euAssembly);
    if (!euAssembly) return legacy ? { entry, current: legacy, euAssembly: undefined } : null;
    await euAssemblyStore.syncToRevisionStore(store, euAssembly);
    const current = await store.getLatest(projectId);
    if (!current) throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${projectId}`);
    return { entry: undefined, current, euAssembly };
  }

  async function requireProject(projectId: string) {
    const project = await loadProject(projectId);
    if (!project) throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${projectId}`);
    return project;
  }

  async function renderAndHashProject(contract: EUContractGraph, entry?: TemplateManifestEntry, context?: {
    controlOrigin?: string;
    mode?: 'light' | 'dark';
    scopedPatchCss?: string;
  }) {
    const origin = context?.controlOrigin ?? controlOrigin;
    if (entry?.format === 'v36-dual') {
      return buildSingleFileHtml({
        contract, mode: context?.mode, fontMode: 'link', includeBridge: true, controlOrigin: origin,
        scopedPatchCss: context?.scopedPatchCss ?? await styles.read(contract),
      });
    }
    const template = renderV34TemplatePreviewHtml({
      projectId: contract.projectId,
      controlOrigin: origin,
      revision: contract.revision,
      templatesRoot,
    });
    return template ?? renderContractPreviewHtml({ contract, controlOrigin: origin });
  }

  async function renderVerifyArtifact(contract: EUContractGraph, entry?: TemplateManifestEntry, euAssembly?: StoredEuAssemblyRecord) {
    if (euAssembly) return renderEuAssemblyVerifyArtifact(euAssembly, controlOrigin);
    if (entry?.format === 'v36-dual') return renderDualStandalone(contract, await styles.read(contract));
    const template = await renderV34TemplateVerifiedHtml({
      projectId: contract.projectId,
      controlOrigin,
      revision: contract.revision,
      templatesRoot,
    });
    return template ?? renderContractPreviewHtml({ contract, controlOrigin });
  }

  async function observe(
    contract: EUContractGraph, { html, artifactHash }: { html: string; artifactHash: string }, shotsDir?: string,
  ) {
    const tempDir = await mkdtemp(path.join(tmpdir(), `kaiwu-verify-${contract.projectId}-`));
    try {
      await writeFile(path.join(tempDir, 'index.html'), html, 'utf8');
      verifier ??= (await import('@kaiwu/verifier')).createVerifierRunner();
      return await verifier.runIsolated({
        contract,
        artifactDir: tempDir,
        sourceDir: tempDir,
        trustRootDir: authority.trustRootDir,
        artifactHash,
        shotsDir,
        includeKitSliderExtremes:
          options.includeKitSliderExtremes ?? contract.activeDomains.includes('kit'),
      });
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  type CurrentProject = NonNullable<Awaited<ReturnType<typeof store.getLatest>>>;

  async function readProjectWitness(current: CurrentProject, entry?: TemplateManifestEntry, euAssembly?: StoredEuAssemblyRecord) {
    const verified = await authority.readVerified(store, current);
    if (verified && (entry?.format === 'v36-dual' || euAssembly)) {
      try {
        const rendered = await renderVerifyArtifact(current.contract, entry, euAssembly);
        if (verified.witness.artifactHash !== rendered.artifactHash) return null;
      } catch {
        return null;
      }
    }
    return verified;
  }

  async function saveProof(witness: Parameters<typeof store.saveWitnessAtomic>[0], observation: Awaited<ReturnType<typeof observe>>) {
    // Refresh seed sources before the revision compare-and-swap in the store.
    await ensureSeeded(witness.projectId);
    if (witness.observationHash) await store.saveObservationAtomic(witness.projectId, observation);
    try {
      await store.saveWitnessAtomic(witness);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'REVISION_CONFLICT' || code === 'VISUAL_REVIEW_SCOPE_MISMATCH') {
        throw new WorkbenchHttpError(409, code, '验证期间项目或视觉签收已更新，请重新验证。');
      }
      throw error;
    }
  }

  function adjudicate(
    contract: EUContractGraph, observation: Awaited<ReturnType<typeof observe>>, artifactHash: string, policyId: PolicyId,
    visualReview?: VisualReviewRecord | null,
  ) {
    const witness = authority.admit({ contract, observation, artifactHash, policyId, visualReview });
    const checked = authority.verify({
      witness, contract, artifactHash, observation: witness.observationHash ? observation : null, expectedPolicyId: policyId,
    });
    if (!checked.ok) {
      throw new WorkbenchHttpError(422, 'WITNESS_VERIFICATION_FAILED', '证据离线验签失败。', checked.errors);
    }
    return witness;
  }

  async function listEuProjects(): Promise<ProjectListItem[]> {
    const records = await euAssemblyStore.listRecords();
    const items = await Promise.all(records.map(async record => {
      const current = await store.getLatest(record.projectId);
      if (current && isEuSnapshot(current.contract) && record.filePath !== assemblyPath(dataDir, record.projectId)) {
        return null;
      }
      const matches = current && (await store.getSummary(record.projectId))?.contentDigest === record.contentDigest;
      const verified = matches ? await readProjectWitness(current, undefined, record) : null;
      return buildEuAssemblyProjectListItem(matches ? { ...record, contract: current.contract } : record, verified);
    }));
    return items.filter((item): item is ProjectListItem => item !== null);
  }

  return {
    listEuProjects,
    async listProjects(): Promise<ProjectListItem[]> {
      const [seededEntries, euItems] = await Promise.all([ensureSeeded(), listEuProjects()]);
      const entries = new Map(seededEntries.map((entry) => [entry.projectId, entry]));
      const euIds = new Set(euItems.map(item => item.projectId));
      const summaries = await store.listSummaries();
      const visible = summaries.filter((item) => !euIds.has(item.projectId) && (includeFixtureSeeds || !legacySyntheticIds.has(item.projectId)));
      const items = await Promise.all(visible.map(async (summary): Promise<ProjectListItem> => {
        const entry = entries.get(summary.projectId);
        const current = summary.revision === 'unavailable' ? null : await store.getLatest(summary.projectId);
        const missingSource = current && isEuSnapshot(current.contract);
        const verified = current && !missingSource ? await readProjectWitness(current, entry) : null;
        return {
          ...summary,
          group: missingSource ? EU_ASSEMBLY_GROUP_LABEL : entry?.group ?? '项目',
          tier: missingSource ? 'eu3_assembly' : entry?.tier ?? 'sample',
          sortOrder: missingSource ? EU_ASSEMBLY_SORT_ORDER : entry?.sortOrder ?? Number.MAX_SAFE_INTEGER,
          format: missingSource ? 'eu3-assembly' : entry?.format ?? 'v36-dual',
          admission: verified?.witness.admission ?? 'BLOCKED',
          policyId: verified?.witness.policyId ?? 'standard_v36',
          engineering: verified?.witness.engineering ?? 'UNKNOWN',
          visual: verified?.witness.visual ?? 'PENDING',
          permissions: verified?.witness.permissions ?? { ...BLOCKED_PERMISSIONS },
          witnessVerifiedOffline: Boolean(verified),
        };
      }));
      const taken = new Set([...euItems, ...items].map(row => row.projectId));
      const works = library.summaries(taken);
      return [...euItems, ...items, ...works].sort((a, b) => a.sortOrder - b.sortOrder || a.projectId.localeCompare(b.projectId));
    },

    getWholeWork: library.getWholeWork,

    async getProject(projectId: string) {
      const project = await loadProject(projectId);
      if (!project) return null;
      const { current: latest, entry, euAssembly } = project;
      const verified = await readProjectWitness(latest, entry, euAssembly);
      if (euAssembly) {
        return euAssemblyStore.toProjectDetail(euAssembly, { contractOverride: latest.contract, verified });
      }
      return {
        contract: latest.contract,
        latestWitness: verified?.witness ?? null,
        witnessVerifiedOffline: Boolean(verified),
        format: entry?.format ?? 'v36-dual',
        policyId: verified?.witness.policyId ?? 'standard_v36',
      };
    },

    async patchProject(projectId: string, change: ChangeInputEU, context) {
      const { current, entry, euAssembly } = await requireProject(projectId);
      if (euAssembly) {
        throw new WorkbenchHttpError(422, 'EU_ASSEMBLY_SOURCE_REQUIRED',
          '请修改装配单并重新登记，避免派生契约与原稿分离。', { projectId, expectedBaseRevision: current.contract.revision });
      }
      if (change.projectId !== projectId) {
        throw new WorkbenchHttpError(400, 'PROJECT_MISMATCH', '补丁 projectId 与路径不一致。');
      }
      const patched = kernel.patch({ baseContract: current.contract, change });
      if (!patched.ok) {
        const status = patched.code === 'REVISION_CONFLICT' ? 409 : 422;
        throw new WorkbenchHttpError(status, patched.code, patched.message, {
          violatedIds: patched.violatedIds,
        });
      }
      const isDual = entry?.format === 'v36-dual';
      if (!isDual && patched.scopedPatchCss) {
        throw new WorkbenchHttpError(422, 'STYLE_PATCH_UNSUPPORTED', '局部样式补丁需要双产物编译项目。');
      }
      const baselineCss = isDual ? await styles.read(current.contract) : undefined;
      const staged = patched.scopedPatchCss ? styles.stage(patched.nextContract, baselineCss, patched.scopedPatchCss) : null;
      const next = staged?.contract ?? patched.nextContract;
      if (isDual && next.revision !== current.contract.revision) {
        patchCircuit.check(current.contract);
        const prior = await readProjectWitness(current, entry);
        const policyId = prior?.witness.policyId ?? 'standard_v36';
        const lockedIds = current.contract.nodes.filter(({ mutable, rendered }) => mutable === 'LOCKED' && rendered).map(({ id }) => id);
        const candidate = await renderDualStandalone(next, staged?.css ?? baselineCss);
        const observation = await observe(next, candidate);
        const witness = adjudicate(next, observation, candidate.artifactHash, policyId);
        let issue: WorkbenchHttpError | undefined;
        if (lockedIds.length) {
          const baseline = lockedGeometry(prior?.observation, lockedIds) ??
            lockedGeometry(await observe(current.contract, await renderDualStandalone(current.contract, baselineCss)), lockedIds);
          issue = compareLockedGeometry(baseline, lockedGeometry(observation, []));
        }
        if (witness.engineering !== 'PASS') {
          issue ??= new WorkbenchHttpError(422, 'PATCH_VERIFICATION_FAILED', '补丁未通过工程实测，已保留原修订。',
            witness.ruleResults.filter(({ verdict }) => verdict === 'FAIL' || verdict === 'UNKNOWN'));
        }
        if (issue) patchCircuit.fail(current.contract, {
          revision: next.revision, contract: next, witness, extraErrorCodes: [issue.code],
        }, issue);
      }
      const rendered = await renderAndHashProject(next, entry, {
        ...(isDual ? context : {}), scopedPatchCss: staged?.css ?? baselineCss,
      });
      await staged?.persist();
      if (isDual) await ensureSeeded(projectId);
      try {
        await store.saveContractAtomic(next, current.contract.revision);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'REVISION_CONFLICT') {
          throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '补丁期间项目已更新，请重新加载。');
        }
        throw error;
      }
      if (next.revision !== current.contract.revision) patchCircuit.clear(projectId, current.contract.revision);
      return {
        contract: next,
        deltaLedger: patched.deltaLedger,
        previewHtml: rendered.html,
        artifactHash: rendered.artifactHash,
      };
    },

    async verifyProject(projectId, request) {
      const { current, entry, euAssembly } = await requireProject(projectId);
      const policyId = request?.policyId ?? 'standard_v36';
      const prior = await readProjectWitness(current, entry, euAssembly);
      if (!request?.forceRebuild && !options.shotsDir && prior?.observation &&
          prior.witness.policyId === policyId && prior.witness.adjudicationTier !== 'tier1_partial') {
        if (prior.witness.engineering === 'PASS') patchCircuit.clear(projectId, current.contract.revision);
        return {
          witness: prior.witness, durationMs: 0, consoleErrorCount: prior.observation.consoleErrors.length,
          witnessVerifiedOffline: true,
        };
      }
      const started = performance.now();
      const rendered = await renderVerifyArtifact(current.contract, entry, euAssembly);
      const observation = await observe(current.contract, rendered, options.shotsDir);
      const review = current.visualReview ?? prior?.witness.visualReview;
      const witness = adjudicate(current.contract, observation, rendered.artifactHash, policyId,
        review?.artifactHash === rendered.artifactHash ? review : null);
      await saveProof(witness, observation);
      if (witness.engineering === 'PASS') patchCircuit.clear(projectId, current.contract.revision);
      return {
        witness, durationMs: performance.now() - started, consoleErrorCount: observation.consoleErrors.length,
        witnessVerifiedOffline: true,
      };
    },

    async submitVisualReview(projectId, { expectedRevision, status, reviewer, notes }) {
      const { current, entry, euAssembly } = await requireProject(projectId);
      if (current.contract.revision !== expectedRevision) {
        throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '视觉签收基线已过期，请重新加载。');
      }
      const verified = await readProjectWitness(current, entry, euAssembly);
      if (!verified?.observation || verified.witness.baseObservationTier !== 'tier2_full' ||
          verified.witness.adjudicationTier === 'tier1_partial') {
        throw new WorkbenchHttpError(422, 'VISUAL_REVIEW_REQUIRES_WITNESS', '请先取得当前产物的全量实机证据。');
      }
      const { artifactHash, visualContractHash } = verified.witness;
      const review: VisualReviewRecord = {
        reviewId: randomUUID(), artifactHash, visualContractHash, status, reviewer, reviewedAt: new Date().toISOString(), notes,
      };
      try {
        const updated = await store.updateVisualReviewAtomic({ projectId, expectedRevision, review },
          authority.reAdjudicate(current.contract));
        const checked = await authority.readVerified(store, updated, artifactHash);
        if (!checked || checked.witness.visualReview?.reviewId !== review.reviewId) {
          throw new WorkbenchHttpError(422, 'VISUAL_REVIEW_REQUIRES_WITNESS', '视觉签收需要与当前产物匹配的实机证据。');
        }
        return { contract: updated.contract, witness: checked.witness, permissions: checked.witness.permissions, witnessVerifiedOffline: true };
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'REVISION_CONFLICT' || code === 'VISUAL_REVIEW_SCOPE_MISMATCH') {
          throw new WorkbenchHttpError(409, code, '视觉签收基线已过期，请重新加载。');
        }
        throw error;
      }
    },

    async manageAssumptions(input) {
      const { current, entry, euAssembly } = await requireProject(input.projectId);
      try {
        const updated = await store.updateAssumptionsAtomic(input, authority.reAdjudicate(current.contract));
        const checked = await readProjectWitness(updated, entry, euAssembly);
        return {
          contract: updated.contract,
          witness: checked?.witness ?? null,
          witnessVerifiedOffline: Boolean(checked),
        };
      } catch (err) {
        const code = (err as { code?: string } | undefined)?.code;
        if (code === 'REVISION_CONFLICT') {
          throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '假设签认基线修订号已过期。');
        }
        if (code === 'ASSUMPTION_NOT_FOUND' || code === 'UNKNOWN_ASSUMPTION') {
          throw new WorkbenchHttpError(404, 'ASSUMPTION_NOT_FOUND', '指定的假设记录不存在。');
        }
        throw err;
      }
    },

    listRegistry: library.listRegistry,

    async exportArtifact(input) {
      const work = await library.export(input);
      if (work) return work;
      if (input.componentId) {
        const manifest = getComponentManifest(input.componentId);
        if (!manifest) {
          throw new WorkbenchHttpError(404, 'COMPONENT_NOT_FOUND', `未找到活体组件：${input.componentId}`);
        }
        if (!validWorkControls(manifest, input.paramOverrides))
          throw new WorkbenchHttpError(422, 'INVALID_COMPONENT_PARAM', '组件参数无效，请检查类型和范围。');
        if (input.target === 'react-source') {
          const installed = await compiler.installComponents({
            componentIds: [manifest.id], paramOverrides: input.paramOverrides,
            recipeId: manifest.spatialTier === 'DOM_SYNCED_3D' ? 'tactile-editorial' : 'pro-workbench',
          });
          return {
            target: 'react-source',
            files: installed.files,
            artifactHash: hashCanonical(installed.files),
          };
        }
        if (manifest.sourceWorkId) {
          const contract = componentContract(manifest, 'pro-workbench', input.paramOverrides);
          const { html, artifactHash } = await buildSingleFileHtml({ contract });
          return { target: input.target, files: [{ path: manifest.slug + '.standalone.html', content: html }], artifactHash };
        }
        const renderedComp = renderComponentPreviewHtml({
          manifest,
          controlOrigin,
          revision: manifest.version,
          paramOverrides: input.paramOverrides,
        });
        const files = [{ path: `${manifest.slug}.standalone.html`, content: renderedComp.html }];
        return {
          target: 'single-file-html',
          files,
          artifactHash: hashCanonical(files),
        };
      }

      if (!input.projectId) {
        throw new WorkbenchHttpError(400, 'INVALID_EXPORT_INPUT', '请提供 projectId 或 componentId。');
      }
      const { current, entry, euAssembly } = await requireProject(input.projectId);
      if (euAssembly) {
        const verified = await readProjectWitness(current, entry, euAssembly);
        if (!verified?.witness.permissions.productionExport) {
          throw new WorkbenchHttpError(403, 'PRODUCTION_EXPORT_BLOCKED', '当前装配工程尚未取得生产导出许可。');
        }
        return exportEuAssemblyArtifact(euAssembly, input.target, controlOrigin);
      }
      if (entry?.format === 'v36-dual') {
        const scopedPatchCss = await styles.read(current.contract);
        const standalone = await renderDualStandalone(current.contract, scopedPatchCss);
        const checked = await authority.readVerified(store, current, standalone.artifactHash);
        if (!checked?.witness.permissions.productionExport) {
          throw new WorkbenchHttpError(403, 'PRODUCTION_EXPORT_BLOCKED', '当前产物的生产导出许可为 BLOCKED。');
        }
        if (input.target === 'react-source') {
          return compileProjectScaffold(current.contract, { includeBridge: false, scopedPatchCss });
        }
        return {
          target: 'single-file-html',
          files: [{ path: `${input.projectId}.standalone.html`, content: standalone.html }],
          artifactHash: standalone.artifactHash,
        };
      }
      if (input.target === 'react-source') {
        return compiler.compileProjectScaffold(current.contract);
      }
      if (input.target === 'single-file-html') {
        const standaloneV34 = await renderV34TemplateStandaloneHtmlWithFonts(
          current.contract.projectId,
          current.contract.revision,
          templatesRoot,
        );
        if (standaloneV34) {
          return {
            target: 'single-file-html',
            files: [{ path: `${current.contract.projectId}.standalone.html`, content: standaloneV34.html }],
            artifactHash: standaloneV34.artifactHash,
          };
        }
      }
      const built = await compiler.buildSingleFileHtml({
        contract: current.contract,
      });
      return {
        target: 'single-file-html',
        files: [{ path: `${current.contract.projectId}.standalone.html`, content: built.html }],
        artifactHash: built.artifactHash,
      };
    },

    async renderPreviewHtml(projectId: string, context) {
      const work = await library.render(projectId);
      if (work) return work;
      if (projectId.startsWith('comp-') || projectId.startsWith('component-')) {
        const slug = projectId.startsWith('comp-')
          ? projectId.slice('comp-'.length)
          : projectId.slice('component-'.length);
        const manifest = getComponentManifest(slug);
        if (!manifest) return null;
        const revision = `comp-${manifest.version}`;
        const origin = context?.controlOrigin ?? controlOrigin;
        if (manifest.sourceWorkId) {
          const contract = { ...componentContract(manifest, 'pro-workbench'), revision };
          const artifact = await buildSingleFileHtml({
            contract, mode: context?.mode, fontMode: 'link', includeBridge: true, controlOrigin: origin,
          });
          return { ...artifact, revision };
        }
        return { ...renderComponentPreviewHtml({ manifest, controlOrigin: origin, revision }), revision };
      }
      const project = await loadProject(projectId);
      if (!project) return null;
      const { current, entry, euAssembly } = project;
      if (euAssembly) {
        return renderEuAssemblyPreview(euAssembly, {
          controlOrigin: context?.controlOrigin ?? controlOrigin, mode: context?.mode, skin: context?.skin,
          revision: current.contract.revision,
        });
      }
      const rendered = await renderAndHashProject(current.contract, entry, context);
      return {
        html: rendered.html,
        artifactHash: rendered.artifactHash,
        revision: current.contract.revision,
      };
    },

    async getHealthMeta() {
      return {
        activeDomains: kernel.getRegisteredDomains().map((pack) => pack.id) as DomainId[],
        registeredRules: integrity.totalRules,
        registryCount: REGISTRY_MANIFESTS.length,
        policyIds: [...PolicyIdSchema.options],
        trustRootKeyId: authority.getKeyId(),
      };
    },
  };
}
