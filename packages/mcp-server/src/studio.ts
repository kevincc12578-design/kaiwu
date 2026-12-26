import { existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { z } from 'zod';
import { KaiwuRuntimeError } from './runtime.js';

const nonnegInt = z.number().int().nonnegative().safe();
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const FORWARDED_ENV_KEYS = ['KAIWU_REPO_ROOT', 'KAIWU_DATA_DIR', 'KAIWU_TRUST_ROOT_DIR', 'TMP', 'TEMP', 'TMPDIR'] as const;
const RemoteErrorReplySchema = z.array(z.object({ text: z.string() }));
const RemoteErrorBodySchema = z.object({ code: z.string(), message: z.string() });

export const StudioReply = z.object({
  requestId: z.string(), revision: nonnegInt,
  status: z.enum(['OK', 'PENDING', 'REJECTED']), code: z.string(), refs: z.array(z.string()),
}).strict();

export const SceneReply = z.object({
  projectId: z.string(), baseRev: nonnegInt, payloadRef: hash,
  staged: z.boolean(), diff: z.array(z.object({
    target: z.string(), field: z.string(), before: z.unknown(), after: z.unknown(),
  }).strict()),
}).strict();

export const JobView = z.object({
  jobId: hash, state: z.string(), outputHashes: z.array(hash),
  usage: z.object({
    reference: z.string(), inputUnits: z.number(), outputUnits: z.number(),
    imageCount: z.number(), charge: z.enum(['UNKNOWN', 'CHARGED', 'NOT_CHARGED']),
  }).strict().nullable(),
}).strict();

export const KnowledgeReply = z.object({
  projectId: z.string(), revision: nonnegInt,
  hits: z.array(z.object({
    citation: z.discriminatedUnion('type', [
      z.object({ type: z.literal('CLAIM'), claimId: z.string(), version: nonnegInt,
        kind: z.enum(['HINT', 'CONDITIONAL', 'REFUTES']), mode: z.enum(['HINT', 'PREMISE']) }).strict(),
      z.object({ type: z.literal('INCIDENT'), issueId: z.string(), eventId: z.string(),
        state: z.enum(['OPEN', 'TRIAGED', 'RESOLVED', 'CLOSED', 'REOPENED']) }).strict(),
    ]),
    reasons: z.array(z.enum(['OBJECT', 'SIMILAR_OBJECT', 'TAG', 'FULL_TEXT'])),
    pending: z.array(z.enum(['FONT', 'CHANNEL', 'MODEL', 'CONDITION', 'EXCEPTION'])),
  }).strict()).max(3),
}).strict();

export const StudioResult = z.union([StudioReply, SceneReply, JobView, KnowledgeReply]);

export async function callNativeMcpBridge(options: {
  readonly binary: string | undefined;
  readonly requireExists?: boolean;
  readonly clientName: string;
  readonly toolName: string;
  readonly args: Record<string, unknown>;
  readonly envOverrides?: Readonly<Record<string, string | undefined>>;
  readonly missingMessage: string;
  readonly failureMessage?: string;
}): Promise<unknown> {
  const { binary, requireExists = false, clientName, toolName, args, envOverrides, missingMessage, failureMessage } = options;
  if (!binary || !isAbsolute(binary) || (requireExists && !existsSync(binary))) {
    throw new KaiwuRuntimeError('CAPABILITY_GAP', missingMessage);
  }
  const env: Record<string, string> = {};
  for (const key of FORWARDED_ENV_KEYS) {
    if (process.env[key]) env[key] = process.env[key]!;
  }
  for (const [key, value] of Object.entries(envOverrides ?? {})) {
    if (value) env[key] = value;
  }

  const client = new Client({ name: clientName, version: '3.7.0' });
  try {
    await client.connect(new StdioClientTransport({ command: binary, args: ['mcp', '--standalone'], env }));
    const reply = await client.callTool({ name: toolName, arguments: args });
    if (reply.isError) {
      const first = RemoteErrorReplySchema.parse(reply.content)[0]!;
      const err = RemoteErrorBodySchema.parse(JSON.parse(first.text).error);
      throw new KaiwuRuntimeError(err.code, err.message);
    }
    return reply.structuredContent;
  } catch (error) {
    if (error instanceof KaiwuRuntimeError) throw error;
    throw new KaiwuRuntimeError('CAPABILITY_GAP', failureMessage ?? missingMessage);
  } finally {
    await client.close();
  }
}

// Never forward the workbench session or interpret MCP arguments as executable paths.
export async function studioCommand(command: Record<string, unknown>, dataDir?: string) {
  const direct = command.jobId !== undefined ? 'kaiwu_job_inspect'
    : command.action === 'MEDIA_ANALYZE' ? 'kaiwu_media_analyze'
    : command.action === 'IMAGE_GENERATE' ? 'kaiwu_image_generate' : undefined;
  const wrapped = command.action === 'VERIFY' ? 'kaiwu_verify_run'
    : command.action === 'REQUEST_EXPORT' ? 'kaiwu_artifact_export' : 'kaiwu_contract_patch';

  const content = await callNativeMcpBridge({
    binary: process.env.KAIWU_STUDIO_BIN,
    clientName: 'kaiwu-studio-bridge',
    toolName: direct ?? wrapped,
    args: direct ? command : { command },
    envOverrides: { KAIWU_DATA_DIR: dataDir },
    missingMessage: 'Configure KAIWU_STUDIO_BIN with the absolute path of the native CLI.',
    failureMessage: 'Native studio command unavailable. Retry with the same request ID.',
  });
  return StudioResult.parse(content);
}
