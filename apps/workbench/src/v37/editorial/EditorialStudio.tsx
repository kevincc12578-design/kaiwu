/// <reference types="vite/client" />
import {
  EU3_META_SLOT_LABELS,
  EU3_VISUAL_BUCKET_META,
  projectEditorialV2ToEu3,
  projectGraphicToEu3,
  projectHeadRigToEu3,
  projectSceneMotionToEu3,
  projectShellLensToEu3,
  summarizeEu3EpistemicBucket,
  toEu3VisualBucket,
  type Eu3Projection,
  type Eu3Unit,
} from '@kaiwu/core-contracts';
import {
  DOC_V2_DIMENSIONS,
  analyzeReferenceStyle,
  assertEditorialDocV2,
  autoMattePngDataUri,
  composeFromStyleDna,
  createCherryKissSceneMotionPreset,
  createEditorialDocV2,
  editorialDocToSceneMotionProject,
  listEditorialPacks,
  renderEditorialDocHtml,
  renderEditorialDocSvg,
  type EditorialLayerDocV2 as Doc,
  type EditorialLayerNodeV2 as Layer,
  type EditorialPackTemplateId as Id,
  type Live2DParamState,
  type StyleDnaProfileV1,
} from '@kaiwu/graphic-engine/editorial';
import { evaluateLive2DState } from '@kaiwu/graphic-engine/editorial-motion';
import {
  createCherryKissRig,
  createHeadRigPreset,
  parsePsdBuffer,
  psdToLive2DMeshLayers,
  singleImageToLive2DMeshLayers,
  type SceneMotionProjectV1,
} from '@kaiwu/live2d-runtime';
import { ArrowDown, ArrowUp, Eye, EyeOff, Lock, Moon, Sun, Trash2, Unlock } from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import cyberbackground from '../../../../../assets/v37/editorial/headrig-cyber/parts/00_background.png?inline';
import cyberrearHair from '../../../../../assets/v37/editorial/headrig-cyber/parts/01_rear_hair.png?inline';
import cyberhairShadowPatch from '../../../../../assets/v37/editorial/headrig-cyber/parts/02_hair_shadow_patch.png?inline';
import cyberbody from '../../../../../assets/v37/editorial/headrig-cyber/parts/03_body.png?inline';
import cyberfaceBase from '../../../../../assets/v37/editorial/headrig-cyber/parts/04_face_base.png?inline';
import cybermouth from '../../../../../assets/v37/editorial/headrig-cyber/parts/05_mouth.png?inline';
import cyberhairSideL from '../../../../../assets/v37/editorial/headrig-cyber/parts/12_hair_side_l.png?inline';
import cyberhairSideR from '../../../../../assets/v37/editorial/headrig-cyber/parts/13_hair_side_r.png?inline';
import cyberhairFront from '../../../../../assets/v37/editorial/headrig-cyber/parts/14_hair_front.png?inline';
import cyberheadwear from '../../../../../assets/v37/editorial/headrig-cyber/parts/15_headwear.png?inline';
import cyberbrowL from '../../../../../assets/v37/editorial/headrig-cyber/sides/brow_L.png?inline';
import cyberbrowR from '../../../../../assets/v37/editorial/headrig-cyber/sides/brow_R.png?inline';
import cybereyeHighlightL from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_highlight_L.png?inline';
import cybereyeHighlightR from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_highlight_R.png?inline';
import cybereyeIrisL from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_iris_L.png?inline';
import cybereyeIrisR from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_iris_R.png?inline';
import cybereyeLowerLashL from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_lower_lash_L.png?inline';
import cybereyeLowerLashR from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_lower_lash_R.png?inline';
import cybereyeScleraL from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_sclera_L.png?inline';
import cybereyeScleraR from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_sclera_R.png?inline';
import cybereyeUpperLashL from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_upper_lash_L.png?inline';
import cybereyeUpperLashR from '../../../../../assets/v37/editorial/headrig-cyber/sides/eye_upper_lash_R.png?inline';
import cyberheadwearL from '../../../../../assets/v37/editorial/headrig-cyber/sides/headwear_L.png?inline';
import cyberheadwearR from '../../../../../assets/v37/editorial/headrig-cyber/sides/headwear_R.png?inline';
import png0 from '../../../../../assets/v37/editorial/chronos-wings.png?inline';
import png1 from '../../../../../assets/v37/editorial/fracture-bust.png?inline';
import png2 from '../../../../../assets/v37/editorial/packs/crow-wings.png?inline';
import png3 from '../../../../../assets/v37/editorial/packs/cyber-suit.png?inline';
import png4 from '../../../../../assets/v37/editorial/packs/ink-branch.png?inline';
import png5 from '../../../../../assets/v37/editorial/packs/seashell-line.png?inline';
import png6 from '../../../../../assets/v37/editorial/packs/shrine-palace.png?inline';
import png7 from '../../../../../assets/v37/editorial/packs/statue-hands.png?inline';
import sceneblink from '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-blink.png?inline';
import scenedepth from '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-depth.png?inline';
import scenemasks from '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-masks.png?inline';
import scenemaster from '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-master.png?inline';
import scenemouth from '../../../../../assets/v37/editorial/scene-motion/cherry-kiss-mouth.png?inline';
import iris from '../../../../../assets/v37/editorial/scene-motion/eye-iris.png?inline';
import lowerLash from '../../../../../assets/v37/editorial/scene-motion/eye-lower-lash.png?inline';
import sclera from '../../../../../assets/v37/editorial/scene-motion/eye-sclera.png?inline';
import upperLash from '../../../../../assets/v37/editorial/scene-motion/eye-upper-lash.png?inline';
import { CharacterStage } from '../../components/CharacterStage.js';
import { hasLocalGuide } from '../character/localGuide';
import { useOptionalShellHost } from '../../lib/pending-changeset.js';
import { TimelineEditor } from '../motion/TimelineEditor.js';
import HeadRigCanvas from './HeadRigCanvas';
import Stage, { draw, record, type StageApi } from './LayerCanvasStage';
import Inspector, { MeshPanel, blends } from './LayerInspectorPanel';
import SceneMotionCanvas from './SceneMotionCanvas';
import Lab from './StyleDnaLabPanel';
import {
  commitTimelineDemoSnapshot,
  createCharacterStageDemo,
  createTimelineDemoState,
  type CharacterStageDemoBundle,
} from './motionStagePresets';
import { estimateMask } from './sceneImport';
import './editorial.css';

