import { describe, expect, it } from 'vitest';
import type { ProjectSummaryDto } from '../src/lib/api-client.js';
import { hashCanonical } from '@kaiwu/core-contracts';
import { matchesWorkbenchSource, projectLocation, readWorkbenchRoute, resolveProjectEntry } from '../src/lib/project-route.js';

const listed = ['ai-eval-console', 'supply-chain-ops'].map((projectId) => ({
  projectId, title: '同名工程',
})) as ProjectSummaryDto[];

describe('工作台工程链接', () => {
  it('未指定工程时保留清单首项，显式编号按清单精确定位', () => {
    expect(resolveProjectEntry(listed, readWorkbenchRoute('').projectEntry)).toBe(listed[0]);
    const route = readWorkbenchRoute('?projectId=supply%2Dchain-ops');
    expect(resolveProjectEntry(listed, route.projectEntry)).toBe(listed[1]);
    expect(resolveProjectEntry([], null)).toBeUndefined();
  });

  it.each(['?projectId=', '?projectId=unknown', '?projectId=../other',
    '?projectId=ai-eval-console&projectId=supply-chain-ops'])('无效入口 %s 不得回退到其他工程', (search) => {
    expect(resolveProjectEntry(listed, readWorkbenchRoute(search).projectEntry)).toBeUndefined();
  });

  it('带原稿摘要的工程链接拒绝同编号同修订的另一份内容、缺稿与歧义参数', () => {
    const source = { assemblyId: 'ai-eval-console', revision: 'r1', title: '样例一' };
    const digest = hashCanonical({ format: 'eu3-assembly', document: source });
    const target = '?projectId=ai-eval-console&contentDigest=' + encodeURIComponent(digest);
    expect(matchesWorkbenchSource(target, source)).toBe(true);
    expect(matchesWorkbenchSource(target, { ...source, title: '样例二' })).toBe(false);
    expect(matchesWorkbenchSource(target, null)).toBe(false);
    expect(matchesWorkbenchSource(target + '&contentDigest=' + digest, source)).toBe(false);
    expect(matchesWorkbenchSource('?projectId=ai-eval-console&contentDigest=', source)).toBe(false);
    expect(matchesWorkbenchSource('?projectId=ai-eval-console', undefined)).toBe(true);
    expect(readWorkbenchRoute('?contentDigest=' + digest).projectEntry).toBe('');
    expect(projectLocation('http://localhost/' + target, 'supply-chain-ops')).toBe('http://localhost/?projectId=supply-chain-ops');
  });

  it('切换工程和重开保留母版、创作工程入口、路径和其他参数', () => {
    const url = new URL(projectLocation(
      'http://localhost/index.html?editorial=&studio=a&projectId=a&projectId=b&x=2#here',
      'supply-chain-ops',
    ));
    expect(readWorkbenchRoute(url.search)).toEqual({
      studioEntry: 'a', editorialEntry: '', projectEntry: 'supply-chain-ops',
    });
    expect([url.pathname, url.searchParams.get('x'), url.hash]).toEqual(['/index.html', '2', '#here']);
  });
});
