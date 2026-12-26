import { EDITORIAL_DIMENSIONS, polarities, roles } from './schema.js';
import { auditEditorialAssetAlpha } from './matting.js';

export const DOC_BLEND_MODES = [
  'normal', 'difference', 'multiply', 'screen',
  'overlay', 'exclusion', 'color-dodge',
] as const;
export type BlendMode = typeof DOC_BLEND_MODES[number];

export type TemplateFamily = 'ark' | 'collage' | 'live2d';

export const DOC_TEMPLATE_IDS = [
  'ark-chronos', 'ark-crow-spire', 'ark-seashell', 'ark-branch-bird',
  'collage-crimson-shrine', 'collage-cobalt-cosmos', 'collage-scarlet-hands', 'collage-twin-landscape',
  'collage-win95-cyber', 'collage-yellow-vinyl', 'collage-duotone-fish', 'collage-guoshi-palace',
  'collage-mono-dove-grid', 'collage-mobius-invert', 'collage-pop-rays', 'live2d-cherry-kiss',
] as const;
export type EditorialPackTemplateId = typeof DOC_TEMPLATE_IDS[number];

export const DOC_LAYER_KINDS = [
  'backdrop-gradient', 'split-plane', 'grid-mesh', 'halftone-field',
  'astrolabe-dial', 'mountain-silhouette', 'subject-image', 'text-block',
  'vertical-calligraphy', 'path-ring-text', 'clipped-text-silhouette', 'stroked-display-type',
  'orbit-stars', 'particle-flock', 'glass-player-card', 'win95-cascade',
  'vinyl-disc', 'glitch-bands', 'wave-landscape', 'mobius-ribbon',
  'pop-rays', 'palace-wave-motif', 'accent-plate', 'live2d-character',
] as const;
export type LayerKind = typeof DOC_LAYER_KINDS[number];

export interface LayerTransform {
  x: number;        // 相对画布归一化中心坐标 0..1（允许 -0.5..1.5 出血）
  y: number;        // 相对画布归一化中心坐标 0..1（允许 -0.5..1.5 出血）
  width: number;    // 相对画布宽比例 0.02..2.0
  height: number;   // 相对画布高比例 0.02..2.0
  scaleX: number;   // 0.1..4.0，默认 1
  scaleY: number;   // 0.1..4.0，默认 1
  rotation: number; // 角度 -360..360，默认 0
}

export interface LayerOutlineEffect {
  enabled: boolean;
  color: string;       // Hex，如克莱因蓝 "#0B28FF" 或纯白 "#FFFFFF"
  offsetX: number;     // px 偏移，-40..40
  offsetY: number;     // px 偏移，-40..40
  strokeWidth: number; // px 描边/外扩宽度，0..32
  glowBlur: number;    // px 辉光模糊，0..48
}

export interface EditorialLayerNodeV2 {
  id: string;                // 唯一稳定 ID，如 "layer_dial_diff"
  name: string;              // 面向人类设计师的中文图层名，如 "差值罗马怀表"
  kind: LayerKind;
  euRole: 'backdrop' | 'bgTypography' | 'midSubject' | 'fgAccent' | 'fgTypography';
  visible: boolean;          // 默认 true
  locked: boolean;           // 主体锁区默认 true（支持显式解锁移动/换图，不可被批量清除）
  opacity: number;           // 0..1
  blendMode: BlendMode;      // 支持 difference / screen / multiply 等真实 SVG mix-blend-mode
  transform: LayerTransform;
  outline?: LayerOutlineEffect;
  parallaxDepth?: number;    // -1..1（Live2D / 鼠标 3D 视差深度，0 为静止）
  /** 各 LayerKind 专属强类型参数（禁止使用任意未校验脚本字符串） */
  props: Record<string, string | number | boolean | string[]>;
}

export interface EditorialLayerDocV2 {
  schemaVersion: '3.7.2';
  docId: string;
  templateId: EditorialPackTemplateId | 'custom-style-created';
  family: TemplateFamily;
  title: string;
  aspect: '3:4' | '16:9' | '1:1' | '9:16' | '21:9';
  width: number;
  height: number;
  polarity: 'dark' | 'vivid' | 'inverted';
  palette: {
    backdrop: string;
    backdropAlt: string;
    accent: string;
    accentSecondary: string;
    ink: string;
    inkMuted: string;
    stroke: string;
  };
  /** 严格按绘制顺序从底到顶排列（UI 图层面板逆序显示：顶→底） */
  layers: EditorialLayerNodeV2[];
  /** 可选：Live2D 实时动效配置（仅 family === 'live2d' 或用户开启微动时激活） */
  live2d?: Live2DRigSpecV1;
  /** 可选：若由“风格 DNA 识别再创造”生成，保留溯源指纹 */
  sourceStyleDna?: StyleDnaProfileV1;
  /** 资产表：assetKey -> 离线 data:image/...（支持原图与去背后图双存） */
  assets: Record<string, string>;
}

