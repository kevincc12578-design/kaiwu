import { createLiveKaiwuRuntimeDeps } from './live-runtime.js';
import {
  ArtifactExportInputSchema, ArtifactExportResultSchema, AssumptionsManageInputSchema, AssumptionsManageResultSchema,
  KaiwuRuntimeError, ProjectInspectInputSchema, ProjectInspectResultSchema, VerifyRunInputSchema,
  VisualReviewSignoffInputSchema, VisualReviewSignoffResultSchema,
} from './runtime.js';
import type { EuAssemblyToolContext } from './eu-assembly-tools.js';

/** Native MCP shares the stored-assembly renderer, verifier and readback with the TS transport. */
export async function runNativeEuProjectTool(name: string, input: unknown, context: EuAssemblyToolContext) {
  const deps = createLiveKaiwuRuntimeDeps(context);
  switch (name) {
    case 'kaiwu_project_inspect':
      return ProjectInspectResultSchema.parse(await deps.projectInspect(ProjectInspectInputSchema.parse(input)));
    case 'kaiwu_artifact_export':
      return ArtifactExportResultSchema.parse(await deps.artifactExport(ArtifactExportInputSchema.parse(input)));
    case 'kaiwu_verify_run':
      return deps.verifyRun(VerifyRunInputSchema.parse(input));
    case 'kaiwu_assumptions_manage':
      return AssumptionsManageResultSchema.parse(await deps.assumptionsManage(AssumptionsManageInputSchema.parse(input)));
    case 'kaiwu_visual_review_signoff':
      return VisualReviewSignoffResultSchema.parse(await deps.visualReviewSignoff(VisualReviewSignoffInputSchema.parse(input)));
    case 'kaiwu_contract_patch':
      throw new KaiwuRuntimeError('EU_ASSEMBLY_SOURCE_REQUIRED', '请修改装配单并使用 kaiwu_eu_assembly_compile 重新登记。');
    default:
      throw new KaiwuRuntimeError('UNKNOWN_TOOL', 'Unknown EU project tool.');
  }
}
