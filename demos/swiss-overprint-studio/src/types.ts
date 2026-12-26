export type TopologyId =
  | 'arch-disc'
  | 'fenestration-step'
  | 'diagonal-fan'
  | 'twin-orb-horizon'
  | 'stepped-waterline'
  | 'axial-medallion';

export type BuiltinSampleId =
  | 'bridge-maples'
  | 'window-cat'
  | 'ginkgo-eaves'
  | 'alpine-steeple';

export type InkRole = 'primary' | 'secondary' | 'accent' | 'deep' | 'paper';

export type ShapeKind =
  | 'circle'
  | 'semicircle'
  | 'rect'
  | 'sector'
  | 'polygon'
  | 'step-corner';

export type ShapeLayer = 'behind' | 'overprint' | 'paper-cutout';

export type OverprintBlendMode = 'multiply' | 'normal' | 'soft-light' | 'screen';

export type BoundaryShapeKind = 'rect' | 'circle' | 'polygon';

export type BoundaryEffectMode =
  | 'paper-knockout'
  | 'duotone-print'
  | 'flat-silhouette';

export type BoundaryTargetMode =
  | 'color'
  | 'dark-silhouette'
  | 'bright-highlight'
  | 'high-chroma';

export type ConstructionLineKind =
  | 'arc'
  | 'vertical'
  | 'horizontal'
  | 'diagonal'
  | 'radial-bundle'
  | 'accent-dot';

export type LineInkColor = 'paper' | 'deep' | 'accent' | 'primary';

export type TitleAlign = 'left' | 'center' | 'right';

export type TitleAnchorPreset =
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'top-left'
  | 'top-right'
  | 'custom';

export interface NormalizedPoint {
  x: number; // 0..1 relative to poster width
  y: number; // 0..1 relative to poster height
}

export interface PosterPalette {
  primary: string;   // Hex #RRGGBB, e.g. "#B63A24"
  secondary: string; // Hex #RRGGBB, e.g. "#2E5E63"
  accent: string;    // Hex #RRGGBB, e.g. "#D59536"
  deep: string;      // Hex #RRGGBB, e.g. "#22201D"
  paper: string;     // Hex #RRGGBB, warm matte paper e.g. "#F3E7D1"
}

export interface CropFrame {
  scale: number;   // 1.0..2.5 cover zoom factor
  offsetX: number; // -0.5..0.5 normalized pan
  offsetY: number; // -0.5..0.5 normalized pan
  marginTop: number;    // 0..0.15 normalized outer paper frame
  marginRight: number;  // 0..0.15
  marginBottom: number; // 0..0.24
  marginLeft: number;   // 0..0.15
}

export interface BackdropKeyConfig {
  enabled: boolean;
  targetHex: string;   // e.g. sky color "#5D8BC2" or auto backdrop hex
  tolerance: number;   // 0.08..0.65 color distance threshold
  minLuminance: number; // 0..1 luminance gate for sky/backdrop protection
  softness: number;    // 0.02..0.25 feather width
  invert: boolean;     // false = shape appears behind foreground on matching backdrop
}

export interface OverprintShape {
  id: string;
  label: string;
  enabled: boolean;
  kind: ShapeKind;
  layer: ShapeLayer;
  inkRole: InkRole;
  customHex?: string;
  blendMode: OverprintBlendMode;
  opacity: number;       // 0..1
  textureBleed: number;  // 0..1 how strongly underlying photo grain/texture shows through
  // Geometry (normalized to poster canvas 0..1; radius relative to poster width)
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  startAngleDeg: number; // used by semicircle / sector
  endAngleDeg: number;   // used by semicircle / sector
  rotationDeg: number;
  points?: NormalizedPoint[]; // used by polygon (min 3 points)
  steps?: number;        // 2..5 used by step-corner
  corner?: 'tl' | 'tr' | 'bl' | 'br'; // used by step-corner
  backdropKey?: BackdropKeyConfig;    // used when layer === 'behind'
}