// Structural wire types from SPEC_00 sections 3.2 and 3.3 avoid runtime package dependencies.
export interface Live2DParamState {
  ParamBreath: number;       // 0..1 胸腹呼吸起伏
  ParamAngleX: number;       // -30..30 头部左右微偏
  ParamAngleY: number;       // -30..30 头部上下仰俯
  ParamAngleZ: number;       // -30..30 歪头摆角
  ParamEyeLOpen: number;     // 0..1 左眼开合（0 甜美闭眼 ↔ 1 心瞳睁眼）
  ParamEyeROpen: number;     // 0..1 右眼开合
  ParamMouthOpenY: number;   // 0..1 嘴部微张露虎牙 ↔ 抿笑
  ParamHairSway: number;     // -1..1 发丝物理惯性摆动（由二阶弹簧求解器驱动）
  ParamTearShimmer: number;  // 0..1 泪滴微颤与反光脉动
  ParamHeartGlow: number;    // 0..1 手势中心与前景果冻心呼吸发光强度
  ParamHandPulse: number;    // 0..1 双手比心微幅起伏
  ParamParallaxX: number;    // -1..1 鼠标/镜头水平视差
  ParamParallaxY: number;    // -1..1 鼠标/镜头垂直视差
}

export interface Live2DKeyframeTrack {
  param: keyof Live2DParamState;
  keyframes: Array<{ timeSec: number; value: number; easing: 'linear' | 'easeInOutSine' | 'spring' }>;
}

export interface Live2DRigSpecV1 {
  rigId: string;
  durationSec: number;        // 默认 7.125（精确对标原 Live2D 视频周期）
  fps: number;                // 默认 60（导出 WebM/序列帧可选 30/60）
  loop: boolean;              // 默认 true
  mouseTracking: boolean;     // 默认 true（离线 HTML 双击即响应鼠标 3D 视差与视线跟随）
  mode: 'procedural-layered' | 'cubism-model3'; // 支持程序化分层骨骼或本地授权 Cubism .model3.json
  expressionPreset: 'sweet-obsession-loop' | 'sweet-close' | 'intense-stare' | 'gentle-breathe';
  springStiffness: number;    // 发丝与心形二阶弹簧刚度，默认 140
  springDamping: number;      // 二阶弹簧阻尼，默认 14
  springMass?: number;
  tracks: Live2DKeyframeTrack[];
  /** 分层部位绑定映射（将原图或分件图绑定至头部/头发/眼睛/嘴部/双手/前后景心形动画节点） */
  partBindings: {
    headLayerId: string;
    eyesOverlayLayerId?: string;
    mouthOverlayLayerId?: string;
    handsLayerId?: string;
    hairLeftLayerId?: string;
    hairRightLayerId?: string;
    backHeartsLayerId?: string;
    frontHeartsLayerId?: string;
  };
}

export type CompositionSkeleton =
  | 'central-symmetrical'   // 对称中轴（时序流转 / 满月 / 双生胎）
  | 'diagonal-split'        // 斜切二分（明黄撞色 / 枯枝对角）
  | 'band-collage'          // 多联横幅分栏（四联星轨 / 莫比乌斯 / 鱼头双联）
  | 'radial-burst'          // 放射爆炸射线（波普克莱因蓝 / 放射满月）
  | 'framed-editorial'      // 画框留白构成（鸦守孤堡 / 拾贝）
  | 'depth-character-kv';   // 角色景深穿插 KV（甜蜜偏执 Live2D）

