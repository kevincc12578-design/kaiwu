import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildEuAssemblySingleFileHtml, compileEuAssemblyProject, createCompilerService,
  componentContract, validWorkControls, type BuildSingleFileHtmlOutput } from '@kaiwu/compiler';
import { assemblyDigest, assemblyPath, contractAssemblyId, readRegisteredAssembly, workbenchLink } from './eu-assembly-registration.js';
import {
  KAIWU_VERSION, ScopedProofWitnessSchema, VisualReviewRecordSchema, auditContractSemantics, computeVisualContractHash, hashCanonical,
  type EUContractGraph,
} from '@kaiwu/core-contracts';
import {
  ART_DIRECTION_RECIPES, REGISTRY_MANIFESTS, getComponentManifest, searchRegistry,
  readWholeWork, searchWholeWorks, wholeWorkSummary, type WholeWork,
} from '@kaiwu/registry';
import { createVerifierRunner } from '@kaiwu/verifier';
import { createMcpProjects } from './project-runtime.js';
import { studioCommand } from './studio.js';
import { createVerifyRun, KaiwuRuntimeError, WitnessVerifyInputSchema, type ArtifactExportInput, type KaiwuRuntimeDeps } from './runtime.js';
import {
  compareLockedGeometry, createMcpPatchCircuit, createMcpScopedStyleStore, lockedGeometry, renderDualStandaloneForMcp,
} from './scoped-patch.js';
import { listTemplates, renderLegacyTemplateStandalone, resolveTemplatesRoot } from './templates-support.js';
import { createWitnessAuthority, createWitnessKernel, readWitnessBundleFile } from './witness-runtime.js';

const blockedPermissions = { preview: false, stagingShare: false, productionExport: false } as const;
const lockedNodeIds = (contract: EUContractGraph, renderedOnly = false) =>
  contract.nodes.filter(({ mutable, rendered }) => mutable === 'LOCKED' && (!renderedOnly || rendered)).map(({ id }) => id);



const standaloneExport = (id: string, { html, artifactHash }: BuildSingleFileHtmlOutput) => ({
  target: 'single-file-html' as const,
  files: [{ path: `${id}.standalone.html`, content: html }],
  artifactHash,
});

