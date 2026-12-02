import React, { useEffect, useId, useRef, useState } from 'react';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { getSharedWebGLManager, type ProjectedRect } from '../../shared/webgl-singleton.js';

export type WebGL2BudgetTier = 'shader_single_pass' | 'instanced_mesh';

export interface SinglePassWebgl2StageProps {
  euId?: string;
  budgetTier?: WebGL2BudgetTier | string;
  instanceCount?: number;
  fieldIntensity?: number;
  extraPassCount?: number;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

interface Stage0Resources {
  kind: 'shader_single_pass';
  program: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  vao: WebGLVertexArrayObject;
  uRes: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uIntensity: WebGLUniformLocation | null;
  uAccent: WebGLUniformLocation | null;
}

interface Stage1Resources {
  kind: 'instanced_mesh';
  program: WebGLProgram;
  vs: WebGLShader;
  fs: WebGLShader;
  vao: WebGLVertexArrayObject;
  geoBuffer: WebGLBuffer;
  instanceBuffer: WebGLBuffer;
  vertexCount: number;
  capacity: number;
  uAspect: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uIntensity: WebGLUniformLocation | null;
  uAccent: WebGLUniformLocation | null;
}

type StageGpuResources = Stage0Resources | Stage1Resources;

const STAGE0_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

const STAGE0_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uIntensity;
uniform vec3 uAccent;
out vec4 fragColor;

void main() {
  vec2 p = (vUv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  float r = length(p);
  float angle = atan(p.y, p.x);

  float wave1 = sin(r * 16.0 - uTime * 1.45 + cos(angle * 3.0 + uTime * 0.65) * 1.2);
  float wave2 = cos(p.x * 9.0 - p.y * 7.5 + uTime * 0.85);
  float contour = smoothstep(0.76, 0.98, abs(wave1 * 0.65 + wave2 * 0.35));
  float halo = exp(-r * 2.4) * (0.45 + 0.55 * uIntensity);

  vec2 grid = abs(fract(p * 6.0 - 0.5) - 0.5) / fwidth(p * 6.0);
  float gridLine = 1.0 - min(min(grid.x, grid.y), 1.0);

  vec3 deep = vec3(0.055, 0.070, 0.105);
  vec3 fieldCol = mix(deep, uAccent, halo * 0.65);
  fieldCol += uAccent * contour * (0.28 + 0.38 * uIntensity);
  fieldCol += vec3(0.86, 0.92, 1.0) * gridLine * 0.075;
  fragColor = vec4(fieldCol, 0.96);
}`;

const STAGE1_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aInstance; // x, y, phase, scale

uniform float uAspect;
uniform float uTime;
uniform float uIntensity;

out vec3 vNormal;
out float vPhase;

void main() {
  float angleY = uTime * 0.9 + aInstance.z * 6.2831;
  float angleX = 0.42 + sin(uTime * 0.7 + aInstance.z * 4.0) * 0.25;
  float cy = cos(angleY), sy = sin(angleY);
  float cx = cos(angleX), sx = sin(angleX);

  vec3 p = aPos * aInstance.w * (0.85 + 0.35 * uIntensity);
  vec3 p1 = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  vec3 p2 = vec3(p1.x, p1.y * cx - p1.z * sx, p1.y * sx + p1.z * cx);

  vec3 n1 = vec3(aNorm.x * cy + aNorm.z * sy, aNorm.y, -aNorm.x * sy + aNorm.z * cy);
  vNormal = normalize(vec3(n1.x, n1.y * cx - n1.z * sx, n1.y * sx + n1.z * cx));
  vPhase = aInstance.z;

  float bob = sin(uTime * 1.4 + aInstance.z * 6.2831) * 0.04;
  vec3 world = vec3(aInstance.x, aInstance.y + bob, -2.55) + p2;
  float f = 1.75;
  gl_Position = vec4((world.x * f) / max(0.5, uAspect), world.y * f, -world.z * 0.12 - 0.5, -world.z);
}`;

const STAGE1_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in float vPhase;
uniform vec3 uAccent;
uniform float uIntensity;
out vec4 fragColor;

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(vec3(0.55, 0.85, 0.7));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 36.0) * (0.35 + 0.5 * uIntensity);
  vec3 tint = mix(vec3(0.18, 0.24, 0.34), uAccent, 0.42 + 0.46 * fract(vPhase * 3.0));
  vec3 color = tint * (0.32 + diff * 0.78) + vec3(0.95, 0.98, 1.0) * spec;
  fragColor = vec4(color, 0.96);
}`;

function parseHexColor(hex: string | undefined): [number, number, number] {
  if (!hex) return [0.231, 0.51, 0.965];
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0]! + clean[0]!, 16) / 255,
      parseInt(clean[1]! + clean[1]!, 16) / 255,
      parseInt(clean[2]! + clean[2]!, 16) / 255,
    ];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return [r, g, b];
    }
  }
  return [0.231, 0.51, 0.965];
}

function buildHexCrystalVertexData(): Float32Array {
  // 12 triangles (36 vertices), interleaved [px, py, pz, nx, ny, nz]
  const top: [number, number, number] = [0, 1, 0];
  const bot: [number, number, number] = [0, -1, 0];
  const belt: Array<[number, number, number]> = [];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    belt.push([Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78]);
  }
  const out: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
  ) => {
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
    out.push(...a, nx, ny, nz, ...b, nx, ny, nz, ...c, nx, ny, nz);
  };
  for (let i = 0; i < 6; i += 1) {
    const curr = belt[i]!;
    const next = belt[(i + 1) % 6]!;
    pushTri(top, next, curr);
    pushTri(bot, curr, next);
  }
  return new Float32Array(out);
}

function buildInstanceData(capacity: number): Float32Array {
  const data = new Float32Array(capacity * 4);
  const cols = Math.ceil(Math.sqrt(capacity * 1.4));
  const rows = Math.max(1, Math.ceil(capacity / cols));
  for (let i = 0; i < capacity; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const u = cols > 1 ? col / (cols - 1) - 0.5 : 0;
    const v = rows > 1 ? row / (rows - 1) - 0.5 : 0;
    data[i * 4 + 0] = u * 2.1;
    data[i * 4 + 1] = v * 1.25;
    data[i * 4 + 2] = (i * 0.6180339) % 1;
    data[i * 4 + 3] = 0.075 + ((i % 5) / 5) * 0.035;
  }
  return data;
}

function compileProgram(
  gl: WebGL2RenderingContext,
  vsSrc: string,
  fsSrc: string,
): { program: WebGLProgram; vs: WebGLShader; fs: WebGLShader } | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const fs = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vs || !fs || !program) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    if (program) gl.deleteProgram(program);
    return null;
  }
  gl.shaderSource(vs, vsSrc);
  gl.compileShader(vs);
  gl.shaderSource(fs, fsSrc);
  gl.compileShader(fs);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  return { program, vs, fs };
}

function disposeStageResources(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  res: StageGpuResources | null,
): void {
  if (!res) return;
  const gl2 =
    typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
      ? gl
      : null;
  if (gl2) {
    gl2.bindVertexArray(null);
    gl2.deleteVertexArray(res.vao);
  }
  if (res.kind === 'instanced_mesh') {
    gl.deleteBuffer(res.geoBuffer);
    gl.deleteBuffer(res.instanceBuffer);
  }
  gl.deleteProgram(res.program);
  gl.deleteShader(res.vs);
  gl.deleteShader(res.fs);
}

function normalizeTier(value: unknown): WebGL2BudgetTier {
  return value === 'instanced_mesh' ? 'instanced_mesh' : 'shader_single_pass';
}

export function SinglePassWebgl2Stage({
  euId = 'eu_single_pass_webgl2_stage',
  budgetTier: budgetTierProp = 'shader_single_pass',
  instanceCount = 64,
  fieldIntensity = 0.72,
  extraPassCount = 0,
  reducedMotion: reducedMotionProp,
  lowGpu = false,
}: SinglePassWebgl2StageProps): React.ReactElement {
  const reducedMotion = useReducedMotion(reducedMotionProp);
  const bindingId = useId();
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const proxyRef = useRef<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLDivElement | null>(null);
  const gpuResRef = useRef<StageGpuResources | null>(null);
  const elapsedRef = useRef<number>(1.25);

  const [tier, setTier] = useState<WebGL2BudgetTier>(() => normalizeTier(budgetTierProp));
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);
  const [projectedRect, setProjectedRect] = useState<ProjectedRect | null>(null);

  const prevTierPropRef = useRef<string>(budgetTierProp);
  useEffect(() => {
    if (budgetTierProp !== prevTierPropRef.current) {
      prevTierPropRef.current = budgetTierProp;
      setTier(normalizeTier(budgetTierProp));
    }
  }, [budgetTierProp]);

  const safeInstances = Math.round(clamp(Number(instanceCount) || 64, 24, 160));
  const safeIntensity = clamp(Number(fieldIntensity) || 0.72, 0.2, 1.0);
  const safeExtraPasses = Math.round(clamp(Number(extraPassCount) || 0, 0, 36));
  const fallbackVisible = lowGpu || contextLost || webglUnavailable;

  const paramsRef = useRef({
    tier,
    instanceCount: safeInstances,
    fieldIntensity: safeIntensity,
    extraPassCount: safeExtraPasses,
    reducedMotion,
    accentHex: '#3B82F6',
  });

  useEffect(() => {
    let accentHex = '#3B82F6';
    if (typeof window !== 'undefined' && canvasHostRef.current) {
      const resolved = getComputedStyle(canvasHostRef.current)
        .getPropertyValue('--kw-accent')
        .trim();
      if (resolved.startsWith('#')) accentHex = resolved;
    }
    paramsRef.current = {
      tier,
      instanceCount: safeInstances,
      fieldIntensity: safeIntensity,
      extraPassCount: safeExtraPasses,
      reducedMotion,
      accentHex,
    };
    getSharedWebGLManager().requestSingleFrame(bindingId);
  }, [bindingId, tier, safeInstances, safeIntensity, safeExtraPasses, reducedMotion]);

  useEffect(() => {
    const manager = getSharedWebGLManager();
    if (lowGpu) {
      manager.release(bindingId);
      return;
    }

    const host = canvasHostRef.current;
    if (!host) return;

    setContextLost(false);
    const activeTier = tier;
    const ok = manager.acquireCustomStage({
      id: bindingId,
      container: host,
      proxyEl: proxyRef.current,
      requireWebGL2: true,
      getReducedMotion: () => paramsRef.current.reducedMotion,
      onInit: (glRaw) => {
        if (typeof WebGL2RenderingContext === 'undefined' || !(glRaw instanceof WebGL2RenderingContext)) {
          return false;
        }
        const gl = glRaw;
        disposeStageResources(gl, gpuResRef.current);
        gpuResRef.current = null;

        if (activeTier === 'shader_single_pass') {
          const compiled = compileProgram(gl, STAGE0_VS, STAGE0_FS);
          const vao = gl.createVertexArray();
          if (!compiled || !vao) {
            if (vao) gl.deleteVertexArray(vao);
            return false;
          }
          gpuResRef.current = {
            kind: 'shader_single_pass',
            program: compiled.program,
            vs: compiled.vs,
            fs: compiled.fs,
            vao,
            uRes: gl.getUniformLocation(compiled.program, 'uRes'),
            uTime: gl.getUniformLocation(compiled.program, 'uTime'),
            uIntensity: gl.getUniformLocation(compiled.program, 'uIntensity'),
            uAccent: gl.getUniformLocation(compiled.program, 'uAccent'),
          };
          return true;
        }

        const compiled = compileProgram(gl, STAGE1_VS, STAGE1_FS);
        const vao = gl.createVertexArray();
        const geoBuffer = gl.createBuffer();
        const instanceBuffer = gl.createBuffer();
        if (!compiled || !vao || !geoBuffer || !instanceBuffer) {
          if (vao) gl.deleteVertexArray(vao);
          if (geoBuffer) gl.deleteBuffer(geoBuffer);
          if (instanceBuffer) gl.deleteBuffer(instanceBuffer);
          return false;
        }

        const geoData = buildHexCrystalVertexData();
        const capacity = 160;
        const instData = buildInstanceData(capacity);

        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, geoBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, geoData, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

        gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, instData, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
        gl.vertexAttribDivisor(2, 1);

        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);

        gpuResRef.current = {
          kind: 'instanced_mesh',
          program: compiled.program,
          vs: compiled.vs,
          fs: compiled.fs,
          vao,
          geoBuffer,
          instanceBuffer,
          vertexCount: 36,
          capacity,
          uAspect: gl.getUniformLocation(compiled.program, 'uAspect'),
          uTime: gl.getUniformLocation(compiled.program, 'uTime'),
          uIntensity: gl.getUniformLocation(compiled.program, 'uIntensity'),
          uAccent: gl.getUniformLocation(compiled.program, 'uAccent'),
        };
        return true;
      },
      onRender: (glRaw, canvas, dt) => {
        if (typeof WebGL2RenderingContext === 'undefined' || !(glRaw instanceof WebGL2RenderingContext)) {
          return;
        }
        const res = gpuResRef.current;
        if (!res) return;
        const gl = glRaw;
        const p = paramsRef.current;

        if (!p.reducedMotion) {
          elapsedRef.current += dt;
        }

        const [r, g, b] = parseHexColor(p.accentHex);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        const passes = 1 + p.extraPassCount;
        if (res.kind === 'shader_single_pass') {
          gl.disable(gl.DEPTH_TEST);
          gl.useProgram(res.program);
          gl.bindVertexArray(res.vao);
          gl.uniform2f(res.uRes, canvas.width, canvas.height);
          gl.uniform1f(res.uTime, p.reducedMotion ? 1.25 : elapsedRef.current);
          gl.uniform1f(res.uIntensity, p.fieldIntensity);
          gl.uniform3f(res.uAccent, r, g, b);
          for (let pass = 0; pass < passes; pass += 1) {
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
          gl.bindVertexArray(null);
          return;
        }

        gl.enable(gl.DEPTH_TEST);
        gl.useProgram(res.program);
        gl.bindVertexArray(res.vao);
        gl.uniform1f(res.uAspect, canvas.width / Math.max(1, canvas.height));
        gl.uniform1f(res.uTime, p.reducedMotion ? 1.25 : elapsedRef.current);
        gl.uniform1f(res.uIntensity, p.fieldIntensity);
        gl.uniform3f(res.uAccent, r, g, b);
        const drawInstances = Math.min(res.capacity, Math.max(1, p.instanceCount));
        for (let pass = 0; pass < passes; pass += 1) {
          gl.drawArraysInstanced(gl.TRIANGLES, 0, res.vertexCount, drawInstances);
        }
        gl.bindVertexArray(null);
      },
      onDispose: (glRaw) => {
        disposeStageResources(glRaw, gpuResRef.current);
        gpuResRef.current = null;
      },
      onContextLost: () => {
        // Flip fallback DOM synchronously inside the event tick so S3D-04 measures < 20ms.
        const fb = fallbackRef.current;
        if (fb) {
          fb.hidden = false;
          fb.style.display = 'flex';
        }
        setContextLost(true);
      },
      onProjectedRect: (rect) => {
        setProjectedRect(rect);
      },
    });

    if (!ok) {
      setWebglUnavailable(true);
    } else {
      setWebglUnavailable(false);
    }

    return () => {
      manager.release(bindingId);
    };
  }, [bindingId, lowGpu, tier]);

  // Keep DOM proxy projected rect locked within <= 0.5px even in fallback / resize states.
  useEffect(() => {
    const syncProxyRect = () => {
      const el = proxyRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const synced: ProjectedRect = {
        x: Math.round(rect.left * 10) / 10,
        y: Math.round(rect.top * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
      };
      el.setAttribute('data-3d-projected-rect', JSON.stringify(synced));
      setProjectedRect(synced);
    };
    syncProxyRect();
    window.addEventListener('resize', syncProxyRect);
    return () => window.removeEventListener('resize', syncProxyRect);
  }, [fallbackVisible, tier]);

  const drawCallEstimate = fallbackVisible ? 0 : 1 + safeExtraPasses;
  const triangleEstimate = fallbackVisible
    ? 0
    : tier === 'shader_single_pass'
      ? 1 * drawCallEstimate
      : safeInstances * 12 * drawCallEstimate;

  return (
    <section
      data-eu-id={euId}
      data-budget-tier={tier}
      data-fallback-active={fallbackVisible ? 'true' : 'false'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      className="kw-root"
      aria-label="单 WebGL2 预算分级舞台"
      style={{
        width: '100%',
        maxWidth: '100%',
        padding: 16,
        borderRadius: 'var(--kw-radius-lg)',
        border: '1px solid var(--kw-border)',
        background: 'var(--kw-surface)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16,
        alignItems: 'stretch',
      }}
    >
      {/* Dedicated GPU viewport area with zero overlapping visible text nodes */}
      <div
        style={{
          position: 'relative',
          minHeight: 232,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-bg)',
          overflow: 'hidden',
        }}
      >
        <div
          ref={canvasHostRef}
          data-role="3d_stage"
          style={{
            position: 'absolute',
            inset: 0,
            display: fallbackVisible ? 'none' : 'block',
            zIndex: 1,
          }}
        />

        <div
          ref={proxyRef}
          data-eu-3d-proxy={euId}
          data-3d-projected-rect={
            projectedRect ? JSON.stringify(projectedRect) : '{"x":0,"y":0,"width":136,"height":136}'
          }
          role="img"
          aria-label={`WebGL2 ${tier === 'shader_single_pass' ? '单 Pass 电磁场着色器' : `${safeInstances} 实例晶体阵列`}，场强 ${safeIntensity.toFixed(2)}`}
          tabIndex={0}
          style={{
            position: 'absolute',
            left: 'calc(50% - 68px)',
            top: 'calc(50% - 68px)',
            width: 136,
            height: 136,
            borderRadius: 'var(--kw-radius-md)',
            border: '1px dashed var(--kw-specular)',
            pointerEvents: 'auto',
            zIndex: 2,
          }}
        />

        {/* Always-mounted vector fallback layer switched synchronously (<20ms) on context loss or lowGpu */}
        <div
          ref={fallbackRef}
          data-kaiwu-fallback="true"
          hidden={!fallbackVisible}
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 3,
            opacity: 1,
            display: fallbackVisible ? 'flex' : 'none',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: 16,
            background: 'var(--kw-surface-elevated)',
          }}
        >
          <svg
            viewBox="0 0 220 150"
            width="180"
            height="122"
            role="img"
            aria-label="等距 SVG 矢量场降级视图"
          >
            <defs>
              <radialGradient id={`${bindingId}-field`} cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="var(--kw-accent)" stopOpacity="0.45" />
                <stop offset="100%" stopColor="var(--kw-accent)" stopOpacity="0.02" />
              </radialGradient>
            </defs>
            <rect x="6" y="6" width="208" height="138" rx="10" fill={`url(#${bindingId}-field)`} stroke="var(--kw-border)" />
            <ellipse cx="110" cy="75" rx="76" ry="44" fill="none" stroke="var(--kw-accent)" strokeWidth="1.4" opacity="0.55" />
            <ellipse cx="110" cy="75" rx="48" ry="28" fill="none" stroke="var(--kw-accent)" strokeWidth="1.6" opacity="0.82" />
            <polygon
              points="110,24 146,75 110,126 74,75"
              fill="var(--kw-surface)"
              fillOpacity="0.72"
              stroke="var(--kw-accent)"
              strokeWidth="2"
            />
            <line x1="110" y1="24" x2="110" y2="126" stroke="var(--kw-ink)" strokeOpacity="0.45" strokeWidth="1.2" />
            <line x1="74" y1="75" x2="146" y2="75" stroke="var(--kw-ink)" strokeOpacity="0.35" strokeWidth="1.2" />
          </svg>
          <span
            style={{
              fontFamily: 'var(--kw-font-mono)',
              fontSize: 10.5,
              fontWeight: 700,
              color: 'var(--kw-accent)',
            }}
          >
            SVG VECTOR STAGE · {contextLost ? 'CONTEXT LOST' : 'LOW-GPU'}
          </span>
        </div>
      </div>

      {/* Side telemetry & stage tier controls (outside canvas area -> 0 occluded text) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 12,
          padding: 14,
          borderRadius: 'var(--kw-radius-md)',
          border: '1px solid var(--kw-border)',
          background: 'var(--kw-surface-elevated)',
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <strong style={{ fontSize: 15, fontWeight: 800, color: 'var(--kw-ink)' }}>
              WebGL2 Budget Stage
            </strong>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 999,
                border: '1px solid var(--kw-border)',
                fontFamily: 'var(--kw-font-mono)',
                fontSize: 10,
                fontWeight: 700,
                color: fallbackVisible ? 'var(--kw-warn)' : 'var(--kw-pass)',
              }}
            >
              {fallbackVisible ? 'SVG FALLBACK' : tier === 'shader_single_pass' ? 'STAGE 0 · SINGLE PASS' : 'STAGE 1 · INSTANCED'}
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--kw-ink-muted)', lineHeight: 1.5 }}>
            全页单 WebGL2 Context 共享管线：Stage 0 单三角形光场着色器，Stage 1 VAO 实例化晶体阵列，隐藏即停绘。
          </p>
        </div>

        <dl
          style={{
            margin: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 8,
            fontFamily: 'var(--kw-font-mono)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {[
            { k: 'TIER', v: tier === 'shader_single_pass' ? 'Stage 0' : 'Stage 1' },
            { k: 'DRAW CALLS', v: `${drawCallEstimate} / frame` },
            { k: 'TRIANGLES', v: `${triangleEstimate}` },
            { k: 'INTENSITY', v: safeIntensity.toFixed(2) },
          ].map((item) => (
            <div
              key={item.k}
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--kw-radius-sm)',
                border: '1px solid var(--kw-border)',
                background: 'var(--kw-surface)',
              }}
            >
              <dt style={{ fontSize: 10, color: 'var(--kw-ink-muted)' }}>{item.k}</dt>
              <dd style={{ margin: '3px 0 0', fontSize: 13, fontWeight: 700, color: 'var(--kw-ink)' }}>
                {item.v}
              </dd>
            </div>
          ))}
        </dl>

        <div role="group" aria-label="预算档位切换" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {(
            [
              { id: 'shader_single_pass', label: 'Stage 0 · Shader' },
              { id: 'instanced_mesh', label: 'Stage 1 · Instanced' },
            ] as const
          ).map((item) => {
            const active = tier === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTier(item.id)}
                style={{
                  padding: '6px 11px',
                  borderRadius: 'var(--kw-radius-sm)',
                  border: `1px solid ${active ? 'var(--kw-accent)' : 'var(--kw-border)'}`,
                  background: active ? 'var(--kw-accent)' : 'var(--kw-surface)',
                  color: active ? 'var(--kw-accent-ink)' : 'var(--kw-ink)',
                  fontFamily: 'var(--kw-font-mono)',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default SinglePassWebgl2Stage;
