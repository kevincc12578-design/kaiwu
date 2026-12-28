import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EUContractGraphSchema,
  RAW_EU_ID_NAME_PATTERN,
  STANDARD_SEMANTIC_NODE_KINDS,
  auditContractSemantics,
  findEuLevelViolations,
  findRawEuDisplayNameViolations,
} from '../src/index.js';
import {
  EU3_BASELINE_ALL_COMPONENT_IDS,
  EU3_PROJECTION_SCHEMA_VERSION,
  EU_ARCHETYPE_CATALOG,
  EU_ARCHETYPE_IDS,
  EU_ASSEMBLY_RENDERER_REGISTRY_ID,
  EU_ASSEMBLY_SCHEMA_VERSION,
  EU_BASELINE_LIMITS,
  KAIWU_FROZEN_SKINS,
  assemblyToneToEpistemic,
  assemblyToneToVisualBucket,
  compileAssemblyToContractAndProjection,
  compileAssemblyToContractGraph,
  compileAssemblyToEu3Projection,
  computeEu3UnitChash,
  epistemicToAssemblyTone,
  evaluateAccountFormula,
  getEuArchetypeSpec,
  isEu3Level,
  isEu3MetaSlot,
  isEuArchetypeId,
  listEuArchetypeSpecs,
  normalizeAssemblyTone,
  projectAssemblyToEu3,
  projectContractToEu3,
  summarizeEu3EpistemicBucket,
  toEu3VisualBucket,
  validateEu3Projection,
  verifyEuAssembly,
  type EuAssemblyDocument,
} from '../src/eu3/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const EU3_SRC_DIR = path.resolve(__dirname, '../src/eu3');
const GOLDEN_FIXTURES_DIR = path.join(REPO_ROOT, 'tests', 'fixtures', 'eu3-assemblies');

/* ============================================================================
 * 夹具构造器：数据表型与看板型标准纯 JSON EU 装配单
 * ========================================================================== */

