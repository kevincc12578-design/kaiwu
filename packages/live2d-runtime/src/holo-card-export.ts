import {
  assertHoloCardProject,
  HOLO_FOIL_PRESETS,
  type HoloCardProjectV1,
  type HoloFoilPreset,
} from './holo-card-schema.js';
import {
  getHoloFoilPresetParams,
  HOLO_CARD_FRAGMENT_SHADER,
  HOLO_CARD_VERTEX_SHADER,
  type HoloFoilShaderParams,
} from './holo-card-renderer.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeParsed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeParsed);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error('INVALID_HOLO_CARD_JSON: forbidden key ' + key);
      }
      out[key] = sanitizeParsed(item);
    }
    return out;
  }
  return value;
}

/**
 * Serializes a HoloCardProjectV1 into lossless `.sarcard.json` UTF-8 text.
 */
export function serializeSarCardJson(project: HoloCardProjectV1): string {
  assertHoloCardProject(project);
  return JSON.stringify(project, null, 2);
}

/**
 * Parses and strictly validates `.sarcard.json` text back into a lossless HoloCardProjectV1.
 */
export function parseSarCardJson(jsonText: string): HoloCardProjectV1 {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('INVALID_HOLO_CARD_JSON: empty payload');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('INVALID_HOLO_CARD_JSON: malformed json');
  }
  const clean = sanitizeParsed(raw);
  assertHoloCardProject(clean);
  return structuredClone(clean);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeInlineJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function bootStandaloneHoloCard(
  initialProject: HoloCardProjectV1,
  foilTable: Record<HoloFoilPreset, HoloFoilShaderParams>,
  vsSource: string,
  fsSource: string,
) {
  const project: HoloCardProjectV1 = JSON.parse(JSON.stringify(initialProject));
  let foilPreset: HoloFoilPreset = project.foilPreset;
  let depthParallax = project.depthParallax;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let startTime = performance.now();

  const cardShell = document.getElementById('card-shell') as HTMLElement;
  const canvas = document.getElementById('holo-canvas') as HTMLCanvasElement;
  const backendBadge = document.getElementById('backend-badge') as HTMLElement;
  const tiltReadout = document.getElementById('tilt-readout') as HTMLElement;
  const parallaxSlider = document.getElementById('parallax-slider') as HTMLInputElement;
  const presetBar = document.getElementById('preset-bar') as HTMLElement;
  const resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
  const exportBtn = document.getElementById('export-sar-btn') as HTMLButtonElement;

  canvas.width = project.width;
  canvas.height = project.height;
  parallaxSlider.value = String(depthParallax);

  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const sortedLayers = [...project.roleLayerSource.layers].sort((a, b) => a.depth - b.depth);

  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
  const ctx2d = gl ? null : canvas.getContext('2d');
  const backend: 'webgl2' | 'canvas2d' = gl ? 'webgl2' : 'canvas2d';
  backendBadge.textContent = backend === 'webgl2' ? 'WebGL2 硬件全息' : 'Canvas2D 降级全息';

  let program: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  const uniforms: Record<string, WebGLUniformLocation | null> = {};
  const textures = new Map<string, WebGLTexture>();
  const images = new Map<string, HTMLImageElement>();

  if (gl) {
    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || 'shader error');
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSource);
    const fs = compile(gl.FRAGMENT_SHADER, fsSource);
    program = gl.createProgram()!;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    vao = gl.createVertexArray();
    for (const name of [
      'uTex', 'uOffset', 'uScale', 'uOpacity', 'uFoilMode', 'uFoilIntensity',
      'uSpecularPower', 'uTiltNorm', 'uGlare', 'uTime', 'uApplyFoil',
      'uMetalTint', 'uRainbowSpread', 'uScanlineFreq', 'uGlareIntensity', 'uGrainAmount',
    ]) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }
  }

  function computeTilt(px: number, py: number) {
    const x = clamp(px, -1, 1);
    const y = clamp(py, -1, 1);
    return {
      pointerX: x,
      pointerY: y,
      tiltX: -y * project.tiltMaxDeg,
      tiltY: x * project.tiltMaxDeg,
      glareX: clamp(0.5 + x * 0.42, 0, 1),
      glareY: clamp(0.5 + y * 0.42, 0, 1),
    };
  }

  function renderFrame(timeSec: number) {
    const t = computeTilt(currentX, currentY);
    const foil = foilTable[foilPreset];
    cardShell.style.transform =
      `perspective(1100px) rotateX(${t.tiltX.toFixed(2)}deg) rotateY(${t.tiltY.toFixed(2)}deg)`;
    tiltReadout.textContent =
      `俯仰 ${t.tiltX.toFixed(1)}° · 偏航 ${t.tiltY.toFixed(1)}° · 视差 ${Math.round(depthParallax * 100)}%`;

    if (gl && program && vao) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(uniforms.uTex!, 0);
      gl.uniform1i(uniforms.uFoilMode!, foil.modeIndex);
      gl.uniform1f(uniforms.uFoilIntensity!, project.foilIntensity);
      gl.uniform1f(uniforms.uSpecularPower!, project.specularPower);
      gl.uniform2f(uniforms.uTiltNorm!, t.pointerX, t.pointerY);
      gl.uniform2f(uniforms.uGlare!, t.glareX, t.glareY);
      gl.uniform1f(uniforms.uTime!, timeSec);
      gl.uniform3f(uniforms.uMetalTint!, foil.metalTint[0], foil.metalTint[1], foil.metalTint[2]);
      gl.uniform1f(uniforms.uRainbowSpread!, foil.rainbowSpread);
      gl.uniform1f(uniforms.uScanlineFreq!, foil.scanlineFreq);
      gl.uniform1f(uniforms.uGlareIntensity!, foil.glareIntensity);
      gl.uniform1f(uniforms.uGrainAmount!, foil.grainAmount);

      for (let i = 0; i < sortedLayers.length; i++) {
        const layer = sortedLayers[i]!;
        const tex = textures.get(layer.id);
        if (!tex) continue;
        const travel = layer.depth * depthParallax * 0.065;
        const scale = 1 + Math.abs(layer.depth) * depthParallax * 0.08;
        const applyFoil = layer.role === 'subject' || layer.role === 'foil-mask' || layer.role === 'frame' || i === sortedLayers.length - 1 ? 1.0 : 0.35;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform2f(uniforms.uOffset!, t.pointerX * travel, t.pointerY * travel);
        gl.uniform1f(uniforms.uScale!, scale);
        gl.uniform1f(uniforms.uOpacity!, layer.opacity);
        gl.uniform1f(uniforms.uApplyFoil!, applyFoil);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(null);
      return t;
    }

    if (ctx2d) {
      const w = canvas.width;
      const h = canvas.height;
      ctx2d.clearRect(0, 0, w, h);
      for (const layer of sortedLayers) {
        const img = images.get(layer.id);
        if (!img) continue;
        const travel = layer.depth * depthParallax * 0.065;
        const scale = 1 + Math.abs(layer.depth) * depthParallax * 0.08;
        const dw = w * scale;
        const dh = h * scale;
        const dx = (w - dw) * 0.5 + t.pointerX * travel * w;
        const dy = (h - dh) * 0.5 + t.pointerY * travel * h;
        ctx2d.save();
        ctx2d.globalAlpha = layer.opacity;
        ctx2d.drawImage(img, dx, dy, dw, dh);
        ctx2d.restore();
      }
      ctx2d.save();
      ctx2d.globalCompositeOperation = foilPreset === 'matte-museum' ? 'soft-light' : 'screen';
      const alpha = clamp(project.foilIntensity * foil.glareIntensity * 0.45, 0, 0.72);
      const rad = ctx2d.createRadialGradient(t.glareX * w, t.glareY * h, 0, t.glareX * w, t.glareY * h, h * 0.6);
      rad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx2d.fillStyle = rad;
      ctx2d.fillRect(0, 0, w, h);
      ctx2d.restore();
    }
    return t;
  }

  function updatePresetButtons() {
    for (const btn of Array.from(presetBar.querySelectorAll('button'))) {
      const active = btn.dataset.preset === foilPreset;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('active', active);
    }
  }

  for (const key of Object.keys(foilTable) as HoloFoilPreset[]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.preset = key;
    btn.textContent = foilTable[key].label;
    btn.onclick = () => {
      foilPreset = key;
      updatePresetButtons();
      renderFrame((performance.now() - startTime) / 1000);
    };
    presetBar.appendChild(btn);
  }
  updatePresetButtons();

  function setPointerFromClient(clientX: number, clientY: number) {
    const rect = cardShell.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    targetX = clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
    targetY = clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
  }

  cardShell.addEventListener('pointermove', (e) => setPointerFromClient(e.clientX, e.clientY));
  cardShell.addEventListener('pointerleave', () => { targetX = 0; targetY = 0; });
  cardShell.addEventListener('touchmove', (e) => {
    const touch = e.touches[0];
    if (touch) {
      e.preventDefault();
      setPointerFromClient(touch.clientX, touch.clientY);
    }
  }, { passive: false });
  cardShell.addEventListener('touchend', () => { targetX = 0; targetY = 0; });

  parallaxSlider.addEventListener('input', () => {
    depthParallax = clamp(Number(parallaxSlider.value) || 0, 0, 1);
  });

  resetBtn.addEventListener('click', () => {
    targetX = 0;
    targetY = 0;
    currentX = 0;
    currentY = 0;
    depthParallax = project.depthParallax;
    parallaxSlider.value = String(depthParallax);
    foilPreset = project.foilPreset;
    updatePresetButtons();
    renderFrame((performance.now() - startTime) / 1000);
  });

  exportBtn.addEventListener('click', () => {
    const snapshot = { ...project, foilPreset, depthParallax };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${project.projectId}.sarcard.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const ready = Promise.all(
    sortedLayers.map(
      (layer) =>
        new Promise<void>((resolve, reject) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            images.set(layer.id, img);
            if (gl) {
              const tex = gl.createTexture()!;
              gl.bindTexture(gl.TEXTURE_2D, tex);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
              gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
              gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
              textures.set(layer.id, tex);
            }
            resolve();
          };
          img.onerror = () => reject(new Error('decode failed: ' + layer.id));
          img.src = layer.dataUri;
        }),
    ),
  ).then(() => {
    renderFrame(0);
    const tick = (now: number) => {
      currentX += (targetX - currentX) * 0.16;
      currentY += (targetY - currentY) * 0.16;
      renderFrame((now - startTime) / 1000);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  Object.assign(window, {
    __KAIWU_HOLO_CARD__: {
      ready,
      backend,
      setTilt(px: number, py: number) {
        targetX = currentX = clamp(px, -1, 1);
        targetY = currentY = clamp(py, -1, 1);
        return renderFrame((performance.now() - startTime) / 1000);
      },
      setFoilPreset(next: HoloFoilPreset) {
        if (!foilTable[next]) throw new Error('INVALID_HOLO_CARD: foilPreset');
        foilPreset = next;
        updatePresetButtons();
        return renderFrame((performance.now() - startTime) / 1000);
      },
      getProject() {
        return { ...project, foilPreset, depthParallax };
      },
      getTelemetry() {
        return {
          backend,
          foilPreset,
          depthParallax,
          layerCount: sortedLayers.length,
          tilt: computeTilt(currentX, currentY),
        };
      },
    },
  });
}

/**
 * Builds a zero-external-link single-file offline HTML interactive holographic SAR card viewer
 * with embedded WebGL2 + Canvas 2D fallback renderer.
 */
export function buildStandaloneHoloCardHtml(project: HoloCardProjectV1): string {
  assertHoloCardProject(project);
  const foilTable = Object.fromEntries(
    HOLO_FOIL_PRESETS.map((preset) => [preset, getHoloFoilPresetParams(preset)]),
  ) as Record<HoloFoilPreset, HoloFoilShaderParams>;

  const title = escapeHtml(project.title);
  const cardNo = escapeHtml(project.metadata.cardNumber);
  const rarity = escapeHtml(project.metadata.rarity);
  const series = escapeHtml(project.metadata.series);
  const subtitle = project.metadata.subtitle ? escapeHtml(project.metadata.subtitle) : '';

  const args = [
    safeInlineJson(project),
    safeInlineJson(foilTable),
    safeInlineJson(HOLO_CARD_VERTEX_SHADER),
    safeInlineJson(HOLO_CARD_FRAGMENT_SHADER),
  ].join(',');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'">
<title>${title}</title>
<style>
:root{--bg:#0d1017;--surface:#151a24;--line:#263042;--ink:#eef3fb;--muted:#8f9bb3;--accent:${project.metadata.accentHex};--frame:${project.metadata.frameHex}}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;background:radial-gradient(circle at 50% 18%,#1b2335 0%,var(--bg) 68%);color:var(--ink);font:13px/1.45 "Segoe UI",system-ui,sans-serif;display:grid;grid-template-rows:auto minmax(0,1fr) auto}
header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 20px;border-color:var(--line);background:rgba(13,16,23,.82)}
header{border-bottom:1px solid var(--line)}
footer{border-top:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px}
.pill{border:1px solid var(--frame);color:var(--frame);padding:2px 8px;border-radius:999px;font-size:11px;letter-spacing:.08em;font-weight:600}
.muted{color:var(--muted)}
main{display:grid;place-items:center;padding:24px;overflow:hidden}
#card-shell{position:relative;width:min(76vw,380px);aspect-ratio:${project.width}/${project.height};border-radius:18px;padding:10px;background:linear-gradient(145deg,rgba(255,255,255,.14),rgba(255,255,255,.02));border:1px solid rgba(255,255,255,.18);box-shadow:0 28px 64px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06) inset;transform-style:preserve-3d;will-change:transform;touch-action:none;cursor:grab}
#holo-canvas{display:block;width:100%;height:100%;border-radius:12px;background:#0a0d14}
.card-overlay{position:absolute;left:26px;right:26px;bottom:22px;display:flex;justify-content:space-between;align-items:flex-end;pointer-events:none;text-shadow:0 2px 10px rgba(0,0,0,.85)}
.card-overlay strong{display:block;font-size:14px;letter-spacing:.04em}
.card-overlay span{font-size:11px;color:var(--frame);letter-spacing:.08em}
nav,.controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
button{background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:6px 11px;font:inherit;cursor:pointer;transition:border-color .15s,background .15s}
button:hover,button:focus-visible{border-color:var(--accent);outline:none}
button.active{background:rgba(111,231,255,.16);border-color:var(--accent);color:var(--accent)}
label{display:flex;align-items:center;gap:6px;color:var(--muted)}
input[type=range]{accent-color:var(--accent);width:110px}
</style>
</head>
<body>
<header>
  <div class="brand">
    <span class="pill">${rarity} · ${cardNo}</span>
    <strong>${title}</strong>
    <span class="muted">${series}</span>
  </div>
  <div class="controls">
    <span id="tilt-readout" class="muted">俯仰 0.0° · 偏航 0.0°</span>
    <span id="backend-badge" class="pill">初始化中</span>
  </div>
</header>
<main>
  <section id="card-shell" aria-label="${title}">
    <canvas id="holo-canvas"></canvas>
    <div class="card-overlay">
      <div><strong>${title}</strong><span>${subtitle || series}</span></div>
      <span>${cardNo}</span>
    </div>
  </section>
</main>
<footer>
  <nav id="preset-bar" aria-label="箔膜预设"></nav>
  <div class="controls">
    <label>深度视差<input id="parallax-slider" type="range" min="0" max="1" step="0.01"></label>
    <button id="reset-btn" type="button">居中重置</button>
    <button id="export-sar-btn" type="button">导出 .sarcard.json</button>
  </div>
</footer>
<script>(function(){var __name=function(f){return f};(${bootStandaloneHoloCard.toString()})(${args});})();</script>
</body>
</html>`;
}
