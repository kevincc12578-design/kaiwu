import { KAIWU_VERSION, ScopedProofWitnessSchema } from '@kaiwu/core-contracts';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  ArtifactExportInputSchema, ArtifactExportResultSchema, AssumptionsManageInputSchema, AssumptionsManageResultSchema,
  ContractLiftInputSchema, ContractLiftResultSchema, ContractPatchInputSchema, ContractPatchResultSchema,
  KaiwuRuntimeError, ProjectInspectInputSchema, ProjectInspectResultSchema, RegistrySearchInputSchema, RegistrySearchResultSchema,
  TemplatesListInputSchema, TemplatesListResultSchema, VerifyRunInputSchema, VerifyRunToolSchema,
  VisualReviewSignoffInputSchema, VisualReviewSignoffResultSchema,
  WitnessVerifyInputSchema, WitnessVerifyResultSchema, WitnessVerifyToolSchema,
  type KaiwuRuntimeDeps,
} from './runtime.js';

async function toolResult(read: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    const output = await read();
    return { structuredContent: output, content: [{ type: 'text', text: JSON.stringify(output) }] };
  } catch (error) {
    if (!(error instanceof KaiwuRuntimeError)) throw error;
    const body = { ok: false, error: { code: error.code, message: error.message, details: error.details } };
    return { isError: true, content: [{ type: 'text', text: JSON.stringify(body) }] };
  }
}

export function createKaiwuMcpServer(deps: KaiwuRuntimeDeps): McpServer {
  const server = new McpServer({ name: 'kaiwu', version: KAIWU_VERSION });
  server.registerTool('kaiwu_registry_search', {
    description: 'Search living components and art direction recipes by query, category, or spatial tier.',
    inputSchema: RegistrySearchInputSchema, outputSchema: RegistrySearchResultSchema,
    annotations: { readOnlyHint: true },
  }, (input) => toolResult(async () => RegistrySearchResultSchema.parse(await deps.registrySearch(input))));

  server.registerTool('kaiwu_templates_list', {
    description: 'List built-in templates, with optional format, tier, branch, and text filters.',
    inputSchema: TemplatesListInputSchema, outputSchema: TemplatesListResultSchema,
    annotations: { readOnlyHint: true },
  }, (input) => toolResult(async () => TemplatesListResultSchema.parse(await deps.templatesList(input))));

  server.registerTool('kaiwu_project_inspect', {
    description: 'Inspect the current project or built-in template for semantic health and offline-verified proof.',
    inputSchema: ProjectInspectInputSchema, outputSchema: ProjectInspectResultSchema,
    annotations: { readOnlyHint: true },
  }, (input) => toolResult(async () => ProjectInspectResultSchema.parse(await deps.projectInspect(input))));

  server.registerTool('kaiwu_witness_verify', {
    description: 'Verify the Ed25519 proof offline. Supply bundlePath or inline witness and contract evidence.',
    inputSchema: WitnessVerifyToolSchema, outputSchema: WitnessVerifyResultSchema,
    annotations: { readOnlyHint: true },
  }, (input) => toolResult(async () => {
    const validation = WitnessVerifyInputSchema.safeParse(input);
    if (!validation.success) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Witness verification input validation failed.', validation.error.issues);
    }
    return WitnessVerifyResultSchema.parse(await deps.witnessVerify(validation.data));
  }));

  server.registerTool('kaiwu_contract_lift', {
    description: 'Lift a draft EU contract against a source manifest and return coverage and activated rules.',
    inputSchema: ContractLiftInputSchema, outputSchema: ContractLiftResultSchema,
  }, (input) => toolResult(async () => ContractLiftResultSchema.parse(await deps.contractLift(input))));

  server.registerTool('kaiwu_contract_patch', {
    description: 'Apply a revision-scoped ChangeInputEU and return the sparse delta ledger.',
    inputSchema: ContractPatchInputSchema, outputSchema: ContractPatchResultSchema,
  }, (input) => toolResult(async () => ContractPatchResultSchema.parse(await deps.contractPatch(input))));

  server.registerTool('kaiwu_artifact_export', {
    description: 'Export a project or component as React source or an offline single-file HTML artifact.',
    inputSchema: ArtifactExportInputSchema, outputSchema: ArtifactExportResultSchema,
  }, (input) => toolResult(async () => {
    if (!input.projectId && !input.componentId) throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Provide projectId or componentId');
    return ArtifactExportResultSchema.parse(await deps.artifactExport(input));
  }));

  server.registerTool('kaiwu_verify_run', {
    description: 'Run the isolated browser verifier and return a scoped witness. Pass shotsDir to collect five visual review screenshots.',
    inputSchema: VerifyRunToolSchema, outputSchema: ScopedProofWitnessSchema,
  }, (input) => toolResult(async () => ScopedProofWitnessSchema.parse(await deps.verifyRun(VerifyRunInputSchema.parse(input)))));

  server.registerTool('kaiwu_assumptions_manage', {
    description: 'Confirm or reset assumptions against the expected project revision.',
    inputSchema: AssumptionsManageInputSchema, outputSchema: AssumptionsManageResultSchema,
  }, (input) => toolResult(async () => {
    if (input.action === 'confirm' && !input.assumptionId) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'assumptionId is required for action confirm');
    }
    return AssumptionsManageResultSchema.parse(await deps.assumptionsManage(input));
  }));

  server.registerTool('kaiwu_visual_review_signoff', {
    description: 'Sign off or reject a visual review using the latest verified runtime observation.',
    inputSchema: VisualReviewSignoffInputSchema, outputSchema: VisualReviewSignoffResultSchema,
  }, (input) => toolResult(async () => VisualReviewSignoffResultSchema.parse(await deps.visualReviewSignoff(input))));
  return server;
}

export async function startKaiwuMcpServer(deps: KaiwuRuntimeDeps): Promise<McpServer> {
  const server = createKaiwuMcpServer(deps);
  await server.connect(new StdioServerTransport());
  return server;
}
