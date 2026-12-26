import { PHYSICS_PRESETS, type SceneMotionProjectV1 as Project } from '@kaiwu/live2d-runtime';
import type { MaskPaintChannel, PuppetPinNode, SceneMotionStage } from '@kaiwu/live2d-runtime';
import { webm } from './LayerCanvasStage';

export const channels = {
  wind: '风吹 Wind',
  ripple: '折射 Ripple',
  breath: '呼吸 Breath',
  glow: '圣光 Glow',
};
const tools = { preview: '视差预览', 'mask-paint': '遮罩画笔', 'puppet-pin': '操控点' };
export type Settings = {
  tool: keyof typeof tools;
  channel: MaskPaintChannel;
  erase: boolean;
  size: number;
  strength: number;
  heat: boolean;
  depth: boolean;
  kind: PuppetPinNode['kind'];
};
export default function SceneMotionToolbar({
  value,
  change,
  clear,
  pin,
  edit,
  interaction,
}: {
  value: Settings;
  change: (v: Settings) => void;
  clear: () => void;
  pin: PuppetPinNode | undefined;
  interaction: React.ReactNode;
  edit: (p?: PuppetPinNode) => void;
}) {
  const set = (v: Partial<Settings>) => change({ ...value, ...v });
  return (
    <>
      <nav>
        {(Object.keys(tools) as Settings['tool'][]).map((tool) => (
          <button
            key={tool}
            data-tool={tool}
            aria-pressed={value.tool === tool}
            onClick={() => set({ tool })}
          >
            {tools[tool]}
          </button>
        ))}
      </nav>
      {value.tool === 'preview' ? (
        interaction
      ) : value.tool === 'mask-paint' ? (
        <>
          <section>
            {(Object.keys(channels) as MaskPaintChannel[]).map((channel) => (
              <button
                key={channel}
                data-channel={channel}
                aria-pressed={value.channel === channel}
                onClick={() => set({ channel, depth: false })}
              >
                {channels[channel]}
              </button>
            ))}
          </section>
          <section>
            {[false, true].map((erase) => (
              <button key={String(erase)} aria-pressed={erase === value.erase} onClick={() => set({ erase })}>
                {erase ? '擦除' : '涂抹'}
              </button>
            ))}
          </section>
          <label>
            笔刷半径 · {value.size} px
            <input
              type="range"
              min="1"
              max="240"
              value={value.size}
              onChange={(e) => set({ size: +e.target.value })}
            />
          </label>
          <label>
            强度 · {Math.round(value.strength * 100)}%
            <input
              type="range"
              min=".01"
              max="1"
              step=".01"
              value={value.strength}
              onChange={(e) => set({ strength: +e.target.value })}
            />
          </label>
          <section>
            <button
              aria-pressed={value.heat && !value.depth}
              onClick={() => set({ heat: value.depth || !value.heat, depth: false })}
            >
              热图叠加
            </button>
            <button aria-pressed={value.depth} onClick={() => set({ depth: !value.depth })}>
              深度图 Depth
            </button>
          </section>
          <button onClick={clear}>清空当前通道</button>
        </>
      ) : (
        <>
          <section>
            {(['fixed', 'sway'] as const).map((kind) => (
              <button key={kind} aria-pressed={value.kind === kind} onClick={() => set({ kind })}>
                {kind === 'fixed' ? '🔹 固定钉 Fixed' : '🔴 摆动钉 Sway'}
              </button>
            ))}
          </section>
          <p>点击空白处放置，拖动调整位置。最多 16 枚。</p>
          {pin && (
            <>
              <b>{pin.label}</b>
              {pin.kind === 'sway' &&
                (['ampX', 'ampY'] as const).map((k) => (
                  <label key={k}>
                    {k === 'ampX' ? '水平' : '垂直'}摆幅 · {pin[k]}
                    <input
                      type="range"
                      min="-.05"
                      max=".05"
                      step=".001"
                      value={pin[k]}
                      onChange={(e) => edit({ ...pin, [k]: +e.target.value })}
                    />
                  </label>
                ))}
              <button onClick={() => edit()}>删除选中钉</button>
            </>
          )}
        </>
      )}
    </>
  );
}

