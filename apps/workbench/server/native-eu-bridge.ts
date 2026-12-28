import { isKaiwuFrozenSkinId } from '@kaiwu/core-contracts';
import { createRealWorkbenchBackend, type RealWorkbenchBackendOptions } from './real-backend.js';
import { formatProjectDetailResponse } from './eu-assembly-routes.js';
import { BLOCKED_PERMISSIONS, type VerifyProjectOptions, type VisualReviewRequest } from './runtime-bridge.js';
import { isValidProjectId, WorkbenchHttpError } from './security.js';

type Backend = ReturnType<typeof createRealWorkbenchBackend>;

// Only the native control server calls this adapter, after session, origin and
// request schema checks. Never expose a free-form dispatch key to a client.
interface WorkbenchRequest {
  projectId: string;
  controlOrigin: string;
  previewOrigin: string;
  mode?: string;
  skin?: string;
  body: Record<string, unknown>;
}

export async function runNativeEuWorkbench(
  action: string, input: WorkbenchRequest, context: RealWorkbenchBackendOptions,
) {
  const { projectId, controlOrigin, previewOrigin, mode, skin, body } = input;
  const backend = createRealWorkbenchBackend({ ...context, controlOrigin });
  if (action === 'workbench:list') return backend.listEuProjects();
  if (!isValidProjectId(projectId)) throw new WorkbenchHttpError(400, 'INVALID_PROJECT_ID', '工程编号无效。');
  switch (action) {
    case 'workbench:detail': {
      const result = await backend.getProject(projectId);
      if (result?.format !== 'eu3-assembly') throw new WorkbenchHttpError(404, 'PROJECT_NOT_FOUND', '找不到有效的装配单。');
      return formatProjectDetailResponse(result, previewOrigin);
    }
    case 'workbench:preview': {
      const rendered = await backend.renderPreviewHtml(projectId, {
        controlOrigin, mode: mode === 'light' || mode === 'dark' ? mode : undefined,
        skin: isKaiwuFrozenSkinId(skin) ? skin : undefined,
      });
      if (!rendered) throw new WorkbenchHttpError(404, 'PREVIEW_NOT_FOUND', '找不到装配预览。');
      return rendered;
    }
    case 'workbench:verify': {
      const result = await backend.verifyProject(projectId, body as VerifyProjectOptions);
      return {
        witness: result.witness, witnessVerifiedOffline: result.witnessVerifiedOffline ?? false,
        observationSummary: {
          executedProbes: result.witness.ruleResults.filter(r => ['PASS', 'FAIL'].includes(r.verdict)).map(r => r.ruleId),
          durationMs: result.durationMs, consoleErrorCount: result.consoleErrorCount ?? 0,
        },
      };
    }
    case 'workbench:export':
      return backend.exportArtifact({ ...body, projectId } as Parameters<Backend['exportArtifact']>[0]);
    case 'workbench:assumptions': {
      const result = await backend.manageAssumptions({ ...body, projectId } as Parameters<Backend['manageAssumptions']>[0]);
      return {
        revision: result.contract.revision, assumptions: result.contract.assumptions,
        witness: result.witness, witnessVerifiedOffline: result.witnessVerifiedOffline ?? false,
        admission: result.witness?.admission ?? 'BLOCKED', engineering: result.witness?.engineering ?? 'UNKNOWN',
        visual: result.witness?.visual ?? 'PENDING', permissions: result.witness?.permissions ?? BLOCKED_PERMISSIONS,
      };
    }
    case 'workbench:review': {
      const result = await backend.submitVisualReview(projectId, body as unknown as VisualReviewRequest);
      const { snapshotRevision: revision, engineering, visual } = result.witness;
      return { ...result, revision, engineering, visual };
    }
    default:
      throw new WorkbenchHttpError(400, 'INVALID_ARGUMENT', '未知工作台操作。');
  }
}
