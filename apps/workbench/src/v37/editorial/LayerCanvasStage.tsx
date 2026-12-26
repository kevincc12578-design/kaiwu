import {
  mountWebGLLive2DStage,
  buildCherryKissMeshLayers,
  buildWebGLLive2DRuntimeScript,
  rigMeshPart,
  singleImageToLive2DMeshLayers,
  type Live2DTexturedMeshLayer as Mesh,
} from '@kaiwu/live2d-runtime';
import { useLayoutEffect, useRef, useState, type MutableRefObject, type PointerEvent } from 'react';
import type { Doc, Layer, Services, Live2DParamState } from './EditorialStudio';
type T = Layer['transform'];
type Rig = NonNullable<Doc['live2d']>;
export type StageApi = {
  ready: Promise<void>;
  canvas: () => HTMLCanvasElement;
  html: () => string;
  snapshot: () => string;
  frame: (t: number) => void;
  restore: () => void;
};
type Props = {
  doc: Doc;
  layer?: Layer;
  services: Services;
  select: (id: string) => void;
  update: (l: Layer) => void;
  unlock?: (l: Layer) => void;
  lockRationale?: string;
  rig: (r: Rig) => void;
  stage: MutableRefObject<StageApi | null>;
  attempt: (f: () => unknown) => void;
};
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max));
function matrix(t: T, w: number, h: number) {
  return (
    'translate(' +
    t.x * w +
    ' ' +
    t.y * h +
    ') rotate(' +
    t.rotation +
    ') scale(' +
    t.scaleX +
    ' ' +
    t.scaleY +
    ') translate(' +
    (-t.width * w) / 2 +
    ' ' +
    (-t.height * h) / 2 +
    ')'
  );
}
const serialize = (svg: SVGSVGElement) => new XMLSerializer().serializeToString(svg);
function position(box: HTMLElement, t: T) {
  Object.assign(box.style, {
    left: t.x * 100 + '%',
    top: t.y * 100 + '%',
    width: t.width * t.scaleX * 100 + '%',
    height: t.height * t.scaleY * 100 + '%',
    transform: 'translate(-50%,-50%) rotate(' + t.rotation + 'deg)',
  });
}
// Flat artwork must also be present in captured video and the offline player.
// Bake it once per edit in document coordinates, preserving the stacking order.
async function compose(doc: Doc, svg: SVGSVGElement) {
  const assets = { ...doc.assets };
  const { width, height } = doc;
  const nodes = svg.querySelectorAll(':scope > g[data-layer-id]');
  const groups = await Promise.all(
    doc.layers.map(async (l, i): Promise<Mesh[]> => {
      if (l.props.live2dPart) return buildCherryKissMeshLayers({ ...doc, layers: [l] });
      const t = l.transform,
        key = String(l.props.assetKey);
      if (l.props.meshRole || l.props.singleRig) {
        const w = t.width * t.scaleX * Number(l.props.meshWidth ?? 1),
          h = t.height * t.scaleY * Number(l.props.meshHeight ?? 1);
        const bounds = { x: t.x - w / 2, y: t.y - h / 2, width: w, height: h };
        const parts = l.props.singleRig
          ? singleImageToLive2DMeshLayers(assets[key]!, width, height).layers
          : [rigMeshPart(String(l.props.meshRole) as Mesh['role'], key, bounds, i)];
        return parts.map((m) => ({
          ...m,
          assetKey: key,
          bounds,
          name: l.name,
          canvasAspect: width / height,
          visible: l.visible,
          opacity: l.opacity,
          blendMode: l.blendMode === 'screen' || l.blendMode === 'multiply' ? l.blendMode : 'normal',
          deformPreset: (l.props.deformPreset ?? m.deformPreset) as Mesh['deformPreset'],
          swayAmplitude: Number(l.props.swayAmplitude ?? m.swayAmplitude),
        }));
      }
      if (!l.visible) return [];
      const flat = svg.cloneNode(false) as SVGSVGElement;
      flat.append(nodes[i]!.cloneNode(true));
      const raster = document.createElement('canvas');
      raster.width = width;
      raster.height = height;
      await draw(raster, serialize(flat));
      const id = 'flat_' + i;
      assets[id] = raster.toDataURL();
      const part = rigMeshPart('accessory', id, { x: 0, y: 0, width: 1, height: 1 }, i);
      part.parallaxDepth = l.parallaxDepth ?? 0;
      if (l.blendMode === 'screen' || l.blendMode === 'multiply') part.blendMode = l.blendMode;
      return [part];
    }),
  );
  const layers = groups.flat();
  const face = layers.find((l) => l.role === 'face_base')?.bounds;
  layers.forEach((m, i) => {
    m.zIndex = i;
    if (face && !m.singleImageZone && ['hair-pendulum', 'mouth-morph', 'eye-morph'].includes(m.deformPreset))
      m.headBounds ??= face;
  });
  return { model: { ...doc, assets }, layers };
}
function withTracks(r: Rig, values: Partial<Live2DParamState>): Rig {
  const keys = Object.keys(values) as (keyof Live2DParamState)[];
  if (!keys.length) return r;
  const tracks = r.tracks.filter((track) => !keys.includes(track.param));
  for (const param of keys)
    tracks.push({ param, keyframes: [{ timeSec: 0, value: values[param]!, easing: 'linear' }] });
  return { ...r, expressionPreset: 'sweet-obsession-loop', tracks };
}
export default function Stage({
  doc,
  layer,
  select,
  update,
  unlock,
  lockRationale,
  rig,
  services,
  stage,
  attempt,
}: Props) {
  const { width: w, height: h, live2d: r } = doc;
  const art = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null),
    lockBox = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null),
    clock = useRef<HTMLElement>(null);
  const [playing, play] = useState(true),
    [params, tune] = useState<Partial<Live2DParamState>>({});
  const time = useRef(0),
    pointer = useRef({ x: 0, y: 0 }),
    refresh = useRef(() => {});
  const drag = useRef<{ l: Layer; x: number; y: number; op: string; next: T; node: Element } | null>(null);
  // React owns the frame container. Pointer motion changes just the active transform until release.
  useLayoutEffect(() => {
    const root = new DOMParser().parseFromString(services.preview(doc), 'image/svg+xml').documentElement;
    if (
      root.localName !== 'svg' ||
      root.namespaceURI !== 'http://www.w3.org/2000/svg' ||
      root.querySelector('parsererror,script,foreignObject')
    )
      throw Error('INVALID_STAGE_SVG');
    art.current!.replaceChildren(document.adoptNode(root));
  }, [doc, services]);
  useLayoutEffect(() => {
    time.current = 0;
    play(true);
    tune({});
  }, [doc.docId]);
  const surface = useRef<HTMLCanvasElement>(null),
    badge = useRef<HTMLElement>(null);
  const controls = useRef({ playing, params });
  controls.current = { playing, params };
  useLayoutEffect(() => {
    if (layer && box.current) position(box.current, layer.transform);
    if (layer && lockBox.current) position(lockBox.current, layer.transform);
  }, [layer, doc]);
  useLayoutEffect(() => {
    const svg = art.current!.querySelector('svg')!;
    let engine: ReturnType<typeof mountWebGLLive2DStage> | undefined;
    let scene: Awaited<ReturnType<typeof compose>>;
    let cancelled = false,
      recording = false,
      raf = 0,
      last = 0,
      nextFrame = 0,
      lastBadge = -Infinity;
    function display(t = time.current) {
      if (!engine || !r || cancelled) return;
      const info = engine.renderFrame(t, pointer.current, controls.current.params);
      const { canvas } = engine;
      canvas.dataset.backend = info.backend;
      canvas.dataset.triangles = String(info.meshTriangleCount);
      const now = performance.now();
      const label = badge.current!;
      if (now - lastBadge > 200 || label.dataset.backend !== info.backend) {
        lastBadge = now;
        label.dataset.backend = info.backend;
        label.title = info.fallbackReason ?? '渲染提交耗时';
        label.textContent =
          (info.backend === 'webgl2' ? 'WebGL2 · ' + info.meshTriangleCount + ' 三角面' : 'Canvas2D 降级') +
          ' · ' +
          info.lastFrameMs.toFixed(2) +
          ' ms';
      }
      slider.current!.value = String(t);
      clock.current!.textContent = t.toFixed(2) + 's / ' + r.durationSec.toFixed(2) + 's';
    }
    function tick(now: number) {
      if (cancelled || !r) return;
      if (!recording && controls.current.playing && !drag.current && now >= nextFrame) {
        nextFrame = Math.max(now, nextFrame + 1000 / 60);
        time.current = (time.current + (now - last) / 1000) % r.durationSec;
        display();
        last = now;
      } else if (recording || !controls.current.playing || drag.current) last = now;
      raf = requestAnimationFrame(tick);
    }
    async function init() {
      if (!r) return;
      delete surface.current!.dataset.backend;
      badge.current!.textContent = '正在载入纹理…';
      scene = await compose(doc, svg);
      if (cancelled) return;
      engine = mountWebGLLive2DStage(surface.current!, scene.model, scene.layers);
      await engine.ready;
      if (cancelled) return;
      display();
      refresh.current = () => display();
      nextFrame = last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    const ready = init();
    ready.catch((err) => {
      if (!cancelled)
        attempt(() => {
          throw err;
        });
    });
    stage.current = {
      ready,
      canvas: () => engine!.canvas,
      snapshot: () =>
        r
          ? '<svg xmlns="http://www.w3.org/2000/svg" width="' +
            w +
            '" height="' +
            h +
            '"><image width="100%" height="100%" href="' +
            engine!.capturePngDataUri() +
            '"/></svg>'
          : serialize(svg),
      html: () =>
        '<!doctype html>' +
        '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#171620}</style><main data-live2d-mount></main>' +
        buildWebGLLive2DRuntimeScript(
          { ...scene.model, live2d: withTracks(r!, controls.current.params) },
          scene.layers,
        ),
      frame: (t) => {
        recording = true;
        display(t);
      },
      restore: () => {
        recording = false;
        display();
      },
    };
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      refresh.current = () => {};
      engine?.dispose();
      stage.current = null;
    };
  }, [doc, services]);
  useLayoutEffect(() => {
    refresh.current();
  }, [params, playing]);
  function start(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary) return;
    const op = (e.target as HTMLElement).dataset.handle;
    const node = op
      ? Array.from(art.current!.querySelectorAll('[data-layer-id]')).find(
          (n) => n.getAttribute('data-layer-id') === layer?.id,
        )
      : (e.target as Element).closest('[data-layer-id]');
    const l = doc.layers.find((x) => x.id === node?.getAttribute('data-layer-id'));
    if (!node || !l || l.locked) {
      select('');
      return;
    }
    e.preventDefault();
    select(l.id);
    if (r) {
      play(false);
      node.setAttribute('data-dragging', 'true');
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { l, x: e.clientX, y: e.clientY, op: op || 'move', next: l.transform, node };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect(),
      d = drag.current;
    const x = (e.clientX - rect.x) / rect.width,
      y = (e.clientY - rect.y) / rect.height;
    if (!d) {
      pointer.current = { x: 2 * x - 1, y: 2 * y - 1 };
      if (r && !playing) refresh.current();
      return;
    }
    const t = d.l.transform,
      a = { ...t };
    const dx = (e.clientX - d.x) / rect.width,
      dy = (e.clientY - d.y) / rect.height;
    if (d.op === 'move') {
      a.x = clamp(t.x + dx, -0.5, 1.5);
      a.y = clamp(t.y + dy, -0.5, 1.5);
      if (Math.abs(a.x - 0.5) * rect.width < 5) a.x = 0.5;
      if (Math.abs(a.y - 0.5) * rect.height < 5) a.y = 0.5;
      e.currentTarget.classList.toggle('snap-x', a.x === 0.5);
      e.currentTarget.classList.toggle('snap-y', a.y === 0.5);
    } else if (d.op === 'rotate') {
      const angle = (u: number, v: number) => Math.atan2((v - t.y) * h, (u - t.x) * w);
      a.rotation = (t.rotation + ((angle(x, y) - angle(x - dx, y - dy)) * 180) / Math.PI) % 360;
    } else {
      const rad = (t.rotation * Math.PI) / 180,
        c = Math.cos(rad),
        s = Math.sin(rad);
      a.scaleX = clamp(
        t.scaleX + ((d.op.includes('e') ? 2 : -2) * (dx * w * c + dy * h * s)) / (t.width * w),
        0.1,
        4,
      );
      a.scaleY = clamp(
        t.scaleY + ((d.op.includes('s') ? 2 : -2) * (dy * h * c - dx * w * s)) / (t.height * h),
        0.1,
        4,
      );
    }
    d.next = a;
    d.node.setAttribute('transform', matrix(a, w, h));
    if (box.current) position(box.current, a);
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.classList.remove('snap-x', 'snap-y');
    if (!d) return;
    d.node.removeAttribute('data-dragging');
    if (e.type === 'pointercancel') {
      d.node.setAttribute('transform', matrix(d.l.transform, w, h));
      if (box.current) position(box.current, d.l.transform);
    } else if (d.next !== d.l.transform) update({ ...d.l, transform: d.next });
    else if (r) refresh.current();
  }
  return (
    <section className="ed-stage">
      <div className="ed-caption">
        <strong>{doc.title}</strong>
        {r && <small ref={badge} className="ed-backend" />}
        <span>
          {w} × {h}　/　{doc.layers.length} 层
        </span>
      </div>
      <div className="ed-space">
        <div
          className="ed-paper"
          style={{ width: 'min(100cqw,' + (100 * w) / h + 'cqh)', aspectRatio: w / h }}
          onPointerDown={start}
          onPointerLeave={() => {
            pointer.current = { x: 0, y: 0 };
            if (r && !playing) refresh.current();
          }}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
        >
          {r && <canvas ref={surface} />}
          <div ref={art} className="ed-art" />
          {layer?.visible && !layer.locked && (
            <div className="ed-box" ref={box}>
              {['nw', 'ne', 'sw', 'se', 'rotate'].map((k) => (
                <i key={k} data-handle={k} />
              ))}
            </div>
          )}
          {layer?.visible && layer.locked && (
            <div className="ed-lock-guard" ref={lockBox} data-lock-guard="true">
              <span className="ed-lock-guard__badge">
                <span>锁区 · {lockRationale || (layer.euRole === 'midSubject' ? '主体构图受保护' : '已锁定防误拖')}</span>
                {unlock && (
                  <button
                    type="button"
                    className="ed-lock-guard__unlock"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      unlock(layer);
                    }}
                  >
                    解锁
                  </button>
                )}
              </span>
            </div>
          )}
        </div>
      </div>
      {r ? (
        <div className="ed-player">
          <button onClick={() => play(!playing)}>{playing ? '暂停' : '播放'}</button>
          <input
            aria-label="时间轴"
            ref={slider}
            type="range"
            min="0"
            step=".001"
            max={r.durationSec}
            onInput={(e) => {
              play(false);
              time.current = +e.currentTarget.value;
              attempt(refresh.current);
            }}
          />
          <small ref={clock} />
          <select
            aria-label="表情"
            value={params.ParamMouthOpenY === 1 ? 'fang' : r.expressionPreset}
            onChange={(e) => {
              if (e.target.value === 'fang') {
                tune({ ParamMouthOpenY: 1, ParamEyeLOpen: 1, ParamEyeROpen: 1 });
                return;
              }
              tune({});
              rig({ ...r, expressionPreset: e.target.value as Rig['expressionPreset'] });
            }}
          >
            <option value="sweet-obsession-loop">甜蜜偏执循环</option>
            <option value="sweet-close">含泪闭眼</option>
            <option value="intense-stare">偏执心瞳</option>
            <option value="fang">露虎牙微张</option>
            <option value="gentle-breathe">轻柔呼吸</option>
          </select>
          <label>
            <input
              type="checkbox"
              checked={r.mouseTracking}
              onChange={() => rig({ ...r, mouseTracking: !r.mouseTracking })}
            />
            3D 视差
          </label>
          {(
            [
              ['ParamAngleX', '歪头 X', 30],
              ['ParamAngleY', '仰俯 Y', 30],
              ['ParamHairSway', '发丝摆幅', 1],
              ['ParamMouthOpenY', '嘴型露牙'],
              ['ParamEyeLOpen', '双眼开合'],
              ['ParamHeartGlow', '心光'],
              ['ParamBreath', '呼吸'],
            ] as const
          ).map(([key, label, span]) => (
            <label key={key}>
              {label}
              <input
                type="range"
                min={span ? -span : 0}
                max={span ?? 1}
                step=".01"
                value={params[key] ?? (span ? 0 : 0.5)}
                onChange={(e) =>
                  tune({
                    ...params,
                    [key]: +e.target.value,
                    ...(key === 'ParamEyeLOpen' ? { ParamEyeROpen: +e.target.value } : {}),
                  })
                }
              />
            </label>
          ))}
          <button onClick={() => tune({})}>恢复自动</button>
          <button
            title="将手调参数写入工程。Ctrl+Z 可撤销"
            disabled={!Object.keys(params).length}
            onClick={() => {
              rig(withTracks(r, params));
              tune({});
            }}
          >
            写入轨道
          </button>
        </div>
      ) : (
        <small>直接点选图层 · 拖动四角缩放 · 顶部圆点旋转 · 方向键微调 1 px</small>
      )}
    </section>
  );
}
export async function draw(canvas: HTMLCanvasElement, svg: string) {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await img.decode();
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
// One VP8 video track, millisecond timecodes and one cluster per keyframe.
// Keep chunk payloads as Blob parts so a long recording never needs a contiguous copy.
export function webm(width: number, height: number, chunks: EncodedVideoChunk[]) {
  const bytes = (n: number, length: number) =>
    new Uint8Array(Array.from({ length }, (_, i) => Math.floor(n / 256 ** (length - 1 - i)) % 256));
  const element = (id: number, ...payload: BlobPart[]) => {
    const content = new Blob(payload);
    // Four-byte EBML size (marker bit 28). Segment uses the streaming unknown-length marker.
    if (content.size >= 0xfffffff) throw Error('WEBM_ELEMENT_TOO_LARGE');
    return new Blob([
      bytes(id, Math.ceil(Math.log2(id + 1) / 8)),
      bytes(0x10000000 + content.size, 4),
      content,
    ]);
  };
  const uint = (id: number, value: number) =>
    element(id, bytes(value, Math.max(1, Math.ceil(Math.log2(value + 1) / 8))));
  const header = element(
    0x1a45dfa3,
    uint(0x4286, 1),
    uint(0x42f7, 1),
    uint(0x42f2, 4),
    uint(0x42f3, 8),
    element(0x4282, 'webm'),
    uint(0x4287, 2),
    uint(0x4285, 2),
  );
  const duration = new DataView(new ArrayBuffer(8));
  duration.setFloat64(0, (chunks.length * 1000) / 60);
  const info = element(
    0x1549a966,
    uint(0x2ad7b1, 1000000),
    element(0x4489, duration.buffer),
    element(0x4d80, 'Kaiwu'),
    element(0x5741, 'Kaiwu'),
  );
  const tracks = element(
    0x1654ae6b,
    element(
      0xae,
      uint(0xd7, 1),
      uint(0x73c5, 1),
      uint(0x83, 1),
      element(0x86, 'V_VP8'),
      uint(0x23e383, Math.round(1e9 / 60)),
      element(0xe0, uint(0xb0, width), uint(0xba, height)),
    ),
  );
  const clusters: Blob[] = [];
  let start = 0,
    blocks: Blob[] = [];
  for (const chunk of chunks) {
    const t = Math.round(chunk.timestamp / 1000),
      key = chunk.type === 'key';
    if (key) {
      if (blocks.length) clusters.push(element(0x1f43b675, ...blocks));
      start = t;
      blocks = [uint(0xe7, t)];
    }
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    blocks.push(element(0xa3, bytes(0x81, 1), bytes(t - start, 2), bytes(key ? 128 : 0, 1), data));
  }
  clusters.push(element(0x1f43b675, ...blocks));
  return new Blob([header, bytes(0x18538067, 4), bytes(0xff, 1), info, tracks, ...clusters], {
    type: 'video/webm',
  });
}
type ProcessorConstructor = new (init: { track: MediaStreamTrack }) => {
  readable: ReadableStream<VideoFrame>;
};
// Wait for each actual canvas sample before advancing the rig. A busy machine can
// take longer than the clip to export, but never skips a pose or repeats a frame.
async function encodeTrack(
  doc: Doc,
  track: CanvasCaptureMediaStreamTrack,
  frame: (time: number) => void,
  Processor: ProcessorConstructor,
  config: VideoEncoderConfig,
) {
  const reader = new Processor({ track }).readable.getReader();
  const chunks: EncodedVideoChunk[] = [];
  let failure: DOMException | undefined;
  const encoder = new VideoEncoder({
    output: (c) => chunks.push(c),
    error: (e) => {
      failure = e;
    },
  });
  const count = Math.round(doc.live2d!.durationSec * 60);
  try {
    encoder.configure(config);
    const start = performance.now();
    for (let i = 0; i < count; i++) {
      const delay = start + (i * 1000) / 60 - performance.now();
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      if (failure) throw failure;
      frame(i / 60);
      track.requestFrame();
      const timer = setTimeout(() => void reader.cancel(), 5000);
      const sample = await reader.read().finally(() => clearTimeout(timer));
      if (sample.done) throw Error('WEBM_CAPTURE_INTERRUPTED');
      const source = sample.value;
      try {
        const current = new VideoFrame(source, { timestamp: Math.round((i * 1e6) / 60) });
        try {
          encoder.encode(current, { keyFrame: i % 60 === 0 });
        } finally {
          current.close();
        }
      } finally {
        source.close();
      }
      if (encoder.encodeQueueSize > 6) await encoder.flush();
    }
    await encoder.flush();
    if (chunks.length !== count) throw Error('WEBM_MISSING_FRAMES');
    return webm(doc.width, doc.height, chunks);
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    await reader.cancel();
  }
}
export async function record(doc: Doc, canvas: HTMLCanvasElement, frame: (time: number) => void) {
  const Processor = (window as Window & { MediaStreamTrackProcessor?: ProcessorConstructor })
    .MediaStreamTrackProcessor;
  const config: VideoEncoderConfig = {
    codec: 'vp8',
    width: doc.width,
    height: doc.height,
    bitrate: 12000000,
    framerate: 60,
    latencyMode: 'quality',
  };
  const supported = Processor && window.VideoEncoder && (await VideoEncoder.isConfigSupported(config));
  frame(0);
  const stream = canvas.captureStream(60);
  try {
    const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
    if (Processor && supported?.supported && typeof track.requestFrame === 'function')
      return await encodeTrack(doc, track, frame, Processor, config);
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported('video/webm'))
      throw Error('WEBM_UNSUPPORTED');
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
      ? 'video/webm;codecs=vp8'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12000000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const done = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(Error('WEBM_RECORD_FAILED'));
    });
    recorder.start();
    const start = performance.now();
    let next = start + 1000 / 60;
    while ((performance.now() - start) / 1000 < doc.live2d!.durationSec) {
      const t = await new Promise<number>(requestAnimationFrame);
      if (t < next) continue;
      // Request the just-rendered frame too, avoiding timer drift between RAF and capture.
      frame((t - start) / 1000);
      track.requestFrame?.();
      next = Math.max(next + 1000 / 60, t);
    }
    if (recorder.state === 'recording') recorder.stop();
    await done;
    if (!chunks.length) throw Error('WEBM_EMPTY');
    return new Blob(chunks, { type: 'video/webm' });
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
