import type { EUContractGraph, ParamValue } from '@kaiwu/core-contracts';
import { escapeHtmlText } from '../security.js';
import { getNodeParams } from './shell-renderer.js';

export function renderSpatialShowcaseBody(
  contract: EUContractGraph,
  overrides?: Record<string, Record<string, ParamValue>>,
): string {
  const heroParams = getNodeParams(contract, 'eu-sp-hero', overrides);
  const prismParams = getNodeParams(contract, 'eu-sp-prism-stage', overrides);
  const deckParams = getNodeParams(contract, 'eu-sp-bookmark-deck', overrides);
  const bentoParams = getNodeParams(contract, 'eu-sp-bento-grid', overrides);
  const dialParams = getNodeParams(contract, 'eu-sp-dial', overrides);

  const parallaxDepth = Number(heroParams['parallaxDepth'] ?? 24);
  const metalness = Number(prismParams['metalness'] ?? 0.65);
  const roughness = Number(prismParams['roughness'] ?? 0.25);
  const rotationSpeed = Number(prismParams['rotationSpeed'] ?? 0.6);
  const wireframe = Boolean(prismParams['wireframe'] ?? false);
  const hoverLift = Number(deckParams['hoverLift'] ?? 14);
  const rotateX = Number(deckParams['rotateX'] ?? 8);
  const columns = Number(bentoParams['columns'] ?? 3);
  const gapPx = Number(bentoParams['gapPx'] ?? 16);
  const gainDb = Number(dialParams['gainDb'] ?? 3);
  const auraIntensity = Number(dialParams['auraIntensity'] ?? 0.65);

  return `
<div class="sp-root" data-eu-id="eu-sp-root">
  <section class="sp-hero" data-eu-id="eu-sp-hero" data-scroll-chapter="ch-01" data-scroll-progress="0" style="--kw-parallax:${parallaxDepth}px;">
    <div class="sp-hero-inner">
      <div class="sp-kicker">KAIWU v3.5 · SPATIAL EDITORIAL SHOWCASE</div>
      <h1 class="sp-headline">${escapeHtmlText(contract.title)}</h1>
      <p class="sp-lead">单 Canvas 同步棱镜舞台、单调滚动叙事章节与可调参活体组件矩阵。</p>
      <div class="sp-chapters">
        <article class="sp-chapter-card" data-eu-id="eu-sp-ch1" data-scroll-chapter="ch-01-card" data-scroll-progress="0">
          <strong>01 · 语义骨架入关</strong>
          <p>每个可见节点绑定唯一 data-eu-id 与确定性约束。</p>
        </article>
        <article class="sp-chapter-card" data-eu-id="eu-sp-ch2" data-scroll-chapter="ch-02-card" data-scroll-progress="0">
          <strong>02 · 单 Canvas 物理同步</strong>
          <p>DOM Proxy 投影框偏差严格收敛至 ≤ 2px，失联 300ms 内回退 2D 矢量卡。</p>
        </article>
      </div>
      <button type="button" id="kw-jump-prism" class="kw-btn kw-btn-primary" data-eu-id="eu-sp-story-cta">
        聚焦至 3D 棱镜舞台
      </button>
    </div>
  </section>

  <section class="sp-section" data-eu-id="eu-sp-spatial-section" data-scroll-chapter="ch-02" data-scroll-progress="0">
    <div class="prism-stage" id="kw-prism-stage" data-eu-id="eu-sp-prism-stage"
         data-metalness="${metalness}" data-roughness="${roughness}"
         data-rotation-speed="${rotationSpeed}" data-wireframe="${wireframe ? 'true' : 'false'}">
      <div class="prism-viewport">
        <canvas id="kw-prism-canvas" width="640" height="320" aria-label="单 Canvas 3D 棱镜舞台"></canvas>
        <div class="prism-stage-proxy" id="kw-prism-stage-proxy" data-eu-3d-proxy="eu-sp-prism-stage" data-3d-projected-rect="[0,0,0,0]" aria-hidden="true"></div>
        <div class="prism-fallback" id="kw-prism-fallback" data-eu-id="eu-sp-prism-fallback" data-kaiwu-fallback="true" hidden>
          <svg viewBox="0 0 240 140" class="fallback-svg" role="img" aria-label="2D 矢量棱镜降级图">
            <defs>
              <linearGradient id="kwPrismGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--kw-accent)" stop-opacity="0.88" />
                <stop offset="100%" stop-color="var(--kw-ink)" stop-opacity="0.22" />
              </linearGradient>
            </defs>
            <polygon points="120,16 196,56 120,124 44,56" fill="url(#kwPrismGrad)" stroke="var(--kw-accent)" stroke-width="2" />
            <line x1="120" y1="16" x2="120" y2="124" stroke="var(--kw-ink)" stroke-opacity="0.4" stroke-width="1.5" />
            <line x1="44" y1="56" x2="196" y2="56" stroke="var(--kw-ink)" stroke-opacity="0.3" stroke-width="1.5" />
          </svg>
          <div class="fallback-meta">2D 矢量棱镜降级视图（WebGL 失联或低 GPU 模式已接管）</div>
        </div>
      </div>
      <div class="prism-proxy" id="kw-prism-proxy" data-eu-id="eu-sp-prism-proxy-meta" data-eu-3d-proxy="eu-sp-prism-proxy-meta" data-3d-projected-rect="[0,0,0,0]">
        <div class="proxy-row"><span>单 Canvas 预算</span><strong id="kw-prism-stats">1 Context · Metal ${metalness.toFixed(2)} · Rough ${roughness.toFixed(2)}</strong></div>
        <div class="proxy-row"><span>旋转速率</span><strong id="kw-prism-speed">${rotationSpeed.toFixed(1)} rad/s</strong></div>
      </div>
    </div>
  </section>

  <section class="sp-section" data-eu-id="eu-sp-editorial-section" data-scroll-chapter="ch-03" data-scroll-progress="0">
    <div class="bookmark-deck" data-eu-id="eu-sp-bookmark-deck" style="--kw-hover-lift:${hoverLift}px;--kw-rotate-x:${rotateX}deg;">
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 01</strong><span>三断点零横向溢出</span></article>
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 02</strong><span>CSS 3D 透视倾角</span></article>
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 03</strong><span>硬件无关预算守卫</span></article>
    </div>

    <div class="bento-grid" data-eu-id="eu-sp-bento-grid" style="--kw-bento-cols:${columns};--kw-bento-gap:${gapPx}px;">
      <article class="bento-card">
        <h3>零位图贴皮</h3>
        <p>全部指标、边框与折线均为真实语义 DOM 与矢量图形。</p>
      </article>
      <article class="bento-card">
        <h3>三域隔离</h3>
        <p>4351 异源 sandbox iframe 阻断任何控制面 API 访问。</p>
      </article>
      <article class="bento-card dial-card" data-eu-id="eu-sp-dial" style="--kw-aura:${auraIntensity};">
        <div class="dial-head">
          <h3>Halo 增益旋钮</h3>
          <span id="kw-dial-val">${gainDb > 0 ? `+${gainDb}` : gainDb} dB</span>
        </div>
        <div class="halo-dial" id="kw-halo-dial" role="slider" tabindex="0" aria-label="Halo 增益分贝" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${gainDb}">
          <div class="halo-knob" id="kw-halo-knob" style="transform:rotate(${gainDb * 10}deg);"></div>
        </div>
      </article>
    </div>
  </section>
</div>`;
}

