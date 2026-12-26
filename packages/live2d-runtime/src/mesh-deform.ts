import type { Live2DParamState } from './procedural-rig.js';

export type Live2DPartRole =
  | 'bg_backdrop'
  | 'hair_back'
  | 'body_torso'
  | 'collar_clothes'
  | 'hands_gesture'
  | 'face_base'
  | 'eyes_state_a'    // 甜美闭眼局部纹理或对齐全图
  | 'eyes_state_b'    // 偏执心瞳睁眼局部纹理或对齐全图
  | 'mouth_closed'    // 抿笑嘴部纹理
  | 'mouth_open'      // 微张露小虎牙嘴部纹理
  | 'hair_left'
  | 'hair_right'
  | 'hair_front'
  | 'accessory'
  | 'fx_hearts_back'
  | 'fx_hearts_front';

export type MeshDeformPreset =
  | 'static'          // 仅做视差平移
  | 'breath-torso'    // 胸腹呼吸上下扩张与微仰
  | 'head-25d'        // 伪 3D 2.5D 透视旋转倾斜（左右边缘透视压缩、五官球面偏移）
  | 'hair-pendulum'   // 发根锚定(y=0 权重=0) → 发梢物理弹簧波浪摆动(y=1 权重=1)
  | 'hand-pulse'      // 双手比心弹性微缩放与轻摆
  | 'eye-morph'       // 仅在眼部软羽化椭圆蒙版区做 State A ↔ State B 平滑渐变融合
  | 'mouth-morph';    // 仅在唇部软羽化椭圆蒙版区做抿笑 ↔ 露虎牙平滑渐变融合

export interface Live2DSoftMask {
  cx: number;       // 归一化中心 X (0..1)
  cy: number;       // 归一化中心 Y (0..1)
  rx: number;       // 归一化 X 半径 (0.01..0.5)
  ry: number;       // 归一化 Y 半径 (0.01..0.5)
  feather: number;  // 边缘软羽化宽度 (0.05..0.8)
}

export interface Live2DTexturedMeshLayer {
  headBounds?: { x: number; y: number; width: number; height: number };
  canvasAspect?: number;
  /** For a single uncut illustration, interpolate the three rigs on one shared mesh. */
  singleImageZone?: 'hair' | 'face' | 'body';
  /** Region of a full-frame expression texture registered to this layer. */
  sourceBounds?: { x: number; y: number; width: number; height: number };
  id: string;
  name: string;
  role: Live2DPartRole;
  assetKey: string;            // 指向 doc.assets[assetKey]（8-bit RGBA PNG Data URI）
  secondaryAssetKey?: string;  // 用于 eye-morph / mouth-morph 的目标态纹理键
  zIndex: number;              // 严格按底→顶渲染顺序
  visible: boolean;
  opacity: number;             // 0..1
  blendMode: 'normal' | 'screen' | 'multiply' | 'add';
  gridCols: number;            // 8..32，默认 24（核心头/发默认 32）
  gridRows: number;            // 8..32，默认 24（核心头/发默认 32）
  anchorX: number;             // 旋转与发根锚点 0..1
  anchorY: number;             // 0..1
  parallaxDepth: number;       // -1..1 鼠标 3D 视差深度
  deformPreset: MeshDeformPreset;
  swayAmplitude: number;       // 0..1 发丝/衣摆物理幅度
  softMasks?: Live2DSoftMask[]; // eye-morph（双目两椭圆）或 mouth-morph（唇部椭圆）精确软蒙版
  bounds: { x: number; y: number; width: number; height: number }; // 相对画布归一化位置
}

export interface Live2DWebGLStageTelemetry {
  backend: 'webgl2' | 'canvas2d-fallback';
  meshTriangleCount: number;
  activeLayerCount: number;
  lastFrameMs: number;
  fallbackReason?: string;
}

export interface GridMesh {
  baseUv: Float32Array;
  indices: Uint16Array;
}

