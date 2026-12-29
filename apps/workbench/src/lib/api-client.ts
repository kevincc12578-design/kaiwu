import {
  DEFAULT_PREVIEW_PORT,
  SESSION_HEADER_NAME,
  type AdmissionStatus,
  type ApiResponse,
  type ArtDirectionRecipe,
  type AssumptionRecord,
  type ChangeInputEU,
  type ComponentManifest,
  type DomainId,
  type EUContractGraph,
  type Eu3Level,
  type Eu3MetaSlot,
  type Eu3Mutability,
  type Eu3Projection,
  type Eu3TraitKey,
  type EuAssemblyDocument,
  type EuAssemblyVerificationReport,
  type KaiwuFrozenSkinId,
  type ParamValue,
  type ScopedProofWitness,
  type SparseDeltaLedger,
  type v37,
} from '@kaiwu/core-contracts';

export type PolicyId = 'standard_v36' | 'flagship_strict_v36';
export type EngineeringVerdict = 'PASS' | 'FAIL' | 'UNKNOWN';
export type VisualReviewStatus = 'PENDING' | 'SIGNED_OFF' | 'REJECTED';
export type VisualReviewDecision = Exclude<VisualReviewStatus, 'PENDING'>;
export type AdjudicationTier = 'tier0_readjudicate' | 'tier1_partial' | 'tier2_full';
export type TemplateTier = 'chief_flagship' | 'original_flagship' | 'classic_flagship' | 'sample';
export type ProjectTier = TemplateTier | 'eu3_assembly';
export type TemplateFormat = 'legacy-html' | 'v36-dual';
export type ProjectFormat = TemplateFormat | 'eu3-assembly' | 'standalone-html';

export interface WholeWorkDetail {
  work: import('@kaiwu/registry').WholeWork;
  format: 'standalone-html';
  previewUrl: string;
  revision: string;
  contentDigest: string;
}

export interface Eu3BaselineManifestDto {
  readonly id: string;
  readonly slug: string;
  readonly exportName: string;
  readonly aliasName: string;
  readonly componentName: string;
  readonly displayName: string;
  readonly layer: 'L1' | 'L2' | 'L3' | 'L4';
  readonly metaSlot: Eu3MetaSlot;
  readonly defaultLevel: Eu3Level;
  readonly defaultMutability: Eu3Mutability;
  readonly archetypeId: string | null;
  readonly mediaFamilies: readonly string[];
  readonly traits: readonly Eu3TraitKey[];
  readonly assertions: readonly string[];
  readonly description: string;
  readonly cssPrefix: 'kwb';
  readonly tokensRequired: readonly string[];
}

export interface FrozenSkinOptionDto {
  readonly id: KaiwuFrozenSkinId;
  readonly name: string;
  readonly tagline: string;
}

export interface KaiwuPermissions {
  preview: boolean;
  stagingShare: boolean;
  productionExport: boolean;
}

export interface AttestationSignatureDto {
  keyId: string;
  algorithm: 'Ed25519';
  payloadHash: string;
  signature: string;
  signedAt: string;
}

export interface VisualReviewRecordDto {
  reviewId: string;
  artifactHash: string;
  visualContractHash: string;
  status: VisualReviewStatus;
  reviewer: string;
  reviewedAt: string;
  notes: string;
}

export type WitnessV36 = ScopedProofWitness & {
  policyId?: PolicyId;
  observationHash?: string | null;
  visualContractHash?: string;
  engineering?: EngineeringVerdict;
  visual?: VisualReviewStatus;
  permissions?: KaiwuPermissions;
  adjudicationTier?: AdjudicationTier;
  baseObservationTier?: 'tier2_full' | 'none';
  reusedObservationFromRev?: string | null;
  collectorAttestation?: AttestationSignatureDto | null;
  witnessAttestation?: AttestationSignatureDto | null;
  visualReview?: VisualReviewRecordDto | null;
};

export const DEFAULT_POLICY_ID: PolicyId = 'standard_v36';

export const DEFAULT_BLOCKED_PERMISSIONS: KaiwuPermissions = {
  preview: false,
  stagingShare: false,
  productionExport: false,
};

