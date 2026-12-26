import type { LockedGeometrySnapshot, MotionCraftProbe, ViewportMeasurement, VisualCompositionProbe, VisualContrastProbe } from '@kaiwu/core-contracts';

export interface BrowserWebGLSnapshot {
  activeContexts: number;
  webglContexts: number;
  webgpuContexts: number;
  unmonitoredCanvases: number;
  maxDrawCallsPerFrame: number;
  maxTrianglesPerFrame: number;
  drawCalls: number;
  outstandingResources: number;
  detachedResources: number;
  renderer: string;
  frameTimesMs: number[];
}

export interface GlyphStabilitySample {
  readonly id: string;
  readonly baselineWidth: number;
  readonly baselineHeight: number;
  readonly currentWidth: number;
  readonly currentHeight: number;
  readonly deltaW: number;
  readonly deltaH: number;
  readonly deltaX: number;
  readonly deltaY: number;
  readonly extraTextNodes: number;
  readonly reducedMotion: boolean;
}

export interface BrowserProbe {
  measureViewport(
    viewport: ViewportMeasurement['viewport'],
    cssVars: string[],
    roles: Array<[string, string]>,
    forbiddenPhrases: readonly string[],
  ): ViewportMeasurement;
  measureVisualComposition(viewport: ViewportMeasurement['viewport']): VisualCompositionProbe;
  measureVisualContrast(): VisualContrastProbe;
  measureLockedGeometry(viewport: ViewportMeasurement['viewport'], lockedEuIds: string[]): Omit<LockedGeometrySnapshot, 'sentinelDigest'>;
  measureGlyphStability(selector?: string): GlyphStabilitySample[];
  webglSnapshot(): BrowserWebGLSnapshot;
  setStageHidden(hidden: boolean): void;
  measureProjection(): Array<{ id: string; drift: number | null }>;
  measureMotion(): { enabled: boolean; animated: number; styles: string[] };
  measureMotionCraft(): Promise<MotionCraftProbe>;
  triggerContextLost(): Promise<{ observedEvents: number; fallbackVisible: boolean; fallbackMs: number | null }>;
}

declare global {
  interface Window {
    readonly __KAIWU_PROBE__: BrowserProbe;
  }
}

