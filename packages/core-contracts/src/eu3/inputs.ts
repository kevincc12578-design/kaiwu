import type { GraphicProject } from '../v37/generated.js';

/**
 * 鸭子类型输入契约：
 * `@kaiwu/core-contracts` 严禁反向导入 `@kaiwu/graphic-engine`、`@kaiwu/live2d-runtime` 或 `demos/*`。
 * 下列结构化接口与各领域真实 Schema 100% 赋值兼容，保持单向依赖零违规。
 */

export interface GraphicProjectProjectionOptions {
  readonly layerDisplayNames?: Readonly<Record<string, string>>;
  readonly lockRationales?: Readonly<Record<string, string>>;
  readonly boardLabels?: Readonly<Record<string, string>>;
  readonly incidentRulesByEuId?: Readonly<Record<string, readonly string[]>>;
  readonly variantLinksByBoardId?: Readonly<
    Record<string, { readonly channelSpec?: string; readonly linkState: 'linked' | 'detached' | 'conflict' | 'standalone'; readonly primaryBoardId?: string }>
  >;
}

export type GraphicProjectInput = GraphicProject;

export type EditorialLayerRoleInput =
  | 'backdrop'
  | 'bgTypography'
  | 'midSubject'
  | 'fgAccent'
  | 'fgTypography';

export interface EditorialV1EuNodeInput {
  readonly id: string;
  readonly level: 'L0' | 'L1' | 'L2';
  readonly displayName: string;
  readonly mutable: 'OPEN' | 'LOCKED';
  readonly layerRole: EditorialLayerRoleInput;
}

export interface EditorialV1Input {
  readonly schemaVersion: string;
  readonly templateId: string;
  readonly aspect: string;
  readonly polarity: 'dark' | 'vivid' | 'inverted';
  readonly dualityState: 'sweet' | 'intense';
  readonly palette: Readonly<Record<string, string>>;
  readonly copy: {
    readonly primaryTitle: string;
    readonly secondaryTitle: string;
    readonly backdropDisplay: string;
    readonly tagline: string;
    readonly microNote: string;
    readonly stampCode: string;
    readonly coordLabel?: string;
    readonly footerCode?: string;
  };
  readonly knobs: {
    readonly halftoneDensity: number;
    readonly glitchIntensity: number;
    readonly dialOpacity: number;
    readonly stickerCount: number;
    readonly backdropTypeScale: number;
    readonly subjectScale: number;
    readonly seed: number;
  };
  readonly glassCard?: {
    readonly enabled: boolean;
    readonly label: string;
    readonly title: string;
    readonly subtitle: string;
  };
  readonly subjectPrimaryRef: string;
  readonly subjectSecondaryRef?: string;
  readonly primitives: readonly string[];
  readonly euNodes: readonly EditorialV1EuNodeInput[];
  readonly layerOrder?: readonly EditorialLayerRoleInput[];
  readonly hiddenLayers?: readonly EditorialLayerRoleInput[];
}

export interface EditorialV1ProjectionOptions {
  readonly revision?: string;
  readonly audit?: {
    readonly ok: boolean;
    readonly issues: readonly { readonly code: string; readonly message: string }[];
  };
}

export interface EditorialV2LayerInput {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly euRole: EditorialLayerRoleInput;
  readonly visible: boolean;
  readonly locked: boolean;
  readonly opacity: number;
  readonly blendMode: string;
  readonly transform: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly scaleX: number;
    readonly scaleY: number;
    readonly rotation: number;
  };
  readonly outline?: {
    readonly enabled: boolean;
    readonly color: string;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly strokeWidth: number;
    readonly glowBlur: number;
  };
  readonly parallaxDepth?: number;
  readonly props: Readonly<Record<string, unknown>>;
}

export interface EditorialV2Live2DInput {
  readonly rigId: string;
  readonly durationSec: number;
  readonly fps: number;
  readonly loop: boolean;
  readonly mode: string;
  readonly expressionPreset: string;
  readonly springStiffness: number;
  readonly springDamping: number;
  readonly tracks: readonly unknown[];
  readonly partBindings: Readonly<Record<string, string | undefined>>;
}

export interface EditorialV2StyleDnaInput {
  readonly dnaId: string;
  readonly sourceSha256: string;
}

export interface EditorialV2Input {
  readonly schemaVersion: string;
  readonly docId: string;
  readonly templateId: string;
  readonly family: string;
  readonly title: string;
  readonly aspect: string;
  readonly width: number;
  readonly height: number;
  readonly polarity: 'dark' | 'vivid' | 'inverted';
  readonly palette: Readonly<Record<string, string>>;
  readonly layers: readonly EditorialV2LayerInput[];
  readonly live2d?: EditorialV2Live2DInput;
  readonly sourceStyleDna?: EditorialV2StyleDnaInput;
  readonly assets: Readonly<Record<string, string>>;
}