export function createLiveKaiwuRuntimeDeps(options: { dataDir?: string; trustRootDir?: string; templatesRoot?: string } = {}): KaiwuRuntimeDeps {
  const kernel = createWitnessKernel();
  const { totalRules } = kernel.assertIntegrity();
  const storeDir = options.dataDir ?? process.env.KAIWU_DATA_DIR ?? path.resolve(process.cwd(), '.kaiwu-data', 'mcp-store');
  const templatesRoot = resolveTemplatesRoot(options.templatesRoot);
  const compiler = createCompilerService();
  const verifier = createVerifierRunner();
  const authority = createWitnessAuthority(kernel, options.trustRootDir);
  const projects = createMcpProjects(storeDir, templatesRoot, authority);
  const { store, withProjectWrite, ensureProjectLoaded, resolveProject } = projects;
  const scopedStyles = createMcpScopedStyleStore(storeDir);
  const circuit = createMcpPatchCircuit();
  // A stored revision, manual assembly or template with the same ID owns it.
  const wholeWorks = (query?: string) => searchWholeWorks(templatesRoot, query).filter(({ projectId }) =>
    !existsSync(path.join(storeDir, projectId, 'index.json')) &&
    !existsSync(assemblyPath(storeDir, projectId)) &&
    !existsSync(path.join(templatesRoot, projectId, 'contract.json')));
  async function findWork(id: string) {
    const item = wholeWorks().find(row => row.projectId === id);
    return item && !(await store.getSummary(id)) ? item : undefined;
  }
  function original(item: WholeWork) {
    try { return readWholeWork(item); }
    catch { throw new KaiwuRuntimeError('WORK_SOURCE_CHANGED', '作品原件缺失或与登记版本不一致。'); }
  }

  const renderProject = async (
    contract: EUContractGraph,
    scopedPatchCss?: string,
    renderOptions?: Pick<ArtifactExportInput, 'renderMode' | 'fontMode'>,
  ) => {
    const assembly = await readRegisteredAssembly(storeDir, store, contract);
    if (assembly) return buildEuAssemblySingleFileHtml(assembly, { ...renderOptions, includeBridge: false });
    return projects.usesLegacyMarkup(contract)
      ? renderLegacyTemplateStandalone(contract.projectId, computeVisualContractHash(contract), templatesRoot, scopedPatchCss, lockedNodeIds(contract))
      : renderDualStandaloneForMcp(contract, scopedPatchCss, renderOptions);
  };

  async function observeArtifact(contract: EUContractGraph, { html, artifactHash }: BuildSingleFileHtmlOutput, shotsDir?: string) {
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
    if (!checked.ok) throw new KaiwuRuntimeError('WITNESS_VERIFICATION_FAILED', 'Offline Witness verification failed.', checked.errors);
    return witness;
  }

  const verifyLocal = createVerifyRun({ verifier, trustRootDir: authority.trustRootDir, admit: admitVerified });
  const requireWitness = () => new KaiwuRuntimeError('WITNESS_REQUIRED', 'Run kaiwu_verify_run before visual review signoff.');

  return {
    dataDir: storeDir,
    trustRootDir: authority.trustRootDir,
    registrySearch: ({ category, spatialTier, query }) => ({
      components: searchRegistry({ category, spatialTier, q: query }),
      recipes: Object.values(ART_DIRECTION_RECIPES),
      ...(!category && !spatialTier ? { works: wholeWorks(query) } : {}),
    }),

    templatesList({ format, tier, primaryBranch, query }) {
      const search = query?.trim().toLowerCase();
      const templates = listTemplates(templatesRoot).filter((entry) =>
        (!format || entry.format === format) &&
        (!tier || entry.tier === tier) &&
        (!primaryBranch || entry.primaryBranch === primaryBranch) &&
        (!search || [entry.projectId, entry.sourceCase, entry.title, entry.group].some((v) => v.toLowerCase().includes(search))),
      );
      const works = !format && !tier && (!primaryBranch || primaryBranch === 'APP_WORKBENCH')
        ? wholeWorks(query) : [];
      return { version: KAIWU_VERSION, totalCount: templates.length, templates, ...(works.length ? { works } : {}) };
    },

    async projectInspect({ projectId }) {
      const item = await findWork(projectId);
      if (item) {
        const { artifactHash, revision } = original(item);
        const workbenchPath = '/?projectId=' + encodeURIComponent(projectId);
        return {
          version: KAIWU_VERSION, source: 'work', projectId, title: item.title, revision, format: item.format,
          primaryBranch: item.primaryBranch, activeDomains: [], lockedEuIds: [], euCount: 0, openAssumptionsCount: 0,
          contentDigest: artifactHash, workbenchPath,
          checkedWorkbenchPath: workbenchPath + '&contentDigest=' + encodeURIComponent(artifactHash),
          latestWitness: null, witnessVerifiedOffline: false, permissions: wholeWorkSummary(item).permissions,
          capabilities: { totalRules: 0, registryCount: REGISTRY_MANIFESTS.length,
            supportsScopedCssPatch: false, supportsVisualReviewSignoff: false },
        };
      }
      const project = await resolveProject(projectId);
      const { contract } = project;
      const assembly = project.source === 'stored' ? await readRegisteredAssembly(storeDir, store, contract) : null;
      // Keep links and digest bound to the same inspected source even if a new
      // revision is published during witness verification.
      const contentDigest = assembly ? assemblyDigest(assembly) : await projects.contentDigest(project);
      const format = project.source === 'template'
        ? project.entry.format
        : assembly ? 'eu3-assembly' : projects.usesLegacyMarkup(contract) ? 'legacy-html' : 'v36-dual';
      const checked = project.source === 'stored'
        ? await authority.readVerified(store, project, assembly && project.witness
            ? (await buildEuAssemblySingleFileHtml(assembly)).artifactHash : undefined)
        : projects.readTemplateProof(project);
      const openAssumptionsCount = contract.assumptions.filter(({ status, confirmedAt, boundSnapshotRev }) =>
        status !== 'confirmed' || !confirmedAt?.trim() || boundSnapshotRev !== contract.revision).length;

      return {
        version: KAIWU_VERSION, source: project.source, projectId, revision: contract.revision, format,
        title: contract.title, primaryBranch: contract.primaryBranch, activeDomains: contract.activeDomains,
        lockedEuIds: lockedNodeIds(contract), euCount: contract.nodes.length, openAssumptionsCount,
        semanticHealth: auditContractSemantics(contract, { strict: format === 'v36-dual' }),
        contentDigest,
        latestWitness: checked?.witness ?? null, witnessVerifiedOffline: checked !== null,
        permissions: checked?.witness.permissions ?? blockedPermissions,
        ...(assembly ? {
          assemblyId: assembly.assemblyId,
          assemblyFilePath: assemblyPath(storeDir, projectId),
          ...workbenchLink(projectId, undefined, contentDigest),
        } : {}),
        capabilities: {
          totalRules, registryCount: REGISTRY_MANIFESTS.length, supportsScopedCssPatch: !assembly, supportsVisualReviewSignoff: true,
        },
      };
    },

    contractLift: (input) => kernel.lift(input),
    studioCommand: (command) => studioCommand(command, options.dataDir),

    contractPatch(input) {
      return withProjectWrite(input.projectId, async () => {
        const current = await ensureProjectLoaded(input.projectId);
        const base = current.contract;
        if (contractAssemblyId(base)) {
          throw new KaiwuRuntimeError('EU_ASSEMBLY_SOURCE_REQUIRED', '请修改装配单并用 kaiwu_eu_assembly_compile 重新登记，避免派生契约与原稿分离。',
            { projectId: base.projectId, expectedBaseRevision: base.revision });
        }
        circuit.check(base);
        const patched = kernel.patch({ baseContract: base, change: { ...input, actorRole: 'patch_agent' } });
        if (!patched.ok) throw new KaiwuRuntimeError(patched.code, patched.message, { violatedIds: patched.violatedIds });
        if (!patched.scopedPatchCss) {
          await store.saveContractAtomic(patched.nextContract, base.revision);
          if (patched.nextContract.revision !== base.revision) circuit.clear(base.projectId, base.revision);
          return patched.deltaLedger;
        }

        const baselineCss = await scopedStyles.read(base);
        const staged = scopedStyles.stage(patched.nextContract, baselineCss, patched.scopedPatchCss);
        const lockedIds = lockedNodeIds(base, true);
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
          ...patched.deltaLedger,
          scopedPatchDigest: staged.digest,
          ...(lockedIds.length ? { lockedGeometryVerified: true } : {}),
        };
      });
    },

    async artifactExport(input) {
      const { projectId, componentId, target, renderMode, fontMode, paramOverrides } = input;
      if (componentId) {
        const manifest = getComponentManifest(componentId);
        if (!manifest) throw new KaiwuRuntimeError('COMPONENT_NOT_FOUND', `Component not found: ${componentId}`);
        if (!validWorkControls(manifest, paramOverrides))
          throw new KaiwuRuntimeError('INVALID_COMPONENT_PARAM', '组件参数无效，请检查类型和范围。');
        const recipeId = manifest.spatialTier === 'DOM_SYNCED_3D' ? 'tactile-editorial' : 'pro-workbench';
        if (target === 'react-source') {
          const { files } = await compiler.installComponents({ componentIds: [manifest.id], recipeId, paramOverrides });
          return { target, files, artifactHash: hashCanonical(files) };
        }
        return standaloneExport(
          manifest.slug,
          await renderDualStandaloneForMcp(componentContract(manifest, recipeId, paramOverrides), undefined, { renderMode, fontMode }),
        );
      }

      if (!projectId) throw new KaiwuRuntimeError('INVALID_INPUT', 'Either projectId or componentId must be provided.');
      const work = await findWork(projectId);
      if (work) {
        if (target !== 'single-file-html' || paramOverrides !== undefined)
          throw new KaiwuRuntimeError('WORK_HTML_ONLY', '整页作品仅支持读取原版 HTML。');
        return standaloneExport(projectId, original(work));
      }
      const { contract } = await resolveProject(projectId);
      if (target === 'react-source') {
        const assembly = await readRegisteredAssembly(storeDir, store, contract);
        if (assembly) {
          const result = await compileEuAssemblyProject(assembly, { target });
          return result.reactSource!;
        }
      }
      const scopedPatchCss = await scopedStyles.read(contract);
      if (target === 'react-source') return compiler.compileProjectScaffold(contract, { scopedPatchCss });
      return standaloneExport(projectId, await renderProject(contract, scopedPatchCss, { renderMode, fontMode }));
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
        const checked = await authority.readVerified(store, current,
          contractAssemblyId(contract) ? (await renderProject(contract)).artifactHash : undefined);
        if (!checked?.observation || checked.witness.baseObservationTier !== 'tier2_full' ||
            checked.witness.adjudicationTier === 'tier1_partial') throw requireWitness();

        const { artifactHash, visualContractHash } = checked.witness;
        const review = { reviewer, reviewedAt: new Date().toISOString(), decision, notes, shotsChecked, artifactHash, visualContractHash };
        const visualReview = VisualReviewRecordSchema.parse({
          ...review, reviewId: hashCanonical(review), status: decision === 'approved' ? 'SIGNED_OFF' : 'REJECTED',
        });
        const candidate = await authority.reAdjudicate(contract)(contract, checked.observation, checked.witness, visualReview);
        if (!candidate) throw requireWitness();
        const witness = ScopedProofWitnessSchema.parse(candidate);

        if (current.visualReview) {
          const updated = await store.updateVisualReviewAtomic(
            { projectId, expectedRevision: contract.revision, review: visualReview },
            async (_c, _o, previous) => {
              if (previous?.witnessId !== checked.witness.witnessId) {
                throw new KaiwuRuntimeError('REVISION_CONFLICT', 'The project witness changed during visual review.');
              }
              return witness;
            },
          );
          if (updated.witness?.witnessId !== witness.witnessId) throw requireWitness();
        } else {
          await store.saveWitnessAtomic(witness);
        }

        return {
          visualReview: { ...visualReview, decision, shotsChecked },
          admission: witness.admission,
          witness,
          witnessVerifiedOffline: true,
          permissions: witness.permissions,
        };
      });
    },

    installComponents: (input) => compiler.installComponents(input),
  };
}

export { rm };