export interface BoundaryZone {
  id: string;
  label: string;
  enabled: boolean;
  shape: BoundaryShapeKind;
  // Normalized region coordinates
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  points?: NormalizedPoint[];
  effectMode: BoundaryEffectMode;
  targetMode: BoundaryTargetMode;
  targetHex: string;      // used when targetMode === 'color'
  threshold: number;      // 0.05..0.95 sensitivity
  crispness: number;      // 0.1..1.0 edge sharpness (higher = cleaner print edge)
  invert: boolean;
  // Optional colored backdrop fill inside the zone (e.g. solid ink behind paper-knockout branches)
  fillBackdrop: boolean;
  backdropInkRole: InkRole;
  backdropOpacity: number; // 0..1
  duotoneLightRole: InkRole; // usually 'paper' or 'accent'
  duotoneDarkRole: InkRole;  // usually 'deep' or 'primary'
  silhouetteInkRole: InkRole; // 'paper' for knock-out, or any inkRole for flat-silhouette
  strength: number;        // 0..1 blend intensity
}

export interface ConstructionLine {
  id: string;
  label: string;
  enabled: boolean;
  kind: ConstructionLineKind;
  colorRole: LineInkColor;
  widthPx: number;   // at 1000px base width: 0.75..4.0
  opacity: number;   // 0.15..1.0
  dashed: boolean;
  // Coordinates in 0..1 poster space
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  // Arc / dot / radial extras
  r: number;
  startAngleDeg: number;
  endAngleDeg: number;
  rayCount: number;  // 2..6 for radial-bundle
  dotRadius: number; // normalized radius (0.004..0.05) for accent-dot or endpoint
  endDots: boolean;
}

export interface PaperTextureConfig {
  paperPreset: 'warm-cotton' | 'oat-archival' | 'ivory-gallery' | 'sand-litho';
  fiberStrength: number; // 0..1 (default 0.42)
  inkGrain: number;      // 0..1 (default 0.28)
  photoFilmTone: number; // 0..1 subtle natural contrast/warmth without muddy filter (default 0.25)
  edgeCrispness: number; // 0..1 (default 0.85)
}

export interface TitleSpec {
  enabled: boolean;
  text: string;          // 1-2 lines separated by '\n', uppercase by default
  uppercase: boolean;
  fontFamily: 'Space Grotesk' | 'Inter';
  fontWeight: number;    // 300 | 400 | 500 | 600 | 700
  fontSizeNorm: number;  // 0.032..0.095 relative to poster width
  trackingEm: number;    // 0.02..0.32
  lineHeight: number;    // 0.92..1.35
  align: TitleAlign;
  anchorPreset: TitleAnchorPreset;
  x: number;             // 0..1 anchor X
  y: number;             // 0..1 baseline Y of first line
  colorRole: InkRole;
  ruleStyle: 'none' | 'flank-lines' | 'underline' | 'accent-block';
  ruleInkRole: InkRole;
}

export type StudioMode = 'ai-studio' | 'local-collage';

export type PosterAspectId = '2:3' | '3:4';

export type GflowModelId = 'nano3' | 'nano2' | 'nano2-lite' | 'nano-pro';

export type GflowAspectId = '2:3' | '3:4' | '9:16' | '1:1' | '4:3';

export type GflowThinkingLevel = 'low' | 'medium' | 'high';

export type GflowSvgAspectId = 'auto' | '2:3' | '3:4' | '9:16' | '1:1' | '4:3' | '16:9';

export interface SvgTextNodeInfo {
  index: number;
  text: string;
  layerId?: string | null;
}

export interface SvgRasterLayerInfo {
  name: string;
  mimeType: string;
  bytes: number;
}

export interface GeneratedSvgPayload {
  svgText: string;
  sanitized: boolean;
  strippedCount: number;
  warningCode?: 'SVG_XSS_STRIPPED' | null;
  textNodes: SvgTextNodeInfo[];
  rasterLayers?: SvgRasterLayerInfo[];
  bytes: number;
}

export type PhotoClipKind =
  | 'none'
  | 'arch-portal'
  | 'twin-disc'
  | 'diagonal-split'
  | 'step-frame'
  | 'medallion-oval';