function createValidTableAssembly(): EuAssemblyDocument {
  return {
    schemaVersion: EU_ASSEMBLY_SCHEMA_VERSION,
    assemblyId: 'revenue-ledger-eu',
    title: '营收回款核算工作台',
    subtitle: '以 EU 3.0 声明式装配单驱动，零手写业务 TSX 与样式覆盖。',
    revision: 'r1',
    skin: 'kaiwu-paper',
    theme: 'light',
    domainTag: 'finance.revenue',
    units: [
      {
        eid: 'eu:work:revenue',
        archetypeId: 'eu.work.app',
        label: '营收回款核算工作台',
        level: 'L0',
        parentEid: null,
        mutability: 'SLOT_ONLY',
      },
      {
        eid: 'eu:surface:shell',
        archetypeId: 'eu.surface.shell',
        label: '开物锁死应用骨架',
        level: 'L1',
        parentEid: 'eu:work:revenue',
        mutability: 'LOCKED',
        lockRationale: 'L1 应用骨架锁死顶栏、导航槽与三套官方皮肤令牌。',
        config: {
          brandTitle: '开物财务核验台',
          navCollapsible: true,
          showEuInspectorTrigger: true,
        },
      },
      {
        eid: 'eu:region:nav',
        archetypeId: 'eu.region.nav',
        label: '财务模块导航栏',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'nav',
        config: { ariaLabel: '财务导航' },
      },
      {
        eid: 'eu:region:header',
        archetypeId: 'eu.region.header',
        label: '回款总览页头',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'header',
        config: { showStatusBadge: true, showPrimaryAction: true },
      },
      {
        eid: 'eu:region:kpi-section',
        archetypeId: 'eu.region.section',
        label: '核心营收指标区',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'OPEN',
        config: { title: '实时核算指标', density: 'compact' },
      },
      {
        eid: 'eu:subject:metrics',
        archetypeId: 'eu.subject.metrics',
        label: '营收 KPI 指标带',
        level: 'L3',
        parentEid: 'eu:region:kpi-section',
        mutability: 'SLOT_ONLY',
        supportKey: 'metrics',
        config: { columns: 4 },
      },
      {
        eid: 'eu:region:filter',
        archetypeId: 'eu.region.filter',
        label: '回款检索筛选栏',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'filters',
        config: { countUnit: '笔合同', showReset: true },
      },
      {
        eid: 'eu:region:ledger-section',
        archetypeId: 'eu.region.section',
        label: '合同台账主区块',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'OPEN',
        config: { title: '合同回款明细', density: 'comfortable' },
      },
      {
        eid: 'eu:subject:table',
        archetypeId: 'eu.subject.table',
        label: '合同回款数据表',
        level: 'L3',
        parentEid: 'eu:region:ledger-section',
        mutability: 'OPEN',
        supportKey: 'table',
        config: { density: 'comfortable', selectable: true },
      },
      {
        eid: 'eu:content:tabs',
        archetypeId: 'eu.content.tabs',
        label: '渠道分段切换器',
        level: 'L4',
        parentEid: 'eu:subject:table',
        mutability: 'OPEN',
        supportKey: 'tabs',
        config: { size: 'sm', ariaLabel: '渠道切换' },
      },
      {
        eid: 'eu:content:form',
        archetypeId: 'eu.content.form',
        label: '新建回款结构化表单',
        level: 'L4',
        parentEid: 'eu:subject:table',
        mutability: 'OPEN',
        supportKey: 'createModal',
        config: { validateOnSubmit: true },
      },
      {
        eid: 'eu:decorator:modal',
        archetypeId: 'eu.decorator.modal',
        label: '录入回款确认弹窗',
        level: 'L5',
        parentEid: 'eu:content:form',
        mutability: 'SLOT_ONLY',
        supportKey: 'createModal',
        config: { confirmVariant: 'primary' },
      },
      {
        eid: 'eu:decorator:badge',
        archetypeId: 'eu.decorator.badge',
        label: '回款五态语义徽章',
        level: 'L5',
        parentEid: 'eu:content:tabs',
        mutability: 'LOCKED',
        lockRationale: '五态证据色桶与对比度由锁死基线冻结，禁止业务覆写。',
        config: { size: 'sm', dot: true },
      },
      {
        eid: 'eu:decorator:empty',
        archetypeId: 'eu.decorator.empty',
        label: '零命中台账空态',
        level: 'L5',
        parentEid: 'eu:content:tabs',
        mutability: 'OPEN',
        supportKey: 'emptyState',
        config: { showResetAction: true },
      },
      {
        eid: 'eu:decorator:toast',
        archetypeId: 'eu.decorator.toast',
        label: '财务轻反馈提示条',
        level: 'L5',
        parentEid: 'eu:content:form',
        mutability: 'SLOT_ONLY',
        config: { maxVisible: 3 },
      },
      {
        eid: 'eu:region:detail',
        archetypeId: 'eu.region.detail',
        label: '合同详情与锁区抽屉',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'detail',
        config: { width: 'standard', showLockBanner: true },
      },
    ],
    edges: [
      {
        id: 'edge:joint:root-shell',
        kind: 'joint_verify',
        fromEid: 'eu:work:revenue',
        toEid: 'eu:surface:shell',
        label: '作品根 ↔ 舞台骨架全局联合验收',
      },
      {
        id: 'edge:ref:filter-table',
        kind: 'reference',
        fromEid: 'eu:region:filter',
        toEid: 'eu:subject:table',
        label: '筛选栏实时过滤合同台账',
        binding: { type: 'filter_target', field: 'status' },
      },
      {
        id: 'edge:ref:tabs-table',
        kind: 'reference',
        fromEid: 'eu:content:tabs',
        toEid: 'eu:subject:table',
        label: '渠道页签分段过滤合同台账',
        binding: { type: 'tab_filter', field: 'channel' },
      },
      {
        id: 'edge:ref:table-detail',
        kind: 'reference',
        fromEid: 'eu:subject:table',
        toEid: 'eu:region:detail',
        label: '选中数据行打开详情检视抽屉',
        binding: { type: 'row_opens_drawer' },
      },
      {
        id: 'edge:ref:header-modal',
        kind: 'reference',
        fromEid: 'eu:region:header',
        toEid: 'eu:decorator:modal',
        label: '页头主按钮唤起回款录入弹窗',
        binding: { type: 'header_opens_modal' },
      },
      {
        id: 'edge:ref:modal-append-table',
        kind: 'reference',
        fromEid: 'eu:decorator:modal',
        toEid: 'eu:subject:table',
        label: '弹窗表单提交写入新回款记录',
        binding: { type: 'modal_appends_record' },
      },
      {
        id: 'edge:constrain:lock-record',
        kind: 'constrain',
        fromEid: 'eu:decorator:badge',
        toEid: 'eu:subject:table',
        label: '已审计封账记录受 ⊥_A 锁区保护',
        binding: { type: 'lock_protects_record', field: 'locked' },
      },
      {
        id: 'edge:account:count',
        kind: 'account',
        fromEid: 'eu:subject:table',
        toEid: 'eu:subject:metrics',
        label: '台账记录总数核算',
        binding: { type: 'metric_accounts_records', metricId: 'm-count', formula: 'count' },
      },
      {
        id: 'edge:account:sum',
        kind: 'account',
        fromEid: 'eu:subject:table',
        toEid: 'eu:subject:metrics',
        label: '台账回款总额实时求和',
        binding: {
          type: 'metric_accounts_records',
          metricId: 'm-amount',
          formula: 'sum',
          field: 'amountWan',
        },
      },
      {
        id: 'edge:account:verified-ratio',
        kind: 'account',
        fromEid: 'eu:subject:table',
        toEid: 'eu:subject:metrics',
        label: '已核对回款比例实时核算',
        binding: {
          type: 'metric_accounts_records',
          metricId: 'm-verified-ratio',
          formula: 'verified_ratio',
          field: 'status',
        },
      },
      {
        id: 'edge:account:blocked-count',
        kind: 'account',
        fromEid: 'eu:subject:table',
        toEid: 'eu:subject:metrics',
        label: '异常阻断笔数实时核算',
        binding: {
          type: 'metric_accounts_records',
          metricId: 'm-blocked',
          formula: 'blocked_count',
          field: 'status',
        },
      },
    ],
    support: {
      nav: {
        activeId: 'revenue',
        groups: [
          {
            id: 'core',
            label: '核心台账',
            items: [
              { id: 'revenue', label: '营收回款台', tone: 'verified' },
              { id: 'audit', label: '审计封账单', tone: 'pending', locked: true },
            ],
          },
        ],
      },
      header: {
        title: '营收回款核算台',
        subtitle: '纯 JSON 装配单驱动的实时财务回款工作区',
        status: { label: '联合验收全绿', tone: 'verified' },
        primaryActionLabel: '录入回款',
      },
      metrics: [
        { id: 'm-count', label: '合同总数', value: 3, unit: '笔', tone: 'verified' },
        { id: 'm-amount', label: '累计回款额', value: 420, unit: '万元', tone: 'verified' },
        { id: 'm-verified-ratio', label: '已核对占比', value: 33, unit: '%', progress: 33, tone: 'pending' },
        { id: 'm-blocked', label: '异常阻断', value: 1, unit: '笔', tone: 'blocked' },
      ],
      tabs: {
        field: 'channel',
        defaultValue: 'all',
        allValue: 'all',
        options: [
          { value: 'all', label: '全部渠道' },
          { value: 'enterprise', label: '政企直销' },
          { value: 'partner', label: '生态伙伴' },
        ],
      },
      filters: {
        searchPlaceholder: '搜索合同编号或客户名…',
        defaultFilter: 'all',
        allFilterValue: 'all',
        countUnit: '笔',
        filterOptions: [
          { value: 'all', label: '全部状态' },
          { value: 'verified', label: '已核对', tone: 'verified' },
          { value: 'pending', label: '待核实', tone: 'pending' },
          { value: 'blocked', label: '阻断', tone: 'blocked' },
        ],
        sortOptions: [
          { value: 'amountWan:desc', label: '金额从高到低' },
          { value: 'amountWan:asc', label: '金额从低到高' },
        ],
      },
      table: {
        rowKeyField: 'id',
        searchFields: ['id', 'customer', 'owner'],
        filterField: 'status',
        statusField: 'status',
        lockedField: 'locked',
        toneField: 'status',
        columns: [
          { key: 'id', header: '合同号', width: 'compact', mono: true, sortable: true },
          { key: 'customer', header: '客户名称', width: 'wide', sortable: true },
          { key: 'channel', header: '渠道', width: 'compact' },
          { key: 'amountWan', header: '金额(万)', align: 'right', width: 'numeric', sortable: true, format: 'number' },
          { key: 'status', header: '核验态', width: 'compact', format: 'badge', lockedField: 'locked' },
        ],
        rows: [
          {
            id: 'CON-2026-001',
            customer: '华东智造集团',
            channel: 'enterprise',
            owner: '林澈',
            amountWan: 240,
            status: 'verified',
            locked: true,
          },
          {
            id: 'CON-2026-002',
            customer: '海川新能源科技',
            channel: 'partner',
            owner: '沈砚',
            amountWan: 120,
            status: 'pending',
            locked: false,
          },
          {
            id: 'CON-2026-003',
            customer: '北辰物流数据',
            channel: 'enterprise',
            owner: '周牧',
            amountWan: 60,
            status: 'blocked',
            locked: false,
          },
        ],
      },
      detail: {
        titleField: 'customer',
        subtitleField: 'id',
        statusField: 'status',
        toneField: 'status',
        lockNotice: {
          title: '财务已封账锁区保护',
          rationale: '已通过审计封账的合同记录禁止直接改写核验状态。',
          recordLockedField: 'locked',
        },
        metadataFields: [
          { key: 'id', label: '合同编号', mono: true },
          { key: 'channel', label: '业务渠道' },
          { key: 'owner', label: '负责人' },
          { key: 'amountWan', label: '回款金额', format: 'number', unit: '万元' },
        ],
        statusActions: [
          {
            id: 'mark-verified',
            label: '标记已核对',
            targetStatus: 'verified',
            targetTone: 'verified',
            variant: 'primary',
            blockedWhenLocked: true,
          },
          {
            id: 'mark-pending',
            label: '退回待核实',
            targetStatus: 'pending',
            targetTone: 'pending',
            variant: 'secondary',
            blockedWhenLocked: true,
          },
        ],
      },
      createModal: {
        title: '录入新回款合同',
        description: '提交后自动写入台账并经 account 边重算全部指标。',
        triggerLabel: '录入回款',
        confirmLabel: '确认写入',
        idPrefix: 'CON-2026-',
        defaultRecordValues: { status: 'pending', locked: false },
        fields: [
          { key: 'customer', label: '客户名称', kind: 'text', required: true, placeholder: '输入客户全称' },
          {
            key: 'channel',
            label: '业务渠道',
            kind: 'select',
            required: true,
            defaultValue: 'enterprise',
            options: [
              { value: 'enterprise', label: '政企直销' },
              { value: 'partner', label: '生态伙伴' },
            ],
          },
          { key: 'owner', label: '负责人', kind: 'text', required: true },
          { key: 'amountWan', label: '金额(万元)', kind: 'number', required: true },
        ],
      },
      emptyState: {
        title: '未命中符合条件的回款合同',
        description: '可尝试重置关键词或切换渠道分段后重试。',
        actionLabel: '重置筛选',
      },
    },
  };
}

