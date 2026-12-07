import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EUContractGraph, EUContractNode } from '@kaiwu/core-contracts';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LeftExplorer } from '../src/components/LeftExplorer.js';

interface PaletteTriplet {
  color: string;
  borderColor: string;
  backgroundColor: string;
}

const LEVELS = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'] as const;

const EXPECTED_LIGHT: Record<(typeof LEVELS)[number] | 'mismatch', PaletteTriplet> = {
  L0: { color: '#ffffff', borderColor: '#1e293b', backgroundColor: '#1e293b' },
  L1: { color: '#1d4ed8', borderColor: '#93c5fd', backgroundColor: '#dbeafe' },
  L2: { color: '#0f766e', borderColor: '#5eead4', backgroundColor: '#ccfbf1' },
  L3: { color: '#b45309', borderColor: '#fcd34d', backgroundColor: '#fef3c7' },
  L4: { color: '#6d28d9', borderColor: '#c4b5fd', backgroundColor: '#ede9fe' },
  L5: { color: '#475569', borderColor: '#cbd5e1', backgroundColor: '#f1f5f9' },
  mismatch: { color: '#b91c1c', borderColor: '#dc2626', backgroundColor: '#fee2e2' },
};

const EXPECTED_DARK: Record<(typeof LEVELS)[number] | 'mismatch', PaletteTriplet> = {
  L0: { color: '#0f172a', borderColor: '#f8fafc', backgroundColor: '#f1f5f9' },
  L1: { color: '#93c5fd', borderColor: '#2563eb', backgroundColor: '#172554' },
  L2: { color: '#5eead4', borderColor: '#0d9488', backgroundColor: '#134e4a' },
  L3: { color: '#fcd34d', borderColor: '#d97706', backgroundColor: '#451a03' },
  L4: { color: '#c4b5fd', borderColor: '#7c3aed', backgroundColor: '#2e1065' },
  L5: { color: '#cbd5e1', borderColor: '#475569', backgroundColor: '#1e293b' },
  mismatch: { color: '#fca5a5', borderColor: '#ef4444', backgroundColor: '#450a0a' },
};

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractRuleBlock(css: string, selector: string): { body: string; index: number } {
  const pattern = new RegExp(`(^|\\n)${escapeRegExp(selector)}\\s*\\{([^}]*)\\}`, 'm');
  const match = pattern.exec(css);
  expect(match, `Missing CSS rule for selector: ${selector}`).not.toBeNull();
  return {
    body: match![2] ?? '',
    index: match!.index,
  };
}

function extractProp(block: string, prop: string): string {
  const pattern = new RegExp(`(?:^|;|\\s)${escapeRegExp(prop)}\\s*:\\s*([^;]+);`, 'i');
  const match = pattern.exec(block);
  expect(match, `Missing property "${prop}" in CSS block:\n${block}`).not.toBeNull();
  return match![1]!.trim().toLowerCase();
}

function makeNode(
  id: string,
  name: string,
  level: EUContractNode['level'],
  parentId: string | null,
  childrenIds: string[],
  nodeKind: string,
  mutable: EUContractNode['mutable'] = 'OPEN',
): EUContractNode {
  return {
    id,
    name,
    level,
    parentId,
    childrenIds,
    nodeKind,
    role: nodeKind,
    templateSlot: null,
    rendered: true,
    mutable,
    atomRefs: [],
    epistemic: {
      origin: 'observed',
      validation: 'pending',
      lineage: {
        sourceRefs: ['test://left-explorer-levels'],
        parentRefs: [],
        operatorRef: 'test.unit',
        ruleRevRefs: ['GN-01'],
        baseSnapshotRev: 'rev-0001',
      },
    },
    assertions: [],
  };
}

function makeContract(nodes: EUContractNode[], rootId: string): EUContractGraph {
  return {
    schemaVersion: '3.6.0',
    projectId: 'workbench-eu-palette-check',
    revision: 'rev-0001',
    title: 'EU 六档色阶测试契约',
    activeDomains: ['uiux', 'visual'],
    primaryBranch: 'APP_WORKBENCH',
    recipeId: 'pro-workbench',
    rootId,
    nodes,
    edges: [],
    opaqueArtifactRefs: [],
    unresolvedRegions: [],
    atoms: {
      surface: {},
      typography: {},
      layout: {},
      motion: {},
      spatial3d: {},
      narrative: {},
      evidence: {},
    },
    assumptions: [],
  };
}