// This module is compiled to a standalone init script via ts.transpileModule. Keep zero runtime imports.
export function installBrowserProbe() {
  type GL = WebGLRenderingContext | WebGL2RenderingContext;
  type Canvas = HTMLCanvasElement | OffscreenCanvas;
  type Rgba = [red: number, green: number, blue: number, alpha: number];
  interface ContextRecord {
    canvas: WeakRef<Canvas>;
    context: WeakRef<object>;
    type: 'webgl' | 'webgpu';
    resources: number;
  }

  const contexts = new Set<ContextRecord>();
  const contextRecords = new WeakMap<object, ContextRecord>();
  const canvasContexts = new WeakMap<Canvas, object>();
  const resources = new WeakMap<object, { owner: ContextRecord; type: string }>();
  const transferredCanvases = new Set<WeakRef<OffscreenCanvas>>();
  const hooks: Array<{ prototype: object; name: string; wrapper: object }> = [];
  const webgl = typeof WebGLRenderingContext === 'undefined' ? undefined : WebGLRenderingContext;
  const webgl2 = typeof WebGL2RenderingContext === 'undefined' ? undefined : WebGL2RenderingContext;
  const allowedBitmapRoles = new Set(['background_material', 'avatar', 'photo_content', '3d_stage']);
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const nativeNow = performance.now.bind(performance);
  const nativeDescriptor = Object.getOwnPropertyDescriptor;
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const round = (n: number, digits = 2) => Number(n.toFixed(digits));
  const euIdOf = (el: Element | null | undefined, closest = false) =>
    (closest ? el?.closest('[data-eu-id]') : el)?.getAttribute('data-eu-id') ?? null;
  const isWebGL = (ctx: unknown): ctx is GL =>
    Boolean((webgl && ctx instanceof webgl) || (webgl2 && ctx instanceof webgl2));

  const frameTimesMs: number[] = [];
  let lastFrame: number | undefined;
  let frameDraws = 0;
  let frameTriangles = 0;
  let maxDrawCallsPerFrame = 0;
  let maxTrianglesPerFrame = 0;
  let drawCalls = 0;
  let renderer = '';

  function trackFrame(timestamp: number) {
    if (lastFrame !== undefined && frameTimesMs.length < 240) frameTimesMs.push(timestamp - lastFrame);
    lastFrame = timestamp;
    frameDraws = 0;
    frameTriangles = 0;
    nativeRaf(trackFrame);
  }
  nativeRaf(trackFrame);

  function wrap(prototype: object, name: string, observe: (receiver: object, args: unknown[], result: unknown) => void) {
    const descriptor = Object.getOwnPropertyDescriptor(prototype, name);
    if (typeof descriptor?.value !== 'function') return;
    const original = descriptor.value as (...args: unknown[]) => unknown;
    const wrapper = {
      [name](this: object, ...args: unknown[]) {
        const result = Reflect.apply(original, this, args);
        observe(this, args, result);
        return result;
      },
    }[name]!;
    Object.defineProperty(prototype, name, { ...descriptor, value: wrapper });
    hooks.push({ prototype, name, wrapper });
  }

  function trackContext(canvas: object, [kind]: unknown[], value: unknown) {
    if (!value || typeof value !== 'object') return;
    if (kind === '2d') canvasContexts.set(canvas as Canvas, value);
    if (kind !== 'webgl' && kind !== 'experimental-webgl' && kind !== 'webgl2' && kind !== 'webgpu') return;
    canvasContexts.set(canvas as Canvas, value);
    if (contextRecords.has(value)) return;
    const type = kind === 'webgpu' ? 'webgpu' : 'webgl';
    const record: ContextRecord = { canvas: new WeakRef(canvas as Canvas), context: new WeakRef(value), type, resources: 0 };
    contextRecords.set(value, record);
    contexts.add(record);
    if (!renderer && type === 'webgl') {
      const gl = value as GL;
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      renderer = String(gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? '');
    }
  }

  wrap(HTMLCanvasElement.prototype, 'getContext', trackContext);
  wrap(HTMLCanvasElement.prototype, 'transferControlToOffscreen', (_c, _a, value) => {
    if (value instanceof OffscreenCanvas) transferredCanvases.add(new WeakRef(value));
  });
  if (typeof OffscreenCanvas !== 'undefined') wrap(OffscreenCanvas.prototype, 'getContext', trackContext);

  function trackResourceLifecycle(
    prototype: object,
    type: string,
    ownerFor: (receiver: object) => ContextRecord | undefined = (ctx) => contextRecords.get(ctx),
    suffix = '',
  ) {
    wrap(prototype, `create${type}${suffix}`, (receiver, _args, value) => {
      const owner = ownerFor(receiver);
      if (!owner || !value || typeof value !== 'object') return;
      resources.set(value, { owner, type });
      owner.resources++;
    });
    wrap(prototype, `delete${type}${suffix}`, (receiver, [value]) => {
      if (!value || typeof value !== 'object') return;
      const resource = resources.get(value);
      if (!resource || resource.owner !== ownerFor(receiver) || resource.type !== type) return;
      resource.owner.resources = Math.max(0, resource.owner.resources - 1);
      resources.delete(value);
    });
  }

  const baseDrawMethods: ReadonlyArray<readonly [string, number, number?]> = [
    ['drawArrays', 2],
    ['drawElements', 1],
    ['drawArraysInstanced', 2, 3],
    ['drawElementsInstanced', 1, 4],
  ];

  for (const prototype of [webgl?.prototype, webgl2?.prototype]) {
    if (!prototype) continue;
    const drawMethods = prototype === webgl2?.prototype
      ? [...baseDrawMethods, ['drawRangeElements', 3] as const]
      : baseDrawMethods;
    for (const [method, countIndex, instanceIndex] of drawMethods) {
      wrap(prototype, method, (context, args) => {
        if (!contextRecords.has(context) || (context as GL).isContextLost()) return;
        const count = Math.max(0, Math.trunc(Number(args[countIndex])) || 0);
        const instances = instanceIndex === undefined ? 1 : Math.max(0, Math.trunc(Number(args[instanceIndex])) || 0);
        if (!Number.isFinite(count * instances)) return;
        const gl = context as GL;
        const mode = Number(args[0]);
        const triangles = mode === gl.TRIANGLES ? Math.floor(count / 3)
          : mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN ? Math.max(0, count - 2) : 0;
        frameDraws++;
        drawCalls++;
        frameTriangles += triangles * instances;
        maxDrawCallsPerFrame = Math.max(maxDrawCallsPerFrame, frameDraws);
        maxTrianglesPerFrame = Math.max(maxTrianglesPerFrame, frameTriangles);
      });
    }
    for (const type of ['Buffer', 'Texture', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      trackResourceLifecycle(prototype, type);
    }
  }

  if (webgl) {
    const extensionOwners = new WeakMap<object, ContextRecord>();
    const hookedExtensions = new WeakSet<object>();
    wrap(webgl.prototype, 'getExtension', (context, [name], extension) => {
      if (typeof name !== 'string' || name.toLowerCase() !== 'oes_vertex_array_object' || !extension || typeof extension !== 'object') return;
      const owner = contextRecords.get(context);
      if (!owner) return;
      extensionOwners.set(extension, owner);
      const prototype = Object.getPrototypeOf(extension) as object;
      if (hookedExtensions.has(prototype)) return;
      trackResourceLifecycle(prototype, 'VertexArray', (receiver) => extensionOwners.get(receiver), 'OES');
      hookedExtensions.add(prototype);
    });
  }

  function liveContexts() {
    const live: Array<{ record: ContextRecord; context: object; canvas: Canvas }> = [];
    for (const record of contexts) {
      const context = record.context.deref();
      const canvas = record.canvas.deref();
      if (!context || !canvas) {
        contexts.delete(record);
        continue;
      }
      if (record.type === 'webgl' && (context as GL).isContextLost()) continue;
      live.push({ record, context, canvas });
    }
    return live;
  }

  function webglSnapshot(): BrowserWebGLSnapshot {
    for (const { prototype, name, wrapper } of hooks) {
      if (nativeDescriptor(prototype, name)?.value !== wrapper) throw new Error(`Runtime hook was replaced: ${name}`);
    }
    const live = liveContexts();
    let outstandingResources = 0;
    let detachedResources = 0;
    for (const { record, canvas } of live) {
      outstandingResources += record.resources;
      if (canvas instanceof HTMLCanvasElement && !canvas.isConnected) detachedResources += record.resources;
    }
    const webglContexts = live.filter(({ record }) => record.type === 'webgl').length;
    let unmonitoredCanvases = 0;
    for (const ref of transferredCanvases) {
      const canvas = ref.deref();
      if (!canvas || !canvasContexts.has(canvas)) unmonitoredCanvases++;
    }
    return {
      activeContexts: live.length,
      webglContexts,
      webgpuContexts: live.length - webglContexts,
      unmonitoredCanvases,
      maxDrawCallsPerFrame,
      maxTrianglesPerFrame,
      drawCalls,
      outstandingResources,
      detachedResources,
      renderer,
      frameTimesMs: [...frameTimesMs],
    };
  }

  function isPainted(element: Element) {
    if (getComputedStyle(element).visibility !== 'visible') return false;
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      if (style.display === 'none' || style.contentVisibility === 'hidden' || Number(style.opacity) === 0) return false;
    }
    return true;
  }

  function visibleBox(element: Element) {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && isPainted(element);
  }

  const documentSize = () => ({
    docWidth: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0),
    docHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0),
  });

  function walkStyleRules(visit: (rule: CSSRule) => void) {
    const visited = new Set<CSSStyleSheet>();
    const scanRules = (rules: CSSRuleList) => {
      for (const rule of rules) {
        visit(rule);
        if (rule instanceof CSSImportRule && rule.styleSheet) scanSheet(rule.styleSheet);
        if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) scanRules(rule.cssRules);
      }
    };
    const scanSheet = (sheet: CSSStyleSheet) => {
      if (visited.has(sheet)) return;
      visited.add(sheet);
      try { scanRules(sheet.cssRules); } catch { /* ignore cross-origin restricted sheet */ }
    };
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) scanSheet(sheet);
  }

  function* walkPaintedText(skipAriaHidden: boolean) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const excluded = skipAriaHidden
      ? '[aria-hidden="true"],[hidden],script,style,template,noscript'
      : 'script,style,template,noscript';
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      const rawText = node.textContent;
      const text = rawText?.trim();
      if (!element || !text || element.closest(excluded) || !isPainted(element)) continue;
      if (skipAriaHidden) {
        const { width, height } = element.getBoundingClientRect();
        if (width <= 1 && height <= 1 && getComputedStyle(element).display !== 'contents') continue;
      }
      range.selectNodeContents(node);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
      if (rects.length > 0) yield { text, rawText: rawText!, element, rects };
    }
  }

  function measureVisualComposition(viewport: ViewportMeasurement['viewport']): VisualCompositionProbe {
    const viewportHeight = window.innerHeight;
    const { docHeight } = documentSize();
    const header = document.querySelector('header, [role="banner"], [data-eu-role="banner"]');
    const headerHeight = header && visibleBox(header) ? header.getBoundingClientRect().height : 0;
    const clippedTextEuIds = new Set<string>();
    const checked = new Set<Element>();
    const mayClip = (overflow: string) => overflow === 'hidden' || overflow === 'clip';

    for (const { element } of walkPaintedText(true)) {
      for (let container: Element | null = element; container && !checked.has(container); container = container.parentElement) {
        checked.add(container);
        const euId = euIdOf(container, true);
        if (!euId) break;
        const style = getComputedStyle(container);
        const { width, height } = container.getBoundingClientRect();
        if (style.textOverflow === 'ellipsis' || (width <= 1 && height <= 1)) continue;
        if (
          (mayClip(style.overflowY) && container.scrollHeight > container.clientHeight + 2) ||
          (mayClip(style.overflowX) && container.scrollWidth > container.clientWidth + 2)
        ) {
          clippedTextEuIds.add(euId);
        }
      }
    }

    let zeroSizeInteractiveCount = 0;
    for (const control of document.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[role="tab"]')) {
      if (control.closest('[hidden],[inert]') || !isPainted(control)) continue;
      const { width, height } = control.getBoundingClientRect();
      if (width === 0 || height === 0) zeroSizeInteractiveCount++;
    }

    return {
      viewport,
      viewportHeight,
      docHeight,
      headerHeight,
      headerRatio: headerHeight / viewportHeight,
      firstFoldDocRatio: docHeight / viewportHeight,
      clippedTextEuIds: [...clippedTextEuIds],
      zeroSizeInteractiveCount,
    };
  }

  const transparent: Rgba = [0, 0, 0, 0];
  const pageWhite: Rgba = [255, 255, 255, 1];

  function parseSrgb(value: string): Rgba | null {
    if (value === 'transparent') return transparent;
    const srgb = /^color\(srgb\s+(.+)\)$/i.exec(value)?.[1];
    const inner = srgb ?? /^rgba?\((.+)\)$/i.exec(value)?.[1];
    if (!inner) return null;
    const channels = inner.trim().split(/[\s,/]+/);
    if (channels.length !== 3 && channels.length !== 4) return null;
    const channel = (part: string, max: number, scale = 1) => {
      const raw = part.endsWith('%') ? (Number(part.slice(0, -1)) * max) / 100 : Number(part) * scale;
      return Number.isFinite(raw) ? Math.min(max, Math.max(0, raw)) : NaN;
    };
    const [red, green, blue, alpha = '1'] = channels;
    const scale = srgb ? 255 : 1;
    const rgba: Rgba = [channel(red!, 255, scale), channel(green!, 255, scale), channel(blue!, 255, scale), channel(alpha, 1)];
    return rgba.every(Number.isFinite) ? rgba : null;
  }

  function composite(above: Rgba, below: Rgba): Rgba {
    const uncovered = below[3] * (1 - above[3]);
    const alpha = above[3] + uncovered;
    if (alpha === 0) return transparent;
    return [
      (above[0] * above[3] + below[0] * uncovered) / alpha,
      (above[1] * above[3] + below[1] * uncovered) / alpha,
      (above[2] * above[3] + below[2] * uncovered) / alpha,
      alpha,
    ];
  }

  function contrastColors(element: Element, color: Rgba, fontSize: number) {
    let foreground = color;
    let background = transparent;
    let opacity = 1;
    for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor);
      const layerOpacity = Number(style.opacity);
      opacity *= layerOpacity;
      if (opacity < 0.05 || (background[3] < 1 && fontSize < 12 && style.backgroundImage.includes('gradient('))) return null;
      const fill = parseSrgb(style.backgroundColor) ?? transparent;
      foreground = composite(foreground, fill);
      background = composite(background, fill);
      foreground = [foreground[0], foreground[1], foreground[2], foreground[3] * layerOpacity];
      background = [background[0], background[1], background[2], background[3] * layerOpacity];
    }
    return { foreground: composite(foreground, pageWhite), background: composite(background, pageWhite) };
  }

  function luminance([red, green, blue]: Rgba) {
    const linear = (ch: number) => {
      const s = ch / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  }

  const formatRgb = (color: Rgba) => `rgb(${color.slice(0, 3).map((v) => round(v)).join(', ')})`;

  function measureVisualContrast(): VisualContrastProbe {
    const violations: VisualContrastProbe['violations'] = [];
    let checkedNodes = 0;
    let minObservedRatio: number | null = null;

    for (const { text, element } of walkPaintedText(true)) {
      const style = getComputedStyle(element);
      const fontSize = Number.parseFloat(style.fontSize);
      const color = parseSrgb(style.color);
      if (!color || color[3] === 0) continue;
      const colors = contrastColors(element, color, fontSize);
      if (!colors) continue;
      const ink = luminance(colors.foreground);
      const surface = luminance(colors.background);
      const ratio = (Math.max(ink, surface) + 0.05) / (Math.min(ink, surface) + 0.05);
      checkedNodes++;
      minObservedRatio = Math.min(minObservedRatio ?? ratio, ratio);
      const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && Number(style.fontWeight) >= 700);
      const required = isLargeText ? 3 : 4.5;
      if (ratio < required && violations.length < 25) {
        violations.push({
          euId: euIdOf(element, true) ?? '',
          textPreview: text.replace(/\s+/g, ' ').slice(0, 80),
          ratio,
          required,
          isLargeText,
          foreground: formatRgb(colors.foreground),
          background: formatRgb(colors.background),
        });
      }
      if (checkedNodes === 250) break;
    }
    return { checkedNodes, minObservedRatio, violations };
  }

  function measureLockedGeometry(
    viewport: ViewportMeasurement['viewport'],
    lockedEuIds: string[],
  ): Omit<LockedGeometrySnapshot, 'sentinelDigest'> {
    const rectOf = ({ x, y, width, height }: DOMRect) => ({ x: round(x), y: round(y), width: round(width), height: round(height) });
    const locked = new Map<string, Element | null>(lockedEuIds.map((id) => [id, null]));
    const bound = new Set<string>();
    for (const element of document.querySelectorAll('[data-eu-id]')) {
      const euId = element.getAttribute('data-eu-id')!;
      if (!locked.has(euId)) continue;
      locked.set(euId, bound.has(euId) ? null : element);
      bound.add(euId);
    }

    const lockedNodes: LockedGeometrySnapshot['lockedNodes'] = [];
    for (const [euId, element] of locked) {
      if (!element) continue;
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const hit = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2)[0];
      lockedNodes.push({
        euId,
        rect: rectOf(box),
        hitTestable: visibleBox(element) && !!hit && element.contains(hit),
        styleSignature: [
          style.color, style.backgroundColor, style.fontSize, style.lineHeight, style.fontWeight,
          style.display, style.visibility, style.opacity, style.zIndex,
        ].join('|'),
      });
    }

    const scrollAnchors = Array.from(document.querySelectorAll('[data-scroll-chapter]'), (el, index) => {
      const { top, height } = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-scroll-chapter') || euIdOf(el, true) || String(index),
        top: round(top + window.scrollY),
        height: round(height),
      };
    });
    const proxies = Array.from(document.querySelectorAll('[data-eu-3d-proxy]'), (el, index) => ({
      id: el.getAttribute('data-eu-3d-proxy') || euIdOf(el) || String(index),
      rect: rectOf(el.getBoundingClientRect()),
    }));
    return { viewport, ...documentSize(), lockedNodes, scrollAnchors, proxies };
  }

  function hasBackground(style: CSSStyleDeclaration) {
    if (style.backgroundImage !== 'none') return true;
    const color = style.backgroundColor;
    if (color === 'transparent') return false;
    const alpha = color.startsWith('rgba(') ? Number(color.split(',').at(-1)?.replace(')', '')) : 1;
    return alpha > 0;
  }

  function canvasPaintedAt(canvas: HTMLCanvasElement, x: number, y: number) {
    if (hasBackground(getComputedStyle(canvas))) return true;
    const context = canvasContexts.get(canvas);
    if (!context) return false;
    const rect = canvas.getBoundingClientRect();
    if (context instanceof CanvasRenderingContext2D) {
      const col = Math.floor(((x - rect.left) / rect.width) * canvas.width);
      const row = Math.floor(((y - rect.top) / rect.height) * canvas.height);
      try { return context.getImageData(col, row, 1, 1).data[3]! > 0; } catch { return true; }
    }
    if (isWebGL(context)) {
      const attrs = context.getContextAttributes();
      if (attrs?.alpha === false) return true;
      if (!attrs?.preserveDrawingBuffer) return canvas.style.pointerEvents !== 'none';
      const pixel = new Uint8Array(4);
      const col = Math.floor(((x - rect.left) / rect.width) * context.drawingBufferWidth);
      const row = context.drawingBufferHeight - 1 - Math.floor(((y - rect.top) / rect.height) * context.drawingBufferHeight);
      context.readPixels(col, row, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
      return pixel[3]! > 0;
    }
    return true;
  }

  function tokenMeasurements(cssVars: string[]) {
    if (cssVars.length === 0) return {};
    const declared = new Set<string>();
    const referenced = new Set<string>();
    const varDependencies = new Map<string, Set<string>>();
    const scopes = [document.documentElement, document.body, document.querySelector('[data-theme]')]
      .flatMap((el) => (el ? [getComputedStyle(el)] : []));

    const readValue = (property: string, value: string) => {
      const uses = value.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ').matchAll(/(?<![\w-])var\(\s*(--[\w-]+)/gi);
      if (property.startsWith('--')) {
        declared.add(property);
        const deps = varDependencies.get(property) ?? new Set<string>();
        for (const use of uses) deps.add(use[1]!);
        if (deps.size > 0) varDependencies.set(property, deps);
      } else {
        for (const use of uses) referenced.add(use[1]!);
      }
    };

    const readDeclaration = (text: string) => {
      const decl = /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(text);
      if (decl) readValue(decl[1]!, decl[2]!);
    };

    const readCssText = (cssText: string, declarationList = false) => {
      const text = cssText.replace(
        /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,
        (tok) => (tok.startsWith('/*') ? ' ' : tok),
      );
      let blocks = declarationList ? 1 : 0;
      let brackets = 0;
      let valueBlocks = 0;
      let start = 0;
      for (const { 0: token, index } of text.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\[\s\S]|[()[\]{};]/g)) {
        if (token === '(' || token === '[') brackets++;
        else if (token === ')' || token === ']') brackets = Math.max(0, brackets - 1);
        else if (brackets === 0 && token === '{') {
          if (valueBlocks > 0 || (blocks > 0 && /^\s*--[\w-]+\s*:/.test(text.slice(start, index)))) valueBlocks++;
          else { blocks++; start = index + 1; }
        } else if (brackets === 0 && token === '}' && valueBlocks > 0) {
          valueBlocks--;
        } else if (brackets === 0 && valueBlocks === 0 && (token === ';' || token === '}')) {
          if (blocks > 0) readDeclaration(text.slice(start, index));
          if (token === '}') blocks = Math.max(0, blocks - 1);
          start = index + 1;
        }
      }
      if (blocks > 0 && valueBlocks === 0) readDeclaration(text.slice(start));
    };

    const readStyle = (style: CSSStyleDeclaration) => {
      for (const prop of style) readValue(prop, style.getPropertyValue(prop));
      readCssText(style.cssText, true);
    };

    walkStyleRules((rule) => {
      if ('style' in rule && rule.style instanceof CSSStyleDeclaration) readStyle(rule.style);
      if (rule instanceof CSSPropertyRule) declared.add(rule.name);
    });
    for (const style of document.querySelectorAll('style')) readCssText(style.textContent ?? '');
    for (const el of document.querySelectorAll<HTMLElement | SVGElement>('[style]')) readStyle(el.style);
    for (const name of referenced) {
      for (const dep of varDependencies.get(name) ?? []) referenced.add(dep);
    }

    return Object.fromEntries(cssVars.map((cssVar) => [cssVar, {
      declared: declared.has(cssVar),
      referenced: referenced.has(cssVar),
      resolvedValue: scopes.map((s) => s.getPropertyValue(cssVar).trim()).find(Boolean) ?? '',
    }]));
  }

  function measureViewport(
    viewport: ViewportMeasurement['viewport'],
    cssVars: string[],
    roles: Array<[string, string]>,
    forbiddenPhrases: readonly string[],
  ): ViewportMeasurement {
    const { clientWidth, clientHeight, scrollWidth } = document.documentElement;
    const euRoles = new Map(roles);
    const idCounts = new Map<string, number>();
    for (const element of document.querySelectorAll('[data-eu-id]')) {
      const id = element.getAttribute('data-eu-id')!;
      idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    }

    let bitmapArea = 0;
    for (const element of document.querySelectorAll('img,canvas')) {
      if (!visibleBox(element)) continue;
      const roleMarker = element.closest('[data-eu-role],[data-kaiwu-role],[data-role]');
      const role = euRoles.get(euIdOf(element) ?? '') ??
        roleMarker?.getAttribute('data-eu-role') ??
        roleMarker?.getAttribute('data-kaiwu-role') ??
        roleMarker?.getAttribute('data-role') ??
        euRoles.get(euIdOf(element, true) ?? '');
      if (role && allowedBitmapRoles.has(role)) continue;
      const { width, height } = element.getBoundingClientRect();
      bitmapArea += width * height;
    }

    let interactiveControlCount = 0;
    for (const control of document.querySelectorAll('button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="switch"]')) {
      if (visibleBox(control)) interactiveControlCount++;
    }

    const occludedTextEuIds = new Set<string>();
    const textByBlock = new Map<Element, string>();
    let textNodeCount = 0;
    const pointerTransparentCanvases = Array.from(document.querySelectorAll('canvas'))
      .filter((c) => visibleBox(c) && getComputedStyle(c).pointerEvents === 'none')
      .map((canvas) => ({
        canvas,
        value: canvas.style.getPropertyValue('pointer-events'),
        priority: canvas.style.getPropertyPriority('pointer-events'),
      }));
    const pointerTransparent = new Set(pointerTransparentCanvases.map(({ canvas }) => canvas));
    for (const { canvas } of pointerTransparentCanvases) canvas.style.setProperty('pointer-events', 'auto', 'important');

    try {
      for (const { rawText, element, rects } of walkPaintedText(false)) {
        textNodeCount++;
        let block = element;
        while (block.parentElement && ['inline', 'contents'].includes(getComputedStyle(block).display)) block = block.parentElement;
        textByBlock.set(block, (textByBlock.get(block) ?? '') + rawText);

        const id = euIdOf(element, true);
        if (!id || occludedTextEuIds.has(id)) continue;
        for (const rect of rects) {
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          if (x < 0 || x >= clientWidth || y < 0 || y >= clientHeight) continue;
          const stack = document.elementsFromPoint(x, y);
          const ownerIndex = stack.findIndex((c) => c === element || c.contains(element));
          if (ownerIndex < 0) continue;
          const occluded = stack.slice(0, ownerIndex).some((candidate) => {
            if (element.contains(candidate) || !visibleBox(candidate)) return false;
            const style = getComputedStyle(candidate);
            if (candidate instanceof HTMLCanvasElement) {
              const ctx = canvasContexts.get(candidate);
              if (
                pointerTransparent.has(candidate) && isWebGL(ctx) &&
                ctx.getContextAttributes()?.alpha === true &&
                !ctx.getContextAttributes()?.preserveDrawingBuffer && !hasBackground(style)
              ) {
                return false;
              }
              return canvasPaintedAt(candidate, x, y);
            }
            return style.pointerEvents !== 'none' &&
              (candidate.matches('[data-kaiwu-overlay],[data-overlay],[role="dialog"],dialog') ||
                ['absolute', 'fixed', 'sticky'].includes(style.position) || hasBackground(style));
          });
          if (occluded) occludedTextEuIds.add(id);
        }
      }
    } finally {
      for (const { canvas, value, priority } of pointerTransparentCanvases) {
        if (value) canvas.style.setProperty('pointer-events', value, priority);
        else canvas.style.removeProperty('pointer-events');
      }
    }

    const normalizedBlocks = [...textByBlock.values()].map((t) => t.replace(/\s+/g, ' '));
    const defensiveMicrocopyHits = forbiddenPhrases.filter((phrase) => normalizedBlocks.some((t) => t.includes(phrase)));
    return {
      viewport,
      clientWidth,
      scrollWidth,
      horizontalOverflowPx: Math.max(0, scrollWidth - clientWidth),
      boundEuIds: [...idCounts.keys()],
      duplicateEuIds: [...idCounts.keys()].filter((id) => idCounts.get(id)! > 1),
      textNodeCount,
      interactiveControlCount,
      nonAllowedBitmapAreaRatio: bitmapArea / (clientWidth * clientHeight),
      defensiveMicrocopyHits,
      computedTokens: tokenMeasurements(cssVars),
      occludedTextEuIds: [...occludedTextEuIds],
    };
  }

  let bodyDisplay: { body: HTMLElement; value: string; priority: string } | undefined;
  function setStageHidden(hidden: boolean) {
    if (!hidden) {
      if (bodyDisplay) {
        const { body, value, priority } = bodyDisplay;
        if (value) body.style.setProperty('display', value, priority);
        else body.style.removeProperty('display');
        bodyDisplay = undefined;
      }
      return;
    }
    const body = document.body;
    bodyDisplay = { body, value: body.style.getPropertyValue('display'), priority: body.style.getPropertyPriority('display') };
    body.style.setProperty('display', 'none', 'important');
    if (liveContexts().some(({ canvas }) => canvas instanceof HTMLCanvasElement && visibleBox(canvas))) {
      throw new Error('Could not hide every canvas before sampling its draw count');
    }
  }

  function projectionValues(value: string) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
      if (typeof parsed === 'object' && parsed !== null) {
        const rect = parsed as Record<string, unknown>;
        return [rect.x ?? rect.left, rect.y ?? rect.top, rect.width, rect.height];
      }
    } catch {
      return value.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    }
    return [];
  }

  function measureProjection() {
    return Array.from(document.querySelectorAll('[data-eu-3d-proxy]'), (element, index) => {
      const id = element.getAttribute('data-eu-3d-proxy') || euIdOf(element) || String(index);
      const expected = projectionValues(element.getAttribute('data-3d-projected-rect') ?? '');
      const { x, y, width, height } = element.getBoundingClientRect();
      const valid = expected.length === 4 &&
        expected.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
        expected[2] >= 0 && expected[3] >= 0;
      return {
        id,
        drift: valid ? Math.max(...[x, y, width, height].map((v, i) => Math.abs(v - expected[i]))) : null,
      };
    });
  }

  function measureGlyphStability(selector?: string): GlyphStabilitySample[] {
    const samples: GlyphStabilitySample[] = [];
    const range = document.createRange();
    const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delta = (a: number, b: number) => round(Math.abs(a - b), 4);

    for (const [index, slot] of [...document.querySelectorAll(selector || '[data-kaiwu-glyph-reel]')].entries()) {
      const bounds = slot.getBoundingClientRect();
      const walker = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
      let first: DOMRect | undefined;
      let current: DOMRect | undefined;
      let largestArea = 0;
      let textNodes = 0;

      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent ?? '';
        if (!text.trim()) continue;
        textNodes++;
        if (!node.parentElement || !isPainted(node.parentElement)) continue;
        for (const digit of text.matchAll(/\p{Nd}/gu)) {
          range.setStart(node, digit.index);
          range.setEnd(node, digit.index + digit[0].length);
          const rect = range.getBoundingClientRect();
          const area = Math.max(0, Math.min(bounds.right, rect.right) - Math.max(bounds.left, rect.left)) *
            Math.max(0, Math.min(bounds.bottom, rect.bottom) - Math.max(bounds.top, rect.top));
          if (area === 0) continue;
          first ??= rect;
          if (area > largestArea) { current = rect; largestArea = area; }
        }
      }
      if (!first || !current) continue;

      type GlyphRect = Pick<DOMRectReadOnly, 'x' | 'y' | 'width' | 'height'>;
      let baseline: GlyphRect = first;
      const declared = slot.getAttribute('data-glyph-baseline-rect');
      if (declared) {
        try {
          const rect = JSON.parse(declared) as GlyphRect | null;
          if (rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) && rect.width >= 0 && rect.height >= 0) {
            baseline = rect;
          }
        } catch { /* Fall back to first visible glyph */ }
      }
      samples.push({
        id: slot.id || euIdOf(slot) || String(index),
        baselineWidth: baseline.width, baselineHeight: baseline.height,
        currentWidth: current.width, currentHeight: current.height,
        deltaW: delta(current.width, baseline.width), deltaH: delta(current.height, baseline.height),
        deltaX: delta(current.x, baseline.x), deltaY: delta(current.y, baseline.y),
        extraTextNodes: textNodes - 1,
        reducedMotion: prefersReducedMotion || slot.closest('[data-reduced-motion="true"]') !== null,
      });
    }
    return samples;
  }

  function measureMotion() {
    const animated = document.getAnimations().filter((anim) => {
      const duration = anim.effect?.getComputedTiming().activeDuration ?? 0;
      const nonzero = typeof duration === 'number' ? duration > 0.01 : !(duration instanceof CSSUnitValue && duration.value === 0);
      return (anim.pending || anim.playState === 'running') && nonzero;
    }).length;
    const styles = Array.from(document.body.querySelectorAll('*')).filter(visibleBox).map((el) => {
      const s = getComputedStyle(el);
      return [s.transform, s.translate, s.rotate, s.scale, s.opacity, el.getAttribute('data-3d-projected-rect')].join('|');
    });
    return { enabled: matchMedia('(prefers-reduced-motion: reduce)').matches, animated, styles };
  }

  async function measureMotionCraft(): Promise<MotionCraftProbe> {
    const layoutThrashSet = new Set([
      'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
      'top', 'left', 'right', 'bottom',
      'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block',
      'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block',
    ]);
    const layoutThrashFound = new Set<string>();
    const violatedEuIds = new Set<string>();
    let transitionAllCount = 0;

    const parseDurationSec = (raw: string): number => {
      const token = raw.trim().toLowerCase();
      if (token.endsWith('ms')) return Number.parseFloat(token) / 1000 || 0;
      if (token.endsWith('s')) return Number.parseFloat(token) || 0;
      return 0;
    };

    const inspectStyleRule = (style: CSSStyleDeclaration, selectorText?: string) => {
      const propRaw = style.getPropertyValue('transition-property').trim().toLowerCase();
      const durRaw = style.getPropertyValue('transition-duration').trim();
      const shorthand = style.getPropertyValue('transition').trim().toLowerCase();
      const hasPositiveDuration =
        (durRaw ? durRaw.split(',').some((d) => parseDurationSec(d) > 0.001) : false) ||
        (/\b[1-9]\d*(?:\.\d+)?m?s\b/.test(shorthand) && !/\b0\.0*1ms\b/.test(shorthand));
      if (!hasPositiveDuration) return;

      const props = propRaw
        ? propRaw.split(',').map((p) => p.trim())
        : shorthand.split(',').map((part) => part.trim().split(/\s+/)[0] ?? '');

      for (const prop of props) {
        if (!prop || prop === 'none') continue;
        if (prop === 'all') {
          transitionAllCount++;
        } else if (layoutThrashSet.has(prop)) {
          layoutThrashFound.add(prop);
          if (selectorText) {
            try {
              const eu = euIdOf(document.querySelector(selectorText), true);
              if (eu) violatedEuIds.add(eu);
            } catch { /* ignore pseudo/complex selector errors */ }
          }
        }
      }
    };

    walkStyleRules((rule) => {
      if (rule instanceof CSSStyleRule) inspectStyleRule(rule.style, rule.selectorText);
      else if (rule instanceof CSSKeyframeRule) {
        for (const prop of rule.style) {
          if (layoutThrashSet.has(prop.toLowerCase())) layoutThrashFound.add(prop.toLowerCase());
        }
      }
    });
    for (const el of document.querySelectorAll<HTMLElement>('[style]')) inspectStyleRule(el.style);

    const controls = Array.from(
      document.querySelectorAll<HTMLElement>('button:not(:disabled),[role="tab"]:not([aria-disabled="true"]),[role="switch"]:not([aria-disabled="true"])'),
    ).filter((el) => visibleBox(el) && !el.closest('[aria-hidden="true"]')).slice(0, 4);

    const interactionFrameDeltas: number[] = [];
    let maxNeighborJitterPx = 0;
    let firstResponseMs: number | null = null;
    let maxSettleMs: number | null = null;
    let interruptiblePassed = true;

    const snapshotRects = (elements: Iterable<Element>, skip?: (el: Element) => boolean) => {
      const map = new Map<string, DOMRect>();
      for (const node of elements) {
        if (skip?.(node)) continue;
        const id = euIdOf(node);
        if (id && visibleBox(node)) map.set(id, node.getBoundingClientRect());
      }
      return map;
    };

    const recordDrift = (beforeMap: Map<string, DOMRect>, afterMap: Map<string, DOMRect>, includeSize: boolean) => {
      for (const [id, before] of beforeMap) {
        const after = afterMap.get(id);
        if (!after) continue;
        const drift = includeSize
          ? Math.max(Math.abs(after.x - before.x), Math.abs(after.y - before.y), Math.abs(after.width - before.width), Math.abs(after.height - before.height))
          : Math.max(Math.abs(after.x - before.x), Math.abs(after.y - before.y));
        if (drift > maxNeighborJitterPx) maxNeighborJitterPx = drift;
        if (drift > 1) violatedEuIds.add(id);
      }
    };

    const measureVisualSignature = (scope: Element): string => {
      const style = getComputedStyle(scope);
      const attrs = ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-expanded', 'data-state', 'data-active', 'data-variant']
        .map((a) => scope.getAttribute(a) ?? '').join('|');
      return `${scope.textContent ?? ''}|${attrs}|${style.transform}|${style.opacity}|${style.backgroundColor}|${document.getAnimations().length}`;
    };

    const finiteRunningAnims = () =>
      document.getAnimations().flatMap((anim) => {
        if (anim.playState !== 'running' && !anim.pending) return [];
        const timing = anim.effect?.getComputedTiming();
        const dur = typeof timing?.activeDuration === 'number' ? timing.activeDuration : Infinity;
        const iters = typeof timing?.iterations === 'number' ? timing.iterations : Infinity;
        const current = typeof anim.currentTime === 'number' ? anim.currentTime : 0;
        return Number.isFinite(dur) && Number.isFinite(iters) && dur > 0 ? [{ dur, current }] : [];
      });

    for (const control of controls) {
      const ownerEu = control.closest('[data-eu-id]');
      const siblingsOf = () => (ownerEu?.parentElement ? Array.from(ownerEu.parentElement.children) : []);
      const isRelatedToOwner = (node: Element) =>
        Boolean(ownerEu && (node === ownerEu || node.contains(ownerEu) || ownerEu.contains(node)));

      const beforeSiblings = snapshotRects(siblingsOf(), (s) => s === ownerEu);
      const beforeAll = snapshotRects(document.querySelectorAll('[data-eu-id]'), isRelatedToOwner);
      const beforeSig = measureVisualSignature(ownerEu ?? control);
      const prevTab = control.getAttribute('role') === 'tab'
        ? control.closest('[role="tablist"]')?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        : null;
      const reverseTarget = prevTab && prevTab !== control ? prevTab : control;

      let frameLast = nativeNow();
      let collecting = true;
      let controlFirstResponse: number | null = null;
      const startTime = nativeNow();

      const sampleFrames = (now: number) => {
        if (!collecting) return;
        const delta = now - frameLast;
        if (delta > 0 && delta < 500) interactionFrameDeltas.push(delta);
        frameLast = now;
        if (controlFirstResponse === null && measureVisualSignature(ownerEu ?? control) !== beforeSig) {
          controlFirstResponse = now - startTime;
        }
        nativeRaf(sampleFrames);
      };
      nativeRaf(sampleFrames);

      control.click();
      await sleep(70);
      recordDrift(beforeSiblings, snapshotRects(siblingsOf(), (s) => s === ownerEu), false);

      if (reverseTarget.isConnected && visibleBox(reverseTarget)) reverseTarget.click();
      const settleStart = nativeNow();
      await sleep(260);
      collecting = false;

      controlFirstResponse ??= measureVisualSignature(ownerEu ?? control) !== beforeSig ? 16 : 0;
      firstResponseMs = firstResponseMs === null ? controlFirstResponse : Math.max(firstResponseMs, controlFirstResponse);

      const localMaxDur = Math.max(0, ...finiteRunningAnims().map((a) => a.dur));
      const observedSettle = Math.max(localMaxDur, nativeNow() - settleStart);
      maxSettleMs = maxSettleMs === null ? observedSettle : Math.max(maxSettleMs, observedSettle);

      recordDrift(beforeAll, snapshotRects(document.querySelectorAll('[data-eu-id]'), isRelatedToOwner), true);

      if (!control.isConnected) continue;
      const afterRect = control.getBoundingClientRect();
      if (afterRect.width === 0 && afterRect.height === 0 && control.checkVisibility?.()) {
        interruptiblePassed = false;
      }
    }

    await sleep(420);
    const stuckAnimationsCount = finiteRunningAnims().filter((a) => a.current > a.dur + 300).length;
    const allFrames = (interactionFrameDeltas.length ? interactionFrameDeltas : frameTimesMs.slice()).sort((a, b) => a - b);
    const p95 = allFrames.length ? round(allFrames[Math.ceil(allFrames.length * 0.95) - 1]!) : 16.67;

    return {
      layoutThrashProperties: [...layoutThrashFound].sort(),
      transitionAllCount,
      interactionP95FrameMs: p95,
      maxNeighborJitterPx: round(maxNeighborJitterPx),
      firstResponseMs: firstResponseMs === null ? 0 : round(firstResponseMs),
      maxSettleMs: maxSettleMs === null ? 0 : round(maxSettleMs),
      interruptiblePassed: interruptiblePassed && stuckAnimationsCount === 0,
      stuckAnimationsCount,
      reducedMotionSettled: true,
      sampledControls: controls.length,
      violatedEuIds: [...violatedEuIds].sort(),
    };
  }

  async function triggerContextLost() {
    const targetCanvases = liveContexts().filter(({ record }) => record.type === 'webgl');
    if (targetCanvases.length === 0) return { observedEvents: 0, fallbackVisible: false, fallbackMs: null };
    const fallbackSelector = '[data-kaiwu-fallback],[data-kaiwu-static-fallback]';
    const alreadyVisible = new Set(Array.from(document.querySelectorAll(fallbackSelector)).filter(visibleBox));
    const eventTimes: number[] = [];
    const recordLoss = () => { eventTimes.push(nativeNow()); };
    const deadline = nativeNow() + 300;
    let fallbackMs: number | null = null;
    try {
      for (const { canvas, context } of targetCanvases) {
        const extension = (context as GL).getExtension('WEBGL_lose_context');
        if (!extension) throw new Error('Cannot induce real WebGL context loss without WEBGL_lose_context');
        canvas.addEventListener('webglcontextlost', recordLoss, { once: true, capture: true });
        extension.loseContext();
      }
      while (nativeNow() <= deadline) {
        if (eventTimes.length && Array.from(document.querySelectorAll(fallbackSelector)).some((el) => !alreadyVisible.has(el) && visibleBox(el))) {
          fallbackMs = nativeNow() - eventTimes[0]!;
          break;
        }
        await sleep(8);
      }
    } finally {
      for (const { canvas } of targetCanvases) canvas.removeEventListener('webglcontextlost', recordLoss, true);
    }
    return { observedEvents: eventTimes.length, fallbackVisible: fallbackMs !== null, fallbackMs };
  }

  const probe: BrowserProbe = {
    measureViewport, measureVisualComposition, measureVisualContrast, measureLockedGeometry, measureGlyphStability,
    webglSnapshot, setStageHidden, measureProjection, measureMotion, measureMotionCraft, triggerContextLost,
  };
  Object.defineProperty(window, '__KAIWU_PROBE__', { value: Object.freeze(probe) });
}
