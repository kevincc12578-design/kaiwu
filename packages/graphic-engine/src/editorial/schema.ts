export type EditorialTemplateId = 'ark-chronos' | 'kinetic-collage' | 'anime-duality';
export type EditorialAspect = '3:4' | '16:9' | '1:1' | '9:16';
export type EditorialPolarity = 'dark' | 'vivid' | 'inverted';
export type EditorialDualityState = 'sweet' | 'intense';

export type EditorialPrimitiveId =
  | 'DepthStack'
  | 'HalftoneMatrix'
  | 'GlitchSlice'
  | 'AstrolabeDial'
  | 'VerticalCalligraphy'
  | 'StrokedBackdropType'
  | 'EditorialSerifLockup'
  | 'GlassCardOverlay'
  | 'LuminousStickerField'
  | 'InvertedPolarityTheme'
  | 'DualityStateSwitch'
  | 'SubjectLockZone';

export interface EditorialPalette {
  backdrop: string;      // 主画布底色 Hex
  backdropAlt: string;   // 渐变副底色 Hex
  accent: string;        // 核心高饱和撞色 Hex（克莱因蓝 / 警戒黄 / 炽热暖橘等）
  accentSecondary: string; // 次点缀色 Hex（朱红 / 荧光紫 / 粉金等）
  ink: string;           // 主文字色 Hex
  inkMuted: string;      // 辅文/刻度细线色 Hex
  stroke: string;        // 粗体描边色 Hex
}

export interface EditorialCopy {
  coordLabel?: string;
  footerCode?: string;
  primaryTitle: string;    // 主标题（如 "时序" / "SOLAR FRACTURE" / "CHERRY KISS"）
  secondaryTitle: string;  // 副标题或右侧竖排字（如 "流转" / "失真重构" / "Sweet Obsession"）
  backdropDisplay: string; // 后景巨幅穿插字（如 "CHRONOS" / "FRACTURE" / "チュッ"）
  tagline: string;         // 英文/微标说明（如 "TIME HAS ITS ORDER" / "CONCEPT COLLAGE 05" / "SWEET OBSESSION"）
  microNote: string;       // 倾斜色块/毛玻璃卡片内小字（多行以 \n 分隔）
  stampCode: string;       // 序号/印章徽码（如 "ARK-01 // 05.30" / "KINETIC-05" / "NO.03 // DUALITY"）
}

export interface EditorialKnobs {
  halftoneDensity: number;   // 0..1 半调网点强度
  glitchIntensity: number;   // 0..1 像素拉丝/错位切片强度
  dialOpacity: number;       // 0..1 刻度星盘/轨道细线不透明度
  stickerCount: number;      // 0..24 漂浮粒子/飞鸟/发光果冻桃心数量
  backdropTypeScale: number; // 0.6..1.5 后景穿插巨字缩放系数
  subjectScale: number;      // 0.7..1.35 中景主体缩放（受 SubjectLockZone 安全约束）
  seed: number;              // 正整数，保证随机粒子/切片 100% 确定性复现
}

export interface EditorialGlassCard {
  enabled: boolean;
  label: string;       // 如 "NOW PLAYING" / "SPEC 05"
  title: string;       // 如 "Love Me · Soft Spot"
  subtitle: string;    // 如 "01:42 / 03:28"
}

export interface EditorialEuNode {
  id: string;
  level: 'L0' | 'L1' | 'L2';
  displayName: string;
  mutable: 'OPEN' | 'LOCKED';
  layerRole: 'backdrop' | 'bgTypography' | 'midSubject' | 'fgAccent' | 'fgTypography';
}

export interface EditorialPosterSpecV1 {
  schemaVersion: '3.7.0';
  templateId: EditorialTemplateId;
  aspect: EditorialAspect;
  polarity: EditorialPolarity;
  dualityState: EditorialDualityState;
  palette: EditorialPalette;
  copy: EditorialCopy;
  knobs: EditorialKnobs;
  glassCard: EditorialGlassCard;
  subjectPrimaryRef: string;    // 默认指向内置资产 key 或自定义键
  subjectSecondaryRef?: string; // 双态第二状态主体 key（anime-duality 默认启用）
  primitives: EditorialPrimitiveId[];
  euNodes: EditorialEuNode[];
  layerOrder?: Role[];
  hiddenLayers?: Role[];
}

export interface EditorialAssetMap {
  primaryDataUri?: string;   // data:image/png;base64,... 或 SVG data URI
  secondaryDataUri?: string; // 双态 State B data URI
}

export interface EditorialAuditResult {
  ok: boolean;
  templateId: EditorialTemplateId;
  aspect: EditorialAspect;
  width: number;
  height: number;
  lockedEuIds: string[];
  primitiveCount: number;
  externalUrlCount: number;
  issues: Array<{ code: string; message: string }>;
}

