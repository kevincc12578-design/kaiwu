import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createCompilerService, type BuildSingleFileHtmlOutput } from '@kaiwu/compiler';
import {
  KAIWU_VERSION, ScopedProofWitnessSchema, VisualReviewRecordSchema, auditContractSemantics, computeVisualContractHash, hashCanonical,
  type ComponentManifest, type EUContractGraph, type ParamValue, type RecipeId,
} from '@kaiwu/core-contracts';
import { ART_DIRECTION_RECIPES, REGISTRY_MANIFESTS, getComponentManifest, searchRegistry } from '@kaiwu/registry';
import { createVerifierRunner } from '@kaiwu/verifier';
import { createMcpProjects } from './project-runtime.js';
import { createVerifyRun, KaiwuRuntimeError, WitnessVerifyInputSchema, type ArtifactExportInput, type KaiwuRuntimeDeps } from './runtime.js';
import {
  compareLockedGeometry, createMcpPatchCircuit, createMcpScopedStyleStore, lockedGeometry, renderDualStandaloneForMcp,
} from './scoped-patch.js';
import { listTemplates, renderLegacyTemplateStandalone, resolveTemplatesRoot } from './templates-support.js';
import { createWitnessAuthority, createWitnessKernel, readWitnessBundleFile } from './witness-runtime.js';

const blockedPermissions = { preview: false, stagingShare: false, productionExport: false } as const;

function componentContract(
  manifest: ComponentManifest, recipeId: RecipeId, overrides: Record<string, ParamValue> | undefined,
): EUContractGraph {
  const rootId = `eu-comp-${manifest.slug}`;
  const defaults = Object.fromEntries(manifest.controls.map(({ key, defaultValue }) => [key, defaultValue]));
  return {
    schemaVersion: '3.6.0', projectId: manifest.slug, revision: manifest.version, title: manifest.name,
    activeDomains: ['uiux'], primaryBranch: 'WIDGET_ASSET', recipeId, rootId,
    nodes: [{
      id: rootId, name: manifest.name, level: 'L0', parentId: null, childrenIds: [],
      role: manifest.defaultEuRole, nodeKind: 'component', templateSlot: null, rendered: true, mutable: 'OPEN',
      atomRefs: [], assertions: [],
      componentRef: {
        registryId: manifest.id, versionRange: manifest.version, variant: 'default',
        paramOverrides: { ...defaults, ...overrides },
      },
      epistemic: { origin: 'observed', validation: 'pending', lineage: {
        sourceRefs: [manifest.id], parentRefs: [], operatorRef: 'kaiwu_artifact_export',
        ruleRevRefs: [], baseSnapshotRev: manifest.version,
      } },
    }],
    edges: [], atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
    opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
  };
}

function standaloneExport(id: string, { html, artifactHash }: BuildSingleFileHtmlOutput) {
  return {
    target: 'single-file-html' as const,
    files: [{ path: `${id}.standalone.html`, content: html }],
    artifactHash,
  };
}

