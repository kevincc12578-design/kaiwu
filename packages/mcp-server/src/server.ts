import { execFile, type ExecFileOptions } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KAIWU_VERSION, ScopedProofWitnessSchema } from '@kaiwu/core-contracts';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { StudioReply, JobView, SceneReply, KnowledgeReply, StudioResult, callNativeMcpBridge } from './studio.js';
import {
  EuArchetypesListInputSchema,
  EuAssemblyCompileInputSchema,
  EuAssemblyVerifyInputSchema,
  runEuArchetypesList,
  runEuAssemblyCompile,
  runEuAssemblyVerify,
} from './eu-assembly-tools.js';
import {
  ArtifactExportInputSchema, ArtifactExportResultSchema, AssumptionsManageInputSchema, AssumptionsManageResultSchema,
  ContractLiftInputSchema, ContractLiftResultSchema, ContractPatchInputSchema, ContractPatchResultSchema,
  KaiwuRuntimeError, ProjectInspectInputSchema, ProjectInspectResultSchema, RegistrySearchInputSchema, RegistrySearchResultSchema,
  TemplatesListInputSchema, TemplatesListResultSchema, VerifyRunInputSchema, VerifyRunToolSchema,
  VisualReviewSignoffInputSchema, VisualReviewSignoffResultSchema,
  WitnessVerifyInputSchema, WitnessVerifyResultSchema, WitnessVerifyToolSchema,
  type KaiwuRuntimeDeps,
} from './runtime.js';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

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

function execJsonCommand(
  file: string,
  args: readonly string[],
  options: ExecFileOptions,
  handlers: {
    onError(error: Error & { code?: unknown }, stderr: string): KaiwuRuntimeError;
    onSuccess(parsed: unknown): Record<string, unknown>;
    invalidCode: string;
    invalidMessage: string;
  },
): Promise<Record<string, unknown>> {
  return new Promise((accept, reject) => {
    execFile(file, [...args], { windowsHide: true, ...options }, (error, stdout, stderr) => {
      const errText = String(stderr ?? '');
      if (error) {
        try {
          reject(handlers.onError(error, errText));
        } catch {
          reject(new KaiwuRuntimeError(handlers.invalidCode, handlers.invalidMessage));
        }
        return;
      }
      try {
        accept(handlers.onSuccess(JSON.parse(String(stdout ?? ''))));
      } catch {
        reject(new KaiwuRuntimeError(handlers.invalidCode, handlers.invalidMessage));
      }
    });
  });
}

const packIds = [
  'ark-chronos', 'ark-crow-spire', 'ark-seashell', 'ark-branch-bird',
  'collage-crimson-shrine', 'collage-cobalt-cosmos', 'collage-scarlet-hands', 'collage-twin-landscape',
  'collage-win95-cyber', 'collage-yellow-vinyl', 'collage-duotone-fish', 'collage-guoshi-palace',
  'collage-mono-dove-grid', 'collage-mobius-invert', 'collage-pop-rays', 'live2d-cherry-kiss',
] as const;
const BUILTIN_EDITORIAL_IDS = ['ark-chronos', 'kinetic-collage', 'anime-duality'] as const;
const templateId = z.enum([...packIds, 'kinetic-collage', 'anime-duality']);
const aspects = ['3:4', '16:9', '1:1', '9:16'] as const;
const modes = ['dark', 'vivid', 'inverted'] as const;
const slider = z.number().min(0).max(1).optional();
const localPath = z.string().min(1).optional();
const editorialRoles = ['backdrop', 'bgTypography', 'midSubject', 'fgAccent', 'fgTypography'] as const;
const editorialRole = z.enum(editorialRoles);

