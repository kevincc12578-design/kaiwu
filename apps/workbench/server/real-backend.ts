import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCompilerService } from '@kaiwu/compiler';
import {
  DEFAULT_CONTROL_PORT,
  hashCanonical,
  type ChangeInputEU,
  type ComponentCategory,
  type DomainId,
  type EUContractGraph,
  type ParamValue,
  type ScopedProofWitness,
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
import { createVerifierRunner } from '@kaiwu/verifier';
import { cloneSeedProjects } from '../src/fixtures/seed-projects.js';
import { renderComponentPreviewHtml, renderContractPreviewHtml } from './preview-renderer.js';
import type { ProjectListItem, WorkbenchBackendDeps } from './runtime-bridge.js';
import { WorkbenchHttpError } from './security.js';
import {
  hasV34Template,
  loadV34TemplateContracts,
  renderV34TemplatePreviewHtml,
  renderV34TemplateStandaloneHtmlWithFonts,
  renderV34TemplateVerifiedHtml,
} from './v34-templates.js';

export interface RealWorkbenchBackendOptions {
  controlOrigin?: string;
  dataDir?: string;
  includeKitSliderExtremes?: boolean;
  /** 仅用于自动化门禁测试注入旧版合成契约 fixture；工作台运行态默认关闭，以 Code XR 为首席旗舰 */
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
  const verifier = createVerifierRunner();

  const LEGACY_SYNTHETIC_IDS = new Set(['kaiwu-pro-workbench', 'kaiwu-spatial-showcase']);
  const FLAGSHIP_ORDER = [
    'v34-defined-aurora',
    'flagship-kevin-fde',
    'flagship-veltrix-revenue',
    'flagship-talmo-studio',
    'flagship-edith-monitor',
    'flagship-quadrupole-field',
    'flagship-kinetic-loaders-18',
    'flagship-atelier-os',
    'flagship-kinetix-studio',
    'flagship-spatial-editorial',
    'v34-code-xr',
    'v34-haven-admin',
    'v34-refract-crm',
    'flagship-scrolltide-3d',
    'v34-ui-moments-36',
  ] as const;
  const SEED_REVISION_PATTERN = /^v3[45]-\d{4}$/;
  const includeFixtureSeeds = options.includeFixtureSeeds ?? false;

  let seededPromise: Promise<void> | null = null;
  const ensureSeeded = (): Promise<void> => {
    if (!seededPromise) {
      seededPromise = (async () => {
        if (!includeFixtureSeeds) {
          for (const legacyId of LEGACY_SYNTHETIC_IDS) {
            await rm(path.join(dataDir, legacyId), { recursive: true, force: true }).catch(() => undefined);
          }
        }
        const allSeeds = includeFixtureSeeds
          ? [...loadV34TemplateContracts(), ...cloneSeedProjects()]
          : [...loadV34TemplateContracts()];
        for (const seed of allSeeds) {
          const existing = await store.getLatest(seed.projectId);
          if (!existing) {
            await store.saveContractAtomic(seed, null);
          } else if (
            SEED_REVISION_PATTERN.test(existing.contract.revision) &&
            (existing.contract.revision !== seed.revision ||
              existing.contract.title !== seed.title ||
              existing.contract.nodes.length !== seed.nodes.length)
          ) {
            await rm(path.join(dataDir, seed.projectId), { recursive: true, force: true });
            await store.saveContractAtomic(seed, null);
          }
        }
      })();
    }
    return seededPromise;
  };

  async function renderAndHashProject(
    contract: EUContractGraph,
    overrideOrigin?: string,
  ): Promise<{ html: string; artifactHash: string }> {
    if (hasV34Template(contract.projectId)) {
      const renderedV34 = renderV34TemplatePreviewHtml({
        projectId: contract.projectId,
        controlOrigin: overrideOrigin ?? controlOrigin,
        revision: contract.revision,
      });
      if (renderedV34) return renderedV34;
    }
    return renderContractPreviewHtml({
      contract,
      controlOrigin: overrideOrigin ?? controlOrigin,
    });
  }

  async function runRealVerify(contract: EUContractGraph): Promise<{
    witness: ScopedProofWitness;
    durationMs: number;
  }> {
    const started = Date.now();
    const verifiedV34 = hasV34Template(contract.projectId)
      ? await renderV34TemplateVerifiedHtml({
        projectId: contract.projectId,
        controlOrigin,
        revision: contract.revision,
      })
      : null;
    const { html, artifactHash } = verifiedV34 ?? renderContractPreviewHtml({ contract, controlOrigin });
    const tempDir = await mkdtemp(path.join(tmpdir(), `kaiwu-verify-${contract.projectId}-`));
    try {
      await writeFile(path.join(tempDir, 'index.html'), html, 'utf8');
      const observation = await verifier.runIsolated({
        contract,
        artifactDir: tempDir,
        artifactHash,
        includeKitSliderExtremes:
          options.includeKitSliderExtremes ?? contract.activeDomains.includes('kit'),
      });
      const witness = kernel.admit({
        contract,
        observation,
        artifactHash,
      });
      await store.saveWitnessAtomic(witness);
      return { witness, durationMs: Date.now() - started };
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  }

  return {
    async listProjects(): Promise<ProjectListItem[]> {
      await ensureSeeded();
      const summaries = await store.listSummaries();
      const filtered = includeFixtureSeeds
        ? summaries
        : summaries.filter((item) => !LEGACY_SYNTHETIC_IDS.has(item.projectId));
      return filtered.sort((a, b) => {
        const ai = FLAGSHIP_ORDER.indexOf(a.projectId as (typeof FLAGSHIP_ORDER)[number]);
        const bi = FLAGSHIP_ORDER.indexOf(b.projectId as (typeof FLAGSHIP_ORDER)[number]);
        if (ai !== -1 || bi !== -1) {
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        }
        return a.projectId.localeCompare(b.projectId);
      });
    },

    async getProject(projectId: string) {
      await ensureSeeded();
      const latest = await store.getLatest(projectId);
      if (!latest) return null;
      return { contract: latest.contract, latestWitness: latest.witness };
    },

    async patchProject(projectId: string, change: ChangeInputEU) {
      await ensureSeeded();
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

    async verifyProject(projectId: string) {
      await ensureSeeded();
      const current = await store.getLatest(projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${projectId}`);
      }
      return runRealVerify(current.contract);
    },

    async manageAssumptions(input) {
      await ensureSeeded();
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${input.projectId}`);
      }
      try {
        const updated = await store.updateAssumptionsAtomic(input);
        if (current.witness) {
          const verified = await runRealVerify(updated.contract);
          return { contract: updated.contract, witness: verified.witness };
        }
        return updated;
      } catch (err) {
        const code = (err as { code?: string } | undefined)?.code;
        if (code === 'REVISION_CONFLICT') {
          throw new WorkbenchHttpError(409, 'REVISION_CONFLICT', '假设签认基线修订号已过期。');
        }
        if (code === 'ASSUMPTION_NOT_FOUND') {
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
      await ensureSeeded();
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
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', `未找到项目：${input.projectId}`);
      }
      if (input.target === 'react-source') {
        return compiler.compileProjectScaffold(current.contract);
      }
      if (input.target === 'single-file-html' && hasV34Template(current.contract.projectId)) {
        const standaloneV34 = await renderV34TemplateStandaloneHtmlWithFonts(
          current.contract.projectId,
          current.contract.revision,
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
      await ensureSeeded();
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
      };
    },
  };
}
