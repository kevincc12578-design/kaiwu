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
  type ParamValue,
  type ScopedProofWitness,
  type SparseDeltaLedger,
} from '@kaiwu/core-contracts';

export interface ProjectSummaryDto {
  projectId: string;
  title: string;
  revision: string;
  primaryBranch: EUContractGraph['primaryBranch'];
  activeDomains: DomainId[];
  admission: AdmissionStatus;
  openAssumptions: number;
  updatedAt: string;
}

export interface HealthDto {
  version: string;
  controlPort: number;
  previewOrigin: string;
  activeDomains: DomainId[];
  registeredRules: number;
  registryCount: number;
}

export interface ProjectDetailDto {
  contract: EUContractGraph;
  latestWitness: ScopedProofWitness | null;
  previewUrl: string;
}

export interface PatchProjectDto {
  contract: EUContractGraph;
  deltaLedger: SparseDeltaLedger;
  previewUrl: string;
  artifactHash: string;
}

export interface VerifyProjectDto {
  witness: ScopedProofWitness;
  observationSummary: {
    executedProbes: string[];
    durationMs: number;
    consoleErrorCount: number;
  };
}

export interface ManageAssumptionsDto {
  assumptions: AssumptionRecord[];
  admission: AdmissionStatus;
  witness: ScopedProofWitness | null;
}

export interface RegistryListDto {
  components: ComponentManifest[];
  recipes: ArtDirectionRecipe[];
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

  constructor(code: string, message: string, status: number, aborted = false) {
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

type RequestLane = 'projects' | 'projectDetail' | 'registry' | 'patch' | 'verify' | 'assumptions' | 'export';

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
        throw new ApiClientError(errCode, errMsg, response.status, false);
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
    return this.requestJson<HealthDto>('projects', '/api/v1/health', {
      method: 'GET',
      abortPrevious: false,
      requireSession: false,
    });
  }

  listProjects(): Promise<{ data: { projects: ProjectSummaryDto[] }; stale: boolean }> {
    return this.requestJson<{ projects: ProjectSummaryDto[] }>('projects', '/api/v1/projects', {
      method: 'GET',
      abortPrevious: true,
    });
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

  verifyProject(projectId: string, forceRebuild = false): Promise<{ data: VerifyProjectDto; stale: boolean }> {
    return this.requestJson<VerifyProjectDto>(
      'verify',
      `/api/v1/projects/${encodeURIComponent(projectId)}/verify`,
      { method: 'POST', body: { forceRebuild }, abortPrevious: true },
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