const editorialRender = z.object({
  templateId, includePacks: z.boolean().optional(), aspect: z.enum([...aspects, '21:9']).optional(),
  polarity: z.enum(modes).optional(), dualityState: z.enum(['sweet', 'intense']).optional(),
  layerOrder: z.array(editorialRole).length(editorialRoles.length)
    .refine((order) => new Set(order).size === editorialRoles.length, 'INVALID_LAYER_ORDER').optional(),
  hiddenLayers: z.array(editorialRole.exclude(['midSubject'])).optional(),
  primaryTitle: z.string().optional(), secondaryTitle: z.string().optional(),
  backdropDisplay: z.string().optional(), tagline: z.string().optional(), microNote: z.string().optional(),
  stampCode: z.string().optional(), coordLabel: z.string().optional(), footerCode: z.string().optional(),
  autoMatte: z.boolean().optional(), accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  halftoneDensity: slider, glitchIntensity: slider, stickerCount: z.number().int().min(0).max(24).optional(),
  subjectImagePath: localPath, secondarySubjectImagePath: localPath, outDir: localPath,
  interactiveControls: z.boolean().default(true),
}).strict();

function editorialCatalog(filter?: string) {
  const common = [
    'DepthStack', 'HalftoneMatrix', 'GlitchSlice', 'StrokedBackdropType',
    'EditorialSerifLockup', 'LuminousStickerField', 'InvertedPolarityTheme', 'SubjectLockZone',
  ];
  const entries = [
    ['ark-chronos', '时序·流转', '舟式美学', '章章晴子《时序·流转》', 'chronos-wings', ['AstrolabeDial', 'VerticalCalligraphy'],
      ['暗底与天文星盘', '倾斜色块卡片', '透明主体锁区', '飞鸟与星芒装饰', '前景标尺与竖排字']],
    ['kinetic-collage', '失真重构', '故障拼贴', '《构成与概念拼贴》图 4/5/7', 'fracture-bust', ['GlassCardOverlay'],
      ['撞色网点与黑胶底', '后景穿插巨字', '透明主体锁区', '毛玻璃卡与故障饰件', '前景大字与条码']],
    ['anime-duality', '甜蜜的偏执', '二次元双态 KV', '道晨光《CHERRY KISS》', 'duality-sweet', ['DualityStateSwitch'],
      ['暖晕纹理与光环底', '后景描边巨字与暗心', '双态角色锁区', '前景发光果冻心', '衬线主标与手写副标']],
  ] as const;

  const templates = entries.filter(([id]) => !filter || filter === id)
    .map(([id, name, styleFamily, referenceNote, defaultPrimaryAsset, extra, roleLabels]) => {
      const supportsDuality = id === 'anime-duality';
      return {
        id, name, styleFamily, referenceNote, defaultPrimaryAsset, supportsDuality,
        ...(supportsDuality ? { defaultSecondaryAsset: 'duality-obsess' } : {}),
        defaultAspect: supportsDuality ? '16:9' : '3:4', supportedAspects: aspects, supportsPolarity: modes,
        primitives: [...common, ...extra],
        euNodes: [
          { id, level: 'L0', displayName: name, mutable: 'OPEN', layerRole: 'backdrop' },
          ...editorialRoles.map((layerRole, index) => ({
            id: `${id}.${layerRole}`, level: 'L1', displayName: roleLabels[index], layerRole,
            mutable: layerRole === 'midSubject' ? 'LOCKED' : 'OPEN',
          })),
          { id: `${id}.midSubject.artwork`, level: 'L2', displayName: '主体图像', mutable: 'LOCKED', layerRole: 'midSubject' },
        ],
      };
    });
  return { version: '3.7.0', primitiveCatalog: [...common, ...entries.flatMap((entry) => [...entry[5]])], templates };
}

const EDITORIAL_SCHEMAS = {
  kaiwu_style_analyze: z.object({ schemaVersion: z.literal('3.7.2'), sourceSha256: z.string(), synthesis: z.record(z.unknown()) }).passthrough(),
  kaiwu_editorial_list: z.object({ packs: z.array(z.record(z.unknown())) }).passthrough(),
  kaiwu_style_create: z.object({ ok: z.literal(true), writtenFiles: z.record(z.string()), svgSha256: z.string(), htmlSha256: z.string() }).passthrough(),
  kaiwu_editorial_render: z.object({ ok: z.literal(true), spec: z.record(z.unknown()), audit: z.record(z.unknown()), svgSha256: z.string(), htmlSha256: z.string() }).passthrough(),
} as const;

