import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  EU3_BASELINE_ALL_COMPONENT_IDS,
  EU_ARCHETYPE_IDS,
  validateEu3Projection,
  verifyEuAssembly,
  type EuAssemblyDocument,
} from '@kaiwu/core-contracts/eu3';
import { REGISTRY_MANIFESTS } from '../src/index.js';
import {
  ActionButton,
  AppShell,
  BASELINE_COMPONENT_META,
  BoardColumns,
  ConfirmModal,
  DataTable,
  DetailDrawer,
  EU3_BASELINE_CSS,
  EU3_BASELINE_MANIFESTS,
  EmptyState,
  Eu3InspectorDrawer,
  EuActionButton,
  EuAppShell,
  EuAssemblyRenderer,
  EuBoardColumns,
  EuConfirmModal,
  EuDataTable,
  EuDetailDrawer,
  EuEmptyState,
  EuFilterBar,
  EuFormField,
  EuMetricCardStrip,
  EuNavRail,
  EuPageHeader,
  EuSectionCard,
  EuStatusBadge,
  EuTabSwitch,
  EuToastBar,
  FilterBar,
  FormField,
  MetricCardStrip,
  NavRail,
  PageHeader,
  SectionCard,
  StatusBadge,
  TabSwitch,
  ToastBar,
  buildEu3BaselineFullCss,
  collectEu3BaselineSourceFiles,
  composeRuntimeEu3Projection,
  getEu3BaselineManifest,
  listEu3BaselineManifests,
} from '../src/eu3-baseline/index.js';

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../../..');
const BASELINE_CSS_PATH = path.join(THIS_DIR, '../src/eu3-baseline/baseline.css');
const WORKBENCH_CSS_PATH = path.join(REPO_ROOT, 'apps/workbench/src/styles.css');
const GOLDEN_ASSEMBLIES_DIR = path.join(REPO_ROOT, 'tests/fixtures/eu3-assemblies');

const GOLDEN_ASSEMBLY_FILES = [
  'supply-chain-ops.eu3.json',
  'ai-eval-console.eu3.json',
  'customer-success-hub.eu3.json',
] as const;

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

function extractCssClassNames(css: string): Set<string> {
  const clean = stripCssComments(css);
  const names = new Set<string>();
  for (const match of clean.matchAll(/\.([a-zA-Z_-][a-zA-Z0-9_-]*)/g)) {
    if (match[1]) names.add(match[1]);
  }
  return names;
}

function extractAllEuIds(html: string): { readonly all: string[]; readonly duplicates: string[] } {
  const all: string[] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const match of html.matchAll(/\bdata-eu-id="([^"]+)"/g)) {
    const id = match[1]!;
    all.push(id);
    if (seen.has(id)) {
      duplicates.add(id);
    } else {
      seen.add(id);
    }
  }
  return { all, duplicates: Array.from(duplicates) };
}

