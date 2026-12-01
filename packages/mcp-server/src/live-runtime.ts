import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCompilerService } from '@kaiwu/compiler';
import { hashCanonical, type ComponentCategory, type SpatialTier } from '@kaiwu/core-contracts';
import { create3dDomainPack } from '@kaiwu/domain-3d';
import { createKitDomainPack } from '@kaiwu/domain-kit';
import { createUiuxDomainPack } from '@kaiwu/domain-uiux';
import { createWebDomainPack } from '@kaiwu/domain-web';
import { createKernel } from '@kaiwu/kernel';
import { createNodeRevisionStore } from '@kaiwu/kernel/node-store';
import { ART_DIRECTION_RECIPES, getComponentManifest, searchRegistry } from '@kaiwu/registry';
import { createVerifierRunner } from '@kaiwu/verifier';
import { createVerifyRun, KaiwuRuntimeError, type KaiwuRuntimeDeps } from './runtime.js';
import { createWitnessAuthority } from './witness-runtime.js';

export function createLiveKaiwuRuntimeDeps(options: { dataDir?: string; trustRootDir?: string } = {}): KaiwuRuntimeDeps {
  const kernel = createKernel([
    createUiuxDomainPack(),
    createWebDomainPack(),
    create3dDomainPack(),
    createKitDomainPack(),
  ]);
  kernel.assertIntegrity();

  const storeDir = options.dataDir ?? path.resolve(process.cwd(), '.kaiwu-data', 'mcp-store');
  const store = createNodeRevisionStore(storeDir);
  const compiler = createCompilerService();
  const verifier = createVerifierRunner();
  const authority = createWitnessAuthority(kernel, options.trustRootDir);

  const verifyRun = createVerifyRun({
    verifier,
    trustRootDir: authority.trustRootDir,
    resolveProject: async ({ projectId }) => {
      const current = await store.getLatest(projectId);
      if (!current) {
        throw new KaiwuRuntimeError('PROJECT_NOT_FOUND', `Project not found: ${projectId}`);
      }
      const built = await compiler.buildSingleFileHtml({ contract: current.contract });
      const artifactDir = await mkdtemp(path.join(tmpdir(), `kaiwu-mcp-verify-${projectId}-`));
      const cleanup = () => rm(artifactDir, { recursive: true, force: true });
      try {
        await writeFile(path.join(artifactDir, 'index.html'), built.html, 'utf8');
      } catch (error) {
        await cleanup();
        throw error;
      }
      return {
        contract: current.contract,
        artifactDir,
        sourceDir: artifactDir,
        artifactHash: built.artifactHash,
        includeKitSliderExtremes: current.contract.activeDomains.includes('kit'),
        cleanup,
      };
    },
    admit: async ({ storedProject, ...input }) => {
      const witness = authority.admit(input);
      const observation = witness.observationHash ? input.observation : null;
      const checked = authority.verify({
        witness,
        contract: input.contract,
        observation,
        artifactHash: input.artifactHash,
        expectedPolicyId: input.policyId,
      });
      if (!checked.ok) {
        throw new KaiwuRuntimeError('WITNESS_VERIFICATION_FAILED', 'Offline witness verification failed.', checked.errors);
      }
      if (storedProject) {
        if (observation) await store.saveObservationAtomic(input.contract.projectId, observation);
        await store.saveWitnessAtomic(witness);
      }
      return witness;
    },
  });

  return {
    registrySearch(input) {
      return {
        components: searchRegistry({
          category: input.category as ComponentCategory | undefined,
          spatialTier: input.spatialTier as SpatialTier | undefined,
          q: input.query,
        }),
        recipes: Object.values(ART_DIRECTION_RECIPES),
      };
    },

    contractLift(input) {
      return kernel.lift(input);
    },

    async contractPatch(input) {
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new KaiwuRuntimeError('PROJECT_NOT_FOUND', `Project not found: ${input.projectId}`);
      }
      const patched = kernel.patch({ baseContract: current.contract, change: input });
      if (!patched.ok) {
        throw new KaiwuRuntimeError(patched.code, patched.message, { violatedIds: patched.violatedIds });
      }
      await store.saveContractAtomic(patched.nextContract, current.contract.revision);
      return patched.deltaLedger;
    },

    async artifactExport(input) {
      if (input.componentId) {
        const manifest = getComponentManifest(input.componentId);
        if (!manifest) {
          throw new KaiwuRuntimeError('COMPONENT_NOT_FOUND', `Component not found: ${input.componentId}`);
        }
        const installed = await compiler.installComponents({
          componentIds: [manifest.id],
          recipeId: manifest.spatialTier === 'DOM_SYNCED_3D' ? 'tactile-editorial' : 'pro-workbench',
        });
        return {
          target: input.target,
          files: installed.files,
          artifactHash: hashCanonical(installed.files),
        };
      }
      if (!input.projectId) {
        throw new KaiwuRuntimeError('INVALID_INPUT', 'Either projectId or componentId must be provided.');
      }
      const current = await store.getLatest(input.projectId);
      if (!current) {
        throw new KaiwuRuntimeError('PROJECT_NOT_FOUND', `Project not found: ${input.projectId}`);
      }
      if (input.target === 'react-source') {
        return compiler.compileProjectScaffold(current.contract);
      }
      const built = await compiler.buildSingleFileHtml({ contract: current.contract });
      return {
        target: 'single-file-html',
        files: [{ path: `${current.contract.projectId}.standalone.html`, content: built.html }],
        artifactHash: built.artifactHash,
      };
    },

    async verifyRun(input) {
      if ('projectId' in input && !input.forceRebuild) {
        const current = await store.getLatest(input.projectId);
        if (current?.witness?.policyId === (input.policyId ?? 'standard_v36')) {
          const checked = await authority.readVerified(store, current);
          if (checked?.observation) return checked.witness;
        }
      }
      return verifyRun(input);
    },

    async assumptionsManage(input) {
      const current = await store.getLatest(input.projectId);
      if (!current) throw new KaiwuRuntimeError('PROJECT_NOT_FOUND', `Project not found: ${input.projectId}`);
      const updated = await store.updateAssumptionsAtomic(input, authority.reAdjudicate(current.contract));
      const checked = await authority.readVerified(store, updated);
      return {
        assumptions: updated.contract.assumptions,
        admission: checked?.witness.admission ?? 'BLOCKED',
        witness: checked?.witness ?? null,
      };
    },

    installComponents(input) {
      return compiler.installComponents(input);
    },
  };
}

export { rm };