async function nativeEditorial(name: keyof typeof EDITORIAL_SCHEMAS, input: Record<string, unknown>) {
  const exe = process.platform === 'win32' ? 'kaiwu.exe' : 'kaiwu';
  const defaultBin = join(REPO_ROOT, 'cpp/bin', exe);
  const binary = process.env.KAIWU_STUDIO_BIN ?? (isAbsolute(defaultBin) && existsSync(defaultBin) ? defaultBin : undefined);
  const content = await callNativeMcpBridge({
    binary,
    requireExists: true,
    clientName: 'kaiwu-editorial-bridge',
    toolName: name,
    args: input,
    envOverrides: { KAIWU_REPO_ROOT: process.env.KAIWU_REPO_ROOT ?? REPO_ROOT, KAIWU_V37_MCP: '1' },
    missingMessage: 'Set KAIWU_STUDIO_BIN to the absolute path of a native CLI with editorial support.',
  });
  return EDITORIAL_SCHEMAS[name].parse(content);
}

const flowName = z.string().trim().min(1).refine((s) => !s.startsWith('--') && !s.includes('\0'));
const splitOptions = z.object({
  project: flowName.optional(), profile: flowName.optional(), resume: z.boolean().optional(),
  stage: z.enum(['all', 'p1_body', 'p2_face', 'p3_hair', 'p4_eyes']).optional(),
  noRearHair: z.boolean().optional(),
});
const hasSplitOptions = (input: z.infer<typeof splitOptions>) =>
  Boolean(input.noRearHair || input.resume || input.project || input.profile || input.stage);

const motionInput = z.object({
  action: z.enum([
    'inspect', 'render-frames', 'render-video', 'audit-sheet', 'gen-depth', 'wallpaper-dry-run',
    'pet-dry-run', 'auto-generate', 'headrig-generate', 'headrig-audit', 'nb3-split',
  ]),
  mode: z.enum(['all', 'face', 'gaze', 'parallax', 'auto', 'portrait', 'landscape']).optional(),
  prompt: z.string().min(1).optional(), preset: z.enum(['bald-studio', 'silver-frost', 'cherry-vamp']).optional(),
  provider: z.enum(['auto', 'gflow-nano3', 'gflow-nano-pro', 'offline-local']).optional(),
  seed: z.number().int().safe().optional(),
  ...splitOptions.shape,
  hair: z.enum(['bald', 'short-bob', 'twin-side']).optional(), dryRun: z.boolean().optional(),
  runAudit: z.boolean().optional(), skipEyeKit: z.boolean().optional(),
  width: z.number().int().min(128).max(2048).optional(),
  height: z.number().int().min(128).max(2048).optional(),
  clickThrough: z.boolean().optional(),
  projectPath: localPath, imagePath: localPath, outDir: localPath, outPath: localPath,
  times: z.string().min(1).optional(), fps: z.number().int().min(15).max(120).default(60),
  pointerOrbit: z.boolean().default(false), forceWarp: z.boolean().default(false),
}).strict();

const PYTHON_MOTION_SCRIPTS = {
  'auto-generate': 'auto-rig-scene.py',
  'headrig-generate': 'auto-rig-headrig.py',
  'nb3-split': 'nb3-gflow-split.py',
} as const;