export function buildGridMesh(cols: number, rows: number): GridMesh {
  if (![cols, rows].every(n => Number.isInteger(n) && n > 0) || (cols+1)*(rows+1) > 65536)
    throw new RangeError('INVALID_GRID_SIZE');
  const baseUv = new Float32Array((cols+1)*(rows+1)*2);
  const indices = new Uint16Array(cols*rows*6);
  let cursor = 0;
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
    const i = y*(cols+1)+x;
    baseUv[i*2] = x/cols;
    baseUv[i*2+1] = y/rows;
    if (x === cols || y === rows) continue;
    const j = i+cols+1;
    indices[cursor++] = i; indices[cursor++] = i+1; indices[cursor++] = j;
    indices[cursor++] = j; indices[cursor++] = i+1; indices[cursor++] = j+1;
  }
  return { baseUv, indices };
}

/** Positions are in normalized canvas coordinates. Cropped features use the face's
 * reference rectangle, never the centre of their own texture, as the pivot. */
export function deformMeshVertices(mesh: Float32Array | GridMesh, layer: Live2DTexturedMeshLayer,
  state: Live2DParamState, timeSec: number, out?: Float32Array): Float32Array {
  const uv = mesh instanceof Float32Array ? mesh : mesh.baseUv;
  const result = out ?? new Float32Array(uv.length);
  const { bounds: b, anchorX, anchorY, deformPreset: preset, parallaxDepth: depth } = layer;
  const head = layer.headBounds ?? b;
  const yaw = state.ParamAngleX/30, pitch = state.ParamAngleY/30;
  const roll = state.ParamAngleZ*Math.PI/180;
  const c = Math.cos(roll), s = Math.sin(roll), aspect = layer.canvasAspect ?? 1;
  const dx = depth * .045 * state.ParamParallaxX, dy = depth * .055 * state.ParamParallaxY;
  const hair = preset === 'hair-pendulum';
  const turn = preset === 'head-25d' || preset === 'eye-morph' || preset === 'mouth-morph'
    || (hair && !!layer.headBounds);
  const hx = layer.headBounds ? .5 : anchorX, hy = layer.headBounds ? .6 : anchorY;
  for (let i = 0; i < uv.length; i += 2) {
    const u = uv[i]!, v = uv[i+1]!;
    let x = b.x + u*b.width, y = b.y + v*b.height;
    if (turn) {
      const a = (x-head.x)/head.width, d = (y-head.y)/head.height;
      const bulge = .45 + .55 * Math.max(0, 1-4*((a-.5)**2 + (d-.5)**2))**2;
      const lens = 1 + yaw * Math.max(-.5, Math.min(.5, a-.5)) * .14;
      const px = head.width * ((a-hx)*lens + .105*yaw*bulge);
      const py = head.height * ((d-hy)*lens + .085*pitch*bulge);
      x = head.x + hx*head.width + px*c - py*s/aspect;
      y = head.y + hy*head.height + px*s*aspect + py*c;
    }
    if (hair) {
      const w = Math.pow(Math.max(0, Math.min(1, (v-anchorY)/Math.max(.0001, 1-anchorY))), 1.6);
      // ParamHairSway already integrates the damped spring at 240 Hz in the rig.
      const wave = Math.sin(timeSec*3.1 + u*5);
      x += w*b.width*layer.swayAmplitude*(.072*state.ParamHairSway + .018*wave);
      y += w*b.height*layer.swayAmplitude*.006*wave;
    } else if (preset === 'breath-torso') {
      x += (u-anchorX)*b.width*.014*state.ParamBreath;
      y += (v-anchorY)*b.height*.022*state.ParamBreath;
    } else if (preset === 'hand-pulse') {
      x += (u-anchorX)*b.width*.026*state.ParamHandPulse;
      y += ((v-anchorY)*.026 - .018)*b.height*state.ParamHandPulse;
    }
    result[i] = x+dx;
    result[i+1] = y+dy;
  }
  return result;
}