describe('@kaiwu/registry/eu3-baseline · 17 枚基线组件清单与双名导出', () => {
  it('精确登记 17 枚 L1–L4 基线组件，且与主入口既有 68 枚计数零污染（红线 R2）', () => {
    expect(REGISTRY_MANIFESTS).toHaveLength(68);
    expect(EU3_BASELINE_MANIFESTS).toHaveLength(17);

    const ids = EU3_BASELINE_MANIFESTS.map((m) => m.id);
    expect(new Set(ids).size).toBe(17);

    // L1: 2, L2: 8, L3: 4, L4: 3
    expect(listEu3BaselineManifests({ layer: 'L1' })).toHaveLength(2);
    expect(listEu3BaselineManifests({ layer: 'L2' })).toHaveLength(8);
    expect(listEu3BaselineManifests({ layer: 'L3' })).toHaveLength(4);
    expect(listEu3BaselineManifests({ layer: 'L4' })).toHaveLength(3);

    // 覆盖全部 16 个 EU 原型（ActionButton 为共享 L3 动作原语）
    const coveredArchetypes = new Set(
      EU3_BASELINE_MANIFESTS.map((m) => m.archetypeId).filter(Boolean),
    );
    for (const archetypeId of EU_ARCHETYPE_IDS) {
      expect(coveredArchetypes.has(archetypeId), `Missing manifest for ${archetypeId}`).toBe(true);
    }

    // 覆盖全部 16 个运行时基线组件元数据
    for (const compId of EU3_BASELINE_ALL_COMPONENT_IDS) {
      expect(BASELINE_COMPONENT_META[compId]).toBeDefined();
      expect(BASELINE_COMPONENT_META[compId].componentId).toBe(compId);
    }

    for (const manifest of EU3_BASELINE_MANIFESTS) {
      expect(manifest.cssPrefix).toBe('kwb');
      expect(manifest.tokensRequired.length).toBeGreaterThan(0);
      expect(getEu3BaselineManifest(manifest.id)).toBe(manifest);
      expect(getEu3BaselineManifest(manifest.slug)).toBe(manifest);
      expect(getEu3BaselineManifest(manifest.exportName)).toBe(manifest);
      expect(getEu3BaselineManifest(manifest.aliasName)).toBe(manifest);
    }
  });

  it('同时导出简洁名与 Eu* 前缀别名并严格指向同一组件实现', () => {
    const pairs: ReadonlyArray<[unknown, unknown]> = [
      [AppShell, EuAppShell],
      [NavRail, EuNavRail],
      [PageHeader, EuPageHeader],
      [FilterBar, EuFilterBar],
      [MetricCardStrip, EuMetricCardStrip],
      [DataTable, EuDataTable],
      [BoardColumns, EuBoardColumns],
      [DetailDrawer, EuDetailDrawer],
      [SectionCard, EuSectionCard],
      [TabSwitch, EuTabSwitch],
      [FormField, EuFormField],
      [ActionButton, EuActionButton],
      [ConfirmModal, EuConfirmModal],
      [StatusBadge, EuStatusBadge],
      [EmptyState, EuEmptyState],
      [ToastBar, EuToastBar],
    ];
    for (const [plain, prefixed] of pairs) {
      expect(plain).toBeTypeOf('function');
      expect(prefixed).toBe(plain);
    }
    expect(EuAssemblyRenderer).toBeTypeOf('function');
    expect(Eu3InspectorDrawer).toBeTypeOf('function');
  });
});