export interface PhotoClipConfig {
  kind: PhotoClipKind;
  inset: number;      // 0.02..0.14 normalized outer warm-paper margin
  cutStrength: number; // 0.1..1.0 how bold the geometric cutout on the warm paper is
  flipX: boolean;
}

export interface AiPolishConfig {
  aspectId: PosterAspectId;       // '2:3' (2000x3000) | '3:4' (1800x2400)
  frameMargin: number;            // 0..0.09 extra warm-paper museum mat around AI artwork
  footerCoverHeight: number;      // 0..0.20 warm-paper bottom strip to cleanly replace AI bottom text
  titleOverlayEnabled: boolean;   // false by default when AI artwork already has crisp title
  hairlinesOverlayEnabled: boolean; // optional subtle Swiss hairlines over AI artwork
  extraPaperGrain: number;        // 0..0.6 subtle archival paper finish over AI artwork
}

export interface AiGenerationSettings {
  model: GflowModelId;
  aspect: GflowAspectId;
  thinkingLevel: GflowThinkingLevel;
  count: 1 | 2;
  noEmbeddedText: boolean;   // true = ask AI for clean poster without typography so user sets exact title locally
  customNotes: string;       // optional extra user guidance (e.g. "keep cat face clear, turn branch into paper cutout")
  customTitleHint: string;   // optional English title hint sent into prompt
  projectId: string | null;
}

export interface BridgeStatusResponse {
  ok: boolean;
  available: boolean;
  authenticated: boolean;
  profile: string | null;
  email: string | null;
  credits: number | null;
  defaultProjectId: string | null;
  projects: Array<{ projectId: string; title: string; imageCount: number }>;
  errorCode: string | null;
  message: string;
  remediation: string | null;
}

export interface PosterDocument {
  schemaVersion: '1.0.0' | '2.0.0';
  studioMode?: StudioMode;
  aiPolish?: AiPolishConfig;
  photoClip?: PhotoClipConfig;
  id: string;
  sourceName: string;
  sampleId?: BuiltinSampleId;
  topologyId: TopologyId;
  palette: PosterPalette;
  crop: CropFrame;
  shapes: OverprintShape[];
  boundaryZones: BoundaryZone[];
  lines: ConstructionLine[];
  paper: PaperTextureConfig;
  title: TitleSpec;
}

export interface ImageAnalysisResult {
  width: number;
  height: number;
  palette: PosterPalette;
  dominantAngleDeg: number;      // 0..180 dominant edge orientation
  focalPoint: NormalizedPoint;   // salient subject center
  quietCorner: TitleAnchorPreset; // lowest edge-density zone for title/paper space
  skyBackdropHex: string;        // top-band dominant backdrop color
  skyCoverage: number;           // 0..1 ratio of uniform bright top pixels
  recommendedTopology: TopologyId;
  suggestedBoundaryTargetHex: string;
  suggestedBoundaryAnchor: NormalizedPoint;
}

export interface BuiltinSample {
  id: BuiltinSampleId;
  nameZh: string;
  titleEn: string;
  subtitleZh: string;
  assetKey: string;
  aiAssetKey: string;
  defaultTopology: TopologyId;
  recommendedPromptHint: string;
}

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'advisory';
  path: string;
  message: string;
}

export interface ValidationResult {
  ok: boolean;
  errors: ValidationIssue[];
  advisories: ValidationIssue[];
}

export type DraggableTarget =
  | { kind: 'shape'; id: string }
  | { kind: 'boundary'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'title' };

export const PAPER_PRESETS: Record<PaperTextureConfig['paperPreset'], { labelZh: string; hex: string }> = {
  'warm-cotton': { labelZh: '暖白棉纸', hex: '#F3E7D1' },
  'oat-archival': { labelZh: '燕麦版画纸', hex: '#EDE0C8' },
  'ivory-gallery': { labelZh: '象牙展厅纸', hex: '#F7F1E5' },
  'sand-litho': { labelZh: '沙色石印纸', hex: '#E8DAC2' },
};

export const POSTER_ASPECT = 2 / 3;
export const SCHEMA_VERSION = '2.0.0' as const;

