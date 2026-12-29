import { hashCanonical } from '@kaiwu/core-contracts';
import type { ProjectSummaryDto } from './api-client.js';

export function readWorkbenchRoute(search: string) {
  const params = new URLSearchParams(search);
  const ids = params.getAll('projectId');
  return {
    studioEntry: params.get('studio'),
    editorialEntry: params.get('editorial'),
    // Absence requests the default. Blank or ambiguous links must never open another project.
    projectEntry: ids.length > 1 || (!ids.length && params.has('contentDigest')) ? '' : (ids[0] ?? null),
  };
}

export function resolveProjectEntry(projects: ProjectSummaryDto[], id: string | null) {
  if (id === null) return projects[0];
  return id ? projects.find((project) => project.projectId === id) : undefined;
}

// An ID and an author-supplied revision such as "r1" may exist in two stores.
// Check the actual document returned by the selected server before showing it.
export function matchesWorkbenchSource(search: string, document: unknown): boolean {
  const expected = new URLSearchParams(search).getAll('contentDigest');
  if (!expected.length) return true;
  return expected.length === 1 && document != null &&
    expected[0] === hashCanonical({ format: 'eu3-assembly', document });
}

export function projectLocation(href: string, id: string): string {
  const url = new URL(href);
  if (readWorkbenchRoute(url.search).projectEntry !== id) url.searchParams.delete('contentDigest');
  for (const name of ['library', 'work', 'componentId']) url.searchParams.delete(name);
  url.searchParams.set('projectId', id);
  return url.href;
}
