import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Script } from 'node:vm';
import { afterAll, describe, expect, it } from 'vitest';
import {
  assertHoloCardProject,
  buildStandaloneHoloCardHtml,
  computeHoloTiltState,
  computeLayerParallaxOffset,
  createHoloCardStage,
  createProceduralHoloCardProject,
  getHoloFoilPresetParams,
  HOLO_CARD_FRAGMENT_SHADER,
  HOLO_CARD_SCHEMA_VERSION,
  HOLO_CARD_VERTEX_SHADER,
  HOLO_FOIL_PRESETS,
  parseSarCardJson,
  serializeSarCardJson,
  type HoloCardProjectV1,
  type HoloFoilPreset,
} from '../../../packages/live2d-runtime/src/index.js';

const scratch = mkdtempSync(join(tmpdir(), 'kw37-holo-pet-'));
const motionExe = resolve('native/kaiwu-motion-engine/bin/kaiwu_motion.exe');
const sceneProjectPath = resolve('assets/v37/editorial/scene-motion/cherry-kiss-project.json');
const headrigProjectPath = resolve('assets/v37/editorial/headrig-cyber/headrig-project.json');

afterAll(() => rmSync(scratch, { recursive: true, force: true }));

function runMotion(args: string[]) {
  return spawnSync(motionExe, args, {
    encoding: 'utf8',
    timeout: 20000,
    windowsHide: true,
  });
}

describe.runIf(process.platform === 'win32')('Native C++20 D3D11 transparent pet host CLI', () => {
  it('runs pet --dry-run with default 480x640, layered/topmost/noactivate styles and zero desktop side effects', () => {
    expect(existsSync(motionExe), `Missing compiled binary: ${motionExe}`).toBe(true);
    const res = runMotion(['pet', '--project', sceneProjectPath, '--dry-run']);
    expect(res.status, res.stderr).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json).toMatchObject({
      ok: true,
      dryRun: true,
      mode: 'pet',
      abiVersion: 1,
      projectKind: 'scene-motion',
      width: 480,
      height: 640,
      clickThrough: false,
      ctrlClickToggle: true,
      premultipliedAlpha: true,
      isHardwareGpu: 1,
      nonZeroAlphaPixels: 480 * 640,
      wallpaperTouched: false,
      windowCreated: false,
      windowStyles: {
        layered: true,
        topmost: true,
        noActivate: true,
        toolWindow: true,
        transparent: false,
      },
    });
    // WS_EX_LAYERED (0x80000) | WS_EX_TOPMOST (0x8) | WS_EX_NOACTIVATE (0x08000000)
    const requiredBits = 0x00080000 | 0x00000008 | 0x08000000;
    expect((json.windowStyles.exStyle & requiredBits) === requiredBits).toBe(true);
    expect((json.windowStyles.exStyle & 0x00000020) === 0).toBe(true);
  });

  it('enables WS_EX_TRANSPARENT with --click-through and validates custom dimensions', () => {
    const res = runMotion([
      'pet',
      '--project',
      sceneProjectPath,
      '--width',
      '512',
      '--height',
      '704',
      '--click-through',
      '--dry-run',
    ]);
    expect(res.status, res.stderr).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json).toMatchObject({
      ok: true,
      dryRun: true,
      mode: 'pet',
      width: 512,
      height: 704,
      clickThrough: true,
      windowStyles: {
        layered: true,
        topmost: true,
        noActivate: true,
        transparent: true,
      },
      wallpaperTouched: false,
      windowCreated: false,
    });
    expect((json.windowStyles.exStyle & 0x00000020) === 0x00000020).toBe(true);
  });

  it('supports HeadRig projects in pet --dry-run mode', () => {
    const res = runMotion([
      'pet',
      '--project',
      headrigProjectPath,
      '--width',
      '360',
      '--height',
      '360',
      '--dry-run',
    ]);
    expect(res.status, res.stderr).toBe(0);
    const json = JSON.parse(res.stdout);
    expect(json).toMatchObject({
      ok: true,
      dryRun: true,
      mode: 'pet',
      projectKind: 'headrig',
      width: 360,
      height: 360,
      premultipliedAlpha: true,
      isHardwareGpu: 1,
      wallpaperTouched: false,
      windowCreated: false,
    });
    expect(json.nonZeroAlphaPixels).toBeGreaterThan(0);
  });

  it('rejects missing project, external URLs, out-of-range sizes and unsupported options', () => {
    expect(runMotion(['pet', '--dry-run']).status).toBe(1);
    expect(runMotion(['pet', '--project', join(scratch, 'absent.json'), '--dry-run']).status).toBe(2);
    expect(runMotion(['pet', '--project', 'https://example.invalid/pet.json', '--dry-run']).status).toBe(6);
    expect(runMotion(['pet', '--project', sceneProjectPath, '--width', '0', '--dry-run']).status).toBe(1);
    expect(runMotion(['pet', '--project', sceneProjectPath, '--width', '32', '--dry-run']).status).toBe(1);
    expect(runMotion(['pet', '--project', sceneProjectPath, '--height', '5000', '--dry-run']).status).toBe(1);
    expect(runMotion(['pet', '--project', sceneProjectPath, '--unknown-flag', '--dry-run']).status).toBe(1);
  });
});

