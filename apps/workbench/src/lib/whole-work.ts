import { useCallback, useEffect, useState } from 'react';
import type { ProjectSummaryDto, WholeWorkDetail, WorkbenchApiClient } from './api-client.js';

export const libraryKey = 'kaiwu.workbench.hiddenWorks.v1';

function readHidden(): Set<string> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(libraryKey) ?? '[]');
    if (Array.isArray(saved)) return new Set(saved.filter(id => typeof id === 'string'));
  } catch { /* Storage may be unavailable. The full catalogue remains usable. */ }
  return new Set();
}

export function useWorkVisibility() {
  const [hidden, setHidden] = useState(readHidden);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (!event.key || event.key === libraryKey) setHidden(readHidden());
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const save = useCallback((ids: readonly string[], remove: boolean) => {
    // Merge explicit changes against the latest saved set, including other open tabs.
    const next = readHidden();
    for (const id of ids) {
      if (remove) next.add(id);
      else next.delete(id);
    }
    window.localStorage.setItem(libraryKey, JSON.stringify([...next]));
    setHidden(next);
  }, []);
  return { hidden, save };
}

export function matchesWholeWork(project: ProjectSummaryDto, data: WholeWorkDetail, search: string) {
  const params = new URLSearchParams(search);
  const digests = params.get('projectId') === project.projectId ? params.getAll('contentDigest') : [];
  return data?.format === 'standalone-html' && data.work?.projectId === project.projectId &&
    data.work.format === data.format && data.work.revision === project.revision && data.revision === project.revision &&
    /^sha256:[a-f0-9]{64}$/.test(data.contentDigest) && project.contentDigest === data.contentDigest &&
    data.work.contentDigest === data.contentDigest &&
    (digests.length === 0 || (digests.length === 1 && digests[0] === data.contentDigest));
}

export async function downloadWholeWork(api: WorkbenchApiClient, current: WholeWorkDetail) {
  const { projectId } = current.work;
  const { data, stale } = await api.exportArtifact({ projectId, target: 'single-file-html' });
  if (stale) return;
  const file = data.files[0];
  if (!file || data.files.length !== 1 || data.artifactHash !== current.contentDigest) {
    throw new Error('作品版本已变化，请重新打开后再下载。');
  }
  const url = URL.createObjectURL(new Blob([file.content], { type: 'text/html;charset=utf-8' }));
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = projectId + '.html';
    link.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}