export interface EditorialV2ProjectionOptions {
  readonly revision?: string;
  readonly lockRationales?: Readonly<Record<string, string>>;
  readonly audit?: {
    readonly ok: boolean;
    readonly issues: readonly { readonly code: string; readonly message: string; readonly layerId?: string }[];
    readonly warnings?: readonly { readonly code: string; readonly message: string; readonly layerId?: string }[];
  };
}

export interface SceneMotionPinInput {
  readonly id: string;
  readonly label: string;
  readonly kind: 'fixed' | 'sway';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly ampX: number;
  readonly ampY: number;
  readonly phaseRad: number;
  readonly cyclesPerLoop: number;
}

export interface SceneMotionInput {
  readonly schemaVersion: string;
  readonly projectId: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly durationSec: number;
  readonly fps: number;
  readonly baseImagePath: string;
  readonly depthMapPath: string;
  readonly depthSource: 'gflow-nano-pro' | 'colab-depth-anything' | 'external-upload' | 'heuristic-auto' | string;
  readonly maskMapPath: string;
  readonly baseImageKey: string;
  readonly depthMapKey: string;
  readonly maskMapKey: string;
  readonly depthParallax: {
    readonly enabled: boolean;
    readonly strength: number;
    readonly mouseFollow: boolean;
    readonly dofEnabled: boolean;
    readonly focusDepth: number;
  };
  readonly localDynamics: {
    readonly windAmplitude: number;
    readonly rippleAmplitude: number;
    readonly breathAmplitude: number;
    readonly glowIntensity: number;
  };
  readonly puppetPins: readonly SceneMotionPinInput[];
  readonly microExpression: {
    readonly enabled: boolean;
    readonly blinkImagePath?: string;
    readonly blinkAssetKey?: string;
    readonly blinkBounds?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
    readonly mouthImagePath?: string;
    readonly mouthAssetKey?: string;
    readonly mouthBounds?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  };
  readonly physics?: {
    readonly stiffness?: number;
    readonly damping?: number;
  };
  readonly eyeKit?: {
    readonly enabled: boolean;
    readonly bounds: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
    readonly depth: number;
    readonly followPointer: boolean;
  };
  readonly atmosphere: {
    readonly particlePreset: string;
    readonly particleCount: number;
    readonly particleColor: string;
    readonly vignette: number;
    readonly exposure: number;
  };
  readonly assets: Readonly<Record<string, string>>;
}

export interface SceneMotionProjectionOptions {
  readonly revision?: string;
  readonly depthVerified?: boolean;
}

export interface HeadRigPackPartInput {
  readonly path?: string;
  readonly dataUri?: string;
  readonly pivot: readonly [number, number];
  readonly zBase: number;
  readonly bbox?: readonly number[];
}

export interface HeadRigInput {
  readonly schemaVersion: string;
  readonly projectId: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly fps: number;
  readonly durationSec: number;
  readonly backgroundHex: string;
  readonly recipe: {
    readonly seed: number;
    readonly presetId: string;
    readonly skinBaseHex: string;
    readonly irisPrimaryHex: string;
    readonly hairHex: string;
    readonly lipHex: string;
  };
  readonly ccsAnchors?: {
    readonly schemaVersion: string;
    readonly ipdPx: number;
    readonly pivotHeadCcs: readonly [number, number, number];
    readonly evidenceStatus: 'VERIFIED' | 'LIMITED' | 'AMBIGUOUS' | 'REJECTED';
    readonly yawMaxSafeDeg: number;
    readonly pitchUpMaxSafeDeg: number;
    readonly pitchDownMaxSafeDeg: number;
  };
  readonly layeredPack?: {
    readonly schemaVersion: string;
    readonly canvasWidth: number;
    readonly canvasHeight: number;
    readonly parts: Readonly<Record<string, HeadRigPackPartInput | undefined>>;
  };
  readonly pendulum: {
    readonly enabled: boolean;
    readonly stiffness: number;
    readonly damping: number;
    readonly maxAngleRad: number;
  };
  readonly sourceProvenance?: {
    readonly mode: string;
    readonly prompt?: string;
    readonly sourceImageSha256?: string;
    readonly generatedAt?: string;
  };
}

export interface HeadRigProjectionOptions {
  readonly revision?: string;
}

export interface LayeredWallpaperLayerInput {
  readonly id: string;
  readonly label: string;
  readonly role:
    | 'background_clean'
    | 'subject_body'
    | 'hair_back'
    | 'hair_left'
    | 'hair_right'
    | 'pendant_left'
    | 'pendant_right'
    | 'foreground_deco';
  readonly zIndex: number;
  readonly imagePath: string;
  readonly assetKey?: string;
  readonly visibleByDefault: boolean;
  readonly bboxPx: readonly [number, number, number, number];
  readonly alphaCoverageRatio: number;
  readonly registrationResidualPx: number;
  readonly anchor: {
    readonly parentLayerId: string | null;
    readonly pivotPx: readonly [number, number];
    readonly tipPx: readonly [number, number];
    readonly inheritParentMotion: number;
  };
  readonly motion: {
    readonly kind: string;
    readonly maxAngleDeg: number;
    readonly stiffness: number;
    readonly damping: number;
    readonly phaseOffsetRad: number;
    readonly segments: number;
    readonly cyclesPerLoop: number;
  };
  readonly holeAudit: {
    readonly evaluated: boolean;
    readonly externalContours: number;
    readonly interiorHoleCount: number;
    readonly interiorHolePixels: number;
    readonly filledHoleRisk: boolean;
    readonly edgeSpillScore: number;
  };
  readonly backingAudit: {
    readonly status: 'VERIFIED_CLEAN' | 'INPAINTED_CLEAN' | 'NEEDS_INPAINT';
    readonly maxAllowedSwingScale: number;
    readonly occlusionCoveragePx: number;
    readonly backingResidualScore: number;
    readonly inpaintTriggered: boolean;
    readonly inpaintColorDeltaMad: number;
  };
}