describe('WebGL2 Holo / SAR 3D card schema, renderer & offline exports', () => {
  it('builds 100% procedural original multi-layer PNG fixture with valid schemaVersion', () => {
    const card = createProceduralHoloCardProject();
    expect(card.schemaVersion).toBe(HOLO_CARD_SCHEMA_VERSION);
    expect(card.schemaVersion).toBe('3.7.6-holocard');
    expect(card.foilPreset).toBe('prism-rainbow');
    expect(card.tiltMaxDeg).toBe(18);
    expect(card.depthParallax).toBeGreaterThanOrEqual(0);
    expect(card.depthParallax).toBeLessThanOrEqual(1);
    expect(card.roleLayerSource.kind).toBe('procedural');
    expect(card.roleLayerSource.layers.length).toBeGreaterThanOrEqual(4);

    // Every embedded layer must decode as a genuine PNG signature.
    for (const layer of card.roleLayerSource.layers) {
      expect(layer.dataUri.startsWith('data:image/png;base64,')).toBe(true);
      const bytes = Buffer.from(layer.dataUri.slice(layer.dataUri.indexOf(',') + 1), 'base64');
      expect(bytes.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
  });

  it('computes bounded tilt, depth parallax separation and distinct foil shader parameters', () => {
    const card = createProceduralHoloCardProject({ tiltMaxDeg: 18, depthParallax: 0.75 });
    const modes = new Set<number>();
    for (const preset of HOLO_FOIL_PRESETS) {
      const params = getHoloFoilPresetParams(preset);
      expect(params.preset).toBe(preset);
      modes.add(params.modeIndex);
    }
    expect(modes.size).toBe(4);

    const clamped = computeHoloTiltState(4.5, -9.2, card);
    expect(clamped.pointerX).toBe(1);
    expect(clamped.pointerY).toBe(-1);
    expect(clamped.tiltX).toBe(18);
    expect(clamped.tiltY).toBe(18);

    const bgOffset = computeLayerParallaxOffset(-0.65, clamped, card.depthParallax);
    const fgOffset = computeLayerParallaxOffset(0.75, clamped, card.depthParallax);
    expect(bgOffset.dx).toBeLessThan(0);
    expect(fgOffset.dx).toBeGreaterThan(0);
    expect(bgOffset.scale).toBeGreaterThan(1);
    expect(fgOffset.scale).toBeGreaterThan(1);

    const zeroParallax = computeLayerParallaxOffset(0.75, clamped, 0);
    expect(zeroParallax).toEqual({ dx: 0, dy: 0, scale: 1 });
  });

  it.each(HOLO_FOIL_PRESETS)('round-trips .sarcard.json losslessly for foil preset %s', (preset: HoloFoilPreset) => {
    const original = createProceduralHoloCardProject({ foilPreset: preset });
    const text = serializeSarCardJson(original);
    const file = join(scratch, `card-${preset}.sarcard.json`);
    writeFileSync(file, text, 'utf8');
    const reopened = parseSarCardJson(readFileSync(file, 'utf8'));
    expect(reopened).toEqual(original);
  });

  it('exports zero-external-link offline HTML with WebGL2 + 2D fallback, CSP and XSS escaping', () => {
    const card = createProceduralHoloCardProject({
      title: '</script><script>alert("xss")</script> & 棱镜典藏',
      foilPreset: 'cyber-scan',
    });
    const html = buildStandaloneHoloCardHtml(card);

    // Zero external links anywhere in the output HTML.
    expect(html).not.toMatch(/https?:\/\/|<script\s+src|<link\b|url\(\s*['"]?https?:/i);
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("connect-src 'none'");
    expect(html).toContain('#version 300 es');
    expect(html).toMatch(/getContext\(['"]2d['"]\)/);
    expect(html).toContain('pointermove');
    expect(html).toContain('touchmove');
    expect(html).toContain('__KAIWU_HOLO_CARD__');
    expect(html).toContain('.sarcard.json');
    expect(html).not.toContain('</script><script>alert');

    // Exactly one inline script tag, syntactically valid under Node VM.
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scripts).toHaveLength(1);
    expect(() => new Script(scripts[0]![1]!)).not.toThrow();

    // Shaders export valid GLSL ES 3.00 headers.
    expect(HOLO_CARD_VERTEX_SHADER).toContain('#version 300 es');
    expect(HOLO_CARD_FRAGMENT_SHADER).toContain('#version 300 es');
  });

  it('supports honest Canvas2D fallback stage creation and runtime mutations', async () => {
    const card = createProceduralHoloCardProject();
    const calls: string[] = [];
    const mockCtx2d = {
      clearRect: () => calls.push('clearRect'),
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      drawImage: () => calls.push('drawImage'),
      fillRect: () => calls.push('fillRect'),
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      fillStyle: '',
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: (kind: string) => (kind === '2d' ? mockCtx2d : null),
    } as unknown as HTMLCanvasElement;

    const stage = createHoloCardStage(mockCanvas, card, {
      preferCanvas2d: true,
      loadImage: async () => ({}) as CanvasImageSource,
    });
    await stage.ready;
    expect(stage.backend).toBe('canvas2d');
    expect(mockCanvas.width).toBe(card.width);
    expect(mockCanvas.height).toBe(card.height);

    const tilted = stage.setTilt(0.5, -0.5);
    expect(tilted.tiltY).toBeCloseTo(9, 5);
    expect(tilted.tiltX).toBeCloseTo(9, 5);
    stage.setFoilPreset('gold-etch');
    stage.setDepthParallax(0.9);
    expect(stage.getProject().foilPreset).toBe('gold-etch');
    expect(stage.getProject().depthParallax).toBe(0.9);
    stage.renderFrame(1.2);
    expect(calls).toContain('clearRect');
    expect(calls).toContain('drawImage');
    expect(calls).toContain('fillRect');
    expect(() => stage.setDepthParallax(1.5)).toThrow('INVALID_HOLO_CARD');
    stage.destroy();
  });

  it('blocks invalid schemaVersion, foilPreset, ranges, external URLs, traversal, SVG XSS and broken JSON', () => {
    const valid = createProceduralHoloCardProject();
    const mutate = (patch: Record<string, unknown>) => ({ ...valid, ...patch });

    expect(() => assertHoloCardProject(mutate({ schemaVersion: '3.7.5-holocard' }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ foilPreset: 'neon-unknown' }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ tiltMaxDeg: -1 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ tiltMaxDeg: 46 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ tiltMaxDeg: Number.NaN }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ depthParallax: -0.05 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ depthParallax: 1.05 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ foilIntensity: 1.2 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ specularPower: 2 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ width: 64 }))).toThrow('INVALID_HOLO_CARD');
    expect(() => assertHoloCardProject(mutate({ height: 5000 }))).toThrow('INVALID_HOLO_CARD');

    // External URL blocking
    const remoteLayer: HoloCardProjectV1 = {
      ...valid,
      roleLayerSource: {
        ...valid.roleLayerSource,
        layers: [
          {
            ...valid.roleLayerSource.layers[0]!,
            dataUri: 'https://example.invalid/stolen.png',
          },
        ],
      },
    };
    expect(() => assertHoloCardProject(remoteLayer)).toThrow('EXTERNAL_URL_FORBIDDEN');
    expect(() => buildStandaloneHoloCardHtml(remoteLayer)).toThrow('EXTERNAL_URL_FORBIDDEN');

    const remoteRef: HoloCardProjectV1 = {
      ...valid,
      roleLayerSource: {
        ...valid.roleLayerSource,
        projectRef: 'https://example.invalid/project.json',
      },
    };
    expect(() => assertHoloCardProject(remoteRef)).toThrow('EXTERNAL_URL_FORBIDDEN');

    // Path traversal blocking
    const traversalRef: HoloCardProjectV1 = {
      ...valid,
      roleLayerSource: {
        ...valid.roleLayerSource,
        projectRef: '../secrets/card.json',
      },
    };
    expect(() => assertHoloCardProject(traversalRef)).toThrow('INVALID_HOLO_CARD');

    // SVG XSS blocking
    const evilSvg = 'data:image/svg+xml;base64,' + Buffer.from('<svg><script>alert(1)</script></svg>').toString('base64');
    const svgXssCard: HoloCardProjectV1 = {
      ...valid,
      roleLayerSource: {
        ...valid.roleLayerSource,
        layers: [{ ...valid.roleLayerSource.layers[0]!, dataUri: evilSvg }],
      },
    };
    expect(() => assertHoloCardProject(svgXssCard)).toThrow('INVALID_HOLO_CARD');

    // Duplicate layer id & empty layers
    expect(() =>
      assertHoloCardProject({
        ...valid,
        roleLayerSource: { ...valid.roleLayerSource, layers: [] },
      }),
    ).toThrow('INVALID_HOLO_CARD');
    expect(() =>
      assertHoloCardProject({
        ...valid,
        roleLayerSource: {
          ...valid.roleLayerSource,
          layers: [valid.roleLayerSource.layers[0]!, valid.roleLayerSource.layers[0]!],
        },
      }),
    ).toThrow('INVALID_HOLO_CARD');

    // Broken / prototype-polluting .sarcard.json
    expect(() => parseSarCardJson('')).toThrow('INVALID_HOLO_CARD_JSON');
    expect(() => parseSarCardJson('{not valid json')).toThrow('INVALID_HOLO_CARD_JSON');
    expect(() => parseSarCardJson('{"__proto__":{"polluted":true}}')).toThrow('INVALID_HOLO_CARD_JSON');
  });
});
