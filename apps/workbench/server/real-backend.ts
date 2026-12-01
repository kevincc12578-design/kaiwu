import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCompilerService } from '@kaiwu/compiler';
import {
  DEFAULT_CONTROL_PORT,
  PolicyIdSchema,
  hashCanonical,
  type ChangeInputEU,
  type ComponentCategory,
  type DomainId,
  type EUContractGraph,
  type ParamValue,
  type PolicyId,
  type SpatialTier,
} from '@kaiwu/core-contracts';
import { create3dDomainPack } from '@kaiwu/domain-3d';
import { createKitDomainPack } from '@kaiwu/domain-kit';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { createWebDomainPack } from '@kaiwu/domain-web';
import { createKernel } from '@kaiwu/kernel';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import {
  ART_DIRECTION_RECIPES,
  REGISTRY_MANIFESTS,
  getComponentManifest,
  searchRegistry,
} from '@kaiwu/registry';
import type { VerifierRunner } from '@kaiwu/verifier';
import { createWitnessAuthority } from '../../../packages/mcp-server/src/witness-runtime.js';
import { cloneSeedProjects } from '../src/fixtures/seed-projects.js';
import { renderComponentPreviewHtml, renderContractPreviewHtml } from './preview-renderer.js';
import { BLOCKED_PERMISSIONS, type ProjectListItem, type WorkbenchBackendDeps } from './runtime-bridge.js';
import { createTemplateSeeder } from './template-store.js';
import { WorkbenchHttpError } from './security.js';
import {
  DEFAULT_TEMPLATE_ROOT,
  renderV34TemplatePreviewHtml,
  renderV34TemplateStandaloneHtmlWithFonts,
  renderV34TemplateVerifiedHtml,
} from './v34-templates.js';

export interface RealWorkbenchBackendOptions {
  controlOrigin?: string;
  dataDir?: string;
  templatesRoot?: string;
  trustRootDir?: string;
  verifier?: VerifierRunner;
  includeKitSliderExtremes?: boolean;
  /** 仅用于自动化门禁测试注入旧版合成契约 fixture；工作台运行态默认关闭 */
  includeFixtureSeeds?: boolean;
}

