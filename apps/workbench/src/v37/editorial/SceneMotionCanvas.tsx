import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import {
  mountSceneMotionStage,
  createCameraHeadTracker,
  type CameraHeadTracker,
  assertSceneImage,
  buildStandaloneSceneMotionHtml,
  buildWallpaperEngineWebPackage,
  exportProjectForCppEngine,
  paintMaskChannel,
  type SceneMotionStage,
  type SceneMotionProjectV1 as Project,
  type PuppetPinNode,
  type SceneMotionTelemetry,
} from '@kaiwu/live2d-runtime';
import { readScene } from './sceneImport';
import Toolbar, { Interaction, diskZip, loopVideo, type Settings } from './SceneMotionToolbar';

type Props = {
  project: Project;
  remember: (p: Project) => void;
  replace: (p: Project) => void;
  attempt: (fn: () => unknown) => void;
  busy: (flag: boolean) => void;
  save: (data: Blob | string, name: string, type?: string) => void;
  image: (f: File) => Promise<void>;
  layered: (f?: File) => Promise<void>;
  reset: () => void;
};
type Point = { x: number; y: number };
const center = { x: 0, y: 0 };
const exportsList = {
  html: '导出动态 HTML',
  wallpaper: '导出 Wallpaper Engine 包',
  webm: '导出无缝 WebM',
  cpp: '导出 C++ 引擎工程',
};
export default function SceneMotionCanvas({
  project,
  replace,
  remember,
  attempt,
  busy,
  save,
  image,
  layered,
  reset,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<SceneMotionStage | null>(null);
  const clock = useRef(0),
    playing = useRef(true),
    settling = useRef(false),
    recording = useRef(false),
    pointer = useRef(center);
  const brush = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; pin?: string; last: Point } | null>(null);
  const [options, settings] = useState<Settings>({
    tool: 'preview',
    channel: 'wind',
    erase: false,
    size: 65,
    strength: 0.85,
    heat: false,
    depth: false,
    kind: 'sway',
  });
  const [info, status] = useState<SceneMotionTelemetry>(),
    [time, stamp] = useState(0),
    [paused, pause] = useState(false);
  const [selected, select] = useState(''),
    [pins, list] = useState(project.puppetPins);
  const model = useRef(project);
  const tracker = useRef<CameraHeadTracker | null>(null);
  const cameraCost = useRef({ frames: 0, totalMs: 0 });
  const [camera, setCamera] = useState<'off' | 'pending' | 'running' | 'error'>('off');
  function stopCamera(error = false) {
    tracker.current?.stop();
    tracker.current = null;
    pointer.current = center;
    setCamera(error ? 'error' : 'off');
  }
  function update(patch: Partial<Project>) {
    const s = stage.current!;
    model.current = { ...model.current, ...patch };
    void s.setProject(model.current);
    frame();
  }
  function recenter() {
    tracker.current?.recenter();
    pointer.current = center;
    stage.current?.resetPhysics();
    settling.current = false;
    frame();
  }
  async function toggleCamera() {
    if (tracker.current) {
      stopCamera();
      frame();
      return;
    }
    const t = createCameraHeadTracker();
    cameraCost.current = { frames: 0, totalMs: 0 };
    tracker.current = t;
    setCamera('pending');
    try {
      await t.start();
      if (tracker.current !== t) return;
      const depth = model.current.depthParallax;
      if (!depth.mouseFollow || !depth.enabled)
        update({ depthParallax: { ...depth, enabled: true, mouseFollow: true } });
      setCamera('running');
    } catch {
      if (tracker.current === t) stopCamera(true);
    }
  }
  const overlay =
    options.tool !== 'mask-paint' ? null : options.depth ? 'depth' : options.heat ? options.channel : null;
  function frame() {
    const s = stage.current;
    if (s) {
      status(s.renderFrame(clock.current, pointer.current));
      stamp(clock.current);
    }
  }
  useLayoutEffect(() => {
    stopCamera();
    drag.current = null;
    status(undefined);
    select('');
    list(project.puppetPins);
    model.current = { ...project };
    clock.current = 0;
    pointer.current = center;
    playing.current = true;
    settling.current = false;
    pause(false);
    let id = 0,
      last = performance.now(),
      updated = 0;
    function tick(now: number) {
      const t = tracker.current;
      if (!recording.current && (playing.current || settling.current || t?.isRunning())) {
        if (t?.isRunning()) {
          const pose = t.sample();
          const cost = cameraCost.current;
          cost.frames++;
          cost.totalMs += pose.frameMs;
          if (canvas.current && now - updated > 150) {
            canvas.current.dataset.cameraFrames = String(cost.frames);
            canvas.current.dataset.cameraMeanMs = String(cost.totalMs / cost.frames);
          }
          pointer.current = { x: pose.x, y: -pose.y };
        }
        // A queued RAF timestamp may precede the end of image decoding.
        const dt = Math.max(0, now - last) / 1000;
        if (playing.current) clock.current = (clock.current + dt) % project.durationSec;
        const s = stage.current!;
        const state = s.stepPhysics(dt, pointer.current);
        settling.current = !s.physicsSettled();
        const data = s.renderFrame(
          clock.current,
          pointer.current,
          model.current.physics?.enabled ? state : undefined,
        );
        if (now - updated > 150) {
          updated = now;
          status(data);
          stamp(clock.current);
        }
      }
      last = now;
      id = requestAnimationFrame(tick);
    }
    let ready = false;
    attempt(async () => {
      const s = mountSceneMotionStage(canvas.current!, model.current);
      stage.current = s;
      await s.ready;
      if (s !== stage.current) return;
      ready = true;
      s.setMaskOverlayChannel(overlay);
      frame();
      last = performance.now();
      id = requestAnimationFrame(tick);
    });
    return () => {
      tracker.current?.stop();
      tracker.current = null;
      cancelAnimationFrame(id);
      const s = stage.current;
      if (ready && s) remember(s.getProject());
      s?.dispose();
      stage.current = null;
    };
  }, [project]);
  useLayoutEffect(() => {
    pointer.current = center;
    stage.current?.setMaskOverlayChannel(overlay);
  }, [overlay, options.tool]);
  useLayoutEffect(() => {
    if (options.tool !== 'preview') stopCamera();
  }, [options.tool]);
  useLayoutEffect(() => {
    if (camera !== 'running') return;
    const check = window.setInterval(() => {
      if (tracker.current && !tracker.current.isRunning()) {
        stopCamera(true);
        frame();
      }
    }, 300);
    return () => clearInterval(check);
  }, [camera]);
  function aim(point: Point) {
    if (tracker.current?.isRunning()) return;
    pointer.current = point;
    settling.current = true;
    if (!playing.current && !model.current.physics?.enabled) frame();
  }
  function edit(p?: PuppetPinNode) {
    const old = model.current.puppetPins;
    const next = p
      ? old.some((n) => n.id === p.id)
        ? old.map((n) => (n.id === p.id ? p : n))
        : [...old, p]
      : old.filter((n) => n.id !== selected);
    model.current.puppetPins = next;
    list(next);
    select(p?.id ?? '');
    frame();
  }
  function interact(e: PointerEvent<HTMLDivElement>) {
    const s = stage.current;
    if (!s || !info) return;
    const start = e.type === 'pointerdown',
      active = drag.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const x = clamp((e.clientX - rect.left) / rect.width),
      y = clamp((e.clientY - rect.top) / rect.height);
    if (brush.current) {
      const { width, height } = s.getMaskSize();
      Object.assign(brush.current.style, {
        display: 'block',
        left: x * 100 + '%',
        top: y * 100 + '%',
        width: (options.size * 200) / width + '%',
        height: (options.size * 200) / height + '%',
      });
    }
    if (options.tool === 'preview') {
      aim({ x: 2 * x - 1, y: 2 * y - 1 });
      return;
    }
    if (start) {
      if (e.button !== 0 || active) return;
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (active?.id !== e.pointerId) return;
    if (options.tool === 'mask-paint') {
      const from = active?.last ?? { x, y };
      status(
        s.editMask((rgba, w, h) => {
          const steps = Math.max(
            1,
            Math.ceil(Math.hypot((x - from.x) * w, (y - from.y) * h) / (options.size * 0.4)),
          );
          for (let i = 1; i <= steps; i++)
            paintMaskChannel(rgba, w, h, {
              x: clamp(from.x + ((x - from.x) * i) / steps),
              y: clamp(from.y + ((y - from.y) * i) / steps),
              radiusPx: options.size,
              channel: options.channel,
              strength: options.strength,
              erase: options.erase,
            });
        }),
      );
      drag.current = { id: e.pointerId, last: { x, y } };
    } else {
      const id = start ? (e.target as HTMLElement).dataset.pin : active?.pin;
      let p = model.current.puppetPins.find((n) => n.id === id);
      if (!p) {
        if (!start) return;
        if (pins.length >= 16) throw Error('操控点已满 · 请先删除一枚');
        const kind = options.kind;
        p = {
          id: crypto.randomUUID(),
          label: kind === 'fixed' ? '固定钉' : '摆动钉',
          kind,
          x,
          y,
          radius: 0.15,
          ampX: kind === 'fixed' ? 0 : 0.016,
          ampY: 0,
          phaseRad: 0,
          cyclesPerLoop: 2,
        };
      }
      drag.current = { id: e.pointerId, pin: p.id, last: { x, y } };
      edit(id && start ? p : { ...p, x, y });
    }
  }
  async function depth(file: File) {
    try {
      const uri = await new Promise<string>((ok, no) => {
        const reader = new FileReader();
        reader.onload = () => ok(String(reader.result));
        reader.onerror = no;
        reader.readAsDataURL(file);
      });
      if (!uri.startsWith('data:image/png;base64,')) throw Error();
      assertSceneImage(uri, true);
      const next = stage.current!.getProject();
      next.assets[next.depthMapKey] = uri;
      next.depthSource = 'external-upload';
      replace(next);
    } catch {
      throw Error('INVALID_DEPTH_MAP · 请选择有明暗层次的有效 PNG 深度图');
    }
  }
  async function output(key: string) {
    const s = stage.current!,
      p = s.getProject();
    if (key === 'html') return save(buildStandaloneSceneMotionHtml(p), 'scene.html', 'text/html');
    if (key === 'cpp') {
      const b = exportProjectForCppEngine(p);
      return save(diskZip({ 'project.json': b.projectJson, ...b.files }), 'kaiwu-motion.zip');
    }
    recording.current = true;
    try {
      s.setMaskOverlayChannel(null);
      s.renderFrame(0);
      if (key === 'wallpaper') {
        const b = buildWallpaperEngineWebPackage(p, s.capturePngDataUri());
        save(
          diskZip({
            'project.json': b.projectJson,
            'index.html': b.indexHtml,
            'preview.png': b.previewPngDataUri,
          }),
          'wallpaper.zip',
        );
      } else {
        busy(true);
        save(await loopVideo(s, p.durationSec), 'scene.webm');
      }
    } finally {
      busy(false);
      recording.current = false;
      s.setMaskOverlayChannel(overlay);
      frame();
    }
  }
  function upload(label: string, key: string, accept: string, load: (f: File) => Promise<void>) {
    return (
      <label
        className="ed-file"
        data-action={key === 'scene-project' ? 'import-scene-project' : undefined}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const f = e.dataTransfer.files[0];
          if (f) attempt(() => load(f));
        }}
      >
        {label}
        <input
          type="file"
          hidden
          data-input={key}
          aria-label={label}
          accept={accept}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) attempt(() => load(f));
          }}
        />
      </label>
    );
  }
  return (
    <div
      className="sm-layout"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f)
          attempt(() =>
            /\.(json|zip)$/i.test(f.name)
              ? readScene(f).then(replace)
              : /\.psd$/i.test(f.name)
                ? layered(f)
                : /depth|深度/i.test(f.name)
                  ? depth(f)
                  : image(f),
          );
      }}
    >
      <div className="sm-stage">
        <div className="ed-caption">
          <strong>{project.title}</strong>
          <span>
            {project.width} × {project.height}
          </span>
          {info && (
            <span
              className="ed-backend"
              data-backend={info.backend}
              data-telemetry={JSON.stringify(info)}
              title={info.fallbackReason}
            >
              {info.backend === 'webgl2' ? 'WebGL2 · ' + info.meshTriangleCount + ' 三角面' : 'Canvas2D 降级'}{' '}
              · {info.lastFrameMs.toFixed(2)} ms · 深度:{project.depthSource}
            </span>
          )}
        </div>
        <div className="sm-space">
          <div
            className="sm-paper"
            style={{
              width: 'min(100cqw, ' + (100 * project.width) / project.height + 'cqh)',
              aspectRatio: project.width + '/' + project.height,
              cursor: options.tool === 'preview' ? 'default' : 'crosshair',
            }}
            onPointerDown={(e) => attempt(() => interact(e))}
            onPointerMove={interact}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onPointerLeave={() => {
              if (brush.current) brush.current.style.display = 'none';
              if (options.tool === 'preview') aim(center);
            }}
            onPointerCancel={() => aim(center)}
          >
            <canvas ref={canvas} />
            {options.tool === 'mask-paint' && <span className="sm-brush" ref={brush} />}
            {options.tool === 'puppet-pin' &&
              pins.map((p) => (
                <i
                  key={p.id}
                  data-pin={p.id}
                  data-kind={p.kind}
                  data-selected={p.id === selected}
                  title={p.label}
                  style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
                />
              ))}
          </div>
        </div>
        <div className="ed-player">
          <button
            data-action="play"
            onClick={() => {
              playing.current = !playing.current;
              pause(!playing.current);
            }}
          >
            {paused ? '播放' : '暂停'}
          </button>
          <input
            aria-label="壁纸时间轴"
            type="range"
            step=".01"
            min="0"
            max={project.durationSec}
            value={time}
            onChange={(e) => {
              playing.current = false;
              settling.current = false;
              pause(true);
              clock.current = +e.target.value;
              frame();
            }}
          />
          <span>
            {time.toFixed(2)} / {project.durationSec} s　60 fps
          </span>
        </div>
      </div>
      <aside className="sm-tools">
        <b>动态插画 · 壁纸工坊</b>
        {upload('导入自动生成工程 JSON/ZIP', 'scene-project', '.json,.zip', async (f) =>
          replace(await readScene(f)),
        )}
        {info && (
          <Toolbar
            interaction={
              <Interaction
                model={model.current}
                gpu={info.backend === 'webgl2'}
                camera={camera}
                toggle={toggleCamera}
                recenter={recenter}
                update={update}
              />
            }
            value={options}
            change={settings}
            clear={() => status(stage.current!.clearMask(options.channel))}
            pin={pins.find((n) => n.id === selected)}
            edit={edit}
          />
        )}
        <b>素材 · 点击或拖入</b>
        {upload('导入主原画单图', 'image-upload', 'image/png,image/jpeg,image/webp', image)}
        {upload('导入深度图 PNG', 'depth-upload', 'image/png', depth)}
        <small>Banana Pro / Depth Anything / PS</small>
        {upload('导入 .psd 多层立绘', 'psd-upload', '.psd', layered)}
        <button data-action="layered" onClick={() => attempt(() => layered())}>
          切换到多层 .psd 模式
        </button>
        <button onClick={reset}>重载 CHERRY KISS</button>
        <b>导出 · 离线可用</b>
        <button
          disabled={info?.backend !== 'webgl2'}
          data-action="export-audit-sheet"
          onClick={() =>
            attempt(() => {
              const uri = stage.current!.renderAuditSheetDataUri('all');
              save(
                new Blob([Uint8Array.from(atob(uri.split(',')[1]!), (c) => c.charCodeAt(0))], {
                  type: 'image/png',
                }),
                'audit-sheet.png',
              );
            })
          }
        >
          导出质检表 PNG
        </button>
        {Object.entries(exportsList).map(([k, name]) => (
          <button disabled={!info} key={k} data-export={k} onClick={() => attempt(() => output(k))}>
            {name}
          </button>
        ))}
      </aside>
    </div>
  );
}
