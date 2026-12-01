export interface PrismRenderParams {
  metalness: number;
  roughness: number;
  rotationSpeed: number;
  wireframe: boolean;
  reducedMotion: boolean;
  accentHex?: string;
}

export interface ProjectedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PrismHostBinding {
  id: string;
  container: HTMLElement;
  proxyEl: HTMLElement | null;
  getParams: () => PrismRenderParams;
  onContextLost: () => void;
  onProjectedRect?: (rect: ProjectedRect) => void;
}

interface PrismGpuBuffers {
  program: WebGLProgram;
  vertexShader: WebGLShader;
  fragmentShader: WebGLShader;
  posBuffer: WebGLBuffer;
  normBuffer: WebGLBuffer;
  triIndexBuffer: WebGLBuffer;
  wireIndexBuffer: WebGLBuffer;
  triIndexCount: number;
  wireIndexCount: number;
  vertices: Float32Array;
}

function parseHexToRgb(hex: string | undefined): [number, number, number] {
  if (!hex) return [0.231, 0.51, 0.965];
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16) / 255;
    const g = parseInt(clean[1]! + clean[1]!, 16) / 255;
    const b = parseInt(clean[2]! + clean[2]!, 16) / 255;
    return [r, g, b];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r, g, b];
    }
  }
  return [0.231, 0.51, 0.965];
}

function createOctaPrismGeometry(): {
  positions: Float32Array;
  normals: Float32Array;
  triIndices: Uint16Array;
  wireIndices: Uint16Array;
  uniqueVertices: Float32Array;
} {
  // Faceted crystal prism (bipyramid with hexagonal belt: 12 triangles, crisp specular planes)
  const top: [number, number, number] = [0, 1.0, 0];
  const bot: [number, number, number] = [0, -1.0, 0];
  const sides = 6;
  const belt: Array<[number, number, number]> = [];
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2;
    belt.push([Math.cos(a) * 0.86, 0, Math.sin(a) * 0.86]);
  }

  const posArr: number[] = [];
  const normArr: number[] = [];
  const triIdx: number[] = [];
  const wireIdx: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
    const base = posArr.length / 3;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    posArr.push(...a, ...b, ...c);
    normArr.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    triIdx.push(base, base + 1, base + 2);
    wireIdx.push(base, base + 1, base + 1, base + 2, base + 2, base);
  };

  for (let i = 0; i < sides; i += 1) {
    const curr = belt[i]!;
    const next = belt[(i + 1) % sides]!;
    pushTri(top, next, curr);
    pushTri(bot, curr, next);
  }

  const uniqueVertices = new Float32Array([
    ...top,
    ...bot,
    ...belt.flat(),
  ]);

  return {
    positions: new Float32Array(posArr),
    normals: new Float32Array(normArr),
    triIndices: new Uint16Array(triIdx),
    wireIndices: new Uint16Array(wireIdx),
    uniqueVertices,
  };
}

function mat4Multiply(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        a[0 * 4 + row]! * b[col * 4 + 0]! +
        a[1 * 4 + row]! * b[col * 4 + 1]! +
        a[2 * 4 + row]! * b[col * 4 + 2]! +
        a[3 * 4 + row]! * b[col * 4 + 3]!;
    }
  }
  return out;
}

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4Model(rx: number, ry: number, scale: number, tx: number, ty: number, tz: number): Float32Array {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);

  const m = new Float32Array(16);
  m[0] = cy * scale;
  m[1] = sx * sy * scale;
  m[2] = -cx * sy * scale;
  m[3] = 0;

  m[4] = 0;
  m[5] = cx * scale;
  m[6] = sx * scale;
  m[7] = 0;

  m[8] = sy * scale;
  m[9] = -sx * cy * scale;
  m[10] = cx * cy * scale;
  m[11] = 0;

  m[12] = tx;
  m[13] = ty;
  m[14] = tz;
  m[15] = 1;
  return m;
}