export type { Doc, Layer, Live2DParamState, StyleDnaProfileV1 };

const cyber = () =>
  createHeadRigPreset('cyber-rain-live2d', {
    'parts/00_background.png': cyberbackground,
    'parts/01_rear_hair.png': cyberrearHair,
    'parts/02_hair_shadow_patch.png': cyberhairShadowPatch,
    'parts/03_body.png': cyberbody,
    'parts/04_face_base.png': cyberfaceBase,
    'parts/05_mouth.png': cybermouth,
    'sides/eye_sclera_L.png': cybereyeScleraL,
    'sides/eye_sclera_R.png': cybereyeScleraR,
    'sides/eye_iris_L.png': cybereyeIrisL,
    'sides/eye_iris_R.png': cybereyeIrisR,
    'sides/eye_highlight_L.png': cybereyeHighlightL,
    'sides/eye_highlight_R.png': cybereyeHighlightR,
    'sides/eye_upper_lash_L.png': cybereyeUpperLashL,
    'sides/eye_upper_lash_R.png': cybereyeUpperLashR,
    'sides/eye_lower_lash_L.png': cybereyeLowerLashL,
    'sides/eye_lower_lash_R.png': cybereyeLowerLashR,
    'sides/brow_L.png': cyberbrowL,
    'sides/brow_R.png': cyberbrowR,
    'parts/12_hair_side_l.png': cyberhairSideL,
    'parts/13_hair_side_r.png': cyberhairSideR,
    'parts/14_hair_front.png': cyberhairFront,
    'parts/15_headwear.png': cyberheadwear,
    'sides/headwear_L.png': cyberheadwearL,
    'sides/headwear_R.png': cyberheadwearR,
  });

const createCherryScene = () =>
  createCherryKissSceneMotionPreset({
    sclera,
    iris,
    upperLash,
    lowerLash,
    master: scenemaster,
    depth: scenedepth,
    masks: scenemasks,
    blink: sceneblink,
    mouth: scenemouth,
  });

const catalog = listEditorialPacks();
const bitmaps: Record<string, string> = {
  'chronos-wings': png0,
  'fracture-bust': png1,
  'crow-wings': png2,
  'cyber-suit': png3,
  'ink-branch': png4,
  'seashell-line': png5,
  'shrine-palace': png6,
  'statue-hands': png7,
};
const families: Record<Doc['family'], string> = {
  ark: '舟式美学',
  collage: '概念拼贴',
  live2d: 'Live2D',
};

const LEGACY_TEMPLATE_REDIRECTS: Readonly<Record<string, Id>> = {
  'anime-duality': 'live2d-cherry-kiss',
  'kinetic-collage': 'collage-yellow-vinyl',
};

const EXPORT_LABELS: Readonly<Record<string, string>> = {
  png: '导出 PNG',
  svg: '导出 SVG',
  html: '导出离线动态 HTML',
  webm: '导出 WebM',
  json: '导出工程 JSON',
};

const MOTION_MODE_TABS = [
  ['scene-motion', '氛围壁纸（深度视差）'],
  ['headrig', '活头模 2.5D · HeadRig / SkullSurface'],
  ['character', '角色舞台'],
  ['timeline', '多轨时间轴'],
] as const;

function master(id: Id): Doc {
  const seed = createEditorialDocV2(id, id === 'live2d-cherry-kiss' ? { aspect: '21:9' } : {});
  for (const key of Object.keys(seed.assets)) {
    if (bitmaps[key]) seed.assets[key] = bitmaps[key]!;
  }
  return seed;
}

function preview(doc: Doc): string {
  return renderEditorialDocSvg(doc).replace(/<metadata[^>]*>[\s\S]*?<\/metadata>/, '');
}

const thumbs = new Set<() => void>();
let pendingThumb = false;

function queueThumb() {
  if (pendingThumb || !thumbs.size) return;
  pendingThumb = true;
  requestAnimationFrame(() => {
    const next = () => {
      pendingThumb = false;
      const job = thumbs.values().next().value;
      if (job) {
        thumbs.delete(job);
        job();
      }
      queueThumb();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(next, { timeout: 350 });
    else setTimeout(next, 16);
  });
}

const Thumb = memo(({ id, active }: { id: Id; active: boolean }) => {
  const el = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = el.current!;
    let url = '';
    const render = () => {
      url = URL.createObjectURL(new Blob([preview(master(id))], { type: 'image/svg+xml' }));
      img.src = url;
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        thumbs.add(render);
        queueThumb();
        observer.disconnect();
      }
    });
    if (active) render();
    else observer.observe(img);
    return () => {
      observer.disconnect();
      thumbs.delete(render);
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, active]);
  return <img alt="" ref={el} decoding="async" />;
});

function save(data: Blob | string, name: string, type = 'application/json') {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

async function pixels(file: File): Promise<HTMLCanvasElement> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
    throw Error('INVALID_IMAGE · 需要 PNG / JPG / WebP');
  }
  const img = await createImageBitmap(file).catch(() => {
    throw Error('INVALID_IMAGE · 图片损坏');
  });
  const canvas = document.createElement('canvas');
  const scale = Math.min(
    1,
    4096 / Math.max(img.width, img.height),
    Math.sqrt(8000000 / (img.width * img.height)),
  );
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas;
}

async function analyze(file: File) {
  const canvas = await pixels(file);
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return analyzeReferenceStyle(
    canvas.width,
    canvas.height,
    new Uint8Array(
      canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.buffer,
    ),
    Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join(''),
  );
}

const read = async (f: File) => (await pixels(f)).toDataURL();

const services = {
  save,
  read,
  analyze,
  compose: composeFromStyleDna,
  matte: autoMattePngDataUri,
  catalog,
  preview,
  evaluateLive2DState,
};
export type Services = typeof services;