export function createLiveKaiwuRuntimeDeps(options: { dataDir?: string; trustRootDir?: string; templatesRoot?: string } = {}): KaiwuRuntimeDeps {
  const kernel = createWitnessKernel();
  const { totalRules } = kernel.assertIntegrity();
  const storeDir = options.dataDir ?? path.resolve(process.cwd(), '.kaiwu-data', 'mcp-store');
  const templatesRoot = resolveTemplatesRoot(options.templatesRoot);
  const compiler = createCompilerService();
  const verifier = createVerifierRunner();
  const authority = createWitnessAuthority(kernel, options.trustRootDir);
  const projects = createMcpProjects(storeDir, templatesRoot, authority);
  const { store, withProjectWrite, ensureProjectLoaded, resolveProject } = projects;
  const scopedStyles = createMcpScopedStyleStore(storeDir);
  const circuit = createMcpPatchCircuit();

  function renderProject(
    contract: EUContractGraph,
    scopedPatchCss?: string,
    renderOptions?: Pick<ArtifactExportInput, 'renderMode' | 'fontMode'>,
  ) {
    if (projects.usesLegacyMarkup(contract)) {
      const lockedIds = contract.nodes.filter(({ mutable }) => mutable === 'LOCKED').map(({ id }) => id);
      return renderLegacyTemplateStandalone(contract.projectId, computeVisualContractHash(contract), templatesRoot, scopedPatchCss, lockedIds);
    }
    return renderDualStandaloneForMcp(contract, scopedPatchCss, renderOptions);
  }

  async function observeArtifact(
    contract: EUContractGraph, { html, artifactHash }: BuildSingleFileHtmlOutput, shotsDir?: string,
  ) {
    const artifactDir = await mkdtemp(path.join(tmpdir(), `kaiwu-mcp-verify-${contract.projectId}-`));
    try {
      await writeFile(path.join(artifactDir, 'index.html'), html, 'utf8');
      return await verifier.runIsolated({
        contract, artifactDir, sourceDir: artifactDir, artifactHash, shotsDir,
        trustRootDir: authority.trustRootDir,
        includeKitSliderExtremes: contract.activeDomains.includes('kit'),
      });
    } finally {
      await rm(artifactDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
    }
  }

  function admitVerified(input: Parameters<typeof authority.admit>[0]) {
    const witness = authority.admit(input);
    const checked = authority.verify({
      witness, contract: input.contract, artifactHash: input.artifactHash,
      observation: witness.observationHash ? input.observation : null, expectedPolicyId: input.policyId,
    });
    if (!checked.ok) {
      throw new KaiwuRuntimeError('WITNESS_VERIFICATION_FAILED', 'Offline Witness verification failed.', checked.errors);
    }
    return witness;
  }

  const verifyLocal = createVerifyRun({ verifier, trustRootDir: authority.trustRootDir, admit: admitVerified });
  const requireWitness = () => new KaiwuRuntimeError('WITNESS_REQUIRED', 'Run kaiwu_verify_run before visual review signoff.');

  return {
    registrySearch({ category, spatialTier, query }) {
      return { components: searchRegistry({ category, spatialTier, q: query }), recipes: Object.values(ART_DIRECTION_RECIPES) };
    },

    templatesList({ format, tier, primaryBranch, query }) {
      const search = query?.trim().toLowerCase();
      const templates = listTemplates(templatesRoot).filter((entry) =>
        (!format || entry.format === format) &&
        (!tier || entry.tier === tier) &&
        (!primaryBranch || entry.primaryBranch === primaryBranch) &&
        (!search || [entry.projectId, entry.sourceCase, entry.title, entry.group].some((value) => value.toLowerCase().includes(search))),
      );
      return { version: KAIWU_VERSION, totalCount: templates.length, templates };
    },

    async projectInspect({ projectId }) {
      const project = await resolveProject(projectId);
      const { contract } = project;
      const format = project.source === 'template' ? project.entry.format
        : projects.usesLegacyMarkup(contract) ? 'legacy-html' : 'v36-dual';
      const checked = project.source === 'stored'
        ? await authority.readVerified(store, project)
        : projects.readTemplateProof(project);
      const openAssumptions = contract.assumptions.filter(({ status, confirmedAt, boundSnapshotRev }) =>
        status !== 'confirmed' || !confirmedAt?.trim() || boundSnapshotRev !== contract.revision);
      return {
        version: KAIWU_VERSION, source: project.source, projectId, revision: contract.revision,
        format,
        title: contract.title, primaryBranch: contract.primaryBranch, activeDomains: contract.activeDomains,
        lockedEuIds: contract.nodes.filter(({ mutable }) => mutable === 'LOCKED').map(({ id }) => id),
        euCount: contract.nodes.length, openAssumptionsCount: openAssumptions.length,
        semanticHealth: auditContractSemantics(contract, { strict: format === 'v36-dual' }),
        contentDigest: await projects.contentDigest(project),
        latestWitness: checked?.witness ?? null, witnessVerifiedOffline: checked !== null,
        permissions: checked?.witness.permissions ?? blockedPermissions,
        capabilities: {
          totalRules, registryCount: REGISTRY_MANIFESTS.length, supportsScopedCssPatch: true, supportsVisualReviewSignoff: true,
        },
      };
    },

    contractLift(input) {
      return kernel.lift(input);
    },

    contractPatch(input) {
      return withProjectWrite(input.projectId, async () => {
        const current = await ensureProjectLoaded(input.projectId);
        const base = current.contract;
        circuit.check(base);
        // MCP callers are untrusted patch agents and may never escalate to gate_admin.
        const patched = kernel.patch({ baseContract: base, change: { ...input, actorRole: 'patch_agent' } });
        if (!patched.ok) {
          throw new KaiwuRuntimeError(patched.code, patched.message, { violatedIds: patched.violatedIds });
        }
        if (!patched.scopedPatchCss) {
          await store.saveContractAtomic(patched.nextContract, base.revision);
          if (patched.nextContract.revision !== base.revision) circuit.clear(base.projectId, base.revision);
          return patched.deltaLedger;
        }

        const baselineCss = await scopedStyles.read(base);
        const staged = scopedStyles.stage(patched.nextContract, baselineCss, patched.scopedPatchCss);
        const lockedIds = base.nodes.filter(({ mutable, rendered }) => mutable === 'LOCKED' && rendered).map(({ id }) => id);
        if (lockedIds.length) {
          const baselineArtifact = await renderProject(base, baselineCss);
          const prior = await authority.readVerified(store, current, baselineArtifact.artifactHash);
          const baseline = lockedGeometry(prior?.observation, lockedIds) ??
            lockedGeometry(await observeArtifact(base, baselineArtifact), lockedIds);
          const candidateArtifact = await renderProject(staged.contract, staged.css);
          const observation = await observeArtifact(staged.contract, candidateArtifact);
          const issue = compareLockedGeometry(baseline, lockedGeometry(observation, []));
          if (issue) {
            const witness = authority.admit({
              contract: staged.contract, observation, artifactHash: candidateArtifact.artifactHash, policyId: prior?.witness.policyId,
            });
            circuit.fail(base, {
              revision: staged.contract.revision, contract: staged.contract, witness,
              extraErrorCodes: [issue.error.code, ...issue.signature],
            }, issue.error);
          }
        }

        await staged.persist();
        await store.saveContractAtomic(staged.contract, base.revision);
        circuit.clear(base.projectId, base.revision);
        return {
          ...patched.deltaLedger, scopedPatchDigest: staged.digest,
          ...(lockedIds.length ? { lockedGeometryVerified: true } : {}),
        };
      });
    },

    async artifactExport(input) {
      const { projectId, componentId, target, renderMode, fontMode, paramOverrides } = input;
      if (componentId) {
        const manifest = getComponentManifest(componentId);
        if (!manifest) throw new KaiwuRuntimeError('COMPONENT_NOT_FOUND', `Component not found: ${componentId}`);
        const recipeId = manifest.spatialTier === 'DOM_SYNCED_3D' ? 'tactile-editorial' : 'pro-workbench';
        if (target === 'react-source') {
          const { files } = await compiler.installComponents({ componentIds: [manifest.id], recipeId });
          return { target, files, artifactHash: hashCanonical(files) };
        }
        const contract = componentContract(manifest, recipeId, paramOverrides);
        const artifact = await renderDualStandaloneForMcp(contract, undefined, { renderMode, fontMode });
        return standaloneExport(manifest.slug, artifact);
      }

      if (!projectId) throw new KaiwuRuntimeError('INVALID_INPUT', 'Either projectId or componentId must be provided.');
      const { contract } = await resolveProject(projectId);
      const scopedPatchCss = await scopedStyles.read(contract);
      if (target === 'react-source') return compiler.compileProjectScaffold(contract, { scopedPatchCss });
      const artifact = await renderProject(contract, scopedPatchCss, { renderMode, fontMode });
      return standaloneExport(projectId, artifact);
    },

    async verifyRun(input) {
      if (!('projectId' in input)) return verifyLocal(input);
      const { projectId, forceRebuild, shotsDir, policyId = 'standard_v36' } = input;
      return withProjectWrite(projectId, async () => {
        const current = await ensureProjectLoaded(projectId);
        const { contract } = current;
        const artifact = await renderProject(contract, await scopedStyles.read(contract));
        const prior = await authority.readVerified(store, current, artifact.artifactHash);
        if (!forceRebuild && !shotsDir && prior?.observation && prior.witness.policyId === policyId &&
            prior.witness.adjudicationTier !== 'tier1_partial') {
          if (prior.witness.engineering === 'PASS') circuit.clear(projectId, contract.revision);
          return prior.witness;
        }

        const observation = await observeArtifact(contract, artifact, shotsDir);
        const visualReview = current.visualReview?.artifactHash === artifact.artifactHash ? current.visualReview : null;
        const witness = admitVerified({ contract, observation, artifactHash: artifact.artifactHash, policyId, visualReview });
        if (witness.observationHash) await store.saveObservationAtomic(projectId, observation);
        await store.saveWitnessAtomic(witness);
        if (witness.engineering === 'PASS') circuit.clear(projectId, contract.revision);
        return witness;
      });
    },

    assumptionsManage(input) {
      return withProjectWrite(input.projectId, async () => {
        const current = await ensureProjectLoaded(input.projectId);
        const updated = await store.updateAssumptionsAtomic(input, authority.reAdjudicate(current.contract));
        const checked = await authority.readVerified(store, updated);
        if (current.contract.revision !== updated.contract.revision) circuit.clear(input.projectId, current.contract.revision);
        return {
          assumptions: updated.contract.assumptions,
          admission: checked?.witness.admission ?? 'BLOCKED',
          witness: checked?.witness ?? null,
        };
      });
    },

    async witnessVerify(input) {
      const parsed = WitnessVerifyInputSchema.parse(input);
      const bundle = 'bundlePath' in parsed ? await readWitnessBundleFile(parsed.bundlePath) : parsed;
      const { witness, artifactHash = witness.artifactHash, ...evidence } = bundle;
      let trustRootKeyId: string;
      try {
        trustRootKeyId = authority.getKeyId(false);
      } catch (error) {
        throw new KaiwuRuntimeError('TRUST_ROOT_UNAVAILABLE', 'The local Ed25519 trust root public key is unavailable.',
          error instanceof Error ? error.message : undefined);
      }
      const { ok, errors } = authority.verify({ ...evidence, witness, artifactHash });
      return {
        ok, errors, trustRootKeyId, witnessId: witness.witnessId,
        admission: ok ? witness.admission : 'BLOCKED', permissions: ok ? witness.permissions : blockedPermissions,
      };
    },

    visualReviewSignoff({ projectId, reviewer, decision, notes = '', shotsChecked }) {
      return withProjectWrite(projectId, async () => {
        const current = await ensureProjectLoaded(projectId);
        const { contract } = current;
        const checked = await authority.readVerified(store, current);
        if (!checked?.observation || checked.witness.baseObservationTier !== 'tier2_full' ||
            checked.witness.adjudicationTier === 'tier1_partial') throw requireWitness();
        const { artifactHash, visualContractHash } = checked.witness;
        const review = { reviewer, reviewedAt: new Date().toISOString(), decision, notes, shotsChecked, artifactHash, visualContractHash };
        // The core record uses status and signs the review ID, which also binds the MCP shot checklist.
        const visualReview = VisualReviewRecordSchema.parse({
          ...review, reviewId: hashCanonical(review), status: decision === 'approved' ? 'SIGNED_OFF' : 'REJECTED',
        });
        const candidate = await authority.reAdjudicate(contract)(contract, checked.observation, checked.witness, visualReview);
        if (!candidate) throw requireWitness();
        const witness = ScopedProofWitnessSchema.parse(candidate);
        if (current.visualReview) {
          // The store checks replacement reviews against the latest witness under its writer lock.
          const updated = await store.updateVisualReviewAtomic({
            projectId, expectedRevision: contract.revision, review: visualReview,
          }, async (_contract, _observation, previous) => {
            if (previous?.witnessId !== checked.witness.witnessId) {
              throw new KaiwuRuntimeError('REVISION_CONFLICT', 'The project witness changed during visual review.');
            }
            return witness;
          });
          if (updated.witness?.witnessId !== witness.witnessId) throw requireWitness();
        } else {
          await store.saveWitnessAtomic(witness);
        }
        return {
          visualReview: { ...visualReview, decision, shotsChecked }, admission: witness.admission,
          witness, witnessVerifiedOffline: true, permissions: witness.permissions,
        };
      });
    },

    installComponents(input) {
      return compiler.installComponents(input);
    },
  };
}

export { rm };