export interface EditorialTemplateMeta {
  id: EditorialTemplateId;
  name: string;
  styleFamily: string;
  referenceNote: string;
  defaultAspect: EditorialAspect;
  supportedAspects: EditorialAspect[];
  supportsDuality: boolean;
  supportsPolarity: EditorialPolarity[];
  primitives: EditorialPrimitiveId[];
  defaultPrimaryAsset: string;
  defaultSecondaryAsset?: string;
  euNodes: EditorialEuNode[];
}
export const EDITORIAL_DIMENSIONS: Record<EditorialAspect, { width: number; height: number }> = {
  '3:4': { width: 900, height: 1200 },
  '16:9': { width: 1280, height: 720 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 900, height: 1600 },
};

export const templateIds = ['ark-chronos', 'kinetic-collage', 'anime-duality'] as const;
export const polarities = ['dark', 'vivid', 'inverted'] as const;
export const roles = ['backdrop', 'bgTypography', 'midSubject', 'fgAccent', 'fgTypography'] as const;
export type Role = typeof roles[number];

export const EDITORIAL_LAYER_LABELS: Record<EditorialTemplateId, Record<Role, string>> = {
  'ark-chronos': {
    backdrop: '暗底与天文星盘', bgTypography: '倾斜色块卡片', midSubject: '透明主体锁区',
    fgAccent: '飞鸟与星芒装饰', fgTypography: '前景标尺与竖排字',
  },
  'kinetic-collage': {
    backdrop: '撞色网点与黑胶底', bgTypography: '后景穿插巨字', midSubject: '透明主体锁区',
    fgAccent: '毛玻璃卡与故障饰件', fgTypography: '前景大字与条码',
  },
  'anime-duality': {
    backdrop: '暖晕纹理与光环底', bgTypography: '后景描边巨字与暗心', midSubject: '双态角色锁区',
    fgAccent: '前景发光果冻心', fgTypography: '衬线主标与手写副标',
  },
};

export function semanticTree(templateId: EditorialTemplateId): EditorialEuNode[] {
  const nodes: EditorialEuNode[] = [
    { id: 'eu_L0_poster', level: 'L0', displayName: '平面母版', mutable: 'OPEN', layerRole: 'backdrop' },
  ];
  for (const layerRole of roles) {
    const locked = layerRole === 'midSubject';
    const mutable = locked ? 'LOCKED' : 'OPEN';
    const displayName = EDITORIAL_LAYER_LABELS[templateId][layerRole];
    nodes.push(
      { id: 'eu_L1_' + (locked ? 'subject_lock' : layerRole), level: 'L1', layerRole, mutable, displayName },
      { id: 'eu_L2_' + layerRole, level: 'L2', layerRole, mutable, displayName: displayName + '内容' },
    );
  }
  return nodes;
}

export function primitivesFor(id: EditorialTemplateId): EditorialPrimitiveId[] {
  const shared: EditorialPrimitiveId[] = ['DepthStack', 'HalftoneMatrix', 'GlitchSlice',
    'GlassCardOverlay', 'LuminousStickerField', 'InvertedPolarityTheme', 'DualityStateSwitch', 'SubjectLockZone'];
  if (id === 'ark-chronos') return [...shared, 'AstrolabeDial', 'VerticalCalligraphy'];
  if (id === 'anime-duality') return [...shared, 'StrokedBackdropType', 'EditorialSerifLockup'];
  return [...shared, 'StrokedBackdropType'];
}

// The lock describes the visible frame. Landscape portraits can bleed inside it,
// but the eyes, mouth and gesture share this single coordinate system.
export function layout(spec: EditorialPosterSpecV1) {
  const { width: w, height: h } = EDITORIAL_DIMENSIONS[spec.aspect];
  const e = Math.min(w, h);
  const anime = spec.templateId === 'anime-duality';
  const ark = spec.templateId === 'ark-chronos';
  const target = anime ? (w > h ? .96 : w === h ? .88 : .79) : ark ? .94 : .86;
  const height = Math.min(h * target * spec.knobs.subjectScale, h * (anime ? .98 : .96),
    w * (anime ? 1.54 : 1.30));
  const width = Math.min(w * (anime ? 1 : .97), height * (anime ? 960 / 536 : 720 / 964));
  const x = (w - width) / 2;
  const y = anime ? h - height : (h - height) * (ark || w > h ? .5 : .30);
  return { w, h, e, wide: w > h, tall: h > w * 1.5, p: spec.palette, spec,
    frame: { x, y, width, height }, gesture: y + height * .716 };
}
export type Layout = ReturnType<typeof layout>;

const ranges = {
  halftoneDensity: [0, 1], glitchIntensity: [0, 1], dialOpacity: [0, 1],
  stickerCount: [0, 24], backdropTypeScale: [.6, 1.5], subjectScale: [.7, 1.35],
  seed: [1, Number.MAX_SAFE_INTEGER],
} as const;

export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  });
  return .2126 * r! + .7152 * g! + .0722 * b!;
}