export interface StyleDnaProfileV1 {
  schemaVersion: '3.7.2';
  dnaId: string;
  sourceSha256: string;
  sourceDimensions: { width: number; height: number; aspectHint: '3:4' | '16:9' | '1:1' | '9:16' };
  /** 1-3 维：聚类色板与明暗对比 */
  palette: {
    dominantBackdrop: string;
    secondaryBackdrop: string;
    primaryAccent: string;
    secondaryAccent: string;
    ink: string;
    polarity: 'dark' | 'vivid' | 'inverted';
    contrastRatio: number;     // 1..21
    saturationScore: number;   // 0..1
  };
  /** 4-6 维：构图骨架、对称度与留白密度 */
  composition: {
    skeleton: CompositionSkeleton;
    symmetryScore: number;     // 0..1 左右对称度
    diagonalEnergy: number;    // 0..1 斜向边能量
    whitespaceRatio: number;   // 0..1 留白/均质底面积占比
    focalPoint: { x: number; y: number }; // 0..1 视觉重心
  };
  /** 7-9 维：高频纹理与图形原语指纹 */
  texture: {
    edgeDensity: number;       // 0..1 边缘线密度
    halftoneScore: number;     // 0..1 周期性半调网点能量
    glitchRowVariance: number; // 0..1 水平行错位/扫描线特征
    gridLineScore: number;     // 0..1 正交细网格/坐标特征
  };
  /** 10-12 维：推荐混合模式、推荐原语集、与 16 套母版 Top-3 匹配 */
  synthesis: {
    recommendedBlendMode: BlendMode;
    recommendedPrimitives: LayerKind[];
    topMatches: Array<{
      templateId: EditorialPackTemplateId;
      family: TemplateFamily;
      similarity: number;      // 0..1
      reason: string;          // 简体中文可解释匹配依据
    }>;
  };
}

export interface EditorialPackMeta {
  id: EditorialPackTemplateId;
  family: TemplateFamily;
  title: string;
  defaultAspect?: EditorialLayerDocV2['aspect'];
  description?: string;
  assetKeys?: string[];
}

export interface EditorialPackEntry {
  meta: EditorialPackMeta;
  create: (overrides?: Partial<EditorialLayerDocV2>) => EditorialLayerDocV2;
}

export const DOC_V2_DIMENSIONS = {
  ...structuredClone(EDITORIAL_DIMENSIONS),
  '21:9': { width: 1680, height: 720 },
} satisfies Record<EditorialLayerDocV2['aspect'], { width: number; height: number }>;

export interface EditorialDocIssue {
  code: string;
  message: string;
  layerId?: string;
}

export interface EditorialDocAuditResult {
  ok: boolean;
  templateId: EditorialLayerDocV2['templateId'];
  aspect: EditorialLayerDocV2['aspect'];
  width: number;
  height: number;
  layerCount: number;
  visibleLayerCount: number;
  lockedLayerIds: string[];
  externalUrlCount: number;
  issues: EditorialDocIssue[];
  warnings: EditorialDocIssue[];
}

const limits: Record<keyof LayerTransform, [number, number]> = {
  x: [-.5, 1.5], y: [-.5, 1.5], width: [.02, 2], height: [.02, 2],
  scaleX: [.1, 4], scaleY: [.1, 4], rotation: [-360, 360],
};
const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
const nonblank = (s: unknown): s is string => typeof s === 'string' && !!s.trim();
export const isDocColor = (s: unknown): s is string =>
  typeof s === 'string' && /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(s);
