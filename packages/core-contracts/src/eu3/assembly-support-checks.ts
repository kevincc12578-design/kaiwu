import { EU_ASSEMBLY_SUPPORT_KEYS, isEuAccountFormula, isEuAssemblyTone, type EuAssemblySupportData, type EuAssemblySupportKey } from './assembly-schema.js';
import { isNonEmptyString, isPlainObject } from './internal.js';

type SupportProblem = (path: string, expected: string) => void;
type Item = Record<string, unknown>;

/** 检查视图直接消费的嵌套数据。容量、引用及锁区等跨单元规则仍由联合验收器裁决。 */
export function checkSupportShapes(
  support: EuAssemblySupportData,
  invalid: SupportProblem,
  forbiddenStyle: (path: string) => void,
  styleKey: RegExp,
): void {
  function fields(value: unknown, path: string, required: string[], optional: string[] = []): value is Item {
    if (!isPlainObject(value)) {
      invalid(path, '对象');
      return false;
    }
    for (const key of Object.keys(value)) {
      if (styleKey.test(key)) forbiddenStyle(`${path}.${key}`);
    }
    for (const key of required) {
      if (!isNonEmptyString(value[key])) invalid(`${path}.${key}`, '非空字符串');
    }
    for (const key of optional) {
      if (value[key] !== undefined && typeof value[key] !== 'string') invalid(`${path}.${key}`, '字符串');
    }
    if (value.tone !== undefined && !isEuAssemblyTone(value.tone)) invalid(`${path}.tone`, '标准证据状态');
    return true;
  }

  function list(value: unknown, path: string, required: string[], visit?: (item: Item, at: string) => void) {
    if (!Array.isArray(value)) {
      invalid(path, '数组');
      return;
    }
    value.forEach((item, i) => {
      const at = `${path}[${i}]`;
      if (fields(item, at, required)) visit?.(item, at);
    });
  }

  function options(value: unknown, path: string) {
    list(value, path, ['label'], (item, at) => {
      if (typeof item.value !== 'string') invalid(`${at}.value`, '字符串');
    });
  }

  // 记录与默认记录值属于业务数据。字段名可为 color、style 等，也可保存色号原文。
  function record(value: unknown, path: string) {
    if (!isPlainObject(value)) {
      invalid(path, '记录对象');
      return;
    }
    for (const [key, raw] of Object.entries(value)) {
      if (raw == null || typeof raw === 'string' || typeof raw === 'boolean' || typeof raw === 'number') continue;
      if (Array.isArray(raw) && raw.every(v => typeof v === 'string')) continue;
      invalid(`${path}.${key}`, '文本、数字、布尔值、字符串数组或 null');
    }
  }

  const descriptions: Partial<Record<EuAssemblySupportKey, string[]>> = {
    header: ['subtitle', 'primaryActionLabel', 'secondaryActionLabel'],
    filters: ['searchPlaceholder', 'defaultFilter', 'allFilterValue', 'defaultSort', 'countUnit'],
    table: ['caption', 'lockedField', 'toneField'],
    board: ['emptyColumnText', 'lockedField', 'statusField'],
    detail: ['subtitleField', 'statusField', 'toneField'],
    createModal: ['description', 'cancelLabel', 'idPrefix'],
    emptyState: ['actionLabel'],
  };
  for (const key of EU_ASSEMBLY_SUPPORT_KEYS) {
    if (key === 'metrics' || support[key] === undefined) continue;
    const required = key === 'emptyState' ? ['title', 'description'] : [];
    fields(support[key], `support.${key}`, required, descriptions[key]);
  }

  const { header, filters, nav, tabs, metrics, detail, createModal, table, board } = support;
  if (header?.breadcrumbs !== undefined) list(header.breadcrumbs, 'support.header.breadcrumbs', ['id', 'label']);
  if (header?.status !== undefined) fields(header.status, 'support.header.status', ['label']);
  if (nav) list(nav.groups, 'support.nav.groups', ['id', 'label'], (group, path) => {
    list(group.items, `${path}.items`, ['id', 'label']);
  });
  if (Array.isArray(filters?.filterOptions)) options(filters.filterOptions, 'support.filters.filterOptions');
  if (filters?.sortOptions !== undefined) options(filters.sortOptions, 'support.filters.sortOptions');
  if (Array.isArray(tabs?.options)) options(tabs.options, 'support.tabs.options');
  if (Array.isArray(metrics)) list(metrics, 'support.metrics', [], (metric, path) => {
    if (metric.formula !== undefined && !isEuAccountFormula(metric.formula)) invalid(`${path}.formula`, '标准指标公式');
  });
  if (detail?.lockNotice !== undefined) fields(detail.lockNotice, 'support.detail.lockNotice', ['rationale'], ['title', 'recordLockedField']);
  if (Array.isArray(detail?.metadataFields)) list(detail.metadataFields, 'support.detail.metadataFields', ['key', 'label']);
  if (Array.isArray(detail?.statusActions)) {
    list(detail.statusActions, 'support.detail.statusActions', ['id', 'label'], (action, path) => {
      // 看板推进时允许空字符串，状态文案由目标列标题提供。
      if (typeof action.targetStatus !== 'string') invalid(`${path}.targetStatus`, '字符串');
      if (action.targetTone !== undefined && !isEuAssemblyTone(action.targetTone)) invalid(`${path}.targetTone`, '标准证据状态');
      if (action.blockedWhenLocked !== undefined && typeof action.blockedWhenLocked !== 'boolean') invalid(`${path}.blockedWhenLocked`, '布尔值');
    });
  }
  if (Array.isArray(createModal?.fields)) list(createModal.fields, 'support.createModal.fields', [], (field, path) => {
    if (typeof field.kind !== 'string' || !['text', 'number', 'search', 'textarea', 'select', 'switch'].includes(field.kind)) {
      invalid(`${path}.kind`, 'text、number、search、textarea、select 或 switch');
    }
    if (field.options !== undefined) options(field.options, `${path}.options`);
    if (field.kind === 'number') {
      for (const key of ['min', 'max'] as const) {
        if (field[key] !== undefined && !Number.isFinite(field[key])) invalid(`${path}.${key}`, '有限数字');
      }
      if (field.integer !== undefined && typeof field.integer !== 'boolean') invalid(`${path}.integer`, '布尔值');
      if (typeof field.min === 'number' && typeof field.max === 'number' &&
          (field.integer ? Math.ceil(field.min) > Math.floor(field.max) : field.min > field.max)) {
        invalid(path, '至少包含一个可填值的数值范围');
      }
    }
  });
  if (createModal?.defaultRecordValues !== undefined) record(createModal.defaultRecordValues, 'support.createModal.defaultRecordValues');
  for (const key of ['table', 'board'] as const) {
    const source = support[key];
    if (Array.isArray(source?.searchFields)) source.searchFields.forEach((name, i) => {
      if (!isNonEmptyString(name)) invalid(`support.${key}.searchFields[${i}]`, '非空字段名');
    });
    if (Array.isArray(source?.columns)) list(source.columns, `support.${key}.columns`, []);
  }
  if (Array.isArray(table?.rows)) table.rows.forEach((row, i) => record(row, `support.table.rows[${i}]`));
  if (Array.isArray(board?.cards)) board.cards.forEach((card, i) => {
    const path = `support.board.cards[${i}]`;
    record(card, path);
    if (card?.tags !== undefined && !Array.isArray(card.tags)) invalid(`${path}.tags`, '字符串数组');
  });
}