async function renderMotion(input: z.infer<typeof motionInput>): Promise<Record<string, unknown>> {
  const { action } = input;
  const required = (key: 'projectPath' | 'imagePath' | 'outDir' | 'outPath') => {
    const val = input[key];
    if (!val?.trim() || val.startsWith('--') || val.includes('\0')) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', `${action} requires ${key}`);
    }
    return val;
  };
  const root = process.env.KAIWU_REPO_ROOT || REPO_ROOT;

  if (action === 'nb3-split') {
    required('imagePath');
    if (input.provider && !['auto', 'gflow-nano3'].includes(input.provider)) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'nb3-split requires gflow-nano3');
    }
  } else if (hasSplitOptions(input)) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Flow split options require nb3-split');
  }

  if (action in PYTHON_MOTION_SCRIPTS) {
    const script = PYTHON_MOTION_SCRIPTS[action as keyof typeof PYTHON_MOTION_SCRIPTS];
    const args = ['-B', join(root, 'scripts/v37/motion', script), '--json', `--out-dir=${required('outDir')}`];
    if (input.imagePath) args.push(`--image=${input.imagePath}`);
    if (input.noRearHair) args.push('--no-rear-hair');
    if (action === 'nb3-split') {
      for (const key of ['project', 'profile', 'stage'] as const) {
        if (input[key] !== undefined) args.push(`--${key}=${input[key]}`);
      }
      if (input.resume) args.push('--resume');
    } else if (input.provider) {
      args.push(`--provider=${input.provider}`);
    }
    for (const key of ['prompt', 'mode', 'seed', 'preset', 'hair'] as const) {
      if (input[key] !== undefined) args.push(`--${key}=${input[key]}`);
    }
    if (input.runAudit) args.push('--run-audit');
    if (input.dryRun) args.push('--dry-run');
    if (input.skipEyeKit) args.push('--skip-eye-kit');

    return execJsonCommand('python', args, { env: { ...process.env, PYTHONUTF8: '1' } }, {
      invalidCode: 'AUTO_RIG_FAILED',
      invalidMessage: 'Invalid auto-rig response',
      onError(_err, stderr) {
        const failure = z.object({ error: z.object({ code: z.string(), message: z.string() }) }).parse(JSON.parse(stderr));
        return new KaiwuRuntimeError(failure.error.code, failure.error.message);
      },
      onSuccess(parsed) {
        const reply = z.object({ ok: z.literal(true) }).passthrough().parse(parsed);
        if (input.dryRun && reply.dryRun !== true) throw new Error('Expected dryRun=true');
        return reply;
      },
    });
  }

  if (action !== 'pet-dry-run' && (input.width !== undefined || input.height !== undefined || input.clickThrough !== undefined)) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Pet host options require pet-dry-run');
  }
  if (input.dryRun && action !== 'wallpaper-dry-run' && action !== 'pet-dry-run') {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'dryRun requires a generation action');
  }
  if (input.mode && ['auto', 'portrait', 'landscape'].includes(input.mode)) {
    throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Scene mode requires auto-generate');
  }

  const key = action === 'gen-depth' ? 'imagePath' : 'projectPath';
  const source = required(key);
  const cliBuilders: Record<Exclude<typeof action, keyof typeof PYTHON_MOTION_SCRIPTS>, () => string[]> = {
    'inspect': () => ['inspect', '--project', source],
    'headrig-audit': () => ['headrig-audit-sheet', '--project', source, '--out', required('outPath')],
    'render-frames': () => ['render-frames', '--project', source, '--out-dir', required('outDir'), '--times', input.times ?? '0'],
    'render-video': () => [
      'render-video', '--project', source, '--out', required('outPath'), '--fps', String(input.fps),
      ...(input.pointerOrbit ? ['--pointer-orbit'] : []),
    ],
    'audit-sheet': () => ['audit-sheet', '--project', source, '--out', required('outPath'), '--mode', input.mode ?? 'all'],
    'gen-depth': () => ['gen-depth', '--image', source, '--out', required('outPath')],
    'wallpaper-dry-run': () => ['wallpaper', '--project', source, '--dry-run'],
    'pet-dry-run': () => [
      'pet', '--project', source, '--dry-run',
      ...(input.width !== undefined ? ['--width', String(input.width)] : []),
      ...(input.height !== undefined ? ['--height', String(input.height)] : []),
      ...(input.clickThrough ? ['--click-through'] : []),
    ],
  };

  const args = cliBuilders[action as Exclude<typeof action, keyof typeof PYTHON_MOTION_SCRIPTS>]();
  if (input.forceWarp && action !== 'gen-depth' && action !== 'wallpaper-dry-run') args.push('--force-warp');

  const binary = [
    process.env.KAIWU_MOTION_BIN,
    join(root, 'native/kaiwu-motion-engine/bin/kaiwu_motion.exe'),
    join(root, 'build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe'),
    join(root, '../build/Kaiwu-Motion-Engine-P1/kaiwu_motion.exe'),
  ].find((p) => p && statSync(p, { throwIfNoEntry: false })?.isFile());

  if (!binary) throw new KaiwuRuntimeError('CPP_ENGINE_NOT_FOUND', 'Set KAIWU_MOTION_BIN to the location of kaiwu_motion.exe.');
  if (!statSync(source, { throwIfNoEntry: false })?.isFile()) {
    throw new KaiwuRuntimeError('INPUT_NOT_FOUND', `Missing ${key}: ${source}`);
  }

  return execJsonCommand(resolve(binary), args, { maxBuffer: 32 * 1024 * 1024 }, {
    invalidCode: 'CPP_ENGINE_FAILED',
    invalidMessage: 'Invalid motion response',
    onError: (err, stderr) => new KaiwuRuntimeError('CPP_ENGINE_FAILED', stderr.trim() || err.message, { exitCode: err.code }),
    onSuccess(parsed) {
      const result = z.object({ ok: z.literal(true) }).passthrough().parse(parsed);
      if (action === 'wallpaper-dry-run' && result.dryRun !== true) throw new Error();
      if (action === 'pet-dry-run' && (result.dryRun !== true || result.mode !== 'pet' || result.windowCreated !== false)) {
        throw new Error();
      }
      return result;
    },
  });
}