export const SPATIAL_CSS = `/* Spatial Showcase */
.sp-root { display: flex; flex-direction: column; gap: 28px; padding: 24px 18px 48px; max-width: 1120px; min-height: 1480px; margin: 0 auto; }
.sp-hero {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-lg);
  padding: 28px 22px;
}
.sp-kicker { font-size: 11px; letter-spacing: 0.08em; color: var(--kw-accent); font-weight: 700; }
.sp-headline { margin: 8px 0; font-size: clamp(22px, 3vw, 34px); line-height: 1.2; }
.sp-lead { margin: 0 0 18px; color: var(--kw-ink-muted); font-size: 14px; }
.sp-chapters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
.sp-chapter-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-md);
  padding: 14px;
  transition: transform 240ms var(--kw-motion-silk, ease);
}
.sp-chapter-card p { margin: 6px 0 0; font-size: 13px; color: var(--kw-ink-muted); }
.prism-stage {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-lg);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.prism-viewport {
  position: relative;
  border: 1px solid var(--kw-border);
  border-radius: var(--kw-radius-md);
  background: var(--kw-bg);
  min-height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.prism-stage-proxy {
  position: absolute;
  inset: 12px;
  border: 1px dashed var(--kw-specular);
  border-radius: var(--kw-radius-sm);
  pointer-events: none;
}
#kw-prism-canvas { width: 100%; height: 240px; display: block; }
#kw-prism-canvas[hidden] { display: none; }
.prism-fallback {
  width: 100%;
  min-height: 240px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
}
.prism-fallback[hidden] { display: none; }
.fallback-svg { width: 220px; height: 130px; }
.fallback-meta { font-size: 12px; color: var(--kw-ink-muted); text-align: center; }
.prism-proxy {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 10px 14px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.proxy-row { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--kw-ink-muted); }
.proxy-row strong { color: var(--kw-ink); font-size: 13px; }
.bookmark-deck {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
  perspective: 900px;
}
.bookmark-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-md);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: transform 240ms var(--kw-motion-silk, ease), border-color 240ms var(--kw-motion-silk, ease);
}
.bookmark-card span { font-size: 12px; color: var(--kw-ink-muted); }
.bookmark-card:hover, .bookmark-card:focus-visible {
  transform: translateY(calc(var(--kw-hover-lift, 14px) * -0.5)) rotateX(var(--kw-rotate-x, 8deg));
  border-color: var(--kw-accent);
}
.bento-grid {
  display: grid;
  grid-template-columns: repeat(var(--kw-bento-cols, 3), minmax(0, 1fr));
  gap: var(--kw-bento-gap, 16px);
}
.bento-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-md);
  padding: 16px;
}
.bento-card h3 { margin: 0 0 6px; font-size: 14px; }
.bento-card p { margin: 0; font-size: 13px; color: var(--kw-ink-muted); }
.halo-dial {
  margin-top: 10px;
  width: 64px;
  height: 64px;
  border-radius: 999px;
  border: 2px solid var(--kw-accent);
  box-shadow: 0 0 calc(20px * var(--kw-aura, 0.65)) var(--kw-specular);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.halo-knob {
  width: 4px;
  height: 24px;
  background: var(--kw-accent);
  border-radius: 999px;
  transform-origin: center 20px;
}`;