async function renderStageToCanvas(doc: Doc, api: StageApi): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = doc.width;
  canvas.height = doc.height;
  if (doc.live2d) {
    await api.ready;
    canvas.getContext('2d')!.drawImage(api.canvas(), 0, 0, canvas.width, canvas.height);
  } else {
    await draw(canvas, api.snapshot());
  }
  return canvas;
}

type StudioProps = { initialId: string | null; standalone?: boolean; close?: () => void };
type MotionSubMode = 'none' | 'scene-motion' | 'headrig' | 'character' | 'timeline';

function resolveInitialMotionMode(
  standalone: boolean | undefined,
  activeLens: string | undefined,
  activeSubMode: string | null | undefined,
): MotionSubMode {
  if (standalone || activeLens !== 'motion') return 'none';
  if (
    activeSubMode === 'headrig' ||
    activeSubMode === 'character' ||
    activeSubMode === 'timeline'
  ) {
    return activeSubMode;
  }
  return 'scene-motion';
}

/* ============================================================================
 * 内部扁平无状态子视图（消除深层嵌套三元表达式）
 * ========================================================================== */

function CharacterMotionSubstage({
  visual,
  demo,
  events,
  onSelectVisual,
  onRevoke,
  onReissue,
  onRecordEvent,
}: {
  readonly visual: 'local-demo' | 'still';
  readonly demo: CharacterStageDemoBundle;
  readonly events: readonly string[];
  readonly onSelectVisual: (mode: 'local-demo' | 'still') => void;
  readonly onRevoke: () => void;
  readonly onReissue: () => void;
  readonly onRecordEvent: (label: string) => void;
}) {
  return (
    <div className="sm-layout ed-motion-substage" data-motion-substage="character">
      <div className="sm-stage">
        <div className="ed-caption">
          <strong>角色讲解舞台</strong>
          <span className="ed-backend" data-backend={visual === 'local-demo' ? 'local-svg' : 'still'}>
            {visual === 'local-demo' ? '小禾 · 本地演示' : '静态预览'}
          </span>
        </div>
        <div className="ed-motion-card">
          <CharacterStage
            scene={demo.scene}
            sceneId={demo.sceneId}
            grant={demo.grant}
            still={
              <div className="ed-character-still" role="img" aria-label="产品静态预览">
                <strong>开物 v3.7 角色静态稿</strong>
                <small>授权撤回或开启减少动效时自动回退</small>
              </div>
            }
            product={<strong>开物单壳 · 角色联动示范</strong>}
            onEvent={(evt) =>
              onRecordEvent(`${evt.action} (${Math.round(evt.sourceUs / 1000)}ms)`)
            }
          />
        </div>
      </div>
      <aside className="sm-tools">
        <b>角色舞台控制</b>
        {!hasLocalGuide && <p>未安装本地角色素材，仅支持静态预览。</p>}
        <section>
          <button
            type="button"
            aria-pressed={visual === 'local-demo'}
            disabled={!hasLocalGuide}
            onClick={() => onSelectVisual('local-demo')}
          >
            本地矢量演示
          </button>
          <button
            type="button"
            aria-pressed={visual === 'still'}
            onClick={() => onSelectVisual('still')}
          >
            静态展示回退
          </button>
        </section>
        <button type="button" onClick={onRevoke}>
          模拟撤回舞台授权
        </button>
        <button type="button" onClick={onReissue}>
          重新签发演示授权
        </button>
        <b>最近舞台事件</b>
        {events.length === 0 ? (
          <small>点击“问候”查看角色事件回执。</small>
        ) : (
          <ul className="ed-event-list">
            {events.map((item, idx) => (
              <li key={`${item}-${idx}`}>{item}</li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function TimelineMotionSubstage({
  timelineDemo,
  targetId,
  projection,
  onSelectTarget,
  onCommitCandidate,
  onReset,
}: {
  readonly timelineDemo: ReturnType<typeof createTimelineDemoState>;
  readonly targetId: string;
  readonly projection: Eu3Projection;
  readonly onSelectTarget: (id: string) => void;
  readonly onCommitCandidate: (
    next: ReturnType<typeof commitTimelineDemoSnapshot>,
  ) => void;
  readonly onReset: () => void;
}) {
  return (
    <div className="sm-layout ed-motion-substage" data-motion-substage="timeline">
      <div className="sm-stage">
        <div className="ed-caption">
          <strong>多轨时间轴试算舞台</strong>
          <span>
            修订 r{timelineDemo.snapshot.motion.revision} ·{' '}
            {timelineDemo.snapshot.doc.project.timelines[0]?.tracks.length ?? 0} 条轨道
          </span>
          <span className="ed-backend" data-backend="offline-clock">
            30 fps · 4.0s
          </span>
        </div>
        <div className="ed-motion-card ed-motion-card--timeline">
          <div className="ed-timeline-targets" role="group" aria-label="选择目标图层">
            {timelineDemo.snapshot.doc.project.layers.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={targetId === item.id}
                onClick={() => onSelectTarget(item.id)}
              >
                {item.id} ({item.kind})
              </button>
            ))}
          </div>
          <TimelineEditor
            snapshot={timelineDemo.snapshot}
            scope={timelineDemo.scope}
            selection={{ boardId: 'stage-main', ids: [targetId] }}
            onSave={async ({ candidate }) => {
              const next = commitTimelineDemoSnapshot(candidate);
              onCommitCandidate(next);
              return next.snapshot;
            }}
          />
        </div>
      </div>
      <aside className="sm-tools">
        <b>EU 3.0 轨道投影</b>
        <p>
          当前多轨时间轴直接投影为 {projection.units.length} 个 EU 3.0 单元，支持实时关键帧试算与轨锁保护。
        </p>
        <div className="ed-eu3-mini-list">
          {projection.units.map((unit) => (
            <div key={unit.identity.eid} className="ed-eu3-mini-row">
              <i className="ed-eu3-dot" data-eu3-bucket={toEu3VisualBucket(unit.guard.status)} />
              <span>{unit.displayName}</span>
              <small>{EU3_META_SLOT_LABELS[unit.metaSlot]}</small>
            </div>
          ))}
        </div>
        <button type="button" onClick={onReset}>
          重置时间轴试算数据
        </button>
      </aside>
    </div>
  );
}

function EditorialLayerSidebar({
  doc,
  family,
  selectedLayer,
  eu3UnitByLayerId,
  onSelectFamily,
  onOpenPack,
  onAddLayer,
  onUploadImageLayer,
  onResetDoc,
  onSelectLayer,
  onPatchLayer,
  onStackLayer,
}: {
  readonly doc: Doc;
  readonly family: Doc['family'];
  readonly selectedLayer: Layer | undefined;
  readonly eu3UnitByLayerId: ReadonlyMap<string, Eu3Unit>;
  readonly onSelectFamily: (f: Doc['family']) => void;
  readonly onOpenPack: (id: Id) => void;
  readonly onAddLayer: (kind: Layer['kind'], name: string) => void;
  readonly onUploadImageLayer: (file: File) => void;
  readonly onResetDoc: () => void;
  readonly onSelectLayer: (id: string) => void;
  readonly onPatchLayer: (layer: Layer, patch: Partial<Layer>) => void;
  readonly onStackLayer: (layer: Layer, step: number) => void;
}) {
  return (
    <aside className="ed-left">
      <nav>
        {(Object.keys(families) as Doc['family'][]).map((k) => (
          <button
            type="button"
            key={k}
            data-family={k}
            aria-pressed={family === k}
            onClick={() => onSelectFamily(k)}
          >
            {families[k]} ({catalog.filter((p) => p.family === k).length})
          </button>
        ))}
      </nav>
      <div className="ed-catalog">
        {catalog
          .filter((p) => p.family === family)
          .map((p) => (
            <button
              type="button"
              key={p.id}
              data-pack={p.id}
              title={p.title}
              aria-pressed={p.id === doc.templateId}
              onClick={() => onOpenPack(p.id)}
            >
              <Thumb id={p.id} active={doc.templateId === p.id} />
              <span>{p.title}</span>
            </button>
          ))}
      </div>
      <div className="ed-actions">
        <button type="button" onClick={() => onAddLayer('text-block', '文字层')}>
          ＋文字层
        </button>
        <button type="button" onClick={() => onAddLayer('accent-plate', '色块层')}>
          ＋色块层
        </button>
        <label className="ed-file">
          ＋图片层
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onUploadImageLayer(file);
            }}
          />
        </label>
        <button type="button" onClick={onResetDoc}>
          重置
        </button>
      </div>
      <div className="ed-stack">
        {[...doc.layers].reverse().map((l, i) => {
          const unit = eu3UnitByLayerId.get(l.id);
          const bucket = unit ? toEu3VisualBucket(unit.guard.status) : 'unevaluated';
          const slotLabel = unit ? EU3_META_SLOT_LABELS[unit.metaSlot] : l.euRole;
          return (
            <div
              key={l.id}
              data-row={l.id}
              data-selected={l === selectedLayer}
              data-locked={l.locked ? 'true' : undefined}
              onClick={() => onSelectLayer(l.id)}
            >
              <button
                type="button"
                title={l.visible ? '隐藏' : '显示'}
                onClick={(e) => {
                  e.stopPropagation();
                  onPatchLayer(l, { visible: !l.visible });
                }}
              >
                {l.visible ? <Eye /> : <EyeOff />}
              </button>
              <button type="button" className="ed-name" title={l.name}>
                <span className="ed-name__title">
                  <i
                    className="ed-eu3-dot"
                    data-eu3-bucket={bucket}
                    title={unit ? `${EU3_VISUAL_BUCKET_META[bucket].labelZh} · ${unit.guard.reason}` : ''}
                  />
                  {l.name}
                </span>
                <small>
                  <em className="ed-slot-tag">{slotLabel}</em> · {blends[l.blendMode]} · {l.kind}
                </small>
              </button>
              <button
                type="button"
                title="上移"
                disabled={l.locked || !i}
                onClick={(e) => {
                  e.stopPropagation();
                  onStackLayer(l, 1);
                }}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                title="下移"
                disabled={l.locked || i === doc.layers.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  onStackLayer(l, -1);
                }}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                title={l.locked ? '解锁' : '锁定'}
                className={l.locked ? 'ed-lock-btn--active' : undefined}
                onClick={(e) => {
                  e.stopPropagation();
                  onPatchLayer(l, { locked: !l.locked });
                }}
              >
                {l.locked ? <Lock /> : <Unlock />}
              </button>
              <button
                type="button"
                title="删除"
                disabled={l.locked}
                onClick={(e) => {
                  e.stopPropagation();
                  onStackLayer(l, 0);
                }}
              >
                <Trash2 />
              </button>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

/* ============================================================================
 * 主工作室组件
 * ========================================================================== */

export default function EditorialStudio({ initialId, standalone, close }: StudioProps) {
  const shellHost = useOptionalShellHost();
  const initialTemplateId: Id =
    catalog.find((p) => p.id === initialId)?.id ??
    (initialId ? LEGACY_TEMPLATE_REDIRECTS[initialId] : undefined) ??
    'ark-chronos';

  const [doc, setDoc] = useState(() => master(initialTemplateId));
  const currentDocRef = useRef(doc);
  currentDocRef.current = doc;

  const [standaloneTheme, setStandaloneTheme] = useState<'light' | 'dark'>('light');
  const [motionMode, setMotionMode] = useState<MotionSubMode>(() =>
    resolveInitialMotionMode(standalone, shellHost?.activeLens, shellHost?.activeSubMode),
  );
  const [character, setCharacter] = useState(cyber);
  const [scene, setScene] = useState<SceneMotionProjectV1 | undefined>(() =>
    resolveInitialMotionMode(standalone, shellHost?.activeLens, shellHost?.activeSubMode) !== 'none'
      ? createCherryScene()
      : undefined,
  );
  const previousScene = useRef<SceneMotionProjectV1 | undefined>(undefined);
  const [timelineDemo, setTimelineDemo] = useState(() => createTimelineDemoState());
  const [timelineTargetId, setTimelineTargetId] = useState<string>('title-layer');
  const [characterVisual, setCharacterVisual] = useState<'local-demo' | 'still'>(hasLocalGuide ? 'local-demo' : 'still');
  const [characterDemo, setCharacterDemo] = useState<CharacterStageDemoBundle>(() =>
    createCharacterStageDemo(characterVisual),
  );
  const [characterEvents, setCharacterEvents] = useState<string[]>([]);
  const [lab, showLab] = useState<boolean>(
    () =>
      !standalone &&
      shellHost?.activeLens === 'editorial' &&
      shellHost.activeSubMode === 'style-dna',
  );
  const [selected, select] = useState('');
  const [family, setFamily] = useState(doc.family);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const history = useRef<{ past: Doc[]; future: Doc[] }>({ past: [], future: [] }).current;
  const stage = useRef<StageApi | null>(null);
  const baseDocRef = useRef(doc);

  const sceneActive = motionMode !== 'none';
  const live = Boolean(doc.live2d);
  const selectedLayer = doc.layers.find((l) => l.id === selected);

  useEffect(() => () => characterDemo.revoke(), [characterDemo]);

  useEffect(() => {
    if (standalone || !shellHost) return;
    if (shellHost.activeLens === 'motion') {
      setMotionMode(resolveInitialMotionMode(false, 'motion', shellHost.activeSubMode));
      setScene((prev) => prev ?? previousScene.current ?? createCherryScene());
      showLab(false);
    } else if (shellHost.activeLens === 'editorial') {
      setMotionMode('none');
      setScene(undefined);
      if (shellHost.activeSubMode === 'style-dna') showLab(true);
      else if (shellHost.activeSubMode === 'templates') showLab(false);
    }
  }, [standalone, shellHost?.activeLens, shellHost?.activeSubMode]);

  function openMotionSubMode(next: Exclude<MotionSubMode, 'none'>) {
    setScene((prev) => prev ?? previousScene.current ?? createCherryScene());
    setMotionMode(next);
    showLab(false);
    if (!standalone && shellHost) {
      if (shellHost.activeLens !== 'motion') shellHost.setActiveLens('motion', { subMode: next });
      else shellHost.setActiveSubMode(next);
    }
  }

  function enterEditorialSubMode(subMode: 'templates' | 'style-dna') {
    setMotionMode('none');
    setScene(undefined);
    showLab(subMode === 'style-dna');
    if (!standalone && shellHost && shellHost.activeLens !== 'editorial') {
      shellHost.setActiveLens('editorial', { subMode });
    }
  }

  function convertToSceneMotion(canvas: HTMLCanvasElement, title = doc.title, smart = false) {
    const { width, height } = canvas;
    const rgba = canvas.getContext('2d')!.getImageData(0, 0, width, height);
    const project: SceneMotionProjectV1 = editorialDocToSceneMotionProject(
      { ...doc, width, height, title },
      canvas.toDataURL(),
      rgba,
    );
    if (smart) project.assets[project.maskMapKey] = estimateMask(rgba);
    setScene(project);
    setMotionMode('scene-motion');
    if (!standalone && shellHost && shellHost.activeLens !== 'motion') {
      shellHost.setActiveLens('motion', { subMode: 'scene-motion' });
    }
  }

  const eu3Projection = useMemo<Eu3Projection>(() => {
    if (motionMode === 'headrig') return projectHeadRigToEu3(character);
    if (motionMode === 'scene-motion' && scene) return projectSceneMotionToEu3(scene);
    if (motionMode === 'timeline') {
      return projectGraphicToEu3(timelineDemo.snapshot.doc, {
        layerDisplayNames: {
          'title-layer': '主标题动态层',
          'subject-layer': '主体保护层',
          'accent-layer': '朱砂色带饰件',
        },
        boardLabels: { 'stage-main': '多轨时间轴画布' },
      });
    }
    if (motionMode === 'character') {
      return projectShellLensToEu3({
        activeLens: 'motion',
        theme: shellHost?.theme ?? standaloneTheme,
        activeProjectId: characterDemo.sceneId,
        activeProjectTitle: hasLocalGuide ? '角色讲解舞台 · 小禾' : '角色讲解舞台',
      });
    }
    try {
      const checked = assertEditorialDocV2(doc);
      return projectEditorialV2ToEu3(doc, {
        audit: {
          ok: true,
          issues: [],
          warnings: checked.warnings.map((w) => ({
            code: w.code,
            message: w.message,
            layerId: w.layerId,
          })),
        },
      });
    } catch (e) {
      return projectEditorialV2ToEu3(doc, {
        audit: {
          ok: false,
          issues: [{ code: 'DOC_INVALID', message: e instanceof Error ? e.message : String(e) }],
        },
      });
    }
  }, [
    motionMode,
    character,
    scene,
    timelineDemo,
    characterDemo.sceneId,
    doc,
    shellHost?.theme,
    standaloneTheme,
  ]);

  const eu3Summary = useMemo(() => summarizeEu3EpistemicBucket(eu3Projection), [eu3Projection]);
  const eu3UnitByLayerId = useMemo(() => {
    const map = new Map<string, Eu3Unit>();
    const prefix = `${doc.docId}:`;
    for (const unit of eu3Projection.units) {
      if (unit.identity.eid.startsWith(prefix)) {
        map.set(unit.identity.eid.slice(prefix.length), unit);
      }
    }
    return map;
  }, [doc.docId, eu3Projection]);
  const selectedEu3Unit = selectedLayer ? (eu3UnitByLayerId.get(selectedLayer.id) ?? null) : null;

  useEffect(() => {
    if (standalone || !shellHost) return;
    const lensKey = motionMode === 'none' ? 'editorial' : 'motion';
    shellHost.registerLensEu3Projection(lensKey, eu3Projection);
    return () => shellHost.registerLensEu3Projection(lensKey, null);
  }, [standalone, shellHost, motionMode, eu3Projection]);

  useEffect(() => {
    if (standalone || !shellHost || motionMode !== 'none') return;
    const targetEid = selected ? `${doc.docId}:${selected}` : eu3Projection.rootEid;
    if (shellHost.selectedEu3Eid !== targetEid) shellHost.setSelectedEu3Eid(targetEid);
  }, [standalone, shellHost, motionMode, selected, doc.docId, eu3Projection.rootEid]);

  useEffect(() => {
    if (standalone || !shellHost?.selectedEu3Eid || motionMode !== 'none') return;
    const prefix = `${doc.docId}:`;
    if (shellHost.selectedEu3Eid.startsWith(prefix)) {
      const nextLayerId = shellHost.selectedEu3Eid.slice(prefix.length);
      if (nextLayerId !== selected && doc.layers.some((l) => l.id === nextLayerId)) {
        select(nextLayerId);
      }
    }
  }, [standalone, shellHost?.selectedEu3Eid, motionMode, doc.docId, doc.layers, selected]);

  useEffect(() => {
    if (selectedLayer) {
      document
        .querySelector('.kw-editorial-studio [data-selected=true]')
        ?.scrollIntoView({ block: 'nearest' });
    }
  }, [selected, selectedLayer]);

  function pick(id: string) {
    select(id);
    if (id) showLab(false);
  }

  function attempt(fn: () => unknown) {
    setError('');
    try {
      Promise.resolve(fn()).catch((e) => setError(String(e)));
    } catch (e) {
      setError(String(e));
    }
  }

  function commit(next: Doc, id = selected) {
    if (currentDocRef.current !== doc) throw Error('文档已更改，请重新执行此操作');
    assertEditorialDocV2(next);
    if (next.live2d) {
      const rig = next.live2d;
      if (
        rig.mode !== 'procedural-layered' ||
        rig.rigId !== 'cherry-kiss-v1' ||
        rig.durationSec > 120 ||
        !rig.partBindings ||
        !Array.isArray(rig.tracks)
      ) {
        throw Error('INVALID_RIG');
      }
      evaluateLive2DState(rig, 0);
    }
    history.past.push(doc);
    if (history.past.length > 60) history.past.shift();
    history.future = [];
    setDoc(next);
    select(id);
    setError('');
  }

  function undo(redo = false) {
    const next = (redo ? history.future : history.past).pop();
    if (next) {
      (redo ? history.past : history.future).push(doc);
      setDoc(next);
      setFamily(next.family);
      setError('');
    }
  }

  function changeLayer(target: Layer, patch: Partial<Layer>, assets = doc.assets) {
    attempt(() =>
      commit(
        { ...doc, assets, layers: doc.layers.map((x) => (x === target ? { ...x, ...patch } : x)) },
        target.id,
      ),
    );
  }

  function stackLayer(target: Layer, step: number) {
    if (target.locked) return;
    const layers = [...doc.layers];
    const idx = layers.indexOf(target);
    layers.splice(idx, 1);
    if (step) layers.splice(idx + step, 0, target);
    attempt(() => commit({ ...doc, layers }, step ? target.id : ''));
  }

  function addLayer(kind: Layer['kind'], name: string, uri?: string) {
    const id = 'user_' + crypto.randomUUID();
    const node: Layer = {
      id,
      name,
      kind,
      euRole: 'fgTypography',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'normal',
      transform: {
        x: 0.5,
        y: 0.5,
        width: 0.5,
        height: uri ? 0.5 : 0.15,
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
      },
      props: uri
        ? { assetKey: id, auto: false }
        : kind === 'text-block'
          ? { text: '新标题', fontSize: 88, color: '#ffffff' }
          : { color: doc.palette.accent },
    };
    commit(
      {
        ...doc,
        layers: [...doc.layers, node],
        assets: uri ? { ...doc.assets, [id]: uri } : doc.assets,
      },
      id,
    );
    showLab(false);
  }

  function openDoc(next: Doc) {
    const resolved =
      next.family === 'live2d' && !next.live2d ? { ...next, live2d: createCherryKissRig() } : next;
    commit(resolved, '');
    baseDocRef.current = resolved;
    setFamily(resolved.family);
    showLab(false);
  }

  async function importArt(file: File) {
    const psd = /\.psd$/i.test(file.name)
      ? await parsePsdBuffer(new Uint8Array(await file.arrayBuffer()))
      : null;
    const image = psd ? null : await pixels(file);
    const { width, height } = psd ?? image!;
    const model = psd
      ? psdToLive2DMeshLayers(psd)
      : singleImageToLive2DMeshLayers(image!.toDataURL(), width, height);
    if (!model.layers.length) throw Error('INVALID_PSD · 无可用像素层');

    const layers: Layer[] = (psd ? model.layers : model.layers.slice(0, 1)).map((m) => {
      const b = m.bounds;
      return {
        id: m.assetKey,
        name: psd ? m.name || m.id : file.name,
        kind: 'subject-image',
        euRole: 'midSubject',
        visible: m.visible,
        locked: false,
        opacity: m.opacity,
        blendMode: m.blendMode === 'add' ? 'screen' : m.blendMode,
        transform: {
          x: b.x + b.width / 2,
          y: b.y + b.height / 2,
          width: Math.max(0.02, b.width),
          height: Math.max(0.02, b.height),
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
        },
        props: {
          assetKey: m.assetKey,
          fit: 'stretch',
          auto: false,
          ...(psd
            ? {
                meshRole: m.role,
                deformPreset: m.deformPreset,
                swayAmplitude: m.swayAmplitude,
                meshWidth: Math.min(1, b.width / 0.02),
                meshHeight: Math.min(1, b.height / 0.02),
              }
            : { singleRig: true }),
        },
      };
    });

    const targetRatio = width / height;
    const aspect = (Object.keys(DOC_V2_DIMENSIONS) as Doc['aspect'][]).sort((a, b) => {
      const diff = (d: (typeof DOC_V2_DIMENSIONS)[Doc['aspect']]) =>
        Math.abs(d.width / d.height - targetRatio);
      return diff(DOC_V2_DIMENSIONS[a]) - diff(DOC_V2_DIMENSIONS[b]);
    })[0]!;

    openDoc({
      ...master('live2d-cherry-kiss'),
      docId: 'live-' + crypto.randomUUID(),
      title: file.name,
      width,
      height,
      aspect,
      layers,
      assets: model.assets,
    });
    if (psd?.skippedUnsupportedLayers.length) {
      setError(
        '已跳过 ' + psd.skippedUnsupportedLayers.map((x) => `${x.name} ${x.reason}`).join('、'),
      );
    }
  }

  async function importFile(file: File) {
    const next: Doc = JSON.parse(await file.text());
    const audit = assertEditorialDocV2(next);
    if (audit.warnings.some((w) => w.code === 'MISSING_SUBJECT_ASSET')) {
      throw Error('MISSING_SUBJECT_ASSET');
    }
    await Promise.all(
      Object.values(next.assets).map(async (uri) => {
        const img = new Image();
        img.src = uri;
        await img.decode().catch(() => {
          throw Error('INVALID_IMAGE');
        });
      }),
    );
    preview(next);
    openDoc(next);
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (sceneActive || busy) return;
      if ((e.target as HTMLElement).matches('input,textarea,select,[contenteditable]')) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey && (k === 'z' || k === 'y')) {
        e.preventDefault();
        undo(k === 'y' || e.shiftKey);
        return;
      }
      if (!selectedLayer || selectedLayer.locked) return;
      if (k === 'delete') stackLayer(selectedLayer, 0);
      else if (k.startsWith('arrow')) {
        e.preventDefault();
        const t = selectedLayer.transform;
        changeLayer(selectedLayer, {
          transform: {
            ...t,
            x: t.x + (Number(k === 'arrowright') - Number(k === 'arrowleft')) / doc.width,
            y: t.y + (Number(k === 'arrowdown') - Number(k === 'arrowup')) / doc.height,
          },
        });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  function exportOutput(ext: string) {
    attempt(async () => {
      const name = `${doc.docId}.${ext}`;
      if (ext === 'json') return save(JSON.stringify(doc), name);
      const api = stage.current!;
      if (doc.live2d) await api.ready;
      if (ext === 'html') {
        return save(doc.live2d ? api.html() : renderEditorialDocHtml(doc), name, 'text/html');
      }
      if (ext === 'svg') {
        return save(doc.live2d ? api.snapshot() : renderEditorialDocSvg(doc), name, 'image/svg+xml');
      }
      if (ext === 'webm') {
        setBusy(true);
        try {
          save(await record(doc, api.canvas(), api.frame), name);
        } finally {
          api.restore();
          setBusy(false);
        }
        return;
      }
      const canvas = await renderStageToCanvas(doc, api);
      save(
        await new Promise<Blob>((ok, no) =>
          canvas.toBlob((b) => (b ? ok(b) : no(Error('PNG_ENCODE_FAILED')))),
        ),
        name,
      );
    });
  }

  function enableCharacterLive2D() {
    attempt(() => {
      const target =
        selectedLayer?.kind === 'subject-image'
          ? selectedLayer
          : doc.layers.find(
              (l) => l.kind === 'subject-image' && doc.assets[String(l.props.assetKey)],
            );
      if (!target || !doc.assets[String(target.props.assetKey)]) {
        throw Error('请先添加并选择角色图片层');
      }
      commit(
        {
          ...doc,
          live2d: createCherryKissRig(),
          layers: doc.layers.map((l) =>
            l === target ? { ...l, props: { ...l.props, singleRig: true } } : l,
          ),
        },
        target.id,
      );
    });
  }

  function renderMainWorkspace() {
    if (motionMode === 'headrig') {
      return (
        <HeadRigCanvas
          cyber={cyber}
          project={character}
          change={setCharacter}
          save={save}
          attempt={attempt}
        />
      );
    }
    if (motionMode === 'scene-motion' && scene) {
      return (
        <SceneMotionCanvas
          project={scene}
          save={save}
          attempt={attempt}
          busy={setBusy}
          remember={(p) => {
            previousScene.current = p;
          }}
          replace={setScene}
          reset={() => setScene(createCherryScene())}
          image={async (f) => convertToSceneMotion(await pixels(f), f.name, true)}
          layered={async (f) => {
            if (f) await importArt(f);
            else if (!live) openDoc(master('live2d-cherry-kiss'));
            enterEditorialSubMode('templates');
          }}
        />
      );
    }
    if (motionMode === 'character') {
      return (
        <CharacterMotionSubstage
          visual={characterVisual}
          demo={characterDemo}
          events={characterEvents}
          onSelectVisual={(nextVisual) => {
            setCharacterVisual(nextVisual);
            setCharacterDemo(createCharacterStageDemo(nextVisual));
          }}
          onRevoke={() => characterDemo.revoke()}
          onReissue={() => setCharacterDemo(createCharacterStageDemo(characterVisual))}
          onRecordEvent={(label) =>
            setCharacterEvents((prev) => [label, ...prev].slice(0, 6))
          }
        />
      );
    }
    if (motionMode === 'timeline') {
      return (
        <TimelineMotionSubstage
          timelineDemo={timelineDemo}
          targetId={timelineTargetId}
          projection={eu3Projection}
          onSelectTarget={setTimelineTargetId}
          onCommitCandidate={setTimelineDemo}
          onReset={() => setTimelineDemo(createTimelineDemoState())}
        />
      );
    }
    return (
      <>
        <EditorialLayerSidebar
          doc={doc}
          family={family}
          selectedLayer={selectedLayer}
          eu3UnitByLayerId={eu3UnitByLayerId}
          onSelectFamily={setFamily}
          onOpenPack={(id) => attempt(() => openDoc(master(id)))}
          onAddLayer={addLayer}
          onUploadImageLayer={(f) => attempt(async () => addLayer('subject-image', f.name, await read(f)))}
          onResetDoc={() =>
            openDoc(
              baseDocRef.current.docId === doc.docId
                ? baseDocRef.current
                : doc.templateId === 'custom-style-created'
                  ? doc
                  : master(doc.templateId),
            )
          }
          onSelectLayer={pick}
          onPatchLayer={changeLayer}
          onStackLayer={stackLayer}
        />
        <Stage
          doc={doc}
          layer={selectedLayer}
          services={services}
          stage={stage}
          attempt={attempt}
          select={pick}
          update={(l) => changeLayer(doc.layers.find((x) => x.id === l.id)!, l)}
          unlock={(l) => changeLayer(l, { locked: false })}
          lockRationale={selectedEu3Unit?.traits.lockGuard?.rationale}
          rig={(live2d) => commit({ ...doc, live2d })}
        />
      </>
    );
  }

  const overallBucketMeta = EU3_VISUAL_BUCKET_META[eu3Summary.overallBucket];
  const exportExtensions = ['png', 'svg', 'html', ...(live ? ['webm'] : []), 'json'];

  return (
    <section
      role="region"
      aria-label="平面与动态工作室"
      className={`kw-editorial-studio${standalone ? ' kw-editorial-studio--standalone' : ''}`}
      data-studio-lens={sceneActive ? 'motion' : 'editorial'}
      data-theme={standalone ? standaloneTheme : undefined}
    >
      <div className="ed-grid" inert={busy}>
        <header>
          <strong>
            开物 <small>v3.7</small>{' '}
            <span>{sceneActive ? '动态插画与角色工坊' : '平面母版与风格 DNA'}</span>
          </strong>
          <nav>
            <button
              type="button"
              aria-pressed={!sceneActive && !lab && !live}
              onClick={() => {
                if (live) openDoc(master('ark-chronos'));
                enterEditorialSubMode('templates');
              }}
            >
              16 套母版复刻
            </button>
            <button
              type="button"
              aria-pressed={!sceneActive && lab}
              onClick={() => enterEditorialSubMode('style-dna')}
            >
              风格识别再创造
            </button>
            <button
              type="button"
              aria-pressed={sceneActive || (!lab && live)}
              data-action="scene-motion"
              onClick={() => !sceneActive && openMotionSubMode('scene-motion')}
            >
              动态插画 · 壁纸工坊
            </button>
          </nav>

          {sceneActive ? (
            <div className="hr-modes" role="group" aria-label="动态子模式">
              {MOTION_MODE_TABS.map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  data-motion-mode={modeId}
                  aria-pressed={motionMode === modeId}
                  onClick={() => {
                    if (modeId === 'scene-motion' && motionMode !== 'scene-motion') {
                      setScene(previousScene.current ?? scene ?? createCherryScene());
                    }
                    openMotionSubMode(modeId);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : (
            <>
              <button
                type="button"
                data-action="to-scene-motion"
                onClick={() =>
                  attempt(async () =>
                    convertToSceneMotion(await renderStageToCanvas(doc, stage.current!)),
                  )
                }
              >
                转动态壁纸
              </button>
              <select
                aria-label="画幅"
                value={doc.aspect}
                onChange={(e) => {
                  const aspect = e.target.value as Doc['aspect'];
                  attempt(() => commit({ ...doc, aspect, ...DOC_V2_DIMENSIONS[aspect] }));
                }}
              >
                {Object.keys(DOC_V2_DIMENSIONS).map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                type="button"
                title="撤销 Ctrl+Z"
                disabled={!history.past.length}
                onClick={() => undo()}
              >
                ↶
              </button>
              <button
                type="button"
                title="重做 Ctrl+Y"
                disabled={!history.future.length}
                onClick={() => undo(true)}
              >
                ↷
              </button>
              <div className="ed-tools">
                {exportExtensions.map((ext) => (
                  <button
                    type="button"
                    key={ext}
                    data-export={ext}
                    onClick={() => exportOutput(ext)}
                  >
                    {EXPORT_LABELS[ext] ?? `导出 ${ext.toUpperCase()}`}
                  </button>
                ))}
                <label className="ed-file">
                  导入工程 JSON
                  <input
                    hidden
                    aria-label="导入工程 JSON"
                    type="file"
                    accept=".json"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) attempt(() => importFile(f));
                    }}
                  />
                </label>
              </div>
            </>
          )}

          <span
            className="ed-eu3-pill"
            data-eu3-bucket={eu3Summary.overallBucket}
            title={`EU 3.0 投影共 ${eu3Summary.totalUnits} 个单元 · 锁区 ${eu3Summary.lockedUnitCount} · 待核缺口 ${eu3Summary.migrationGapCount}`}
          >
            <i className="ed-eu3-dot" data-eu3-bucket={eu3Summary.overallBucket} />
            EU 3.0 · {overallBucketMeta.labelZh}
            {eu3Summary.lockedUnitCount > 0 ? ` · 锁 ${eu3Summary.lockedUnitCount}` : ''}
          </span>
          {standalone && (
            <button
              type="button"
              className="ed-theme-toggle"
              title={standaloneTheme === 'dark' ? '切换宣纸日间主题' : '切换墨夜夜间主题'}
              aria-label="切换宣纸或墨夜主题"
              onClick={() =>
                setStandaloneTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
              }
            >
              {standaloneTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          )}
          {close && (
            <button type="button" aria-label="返回工作台" onClick={close}>
              ✕
            </button>
          )}
        </header>

        {renderMainWorkspace()}

        <aside hidden={sceneActive} className="ed-right">
          {!sceneActive &&
            !lab &&
            (live ? (
              <MeshPanel
                doc={doc}
                load={(file) => attempt(() => importArt(file))}
                patch={(l, props) => changeLayer(l, { props: { ...l.props, ...props } })}
              />
            ) : (
              <button type="button" className="primary" onClick={enableCharacterLive2D}>
                开启角色 Live2D 动效
              </button>
            ))}
          <div hidden={!lab}>
            <Lab
              services={services}
              attempt={attempt}
              create={(next) => {
                commit(next, '');
                baseDocRef.current = next;
                setFamily(next.family);
              }}
            />
          </div>
          {!sceneActive && !lab && (
            <Inspector
              key={selected}
              doc={doc}
              layer={selectedLayer}
              services={services}
              attempt={attempt}
              projection={eu3Projection}
              unit={selectedEu3Unit}
              patch={(p, a) => selectedLayer && changeLayer(selectedLayer, p, a)}
              pick={select}
            />
          )}
        </aside>
      </div>
      {busy && <output>正在录制 WebM · 请保持窗口可见</output>}
      {error && (
        <output role="alert" onClick={() => setError('')}>
          {error} ×
        </output>
      )}
    </section>
  );
}
