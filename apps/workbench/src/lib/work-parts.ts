import { useEffect, useRef } from 'react';
import type { ComponentManifest } from '@kaiwu/core-contracts';

/** Opening a part is navigation only. Keep the previous project URL, including any checked digest. */
export function partEntry(search: string) {
  const params = new URLSearchParams(search);
  if (params.get('library') !== 'components' || params.has('projectId') || params.has('contentDigest')) return null;
  const component = params.get('componentId');
  return {
    work: params.get('work') ?? '',
    id: component ? '@kaiwu/' + component.replace(/^@kaiwu\//, '') : null,
  };
}

export function usePartLocation(active: boolean, shelf: boolean, work: string, slug: string | undefined) {
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (shelf) return;
    if (active) {
      if (!previous.current) {
        const prior = new URL(url);
        for (const key of ['library','work','componentId']) prior.searchParams.delete(key);
        previous.current = prior.href;
      }
      for (const key of ['projectId','contentDigest','editorial','studio']) url.searchParams.delete(key);
      url.searchParams.set('library', 'components');
      if (work) url.searchParams.set('work', work);
      else url.searchParams.delete('work');
      if (slug) url.searchParams.set('componentId', slug);
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url.href);
    } else if (previous.current) {
      if (url.searchParams.get('library') === 'components' || url.searchParams.has('componentId')) {
        window.history.replaceState(window.history.state, '', previous.current);
      }
      previous.current = null;
    }
  }, [active, shelf, work, slug]);
}

export function workComponents(all: ComponentManifest[], work: string) {
  return all.filter(item => item.sourceWorkId && (!work || item.sourceWorkId === work));
}