function createValidBoardAssembly(): EuAssemblyDocument {
  return {
    schemaVersion: EU_ASSEMBLY_SCHEMA_VERSION,
    assemblyId: 'sprint-board-eu',
    title: '研发排程流转看板',
    revision: 'r2',
    skin: 'linear-obsidian',
    theme: 'dark',
    domainTag: 'engineering.schedule',
    units: [
      {
        eid: 'eu:work:sprint',
        archetypeId: 'eu.work.app',
        label: '研发排程流转看板',
        level: 'L0',
        parentEid: null,
        mutability: 'SLOT_ONLY',
      },
      {
        eid: 'eu:surface:shell',
        archetypeId: 'eu.surface.shell',
        label: '排程应用骨架',
        level: 'L1',
        parentEid: 'eu:work:sprint',
        mutability: 'LOCKED',
        lockRationale: '锁死 L1 舞台画布与冷靛深色皮肤令牌。',
      },
      {
        eid: 'eu:region:header',
        archetypeId: 'eu.region.header',
        label: '排程总览页头',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'header',
      },
      {
        eid: 'eu:region:filter',
        archetypeId: 'eu.region.filter',
        label: '排程任务筛选栏',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'filters',
      },
      {
        eid: 'eu:region:board-section',
        archetypeId: 'eu.region.section',
        label: '四阶段看板承载区',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'OPEN',
      },
      {
        eid: 'eu:subject:metrics',
        archetypeId: 'eu.subject.metrics',
        label: '排程负载指标带',
        level: 'L3',
        parentEid: 'eu:region:board-section',
        mutability: 'SLOT_ONLY',
        supportKey: 'metrics',
      },
      {
        eid: 'eu:subject:board',
        archetypeId: 'eu.subject.board',
        label: '四列研发流转看板',
        level: 'L3',
        parentEid: 'eu:region:board-section',
        mutability: 'OPEN',
        supportKey: 'board',
      },
      {
        eid: 'eu:region:detail',
        archetypeId: 'eu.region.detail',
        label: '任务详情流转抽屉',
        level: 'L2',
        parentEid: 'eu:surface:shell',
        mutability: 'SLOT_ONLY',
        supportKey: 'detail',
      },
    ],
    edges: [
      {
        id: 'edge:filter-board',
        kind: 'reference',
        fromEid: 'eu:region:filter',
        toEid: 'eu:subject:board',
        label: '筛选条驱动四列看板卡片过滤',
        binding: { type: 'filter_target', field: 'tone' },
      },
      {
        id: 'edge:board-detail',
        kind: 'reference',
        fromEid: 'eu:subject:board',
        toEid: 'eu:region:detail',
        label: '点击排程卡打开详情与阶段推进',
        binding: { type: 'row_opens_drawer' },
      },
      {
        id: 'edge:board-count',
        kind: 'account',
        fromEid: 'eu:subject:board',
        toEid: 'eu:subject:metrics',
        label: '看板卡片总数核算',
        binding: { type: 'metric_accounts_records', metricId: 'b-total', formula: 'count' },
      },
      {
        id: 'edge:board-pending',
        kind: 'account',
        fromEid: 'eu:subject:board',
        toEid: 'eu:subject:metrics',
        label: '待核实卡片数核算',
        binding: { type: 'metric_accounts_records', metricId: 'b-pending', formula: 'pending_count' },
      },
    ],
    support: {
      header: {
        title: '研发排程流转看板',
        subtitle: '四列标准排程视图',
        status: { label: '迭代进行中', tone: 'verified' },
      },
      metrics: [
        { id: 'b-total', label: '卡片总数', value: 2, unit: '张' },
        { id: 'b-pending', label: '待核实', value: 1, unit: '张', tone: 'pending' },
      ],
      filters: {
        filterOptions: [
          { value: 'all', label: '全部' },
          { value: 'verified', label: '已核对', tone: 'verified' },
          { value: 'pending', label: '待核实', tone: 'pending' },
        ],
      },
      board: {
        searchFields: ['title', 'assignee', 'code'],
        filterField: 'tone',
        lockedField: 'locked',
        columns: [
          { id: 'todo', title: '待排期', tone: 'muted' },
          { id: 'doing', title: '开发中', tone: 'pending' },
          { id: 'review', title: '门禁复核', tone: 'pending' },
          { id: 'done', title: '已签收', tone: 'verified' },
        ],
        cards: [
          {
            id: 'TASK-1',
            columnId: 'doing',
            code: 'KW-101',
            title: '完成 EU 内核联合验收器',
            assignee: '内核组',
            tone: 'pending',
            priority: 'high',
          },
          {
            id: 'TASK-2',
            columnId: 'done',
            code: 'KW-100',
            title: '冻结 16 个 EU 3.0 基线原型',
            assignee: '架构组',
            tone: 'verified',
            locked: true,
          },
        ],
      },
      detail: {
        titleField: 'title',
        subtitleField: 'code',
        toneField: 'tone',
        metadataFields: [
          { key: 'code', label: '编号', mono: true },
          { key: 'assignee', label: '负责人' },
          { key: 'columnId', label: '当前阶段' },
        ],
        statusActions: [
          {
            id: 'advance',
            label: '推进至下一阶段',
            targetStatus: 'verified',
            targetTone: 'verified',
            targetColumnId: '__next__',
            variant: 'primary',
            blockedWhenLocked: true,
          },
        ],
      },
    },
  };
}

/* ============================================================================
 * 1. 16 枚标准原型池、Tone↔Epistemic 映射与零框架依赖红线
 * ========================================================================== */

