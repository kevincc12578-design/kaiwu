import { useMemo, useRef, type ReactNode } from 'react';
import {
  EU3_META_SLOT_LABELS,
  EU3_VISUAL_BUCKET_META,
  projectEditorialV2ToEu3,
  summarizeEu3EpistemicBucket,
  toEu3VisualBucket,
  type Eu3Projection,
  type Eu3TraitKey,
  type Eu3Unit,
} from '@kaiwu/core-contracts';
import type { Doc, Layer, Services } from './EditorialStudio';

const TRAIT_LABELS: Readonly<Record<Eu3TraitKey, string>> = {
  geometry: '几何',
  typography: '排版',
  appearance: '外观',
  lockGuard: '锁区',
  provenance: '来源',
  motionRig: '动效',
  variantLink: '变体',
  interactionFsm: '交互',
};
export const blends = {
  normal: '正常',
  difference: '差值',
  multiply: '正片叠底',
  screen: '滤色',
  overlay: '叠加',
  exclusion: '排除',
  'color-dodge': '颜色减淡',
};
export function Drop({
  name,
  load,
  children,
  psd,
}: {
  name: string;
  load: (file: File) => void;
  children?: ReactNode;
  psd?: boolean;
}) {
  return (
    <label
      className="ed-drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) load(file);
      }}
    >
      {children}
      {name}
      <input
        type="file"
        aria-label={name}
        hidden
        accept={(psd ? '.psd,' : '') + 'image/png,image/jpeg,image/webp'}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) load(file);
        }}
      />
    </label>
  );
}
const labels: Record<string, string> = {
  text: '文案',
  fontSize: '字号',
  fontFamily: '字体',
  color: '颜色',
  seed: '种子',
  density: '密度',
  strokeWidth: '线宽',
  count: '数量',
  variant: '样式',
  subtitle: '副标题',
  title: '标题',
  from: '起色',
  to: '终色',
  fill: '填色',
  stroke: '描边',
  textColor: '字色',
  angle: '角度',
  radius: '半径',
  fontWeight: '字重',
  lines: '行文',
};
type Props = {
  doc: Doc;
  layer?: Layer;
  projection?: Eu3Projection | null;
  unit?: Eu3Unit | null;
  services: Services;
  attempt: (fn: () => unknown) => void;
  patch: (p: Partial<Layer>, assets?: Doc['assets']) => void;
  pick: (id: string) => void;
};
export default function Inspector({
  doc,
  layer: l,
  projection: externalProjection,
  unit: externalUnit,
  services,
  attempt,
  patch,
  pick,
}: Props) {
  const version = useRef(0);
  const projection = useMemo(
    () => externalProjection ?? projectEditorialV2ToEu3(doc),
    [externalProjection, doc],
  );
  const summary = useMemo(() => summarizeEu3EpistemicBucket(projection), [projection]);
  const unit: Eu3Unit | null = useMemo(() => {
    if (externalUnit) return externalUnit;
    if (!l) return projection.units.find((u) => u.identity.eid === projection.rootEid) ?? null;
    const eid = `${doc.docId}:${l.id}`;
    return projection.units.find((u) => u.identity.eid === eid) ?? null;
  }, [externalUnit, l, projection, doc.docId]);
  const hero = doc.layers.find((x) => x.kind === 'subject-image');
  if (!l) {
    const overallMeta = EU3_VISUAL_BUCKET_META[summary.overallBucket];
    return (
      <>
        <small>INSPECTOR　/　EU 3.0 作品检视</small>
        <h2>{doc.title}</h2>
        <div className="ed-eu3-card" data-eu3-bucket={summary.overallBucket}>
          <div className="ed-eu3-card__head">
            <span className="ed-eu3-slot">L0 · {EU3_META_SLOT_LABELS.work}</span>
            <span className="ed-eu3-badge" data-eu3-bucket={summary.overallBucket}>
              <i className="ed-eu3-dot" data-eu3-bucket={summary.overallBucket} />
              {overallMeta.labelZh}
            </span>
          </div>
          <div className="ed-eu3-stats">
            <span>单元 {summary.totalUnits}</span>
            <span>锁区 {summary.lockedUnitCount}</span>
            <span>待核缺口 {summary.migrationGapCount}</span>
          </div>
          {unit && <p className="ed-eu3-reason">{unit.guard.reason}</p>}
        </div>
        <div className="ed-colors">
          {Object.values(doc.palette).map((c, i) => (
            <i key={i} style={{ background: c }} title={c} />
          ))}
        </div>
        <p>在画布或左侧图层列表选择对象，编辑文字、位置和混合效果。</p>
        {hero && (
          <button type="button" className="primary" onClick={() => pick(hero.id)}>
            定位主图 · 去背与描边
          </button>
        )}
        <h3>画布操作</h3>
        <p>图层从上到下排列。使用锁图标解锁主体。重叠区域可从列表选中下层。</p>
        <p>
          Ctrl + Z　撤销
          <br />
          Ctrl + Y　重做
          <br />
          Delete　删除选中层
        </p>
      </>
    );
  }
  const { props: p, transform: t } = l;
  const per = (n: number) => Math.round(n * 100);
  const uri = doc.assets[String(p.assetKey)];
  const o = l.outline ?? {
    enabled: false,
    color: '#C84B31',
    offsetX: 0,
    offsetY: 0,
    strokeWidth: 4,
    glowBlur: 0,
  };
  const options = {
    auto: p.auto !== false,
    tolerance: Number(p.tolerance ?? 0.34),
    feather: Number(p.feather ?? 0.28),
  };
  async function replace(settings: typeof options, file?: File) {
    if (l!.locked) return;
    const token = ++version.current,
      key = 'image_' + l!.id,
      raw = 'original_' + l!.id;
    const src = file ? await services.read(file) : (doc.assets[raw] ?? uri);
    if (!src) throw Error('MISSING_SUBJECT_ASSET');
    const result = settings.auto ? await services.matte(src, settings) : null;
    if (token !== version.current) return;
    patch(
      {
        props: {
          ...p,
          ...settings,
          assetKey: key,
          likelyOpaqueBox: result?.after.likelyOpaqueBox ?? false,
          border: result?.after.borderTransparencyRatio ?? -1,
        },
      },
      { ...doc.assets, [raw]: src, [key]: result?.dataUri ?? src },
    );
  }
  const text = /text|type|calligraphy|card|win95/.test(l.kind);
  const generated = /particles?|flock|stars|glitch|mountain|halftone|mesh|rays|cascade/.test(l.kind);
  const fields = {
    ...(generated ? { seed: 37, ...(p.count === undefined ? { density: 1 } : {}) } : {}),
    ...(text ? { fontFamily: '', fontSize: Math.max(12, Math.round(t.height * doc.height * 0.5)) } : {}),
    ...p,
  };
  const unitBucket = unit ? toEu3VisualBucket(unit.guard.status) : 'unevaluated';
  const unitBucketMeta = EU3_VISUAL_BUCKET_META[unitBucket];
  const mountedTraits = unit
    ? (Object.keys(unit.traits) as Eu3TraitKey[]).filter((k) => unit.traits[k] !== undefined)
    : [];
  const lockRationale =
    unit?.traits.lockGuard?.rationale ||
    (l.euRole === 'midSubject'
      ? '主体构图保护锁区：避免误拖位移破坏版心；如需调整请显式解锁。'
      : '图层已锁定防误操作（当前未记录额外说明，按 EU 3.0 诚实标为待核）。');
  return (
    <>
      <small>
        EU 3.0 属性　/　{unit ? EU3_META_SLOT_LABELS[unit.metaSlot] : l.euRole} · {l.kind}
      </small>
      <h2>{l.name}</h2>
      {unit && (
        <div className="ed-eu3-card" data-eu3-bucket={unitBucket}>
          <div className="ed-eu3-card__head">
            <span className="ed-eu3-slot">
              {unit.level} · {EU3_META_SLOT_LABELS[unit.metaSlot]}
            </span>
            <span className="ed-eu3-badge" data-eu3-bucket={unitBucket}>
              <i className="ed-eu3-dot" data-eu3-bucket={unitBucket} />
              {unitBucketMeta.labelZh}
            </span>
          </div>
          <p className="ed-eu3-reason">{unit.guard.reason}</p>
          <div className="ed-eu3-traits">
            {mountedTraits.map((traitKey) => (
              <span key={traitKey} className="ed-eu3-trait">
                {TRAIT_LABELS[traitKey]}
              </span>
            ))}
          </div>
          <div className="ed-eu3-id">
            <span>{unit.identity.oid}</span>
            <span>{unit.identity.chash.slice(0, 14)}</span>
          </div>
        </div>
      )}
      {l.locked && (
        <div className="ed-lock-banner" role="note" data-lock-guard="true">
          <div className="ed-lock-banner__title">平静锁区护栏 · 已保护</div>
          <p className="ed-lock-banner__reason">{lockRationale}</p>
          <button
            type="button"
            className="ed-lock-banner__btn"
            onClick={() => patch({ locked: false })}
          >
            解锁后编辑
          </button>
        </div>
      )}
      <fieldset disabled={l.locked}>
        {l.kind === 'subject-image' && (
          <>
            <Drop name="拖入 / 替换主图" load={(file) => attempt(() => replace(options, file))}>
              {uri && <img src={uri} alt="主体" />}
            </Drop>
            <label>
              <input
                type="checkbox"
                checked={options.auto}
                onChange={() => attempt(() => replace({ ...options, auto: !options.auto }))}
              />
              智能去背
            </label>
            {(['tolerance', 'feather'] as const).map((k) => (
              <label key={k}>
                {k === 'tolerance' ? '灵敏度' : '羽化'}{' '}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={options[k]}
                  onChange={(e) => attempt(() => replace({ ...options, [k]: +e.target.value }))}
                />
                {per(options[k])}%
              </label>
            ))}
            {p.likelyOpaqueBox === true && <p>OPAQUE_SUBJECT_BOX · 检查背景残留</p>}
            {Number(p.border) >= 0 && <p>边缘透明率 {per(Number(p.border))}%</p>}
            <button
              disabled={!uri}
              onClick={() =>
                attempt(async () => {
                  const c = document.createElement('canvas');
                  const img = new Image();
                  img.src = uri!;
                  await img.decode();
                  c.width = img.naturalWidth;
                  c.height = img.naturalHeight;
                  c.getContext('2d')!.drawImage(img, 0, 0);
                  services.save(
                    await new Promise<Blob>((ok, no) =>
                      c.toBlob((b) => (b ? ok(b) : no(Error('PNG_ENCODE_FAILED')))),
                    ),
                    '主体.png',
                  );
                })
              }
            >
              下载透明主体 PNG
            </button>
          </>
        )}
        <h3>变换 · px</h3>
        <div className="ed-fields">
          {(['x', 'y', 'width', 'height', 'scaleX', 'scaleY', 'rotation'] as const).map((k, i) => {
            const unit = [doc.width, doc.height, doc.width, doc.height, 100, 100, 1][i]!;
            return (
              <label key={k}>
                {['X', 'Y', 'W', 'H', '缩放 X %', '缩放 Y %', '旋转 °'][i]}
                <input
                  type="number"
                  aria-label={k}
                  value={+(t[k] * unit).toFixed(2)}
                  onChange={(e) => patch({ transform: { ...t, [k]: +e.target.value / unit } })}
                />
              </label>
            );
          })}
          <label>
            不透明 %
            <input
              type="number"
              min="0"
              max="100"
              value={per(l.opacity)}
              onChange={(e) => patch({ opacity: +e.target.value / 100 })}
            />
          </label>
        </div>
        <label>
          混合模式
          <select
            aria-label="混合模式"
            value={l.blendMode}
            onChange={(e) => patch({ blendMode: e.target.value as Layer['blendMode'] })}
          >
            {Object.entries(blends).map(([k, v]) => (
              <option key={k} value={k}>
                {v} · {k}
              </option>
            ))}
          </select>
        </label>
        <h3>轮廓</h3>
        <label>
          <input
            type="checkbox"
            checked={o.enabled}
            onChange={() => patch({ outline: { ...o, enabled: !o.enabled } })}
          />
          启用描边
          <input
            type="color"
            value={o.color}
            onChange={(e) => patch({ outline: { ...o, color: e.target.value } })}
          />
        </label>
        {o.enabled && (
          <div className="ed-fields">
            {(['offsetX', 'offsetY', 'strokeWidth', 'glowBlur'] as const).map((k, i) => (
              <label key={k}>
                {['偏移 X', '偏移 Y', '粗细', '发光'][i]}
                <input
                  type="number"
                  value={o[k]}
                  onChange={(e) => patch({ outline: { ...o, [k]: +e.target.value } })}
                />
              </label>
            ))}
          </div>
        )}
        <h3>内容与样式</h3>
        {Object.entries(fields)
          .filter(
            ([k]) =>
              ![
                'singleRig',
                'meshWidth',
                'meshHeight',
                'meshRole',
                'deformPreset',
                'swayAmplitude',
                'assetKey',
                'live2dPart',
                'auto',
                'feather',
                'tolerance',
                'likelyOpaqueBox',
                'border',
              ].includes(k),
          )
          .map(([k, v]) => {
            const put = (value: Layer['props'][string]) => patch({ props: { ...p, [k]: value } });
            return (
              <label key={k}>
                {labels[k] ?? k}
                {typeof v === 'boolean' ? (
                  <input type="checkbox" checked={v} onChange={(e) => put(e.target.checked)} />
                ) : typeof v === 'number' ? (
                  <input type="number" step="any" value={v} onChange={(e) => put(+e.target.value)} />
                ) : typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v) ? (
                  <input type="color" value={v} onChange={(e) => put(e.target.value)} />
                ) : (
                  <textarea
                    rows={k === 'text' || Array.isArray(v) ? 3 : 1}
                    value={Array.isArray(v) ? v.join('\n') : v}
                    onChange={(e) => put(Array.isArray(v) ? e.target.value.split('\n') : e.target.value)}
                  />
                )}
              </label>
            );
          })}
      </fieldset>
    </>
  );
}