describe('@kaiwu/registry/eu3-baseline · .kwb-* 样式隔离与红线 R7', () => {
  it('baseline.css 全量 .kwb-* 且裹入 @layer kaiwu-baseline，与工作台 styles.css 0 类名冲突', () => {
    const diskCss = readFileSync(BASELINE_CSS_PATH, 'utf8').replace(/\r\n/g, '\n');
    expect(EU3_BASELINE_CSS).toBe(diskCss);
    expect(EU3_BASELINE_CSS).toContain('@layer kaiwu-baseline {');

    const stripped = stripCssComments(EU3_BASELINE_CSS);
    const baselineClasses = extractCssClassNames(EU3_BASELINE_CSS);
    const workbenchClasses = extractCssClassNames(readFileSync(WORKBENCH_CSS_PATH, 'utf8'));

    expect(baselineClasses.size).toBeGreaterThan(100);
    const nonKwb = Array.from(baselineClasses).filter((name) => !name.startsWith('kwb-'));
    expect(nonKwb).toEqual([]);

    const collisions = Array.from(baselineClasses).filter((name) => workbenchClasses.has(name));
    expect(collisions).toEqual([]);

    // 0 硬编码色、0 transition: all、0 width/height/top/left 过渡、0 !important、0 prefers-color-scheme: dark
    expect(stripped).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(stripped).not.toMatch(/\brgba?\s*\(/i);
    expect(stripped).not.toMatch(/transition\s*:[^;]*\ball\b/i);
    expect(stripped).not.toMatch(/transition\s*:[^;]*\b(?:width|height|top|left)\b/i);
    expect(stripped).not.toMatch(/!\s*important/i);
    expect(stripped).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);

    // 固化已验真视觉修复（防止回退）
    expect(stripped).toMatch(/\.kwb-filter-chip-count\s*\{[^}]*opacity:\s*1;/);
    expect(stripped).toMatch(/\.kwb-tab-count\s*\{[^}]*opacity:\s*1;/);
    expect(stripped).toMatch(/\.kwb-col--compact\s*\{\s*width:\s*148px;/);
    expect(stripped).toMatch(/\.kwb-td--mono\s*\{[^}]*white-space:\s*nowrap;/);

    // buildEu3BaselineFullCss 同时输出 3×2 冻结皮肤 Token 与 @layer kaiwu-baseline
    const fullCss = buildEu3BaselineFullCss({ wrapInTokensLayer: true });
    expect(fullCss).toContain('@layer tokens {');
    expect(fullCss).toContain('@layer kaiwu-baseline {');
    expect(fullCss).toContain('[data-skin="linear-obsidian"][data-theme="dark"]');
    expect(fullCss).not.toMatch(/prefers-color-scheme\s*:\s*dark/i);
    expect(fullCss).not.toMatch(/!\s*important/i);
  });
});

describe('@kaiwu/registry/eu3-baseline · collectEu3BaselineSourceFiles 独立打包源码映射', () => {
  it('返回完整非空源码映射，严格 0 @kaiwu/*、0 node:*、0 zod、0 悬空相对导入（红线 R8）', async () => {
    const files = await collectEu3BaselineSourceFiles();
    expect(files.length).toBeGreaterThanOrEqual(30);

    const pathSet = new Set(files.map((f) => f.path));
    const requiredPaths = [
      'engines/theme-engine.ts',
      'eu3/index.ts',
      'eu3/crypto-browser.ts',
      'eu3/hash.ts',
      'eu3/eu-level.ts',
      'eu3/types.ts',
      'eu3/validator.ts',
      'eu3/archetypes.ts',
      'eu3/assembly-schema.ts',
      'eu3/joint-verifier.ts',
      'eu3-baseline/index.ts',
      'eu3-baseline/types.ts',
      'eu3-baseline/manifests.ts',
      'eu3-baseline/styles.ts',
      'eu3-baseline/baseline.css',
      'eu3-baseline/tokens.css',
      'eu3-baseline/AppShell.tsx',
      'eu3-baseline/EuAssemblyRenderer.tsx',
      'eu3-baseline/components/eu3Runtime.ts',
      'eu3-baseline/components/Eu3InspectorDrawer.tsx',
      'eu3-baseline/components/ActionButton.tsx',
      'eu3-baseline/components/BoardColumns.tsx',
      'eu3-baseline/components/ConfirmModal.tsx',
      'eu3-baseline/components/DataTable.tsx',
      'eu3-baseline/components/DetailDrawer.tsx',
      'eu3-baseline/components/EmptyState.tsx',
      'eu3-baseline/components/FilterBar.tsx',
      'eu3-baseline/components/FormField.tsx',
      'eu3-baseline/components/MetricCardStrip.tsx',
      'eu3-baseline/components/NavRail.tsx',
      'eu3-baseline/components/PageHeader.tsx',
      'eu3-baseline/components/SectionCard.tsx',
      'eu3-baseline/components/StatusBadge.tsx',
      'eu3-baseline/components/TabSwitch.tsx',
      'eu3-baseline/components/ToastBar.tsx',
    ];
    for (const required of requiredPaths) {
      expect(pathSet.has(required), `Missing bundled file ${required}`).toBe(true);
    }
    expect(pathSet.has('eu3-baseline/source-bundle.ts')).toBe(false);

    for (const file of files) {
      expect(file.content.trim().length, `${file.path} should be non-empty`).toBeGreaterThan(0);
      if (file.path.endsWith('.ts') || file.path.endsWith('.tsx')) {
        expect(file.content, `${file.path} leaked @kaiwu/* import`).not.toMatch(
          /(?:from|import)\s+['"]@kaiwu\//,
        );
        expect(file.content, `${file.path} leaked node:* import`).not.toMatch(
          /(?:from|import)\s+['"]node:/,
        );
        expect(file.content, `${file.path} leaked #platform-crypto`).not.toMatch(
          /['"]#platform-crypto['"]/,
        );
        expect(file.content, `${file.path} leaked zod import`).not.toMatch(
          /(?:from|import)\s+['"]zod['"]/,
        );

        // 核对每个相对导入在源码集合中真实落盘（.js -> .ts / .tsx）
        for (const match of file.content.matchAll(/(?:from|import)\s+['"](\.[^'"]+)['"]/g)) {
          const spec = match[1]!;
          const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(file.path), spec));
          const candidates = resolved.endsWith('.js')
            ? [resolved.replace(/\.js$/, '.ts'), resolved.replace(/\.js$/, '.tsx')]
            : [resolved, `${resolved}.ts`, `${resolved}.tsx`];
          expect(
            candidates.some((candidate) => pathSet.has(candidate)),
            `Dangling relative import "${spec}" in ${file.path} (checked ${candidates.join(', ')})`,
          ).toBe(true);
        }
      }
    }
  });
});

describe('@kaiwu/registry/eu3-baseline · EuAssemblyRenderer SSR 与 0 duplicateEuIds', () => {
  for (const filename of GOLDEN_ASSEMBLY_FILES) {
    it(`Golden 装配单 ${filename} 全壳与嵌入 SSR 渲染均 0 duplicateEuIds 且透传完整 EU 属性`, () => {
      const doc = JSON.parse(
        readFileSync(path.join(GOLDEN_ASSEMBLIES_DIR, filename), 'utf8'),
      ) as EuAssemblyDocument;
      expect(verifyEuAssembly(doc).ok).toBe(true);

      for (const embedded of [false, true] as const) {
        const html = renderToStaticMarkup(
          React.createElement(EuAssemblyRenderer, { document: doc, embedded }),
        );
        expect(html).not.toContain('data-assembly-blocked="true"');
        expect(html).toContain(`data-assembly-id="${doc.assemblyId}"`);
        expect(html).not.toMatch(/EU 3\.0 已验放行|命中 \d+ \/ \d+|当前同步/);
        expect(html.match(/class="kwb-filter-count"/g)).toHaveLength(1);
        expect(html).not.toContain('kwb-filter-count kwb-sr-only');
        if (filename === 'supply-chain-ops.eu3.json') {
          expect(html).toContain('<span class="kwb-filter-chip-count"><span role="status"');
        }
        expect(html).toContain('aria-hidden="true" inert=""');
        if (!embedded) {
          const topbar = html.match(/<header class="kwb-topbar">([\s\S]+?)<\/header>/)?.[1];
          expect(topbar).toContain('title="查看装配依据"');
          expect(topbar).not.toMatch(/>EU 3\.0|kwb-brand-tag|kwb-topbar-center/);
          expect(html).toContain('装配校验通过');
          expect(html).toContain(doc.revision);
        }

        // 0 duplicateEuIds 硬门禁
        const { all, duplicates } = extractAllEuIds(html);
        expect(all.length).toBeGreaterThan(5);
        expect(duplicates, `${filename} (embedded=${embedded}) duplicateEuIds`).toEqual([]);

        // 校验全部应在场单元的 unit.eid 原样透传
        for (const unit of doc.units) {
          if (embedded && (unit.archetypeId === 'eu.surface.shell' || unit.archetypeId === 'eu.region.nav')) {
            continue;
          }
          if (unit.archetypeId === 'eu.decorator.empty' || unit.archetypeId === 'eu.decorator.toast') {
            continue;
          }
          expect(html, `${filename} missing unit.eid ${unit.eid}`).toContain(`data-eu-id="${unit.eid}"`);
        }

        // 校验标准 EU DOM 属性齐全
        expect(html).toContain('data-meta-slot="work"');
        expect(html).toContain('data-meta-slot="region"');
        expect(html).toContain('data-meta-slot="subject"');
        expect(html).toContain('data-eu-level="L0"');
        expect(html).toContain('data-eu-mutable="LOCKED"');
        expect(html).toContain('data-eu-evidence="verified"');

        // 严禁残留旧 .kw-* class
        expect(html).not.toMatch(/class="[^"]*\bkw-(?!b-)/);
      }
    });
  }

  it('初始空看板保留载体标识与新建入口，不显示无效重置，保留业务品牌副标题', () => {
    const doc = JSON.parse(
      readFileSync(path.join(GOLDEN_ASSEMBLIES_DIR, 'ai-eval-console.eu3.json'), 'utf8'),
    ) as EuAssemblyDocument;
    const emptyDoc = {
      ...doc,
      units: doc.units.map((unit) => unit.archetypeId === 'eu.surface.shell'
        ? { ...unit, config: { ...unit.config, brandSubtitle: '华东业务部' } }
        : unit),
      support: { ...doc.support, board: { ...doc.support.board!, cards: [] } },
    };
    expect(verifyEuAssembly(emptyDoc).ok).toBe(true);
    const html = renderToStaticMarkup(React.createElement(EuAssemblyRenderer, { document: emptyDoc }));
    expect(html).toContain('华东业务部');
    expect(html).toContain('暂无任务');
    expect(html).toContain(doc.support.createModal!.triggerLabel);
    expect(html).not.toContain('重置筛选');
    expect(html).toContain(`data-eu-id="${doc.units.find(u => u.archetypeId === 'eu.subject.board')!.eid}"`);
    expect(extractAllEuIds(html).duplicates).toEqual([]);
  });

  it('违规装配单触发短路阻断裁决单（不渲染破损业务表）且仍保持 0 duplicateEuIds', () => {
    const validDoc = JSON.parse(
      readFileSync(path.join(GOLDEN_ASSEMBLIES_DIR, 'supply-chain-ops.eu3.json'), 'utf8'),
    ) as EuAssemblyDocument;

    const brokenDoc = {
      ...validDoc,
      units: [
        ...validDoc.units,
        {
          eid: 'eu:subject:illegal-custom',
          archetypeId: 'eu.subject.custom_chart_hack',
          label: '私造非法图表原型',
          level: 'L3',
          parentEid: validDoc.units.find((u) => u.archetypeId === 'eu.region.section')?.eid ?? null,
          mutability: 'OPEN',
        },
      ],
    } as unknown as EuAssemblyDocument;

    const html = renderToStaticMarkup(
      React.createElement(EuAssemblyRenderer, { document: brokenDoc }),
    );
    expect(html).toContain('data-assembly-blocked="true"');
    expect(html).toContain('UNKNOWN_ARCHETYPE');
    expect(html).toContain('H_cut');
    const { duplicates } = extractAllEuIds(html);
    expect(duplicates).toEqual([]);
  });

  it('composeRuntimeEu3Projection 产出标准原版 Eu3Projection（真 SHA-256）并通过 validateEu3Projection', () => {
    const projection = composeRuntimeEu3Projection(
      '运营调度控制台',
      [
        {
          runtimeId: 'shell-1',
          componentId: 'AppShell',
          displayName: '运营台应用骨架',
          metaSlot: 'surface',
          level: 'L1',
          mutability: 'LOCKED',
          evidenceState: 'verified',
          traits: BASELINE_COMPONENT_META.AppShell.traits,
          mountedAt: 1,
        },
        {
          runtimeId: 'header-1',
          componentId: 'PageHeader',
          displayName: '调度页头',
          metaSlot: 'region',
          level: 'L2',
          mutability: 'SLOT_ONLY',
          evidenceState: 'verified',
          traits: BASELINE_COMPONENT_META.PageHeader.traits,
          mountedAt: 2,
        },
        {
          runtimeId: 'table-1',
          componentId: 'DataTable',
          displayName: '任务数据表',
          metaSlot: 'subject',
          level: 'L3',
          mutability: 'OPEN',
          evidenceState: 'pending',
          traits: BASELINE_COMPONENT_META.DataTable.traits,
          mountedAt: 3,
        },
      ],
      { skin: 'linear-obsidian', theme: 'dark' },
    );

    const validation = validateEu3Projection(projection);
    expect(validation.issues).toEqual([]);
    expect(validation.ok).toBe(true);
    expect(projection.units.every((u) => /^sha256:[0-9a-f]{64}$/.test(u.identity.chash))).toBe(true);

    const inspectorHtml = renderToStaticMarkup(
      React.createElement(Eu3InspectorDrawer, {
        open: true,
        onClose: () => {},
        projection,
      }),
    );
    expect(inspectorHtml).toContain('EU 3.0 实时合成透视');
    expect(inspectorHtml).toContain('校验全绿');
  });
});
