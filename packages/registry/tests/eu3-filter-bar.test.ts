import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FilterBar } from '../src/eu3-baseline/components/FilterBar.js';

function renderFilter(activeSort?: string, searchValue = '') {
  return renderToStaticMarkup(createElement(FilterBar, {
    searchValue,
    onSearchChange: () => {},
    sortOptions: [
      { value: 'quantity:desc', label: '数量降序' },
      { value: 'quantity:asc', label: '数量升序' },
      { value: 'arrivedAt_desc', label: '最近到货' },
      { value: 'batchNoDesc', label: '批次降序' },
      { value: 'batchNoAsc', label: '批次升序' },
    ],
    activeSort,
  }));
}

describe('装配台账筛选栏', () => {
  it('标注搜索快捷键，键帽不改变读屏名称，保留原生排序菜单', () => {
    const markup = renderFilter();
    expect(markup).toContain('aria-keyshortcuts="/"');
    expect(markup).toContain('<kbd class="kwb-search-key" aria-hidden="true">/</kbd>');
    expect(markup).toMatch(/<label class="kwb-filter-search"[^>]*>.*type="search".*<kbd [^>]+>\/<\/kbd><\/label>/);
    expect(markup).toContain('data-filled="false"');
    expect(renderFilter(undefined, 'A/B')).toContain('data-filled="true"');
    expect(markup).toMatch(/<select[^>]*aria-label="排序方式"/);
    expect(markup).toContain('kwb-sort-chevron');
    expect(markup).toContain('data-direction="desc"');
  });

  it.each([
    ['quantity:asc', 'asc'], ['quantity:desc', 'desc'], ['arrivedAt_desc', 'desc'],
    ['batchNoDesc', 'desc'], ['batchNoAsc', 'asc'],
  ])('排序值 %s 显示 %s 方向', (value, direction) => {
    const markup = renderFilter(value);
    expect(markup).toContain(`data-direction="${direction}"`);
    expect(markup).toContain(direction === 'desc' ? 'lucide-arrow-down-wide-narrow' : 'lucide-arrow-up-narrow-wide');
  });
});
