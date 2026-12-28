import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/App.js';
import type { ShellHostContextValue, ShellLens } from '../src/lib/pending-changeset.js';
import * as queues from '../src/lib/pending-changeset.js';

// Probe the real Workbench provider without opening a browser or using a project store.
const probe = vi.hoisted(() => ({
  lens: 'web' as ShellLens,
  host: null as ShellHostContextValue | null,
  graphicBadge: 0,
}));
vi.mock('../src/lib/project-route.js', () => ({
  readWorkbenchRoute: () => ({
    studioEntry: probe.lens === 'graphic' ? 'poster-test' : null,
    editorialEntry: null, projectEntry: null,
  }),
}));
vi.mock('../src/components/TopBar.js', async () => {
  const { useOptionalShellHost } = await import('../src/lib/pending-changeset.js');
  return {
    TopBar({ pendingCount }: { pendingCount: number }) {
      probe.host = useOptionalShellHost();
      probe.graphicBadge = pendingCount;
      return null;
    },
  };
});

function renderLens(lens: 'graphic' | 'web') {
  probe.lens = lens;
  const realHook = queues.usePendingChangeset;
  const spy = vi.spyOn(queues, 'usePendingChangeset').mockImplementation((base, options) => {
    const queue = realHook(base, options);
    // Web history has parameter undo handlers. Seed a pending edit before the poster opens.
    if (!options?.onUndo) return queue;
    const state = queues.enqueue(queue.state, { source: 'web', targetId: 'site', summary: '调色' });
    return { ...queue, state, entries: state.entries, count: state.entries.length };
  });
  try {
    renderToStaticMarkup(createElement(App));
    const web = spy.mock.results.find((_, i) => spy.mock.calls[i]?.[1]?.onUndo)!.value;
    return { host: probe.host!, web, graphicBadge: probe.graphicBadge };
  } finally {
    spy.mockRestore();
  }
}

describe('工作台与海报草稿隔离', () => {
  it('读取海报时重置的队列不能是网页草稿队列', () => {
    const { host, web } = renderLens('graphic');
    expect(host.activeLens).toBe('graphic');
    expect(host.pendingChangeset.clear).not.toBe(web.clear);
    expect(host.pendingChangeset.entries).toEqual([]);
    expect(web.entries).toHaveLength(1);
  });

  it('网页草稿不点亮创作工程的待提交标记', () => {
    const { host, web, graphicBadge } = renderLens('web');
    expect(host.pendingChangeset).toBe(web);
    expect(graphicBadge).toBe(0);
  });

  it.each(['web', 'graphic'] as const)('共用审阅入口只提交当前 %s 镜头', (lens) => {
    const { host } = renderLens(lens);
    const handlers = { web: vi.fn(), graphic: vi.fn() };
    host.registerCommitHandler('web', handlers.web);
    host.registerCommitHandler('graphic', handlers.graphic);
    host.triggerCommitReview();
    expect(handlers[lens]).toHaveBeenCalledOnce();
    expect(handlers[lens === 'graphic' ? 'web' : 'graphic']).not.toHaveBeenCalled();
  });
});