export function createRealWorkbenchBackend(
  options: RealWorkbenchBackendOptions = {},
): WorkbenchBackendDeps {
  const controlOrigin = options.controlOrigin ?? `http://127.0.0.1:${DEFAULT_CONTROL_PORT}`;
  const dataDir = options.dataDir ?? path.resolve(process.cwd(), '.kaiwu-data', 'workbench-store');

  const kernel = createKernel([
    createUiuxDomainPack(),
    createWebDomainPack(),
    create3dDomainPack(),
    createKitDomainPack(),
  ]);
  const integrity = kernel.assertIntegrity();
  const store = createNodeRevisionStore(dataDir);
  const compiler = createCompilerService();
  let verifier = options.verifier;
  const authority = createWitnessAuthority(kernel, options.trustRootDir);
  const templatesRoot = options.templatesRoot ?? DEFAULT_TEMPLATE_ROOT;
  const includeFixtureSeeds = options.includeFixtureSeeds ?? false;
  const legacySyntheticIds = new Set(['kaiwu-pro-workbench', 'kaiwu-spatial-showcase']);
  const ensureSeeded = createTemplateSeeder(store, templatesRoot, includeFixtureSeeds ? cloneSeedProjects() : []);

  async function renderAndHashProject(
    contract: EUContractGraph,
    overrideOrigin?: string,
  ): Promise<{ html: string; artifactHash: string }> {
    const template = renderV34TemplatePreviewHtml({
      projectId: contract.projectId,
      controlOrigin: overrideOrigin ?? controlOrigin,
      revision: contract.revision,
      templatesRoot,
    });
    if (template) return template;
    return renderContractPreviewHtml({
      contract,
      controlOrigin: overrideOrigin ?? controlOrigin,
    });
  }

  async function runRealVerify(contract: EUContractGraph, policyId: PolicyId) {
    const started = performance.now();
    const template = await renderV34TemplateVerifiedHtml({
      projectId: contract.projectId,
      controlOrigin,
      revision: contract.revision,
      templatesRoot,
    });
    const { html, artifactHash } = template ?? renderContractPreviewHtml({ contract, controlOrigin });
    const tempDir = await mkdtemp(path.join(tmpdir(), `kaiwu-verify-${contract.projectId}-`));
    try {
      await writeFile(path.join(tempDir, 'index.html'), html, 'utf8');
      verifier ??= (await import('@kaiwu/verifier')).createVerifierRunner();
      const observation = await verifier.runIsolated({
        contract,
        artifactDir: tempDir,
        sourceDir: tempDir,
        trustRootDir: authority.trustRootDir,
        artifactHash,
        includeKitSliderExtremes:
          options.includeKitSliderExtremes ?? contract.activeDomains.includes('kit'),
      });
      const witness = authority.admit({ contract, observation, artifactHash, policyId });
      const boundObservation = witness.observationHash ? observation : null;
      const checked = authority.verify({ witness, contract, artifactHash, observation: boundObservation, expectedPolicyId: policyId });
      if (!checked.ok) {
        throw new WorkbenchHttpError(422, 'WITNESS_VERIFICATION_FAILED', '证据离线验签失败。', checked.errors);
      }
      // Re-read source files before publishing a proof from a potentially long-running browser probe.
      await ensureSeeded(contract.projectId);
      if (boundObservation) await store.saveObservationAtomic(contract.projectId, boundObservation);
      try {
        await store.saveWitnessAtomic(witness);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'REVISION_CONFLICT') {
          throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '验证期间项目已更新，请重新验证。');
        }
        throw error;
      }
      return {
        witness,
        durationMs: performance.now() - started,
        consoleErrorCount: observation.consoleErrors.length,
        witnessVerifiedOffline: true,
      };
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  return {
    async listProjects(): Promise<ProjectListItem[]> {
      const entries = new Map((await ensureSeeded()).map((entry) => [entry.projectId, entry]));
      const summaries = await store.listSummaries();
      const visible = summaries.filter((item) => includeFixtureSeeds || !legacySyntheticIds.has(item.projectId));
      const items = await Promise.all(visible.map(async (summary): Promise<ProjectListItem> => {
        const entry = entries.get(summary.projectId);
        const current = summary.revision === 'unavailable' ? null : await store.getLatest(summary.projectId);
        const verified = current && await authority.readVerified(store, current);
        return {
          ...summary,
          group: entry?.group ?? '项目',
          tier: entry?.tier ?? 'sample',
          sortOrder: entry?.sortOrder ?? Number.MAX_SAFE_INTEGER,
          format: entry?.format ?? 'v36-dual',
          admission: verified?.witness.admission ?? 'BLOCKED',
          policyId: verified?.witness.policyId ?? 'standard_v36',
          engineering: verified?.witness.engineering ?? 'UNKNOWN',
          visual: verified?.witness.visual ?? 'PENDING',
          permissions: verified?.witness.permissions ?? { ...BLOCKED_PERMISSIONS },
          witnessVerifiedOffline: Boolean(verified),
        };
      }));
      return items.sort((a, b) => a.sortOrder - b.sortOrder || a.projectId.localeCompare(b.projectId));
    },

    async getProject(projectId: string) {
      const [entry] = await ensureSeeded(projectId);
      const latest = await store.getLatest(projectId);
      if (!latest) return null;
      const verified = await authority.readVerified(store, latest);
      return {
        contract: latest.contract,
        latestWitness: verified?.witness ?? null,
        witnessVerifiedOffline: Boolean(verified),
        format: entry?.format ?? 'v36-dual',
        policyId: verified?.witness.policyId ?? 'standard_v36',
      };
    },

    async patchProject(projectId: string, change: ChangeInputEU) {
      await ensureSeeded(projectId);
      const current = await store.getLatest(projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${projectId}`);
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
      await store.saveContractAtomic(patched.nextContract, current.contract.revision);
      const rendered = await renderAndHashProject(patched.nextContract);
      return {
        contract: patched.nextContract,
        deltaLedger: patched.deltaLedger,
        previewHtml: rendered.html,
        artifactHash: rendered.artifactHash,
      };
    },

    async verifyProject(projectId, request) {
      await ensureSeeded(projectId);
      const current = await store.getLatest(projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${projectId}`);
      }
      const policyId = request?.policyId ?? 'standard_v36';
      if (!request?.forceRebuild && current.witness?.policyId === policyId) {
        const checked = await authority.readVerified(store, current);
        if (checked?.observation) {
          return {
            witness: checked.witness,
            durationMs: 0,
            consoleErrorCount: checked.observation.consoleErrors.length,
            witnessVerifiedOffline: true,
          };
        }
      }
      return runRealVerify(current.contract, policyId);
    },

    async manageAssumptions(input) {
      await ensureSeeded(input.projectId);
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${input.projectId}`);
      }
      try {
        const updated = await store.updateAssumptionsAtomic(input, authority.reAdjudicate(current.contract));
        const checked = await authority.readVerified(store, updated);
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

    async listRegistry(query) {
      const components = searchRegistry({
        category: query.category as ComponentCategory | undefined,
        spatialTier: query.tier as SpatialTier | undefined,
        q: query.q,
      });
      return {
        components,
        recipes: Object.values(ART_DIRECTION_RECIPES),
      };
    },

    async exportArtifact(input) {
      if (input.componentId) {
        const manifest = getComponentManifest(input.componentId);
        if (!manifest) {
          throw new WorkbenchHttpError(404, 'COMPONENT_NOT_FOUND', `未找到活体组件：${input.componentId}`);
        }
        if (input.target === 'react-source') {
          const installed = await compiler.installComponents({
            componentIds: [manifest.id],
            recipeId: manifest.spatialTier === 'DOM_SYNCED_3D' ? 'tactile-editorial' : 'pro-workbench',
          });
          return {
            target: 'react-source',
            files: installed.files,
            artifactHash: hashCanonical(installed.files),
          };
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
      await ensureSeeded(input.projectId);
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${input.projectId}`);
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
      if (projectId.startsWith('comp-') || projectId.startsWith('component-')) {
        const slug = projectId.startsWith('comp-')
          ? projectId.slice('comp-'.length)
          : projectId.slice('component-'.length);
        const manifest = getComponentManifest(slug);
        if (!manifest) return null;
        const revision = `comp-${manifest.version}`;
        const renderedComp = renderComponentPreviewHtml({
          manifest,
          controlOrigin: context?.controlOrigin ?? controlOrigin,
          revision,
        });
        return {
          html: renderedComp.html,
          artifactHash: renderedComp.artifactHash,
          revision,
        };
      }
      await ensureSeeded(projectId);
      const current = await store.getLatest(projectId);
      if (!current) return null;
      const rendered = await renderAndHashProject(current.contract, context?.controlOrigin);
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