// Both disk formats use flat, ASCII filenames. STORE keeps PNG bytes intact.
export function diskZip(files: Record<string, string>) {
  const crc = Uint32Array.from({ length: 256 }, (_, v) => {
    for (let i = 0; i < 8; i++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0);
    return v;
  });
  const text = new TextEncoder(),
    local: BlobPart[] = [],
    directory: BlobPart[] = [];
  let offset = 0,
    length = 0;
  const entries = Object.entries(files);
  for (const [name, value] of entries) {
    if (!/^[\w-][\w.-]*$/.test(name)) throw Error('INVALID_FILENAME');
    const data = name.endsWith('.png')
      ? Uint8Array.from(atob(value.slice(22)), (c) => c.charCodeAt(0))
      : text.encode(value);
    let hash = -1;
    for (const b of data) hash = (hash >>> 8) ^ crc[(hash ^ b) & 255]!;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint16(12, 33, true);
    h.setUint32(14, ~hash, true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, name.length, true);
    local.push(h.buffer, name, data);
    const d = new DataView(new ArrayBuffer(46));
    d.setUint32(0, 0x02014b50, true);
    d.setUint16(4, 20, true);
    new Uint8Array(d.buffer, 6, 26).set(new Uint8Array(h.buffer, 4));
    d.setUint32(42, offset, true);
    directory.push(d.buffer, name);
    offset += 30 + name.length + data.length;
    length += 46 + name.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, length, true);
  end.setUint32(16, offset, true);
  return new Blob([...local, ...directory, end.buffer], { type: 'application/zip' });
}

// Sample [0, duration) directly. RAF and display refresh cannot drop frames.
export async function loopVideo(stage: SceneMotionStage, duration: number) {
  const { width, height } = stage.canvas;
  if (!window.VideoEncoder) throw Error('WEBM_UNSUPPORTED');
  const chunks: EncodedVideoChunk[] = [];
  let error: DOMException | undefined;
  const encoder = new VideoEncoder({
    output: (c) => chunks.push(c),
    error: (e) => {
      error = e;
    },
  });
  const count = Math.round(duration * 60);
  try {
    encoder.configure({ codec: 'vp8', width, height, framerate: 60, bitrate: 12000000 });
    for (let i = 0; i < count; i++) {
      stage.renderFrame(i / 60);
      const frame = new VideoFrame(stage.canvas, { timestamp: Math.round((i * 1e6) / 60) });
      try {
        encoder.encode(frame, { keyFrame: i % 60 === 0 });
      } finally {
        frame.close();
      }
      if (encoder.encodeQueueSize > 6) await encoder.flush();
    }
    await encoder.flush();
    if (error || chunks.length !== count) throw error ?? Error('WEBM_MISSING_FRAMES');
    return webm(width, height, chunks);
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

export function Interaction({
  model,
  update,
  camera,
  toggle,
  recenter,
  gpu,
}: {
  model: Project;
  update: (patch: Partial<Project>) => void;
  camera: 'off' | 'pending' | 'running' | 'error';
  toggle: () => void;
  recenter: () => void;
  gpu: boolean;
}) {
  const kit = model.eyeKit;
  const current = model.physics?.enabled ? model.physics.preset : 'off';
  const presets = { off: '关闭', soft: '柔和', standard: '标准', bouncy: 'Q 弹' };
  return (
    <>
      <b>互动与物理</b>
      <section className="sm-camera">
        <button
          data-action="toggle-camera"
          disabled={!gpu}
          aria-pressed={camera === 'running'}
          onClick={toggle}
        >
          {camera === 'running' ? '关闭摄像头视差' : camera === 'pending' ? '取消请求' : '开启摄像头视差'}
        </button>
        {camera === 'running' && (
          <button data-action="camera-center" onClick={recenter}>
            居中校准 Center
          </button>
        )}
      </section>
      {camera === 'error' && (
        <div className="sm-alert" role="alert">
          CAMERA_UNAVAILABLE · 请检查设备或权限
        </div>
      )}
      <small>裸眼 3D · 仅本地处理，零联网</small>
      <span>二阶物理惯性</span>
      <section className="sm-physics">
        {(Object.keys(presets) as (keyof typeof presets)[]).map((key) => (
          <button
            key={key}
            data-physics={key}
            disabled={!gpu}
            aria-pressed={current === key}
            onClick={() =>
              update({
                physics:
                  key === 'off'
                    ? { ...PHYSICS_PRESETS.standard, enabled: false }
                    : { ...PHYSICS_PRESETS[key] },
              })
            }
          >
            {presets[key]}
          </button>
        ))}
      </section>
      <section>
        <button
          data-action="toggle-parallax"
          disabled={!gpu || camera === 'running'}
          aria-pressed={model.depthParallax.mouseFollow}
          onClick={() =>
            update({
              depthParallax: { ...model.depthParallax, mouseFollow: !model.depthParallax.mouseFollow },
            })
          }
        >
          指针视差
        </button>
        <button
          data-action="toggle-gaze"
          disabled={!gpu || !kit?.enabled}
          aria-pressed={!!kit?.enabled && kit.followPointer}
          onClick={() => kit && update({ eyeKit: { ...kit, followPointer: !kit.followPointer } })}
        >
          眼球追随视线
        </button>
      </section>
      {!gpu ? <small>互动与质检需 WebGL2</small> : !kit?.enabled && <small>眼球追随需四层 Eye Kit</small>}
    </>
  );
}
