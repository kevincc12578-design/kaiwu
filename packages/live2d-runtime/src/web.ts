import { bindCoreMouth } from './lip-sync.js';
// The licensed host exposes its CubismUserModel subclass through this port.
// Framework initialization and shared Core lifetime belong to that host.
interface Manager {
  stopAllMotions(): void;
  startMotionPriority(clip: unknown, autoDelete: boolean, priority: number): number;
  updateMotion(model: unknown, seconds: number): boolean;
}
interface Matrix {
  scale(x: number, y: number): void;
  multiplyByMatrix(matrix: unknown): void;
}
interface Renderer {
  startUp(gl: WebGLRenderingContext): void;
  bindTexture(index: number, texture: WebGLTexture): void;
  setIsPremultipliedAlpha(enabled: boolean): void;
  setMvpMatrix(matrix: Matrix): void;
  setRenderState(target: null, viewport: number[]): void;
  drawModel(): void;
}
interface UserModel {
  loadModel(data: ArrayBuffer, consistency: boolean): void;
  loadMotion(data: ArrayBuffer, size: number, name: string): unknown;
  loadExpression(data: ArrayBuffer, size: number, name: string): unknown;
  loadPhysics(data: ArrayBuffer, size: number): void;
  loadPose(data: ArrayBuffer, size: number): void;
  createRenderer(): void;
  getRenderer(): Renderer;
  getModelMatrix(): unknown;
  // Public getters on the host subclass for protected Framework fields.
  readonly coreParameters?: Parameters<typeof bindCoreMouth>[1];
  readonly model: { saveParameters(): void; loadParameters(): void; update(): void };
  readonly motionManager: Manager;
  readonly expressionManager: Manager;
  readonly physics?: { evaluate(model: unknown, seconds: number): void };
  readonly pose?: { updateParameters(model: unknown, seconds: number): void };
  release(): void;
}
export interface WebFramework {
  version: string;
  coreVersion(): number;
  newUserModel(): UserModel;
  newMatrix(): Matrix;
  deleteMotion(clip: unknown): void;
}

interface Input {
  moc: ArrayBuffer;
  textures: { path: string; data: ArrayBuffer }[];
  motions: Map<string, ArrayBuffer>;
  expressions: Map<string, ArrayBuffer>;
  physics?: ArrayBuffer;
  pose?: ArrayBuffer;
}

export function createPlayer(canvas: HTMLCanvasElement, sdk: WebFramework) {
  const context = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true });
  if (!context || context.isContextLost()) throw Error('WebGL');
  const gl = context;
  const user = sdk.newUserModel();
  const textures: WebGLTexture[] = [];
  const clips = { motion: new Map<string, unknown>(), expression: new Map<string, unknown>() };
  let mouth: ReturnType<typeof bindCoreMouth> | undefined;
  let level = 0;
  function bind(groups: Parameters<typeof bindCoreMouth>[0], manual?: Parameters<typeof bindCoreMouth>[2]) {
    if (!user.coreParameters) throw Error('请手工校准口型参数');
    mouth = bindCoreMouth(groups, user.coreParameters, manual);
  }
  let renderer: Renderer;
  let released = false;

  async function load(input: Input, signal: AbortSignal) {
    user.loadModel(input.moc, true);
    user.model.saveParameters();
    if (input.physics) user.loadPhysics(input.physics, input.physics.byteLength);
    if (input.pose) user.loadPose(input.pose, input.pose.byteLength);
    for (const [name, data] of input.motions) {
      const clip = user.loadMotion(data, data.byteLength, name);
      if (!clip) throw Error('motion');
      clips.motion.set(name, clip);
    }
    for (const [name, data] of input.expressions) {
      const clip = user.loadExpression(data, data.byteLength, name);
      if (!clip) throw Error('expression');
      clips.expression.set(name, clip);
    }
    user.createRenderer();
    renderer = user.getRenderer();
    renderer.startUp(gl);
    renderer.setIsPremultipliedAlpha(true);
    for (const [index, { data }] of input.textures.entries()) {
      const image = await createImageBitmap(new Blob([data], { type: 'image/png' }),
        { premultiplyAlpha: 'premultiply' });
      try {
        signal.throwIfAborted();
        const texture = gl.createTexture();
        if (!texture) throw Error('texture');
        textures.push(texture);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
          gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
        }
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.bindTexture(gl.TEXTURE_2D, null);
        if (gl.getError() !== gl.NO_ERROR) throw Error('texture');
        renderer.bindTexture(index, texture);
      } finally { image.close(); }
    }
  }

  function draw(seconds: number) {
    const { width, height } = canvas;
    if (!width || !height || gl.isContextLost()) throw Error('canvas');
    const { model } = user;
    model.loadParameters();
    user.motionManager.updateMotion(model, seconds);
    model.saveParameters();
    user.expressionManager.updateMotion(model, seconds);
    user.physics?.evaluate(model, seconds);
    user.pose?.updateParameters(model, seconds);
    mouth?.apply(level);
    model.update();
    const projection = sdk.newMatrix();
    projection.scale(Math.min(1, height / width), Math.min(1, width / height));
    projection.multiplyByMatrix(user.getModelMatrix());
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    renderer.setMvpMatrix(projection);
    renderer.setRenderState(null, [0, 0, width, height]);
    renderer.drawModel();
    if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('draw');
  }

  function select(track: keyof typeof clips, name: string) {
    const clip = clips[track].get(name);
    if (!clip) return false;
    const manager = track === 'motion' ? user.motionManager : user.expressionManager;
    manager.stopAllMotions();
    const handle = manager.startMotionPriority(clip, false, 3);
    return handle != null && handle !== -1;
  }

  function dispose() {
    if (released) return;
    released = true;
    const failures: unknown[] = [];
    function attempt(fn: () => void) {
      try { fn(); } catch (error) { failures.push(error); }
    }
    attempt(() => user.release());
    for (const track of Object.values(clips)) {
      for (const clip of track.values()) attempt(() => sdk.deleteMotion(clip));
      track.clear();
    }
    for (const texture of textures) attempt(() => gl.deleteTexture(texture));
    if (failures.length) throw new AggregateError(failures);
  }
  return { load, draw, bind, setLevel(value: number) { level = value; }, select, dispose, contextLost: () => gl.isContextLost() };
}