// Runs inside the preview bridge so telemetry reads the live WebGL state.
export const SPATIAL_RUNTIME_JS = `
  var activeWebGLContexts = 0;
  var reducedMotionSim = false;
  var lowGpuSim = false;
  var prismSpeed = 0.6;
  var rafId = 0;

  function setFallbackVisible(visible) {
    var canvas = document.getElementById('kw-prism-canvas');
    var fallback = document.getElementById('kw-prism-fallback');
    if (canvas && fallback) {
      canvas.hidden = visible;
      fallback.hidden = !visible;
      if (visible) {
        activeWebGLContexts = 0;
      }
      postTelemetry();
    }
  }

  function syncProxyElement(el) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    el.setAttribute(
      'data-3d-projected-rect',
      JSON.stringify([
        Number(rect.left.toFixed(2)),
        Number(rect.top.toFixed(2)),
        Number(rect.width.toFixed(2)),
        Number(rect.height.toFixed(2))
      ])
    );
  }

  function updateProxyRect() {
    syncProxyElement(document.getElementById('kw-prism-stage-proxy'));
    syncProxyElement(document.getElementById('kw-prism-proxy'));
  }

  // 单 Canvas WebGL 真实八面体棱镜绘制、隐藏停绘、reduced-motion 静帧与失联 300ms 降级
  var prismCanvas = document.getElementById('kw-prism-canvas');
  if (prismCanvas) {
    var stage = document.getElementById('kw-prism-stage');
    if (stage && stage.dataset.rotationSpeed) {
      prismSpeed = Number(stage.dataset.rotationSpeed) || 0.6;
    }
    var gl = null;
    try {
      gl = prismCanvas.getContext('webgl2', { antialias: true, alpha: false }) ||
        prismCanvas.getContext('webgl', { antialias: true, alpha: false });
    } catch (_) {
      gl = null;
    }
    if (gl) {
      activeWebGLContexts = 1;
      prismCanvas.addEventListener('webglcontextlost', function (ev) {
        ev.preventDefault();
        setFallbackVisible(true);
      });

      var vsSrc = [
        'attribute vec3 aPos;',
        'attribute vec3 aCol;',
        'uniform float uAngle;',
        'varying vec3 vCol;',
        'void main() {',
        '  float c = cos(uAngle);',
        '  float s = sin(uAngle);',
        '  vec3 p = vec3(aPos.x * c - aPos.z * s, aPos.y, aPos.x * s + aPos.z * c);',
        '  float tilt = 0.35;',
        '  float ct = cos(tilt); float st = sin(tilt);',
        '  vec3 r = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);',
        '  float depth = 2.4 - r.z * 0.55;',
        '  gl_Position = vec4(r.x / depth * 1.45, r.y / depth * 1.65, r.z * 0.2, 1.0);',
        '  vCol = aCol * (0.78 + 0.22 * (r.z + 1.0));',
        '}'
      ].join('\\n');
      var fsSrc = [
        'precision mediump float;',
        'varying vec3 vCol;',
        'void main() { gl_FragColor = vec4(vCol, 1.0); }'
      ].join('\\n');

      var compileShader = function (type, source) {
        var sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
      var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
      var program = null;
      var vbo = null;
      var uAngleLoc = null;
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);
            uAngleLoc = gl.getUniformLocation(program, 'uAngle');
            var top = [0, 0.92, 0], bot = [0, -0.92, 0];
            var ring = [[0.78, 0, 0], [0, 0, 0.78], [-0.78, 0, 0], [0, 0, -0.78]];
            var palette = [
              [0.23, 0.51, 0.96], [0.38, 0.65, 0.98], [0.16, 0.36, 0.78], [0.52, 0.75, 0.99],
              [0.14, 0.28, 0.62], [0.29, 0.48, 0.88], [0.19, 0.34, 0.72], [0.42, 0.62, 0.94]
            ];
            var verts = [];
            for (var i = 0; i < 4; i++) {
              var a = ring[i], b = ring[(i + 1) % 4];
              var cTop = palette[i], cBot = palette[i + 4];
              verts.push(top[0], top[1], top[2], cTop[0], cTop[1], cTop[2], a[0], a[1], a[2], cTop[0], cTop[1], cTop[2], b[0], b[1], b[2], cTop[0], cTop[1], cTop[2]);
              verts.push(bot[0], bot[1], bot[2], cBot[0], cBot[1], cBot[2], b[0], b[1], b[2], cBot[0], cBot[1], cBot[2], a[0], a[1], a[2], cBot[0], cBot[1], cBot[2]);
            }
            vbo = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
            var aPos = gl.getAttribLocation(program, 'aPos');
            var aCol = gl.getAttribLocation(program, 'aCol');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
            gl.enableVertexAttribArray(aCol);
            gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 24, 12);
            gl.enable(gl.DEPTH_TEST);
          }
        }
      }

      var phase = 0.45;
      var renderFrame = function () {
        if (gl.isContextLost()) {
          rafId = 0;
          return;
        }
        var mql = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var effectiveSpeed = (reducedMotionSim || mql) ? 0 : prismSpeed;
        var rect = prismCanvas.getBoundingClientRect();
        var visibleNow = !document.hidden && !lowGpuSim && !prismCanvas.hidden && prismCanvas.isConnected && rect.width > 0 && rect.height > 0;
        if (visibleNow) {
          phase += effectiveSpeed * 0.015;
          gl.viewport(0, 0, prismCanvas.width, prismCanvas.height);
          gl.clearColor(0.05, 0.07, 0.12, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          if (program && vbo) {
            gl.useProgram(program);
            if (uAngleLoc) gl.uniform1f(uAngleLoc, phase);
            gl.drawArrays(gl.TRIANGLES, 0, 24);
          }
          updateProxyRect();
        }
        if (effectiveSpeed > 0 && !lowGpuSim && !prismCanvas.hidden) {
          rafId = requestAnimationFrame(renderFrame);
        } else {
          rafId = 0;
        }
      };
      renderFrame();
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && !lowGpuSim && !rafId) {
          renderFrame();
        }
      });
    } else {
      setFallbackVisible(true);
    }
    updateProxyRect();
  }
`;

export const SPATIAL_NAVIGATION_JS = `
  // 滚动单调进度更新
  function updateScrollChapters() {
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    document.querySelectorAll('[data-scroll-chapter]').forEach(function (el) {
      el.setAttribute('data-scroll-progress', p.toFixed(3));
    });
    updateProxyRect();
    postTelemetry();
  }
  window.addEventListener('scroll', updateScrollChapters, { passive: true });
  window.addEventListener('resize', updateProxyRect);

  var jumpBtn = document.getElementById('kw-jump-prism');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', function () {
      var stageEl = document.getElementById('kw-prism-stage');
      if (stageEl) stageEl.scrollIntoView({ behavior: reducedMotionSim ? 'auto' : 'smooth' });
    });
  }
`;
