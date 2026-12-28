import { createElement } from 'react';
import type { ParamValue } from '@kaiwu/core-contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RightInspector } from '../src/components/RightInspector.js';
import { FLAGSHIP_PRO_WORKBENCH as contract } from '../src/fixtures/seed-projects.js';
import { findSeedComponent } from '../src/fixtures/seed-registry.js';
import { DEFAULT_BLOCKED_PERMISSIONS } from '../src/lib/api-client.js';
import { buildWebDraftPatch, PendingChangeset as queue, webParamsForHistory } from '../src/lib/pending-changeset.js';

const [a, b] = contract.nodes.filter((node) => node.mutable === 'OPEN' && node.componentRef);
const edit = (targetId: string) => ({ targetId, source: 'web' as const, summary: '调整参数' });

describe('工作台分节点保存', () => {
  it('审阅后一次写入全部目标，保留既有字段，锁定或缺失时拒绝整次提交', () => {
    const drafts: Record<string, Record<string, ParamValue>> = {
      [a!.id]: { elevation: 2 }, [b!.id]: { compact: true },
    };
    const patch = buildWebDraftPatch(contract, drafts, [a!.id, b!.id, a!.id])!;
    expect(patch.expectedBaseRevision).toBe(contract.revision);
    expect(patch.writeSet).toEqual([a!.id, b!.id]);
    expect(patch.impactRefs).toEqual(patch.writeSet);
    expect(patch.nodePatches).toMatchObject([a!, b!].map((node) => ({
      op: 'update', nodeId: node.id, partial: { componentRef: {
        ...node.componentRef, paramOverrides: { ...node.componentRef!.paramOverrides, ...drafts[node.id] },
      } },
    })));
    const locked = contract.nodes.find((node) => node.componentRef && node.mutable === 'LOCKED')!;
    expect(buildWebDraftPatch(contract, { ...drafts, [locked.id]: { compact: true } },
      [a!.id, locked.id])).toBeNull();
    expect(buildWebDraftPatch(contract, drafts, [a!.id, 'missing'])).toBeNull();
    expect(buildWebDraftPatch(contract, {}, [a!.id])).toBeNull();
    expect(buildWebDraftPatch(contract, drafts, [b!.id])?.writeSet).toEqual([b!.id]);
  });

  it('保留节点可完整撤销和重做预设，无关参数保持不变', () => {
    const before = { elevation: 2, compact: true };
    const after = { elevation: 1, compact: false, damping: 32 };
    const state = queue.enqueue(queue.create(), {
      ...edit(a!.id), field: 'physicsPreset', payload: { before, after },
    });
    const entry = state.entries[0]!;
    expect(webParamsForHistory(entry, after, 'before')).toEqual(before);
    expect(webParamsForHistory(entry, before, 'after')).toEqual(after);
    const slider = { ...entry, field: 'param:elevation', before: 1, after: 2 };
    expect(webParamsForHistory(slider, before, 'before')).toEqual({ elevation: 1, compact: true });
  });

  it('成功只清除保存节点的网页草稿，保留其他节点和镜头，撤销仍按原顺序', () => {
    let state = queue.create('r1');
    state = queue.enqueue(state, { ...edit(b!.id), source: 'graphic' });
    state = queue.enqueue(state, edit(a!.id));
    state = queue.enqueue(state, edit(b!.id));
    state = queue.enqueue(state, edit(b!.id));
    const pending = queue.undo(state);
    const saved = queue.clear(pending, 'r2', [b!.id]);
    expect(saved.baseRev).toBe('r2');
    expect(saved.entries).toEqual(pending.entries.slice(0, 2));
    expect(saved.undone).toEqual([]);
    expect(queue.undo(saved).entries).toEqual(pending.entries.slice(0, 1));
    expect(queue.clear(saved, 'r3')).toEqual(queue.create('r3'));
  });

  it('保存期间不允许继续调参或重复写入，失败恢复后原值仍可重试', () => {
    const noop = () => {};
    const render = (isPatching: boolean) => renderToStaticMarkup(createElement(RightInspector, {
      contract, selectedNode: a!, activeManifest: findSeedComponent(a!.componentRef!.registryId)!,
      mode: 'projects', activeTab: 'params', currentParams: { elevation: 2 }, hasUnsavedChanges: true,
      isPatching, lastLedger: null, latestWitness: null, witnessVerifiedOffline: false,
      selectedPolicyId: 'standard_v36', trustRootKeyId: null, projectFormat: 'v36-dual',
      engineering: 'UNKNOWN', visual: 'PENDING', permissions: DEFAULT_BLOCKED_PERMISSIONS,
      tier0Feedback: null, isVerifying: false, isSubmittingVisualReview: false,
      isManagingAssumptions: false, exportResult: null, isExporting: false,
      onTabChange: noop, onParamChange: noop, onApplyPhysicsPreset: noop, onCommitPatch: noop,
      onRunVerify: noop, onSubmitVisualReview: noop, onManageAssumption: noop, onRunExport: noop,
    }));
    const controls = (busy: boolean) => render(busy).split('物理手感预设')[1]!
      .match(/<(?:input|button)\b[^>]*>/g)!;
    expect(controls(true).length).toBeGreaterThan(4);
    expect(controls(true).every((tag) => tag.includes('disabled'))).toBe(true);
    expect(controls(false).some((tag) => tag.includes('disabled'))).toBe(false);
    expect(controls(false).join('')).toMatch(/id="param-elevation"[^>]*value="2"/);
  });
});