export interface ProjectSummaryDto {
  projectId: string;
  title: string;
  revision: string;
  primaryBranch: EUContractGraph['primaryBranch'];
  activeDomains: DomainId[];
  admission: AdmissionStatus;
  openAssumptions: number;
  updatedAt: string;
  group?: string;
  tier?: ProjectTier;
  sortOrder?: number;
  aliases?: string;
  componentIds?: readonly string[];
  contentDigest?: string;
  format?: ProjectFormat;
  policyId?: PolicyId;
  engineering?: EngineeringVerdict;
  visual?: VisualReviewStatus;
  permissions?: KaiwuPermissions;
  witnessVerifiedOffline?: boolean;
}

export interface HealthDto {
  version: string;
  controlPort: number;
  previewOrigin: string;
  activeDomains: DomainId[];
  registeredRules: number;
  registryCount: number;
  policyIds?: PolicyId[];
  trustRootKeyId?: string;
}

export interface ProjectDetailDto {
  contract: EUContractGraph;
  latestWitness: WitnessV36 | null;
  previewUrl: string;
  witnessVerifiedOffline?: boolean;
  format?: ProjectFormat;
  policyId?: PolicyId;
  eu3Projection?: Eu3Projection | null;
  eu3Report?: EuAssemblyVerificationReport | null;
  assemblyDocument?: EuAssemblyDocument | null;
}

export interface PatchProjectDto {
  contract: EUContractGraph;
  deltaLedger: SparseDeltaLedger;
  previewUrl: string;
  artifactHash: string;
}

export interface VerifyProjectOptions {
  forceRebuild?: boolean;
  policyId?: PolicyId;
}

export interface VerifyProjectDto {
  reactVerification?:
    | { witnessVerifiedOffline: true; sourceHash: string; distHash: string; witness: WitnessV36 }
    | { witnessVerifiedOffline: false; error: { message: string; code: string } }
    | null;
  witness: WitnessV36;
  witnessVerifiedOffline?: boolean;
  observationSummary: {
    executedProbes: string[];
    durationMs: number;
    consoleErrorCount: number;
  };
}

export interface ManageAssumptionsDto {
  assumptions: AssumptionRecord[];
  admission: AdmissionStatus;
  witness: WitnessV36 | null;
  engineering?: EngineeringVerdict;
  visual?: VisualReviewStatus;
  permissions?: KaiwuPermissions;
  witnessVerifiedOffline?: boolean;
  revision?: string;
}

export interface VisualReviewInput {
  expectedRevision: string;
  status: VisualReviewDecision;
  reviewer: string;
  notes?: string;
}

export interface VisualReviewDto {
  contract: EUContractGraph;
  witness: WitnessV36;
  revision: string;
  engineering: EngineeringVerdict;
  visual: VisualReviewStatus;
  permissions: KaiwuPermissions;
  witnessVerifiedOffline: boolean;
}

export interface RegistryListDto {
  components: ComponentManifest[];
  recipes: ArtDirectionRecipe[];
  eu3Baseline?: Eu3BaselineManifestDto[];
  frozenSkins?: FrozenSkinOptionDto[];
}

export interface ExportArtifactDto {
  target: string;
  files: Array<{ path: string; content: string }>;
  artifactHash: string;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly aborted: boolean;

  constructor(code: string, message: string, status: number, aborted = false, readonly details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.aborted = aborted;
  }
}

export interface WorkbenchBootstrapMeta {
  sessionToken: string;
  previewOrigin: string;
}

export function readBootstrapMeta(): WorkbenchBootstrapMeta {
  if (typeof document === 'undefined') {
    return {
      sessionToken: '',
      previewOrigin: `http://127.0.0.1:${DEFAULT_PREVIEW_PORT}`,
    };
  }
  const sessionMeta = document.querySelector('meta[name="kaiwu-session"]');
  const originMeta = document.querySelector('meta[name="kaiwu-preview-origin"]');
  const sessionToken = sessionMeta?.getAttribute('content')?.trim() ?? '';
  const previewOrigin =
    originMeta?.getAttribute('content')?.trim() || `http://127.0.0.1:${DEFAULT_PREVIEW_PORT}`;
  return { sessionToken, previewOrigin };
}

type RequestLane = 'health' | 'projects' | 'projectDetail' | 'registry' | 'patch' | 'verify' | 'assumptions' | 'visualReview' | 'export' | 'studioSnapshot' | 'studioCommand';

