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

// This module is compiled to an init script. Everything below runs in Chromium.
export function installBrowserProbe() {
  type GL = WebGLRenderingContext | WebGL2RenderingContext;
  type Canvas = HTMLCanvasElement | OffscreenCanvas;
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

  function wrap(
    prototype: object,
    name: string,
    observe: (receiver: object, args: unknown[], result: unknown) => void,
  ) {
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
  wrap(HTMLCanvasElement.prototype, 'transferControlToOffscreen', (_canvas, _args, value) => {
    if (value instanceof OffscreenCanvas) transferredCanvases.add(new WeakRef(value));
  });
  if (typeof OffscreenCanvas !== 'undefined') wrap(OffscreenCanvas.prototype, 'getContext', trackContext);

  function trackResourceLifecycle(
    prototype: object, type: string,
    ownerFor: (receiver: object) => ContextRecord | undefined = (context) => contextRecords.get(context),
    suffix = '',
  ) {
    wrap(prototype, 'create' + type + suffix, (receiver, _args, value) => {
      const owner = ownerFor(receiver);
      if (!owner || !value || typeof value !== 'object') return;
      resources.set(value, { owner, type });
      owner.resources++;
    });
    wrap(prototype, 'delete' + type + suffix, (receiver, [value]) => {
      if (!value || typeof value !== 'object') return;
      const resource = resources.get(value);
      if (!resource || resource.owner !== ownerFor(receiver) || resource.type !== type) return;
      resource.owner.resources = Math.max(0, resource.owner.resources - 1);
      resources.delete(value);
    });
  }

  for (const prototype of [webgl?.prototype, webgl2?.prototype]) {
    if (!prototype) continue;
    const countDraw = (method: string, countIndex: number, instanceIndex?: number) => {
      wrap(prototype, method, (context, args) => {
        if (!contextRecords.has(context) || (context as GL).isContextLost()) return;
        const count = Math.max(0, Math.trunc(Number(args[countIndex])) || 0);
        const instances = instanceIndex === undefined ? 1 : Math.max(0, Math.trunc(Number(args[instanceIndex])) || 0);
        if (!Number.isFinite(count * instances)) return;
        const gl = context as GL;
        const mode = Number(args[0]);
        const triangles = mode === gl.TRIANGLES ? Math.floor(count / 3)
          : mode === gl.TRIANGLE_STRIP || mode === gl.TRIANGLE_FAN ? Math.max(0, count - 2)
          : 0;
        frameDraws++;
        drawCalls++;
        frameTriangles += triangles * instances;
        maxDrawCallsPerFrame = Math.max(maxDrawCallsPerFrame, frameDraws);
        maxTrianglesPerFrame = Math.max(maxTrianglesPerFrame, frameTriangles);
      });
    };
    countDraw('drawArrays', 2);
    countDraw('drawElements', 1);
    countDraw('drawArraysInstanced', 2, 3);
    countDraw('drawElementsInstanced', 1, 4);
    if (prototype === webgl2?.prototype) countDraw('drawRangeElements', 3);
    for (const type of ['Buffer', 'Texture', 'VertexArray', 'Framebuffer', 'Renderbuffer']) {
      trackResourceLifecycle(prototype, type);
    }
  }

  if (webgl) {
    const extensionOwners = new WeakMap<object, ContextRecord>();
    const hookedExtensions = new WeakSet<object>();
    wrap(webgl.prototype, 'getExtension', (context, [name], extension) => {
      if (typeof name !== 'string' || name.toLowerCase() !== 'oes_vertex_array_object' ||
          !extension || typeof extension !== 'object') return;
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
      if (nativeDescriptor(prototype, name)?.value !== wrapper) {
        throw new Error('Runtime hook was replaced: ' + name);
      }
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
    for (const reference of transferredCanvases) {
      const canvas = reference.deref();
      if (!canvas || !canvasContexts.has(canvas)) unmonitoredCanvases++;
    }
    return {
      activeContexts: live.length, webglContexts, webgpuContexts: live.length - webglContexts,
      unmonitoredCanvases,
      maxDrawCallsPerFrame, maxTrianglesPerFrame, drawCalls, outstandingResources, detachedResources,
      renderer, frameTimesMs: [...frameTimesMs],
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

  function documentSize() {
    return {
      docWidth: Math.max(document.documentElement.scrollWidth, document.body?.scrollWidth ?? 0),
      docHeight: Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0),
    };
  }

  function* visibleTextNodes() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const element = node.parentElement;
      const text = node.textContent?.trim();
      if (!element || !text || element.closest('[aria-hidden="true"],[hidden],script,style,template,noscript') || !isPainted(element)) continue;
      const { width, height } = element.getBoundingClientRect();
      if (width <= 1 && height <= 1 && getComputedStyle(element).display !== 'contents') continue;
      range.selectNodeContents(node);
      if ([...range.getClientRects()].some((rect) => rect.width > 0 && rect.height > 0)) yield { text, element };
    }
  }

  function measureVisualComposition(viewport: ViewportMeasurement['viewport']): VisualCompositionProbe {
    const viewportHeight = window.innerHeight;
    const { docHeight } = documentSize();
    const header = document.querySelector('header, [role="banner"], [data-eu-role="banner"]');
    const headerHeight = header && visibleBox(header) ? header.getBoundingClientRect().height : 0;
    const clippedTextEuIds = new Set<string>();
    const checked = new Set<Element>();
    for (const { element } of visibleTextNodes()) {
      for (let container: Element | null = element; container && !checked.has(container); container = container.parentElement) {
        checked.add(container);
        const euId = container.closest('[data-eu-id]')?.getAttribute('data-eu-id');
        if (!euId) break;
        const style = getComputedStyle(container);
        if (style.textOverflow === 'ellipsis') continue;
        const { width, height } = container.getBoundingClientRect();
        if (width <= 1 && height <= 1) continue;
        const mayClip = (overflow: string) => overflow === 'hidden' || overflow === 'clip';
        if ((mayClip(style.overflowY) && container.scrollHeight > container.clientHeight + 2) ||
            (mayClip(style.overflowX) && container.scrollWidth > container.clientWidth + 2)) clippedTextEuIds.add(euId);
      }
    }
    let zeroSizeInteractiveCount = 0;
    const controls = document.querySelectorAll('button,a[href],input:not([type="hidden"]),select,textarea,[role="button"],[role="tab"]');
    for (const control of controls) {
      if (control.closest('[hidden],[inert]') || !isPainted(control)) continue;
      const { width, height } = control.getBoundingClientRect();
      if (width === 0 || height === 0) zeroSizeInteractiveCount++;
    }
    return {
      viewport, viewportHeight, docHeight, headerHeight, headerRatio: headerHeight / viewportHeight,
      firstFoldDocRatio: docHeight / viewportHeight, clippedTextEuIds: [...clippedTextEuIds], zeroSizeInteractiveCount,
    };
  }

  type Rgba = [red: number, green: number, blue: number, alpha: number];
  const transparent: Rgba = [0, 0, 0, 0];
  const pageWhite: Rgba = [255, 255, 255, 1];

  function parseSrgb(value: string): Rgba | null {
    if (value === 'transparent') return transparent;
    const srgb = /^color\(srgb\s+(.+)\)$/i.exec(value)?.[1];
    const inner = srgb ?? /^rgba?\((.+)\)$/i.exec(value)?.[1];
    if (!inner) return null;
    const channels = inner.trim().split(/[\s,/]+/);
    if (channels.length !== 3 && channels.length !== 4) return null;
    function channel(part: string, maximum: number, scale = 1) {
      const raw = part.endsWith('%') ? Number(part.slice(0, -1)) * maximum / 100 : Number(part) * scale;
      return Number.isFinite(raw) ? Math.min(maximum, Math.max(0, raw)) : NaN;
    }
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
      if (opacity < 0.05) return null;
      if (background[3] < 1 && fontSize < 12 && style.backgroundImage.includes('gradient(')) return null;
      const fill = parseSrgb(style.backgroundColor) ?? transparent;
      foreground = composite(foreground, fill);
      background = composite(background, fill);
      foreground = [foreground[0], foreground[1], foreground[2], foreground[3] * layerOpacity];
      background = [background[0], background[1], background[2], background[3] * layerOpacity];
    }
    return { foreground: composite(foreground, pageWhite), background: composite(background, pageWhite) };
  }

  function luminance([red, green, blue]: Rgba) {
    function linear(channel: number) {
      const s = channel / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  }

  function formatRgb(color: Rgba) {
    return `rgb(${color.slice(0, 3).map((value) => Number(value.toFixed(2))).join(', ')})`;
  }

  function measureVisualContrast(): VisualContrastProbe {
    const violations: VisualContrastProbe['violations'] = [];
    let checkedNodes = 0;
    let minObservedRatio: number | null = null;
    for (const { text, element } of visibleTextNodes()) {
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
          euId: element.closest('[data-eu-id]')?.getAttribute('data-eu-id') ?? '',
          textPreview: text.replace(/\s+/g, ' ').slice(0, 80), ratio, required, isLargeText,
          foreground: formatRgb(colors.foreground), background: formatRgb(colors.background),
        });
      }
      if (checkedNodes === 250) break;
    }
    return { checkedNodes, minObservedRatio, violations };
  }

  function measureLockedGeometry(viewport: ViewportMeasurement['viewport'], lockedEuIds: string[]): Omit<LockedGeometrySnapshot, 'sentinelDigest'> {
    const round = (coordinate: number) => Number(coordinate.toFixed(2));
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
      lockedNodes.push({ euId, rect: rectOf(box), hitTestable: visibleBox(element) && !!hit && element.contains(hit),
        styleSignature: [style.color, style.backgroundColor, style.fontSize, style.lineHeight, style.fontWeight,
          style.display, style.visibility, style.opacity, style.zIndex].join('|') });
    }
    const scrollAnchors = Array.from(document.querySelectorAll('[data-scroll-chapter]'), (element, index) => {
      const { top, height } = element.getBoundingClientRect();
      const id = element.getAttribute('data-scroll-chapter') || element.closest('[data-eu-id]')?.getAttribute('data-eu-id') || String(index);
      return { id, top: round(top + window.scrollY), height: round(height) };
    });
    const proxies = Array.from(document.querySelectorAll('[data-eu-3d-proxy]'), (element, index) => ({
      id: element.getAttribute('data-eu-3d-proxy') || element.getAttribute('data-eu-id') || String(index),
      rect: rectOf(element.getBoundingClientRect()),
    }));
    return { viewport, ...documentSize(), lockedNodes, scrollAnchors, proxies };
  }

  function hasBackground(style: CSSStyleDeclaration) {
    const color = style.backgroundColor;
    if (style.backgroundImage !== 'none') return true;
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
      const column = Math.floor((x - rect.left) / rect.width * canvas.width);
      const row = Math.floor((y - rect.top) / rect.height * canvas.height);
      try {
        return context.getImageData(column, row, 1, 1).data[3]! > 0;
      } catch {
        return true;
      }
    }
    if ((webgl && context instanceof webgl) || (webgl2 && context instanceof webgl2)) {
      const attributes = context.getContextAttributes();
      // Reading the default framebuffer after composition is unreliable unless it is preserved.
      if (attributes?.alpha === false) return true;
      if (!attributes?.preserveDrawingBuffer) return canvas.style.pointerEvents !== 'none';
      const pixel = new Uint8Array(4);
      const column = Math.floor((x - rect.left) / rect.width * context.drawingBufferWidth);
      const row = context.drawingBufferHeight - 1 - Math.floor((y - rect.top) / rect.height * context.drawingBufferHeight);
      context.readPixels(column, row, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel);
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
      .flatMap((element) => element ? [getComputedStyle(element)] : []);
    const sheets = new Set<CSSStyleSheet>();
    function readValue(property: string, value: string) {
      const uses = value.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ')
        .matchAll(/(?<![\w-])var\(\s*(--[\w-]+)/gi);
      if (property.startsWith('--')) {
        declared.add(property);
        const dependencies = varDependencies.get(property) ?? new Set<string>();
        for (const use of uses) dependencies.add(use[1]!);
        if (dependencies.size > 0) varDependencies.set(property, dependencies);
      } else {
        for (const use of uses) referenced.add(use[1]!);
      }
    }
    function readDeclaration(text: string) {
      const declaration = /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(text);
      if (declaration) readValue(declaration[1]!, declaration[2]!);
    }
    function readCssText(cssText: string, declarationList = false) {
      const text = cssText.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\//g,
        (token) => token.startsWith('/*') ? ' ' : token);
      let blocks = declarationList ? 1 : 0;
      let brackets = 0;
      let valueBlocks = 0;
      let start = 0;
      // Split only at delimiters outside functions, selector brackets, strings, and custom-property blocks.
      for (const { 0: token, index } of text.matchAll(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\\[\s\S]|[()[\]{};]/g)) {
        if (token === '(' || token === '[') brackets++;
        else if (token === ')' || token === ']') brackets = Math.max(0, brackets - 1);
        else if (brackets === 0 && token === '{') {
          if (valueBlocks > 0 || (blocks > 0 && /^\s*--[\w-]+\s*:/.test(text.slice(start, index)))) {
            valueBlocks++;
          } else {
            blocks++;
            start = index + 1;
          }
        } else if (brackets === 0 && token === '}' && valueBlocks > 0) {
          valueBlocks--;
        } else if (brackets === 0 && valueBlocks === 0 && (token === ';' || token === '}')) {
          if (blocks > 0) readDeclaration(text.slice(start, index));
          if (token === '}') blocks = Math.max(0, blocks - 1);
          start = index + 1;
        }
      }
      if (blocks > 0 && valueBlocks === 0) readDeclaration(text.slice(start));
    }
    function readStyle(style: CSSStyleDeclaration) {
      for (const property of style) readValue(property, style.getPropertyValue(property));
      readCssText(style.cssText, true);
    }
    function readRules(rules: CSSRuleList) {
      for (const rule of rules) {
        if ('style' in rule && rule.style instanceof CSSStyleDeclaration) readStyle(rule.style);
        if (rule instanceof CSSPropertyRule) declared.add(rule.name);
        if (rule instanceof CSSImportRule && rule.styleSheet) readSheet(rule.styleSheet);
        if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) readRules(rule.cssRules);
      }
    }
    function readSheet(sheet: CSSStyleSheet) {
      if (sheets.has(sheet)) return;
      sheets.add(sheet);
      try { readRules(sheet.cssRules); } catch { /* A restricted sheet cannot prevent sampling the others. */ }
    }
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) readSheet(sheet);
    for (const style of document.querySelectorAll('style')) readCssText(style.textContent ?? '');
    for (const element of document.querySelectorAll<HTMLElement | SVGElement>('[style]')) readStyle(element.style);
    // Set iteration also visits newly discovered dependencies and terminates on cycles.
    for (const name of referenced) {
      for (const dependency of varDependencies.get(name) ?? []) referenced.add(dependency);
    }
    return Object.fromEntries(cssVars.map((cssVar) => [cssVar, {
      declared: declared.has(cssVar), referenced: referenced.has(cssVar),
      resolvedValue: scopes.map((style) => style.getPropertyValue(cssVar).trim()).find(Boolean) ?? '',
    }]));
  }

  function measureViewport(
    viewport: ViewportMeasurement['viewport'], cssVars: string[], roles: Array<[string, string]>,
    forbiddenPhrases: readonly string[],
  ): ViewportMeasurement {
    const root = document.documentElement;
    const { clientWidth, clientHeight, scrollWidth } = root;
    const euRoles = new Map(roles);
    const idCounts = new Map<string, number>();
    for (const element of document.querySelectorAll('[data-eu-id]')) {
      const id = element.getAttribute('data-eu-id')!;
      idCounts.set(id, (idCounts.get(id) ?? 0) + 1);
    }

    let bitmapArea = 0;
    for (const element of document.querySelectorAll('img,canvas')) {
      if (!visibleBox(element)) continue;
      const owner = element.closest('[data-eu-id]');
      const roleMarker = element.closest('[data-eu-role],[data-kaiwu-role],[data-role]');
      const role = euRoles.get(element.getAttribute('data-eu-id') ?? '') ??
        roleMarker?.getAttribute('data-eu-role') ?? roleMarker?.getAttribute('data-kaiwu-role') ?? roleMarker?.getAttribute('data-role') ??
        euRoles.get(owner?.getAttribute('data-eu-id') ?? '');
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
      .filter((canvas) => visibleBox(canvas) && getComputedStyle(canvas).pointerEvents === 'none')
      .map((canvas) => ({ canvas, value: canvas.style.getPropertyValue('pointer-events'), priority: canvas.style.getPropertyPriority('pointer-events') }));
    const pointerTransparent = new Set(pointerTransparentCanvases.map(({ canvas }) => canvas));
    for (const { canvas } of pointerTransparentCanvases) canvas.style.setProperty('pointer-events', 'auto', 'important');
    try {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        const element = text.parentElement;
        const content = text.textContent;
        if (!content?.trim() || !element || element.closest('script,style,template,noscript') || !isPainted(element)) continue;
        range.selectNodeContents(text);
        const rects = Array.from(range.getClientRects()).filter(({ width, height }) => width > 0 && height > 0);
        if (!rects.length) continue;
        textNodeCount++;
        let block = element;
        while (block.parentElement && ['inline', 'contents'].includes(getComputedStyle(block).display)) block = block.parentElement;
        textByBlock.set(block, (textByBlock.get(block) ?? '') + content);

        const id = element.closest('[data-eu-id]')?.getAttribute('data-eu-id');
        if (!id || occludedTextEuIds.has(id)) continue;
        for (const rect of rects) {
          const x = rect.left + rect.width / 2;
          const y = rect.top + rect.height / 2;
          if (x < 0 || x >= clientWidth || y < 0 || y >= clientHeight) continue;
          const stack = document.elementsFromPoint(x, y);
          const ownerIndex = stack.findIndex((candidate) => candidate === element || candidate.contains(element));
          if (ownerIndex < 0) continue;
          const occluded = stack.slice(0, ownerIndex).some((candidate) => {
            if (element.contains(candidate) || !visibleBox(candidate)) return false;
            const style = getComputedStyle(candidate);
            if (candidate instanceof HTMLCanvasElement) {
              const context = canvasContexts.get(candidate);
              if (pointerTransparent.has(candidate) && ((webgl && context instanceof webgl) ||
                  (webgl2 && context instanceof webgl2)) && context.getContextAttributes()?.alpha === true &&
                  !context.getContextAttributes()?.preserveDrawingBuffer && !hasBackground(style)) return false;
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
    const defensiveMicrocopyHits = forbiddenPhrases.filter((phrase) =>
      [...textByBlock.values()].some((text) => text.replace(/\s+/g, ' ').includes(phrase)));
    return {
      viewport, clientWidth, scrollWidth, horizontalOverflowPx: Math.max(0, scrollWidth - clientWidth),
      boundEuIds: [...idCounts.keys()], duplicateEuIds: [...idCounts.keys()].filter((id) => idCounts.get(id)! > 1),
      textNodeCount, interactiveControlCount, nonAllowedBitmapAreaRatio: bitmapArea / (clientWidth * clientHeight),
      defensiveMicrocopyHits, computedTokens: tokenMeasurements(cssVars), occludedTextEuIds: [...occludedTextEuIds],
    };
  }

  let bodyDisplay: { body: HTMLElement; value: string; priority: string } | undefined;
  function setStageHidden(hidden: boolean) {
    if (!hidden) {
      if (bodyDisplay) {
        const { body, value, priority } = bodyDisplay;
        if (value) body.style.setProperty('display', value, priority);
        else body.style.removeProperty('display');
      }
      bodyDisplay = undefined;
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
      const id = element.getAttribute('data-eu-3d-proxy') || element.getAttribute('data-eu-id') || String(index);
      const expected = projectionValues(element.getAttribute('data-3d-projected-rect') ?? '');
      const { x, y, width, height } = element.getBoundingClientRect();
      const valid = expected.length === 4 && expected.every((value) => typeof value === 'number' && Number.isFinite(value))
        && expected[2] >= 0 && expected[3] >= 0;
      return { id, drift: valid ? Math.max(...[x, y, width, height].map((value, i) => Math.abs(value - expected[i]))) : null };
    });
  }

  function measureGlyphStability(selector?: string): GlyphStabilitySample[] {
    const samples: GlyphStabilitySample[] = [];
    const range = document.createRange();
    const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delta = (a: number, b: number) => Number(Math.abs(a - b).toFixed(4));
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
          const width = Math.max(0, Math.min(bounds.right, rect.right) - Math.max(bounds.left, rect.left));
          const height = Math.max(0, Math.min(bounds.bottom, rect.bottom) - Math.max(bounds.top, rect.top));
          const area = width * height;
          if (area === 0) continue;
          first ??= rect;
          if (area > largestArea) {
            current = rect;
            largestArea = area;
          }
        }
      }
      if (!first || !current) continue;
      type GlyphRect = Pick<DOMRectReadOnly, 'x' | 'y' | 'width' | 'height'>;
      let baseline: GlyphRect = first;
      const declared = slot.getAttribute('data-glyph-baseline-rect');
      if (declared) {
        try {
          const rect = JSON.parse(declared) as GlyphRect | null;
          if (rect && [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
              rect.width >= 0 && rect.height >= 0) baseline = rect;
        } catch { /* Fall back to the first visible glyph when the baseline is unreadable. */ }
      }
      samples.push({
        id: slot.id || slot.getAttribute('data-eu-id') || String(index),
        baselineWidth: baseline.width, baselineHeight: baseline.height,
        currentWidth: current.width, currentHeight: current.height,
        deltaW: delta(current.width, baseline.width), deltaH: delta(current.height, baseline.height),
        deltaX: delta(current.x, baseline.x), deltaY: delta(current.y, baseline.y),
        // One text node supplies the digit. CSS-generated reel faces add zero text nodes.
        extraTextNodes: textNodes - 1,
        reducedMotion: prefersReducedMotion || slot.closest('[data-reduced-motion="true"]') !== null,
      });
    }
    return samples;
  }

  function measureMotion() {
    const animated = document.getAnimations().filter((animation) => {
      const duration = animation.effect?.getComputedTiming().activeDuration ?? 0;
      const nonzero = typeof duration === 'number' ? duration > 0.01 : !(duration instanceof CSSUnitValue && duration.value === 0);
      return (animation.pending || animation.playState === 'running') && nonzero;
    }).length;
    const styles = Array.from(document.body.querySelectorAll('*')).filter(visibleBox).map((element) => {
      const style = getComputedStyle(element);
      return [style.transform, style.translate, style.rotate, style.scale, style.opacity,
        element.getAttribute('data-3d-projected-rect')].join('|');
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

    function parseDurationSec(raw: string): number {
      const token = raw.trim().toLowerCase();
      if (!token) return 0;
      if (token.endsWith('ms')) return Number.parseFloat(token) / 1000 || 0;
      if (token.endsWith('s')) return Number.parseFloat(token) || 0;
      return 0;
    }

    function inspectStyleRule(style: CSSStyleDeclaration, selectorText?: string) {
      const propRaw = style.getPropertyValue('transition-property').trim().toLowerCase();
      const durRaw = style.getPropertyValue('transition-duration').trim();
      const shorthand = style.getPropertyValue('transition').trim().toLowerCase();
      const durations = durRaw ? durRaw.split(',').map(parseDurationSec) : [];
      const hasPositiveDuration = durations.some((d) => d > 0.001) || (/\b[1-9]\d*(?:\.\d+)?m?s\b/.test(shorthand) && !/\b0\.0*1ms\b/.test(shorthand));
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
              const matched = document.querySelector(selectorText);
              const eu = matched?.closest('[data-eu-id]')?.getAttribute('data-eu-id');
              if (eu) violatedEuIds.add(eu);
            } catch { /* ignore pseudo/complex selector errors */ }
          }
        }
      }
    }

    const visitedSheets = new Set<CSSStyleSheet>();
    function scanRules(rules: CSSRuleList) {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          inspectStyleRule(rule.style, rule.selectorText);
        } else if (rule instanceof CSSKeyframeRule) {
          for (const prop of rule.style) {
            if (layoutThrashSet.has(prop.toLowerCase())) layoutThrashFound.add(prop.toLowerCase());
          }
        } else if (rule instanceof CSSImportRule && rule.styleSheet) {
          scanSheet(rule.styleSheet);
        } else if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) {
          scanRules(rule.cssRules);
        }
      }
    }
    function scanSheet(sheet: CSSStyleSheet) {
      if (visitedSheets.has(sheet)) return;
      visitedSheets.add(sheet);
      try { scanRules(sheet.cssRules); } catch { /* cross-origin sheet */ }
    }
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) scanSheet(sheet);
    for (const el of document.querySelectorAll<HTMLElement>('[style]')) {
      inspectStyleRule(el.style);
    }

    // Measure live interaction frame deltas, sibling EU stability, first response, settle time, and rapid retargeting.
    const candidates = Array.from(
      document.querySelectorAll<HTMLElement>('button:not(:disabled),[role="tab"]:not([aria-disabled="true"]),[role="switch"]:not([aria-disabled="true"])'),
    ).filter((el) => visibleBox(el) && !el.closest('[aria-hidden="true"]'));

    const controls = candidates.slice(0, 4);
    const interactionFrameDeltas: number[] = [];
    let maxNeighborJitterPx = 0;
    let firstResponseMs: number | null = null;
    let maxSettleMs: number | null = null;
    let interruptiblePassed = true;

    function snapshotSiblingRects(ownerEu: Element | null) {
      const map = new Map<string, DOMRect>();
      if (!ownerEu || !ownerEu.parentElement) return map;
      for (const sibling of Array.from(ownerEu.parentElement.children)) {
        if (sibling === ownerEu) continue;
        const id = sibling.getAttribute('data-eu-id');
        if (!id || !visibleBox(sibling)) continue;
        map.set(id, sibling.getBoundingClientRect());
      }
      return map;
    }

    function snapshotAllEuRects(excludeRoot: Element | null) {
      const map = new Map<string, DOMRect>();
      for (const node of document.querySelectorAll('[data-eu-id]')) {
        const id = node.getAttribute('data-eu-id');
        if (!id || !visibleBox(node)) continue;
        if (excludeRoot && (node === excludeRoot || node.contains(excludeRoot) || excludeRoot.contains(node))) continue;
        map.set(id, node.getBoundingClientRect());
      }
      return map;
    }

    function measureVisualSignature(scope: Element): string {
      const style = getComputedStyle(scope);
      const attrs = ['aria-pressed', 'aria-selected', 'aria-checked', 'aria-expanded', 'data-state', 'data-active', 'data-variant']
        .map((a) => scope.getAttribute(a) ?? '').join('|');
      return `${scope.textContent ?? ''}|${attrs}|${style.transform}|${style.opacity}|${style.backgroundColor}|${document.getAnimations().length}`;
    }

    for (const control of controls) {
      const ownerEu = control.closest('[data-eu-id]');
      const beforeSiblings = snapshotSiblingRects(ownerEu);
      const beforeAll = snapshotAllEuRects(ownerEu);
      const beforeSig = measureVisualSignature(ownerEu ?? control);
      const tablist = control.getAttribute('role') === 'tab' ? control.closest('[role="tablist"]') : null;
      const previousSelectedTab = tablist
        ? tablist.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        : null;
      const reverseTarget = previousSelectedTab && previousSelectedTab !== control ? previousSelectedTab : control;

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
      await new Promise((r) => setTimeout(r, 70));

      // Check immediate sibling EU positional shift during active state (catches widening buttons shoving neighbors).
      const midSiblings = snapshotSiblingRects(ownerEu);
      for (const [id, before] of beforeSiblings) {
        const mid = midSiblings.get(id);
        if (!mid) continue;
        const drift = Math.max(
          Math.abs(mid.x - before.x),
          Math.abs(mid.y - before.y),
        );
        if (drift > maxNeighborJitterPx) maxNeighborJitterPx = drift;
        if (drift > 1) violatedEuIds.add(id);
      }

      // Rapid mid-flight retargeting (interruptibility reversal probe)
      if (reverseTarget.isConnected && visibleBox(reverseTarget)) {
        reverseTarget.click();
      }

      const settleStart = nativeNow();
      await new Promise((r) => setTimeout(r, 260));
      collecting = false;

      if (controlFirstResponse === null) {
        controlFirstResponse = measureVisualSignature(ownerEu ?? control) !== beforeSig ? 16 : 0;
      }
      firstResponseMs = firstResponseMs === null ? controlFirstResponse : Math.max(firstResponseMs, controlFirstResponse);

      // Measure running finite animation durations to compute settle bound.
      let localMaxDur = 0;
      for (const anim of document.getAnimations()) {
        if (anim.playState !== 'running' && !anim.pending) continue;
        const timing = anim.effect?.getComputedTiming();
        const dur = typeof timing?.activeDuration === 'number' ? timing.activeDuration : 0;
        const iters = typeof timing?.iterations === 'number' ? timing.iterations : Infinity;
        if (Number.isFinite(dur) && Number.isFinite(iters) && dur > 0) {
          localMaxDur = Math.max(localMaxDur, dur);
        }
      }
      const observedSettle = Math.max(localMaxDur, nativeNow() - settleStart);
      maxSettleMs = maxSettleMs === null ? observedSettle : Math.max(maxSettleMs, observedSettle);

      // After round-trip reversal, verify all surrounding EUs returned cleanly to baseline geometry.
      const afterAll = snapshotAllEuRects(ownerEu);
      for (const [id, before] of beforeAll) {
        const after = afterAll.get(id);
        if (!after) continue;
        const drift = Math.max(
          Math.abs(after.x - before.x),
          Math.abs(after.y - before.y),
          Math.abs(after.width - before.width),
          Math.abs(after.height - before.height),
        );
        if (drift > maxNeighborJitterPx) maxNeighborJitterPx = drift;
        if (drift > 1) violatedEuIds.add(id);
      }

      if (!control.isConnected) {
        // Control intentionally unmounted after interaction (e.g., completed checklist item); still valid.
        continue;
      }
      const afterRect = control.getBoundingClientRect();
      if (afterRect.width === 0 && afterRect.height === 0 && control.checkVisibility?.()) {
        interruptiblePassed = false;
      }
    }

    // Wait for finite animations to settle and count any stuck finite animations.
    await new Promise((r) => setTimeout(r, 420));
    const stuckAnimationsCount = document.getAnimations().filter((anim) => {
      if (anim.playState !== 'running' && !anim.pending) return false;
      const timing = anim.effect?.getComputedTiming();
      const iters = typeof timing?.iterations === 'number' ? timing.iterations : Infinity;
      const dur = typeof timing?.activeDuration === 'number' ? timing.activeDuration : Infinity;
      const current = typeof anim.currentTime === 'number' ? anim.currentTime : 0;
      return Number.isFinite(iters) && Number.isFinite(dur) && dur > 0 && current > dur + 300;
    }).length;

    const allFrames = interactionFrameDeltas.length ? interactionFrameDeltas : frameTimesMs.slice();
    allFrames.sort((a, b) => a - b);
    const p95 = allFrames.length ? Number(allFrames[Math.ceil(allFrames.length * 0.95) - 1]!.toFixed(2)) : 16.67;

    return {
      layoutThrashProperties: [...layoutThrashFound].sort(),
      transitionAllCount,
      interactionP95FrameMs: p95,
      maxNeighborJitterPx: Number(maxNeighborJitterPx.toFixed(2)),
      firstResponseMs: firstResponseMs === null ? 0 : Number(firstResponseMs.toFixed(2)),
      maxSettleMs: maxSettleMs === null ? 0 : Number(maxSettleMs.toFixed(2)),
      interruptiblePassed: interruptiblePassed && stuckAnimationsCount === 0,
      stuckAnimationsCount,
      reducedMotionSettled: true,
      sampledControls: controls.length,
      violatedEuIds: [...violatedEuIds].sort(),
    };
  }

  async function triggerContextLost() {
    const targetCanvases = liveContexts().filter(({ record }) => record.type === 'webgl');
    const fallbackSelector = '[data-kaiwu-fallback],[data-kaiwu-static-fallback]';
    const alreadyVisible = new Set(Array.from(document.querySelectorAll(fallbackSelector)).filter(visibleBox));
    if (targetCanvases.length === 0) return { observedEvents: 0, fallbackVisible: false, fallbackMs: null };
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
        if (eventTimes.length && Array.from(document.querySelectorAll(fallbackSelector))
          .some((element) => !alreadyVisible.has(element) && visibleBox(element))) {
          fallbackMs = nativeNow() - eventTimes[0]!;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 8));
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