function projectPointToViewport(
  mvp: Float32Array,
  x: number,
  y: number,
  z: number,
  canvasRect: DOMRect,
): { sx: number; sy: number } {
  const cx = mvp[0]! * x + mvp[4]! * y + mvp[8]! * z + mvp[12]!;
  const cy = mvp[1]! * x + mvp[5]! * y + mvp[9]! * z + mvp[13]!;
  const cw = mvp[3]! * x + mvp[7]! * y + mvp[11]! * z + mvp[15]! || 1;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return {
    sx: canvasRect.left + (ndcX * 0.5 + 0.5) * canvasRect.width,
    sy: canvasRect.top + (1 - (ndcY * 0.5 + 0.5)) * canvasRect.height,
  };
}

class SharedWebGLManager {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private gpu: PrismGpuBuffers | null = null;
  private bindings = new Map<string, PrismHostBinding>();
  private activeBindingId: string | null = null;
  private rafId: number | null = null;
  private lastTs = 0;
  private angleY = 0.52;
  private angleX = 0.34;
  private contextLost = false;
  private isVisibleInViewport = true;
  private isDocHidden = false;
  private observer: IntersectionObserver | null = null;
  private visibilityListenerBound = false;

  private readonly onVisibilityChange = () => {
    this.isDocHidden = typeof document !== 'undefined' ? document.hidden : false;
    if (this.isDocHidden) {
      this.stopLoop();
    } else if (this.bindings.size > 0 && !this.contextLost && this.isVisibleInViewport) {
      this.startLoop();
    }
  };