export class WorkbenchApiClient {
  private readonly sessionToken: string;
  readonly previewOrigin: string;
  private readonly controllers = new Map<RequestLane, AbortController>();
  private readonly sequences = new Map<RequestLane, number>();

  constructor(meta?: WorkbenchBootstrapMeta) {
    const resolved = meta ?? readBootstrapMeta();
    this.sessionToken = resolved.sessionToken;
    this.previewOrigin = resolved.previewOrigin;
  }

  hasSession(): boolean {
    return this.sessionToken.length > 0;
  }

  abortAll(): void {
    for (const controller of this.controllers.values()) {
      controller.abort();
    }
    this.controllers.clear();
  }

  private nextLaneSignal(lane: RequestLane, abortPrevious: boolean): {
    signal: AbortSignal;
    seq: number;
  } {
    if (abortPrevious) {
      const prev = this.controllers.get(lane);
      if (prev) prev.abort();
    }
    const controller = new AbortController();
    this.controllers.set(lane, controller);
    const seq = (this.sequences.get(lane) ?? 0) + 1;
    this.sequences.set(lane, seq);
    return { signal: controller.signal, seq };
  }

  private isLatest(lane: RequestLane, seq: number): boolean {
    return this.sequences.get(lane) === seq;
  }

  private async requestJson<T>(
    lane: RequestLane,
    path: string,
    init: { method?: 'GET' | 'POST'; body?: unknown; abortPrevious?: boolean; requireSession?: boolean } = {},
  ): Promise<{ data: T; stale: boolean }> {
    const { method = 'GET', body, abortPrevious = true, requireSession = true } = init;
    const { signal, seq } = this.nextLaneSignal(lane, abortPrevious);

    const headers: Record<string, string> = {
      Accept: 'application/json',
    };
    if (requireSession && this.sessionToken) {
      headers[SESSION_HEADER_NAME] = this.sessionToken;
    }
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
    }

    try {
      const response = await fetch(path, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal,
        credentials: 'same-origin',
      });

      const payload = (await response.json()) as ApiResponse<T>;
      const stale = !this.isLatest(lane, seq);

      if (!response.ok || !payload.ok) {
        const errCode = !payload.ok ? payload.error.code : `HTTP_${response.status}`;
        const errMsg = !payload.ok ? payload.error.message : `Request failed with status ${response.status}`;
        throw new ApiClientError(errCode, errMsg, response.status, false, payload.ok ? undefined : payload.error.details);
      }

