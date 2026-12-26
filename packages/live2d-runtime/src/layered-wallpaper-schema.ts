export type LayeredWallpaperSchemaVersion = '3.7.7-layered-wallpaper-v1';

export type WallpaperLayerRole =
  | 'background_clean'      // 干净补绘的纯背景（镜头视差与环境光效独立控制，绝不被前景部件拉扯）
  | 'subject_body'          // 静体人物/核心主体（去耳坠、去独立摆动发束后的干净底体）
  | 'hair_back'             // 后发/背侧飘逸发束（可选）
  | 'hair_left'             // 左侧飘逸长发/发环（必须校验内部透明孔洞）
  | 'hair_right'            // 右侧飘逸长发/发环（必须校验内部透明孔洞）
  | 'pendant_left'          // 左侧独立耳坠/垂坠饰件（绕左耳钉单向摆动）
  | 'pendant_right'         // 右侧独立耳坠/垂坠饰件（绕右耳钉单向摆动）
  | 'foreground_deco';      // 前景飘浮花饰/晶尘/装饰层（独立低频浮游）

export type BackingCleanStatus = 'VERIFIED_CLEAN' | 'INPAINTED_CLEAN' | 'NEEDS_INPAINT';

export type MotionBindingKind =
  | 'camera_bg'             // 仅响应镜头视差/微光，绝不响应前景局部摆动
  | 'head_base'             // 静体头部微幅跟随（小幅壁纸模式）
  | 'pendulum_rigid'        // 刚性绕枢轴摆动（如耳坠绕耳钉，绝不改写脸颊）
  | 'ribbon_chain'          // 柔性分段摆动（如发束/发环，只变形自身透明贴图网格）
  | 'float_deco';           // 慢速浮游装饰

export interface LayerHoleAuditV1 {
  evaluated: boolean;
  externalContours: number;         // 外轮廓数量
  interiorHoleCount: number;        // 内部透明孔洞数量（cv2.RETR_CCOMP 拓扑内洞）
  interiorHolePixels: number;       // 孔洞内部透明像素总数（alpha <= 8）
  filledHoleRisk: boolean;          // 发束类若面积 > 1% 画布但完全无透孔/边缘过硬则标记风险
  edgeSpillScore: number;           // 透明边缘 2px 带的底色渗透评分（0..1，越低越干净）
}

export interface LayerBackingAuditV1 {
  status: BackingCleanStatus;
  maxAllowedSwingScale: number;     // VERIFIED_CLEAN / INPAINTED_CLEAN = 1.0；NEEDS_INPAINT 强制 <= 0.25
  occlusionCoveragePx: number;      // 该部件覆盖底层像素数
  backingResidualScore: number;     // 底层被遮挡区残留鬼影检测分（0..1，<= 0.18 判为干净）
  inpaintTriggered: boolean;        // 是否触发了 Banana 3 i2i 干净补底
  inpaintColorDeltaMad: number;     // 补底后与非遮挡邻域色差（0..255）
}

export interface LayerAnchorV1 {
  parentLayerId: string | null;     // 单向父级（如 pendant_left -> subject_body；绝不允许子反向改父）
  pivotPx: [number, number];        // 旋转/发根枢轴（原图像素坐标，与 width/height 对齐）
  tipPx: [number, number];          // 末梢点（定义摆动主轴长度与朝向）
  inheritParentMotion: number;      // 0..1，例如耳钉继承头部姿态 = 1.0
}

export interface LayeredMotionParamsV1 {
  kind: MotionBindingKind;
  maxAngleDeg: number;              // 摆角上限（pendulum_rigid 默认 12°；ribbon_chain 默认 6°）
  stiffness: number;                // 二阶刚度（用于分段阻尼）
  damping: number;                  // 阻尼比（0.35..0.95）
  phaseOffsetRad: number;           // 相位偏移，避免左右机械同步
  segments: number;                 // 网格柔性分段数（刚性耳坠 1，发束 4..8）
  cyclesPerLoop: number;            // 整数周期，保证 6s 无缝循环
}