const decomposeInput = z.object({
  imagePath: z.string().min(1), outDir: z.string().min(1),
  action: z.enum(['nb3-split']).optional(), provider: z.enum(['gflow-nano3']).optional(),
  ...splitOptions.shape,
  gpu: z.enum(['L4', 'A100', 'T4']).optional(), dryRun: z.boolean().optional(),
  includeDepthMap: z.boolean().default(true), depthOnly: z.boolean().default(false),
  depthProvider: z.enum(['auto', 'gflow-nano-pro', 'colab-depth-anything']).default('auto'),
}).strict();

function decomposeLive2d(input: z.infer<typeof decomposeInput>): Promise<Record<string, unknown>> {
  if (input.action === 'nb3-split' || input.provider === 'gflow-nano3') {
    if (input.depthOnly || input.gpu || input.depthProvider !== 'auto') {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'nb3-split cannot use GPU or depth options');
    }
    const { imagePath, outDir, provider, noRearHair, dryRun, project, profile, resume, stage } = input;
    return renderMotion(motionInput.parse({
      action: 'nb3-split', imagePath, outDir, provider, noRearHair, dryRun, project, profile, resume, stage,
    }));
  }
  if (hasSplitOptions(input)) throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Flow split options require nb3-split');

  const script = join(REPO_ROOT, 'scripts/v37/colab/decompose-seethrough.mjs');
  const args = [
    script, '--json', `--input=${input.imagePath}`, `--out=${input.outDir}`,
    `--gpu=${input.gpu ?? 'L4'}`, `--depth-provider=${input.depthProvider}`,
    input.includeDepthMap ? '--include-depth' : '--no-include-depth',
    ...(input.depthOnly ? ['--depth-only'] : []),
    ...(input.dryRun ? ['--dry-run'] : []),
  ];

  const replySchema = (input.dryRun
    ? z.object({ ok: z.literal(true), plan: z.record(z.unknown()) })
    : input.depthOnly
      ? z.object({ ok: z.literal(true), depthMapPath: z.string() })
      : z.object({ ok: z.literal(true), manifestPath: z.string(), psdPath: z.string(), parts: z.array(z.record(z.unknown())) })
  ).passthrough();

  return execJsonCommand(process.execPath, args, {}, {
    invalidCode: 'DECOMPOSE_FAILED',
    invalidMessage: 'Invalid response from the decomposition CLI.',
    onError(_err, stderr) {
      const issue = z.object({ code: z.string(), message: z.string(), details: z.unknown() }).parse(JSON.parse(stderr).error);
      return new KaiwuRuntimeError(issue.code, issue.message, issue.details);
    },
    onSuccess: (parsed) => replySchema.parse(parsed),
  });
}

export interface CreateKaiwuMcpServerOptions {
  readonly legacy?: boolean;
}