export interface LayeredWallpaperInput {
  readonly schemaVersion: string;
  readonly projectId: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly durationSec: number;
  readonly fps: number;
  readonly sourceImagePath: string;
  readonly sourceAssetKey?: string;
  readonly layers: readonly LayeredWallpaperLayerInput[];
  readonly isolationRois: readonly {
    readonly id: string;
    readonly label: string;
    readonly kind: string;
    readonly targetLayerId: string;
    readonly rectPx: readonly [number, number, number, number];
  }[];
  readonly provenance: {
    readonly mode: 'live-gflow-nano3' | 'stub-offline' | string;
    readonly gflowVersion: string;
    readonly sourceMode: string;
    readonly sourcePrompt?: string;
    readonly sourceSha256: string;
    readonly warnings: readonly string[];
  };
}

export interface LayeredWallpaperProjectionOptions {
  readonly revision?: string;
}

export interface SwissOverprintInput {
  readonly schemaVersion: string;
  readonly studioMode?: string;
  readonly aiPolish?: {
    readonly aspectId: string;
    readonly frameMargin: number;
    readonly footerCoverHeight: number;
  };
  readonly photoClip?: {
    readonly kind: string;
    readonly inset: number;
    readonly cutStrength: number;
  };
  readonly id: string;
  readonly sourceName: string;
  readonly sampleId?: string;
  readonly topologyId: string;
  readonly palette: {
    readonly primary: string;
    readonly secondary: string;
    readonly accent: string;
    readonly deep: string;
    readonly paper: string;
  };
  readonly crop: {
    readonly scale: number;
    readonly offsetX: number;
    readonly offsetY: number;
    readonly marginTop: number;
    readonly marginRight: number;
    readonly marginBottom: number;
    readonly marginLeft: number;
  };
  readonly shapes: readonly {
    readonly id: string;
    readonly label: string;
    readonly enabled: boolean;
    readonly kind: string;
    readonly layer: 'behind' | 'overprint' | 'paper-cutout' | string;
    readonly inkRole: string;
    readonly customHex?: string;
    readonly blendMode: string;
    readonly opacity: number;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly r: number;
    readonly rotationDeg: number;
  }[];
  readonly boundaryZones: readonly {
    readonly id: string;
    readonly label: string;
    readonly enabled: boolean;
    readonly shape: string;
    readonly x: number;
    readonly y: number;
    readonly w: number;
    readonly h: number;
    readonly effectMode: string;
    readonly targetMode: string;
    readonly strength: number;
  }[];
  readonly lines: readonly {
    readonly id: string;
    readonly label: string;
    readonly enabled: boolean;
    readonly kind: string;
    readonly colorRole: string;
    readonly widthPx: number;
    readonly opacity: number;
    readonly x1: number;
    readonly y1: number;
    readonly x2: number;
    readonly y2: number;
  }[];
  readonly paper: {
    readonly paperPreset: string;
    readonly fiberStrength: number;
    readonly inkGrain: number;
  };
  readonly title: {
    readonly enabled: boolean;
    readonly text: string;
    readonly uppercase: boolean;
    readonly fontFamily: string;
    readonly fontWeight: number;
    readonly fontSizeNorm: number;
    readonly trackingEm: number;
    readonly lineHeight: number;
    readonly align: 'left' | 'center' | 'right';
    readonly x: number;
    readonly y: number;
    readonly colorRole: string;
  };
}

export interface SwissOverprintProjectionOptions {
  readonly revision?: string;
  readonly bridgeState?: 'online' | 'offline' | 'auth-expired' | 'unknown';
  readonly validation?: {
    readonly ok: boolean;
    readonly errors: readonly { readonly code: string; readonly message: string }[];
  };
}

export type ShellLensId = 'web' | 'registry' | 'graphic' | 'editorial' | 'motion' | 'govern';

export interface ShellLensProjectionInput {
  readonly sessionId?: string;
  readonly revision?: string;
  readonly activeLens: ShellLensId;
  readonly theme: 'light' | 'dark';
  readonly activeProjectId?: string | null;
  readonly activeProjectTitle?: string;
  readonly pendingChangesetCount?: number;
  readonly engineeringPassed?: boolean | null;
  readonly visualSignedOff?: boolean | null;
  readonly openApprovalRequired?: boolean;
  readonly activeIncidentCount?: number;
}