describe('LeftExplorer 六档 EU 语义色阶与图例升级', () => {
  it('styles.css 定义完整 L0..L5 与 mismatch 浅/深双模精确色值，六档色值互不相同且零 !important', async () => {
    const cssPath = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '..',
      'src',
      'styles.css',
    );
    const css = await readFile(cssPath, 'utf8');

    expect(css).not.toContain('--kw-eu-level-tint');

    const lightColors = new Set<string>();
    const lightBorders = new Set<string>();
    const lightBgs = new Set<string>();
    let lastLightLevelIdx = -1;

    for (const lv of LEVELS) {
      const { body, index } = extractRuleBlock(css, `.kw-eu-level[data-level="${lv}"]`);
      expect(body).not.toContain('!important');
      const color = extractProp(body, 'color');
      const borderColor = extractProp(body, 'border-color');
      const backgroundColor = extractProp(body, 'background-color');
      expect({ color, borderColor, backgroundColor }).toEqual(EXPECTED_LIGHT[lv]);
      lightColors.add(color);
      lightBorders.add(borderColor);
      lightBgs.add(backgroundColor);
      lastLightLevelIdx = Math.max(lastLightLevelIdx, index);
    }

    expect(lightColors.size).toBe(6);
    expect(lightBorders.size).toBe(6);
    expect(lightBgs.size).toBe(6);

    const lightMismatch = extractRuleBlock(css, '.kw-eu-level[data-level-mismatch="true"]');
    expect(lightMismatch.body).not.toContain('!important');
    expect(lightMismatch.index).toBeGreaterThan(lastLightLevelIdx);
    expect({
      color: extractProp(lightMismatch.body, 'color'),
      borderColor: extractProp(lightMismatch.body, 'border-color'),
      backgroundColor: extractProp(lightMismatch.body, 'background-color'),
    }).toEqual(EXPECTED_LIGHT.mismatch);

    const darkColors = new Set<string>();
    const darkBorders = new Set<string>();
    const darkBgs = new Set<string>();
    let lastDarkLevelIdx = -1;

    for (const lv of LEVELS) {
      const { body, index } = extractRuleBlock(
        css,
        `[data-theme="dark"] .kw-eu-level[data-level="${lv}"]`,
      );
      expect(body).not.toContain('!important');
      const color = extractProp(body, 'color');
      const borderColor = extractProp(body, 'border-color');
      const backgroundColor = extractProp(body, 'background-color');
      expect({ color, borderColor, backgroundColor }).toEqual(EXPECTED_DARK[lv]);
      darkColors.add(color);
      darkBorders.add(borderColor);
      darkBgs.add(backgroundColor);
      lastDarkLevelIdx = Math.max(lastDarkLevelIdx, index);
    }

    expect(darkColors.size).toBe(6);
    expect(darkBorders.size).toBe(6);
    expect(darkBgs.size).toBe(6);

    const darkMismatch = extractRuleBlock(
      css,
      '[data-theme="dark"] .kw-eu-level[data-level-mismatch="true"]',
    );
    expect(darkMismatch.body).not.toContain('!important');
    expect(darkMismatch.index).toBeGreaterThan(lastDarkLevelIdx);
    expect({
      color: extractProp(darkMismatch.body, 'color'),
      borderColor: extractProp(darkMismatch.body, 'border-color'),
      backgroundColor: extractProp(darkMismatch.body, 'background-color'),
    }).toEqual(EXPECTED_DARK.mismatch);

    const legendRule = extractRuleBlock(css, '.kw-eu-legend');
    expect(legendRule.body).not.toContain('!important');
    expect(extractProp(legendRule.body, 'display')).toBe('flex');
    expect(extractProp(legendRule.body, 'flex-wrap')).toBe('wrap');
    expect(extractProp(legendRule.body, 'gap')).toBe('4px');
    expect(extractProp(legendRule.body, 'padding')).toBe('5px 10px');
    expect(extractProp(legendRule.body, 'border-bottom')).toBe('1px solid var(--kw-border)');
    expect(extractProp(legendRule.body, 'font-size')).toBe('10px');
  });

  it('LeftExplorer 渲染紧凑 L0~L5 图例栏与含 nodeKind/id 的增强悬浮提示', () => {
    const contract = makeContract(
      [
        makeNode('eu_L0_root', '产品根壳层', 'L0', null, ['eu_L1_zone'], 'workspace.shell', 'SLOT_ONLY'),
        makeNode('eu_L1_zone', '主舞台分区', 'L1', 'eu_L0_root', ['eu_L2_area'], 'workbench.stage'),
        makeNode('eu_L2_area', '指标区域', 'L2', 'eu_L1_zone', ['eu_L3_card'], 'workbench.kpi_strip', 'LOCKED'),
        makeNode('eu_L3_card', '营收曲线卡', 'L3', 'eu_L2_area', ['eu_L4_action'], 'workbench.chart_panel'),
        makeNode('eu_L4_action', '周期切换键', 'L4', 'eu_L3_card', ['eu_L5_atom'], 'chrome.action'),
        makeNode('eu_L5_atom', '数字滚轮原子', 'L5', 'eu_L4_action', [], 'typography.metric_value'),
      ],
      'eu_L0_root',
    );

    const html = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'projects',
        collapsed: false,
        onToggleCollapse: () => {},
        contract,
        selectedEuId: 'eu_L4_action',
        onSelectEu: () => {},
        components: [],
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'all',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
      }),
    );

    // 校验顶部紧凑图例栏与六档胶囊顺序
    expect(html).toContain('class="kw-eu-legend" aria-label="EU 层级色阶说明"');
    const expectedLegendEntries: Array<[string, string]> = [
      ['L0', '产品'],
      ['L1', '分区'],
      ['L2', '区域'],
      ['L3', '组件'],
      ['L4', '功能'],
      ['L5', '原子'],
    ];
    let lastPos = -1;
    for (const [lv, label] of expectedLegendEntries) {
      const needle = `data-level="${lv}" title="${lv} · ${label}">${lv} ${label}</span>`;
      const pos = html.indexOf(needle);
      expect(pos, `Legend pill missing: ${needle}`).toBeGreaterThan(lastPos);
      lastPos = pos;
    }

    // 合法 6 层树不应触发 mismatch 告警
    expect(html).not.toContain('data-level-mismatch="true"');

    // 校验节点名称与徽章的增强悬浮提示（含 nodeKind 与 id）
    expect(html).toContain('title="营收曲线卡 · workbench.chart_panel (eu_L3_card)"');
    expect(html).toContain('title="L3 · 组件 | workbench.chart_panel | eu_L3_card"');
    expect(html).toContain('title="数字滚轮原子 · typography.metric_value (eu_L5_atom)"');
    expect(html).toContain('title="L5 · 原子 | typography.metric_value | eu_L5_atom"');
    expect(html).toContain('LOCK');
  });

  it('LeftExplorer 保留层级错位 mismatch 显式红警与异常 tooltip', () => {
    const mismatchedContract = makeContract(
      [
        makeNode('eu_L0_root', '产品根壳层', 'L0', null, ['eu_bad_child'], 'workspace.shell'),
        makeNode('eu_bad_child', '错级功能项', 'L3', 'eu_L0_root', [], 'chrome.action'),
      ],
      'eu_L0_root',
    );

    const html = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'projects',
        collapsed: false,
        onToggleCollapse: () => {},
        contract: mismatchedContract,
        selectedEuId: 'eu_bad_child',
        onSelectEu: () => {},
        components: [],
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'all',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
      }),
    );

    expect(html).toContain('data-level="L3" data-level-mismatch="true"');
    expect(html).toContain('>L3≠L1</span>');
    expect(html).toContain(
      'title="EU 等级异常：深度 1，实际 L3，预期 L1 | chrome.action | eu_bad_child"',
    );
    expect(html).toContain('title="错级功能项 · chrome.action (eu_bad_child)"');
  });

  it('组件库模式与折叠态不渲染 EU 色阶图例条', () => {
    const registryHtml = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'registry',
        collapsed: false,
        onToggleCollapse: () => {},
        contract: null,
        selectedEuId: null,
        onSelectEu: () => {},
        components: [],
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'all',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
      }),
    );
    expect(registryHtml).not.toContain('kw-eu-legend');

    const collapsedHtml = renderToStaticMarkup(
      React.createElement(LeftExplorer, {
        mode: 'projects',
        collapsed: true,
        onToggleCollapse: () => {},
        contract: null,
        selectedEuId: null,
        onSelectEu: () => {},
        components: [],
        selectedComponentId: null,
        onSelectComponent: () => {},
        registryCategory: 'all',
        onRegistryCategoryChange: () => {},
        registryQuery: '',
        onRegistryQueryChange: () => {},
      }),
    );
    expect(collapsedHtml).not.toContain('kw-eu-legend');
  });
});