export interface WallpaperLayerSpecV1 {
  id: string;
  label: string;
  role: WallpaperLayerRole;
  zIndex: number;                   // 明确渲染序（background_clean = 0 最低）
  imagePath: string;                // 相对路径（如 layers/hair_left.png）
  assetKey?: string;                // 离线单文件打包时的 assets 键
  visibleByDefault: boolean;
  bboxPx: [number, number, number, number]; // [x, y, w, h] 非透明包围盒
  alphaCoverageRatio: number;       // 非透明像素占比
  registrationResidualPx: number;   // SIFT/ECC 对齐回 source.png 的亚像素误差（目标 <= 1.5px）
  anchor: LayerAnchorV1;
  motion: LayeredMotionParamsV1;
  holeAudit: LayerHoleAuditV1;
  backingAudit: LayerBackingAuditV1;
}

export interface IsolationRoiSpecV1 {
  id: string;                       // 如 cheek_left / cheek_right / hair_hole_left / hair_hole_right
  label: string;
  kind: 'cheek_static' | 'hair_hole_bg' | 'bg_full';
  targetLayerId: string;            // 隔离测试时“唯一允许驱动的部件 id”
  rectPx: [number, number, number, number]; // 放大审片 & 采样 ROI [x, y, w, h]
  samplePointsPx: Array<[number, number]>;  // 明确落于发环内透孔或耳坠旁纯脸颊的基准采样点
}

export interface PipelineProvenanceV1 {
  mode: 'live-gflow-nano3' | 'stub-offline';
  gflowVersion: string;
  flowProjectId?: string;
  sourceMode: 't2i-generated' | 'external-image';
  sourcePrompt?: string;
  sourceSha256: string;
  stageTimingsSec: Record<string, number>;
  gflowCallCount: { t2i: number; layers: number; i2i: number };
  warnings: string[];
}

export interface LayeredWallpaperV1 {
  schemaVersion: LayeredWallpaperSchemaVersion;
  projectId: string;
  title: string;
  width: number;
  height: number;
  durationSec: number;              // 默认 6.0
  fps: number;                      // 默认 60
  sourceImagePath: string;          // 原始完整合成画（用于 L0 回拼对照与旧版单图 UV 对比基准）
  sourceAssetKey?: string;
  layers: WallpaperLayerSpecV1[];   // 按 zIndex 升序排列
  isolationRois: IsolationRoiSpecV1[];
  provenance: PipelineProvenanceV1;
  assets?: Record<string, string>;  // 离线 HTML 封装用 data:image/png;base64,...
}

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error('Invalid layered wallpaper: ' + field);
}
const str = (v: unknown) => typeof v === 'string' && !!v.trim();
const range = (v: number, max = Infinity) => Number.isFinite(v) && v >= 0 && v <= max;
const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
const path = (v: string) => str(v) && !/[:\\\0]|(^|\/)\.\.?(\/|$)|^\/|\/$/.test(v);