export function auditEditorialSpec(spec: EditorialPosterSpecV1): EditorialAuditResult {
  const { templateId, aspect, palette, knobs, glassCard, copy } = spec ?? {};
  const issues: EditorialAuditResult['issues'] = [];
  const issue = (code: string, message: string) => issues.push({ code, message });
  const dimensions = typeof aspect === 'string' && Object.hasOwn(EDITORIAL_DIMENSIONS, aspect) && EDITORIAL_DIMENSIONS[aspect];
  if (!dimensions || spec?.schemaVersion !== '3.7.0' || !templateIds.includes(templateId)
      || !polarities.includes(spec.polarity) || !['sweet', 'intense'].includes(spec.dualityState)) {
    issue('INVALID_SPEC', '母版、版本、画幅、极性或状态无效');
  }
  let externalUrlCount = 0;
  const checkText = (value: unknown, key: string) => {
    if (typeof value !== 'string' || !value.trim() || /[^\x09\x0a\x0d\x20-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(value)) {
      issue('INVALID_TEXT', key + ' 为空或包含无效字符');
    } else {
      externalUrlCount += value.match(/(?:\b(?:https?|ftp|file):|(?:^|\s)\/\/(?=[\w.-]+\.[\w-]+))/gi)?.length ?? 0;
    }
  };
  for (const key of ['primaryTitle','secondaryTitle','backdropDisplay','tagline','microNote','stampCode'] as const)
    checkText(copy?.[key], key);
  for (const key of ['coordLabel', 'footerCode'] as const)
    if (copy?.[key] !== undefined) checkText(copy[key], key);
  if (typeof glassCard?.enabled !== 'boolean') issue('INVALID_CARD', '玻璃卡开关无效');
  for (const key of ['label', 'title', 'subtitle'] as const) checkText(glassCard?.[key], key);
  checkText(spec?.subjectPrimaryRef, 'subjectPrimaryRef');
  if (spec?.subjectSecondaryRef !== undefined) checkText(spec.subjectSecondaryRef, 'subjectSecondaryRef');
  for (const key of Object.keys(ranges) as (keyof EditorialKnobs)[]) {
    const value = knobs?.[key], [low, high] = ranges[key];
    if (!Number.isFinite(value) || value < low || value > high ||
        ((key === 'seed' || key === 'stickerCount') && !Number.isSafeInteger(value))) {
      issue('INVALID_KNOB', key + ' 超出允许范围');
    }
  }
  if (dimensions && Number.isFinite(knobs?.subjectScale)) {
    const { frame: f, w, h } = layout(spec);
    if (!(f.width > 0 && f.height > 0 && f.x >= 0 && f.y >= 0 && f.x + f.width <= w + .001 &&
        f.y + f.height <= h + .001 && Math.abs(f.x + f.width / 2 - w / 2) < .001)) {
      issue('UNSAFE_SUBJECT', '主体超出安全区');
    }
  }
  const colors: (keyof EditorialPalette)[] = ['backdrop','backdropAlt','accent','accentSecondary','ink','inkMuted','stroke'];
  if (!colors.every(k => typeof palette?.[k] === 'string' && /^#[\da-f]{6}$/i.test(palette[k]))) {
    issue('INVALID_PALETTE', '色板需使用六位十六进制颜色');
  } else {
    const a = luminance(palette.ink) + .05, b = luminance(palette.backdrop) + .05;
    if (Math.max(a / b, b / a) < 3) issue('LOW_CONTRAST', '主文字与底色对比度不足 3:1');
  }
  const nodes = Array.isArray(spec?.euNodes) ? spec.euNodes : [];
  for (const node of nodes) checkText(node?.displayName, 'displayName');
  if (externalUrlCount) issue('EXTERNAL_URL', '仅支持离线内容');
  const order = spec?.layerOrder, hidden = spec?.hiddenLayers;
  if (order !== undefined && (!Array.isArray(order) || order.length !== roles.length ||
      !roles.every(role => order.includes(role)))) {
    issue('INVALID_LAYER_ORDER', '绘制顺序必须包含全部五个图层且不可重复');
  }
  if (hidden !== undefined && (!Array.isArray(hidden) ||
      Array.from(hidden).some(role => !roles.includes(role) || role === 'midSubject'))) {
    issue('LOCKED_LAYER_HIDDEN', '只能隐藏已知的非锁定图层');
  }
  const expected = semanticTree(templateIds.includes(templateId) ? templateId : templateIds[0]);
  if (nodes.length !== expected.length || !expected.every(n => nodes.some(m =>
      m?.id === n.id && m.mutable === n.mutable && m.level === n.level && m.layerRole === n.layerRole))) {
    issue('INVALID_LOCK', '图层语义树或主体锁区异常');
  }
  const primitives = Array.isArray(spec?.primitives) ? spec.primitives : [];
  const required = primitivesFor(templateId);
  if (primitives.length !== required.length || !required.every(id => primitives.includes(id)))
    issue('INVALID_PRIMITIVES', '构成原语清单异常');
  return { ok: !issues.length, templateId, aspect, width: dimensions ? dimensions.width : 0,
    height: dimensions ? dimensions.height : 0, issues, externalUrlCount, primitiveCount: primitives.length,
    lockedEuIds: nodes.filter(n => n?.mutable === 'LOCKED').map(n => n.id) };
}

export function assertValid(spec: EditorialPosterSpecV1) {
  const audit = auditEditorialSpec(spec);
  if (!audit.ok) throw new RangeError(audit.issues.map(i => i.code + ' ' + i.message).join(', '));
}