export function MeshPanel({
  doc,
  load,
  patch,
}: {
  doc: Doc;
  load: (f: File) => void;
  patch: (l: Layer, p: Layer['props']) => void;
}) {
  const parts = doc.layers.filter((l) => l.props.meshRole);
  return (
    <section className="ed-mesh">
      <Drop psd name="拖入 .psd 多层立绘（兼容 See-Through / PS）或普通二次元单图" load={load}>
        <strong>＋ 自动绑骨</strong>
      </Drop>
      {doc.layers.some((l) => l.props.singleRig) && <small data-single>自动去背 · 肩颈 / 面部 / 发丝</small>}
      {parts.length > 0 && (
        <>
          <h3>分层骨骼 · {parts.length}</h3>
          {parts.map((l) => (
            <div key={l.id} data-role={l.props.meshRole}>
              <b>{l.name}</b> <small>{l.props.meshRole}</small>
              <select
                aria-label={l.name + ' 形变'}
                value={String(l.props.deformPreset)}
                onChange={(e) => patch(l, { deformPreset: e.target.value })}
              >
                {[
                  'static',
                  'breath-torso',
                  'head-25d',
                  'hair-pendulum',
                  'hand-pulse',
                  'eye-morph',
                  'mouth-morph',
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <label>
                摆幅 {Number(l.props.swayAmplitude).toFixed(2)}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={Number(l.props.swayAmplitude)}
                  onChange={(e) => patch(l, { swayAmplitude: +e.target.value })}
                />
              </label>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