      return { data: payload.data, stale };
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw error;
      }
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ApiClientError('REQUEST_ABORTED', 'Superseded by a newer request.', 0, true);
      }
      throw new ApiClientError(
        'NETWORK_ERROR',
        error instanceof Error ? error.message : 'Network request failed.',
        0,
        false,
      );
    }
  }

  getHealth(): Promise<{ data: HealthDto; stale: boolean }> {
    return this.requestJson<HealthDto>('health', '/api/v1/health', {
      method: 'GET',
      abortPrevious: false,
      requireSession: false,
    });
  }

  async studioCommand<T>(id: string, body: {projectId: string}): Promise<T> {
    if (!this.hasSession() || id !== body.projectId) throw new ApiClientError('DENIED', '需要有效工作台会话。', 403);
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/.test(id)) throw new ApiClientError('INVALID_WIRE', '请检查工程编号。', 400);
    const reply = await this.requestJson<T>('studioCommand', `/api/v1/studio/projects/${id}/commands`,
      {method:'POST', body, abortPrevious:false});
    if (reply.stale) throw new ApiClientError('REQUEST_ABORTED', '请重读当前修订。', 409, true);
    return reply.data;
  }

  async studioSnapshot(id: string) {
    if (!this.hasSession()) throw new ApiClientError('DENIED', '需要工作台会话。', 401);
    if (!id.trim() || id === '.' || id === '..' || [...id].length > 128 || /[\\/\u0000-\u001f]/.test(id))
      throw new ApiClientError('INVALID_WIRE', '请输入有效的工程编号。', 400);
    const reply = await this.requestJson<v37.GraphicProject | v37.Project>(
      'studioSnapshot', `/api/v1/studio/projects/${encodeURIComponent(id)}/snapshot`,
    );
    if (reply.stale) throw new ApiClientError('REQUEST_ABORTED', '工程已切换。', 0, true);
    const doc = reply.data;
    if (!doc || !('ruleDomain' in doc) || doc.ruleDomain !== 'graphic' ||
        doc.project.identity.projectId !== id || doc.project.branch !== 'GRAPHIC_DESIGN') {
      throw new ApiClientError('NEED_EVIDENCE', '当前记录没有平面工程快照。', 409);
    }
    return doc;
  }

  listProjects(): Promise<{ data: { projects: ProjectSummaryDto[] }; stale: boolean }> {
    return this.requestJson<{ projects: ProjectSummaryDto[] }>('projects', '/api/v1/projects', {
      method: 'GET',
      abortPrevious: true,
    });
  }

  getWholeWork(projectId: string): Promise<{ data: WholeWorkDetail; stale: boolean }> {
    return this.requestJson<WholeWorkDetail>(
      'projectDetail',
      `/api/v1/projects/${encodeURIComponent(projectId)}`,
      { method: 'GET', abortPrevious: true },
    );
  }

  getProject(projectId: string): Promise<{ data: ProjectDetailDto; stale: boolean }> {
    return this.requestJson<ProjectDetailDto>(
      'projectDetail',
      `/api/v1/projects/${encodeURIComponent(projectId)}`,
      { method: 'GET', abortPrevious: true },
    );
  }

  patchProject(projectId: string, change: ChangeInputEU): Promise<{ data: PatchProjectDto; stale: boolean }> {
    return this.requestJson<PatchProjectDto>(
      'patch',
      `/api/v1/projects/${encodeURIComponent(projectId)}/patch`,
      { method: 'POST', body: change, abortPrevious: false },
    );
  }

  verifyProject(
    projectId: string,
    options?: boolean | VerifyProjectOptions,
  ): Promise<{ data: VerifyProjectDto; stale: boolean }> {
    const body: VerifyProjectOptions =
      typeof options === 'boolean'
        ? { forceRebuild: options }
        : {
            forceRebuild: options?.forceRebuild ?? false,
            ...(options?.policyId ? { policyId: options.policyId } : {}),
          };
    return this.requestJson<VerifyProjectDto>(
      'verify',
      `/api/v1/projects/${encodeURIComponent(projectId)}/verify`,
      { method: 'POST', body, abortPrevious: true },
    );
  }

  manageAssumptions(
    projectId: string,
    payload: { action: 'confirm' | 'confirm_all' | 'reset'; assumptionId?: string; expectedRevision: string },
  ): Promise<{ data: ManageAssumptionsDto; stale: boolean }> {
    return this.requestJson<ManageAssumptionsDto>(
      'assumptions',
      `/api/v1/projects/${encodeURIComponent(projectId)}/assumptions`,
      { method: 'POST', body: payload, abortPrevious: false },
    );
  }

  submitVisualReview(projectId: string, body: VisualReviewInput) {
    return this.requestJson<VisualReviewDto>(
      'visualReview', `/api/v1/projects/${encodeURIComponent(projectId)}/visual-review`,
      { method: 'POST', body, abortPrevious: false },
    );
  }

  listRegistry(query: { category?: string; tier?: string; q?: string } = {}): Promise<{
    data: RegistryListDto;
    stale: boolean;
  }> {
    const params = new URLSearchParams();
    if (query.category) params.set('category', query.category);
    if (query.tier) params.set('tier', query.tier);
    if (query.q) params.set('q', query.q);
    const qs = params.toString();
    const url = qs.length > 0 ? `/api/v1/registry?${qs}` : '/api/v1/registry';
    return this.requestJson<RegistryListDto>('registry', url, {
      method: 'GET',
      abortPrevious: true,
    });
  }

  exportArtifact(payload: {
    projectId?: string;
    componentId?: string;
    paramOverrides?: Record<string, ParamValue>;
    target: 'react-source' | 'single-file-html';
  }): Promise<{ data: ExportArtifactDto; stale: boolean }> {
    return this.requestJson<ExportArtifactDto>('export', '/api/v1/registry/export', {
      method: 'POST',
      body: payload,
      abortPrevious: true,
    });
  }
}