export function createKaiwuMcpServer(
  deps: KaiwuRuntimeDeps,
  options: CreateKaiwuMcpServerOptions = {},
): McpServer {
  const server = new McpServer({ name: 'kaiwu', version: KAIWU_VERSION });
  const studio = deps.studioCommand;

  function register<TIn extends z.ZodTypeAny>(
    name: string,
    meta: {
      description: string;
      inputSchema: TIn;
      outputSchema?: z.ZodTypeAny;
      annotations?: { readOnlyHint?: boolean; openWorldHint?: boolean };
    },
    run: (input: z.infer<TIn>) => Promise<unknown> | unknown,
  ) {
    const callback = (input: z.infer<TIn>) =>
      toolResult(async () => {
        const raw = await run(input);
        return (meta.outputSchema ? meta.outputSchema.parse(raw) : raw) as Record<string, unknown>;
      });
    (server.registerTool as (n: string, m: object, cb: (arg: z.infer<TIn>) => Promise<CallToolResult>) => void)(
      name,
      meta,
      callback,
    );
  }

  async function studioAction(input: Record<string, unknown>, command: Record<string, unknown>, action: string) {
    if (Object.keys(input).length !== 1 || command.action !== action) {
      throw new KaiwuRuntimeError('INVALID_WIRE', 'Mixed or incorrect command.');
    }
    if (!studio) throw new KaiwuRuntimeError('CAPABILITY_GAP', 'Studio is unavailable.');
    return StudioReply.parse(await studio(command));
  }

  register('kaiwu_registry_search', {
    description: 'Search components and recipes. A text query without category or spatial tier also returns original HTML pages in works.',
    inputSchema: RegistrySearchInputSchema, outputSchema: RegistrySearchResultSchema, annotations: { readOnlyHint: true },
  }, (input) => deps.registrySearch(input));

  register('kaiwu_templates_list', {
    description: 'List editable templates and a separate works collection of standalone HTML originals. Use query alone to search both.',
    inputSchema: TemplatesListInputSchema, outputSchema: TemplatesListResultSchema, annotations: { readOnlyHint: true },
  }, (input) => deps.templatesList(input));

  register('kaiwu_project_inspect', {
    description: 'Inspect a project, template or HTML work. Standalone works report a checked preview link and no editable graph or proof.',
    inputSchema: ProjectInspectInputSchema, outputSchema: ProjectInspectResultSchema, annotations: { readOnlyHint: true },
  }, (input) => deps.projectInspect(input));

  register('kaiwu_witness_verify', {
    description: 'Verify the Ed25519 proof offline. Supply bundlePath or inline witness and contract evidence.',
    inputSchema: WitnessVerifyToolSchema, outputSchema: WitnessVerifyResultSchema, annotations: { readOnlyHint: true },
  }, (input) => {
    const validation = WitnessVerifyInputSchema.safeParse(input);
    if (!validation.success) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Witness verification input validation failed.', validation.error.issues);
    }
    return deps.witnessVerify(validation.data);
  });

  register('kaiwu_contract_lift', {
    description: 'Lift a draft EU contract against a source manifest and return coverage and activated rules.',
    inputSchema: ContractLiftInputSchema, outputSchema: ContractLiftResultSchema,
  }, (input) => deps.contractLift(input));

  const legacy = Boolean(options.legacy) || process.env.KAIWU_LEGACY_MCP === '1';
  const full = !legacy && (!!studio || !process.env.KAIWU_RUNTIME_MODULE || process.env.KAIWU_V37_MCP === '1');

  if (full) {
    const request = studio ?? (async () => { throw new KaiwuRuntimeError('CAPABILITY_GAP', 'Studio is unavailable.'); });
    const job = z.object({
      projectId: z.string().min(1), baseRev: z.number().int().nonnegative().safe(),
      requestId: z.string().min(1), payloadRef: z.string().regex(/^[0-9a-f]{64}$/),
    }).strict();

    register('kaiwu_scene_motion_render', {
      description: 'Inspect/render projectPath or gen-depth from imagePath. Frames and generation require outDir. Auto sends scene and HeadRig prompts to gflow nano3. Explicit gflow uploads references. nb3-split uploads authorized imagePath to gflow for four extraction rounds unless dryRun. noRearHair bypasses the gap gate. Video, depth, audit-sheet and headrig-audit need outPath. Wallpaper and pet are dry-run only.',
      inputSchema: motionInput, annotations: { readOnlyHint: false },
    }, renderMotion);

    register('kaiwu_live2d_decompose', {
      description: 'Upload authorized art to paid Colab for PSD/parts and depth, or gflow for depth. L4/A100 stay allocated. action=nb3-split or provider=gflow-nano3 selects four gflow extraction rounds without Colab. noRearHair bypasses the gap gate. Use dryRun for an offline plan.',
      inputSchema: decomposeInput, annotations: { readOnlyHint: false, openWorldHint: true },
    }, decomposeLive2d);

    register('kaiwu_editorial_list', {
      description: 'List editorial templates, locked layers and composition primitives.',
      inputSchema: z.object({ templateId: templateId.optional(), includePacks: z.boolean().optional() }).strict(),
      annotations: { readOnlyHint: true },
    }, (input) =>
      input.includePacks || (input.templateId && !(BUILTIN_EDITORIAL_IDS as readonly string[]).includes(input.templateId))
        ? nativeEditorial('kaiwu_editorial_list', input)
        : editorialCatalog(input.templateId),
    );

    register('kaiwu_editorial_render', {
      description: 'Compile an offline poster with the native CLI. Optionally write HTML, SVG and spec.json to outDir.',
      inputSchema: editorialRender, annotations: { readOnlyHint: false },
    }, (input) => nativeEditorial('kaiwu_editorial_render', input));

    register('kaiwu_style_analyze', {
      description: 'Analyze a local reference PNG offline and return style DNA with three nearest templates.',
      inputSchema: z.object({ imagePath: z.string().min(1) }).strict(), annotations: { readOnlyHint: true },
    }, (input) => nativeEditorial('kaiwu_style_analyze', input));

    register('kaiwu_style_create', {
      description: 'Use either referenceImagePath or styleDna to create doc.json, poster.svg and poster.html offline.',
      inputSchema: z.object({
        referenceImagePath: localPath, styleDna: z.record(z.unknown()).optional(), subjectImagePath: localPath,
        title: z.string().min(1), subtitle: z.string().optional(), backdropWord: z.string().optional(),
        aspect: z.enum([...aspects, '21:9']).optional(), autoMatte: z.boolean().optional(),
        seed: z.number().int().safe().nonnegative().optional(), outDir: z.string().min(1),
      }).strict(),
      annotations: { readOnlyHint: false },
    }, (input) => nativeEditorial('kaiwu_style_create', input));

    for (const [name, action] of [['kaiwu_media_analyze', 'MEDIA_ANALYZE'], ['kaiwu_image_generate', 'IMAGE_GENERATE']] as const) {
      register(name, {
        description: 'Request a reviewed local job. No dispatch or approval.',
        inputSchema: job.extend({ action: z.literal(action).optional() }), outputSchema: StudioReply,
      }, (input) => request({ ...input, action }));
    }

    register('kaiwu_job_inspect', {
      description: 'Read a project job, usage and output hashes.',
      inputSchema: z.object({ projectId: z.string(), jobId: z.string() }).strict(),
      outputSchema: JobView, annotations: { readOnlyHint: true },
    }, (input) => request(input));

    register('kaiwu_eu_archetypes_list', {
      description: 'List the 16 closed EU 3.0 baseline archetypes, density limits (EU_BASELINE_LIMITS), 3 frozen skins catalog, and 5 edge kinds / 7 deterministic edge bindings.',
      inputSchema: EuArchetypesListInputSchema, annotations: { readOnlyHint: true },
    }, (input) => runEuArchetypesList(input));

    register('kaiwu_eu_assembly_verify', {
      description: 'Verify a pure JSON EU 3.0 assembly document (inline document or assemblyPath) using the single-source joint verifier and return exact ⊥_D / ⊥_A / H_cut / H_bind attributions and Eu3Projection summary.',
      inputSchema: EuAssemblyVerifyInputSchema, annotations: { readOnlyHint: true },
    }, runEuAssemblyVerify);

    register('kaiwu_eu_assembly_compile', {
      description: 'Verify and compile an EU 3.0 assembly to standalone React, offline HTML or dual tracks. Invalid input returns EU_ASSEMBLY_REJECTED without writing. Use registerInWorkbench for projectId, revision, contentDigest and checkedWorkbenchPath. Pass expectedBaseRevision and expectedContentDigest from kaiwu_project_inspect when updating. runVerify checks the HTML before publication. With shotsDir it returns verification.bundlePath for offline witness verification.',
      inputSchema: EuAssemblyCompileInputSchema, annotations: { readOnlyHint: false },
    }, (input) => runEuAssemblyCompile(input, { dataDir: deps.dataDir, trustRootDir: deps.trustRootDir }));
  }

  register('kaiwu_contract_patch', {
    description: 'Apply ChangeInputEU or submit {command: Command | {projectId,sceneChange,payloadRef?}} to the native studio service. MCP cannot approve.',
    inputSchema: ContractPatchInputSchema.partial().extend({ command: z.record(z.unknown()).optional() }),
    outputSchema: ContractPatchResultSchema.partial()
      .extend(StudioReply.partial().shape).extend(SceneReply.partial().shape)
      .extend(JobView.partial().shape).extend(KnowledgeReply.partial().shape),
  }, async (input) => {
    if (input.command !== undefined) {
      if (Object.keys(input).length !== 1) throw new KaiwuRuntimeError('INVALID_WIRE', 'Mixed patch formats.');
      if (!deps.studioCommand) throw new KaiwuRuntimeError('CAPABILITY_GAP', 'Studio is unavailable.');
      return StudioResult.parse(await deps.studioCommand(input.command));
    }
    return ContractPatchResultSchema.parse(await deps.contractPatch(ContractPatchInputSchema.parse(input)));
  });

  register('kaiwu_artifact_export', {
    description: 'Export a project or component as React source or offline single-file HTML. Standalone works only support single-file-html.',
    inputSchema: ArtifactExportInputSchema.partial().extend({ command: z.record(z.unknown()).optional() }),
    outputSchema: ArtifactExportResultSchema.partial().extend(StudioReply.partial().shape),
  }, async (input) => {
    if (input.command) return studioAction(input, input.command, 'REQUEST_EXPORT');
    if (!input.projectId && !input.componentId) throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'Provide projectId or componentId');
    return ArtifactExportResultSchema.parse(await deps.artifactExport(ArtifactExportInputSchema.parse(input)));
  });

  register('kaiwu_verify_run', {
    description: 'Run the isolated browser verifier and return a scoped witness. Pass shotsDir to collect five visual review screenshots.',
    inputSchema: VerifyRunToolSchema.extend({ command: z.record(z.unknown()).optional() }),
    outputSchema: ScopedProofWitnessSchema.partial().extend(StudioReply.partial().shape),
  }, async (input) => {
    if (input.command) return studioAction(input, input.command, 'VERIFY');
    return ScopedProofWitnessSchema.parse(await deps.verifyRun(VerifyRunInputSchema.parse(input)));
  });

  register('kaiwu_assumptions_manage', {
    description: 'Confirm or reset assumptions against the expected project revision.',
    inputSchema: AssumptionsManageInputSchema, outputSchema: AssumptionsManageResultSchema,
  }, (input) => {
    if (input.action === 'confirm' && !input.assumptionId) {
      throw new KaiwuRuntimeError('INVALID_ARGUMENT', 'assumptionId is required for action confirm');
    }
    return deps.assumptionsManage(input);
  });

  register('kaiwu_visual_review_signoff', {
    description: 'Sign off or reject a visual review using the latest verified runtime observation.',
    inputSchema: VisualReviewSignoffInputSchema, outputSchema: VisualReviewSignoffResultSchema,
  }, (input) => deps.visualReviewSignoff(input));

  return server;
}

export async function startKaiwuMcpServer(
  deps: KaiwuRuntimeDeps,
  options?: CreateKaiwuMcpServerOptions,
): Promise<McpServer> {
  const server = createKaiwuMcpServer(deps, options);
  await server.connect(new StdioServerTransport());
  return server;
}