export const DEFAULT_AI_POLISH: AiPolishConfig = {
  aspectId: '2:3', frameMargin: 0, footerCoverHeight: 0, titleOverlayEnabled: false,
  hairlinesOverlayEnabled: false, extraPaperGrain: 0.12
}
export const DEFAULT_AI_SETTINGS: AiGenerationSettings = {
  model: 'nano3', aspect: '2:3', thinkingLevel: 'medium', count: 1, noEmbeddedText: false,
  customNotes: '', customTitleHint: '', projectId: null
}
export const DEFAULT_PHOTO_CLIP: PhotoClipConfig = {
  kind: 'arch-portal', inset: 0.045, cutStrength: 0.55, flipX: false
}

export function getExportDimensions(aspectId: PosterAspectId): { width: number; height: number } {
  return aspectId === '3:4' ? { width: 1800, height: 2400 } : { width: 2000, height: 3000 }
}

export function isValidHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)
}

export function resolveInkColor(palette: PosterPalette, role: InkRole, customHex?: string): string {
  return isValidHex(customHex) ? customHex : palette[role]
}

export function clonePosterDocument(doc: PosterDocument): PosterDocument {
  return structuredClone(doc)
}

type Row = Record<string, unknown>
type Rule = (value: unknown) => boolean
const row = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const range = (min = 0, max = 1): Rule =>
  v => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const one = (...options: unknown[]): Rule => v => options.includes(v)
const flag: Rule = v => typeof v === 'boolean'
const label: Rule = v => typeof v === 'string' && !!v.trim()
const angle: Rule = v => Number.isFinite(v)
const inks = ['primary','secondary','accent','deep','paper']
const ink = one(...inks)
const unit = range()
const xy = { x: unit, y: unit }
const layer = { id: label, label, enabled: flag }
const geometry = { ...layer, ...xy, w: unit, h: unit, r: unit }