  private readonly handleContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
    this.stopLoop();
    for (const binding of this.bindings.values()) {
      binding.onContextLost();
    }
  };

  private readonly handleContextRestored = () => {
    this.contextLost = false;
    if (this.gl) {
      this.disposeGpuBuffers();
      this.gpu = this.initGpuBuffers(this.gl);
    }
    if (this.bindings.size > 0 && !this.isDocHidden && this.isVisibleInViewport) {
      this.startLoop();
    }
  };

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public getActiveContextCount(): number {
    return this.gl && !this.contextLost ? 1 : 0;
  }

  public getCanvas(): HTMLCanvasElement | null {
    return this.canvas;
  }

  public acquire(binding: PrismHostBinding): boolean {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
      return false;
    }

    this.bindings.set(binding.id, binding);
    this.activeBindingId = binding.id;

    if (!this.ensureContext()) {
      this.bindings.delete(binding.id);
      if (this.activeBindingId === binding.id) {
        this.activeBindingId = this.bindings.keys().next().value ?? null;
      }
      return false;
    }

    if (this.canvas && this.canvas.parentElement !== binding.container) {
      binding.container.appendChild(this.canvas);
    }

    if (!this.visibilityListenerBound) {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
      this.visibilityListenerBound = true;
    }

    this.attachIntersectionObserver(binding.container);
    this.isDocHidden = document.hidden;

    if (!this.contextLost && !this.isDocHidden) {
      this.renderFrame(performance.now());
      this.startLoop();
    }
    return !this.contextLost;
  }

  public release(bindingId: string): void {
    this.bindings.delete(bindingId);
    if (this.activeBindingId === bindingId) {
      const next = this.bindings.values().next().value as PrismHostBinding | undefined;
      if (next && this.canvas) {
        this.activeBindingId = next.id;
        next.container.appendChild(this.canvas);
        this.attachIntersectionObserver(next.container);
      } else {
        this.activeBindingId = null;
      }
    }

    if (this.bindings.size === 0) {
      this.dispose();
    }
  }

  public dispose(): void {
    this.stopLoop();
    this.observer?.disconnect();
    this.observer = null;

    if (this.visibilityListenerBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
      this.visibilityListenerBound = false;
    }

    this.disposeGpuBuffers();

    if (this.canvas) {
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.canvas.remove();
    }

    this.canvas = null;
    this.gl = null;
    this.contextLost = false;
    this.lastTs = 0;
  }

  private ensureContext(): boolean {
    if (this.contextLost) return false;
    if (this.gl && this.canvas && this.gpu) return true;

    if (!this.canvas) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('data-kaiwu-webgl-singleton', 'true');
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.pointerEvents = 'none';
      canvas.addEventListener('webglcontextlost', this.handleContextLost);
      canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
      this.canvas = canvas;
    }

    if (!this.gl) {
      try {
        const ctx =
          this.canvas.getContext('webgl', {
            alpha: true,
            antialias: true,
            powerPreference: 'default',
            preserveDrawingBuffer: false,
          }) ??
          (this.canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
        if (!ctx) {
          return false;
        }
        this.gl = ctx;
      } catch {
        return false;
      }
    }

    if (!this.gpu && this.gl) {
      this.gpu = this.initGpuBuffers(this.gl);
    }

    return Boolean(this.gl && this.gpu);
  }

  private initGpuBuffers(gl: WebGLRenderingContext): PrismGpuBuffers | null {
    const vsSource = `
      attribute vec3 aPos;
      attribute vec3 aNorm;
      uniform mat4 uMvp;
      uniform mat4 uModel;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = uModel * vec4(aPos, 1.0);
        vWorldPos = worldPos.xyz;
        vNormal = normalize((uModel * vec4(aNorm, 0.0)).xyz);
        gl_Position = uMvp * vec4(aPos, 1.0);
      }
    `;

    const fsSource = `
      precision mediump float;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      uniform vec3 uBaseColor;
      uniform float uMetalness;
      uniform float uRoughness;
      uniform float uWireframe;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 L1 = normalize(vec3(0.65, 0.85, 0.72));
        vec3 L2 = normalize(vec3(-0.7, -0.35, 0.6));
        vec3 V = normalize(vec3(0.0, 0.0, 3.6) - vWorldPos);
        vec3 H = normalize(L1 + V);
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0) * 0.42;
        float shininess = mix(96.0, 8.0, clamp(uRoughness, 0.05, 0.95));
        float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.32, 1.25, uMetalness);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6) * (0.28 + 0.5 * uMetalness);
        vec3 base = mix(vec3(0.16, 0.20, 0.28), uBaseColor, 0.55 + 0.35 * uMetalness);
        vec3 col = base * (0.28 + diff1 * 0.78 + diff2) + vec3(0.92, 0.96, 1.0) * (spec + fresnel);
        if (uWireframe > 0.5) {
          col = mix(uBaseColor, vec3(0.95, 0.98, 1.0), 0.45);
        }
        gl_FragColor = vec4(col, 0.96);
      }
    `;

    const vs = gl.createShader(gl.VERTEX_SHADER);
    const fs = gl.createShader(gl.FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (!vs || !fs || !program) return null;

    gl.shaderSource(vs, vsSource);
    gl.compileShader(vs);
    gl.shaderSource(fs, fsSource);
    gl.compileShader(fs);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    const geom = createOctaPrismGeometry();
    const posBuffer = gl.createBuffer();
    const normBuffer = gl.createBuffer();
    const triIndexBuffer = gl.createBuffer();
    const wireIndexBuffer = gl.createBuffer();
    if (!posBuffer || !normBuffer || !triIndexBuffer || !wireIndexBuffer) {
      return null;
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, geom.positions, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ARRAY_BUFFER, normBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, geom.normals, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.triIndices, gl.STATIC_DRAW);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wireIndexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geom.wireIndices, gl.STATIC_DRAW);

    return {
      program,
      vertexShader: vs,
      fragmentShader: fs,
      posBuffer,
      normBuffer,
      triIndexBuffer,
      wireIndexBuffer,
      triIndexCount: geom.triIndices.length,
      wireIndexCount: geom.wireIndices.length,
      vertices: geom.uniqueVertices,
    };
  }

  private disposeGpuBuffers(): void {
    if (!this.gl || !this.gpu) return;
    const gl = this.gl;
    gl.deleteBuffer(this.gpu.posBuffer);
    gl.deleteBuffer(this.gpu.normBuffer);
    gl.deleteBuffer(this.gpu.triIndexBuffer);
    gl.deleteBuffer(this.gpu.wireIndexBuffer);
    gl.deleteProgram(this.gpu.program);
    gl.deleteShader(this.gpu.vertexShader);
    gl.deleteShader(this.gpu.fragmentShader);
    this.gpu = null;
  }

  private attachIntersectionObserver(target: HTMLElement): void {
    this.observer?.disconnect();
    if (typeof IntersectionObserver === 'undefined') {
      this.isVisibleInViewport = true;
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        this.isVisibleInViewport = visible;
        if (!visible) {
          this.stopLoop();
        } else if (!this.isDocHidden && !this.contextLost && this.bindings.size > 0) {
          this.startLoop();
        }
      },
      { threshold: 0.02 },
    );
    this.observer.observe(target);
  }

  private startLoop(): void {
    if (this.rafId !== null || typeof requestAnimationFrame === 'undefined') return;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      if (this.contextLost || this.isDocHidden || !this.isVisibleInViewport || this.bindings.size === 0) {
        this.rafId = null;
        return;
      }
      this.renderFrame(ts);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private renderFrame(ts: number): void {
    if (!this.gl || !this.canvas || !this.gpu || !this.activeBindingId) return;
    const binding = this.bindings.get(this.activeBindingId);
    if (!binding) return;

    const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    const params = binding.getParams();
    const effectiveSpeed = params.reducedMotion ? 0 : params.rotationSpeed;
    this.angleY += dt * effectiveSpeed * 1.15;
    this.angleX = params.reducedMotion ? 0.34 : 0.34 + Math.sin(this.angleY * 0.6) * 0.14;

    const canvasRect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const pixelW = Math.max(1, Math.round((canvasRect.width || 320) * dpr));
    const pixelH = Math.max(1, Math.round((canvasRect.height || 240) * dpr));
    if (this.canvas.width !== pixelW || this.canvas.height !== pixelH) {
      this.canvas.width = pixelW;
      this.canvas.height = pixelH;
    }

    const gl = this.gl;
    gl.viewport(0, 0, pixelW, pixelH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const aspect = pixelW / Math.max(1, pixelH);
    const fovRad = (42 * Math.PI) / 180;
    const cameraZ = -3.8;
    const proj = mat4Perspective(fovRad, aspect, 0.1, 20);

    // Align 3D prism center & scale directly to the DOM proxy element rect (zero-drift sync)
    let tx = 0;
    let ty = 0;
    let modelScale = 0.88;
    const proxyRect = binding.proxyEl?.getBoundingClientRect();
    if (proxyRect && canvasRect.width > 0 && canvasRect.height > 0 && proxyRect.width > 0 && proxyRect.height > 0) {
      const proxyCx = proxyRect.left + proxyRect.width / 2;
      const proxyCy = proxyRect.top + proxyRect.height / 2;
      const ndcX = ((proxyCx - canvasRect.left) / canvasRect.width) * 2 - 1;
      const ndcY = 1 - ((proxyCy - canvasRect.top) / canvasRect.height) * 2;
      const visibleHeight = 2 * Math.tan(fovRad / 2) * Math.abs(cameraZ);
      const visibleWidth = visibleHeight * aspect;
      tx = ndcX * (visibleWidth / 2);
      ty = ndcY * (visibleHeight / 2);
      const targetHeightFrac = proxyRect.height / canvasRect.height;
      modelScale = Math.max(0.35, Math.min(1.4, (targetHeightFrac * visibleHeight) / 2.0));
    }

    const model = mat4Model(this.angleX, this.angleY, modelScale, tx, ty, cameraZ);
    const mvp = mat4Multiply(proj, model);

    gl.useProgram(this.gpu.program);
    const posLoc = gl.getAttribLocation(this.gpu.program, 'aPos');
    const normLoc = gl.getAttribLocation(this.gpu.program, 'aNorm');

    gl.bindBuffer(gl.ARRAY_BUFFER, this.gpu.posBuffer);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.gpu.normBuffer);
    gl.enableVertexAttribArray(normLoc);
    gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);

    gl.uniformMatrix4fv(gl.getUniformLocation(this.gpu.program, 'uMvp'), false, mvp);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.gpu.program, 'uModel'), false, model);
    const [r, g, b] = parseHexToRgb(params.accentHex);
    gl.uniform3f(gl.getUniformLocation(this.gpu.program, 'uBaseColor'), r, g, b);
    gl.uniform1f(gl.getUniformLocation(this.gpu.program, 'uMetalness'), params.metalness);
    gl.uniform1f(gl.getUniformLocation(this.gpu.program, 'uRoughness'), params.roughness);
    gl.uniform1f(gl.getUniformLocation(this.gpu.program, 'uWireframe'), params.wireframe ? 1.0 : 0.0);

    if (params.wireframe) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gpu.wireIndexBuffer);
      gl.drawElements(gl.LINES, this.gpu.wireIndexCount, gl.UNSIGNED_SHORT, 0);
    } else {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.gpu.triIndexBuffer);
      gl.drawElements(gl.TRIANGLES, this.gpu.triIndexCount, gl.UNSIGNED_SHORT, 0);
    }

    // Project 3D bounding vertices and sync DOM proxy rect attribute
    if (binding.proxyEl && canvasRect.width > 0 && canvasRect.height > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const verts = this.gpu.vertices;
      for (let i = 0; i < verts.length; i += 3) {
        const pt = projectPointToViewport(mvp, verts[i]!, verts[i + 1]!, verts[i + 2]!, canvasRect);
        if (pt.sx < minX) minX = pt.sx;
        if (pt.sx > maxX) maxX = pt.sx;
        if (pt.sy < minY) minY = pt.sy;
        if (pt.sy > maxY) maxY = pt.sy;
      }

      // Fit proxy overlay box accurately to projected 3D bounds so DOM proxy and 3D projection stay locked within <= 0.5px
      const projectedWidth = Math.max(24, Math.round((maxX - minX) * 10) / 10);
      const projectedHeight = Math.max(24, Math.round((maxY - minY) * 10) / 10);
      const projectedX = Math.round(minX * 10) / 10;
      const projectedY = Math.round(minY * 10) / 10;

      const relLeft = Math.round((projectedX - canvasRect.left) * 10) / 10;
      const relTop = Math.round((projectedY - canvasRect.top) * 10) / 10;
      binding.proxyEl.style.left = `${relLeft}px`;
      binding.proxyEl.style.top = `${relTop}px`;
      binding.proxyEl.style.width = `${projectedWidth}px`;
      binding.proxyEl.style.height = `${projectedHeight}px`;

      const finalRect = binding.proxyEl.getBoundingClientRect();
      const synced: ProjectedRect = {
        x: Math.round(finalRect.left * 10) / 10,
        y: Math.round(finalRect.top * 10) / 10,
        width: Math.round(finalRect.width * 10) / 10,
        height: Math.round(finalRect.height * 10) / 10,
      };
      binding.proxyEl.setAttribute('data-3d-projected-rect', JSON.stringify(synced));
      binding.onProjectedRect?.(synced);
    }
  }
}

let singletonInstance: SharedWebGLManager | null = null;

export function getSharedWebGLManager(): SharedWebGLManager {
  if (!singletonInstance) {
    singletonInstance = new SharedWebGLManager();
  }
  return singletonInstance;
}