export function assertLayeredWallpaperProject(value: unknown): asserts value is LayeredWallpaperV1 {
  const p = value as LayeredWallpaperV1;
  check(p?.schemaVersion === '3.7.7-layered-wallpaper-v1' && str(p.projectId) && str(p.title), 'header');
  const {width:w,height:h,provenance:q} = p;
  check(count(w) && w && count(h) && h && range(p.durationSec) && p.durationSec &&
    range(p.fps) && p.fps && path(p.sourceImagePath), 'canvas');
  const point = (a:number[]) => Array.isArray(a) && a.length===2 && range(a[0]!) && range(a[1]!) && a[0]!<w && a[1]!<h;
  const rect = (a:number[]) => Array.isArray(a) && a.length===4 && a.every(count) &&
    a[2]!>0 && a[3]!>0 && a[0]!+a[2]!<=w && a[1]!+a[3]!<=h;
  const record = (x:unknown) => x && typeof x==='object' && !Array.isArray(x);
  check(q && ['live-gflow-nano3','stub-offline'].includes(q.mode) &&
    ['t2i-generated','external-image'].includes(q.sourceMode) && typeof q.gflowVersion==='string' &&
    [q.sourcePrompt,q.flowProjectId,p.sourceAssetKey].every(x=>x===undefined || typeof x==='string') &&
    /^[a-f\d]{64}$/i.test(q.sourceSha256) && record(q.stageTimingsSec) &&
    Object.values(q.stageTimingsSec).every(x=>range(x)) && q.gflowCallCount &&
    [q.gflowCallCount.layers,q.gflowCallCount.i2i,q.gflowCallCount.t2i].every(count) &&
    Array.isArray(q.warnings) && q.warnings.every(x=>typeof x==='string'), 'provenance');
  if (p.assets!==undefined) check(record(p.assets) && Object.values(p.assets).every(v=>
    typeof v==='string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v)), 'assets');
  const kinds:Record<WallpaperLayerRole,MotionBindingKind> = {
    background_clean:'camera_bg',subject_body:'head_base',hair_back:'ribbon_chain',
    hair_left:'ribbon_chain',hair_right:'ribbon_chain',pendant_left:'pendulum_rigid',
    pendant_right:'pendulum_rigid',foreground_deco:'float_deco'
  };
  check(Array.isArray(p.layers) && p.layers[0]?.role==='background_clean' && p.layers[0].zIndex===0,'background');
  const ids = new Map<string,WallpaperLayerSpecV1>();
  let z = -1;
  for (const l of p.layers) {
    const {anchor:a,motion:m,backingAudit:b,holeAudit:o}=l;
    check(str(l.id) && !ids.has(l.id) && str(l.label) && Object.hasOwn(kinds,l.role) &&
      range(l.zIndex) && l.zIndex>z && (l.role!=='background_clean'||l.zIndex===0) &&
      path(l.imagePath) && (l.assetKey===undefined||str(l.assetKey)) && typeof l.visibleByDefault==='boolean' &&
      rect(l.bboxPx) && range(l.alphaCoverageRatio,1) && l.alphaCoverageRatio>0 &&
      range(l.registrationResidualPx), 'layer '+l.id);
    z=l.zIndex;
    ids.set(l.id,l);
    check(a && point(a.pivotPx) && point(a.tipPx) && range(a.inheritParentMotion,1),'anchor '+l.id);
    check(m && m.kind===kinds[l.role] && range(m.maxAngleDeg) && range(m.stiffness) &&
      range(m.damping,0.95) && m.damping>=0.35 && Number.isFinite(m.phaseOffsetRad) &&
      count(m.segments) && m.segments && count(m.cyclesPerLoop),'motion '+l.id);
    check(b && ['VERIFIED_CLEAN','INPAINTED_CLEAN','NEEDS_INPAINT'].includes(b.status) &&
      range(b.maxAllowedSwingScale,1) && count(b.occlusionCoveragePx) && range(b.backingResidualScore,1) &&
      typeof b.inpaintTriggered==='boolean' && range(b.inpaintColorDeltaMad,255),'backing '+l.id);
    check(o && typeof o.evaluated==='boolean' && typeof o.filledHoleRisk==='boolean' &&
      [o.externalContours,o.interiorHoleCount,o.interiorHolePixels].every(count) && range(o.edgeSpillScore,1),'holes '+l.id);
  }
  // A depth-one graph by construction. Even an indirect cycle violates this rule.
  for (const {id,anchor:a,motion:m} of ids.values()) {
    const child=m.kind==='pendulum_rigid'||m.kind==='ribbon_chain';
    check(child ? a.parentLayerId!==null && ids.get(a.parentLayerId)?.role==='subject_body' &&
      a.tipPx.some((x,i)=>x!==a.pivotPx[i]) : a.parentLayerId===null,'parent/axis '+id);
  }
  check(Array.isArray(p.isolationRois),'rois');
  const seen=new Set<string>();
  for(const r of p.isolationRois){
    check(str(r.id) && !seen.has(r.id) && str(r.label) && ids.has(r.targetLayerId) &&
      ['cheek_static','hair_hole_bg','bg_full'].includes(r.kind) && rect(r.rectPx) && Array.isArray(r.samplePointsPx),'roi');
    seen.add(r.id);
    const [x,y,rw,rh]=r.rectPx;
    check(r.samplePointsPx.every(v=>point(v)&&v.every(count)&&v[0]>=x&&v[0]<x+rw&&v[1]>=y&&v[1]<y+rh),'sample');
  }
}