export function validatePosterDocument(input: unknown): ValidationResult {
  const errors: ValidationIssue[] = [], advisories: ValidationIssue[] = []
  function fail(path: string, code = 'INVALID_FIELD') {
    errors.push({ code, severity: 'error', path, message: path + ' 缺失、格式错误或超出允许范围' })
  }
  function check(value: unknown, path: string, rules: Record<string, Rule>): value is Row {
    if (!row(value)) { fail(path || '$'); return false }
    for (const [key, rule] of Object.entries(rules)) {
      if (!rule(value[key])) fail(path ? path + '.' + key : key, rule === isValidHex ? 'INVALID_HEX' : 'INVALID_FIELD')
    }
    return true
  }
  function list(value: unknown, path: string, visit: (item: Row, path: string) => void) {
    if (!Array.isArray(value)) return fail(path)
    const ids = new Set()
    for (const [i,item] of value.entries()) {
      const p = path + '[' + i + ']'
      if (!row(item)) { fail(p); continue }
      if (ids.has(item.id)) fail(p + '.id', 'DUPLICATE_ID')
      ids.add(item.id)
      visit(item,p)
    }
  }
  function points(item: Row, p: string, kind: unknown) {
    if (kind !== 'polygon' && item.points === undefined) return
    if (!Array.isArray(item.points) || item.points.length < 3) return fail(p + '.points')
    for (const [i,point] of item.points.entries()) check(point,p + '.points[' + i + ']',xy)
  }
  if (!check(input,'',{
    schemaVersion: one('1.0.0',SCHEMA_VERSION), id: label, sourceName: label,
    studioMode: one(undefined,'ai-studio','local-collage'),
    sampleId: one(undefined,'bridge-maples','window-cat','ginkgo-eaves','alpine-steeple'),
    topologyId: one('arch-disc','fenestration-step','diagonal-fan','twin-orb-horizon','stepped-waterline','axial-medallion')
  })) return { ok:false, errors, advisories }
  if (input.aiPolish !== undefined) check(input.aiPolish,'aiPolish',{
    aspectId: one('2:3','3:4'), frameMargin: range(0,.15), footerCoverHeight: range(0,.28),
    titleOverlayEnabled: flag, hairlinesOverlayEnabled: flag, extraPaperGrain: range(0,.6)
  })
  if (input.photoClip !== undefined) check(input.photoClip,'photoClip',{
    kind: one('none','arch-portal','twin-disc','diagonal-split','step-frame','medallion-oval'),
    inset: range(.02,.14), cutStrength: range(.1,1), flipX: flag
  })
  check(input.palette,'palette',Object.fromEntries(inks.map(k => [k,isValidHex])))
  check(input.crop,'crop',{
    scale: range(.5,4), offsetX: range(-.5,.5), offsetY: range(-.5,.5),
    marginTop: range(0,.15), marginLeft: range(0,.15), marginRight: range(0,.15), marginBottom: range(0,.24)
  })
  check(input.paper,'paper',{
    paperPreset: one(...Object.keys(PAPER_PRESETS)), fiberStrength: unit, inkGrain: unit, photoFilmTone: unit, edgeCrispness: unit
  })
  check(input.title,'title',{
    ...xy, enabled: flag, uppercase: flag, text: v => typeof v === 'string' && v.split('\n').length <= 2,
    fontFamily: one('Space Grotesk','Inter'), fontWeight: one(300,400,500,600,700), fontSizeNorm: range(.032,.095),
    trackingEm: range(.02,.32), lineHeight: range(.92,1.35), align: one('left','center','right'),
    anchorPreset: one('bottom-left','bottom-right','bottom-center','top-left','top-right','custom'),
    colorRole: ink, ruleInkRole: ink, ruleStyle: one('none','flank-lines','underline','accent-block')
  })
  list(input.shapes,'shapes',(s,p) => {
    check(s,p,{ ...geometry, kind: one('circle','semicircle','rect','sector','polygon','step-corner'),
      layer: one('behind','overprint','paper-cutout'), inkRole: ink,
      blendMode: one('multiply','normal','soft-light','screen'), opacity: unit, textureBleed: unit,
      startAngleDeg: angle, endAngleDeg: angle, rotationDeg: angle,
      steps: one(undefined,2,3,4,5), corner: one(undefined,'tl','tr','bl','br') })
    if (s.customHex !== undefined && !isValidHex(s.customHex)) fail(p + '.customHex','INVALID_HEX')
    if (s.backdropKey !== undefined) check(s.backdropKey,p + '.backdropKey',{
      enabled: flag, targetHex: isValidHex, tolerance: range(.08,.65), minLuminance: unit, softness: range(.02,.25), invert: flag
    })
    points(s,p,s.kind)
  })
  list(input.boundaryZones,'boundaryZones',(z,p) => {
    check(z,p,{ ...geometry, shape: one('rect','circle','polygon'),
      effectMode: one('paper-knockout','duotone-print','flat-silhouette'),
      targetMode: one('color','dark-silhouette','bright-highlight','high-chroma'),
      targetHex: isValidHex, threshold: range(.05,.95), crispness: range(.1,1), invert: flag,
      fillBackdrop: flag, backdropInkRole: ink, backdropOpacity: unit, duotoneLightRole: ink,
      duotoneDarkRole: ink, silhouetteInkRole: ink, strength: unit })
    points(z,p,z.shape)
  })
  list(input.lines,'lines',(l,p) => {
    check(l,p,{ ...layer, kind: one('arc','vertical','horizontal','diagonal','radial-bundle','accent-dot'),
      colorRole: one('paper','deep','accent','primary'), widthPx: range(.75,4), opacity: range(.15,1), dashed: flag,
      x1: unit, y1: unit, x2: unit, y2: unit, r: unit, startAngleDeg: angle, endAngleDeg: angle,
      rayCount: one(2,3,4,5,6), dotRadius: range(.004,.05), endDots: flag })
  })
  if (row(input.title) && typeof input.title.text === 'string' && [...input.title.text].length > 26)
    advisories.push({ severity:'advisory', path:'title.text', code:'LONG_TITLE', message:'标题超过 26 字，建议精简或分行' })
  if (Array.isArray(input.shapes) && !input.shapes.some(s => row(s) && s.enabled))
    advisories.push({ severity:'advisory', path:'shapes', code:'NO_ACTIVE_SHAPES', message:'尚未启用色块' })
  return { ok: !errors.length, errors, advisories }
}