describe('唯一 EU 3.0 装配内核：16 原型池、冻结皮肤与 Tone↔Epistemic 无损映射', () => {
  it('完整冻结 16 个标准 EU 原型、3 套官方皮肤与全局密度上限', () => {
    expect(EU_ARCHETYPE_IDS).toHaveLength(16);
    expect(KAIWU_FROZEN_SKINS).toEqual(['kaiwu-paper', 'linear-obsidian', 'daylight-ink']);
    expect(EU_BASELINE_LIMITS.maxTitleChars).toBe(36);
    expect(EU_BASELINE_LIMITS.maxTableColumns).toBe(6);
    expect(EU_BASELINE_LIMITS.maxBoardColumns).toBe(4);
    expect(EU_BASELINE_LIMITS.maxMetricItems).toBe(4);

    const specs = listEuArchetypeSpecs();
    expect(specs).toHaveLength(16);

    const validComponents = new Set<string>(['PageWork', ...EU3_BASELINE_ALL_COMPONENT_IDS]);
    for (const id of EU_ARCHETYPE_IDS) {
      expect(isEuArchetypeId(id)).toBe(true);
      const spec = getEuArchetypeSpec(id);
      expect(spec).toBe(EU_ARCHETYPE_CATALOG[id]);
      expect(validComponents.has(spec.componentName)).toBe(true);
      expect(isEu3MetaSlot(spec.metaSlot)).toBe(true);
      expect(isEu3Level(spec.defaultLevel)).toBe(true);
      expect(spec.displayName.trim().length).toBeGreaterThan(0);
      expect(RAW_EU_ID_NAME_PATTERN.test(spec.displayName)).toBe(false);
      expect(spec.rolePromise.trim().length).toBeGreaterThan(8);
      expect(spec.allowedFutureActions.length).toBeGreaterThan(0);
      expect(spec.falsifiers.length).toBeGreaterThan(0);
    }
  });

  it('EuAssemblyTone ↔ Eu3EpistemicStatus 无损映射与 5 视觉桶对齐', () => {
    expect(assemblyToneToEpistemic('verified')).toBe('verified');
    expect(assemblyToneToEpistemic('pending')).toBe('unknown');
    expect(assemblyToneToEpistemic('unknown')).toBe('unknown');
    expect(assemblyToneToEpistemic('muted')).toBe('not_evaluated');
    expect(assemblyToneToEpistemic('unevaluated')).toBe('not_evaluated');
    expect(assemblyToneToEpistemic('blocked')).toBe('infeasible');
    expect(assemblyToneToEpistemic('stale')).toBe('stale');

    expect(epistemicToAssemblyTone('verified')).toBe('verified');
    expect(epistemicToAssemblyTone('unknown')).toBe('pending');
    expect(epistemicToAssemblyTone('not_evaluated')).toBe('muted');
    expect(epistemicToAssemblyTone('conflict')).toBe('blocked');
    expect(epistemicToAssemblyTone('infeasible')).toBe('blocked');
    expect(epistemicToAssemblyTone('action_forbidden')).toBe('blocked');
    expect(epistemicToAssemblyTone('stale')).toBe('stale');

    expect(normalizeAssemblyTone('unknown')).toBe('pending');
    expect(normalizeAssemblyTone('unevaluated')).toBe('muted');
    expect(assemblyToneToVisualBucket('pending')).toBe('unknown');
    expect(assemblyToneToVisualBucket('muted')).toBe('unevaluated');
    expect(assemblyToneToVisualBucket('blocked')).toBe('blocked');
  });

  it('packages/core-contracts/src/eu3/** 严格零 React、零 DOM、零反向包依赖', () => {
    const files = fs.readdirSync(EU3_SRC_DIR).filter((f) => f.endsWith('.ts'));
    expect(files).toContain('archetypes.ts');
    expect(files).toContain('assembly-schema.ts');
    expect(files).toContain('joint-verifier.ts');
    expect(files).toContain('assembly-bridge.ts');

    for (const file of files) {
      const source = fs.readFileSync(path.join(EU3_SRC_DIR, file), 'utf8');
      const codeOnly = source
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ')
        .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, ' ');
      expect(source, `${file} 不得依赖 react`).not.toMatch(/from\s+['"]react(?:-dom)?['"]/);
      expect(source, `${file} 不得反向依赖 @kaiwu/*`).not.toMatch(/from\s+['"]@kaiwu\//);
      expect(codeOnly, `${file} 不得访问 DOM window/document`).not.toMatch(
        /\b(?:window|document|HTMLElement)\b/,
      );
    }
  });
});

/* ============================================================================
 * 2. 3 份 Golden .eu3.json 装配单全绿 + 合同桥接 100/100 + 真 SHA-256
 * ========================================================================== */

describe('3 份 Golden 装配单全链路验收、真 SHA-256 投影与 EUContractGraph 桥接', () => {
  const goldenFiles = [
    'supply-chain-ops.eu3.json',
    'ai-eval-console.eu3.json',
    'customer-success-hub.eu3.json',
  ];
  const standardKinds = new Set<string>(STANDARD_SEMANTIC_NODE_KINDS);

  it.each(goldenFiles)('Golden 装配单 %s 全绿过联合验收、原版 validateEu3Projection 与 100/100 语义契约桥接', (filename) => {
    const fullPath = path.join(GOLDEN_FIXTURES_DIR, filename);
    expect(fs.existsSync(fullPath)).toBe(true);
    const doc = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as EuAssemblyDocument;

    const { report, projection, contract } = compileAssemblyToContractAndProjection(doc, {
      strictVerify: true,
    });

    // 1. 联合验收全绿
    expect(report.ok, JSON.stringify(report.issues, null, 2)).toBe(true);
    expect(report.verdict).toBe('verified');
    expect(report.issues).toHaveLength(0);

    // 2. 标准 Eu3Projection（真 FIPS 180-4 SHA-256 + domainSource='eu3_assembly'）
    expect(projectAssemblyToEu3).toBe(compileAssemblyToEu3Projection);
    expect(projection.schemaVersion).toBe(EU3_PROJECTION_SCHEMA_VERSION);
    expect(projection.migrationGaps).toEqual([]);
    const validation = validateEu3Projection(projection);
    expect(validation.issues, filename).toEqual([]);
    expect(validation.ok).toBe(true);

    const summary = summarizeEu3EpistemicBucket(projection);
    expect(summary.totalUnits).toBe(doc.units.length);
    expect(summary.overallBucket).toBe('verified');

    for (const unit of projection.units) {
      expect(unit.domainSource).toBe('eu3_assembly');
      expect(unit.identity.chash).toMatch(/^sha256:[0-9a-f]{64}$/);
      // 与 validator.ts 的 computeEu3UnitChash 完全同值
      const recomputed = computeEu3UnitChash({
        eid: unit.identity.eid,
        displayName: unit.displayName,
        metaSlot: unit.metaSlot,
        level: unit.level,
        parentEid: unit.parentEid,
        childrenEids: unit.childrenEids,
        domainSource: unit.domainSource,
        domainTag: unit.domainTag,
        guardStatus: unit.guard.status,
        traits: unit.traits as Record<string, unknown>,
      });
      expect(unit.identity.chash).toBe(recomputed);
    }

    // 3. compileAssemblyToContractGraph 原版契约无缝接管
    expect(() => EUContractGraphSchema.parse(contract)).not.toThrow();
    expect(findEuLevelViolations(contract)).toEqual([]);
    expect(findRawEuDisplayNameViolations(contract)).toEqual([]);

    const rootNode = contract.nodes.find((n) => n.id === contract.rootId);
    expect(rootNode?.componentRef?.registryId).toBe(EU_ASSEMBLY_RENDERER_REGISTRY_ID);
    expect(rootNode?.componentRef?.paramOverrides.skin).toBe(doc.skin);
    expect(rootNode?.componentRef?.paramOverrides.theme).toBe(doc.theme);

    const seenSlots = new Set<string>();
    const unitArchetypeByEid = new Map(doc.units.map((u) => [u.eid, u.archetypeId]));
    for (const node of contract.nodes) {
      expect(node.childrenIds.length).toBeLessThanOrEqual(7);
      expect(standardKinds.has(node.nodeKind), `非法 nodeKind: ${node.nodeKind}`).toBe(true);
      // 严守 GN-02：非 null templateSlot 全局唯一
      if (node.templateSlot !== null) {
        expect(seenSlots.has(node.templateSlot), `重复 templateSlot: ${node.templateSlot}`).toBe(false);
        seenSlots.add(node.templateSlot);
      }
      // 严守 0 未注册 ruleId
      expect(node.assertions.some((a) => a.ruleId.startsWith('eu3.'))).toBe(false);
      // 严守 UI-04：条件态装饰原型（empty/toast）首屏不计入 rendered
      const arch = unitArchetypeByEid.get(node.id);
      if (arch === 'eu.decorator.empty' || arch === 'eu.decorator.toast') {
        expect(node.rendered, `${node.id} (${arch}) 应为 rendered=false`).toBe(false);
      }
    }

    // 严守 UI-03：仅真实交互边带单元素精确 replayPlan，非回放边归 SHARES_TOKEN
    const replayEdges = contract.edges.filter((e) => (e.replayPlan?.steps.length ?? 0) > 0);
    expect(replayEdges.length).toBeGreaterThanOrEqual(3);
    for (const edge of replayEdges) {
      for (const step of edge.replayPlan!.steps) {
        expect(step.selector).toContain('>> nth=');
      }
    }
    const nonReplayEdges = contract.edges.filter((e) => !e.replayPlan?.steps.length);
    for (const edge of nonReplayEdges) {
      expect(edge.edgeType, `${edge.edgeId} 非回放边应为 SHARES_TOKEN`).toBe('SHARES_TOKEN');
    }

    const health = auditContractSemantics(contract, { strict: true });
    expect(health.issues, `${filename} semantic health`).toEqual([]);
    expect(health.ok).toBe(true);
    expect(health.score).toBe(100);

    // 4. 桥接后的 EUContractGraph 再次走 projectContractToEu3 亦 100% 合法
    const contractProj = projectContractToEu3(contract);
    expect(validateEu3Projection(contractProj).ok).toBe(true);
  });

  it('合成表格型与看板型装配单通过联合验收、投影与 evaluateAccountFormula 5 类公式', () => {
    for (const doc of [createValidTableAssembly(), createValidBoardAssembly()]) {
      const report = verifyEuAssembly(doc);
      expect(report.ok, JSON.stringify(report.issues, null, 2)).toBe(true);
      const projA = compileAssemblyToEu3Projection(doc);
      const projB = compileAssemblyToEu3Projection(doc);
      expect(validateEu3Projection(projA).ok).toBe(true);
      expect(projA.units.map((u) => u.identity.chash)).toEqual(
        projB.units.map((u) => u.identity.chash),
      );
      expect(() => EUContractGraphSchema.parse(compileAssemblyToContractGraph(doc))).not.toThrow();
    }

    const rows = createValidTableAssembly().support.table!.rows;
    expect(evaluateAccountFormula(rows, 'count')).toBe(3);
    expect(
      evaluateAccountFormula(rows, 'count', { field: 'channel', matchValue: 'enterprise' }),
    ).toBe(2);
    expect(evaluateAccountFormula(rows, 'sum', { field: 'amountWan' })).toBe(420);
    expect(evaluateAccountFormula(rows, 'verified_ratio', { field: 'status' })).toBe(33);
    expect(evaluateAccountFormula(rows, 'pending_count', { field: 'status' })).toBe(1);
    expect(evaluateAccountFormula(rows, 'blocked_count', { field: 'status' })).toBe(1);
    // 兼容 EU 3.0 规范状态名 'unknown'
    expect(
      evaluateAccountFormula([{ status: 'unknown' }, { status: 'pending' }], 'pending_count'),
    ).toBe(2);
  });

  it('compileAssemblyToContractGraph 对宽扇出（>7 直接子节点）自动分桶严守 childrenIds.length <= 7', () => {
    const base = createValidBoardAssembly();
    // 给 eu:surface:shell 再挂 4 个 L2 section，使其直接子节点达到 9 个 (>7)
    const extraSections = [1, 2, 3, 4].map((idx) => ({
      eid: `eu:region:extra-sec-${idx}`,
      archetypeId: 'eu.region.section' as const,
      label: `扩展观测分区 ${idx}`,
      level: 'L2' as const,
      parentEid: 'eu:surface:shell',
      mutability: 'OPEN' as const,
    }));
    const wideDoc: EuAssemblyDocument = {
      ...base,
      units: [...base.units, ...extraSections],
    };

    expect(verifyEuAssembly(wideDoc).ok).toBe(true);
    const graph = compileAssemblyToContractGraph(wideDoc);
    expect(() => EUContractGraphSchema.parse(graph)).not.toThrow();
    expect(findEuLevelViolations(graph)).toEqual([]);
    for (const node of graph.nodes) {
      expect(node.childrenIds.length).toBeLessThanOrEqual(7);
    }
  });
});

/* ============================================================================
 * 3. 8 大类反例精准拦截（逐一断言 verdict + code + attribution）
 * ========================================================================== */

describe('EU 3.0 外部装配单的预检与诊断投影', () => {
  it.each([
    ['units', 'support_infeasible', { units: {} }],
    ['edges', 'H_bind', { edges: null }],
    ['units[0]', 'support_infeasible', { units: [null] }],
    ['edges[0]', 'H_bind', { edges: [null] }],
    ['units[0]', 'support_infeasible', { units: [{ eid: 123 }] }],
  ] as const)('错型 %s 返回路径、修复建议且可投影', (path, attribution, patch) => {
    const doc = { ...createValidTableAssembly(), ...patch } as unknown as EuAssemblyDocument;
    const report = verifyEuAssembly(doc);
    expect(report.ok).toBe(false);
    expect(report.issues).toContainEqual(expect.objectContaining({
      attribution, message: expect.stringContaining(path), suggestion: expect.any(String),
    }));
    expect(() => validateEu3Projection(projectAssemblyToEu3(doc))).not.toThrow();
  });

  it('空元素保留原始计数与位置，修复后通过，不改写原单', () => {
    const valid = createValidTableAssembly();
    const doc = { ...valid, units: [...valid.units, null], edges: [...valid.edges, null] } as unknown as EuAssemblyDocument;
    const report = verifyEuAssembly(doc);
    expect(report.stats).toMatchObject({ totalUnits: doc.units.length, totalEdges: doc.edges.length, errorCount: 2 });
    expect(report.issues[0]!.message).toContain(`units[${valid.units.length}]`);
    expect(report.issues[1]!.message).toContain(`edges[${valid.edges.length}]`);
    const projection = projectAssemblyToEu3(doc);
    expect(projection.units[0]!.guard.status).not.toBe('verified');
    expect(validateEu3Projection(projection).ok).toBe(true);
    expect(doc.units.at(-1)).toBeNull();
    expect(doc.edges.at(-1)).toBeNull();
    expect(verifyEuAssembly(valid).ok).toBe(true);
  });

  it.each([{ mutability: 'OPEN' }, { mutability: 'SLOT_ONLY' }, { lockRationale: 123 }])(
    '骨架锁区不得失效 %j', (patch) => {
      const valid = createValidTableAssembly();
      const doc = {
        ...valid, units: valid.units.map(u => u.archetypeId === 'eu.surface.shell' ? { ...u, ...patch } : u),
      } as EuAssemblyDocument;
      expect(verifyEuAssembly(doc).issues).toContainEqual(expect.objectContaining({
        code: 'LOCKED_WRITE_FORBIDDEN', attribution: 'action_forbidden', nodeEid: 'eu:surface:shell',
      }));
      const projection = projectAssemblyToEu3(doc);
      expect(validateEu3Projection(projection).ok).toBe(true);
      if ('lockRationale' in patch) expect(projection.migrationGaps).toContainEqual(expect.objectContaining({
        eid: 'eu:surface:shell', field: 'lockGuard.rationale',
      }));
    },
  );

  it.each([
    ['header_opens_modal', { fromEid: 'eu:work:revenue' }],
    ['row_opens_drawer', { fromEid: 'eu:region:header' }],
    ['tab_filter', { fromEid: 'eu:region:filter' }],
    ['filter_target', { fromEid: 'eu:work:revenue' }],
    ['modal_appends_record', { fromEid: 'eu:work:revenue' }],
    ['lock_protects_record', { toEid: 'eu:region:header' }],
    ['metric_accounts_records', { kind: 'reference' }],
  ] as const)('有端点但绑定错误 %s', (type, patch) => {
    const doc = createValidTableAssembly();
    const target = doc.edges.find(e => e.binding?.type === type)!;
    const edges = doc.edges.map(e => e === target ? { ...e, ...patch } : e);
    expect(verifyEuAssembly({ ...doc, edges }).issues).toContainEqual(expect.objectContaining({
      code: 'DANGLING_BINDING', attribution: 'H_bind', edgeId: target.id,
    }));
  });

  it('同级另一个父节点与原 parentEid 冲突，显式重复原父子关系合法', () => {
    const doc = createValidTableAssembly();
    const table = doc.units.find(u => u.archetypeId === 'eu.subject.table')!;
    const other = doc.units.find(u => u.level === 'L2' && u.eid !== table.parentEid)!;
    const edge = { id: 'extra', kind: 'compose' as const, label: '表格归属', fromEid: other.eid, toEid: table.eid };
    expect(verifyEuAssembly({ ...doc, edges: [...doc.edges, edge] }).issues).toContainEqual(expect.objectContaining({
      attribution: 'H_cut', nodeEid: table.eid, edgeId: edge.id,
    }));
    expect(verifyEuAssembly({ ...doc, edges: [...doc.edges, { ...edge, fromEid: table.parentEid! }] }).ok).toBe(true);
  });

  it('表格绑定已存在但类型错误的 supportKey', () => {
    const doc = createValidTableAssembly();
    const units = doc.units.map(u => u.archetypeId === 'eu.subject.table' ? { ...u, supportKey: 'header' as const } : u);
    expect(verifyEuAssembly({ ...doc, units }).issues).toContainEqual(expect.objectContaining({
      attribution: 'H_bind', nodeEid: 'eu:subject:table', suggestion: expect.stringContaining('table'),
    }));
  });

  it('锁定边字段拼错不能使封账记录转为可写，无锁标记的空表仍允许装配', () => {
    const doc = createValidTableAssembly();
    const edges = doc.edges.map(e => e.binding?.type === 'lock_protects_record'
      ? { ...e, binding: { ...e.binding, field: 'loced' } } : e);
    expect(verifyEuAssembly({ ...doc, edges }).issues).toContainEqual(expect.objectContaining({
      attribution: 'action_forbidden', nodeEid: 'eu:subject:table', edgeId: 'edge:constrain:lock-record',
    }));
    const support = { ...doc.support, table: { ...doc.support.table!, rows: [] } };
    expect(verifyEuAssembly({ ...doc, support }).ok).toBe(true);
  });

  it('看板移动只接受已声明列或 __next__，允许使用目标列名作为状态文案', () => {
    const doc = createValidBoardAssembly();
    const run = (targetColumnId: string) => {
      const detail = doc.support.detail!;
      const statusActions = [{ ...detail.statusActions[0]!, targetStatus: '', targetColumnId }];
      return verifyEuAssembly({ ...doc, support: { ...doc.support, detail: { ...detail, statusActions } } });
    };
    expect(run('__next__').ok).toBe(true);
    expect(run('done').ok).toBe(true);
    expect(run('missing').issues).toContainEqual(expect.objectContaining({
      attribution: 'H_bind', message: expect.stringContaining('statusActions[0].targetColumnId'),
    }));
  });

  it('错型 JSON 对象自带 toString 键仍能返回诊断', () => {
    const valid = createValidTableAssembly();
    const malformed = { toString: '示例' };
    const doc = { ...valid, skin: malformed, edges: [{ ...valid.edges[0], fromEid: malformed }] } as unknown as EuAssemblyDocument;
    expect(verifyEuAssembly(doc).ok).toBe(false);
    expect(() => validateEu3Projection(projectAssemblyToEu3(doc))).not.toThrow();
  });

  it.each([
    ['filters.filterOptions[0]', { filters: { filterOptions: [null] } }],
    ['detail.statusActions[0]', { detail: { statusActions: [null] } }],
    ['detail.metadataFields[0]', { detail: { metadataFields: [null] } }],
    ['header.breadcrumbs[0]', { header: { breadcrumbs: [null] } }],
    ['nav.groups[0]', { nav: { groups: [null] } }],
    ['emptyState.description', { emptyState: { description: null } }],
    ['createModal.fields[0].options[0]', { createModal: { fields: [{ kind: 'select', key: 'x', label: '选项', options: [null] }] } }],
  ] as const)('支撑错误定位到 support.%s', (path, patch) => {
    const doc = createValidTableAssembly();
    const support = { ...doc.support };
    for (const [key, value] of Object.entries(patch)) Object.assign(support[key as keyof typeof support]!, value);
    expect(verifyEuAssembly({ ...doc, support }).issues).toContainEqual(expect.objectContaining({
      attribution: 'support_infeasible', message: expect.stringContaining('support.' + path),
    }));
  });

  it('阻止支撑中插入样式配置，保留记录中的业务字段与原文', () => {
    const doc = createValidTableAssembly();
    const header = { ...doc.support.header, subtitle: '封样编号 #123456' };
    const table = { ...doc.support.table!, rows: [{ id: 'P01', color: '#ABCDEF', style: '短袖' }] };
    const support = { ...doc.support, header, table };
    expect(verifyEuAssembly({ ...doc, support }).ok).toBe(true);
    const styled = { ...support, header: { ...header, style: { color: '#123456' } } };
    expect(verifyEuAssembly({ ...doc, support: styled }).issues).toContainEqual(expect.objectContaining({
      attribution: 'update_pollution', message: expect.stringContaining('support.header.style'),
    }));
  });
});

describe('EU 3.0 联合验收 8 大核心反例精准拦截与归因', () => {
  it('反例 1 · UNKNOWN_ARCHETYPE：私造未登记原型 → action_forbidden + H_cut', () => {
    const doc = createValidTableAssembly();
    const mutated: EuAssemblyDocument = {
      ...doc,
      units: [
        ...doc.units,
        {
          eid: 'eu:subject:rogue-3d',
          archetypeId: 'eu.subject.rogue_canvas' as never,
          label: '私造自由画布',
          level: 'L3',
          parentEid: 'eu:region:ledger-section',
          mutability: 'OPEN',
        },
      ],
    };

    const report = verifyEuAssembly(mutated);
    expect(report.ok).toBe(false);
    expect(report.verdict).toBe('action_forbidden');
    expect(report.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'UNKNOWN_ARCHETYPE',
          epistemicStatus: 'action_forbidden',
          attribution: 'H_cut',
          nodeEid: 'eu:subject:rogue-3d',
        }),
      ]),
    );
  });

  it('反例 2 · LEVEL_CONTINUITY_VIOLATION & COMPOSE_CYCLE & RAW_EU_LABEL', () => {
    const doc = createValidTableAssembly();

    const jumpLevel: EuAssemblyDocument = {
      ...doc,
      units: doc.units.map((u) => (u.eid === 'eu:region:filter' ? { ...u, level: 'L4' } : u)),
    };
    const rJump = verifyEuAssembly(jumpLevel);
    expect(rJump.ok).toBe(false);
    expect(rJump.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'LEVEL_CONTINUITY_VIOLATION',
          attribution: 'H_cut',
          nodeEid: 'eu:region:filter',
        }),
      ]),
    );

    const parentCycle: EuAssemblyDocument = {
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:ledger-section' ? { ...u, parentEid: 'eu:subject:table' } : u,
      ),
    };
    expect(verifyEuAssembly(parentCycle).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'COMPOSE_CYCLE', attribution: 'H_cut' }),
      ]),
    );

    const rawLabelDoc: EuAssemblyDocument = {
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:filter' ? { ...u, label: 'eu_L2_raw_filter' } : u,
      ),
    };
    expect(verifyEuAssembly(rawLabelDoc).issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'RAW_EU_LABEL',
          attribution: 'support_infeasible',
          nodeEid: 'eu:region:filter',
        }),
      ]),
    );
  });

  it('反例 3 · INFEASIBLE_SUPPORT：标题超 36 字 / 表格超 6 列 / 指标超 4 张 / 看板超 4 列 / 缺必填项 → infeasible + support_infeasible', () => {
    const doc = createValidTableAssembly();

    const rTitle = verifyEuAssembly({
      ...doc,
      support: {
        ...doc.support,
        header: {
          ...doc.support.header,
          title: '这是一个故意超过三十六个汉字长度上限用于撑爆页头单行排版的超长业务标题测试文案',
        },
      },
    });
    expect(rTitle.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INFEASIBLE_SUPPORT',
          attribution: 'support_infeasible',
          nodeEid: 'eu:region:header',
        }),
      ]),
    );

    const rTable = verifyEuAssembly({
      ...doc,
      support: {
        ...doc.support,
        table: {
          ...doc.support.table!,
          columns: [
            ...doc.support.table!.columns,
            { key: 'owner', header: '负责人' },
            { key: 'extraCol', header: '第七越界列' },
          ],
        },
      },
    });
    expect(rTable.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INFEASIBLE_SUPPORT',
          attribution: 'support_infeasible',
          nodeEid: 'eu:subject:table',
        }),
      ]),
    );

    const rMetric = verifyEuAssembly({
      ...doc,
      support: {
        ...doc.support,
        metrics: [
          ...doc.support.metrics,
          { id: 'm-overflow', label: '第五超载指标', value: 99 },
        ],
      },
    });
    expect(rMetric.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INFEASIBLE_SUPPORT',
          attribution: 'support_infeasible',
          nodeEid: 'eu:subject:metrics',
        }),
      ]),
    );

    const boardDoc = createValidBoardAssembly();
    const rBoard = verifyEuAssembly({
      ...boardDoc,
      support: {
        ...boardDoc.support,
        board: {
          ...boardDoc.support.board!,
          columns: [
            ...boardDoc.support.board!.columns,
            { id: 'archived', title: '第五超界列' },
          ],
        },
      },
    });
    expect(rBoard.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'INFEASIBLE_SUPPORT',
          attribution: 'support_infeasible',
          nodeEid: 'eu:subject:board',
        }),
      ]),
    );
  });

  it('反例 4 · LOCKED_WRITE_FORBIDDEN：无审批通道直写 LOCKED / 绕过锁区 / 缺 lockRationale / approvalChannel 放行', () => {
    const doc = createValidTableAssembly();

    const lockedTableWrite: EuAssemblyDocument = {
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:subject:table'
          ? { ...u, mutability: 'LOCKED', lockRationale: '已归档只读财务台账，禁止直接写入' }
          : u,
      ),
    };
    const rWrite = verifyEuAssembly(lockedTableWrite);
    expect(rWrite.ok).toBe(false);
    expect(rWrite.verdict).toBe('action_forbidden');
    expect(rWrite.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'LOCKED_WRITE_FORBIDDEN',
          epistemicStatus: 'action_forbidden',
          attribution: 'action_forbidden',
          nodeEid: 'eu:subject:table',
        }),
      ]),
    );

    const bypassDetail = verifyEuAssembly({
      ...doc,
      support: {
        ...doc.support,
        detail: {
          ...doc.support.detail!,
          statusActions: [
            {
              id: 'force-override',
              label: '强行改写锁定合同',
              targetStatus: 'pending',
              blockedWhenLocked: false,
            },
          ],
        },
      },
    });
    expect(bypassDetail.verdict).toBe('action_forbidden');

    const missingRationale = verifyEuAssembly({
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:decorator:badge' ? { ...u, lockRationale: '' } : u,
      ),
    });
    expect(missingRationale.ok).toBe(false);
    expect(missingRationale.verdict).toBe('unknown');

    const approvedWrite: EuAssemblyDocument = {
      ...lockedTableWrite,
      edges: lockedTableWrite.edges.map((e) =>
        e.id === 'edge:ref:modal-append-table' || e.id === 'edge:ref:table-detail'
          ? { ...e, binding: { ...e.binding!, approvalChannel: 'finance-dual-signoff' } }
          : e,
      ),
    };
    expect(verifyEuAssembly(approvedWrite).ok).toBe(true);
  });

  it('反例 5 · DANGLING_BINDING：悬空边端点 / 悬空 supportKey / 悬空 metricId → conflict + H_bind', () => {
    const doc = createValidTableAssembly();

    const rEdge = verifyEuAssembly({
      ...doc,
      edges: [
        ...doc.edges,
        {
          id: 'edge:ref:ghost',
          kind: 'reference',
          fromEid: 'eu:region:filter',
          toEid: 'eu:subject:non-existent',
          label: '指向幽灵节点',
        },
      ],
    });
    expect(rEdge.verdict).toBe('conflict');
    expect(rEdge.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'DANGLING_BINDING',
          attribution: 'H_bind',
          edgeId: 'edge:ref:ghost',
        }),
      ]),
    );

    const rSup = verifyEuAssembly({
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:ledger-section'
          ? { ...u, supportKey: 'ghost_support' as never }
          : u,
      ),
    });
    expect(rSup.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'DANGLING_BINDING',
          attribution: 'H_bind',
          nodeEid: 'eu:region:ledger-section',
        }),
      ]),
    );

    const rMetricId = verifyEuAssembly({
      ...doc,
      edges: doc.edges.map((e) =>
        e.id === 'edge:account:count'
          ? {
              ...e,
              binding: { type: 'metric_accounts_records', metricId: 'm-ghost', formula: 'count' },
            }
          : e,
      ),
    });
    expect(rMetricId.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'DANGLING_BINDING',
          attribution: 'H_bind',
          edgeId: 'edge:account:count',
        }),
      ]),
    );
  });

  it('反例 6 · ACCOUNT_DOUBLE_COUNT：同源向同指标重复计账与 account 闭环 → conflict + H_bind', () => {
    const doc = createValidTableAssembly();

    const rDup = verifyEuAssembly({
      ...doc,
      edges: [
        ...doc.edges,
        {
          id: 'edge:account:sum-dup',
          kind: 'account',
          fromEid: 'eu:subject:table',
          toEid: 'eu:subject:metrics',
          label: '重复统计同一总额指标',
          binding: {
            type: 'metric_accounts_records',
            metricId: 'm-amount',
            formula: 'sum',
            field: 'amountWan',
          },
        },
      ],
    });
    expect(rDup.verdict).toBe('conflict');
    expect(rDup.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'ACCOUNT_DOUBLE_COUNT',
          attribution: 'H_bind',
          edgeId: 'edge:account:sum-dup',
        }),
      ]),
    );

    const rCycle = verifyEuAssembly({
      ...doc,
      edges: [
        ...doc.edges,
        {
          id: 'edge:account:reverse-loop',
          kind: 'account',
          fromEid: 'eu:subject:metrics',
          toEid: 'eu:subject:table',
          label: '反向核算形成闭环',
        },
      ],
    });
    expect(rCycle.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'ACCOUNT_DOUBLE_COUNT', attribution: 'H_bind' }),
      ]),
    );
  });

  it('反例 7 · UPDATE_POLLUTION：config 污染 / unit 顶层污染 / 硬编码色值 → action_forbidden + update_pollution', () => {
    const doc = createValidTableAssembly();

    const rCfg = verifyEuAssembly({
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:header'
          ? {
              ...u,
              config: {
                ...u.config,
                customCss: 'padding: 40px;',
                hexColor: '#FF0066',
                fontSize: 28,
              },
            }
          : u,
      ),
    });
    expect(rCfg.verdict).toBe('action_forbidden');
    expect(
      rCfg.issues.filter(
        (i) => i.code === 'UPDATE_POLLUTION' && i.attribution === 'update_pollution',
      ).length,
    ).toBe(3);

    const rColor = verifyEuAssembly({
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:ledger-section'
          ? { ...u, config: { title: '合同区 #ff3300' } }
          : u,
      ),
    });
    expect(rColor.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'UPDATE_POLLUTION',
          attribution: 'update_pollution',
          nodeEid: 'eu:region:ledger-section',
        }),
      ]),
    );
  });

  it('反例 8 · JOINT_LAYOUT_INFEASIBLE：双主视图超载 / 缺根骨架 / 缺交互闭环 → infeasible + joint_infeasible', () => {
    const tableDoc = createValidTableAssembly();
    const boardSupport = createValidBoardAssembly().support.board!;

    const rOverload = verifyEuAssembly({
      ...tableDoc,
      units: [
        ...tableDoc.units,
        {
          eid: 'eu:subject:extra-board',
          archetypeId: 'eu.subject.board',
          label: '并发排程看板',
          level: 'L3',
          parentEid: 'eu:region:ledger-section',
          mutability: 'OPEN',
          supportKey: 'board',
        },
      ],
      support: { ...tableDoc.support, board: boardSupport },
    });
    expect(rOverload.verdict).toBe('infeasible');
    expect(rOverload.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'JOINT_LAYOUT_INFEASIBLE',
          attribution: 'joint_infeasible',
        }),
      ]),
    );

    const rOrphanFilter = verifyEuAssembly({
      ...tableDoc,
      edges: tableDoc.edges.filter((e) => e.binding?.type !== 'filter_target'),
    });
    expect(rOrphanFilter.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'JOINT_LAYOUT_INFEASIBLE',
          attribution: 'joint_infeasible',
          nodeEid: 'eu:region:filter',
        }),
      ]),
    );
  });

  it('数值字段可以约束整件数量，但拒绝没有任何可填整数的范围', () => {
    const doc = createValidTableAssembly();
    const modal = doc.support.createModal!;
    const check = (min: number, max: number, integer: boolean) => verifyEuAssembly({
      ...doc,
      support: { ...doc.support, createModal: {
        ...modal, fields: [{ key: 'quantity', label: '数量', kind: 'number', min, max, integer }],
      } },
    });
    expect(check(1, 5, true).ok).toBe(true);
    expect(check(0.1, 0.3, false).ok).toBe(true);
    expect(check(0.1, 0.3, true).ok).toBe(false);
    expect(check(3, 1, false).ok).toBe(false);
  });

  it('违规装配单投影安全不崩溃，并将节点与根守卫态降级至 blocked 视觉桶', () => {
    const doc = createValidTableAssembly();
    const badDoc: EuAssemblyDocument = {
      ...doc,
      units: doc.units.map((u) =>
        u.eid === 'eu:region:header'
          ? { ...u, config: { customCss: 'color: red;' } }
          : u,
      ),
    };

    const proj = compileAssemblyToEu3Projection(badDoc);
    const rootUnit = proj.units.find((u) => u.identity.eid === proj.rootEid);
    const headerUnit = proj.units.find((u) => u.identity.eid === 'eu:region:header');
    expect(rootUnit?.guard.status).toBe('action_forbidden');
    expect(toEu3VisualBucket(rootUnit!.guard.status)).toBe('blocked');
    expect(headerUnit?.guard.status).toBe('action_forbidden');
    expect(headerUnit?.guard.reason).toContain('UPDATE_POLLUTION');
  });
});