const paletteKeys = ['backdrop','backdropAlt','accent','accentSecondary','ink','inkMuted','stroke'] as const;
const external = /(?:\b(?:https?|ftp|file|wss?|blob):|(?:^|[\s("'=])\/\/(?=[\w.-]+\.[a-z]))/ig;

// Asset data is never inserted as markup. Inspect decoded SVG too, including unused assets.
function inspectAsset(uri: string, scan: (s: string) => void) {
  if (typeof uri !== 'string' || uri.length > 70_000_000) throw Error('INVALID_ASSET');
  const comma = uri.indexOf(',');
  const head = uri.slice(0, comma), data = uri.slice(comma + 1);
  if (!data || !/^data:image\/(?:(?:png|jpe?g|webp|gif);base64|svg\+xml(?:;charset=utf-8|;utf8)?(?:;base64)?)$/i.test(head)) {
    scan(uri);
    throw Error('INVALID_ASSET');
  }
  const encoded = /;base64$/i.test(head);
  if (encoded && (!/^[a-z0-9+/]+={0,2}$/i.test(data) || data.length % 4 === 1)) throw Error('INVALID_ASSET');
  if (/svg/i.test(head)) {
    const source = (encoded ? atob(data) : decodeURIComponent(data))
      .replace(/\sxmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/g, '');
    scan(source);
    if (!/^\s*<svg[\s/>]/i.test(source) ||
        /<(?!(?:\/?(?:svg|g|defs|path|rect|circle|ellipse|line|polyline|polygon|text|tspan|title|desc|linearGradient|radialGradient|stop|clipPath|mask|pattern)(?=[\s/>])))|[\s:](?:on[\w-]*|href|style|src|base)\s*=|[\\&@]|\burl\s*\((?!#[\w.-]+\))|(?:https?|ftp|file|data|javascript):|\/\//i.test(source))
      throw Error('UNSAFE_SVG');
    return 'vector';
  }
  const bytes = atob(data.slice(0, 44));
  if (/png/i.test(head)) {
    if (!bytes.startsWith('\x89PNG\r\n\x1a\n\0\0\0\rIHDR') || bytes.length < 33) throw Error('INVALID_PNG');
    // A PNG without alpha can still carry tRNS. Check chunks before declaring it opaque.
    if ([4, 6].includes(bytes.charCodeAt(25))) return 'png-alpha';
    const png = atob(data);
    for (let i = 8; i + 12 <= png.length;) {
      const tag = png.slice(i + 4, i + 8);
      if (tag === 'tRNS') return 'png-alpha';
      if (tag === 'IDAT') return 'opaque';
      i += 12 + png.charCodeAt(i) * 16777216 + png.charCodeAt(i+1) * 65536 +
        png.charCodeAt(i+2) * 256 + png.charCodeAt(i+3);
    }
  }
  if (/jpe?g/i.test(head) && bytes.startsWith('\xff\xd8\xff')) return 'opaque';
  if (/gif/i.test(head) && /^GIF8[79]a/.test(bytes)) return 'unknown';
  if (/webp/i.test(head) && /^RIFF[\s\S]{4}WEBP/.test(bytes)) return 'unknown';
  throw Error('INVALID_ASSET');
}

const subject = (l: EditorialLayerNodeV2) => l.kind === 'subject-image' || l.kind === 'live2d-character';
const opaqueWarning = (layerId: string): EditorialDocIssue => ({
  layerId, code: 'OPAQUE_SUBJECT_BOX', message: '主体边框不透明，建议开启智能去背或替换透明素材。',
});

export function auditEditorialDocV2(doc: EditorialLayerDocV2): EditorialDocAuditResult {
  const issues: EditorialDocIssue[] = [], warnings: EditorialDocIssue[] = [];
  const issue = (code: string, message: string, layerId?: string) => issues.push({ code, message, layerId });
  const lockedLayerIds: string[] = [];
  let externalUrlCount = 0, visibleLayerCount = 0;
  const scan = (s: string) => {
    externalUrlCount += s.match(external)?.length ?? 0;
    if (/[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(s))
      issue('INVALID_TEXT', '含非法 XML 字符');
    if (/(?:javascript|vbscript):|<\s*(?:script|iframe|foreignobject)\b|@import|url\s*\((?!#)/i.test(s))
      issue('UNSAFE_CONTENT', '禁止脚本或外部引用');
  };
  const visit = (value: unknown, depth = 0) => {
    if (depth > 16) return issue('INVALID_DOC', '嵌套层级异常');
    if (typeof value === 'string') scan(value);
    else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        scan(key);
        if (depth || key !== 'assets') visit(item, depth + 1);
      }
    } else if (typeof value === 'number' && !Number.isFinite(value)) issue('INVALID_NUMBER', '数值必须有限');
  };
  visit(doc);
  const { schemaVersion, docId, title, templateId, family, aspect, width, height, palette } = doc ?? {};
  if (schemaVersion !== '3.7.2' || !nonblank(docId) || !nonblank(title) ||
      !['ark','collage','live2d'].includes(family) || !polarities.includes(doc?.polarity) ||
      (templateId !== 'custom-style-created' && (!DOC_TEMPLATE_IDS.includes(templateId) ||
        !templateId.startsWith(family + '-'))) || !Object.hasOwn(DOC_V2_DIMENSIONS, aspect) ||
      ![width,height].every(v => Number.isInteger(v) && within(v, 1, 16384)))
    issue('INVALID_DOC', '版本、母版、极性、标题或画幅异常');
  if (!paletteKeys.every(key => isDocColor(palette?.[key]))) issue('INVALID_PALETTE', '需要完整十六进制色板');
  const images = new Map<string, ReturnType<typeof inspectAsset>>();
  if (!record(doc?.assets)) issue('INVALID_ASSET', '需要离线资产表');
  else for (const [key, uri] of Object.entries(doc.assets)) {
    scan(key);
    try { images.set(key, inspectAsset(uri, scan)); }
    catch { issue('INVALID_ASSET', '无效或非安全离线图片 ' + key); }
  }
  const layers = Array.isArray(doc?.layers) ? doc.layers : [];
  const ids = new Set<string>();
  for (const layer of layers) {
    if (!record(layer)) { issue('INVALID_LAYER', '需要图层对象'); continue; }
    const { id, kind, props, transform, outline: o, parallaxDepth } = layer;
    if (!nonblank(id) || ids.has(id)) issue('DUPLICATE_LAYER_ID', '图层 ID 为空或重复', id);
    ids.add(id);
    if (!nonblank(layer.name) || !DOC_LAYER_KINDS.includes(kind) || !roles.includes(layer.euRole) ||
        typeof layer.visible !== 'boolean' || !within(layer.opacity, 0, 1) ||
        (parallaxDepth !== undefined && !within(parallaxDepth, -1, 1)))
      issue('INVALID_LAYER', '图层属性异常', id);
    if (!DOC_BLEND_MODES.includes(layer.blendMode)) issue('INVALID_BLEND_MODE', '未知混合模式', id);
    if (!(Object.keys(limits) as (keyof LayerTransform)[]).every(k => within(transform?.[k], ...limits[k])))
      issue('INVALID_TRANSFORM', '几何变换越界', id);
    if (o !== undefined && (!o || typeof o.enabled !== 'boolean' || !isDocColor(o.color) ||
        !within(o.offsetX,-40,40) || !within(o.offsetY,-40,40) ||
        !within(o.strokeWidth,0,32) || !within(o.glowBlur,0,48))) issue('INVALID_OUTLINE', '描边越界', id);
    if (typeof layer.locked !== 'boolean') issue('INVALID_LOCK', '必须明确图层锁定状态', id);
    if (layer.locked) lockedLayerIds.push(id);
    if (layer.visible) visibleLayerCount++;
    if (!record(props) || Object.entries(props).some(([k,v]) =>
      /^(?:on\w+|script|href|src|innerHTML)$/i.test(k) ||
      !(typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v) ||
        (Array.isArray(v) && v.every(s => typeof s === 'string'))))) {
      issue('INVALID_PROPS', '图层参数仅允许安全数据', id);
      continue;
    }
    if (subject(layer)) {
      if (!layer.locked) warnings.push({ code: 'SUBJECT_UNLOCKED', message: '主体已解锁', layerId: id });
      const format = images.get(String(props.assetKey));
      if (format === 'opaque' || props.likelyOpaqueBox === true) warnings.push(opaqueWarning(id));
      if (!format) warnings.push({ code: 'MISSING_SUBJECT_ASSET', message: '主体缺图，使用矢量剪影', layerId: id });
    }
  }
  if (!visibleLayerCount) issue('NO_VISIBLE_LAYER', '至少需要一个可见图层');
  if (externalUrlCount) issue('EXTERNAL_URL', '只支持离线内容');
  return { ok: !issues.length, templateId, aspect, width, height, layerCount: layers.length,
    visibleLayerCount, lockedLayerIds, externalUrlCount, issues, warnings };
}

// Full RGBA border inspection is asynchronous. Run on import, never in the drag/render loop.
export async function auditEditorialDocAlpha(doc: EditorialLayerDocV2): Promise<EditorialDocAuditResult> {
  const result = auditEditorialDocV2(doc);
  if (!result.ok) return result;
  for (const layer of doc.layers.filter(subject)) {
    const uri = doc.assets[String(layer.props.assetKey)];
    if (!uri?.startsWith('data:image/png;base64,')) continue;
    const { report } = await auditEditorialAssetAlpha(uri);
    if (report.likelyOpaqueBox && !result.warnings.some(w => w.layerId === layer.id && w.code === 'OPAQUE_SUBJECT_BOX'))
      result.warnings.push(opaqueWarning(layer.id));
  }
  return result;
}

export function assertEditorialDocV2(doc: EditorialLayerDocV2) {
  const audit = auditEditorialDocV2(doc);
  if (!audit.ok) throw new RangeError(audit.issues.map(i => i.code + ' ' + i.message).join(', '));
  return audit;
}
