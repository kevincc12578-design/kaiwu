import {
  KAIWU_PROTOCOL_VERSION,
  hashCanonical,
  type ComponentManifest,
  type EUContractGraph,
  type EUContractNode,
  type ParamValue,
} from '@kaiwu/core-contracts';
import { SEED_RECIPES } from '../src/fixtures/seed-registry.js';
import { escapeHtmlAttr, escapeHtmlText } from './security.js';

function formatAtomCssValue(value: unknown, unit: string | null): string {
  if (typeof value === 'number') {
    return unit && unit !== 'spring' ? `${value}${unit}` : String(value);
  }
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0';
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.stiffness === 'number' && typeof obj.damping === 'number') {
      return obj.stiffness >= 320
        ? 'cubic-bezier(0.22, 1, 0.36, 1)'
        : 'cubic-bezier(0.18, 0.9, 0.28, 1)';
    }
  }
  return 'initial';
}

function recipeVarsCss(
  recipeId: 'pro-workbench' | 'tactile-editorial',
  defaultMode: 'light' | 'dark',
  contract?: EUContractGraph,
): string {
  const recipe = SEED_RECIPES[recipeId];
  const extraRootVars: Record<string, string> = {};
  if (contract) {
    const sections = [
      contract.atoms.surface,
      contract.atoms.typography,
      contract.atoms.layout,
      contract.atoms.motion,
      contract.atoms.spatial3d,
      contract.atoms.narrative,
    ];
    for (const section of sections) {
      for (const entry of Object.values(section)) {
        if (entry.cssVar) {
          extraRootVars[entry.cssVar] = formatAtomCssValue(entry.value, entry.unit);
        }
      }
    }
  }
  const renderBlock = (vars: Record<string, string>) =>
    Object.entries(vars)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
  const rootVars = {
    ...extraRootVars,
    ...(defaultMode === 'dark' ? recipe.modes.dark : recipe.modes.light),
  };
  return `:root {\n${renderBlock(rootVars)}\n}\n[data-theme="light"] {\n${renderBlock(recipe.modes.light)}\n}\n[data-theme="dark"] {\n${renderBlock(recipe.modes.dark)}\n}`;
}

function getNodeParams(
  contract: EUContractGraph,
  euId: string,
  overrides?: Record<string, Record<string, ParamValue>>,
): Record<string, ParamValue> {
  const node = contract.nodes.find((n) => n.id === euId);
  return {
    ...(node?.componentRef?.paramOverrides ?? {}),
    ...(overrides?.[euId] ?? {}),
  };
}

function renderProWorkbenchBody(
  contract: EUContractGraph,
  overrides?: Record<string, Record<string, ParamValue>>,
): string {
  const shellParams = getNodeParams(contract, 'eu-pro-shell', overrides);
  const folderParams = getNodeParams(contract, 'eu-pro-folder-shelf', overrides);
  const tableParams = getNodeParams(contract, 'eu-pro-data-panel', overrides);
  const metricParams = getNodeParams(contract, 'eu-pro-metric-throughput', overrides);
  const cmdParams = getNodeParams(contract, 'eu-pro-cmd-palette', overrides);

  const railWidth = Number(shellParams['railExpandedPx'] ?? 220);
  const proximityGain = Number(shellParams['proximityGain'] ?? 0.24);
  const flapTilt = Number(folderParams['flapTilt'] ?? -20);
  const sheetLift = Number(folderParams['sheetLift'] ?? 20);
  const density = String(tableParams['density'] ?? 'default');
  const blurPx = Number(cmdParams['blurPx'] ?? 10);
  const compactMetric = Boolean(metricParams['compact'] ?? false);

  return `
<div class="pro-root" data-eu-id="eu-pro-root">
  <div class="pro-shell" data-eu-id="eu-pro-shell" style="--kw-rail-width:${railWidth}px;--kw-prox-gain:${proximityGain};">
    <aside class="pro-rail" data-eu-id="eu-pro-nav-rail" aria-label="核心工作台导航">
      <div class="rail-brand">
        <span class="brand-dot" aria-hidden="true"></span>
        <span>开物 Pro</span>
      </div>
      <nav class="rail-items" id="kw-prox-rail">
        <button type="button" class="rail-item is-active" data-nav="overview">总览台账</button>
        <button type="button" class="rail-item" data-nav="contracts">契约编排</button>
        <button type="button" class="rail-item" data-nav="gates">实机门禁</button>
        <button type="button" class="rail-item" data-nav="archives">归档抽屉</button>
      </nav>
    </aside>
    <div class="pro-column">
      <header class="pro-topbar" data-eu-id="eu-pro-topbar">
        <div>
          <h1 class="pro-title">${escapeHtmlText(contract.title)}</h1>
          <span class="pro-sub">修订 ${escapeHtmlText(contract.revision)} · 双模高密应用舞台</span>
        </div>
        <button type="button" class="kw-btn kw-btn-primary" id="kw-cmd-trigger" data-eu-id="eu-pro-cmd-trigger" aria-haspopup="dialog" aria-expanded="false">
          快捷命令 ⌘K
        </button>
      </header>

      <main class="pro-main" data-eu-id="eu-pro-main">
        <section class="kpi-strip" data-eu-id="eu-pro-kpi-strip" aria-label="核心吞吐指标">
          <article class="metric-card ${compactMetric ? 'is-compact' : ''}" data-eu-id="eu-pro-metric-throughput">
            <div class="metric-head"><span>契约吞吐率</span><span class="badge-pass">+14.2%</span></div>
            <div class="metric-value">1,284 <small>ops/min</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-accent)" stroke-width="2" points="4,34 32,28 60,30 92,18 124,22 152,10 176,8" />
            </svg>
          </article>
          <article class="metric-card ${compactMetric ? 'is-compact' : ''}" data-eu-id="eu-pro-metric-latency">
            <div class="metric-head"><span>证伪 P95 耗时</span><span class="badge-neutral">确定性</span></div>
            <div class="metric-value">412 <small>ms</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-pass)" stroke-width="2" points="4,12 32,16 60,14 92,20 124,18 152,24 176,22" />
            </svg>
          </article>
        </section>

        <section class="pro-grid">
          <div class="panel-card" data-eu-id="eu-pro-data-panel" data-density="${escapeHtmlAttr(density)}" data-fsm-state="all">
            <div class="panel-head">
              <h2>规则门禁实例表</h2>
              <input type="search" id="kw-table-filter" class="kw-input" placeholder="按规则或槽位检索…" aria-label="筛选数据表" />
            </div>
            <div class="table-wrap">
              <table class="kw-table">
                <thead>
                  <tr><th>EU 槽位</th><th>锁定策略</th><th>状态</th></tr>
                </thead>
                <tbody id="kw-table-body">
                  <tr data-row-key="eu-pro-shell locked 导轨外壳"><td><code>eu-pro-shell</code></td><td>LOCKED</td><td><span class="tag-pass">已受护</span></td></tr>
                  <tr data-row-key="eu-pro-data-panel open 过滤数据表"><td><code>eu-pro-data-panel</code></td><td>OPEN</td><td><span class="tag-pass">可调参</span></td></tr>
                  <tr data-row-key="eu-pro-folder-shelf open 3d 磁吸夹"><td><code>eu-pro-folder-shelf</code></td><td>OPEN</td><td><span class="tag-accent">CSS 3D</span></td></tr>
                  <tr data-row-key="eu-pro-async-form open 异步工单"><td><code>eu-pro-async-form</code></td><td>OPEN</td><td><span class="tag-warn">待签认</span></td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div class="side-stack">
            <div class="panel-card folder-card" data-eu-id="eu-pro-folder-shelf" style="--kw-flap-tilt:${flapTilt}deg;--kw-sheet-lift:${sheetLift}px;" tabindex="0" role="button" aria-pressed="false">
              <div class="folder-stage">
                <div class="folder-sheet">契约快照 #04 · 锁定导航基线</div>
                <div class="folder-flap">
                  <span>CSS 3D 磁吸归档夹</span>
                  <small>悬停或按回车展开插页</small>
                </div>
              </div>
            </div>

            <form class="panel-card async-form" id="kw-async-form" data-eu-id="eu-pro-async-form" data-state="idle" data-fsm-state="idle" novalidate>
              <h2>异步工单与字段校验</h2>
              <label class="field-label" for="kw-ticket-title">变更标题</label>
              <input id="kw-ticket-title" name="title" class="kw-input" type="text" value="契约基线升级评审" placeholder="输入不少于 4 个字符的变更摘要" required />
              <div id="kw-form-feedback" class="form-feedback" role="status" aria-live="polite">状态：idle</div>
              <button type="submit" id="kw-form-submit" class="kw-btn kw-btn-primary" data-eu-id="eu-pro-form-submit">
                提交异步校验
              </button>
            </form>
          </div>
        </section>

        <section class="panel-card audit-timeline" aria-label="契约修订与门禁谱系">
          <div class="panel-head">
            <h2>契约修订与门禁实证日志</h2>
            <span class="badge-neutral">独立主舞台滚动区 · 保留锁区锚点</span>
          </div>
          <ul class="audit-list">
            <li><code>rev-0001</code> · <span>已锁定核心外壳 <code>eu-pro-shell</code> 与导航导轨 <code>eu-pro-nav-rail</code>，外部补丁不可越界改写。</span></li>
            <li><code>GN-03</code> · <span>7 区段原子与 EU 节点双向引用索引 100% 对齐，零孤儿 Token。</span></li>
            <li><code>UI-01</code> · <span>三断点（1440 / 768 / 390）响应式流式网格零横向溢出校验就绪。</span></li>
            <li><code>UI-02</code> · <span>宣纸/炭墨双模 CSS 变量全量声明、引用与计算值绑定完成，并内置降级动效查询。</span></li>
            <li><code>UI-03</code> · <span>命令面板 Esc 焦点归还、数据表即时筛选、异步表单状态机与主区独立滚动均已接线。</span></li>
            <li><code>UI-04</code> · <span>矢量折线与纯语义 DOM 渲染，零未经授权的位图贴皮与防御性占位文案。</span></li>
          </ul>
        </section>

        <div id="kw-cmd-dialog" class="cmd-overlay" data-eu-id="eu-pro-cmd-palette" data-state="closed" data-fsm-state="closed" role="dialog" aria-modal="true" aria-label="快捷命令面板" style="--kw-cmd-blur:${blurPx}px;" hidden>
          <div class="cmd-box">
            <div class="cmd-head">
              <strong>快捷命令调色板</strong>
              <button type="button" id="kw-cmd-close" class="kw-btn">Esc 关闭</button>
            </div>
            <input type="text" id="kw-cmd-input" class="kw-input" placeholder="输入命令名称，按 Esc 归还焦点…" />
            <ul class="cmd-list">
              <li><button type="button" class="cmd-item">触发实机门禁证伪</button></li>
              <li><button type="button" class="cmd-item">切换宣纸 / 炭墨双模</button></li>
              <li><button type="button" class="cmd-item">导出单文件离线 HTML</button></li>
            </ul>
          </div>
        </div>
      </main>
    </div>
  </div>
</div>`;
}

function renderSpatialShowcaseBody(
  contract: EUContractGraph,
  overrides?: Record<string, Record<string, ParamValue>>,
): string {
  const heroParams = getNodeParams(contract, 'eu-sp-hero', overrides);
  const prismParams = getNodeParams(contract, 'eu-sp-prism-stage', overrides);
  const deckParams = getNodeParams(contract, 'eu-sp-bookmark-deck', overrides);
  const bentoParams = getNodeParams(contract, 'eu-sp-bento-grid', overrides);
  const dialParams = getNodeParams(contract, 'eu-sp-dial', overrides);

  const parallaxDepth = Number(heroParams['parallaxDepth'] ?? 24);
  const metalness = Number(prismParams['metalness'] ?? 0.65);
  const roughness = Number(prismParams['roughness'] ?? 0.25);
  const rotationSpeed = Number(prismParams['rotationSpeed'] ?? 0.6);
  const wireframe = Boolean(prismParams['wireframe'] ?? false);
  const hoverLift = Number(deckParams['hoverLift'] ?? 14);
  const rotateX = Number(deckParams['rotateX'] ?? 8);
  const columns = Number(bentoParams['columns'] ?? 3);
  const gapPx = Number(bentoParams['gapPx'] ?? 16);
  const gainDb = Number(dialParams['gainDb'] ?? 3);
  const auraIntensity = Number(dialParams['auraIntensity'] ?? 0.65);

  return `
<div class="sp-root" data-eu-id="eu-sp-root">
  <section class="sp-hero" data-eu-id="eu-sp-hero" data-scroll-chapter="ch-01" data-scroll-progress="0" style="--kw-parallax:${parallaxDepth}px;">
    <div class="sp-hero-inner">
      <div class="sp-kicker">KAIWU v3.5 · SPATIAL EDITORIAL SHOWCASE</div>
      <h1 class="sp-headline">${escapeHtmlText(contract.title)}</h1>
      <p class="sp-lead">单 Canvas 同步棱镜舞台、单调滚动叙事章节与可调参活体组件矩阵。</p>
      <div class="sp-chapters">
        <article class="sp-chapter-card" data-eu-id="eu-sp-ch1" data-scroll-chapter="ch-01-card" data-scroll-progress="0">
          <strong>01 · 语义骨架入关</strong>
          <p>每个可见节点绑定唯一 data-eu-id 与确定性约束。</p>
        </article>
        <article class="sp-chapter-card" data-eu-id="eu-sp-ch2" data-scroll-chapter="ch-02-card" data-scroll-progress="0">
          <strong>02 · 单 Canvas 物理同步</strong>
          <p>DOM Proxy 投影框偏差严格收敛至 ≤ 2px，失联 300ms 内回退 2D 矢量卡。</p>
        </article>
      </div>
      <button type="button" id="kw-jump-prism" class="kw-btn kw-btn-primary" data-eu-id="eu-sp-story-cta">
        聚焦至 3D 棱镜舞台
      </button>
    </div>
  </section>

  <section class="sp-section" data-eu-id="eu-sp-spatial-section" data-scroll-chapter="ch-02" data-scroll-progress="0">
    <div class="prism-stage" id="kw-prism-stage" data-eu-id="eu-sp-prism-stage"
         data-metalness="${metalness}" data-roughness="${roughness}"
         data-rotation-speed="${rotationSpeed}" data-wireframe="${wireframe ? 'true' : 'false'}">
      <div class="prism-viewport">
        <canvas id="kw-prism-canvas" width="640" height="320" aria-label="单 Canvas 3D 棱镜舞台"></canvas>
        <div class="prism-stage-proxy" id="kw-prism-stage-proxy" data-eu-3d-proxy="eu-sp-prism-stage" data-3d-projected-rect="[0,0,0,0]" aria-hidden="true"></div>
        <div class="prism-fallback" id="kw-prism-fallback" data-eu-id="eu-sp-prism-fallback" data-kaiwu-fallback="true" hidden>
          <svg viewBox="0 0 240 140" class="fallback-svg" role="img" aria-label="2D 矢量棱镜降级图">
            <defs>
              <linearGradient id="kwPrismGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="var(--kw-accent)" stop-opacity="0.88" />
                <stop offset="100%" stop-color="var(--kw-ink)" stop-opacity="0.22" />
              </linearGradient>
            </defs>
            <polygon points="120,16 196,56 120,124 44,56" fill="url(#kwPrismGrad)" stroke="var(--kw-accent)" stroke-width="2" />
            <line x1="120" y1="16" x2="120" y2="124" stroke="var(--kw-ink)" stroke-opacity="0.4" stroke-width="1.5" />
            <line x1="44" y1="56" x2="196" y2="56" stroke="var(--kw-ink)" stroke-opacity="0.3" stroke-width="1.5" />
          </svg>
          <div class="fallback-meta">2D 矢量棱镜降级视图（WebGL 失联或低 GPU 模式已接管）</div>
        </div>
      </div>
      <div class="prism-proxy" id="kw-prism-proxy" data-eu-id="eu-sp-prism-proxy-meta" data-eu-3d-proxy="eu-sp-prism-proxy-meta" data-3d-projected-rect="[0,0,0,0]">
        <div class="proxy-row"><span>单 Canvas 预算</span><strong id="kw-prism-stats">1 Context · Metal ${metalness.toFixed(2)} · Rough ${roughness.toFixed(2)}</strong></div>
        <div class="proxy-row"><span>旋转速率</span><strong id="kw-prism-speed">${rotationSpeed.toFixed(1)} rad/s</strong></div>
      </div>
    </div>
  </section>

  <section class="sp-section" data-eu-id="eu-sp-editorial-section" data-scroll-chapter="ch-03" data-scroll-progress="0">
    <div class="bookmark-deck" data-eu-id="eu-sp-bookmark-deck" style="--kw-hover-lift:${hoverLift}px;--kw-rotate-x:${rotateX}deg;">
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 01</strong><span>三断点零横向溢出</span></article>
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 02</strong><span>CSS 3D 透视倾角</span></article>
      <article class="bookmark-card" tabindex="0"><strong>浮升书签 · 03</strong><span>硬件无关预算守卫</span></article>
    </div>

    <div class="bento-grid" data-eu-id="eu-sp-bento-grid" style="--kw-bento-cols:${columns};--kw-bento-gap:${gapPx}px;">
      <article class="bento-card">
        <h3>零位图贴皮</h3>
        <p>全部指标、边框与折线均为真实语义 DOM 与矢量图形。</p>
      </article>
      <article class="bento-card">
        <h3>三域隔离</h3>
        <p>4351 异源 sandbox iframe 阻断任何控制面 API 访问。</p>
      </article>
      <article class="bento-card dial-card" data-eu-id="eu-sp-dial" style="--kw-aura:${auraIntensity};">
        <div class="dial-head">
          <h3>Halo 增益旋钮</h3>
          <span id="kw-dial-val">${gainDb > 0 ? `+${gainDb}` : gainDb} dB</span>
        </div>
        <div class="halo-dial" id="kw-halo-dial" role="slider" tabindex="0" aria-label="Halo 增益分贝" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${gainDb}">
          <div class="halo-knob" id="kw-halo-knob" style="transform:rotate(${gainDb * 10}deg);"></div>
        </div>
      </article>
    </div>
  </section>
</div>`;
}

function renderGenericContractBody(contract: EUContractGraph): string {
  const renderNode = (node: EUContractNode): string => `
    <div class="generic-node" data-eu-id="${escapeHtmlAttr(node.id)}">
      <div class="generic-node-head">
        <span class="badge-neutral">${escapeHtmlText(node.level)}</span>
        <strong>${escapeHtmlText(node.name)}</strong>
        <code>${escapeHtmlText(node.id)}</code>
      </div>
      <div class="generic-node-meta">role: ${escapeHtmlText(node.role)} · mutable: ${escapeHtmlText(node.mutable)}</div>
    </div>`;

  return `
<main class="generic-root" data-eu-id="${escapeHtmlAttr(contract.rootId)}">
  <h1>${escapeHtmlText(contract.title)}</h1>
  <div class="generic-grid">
    ${contract.nodes.map(renderNode).join('\n')}
  </div>
</main>`;
}

function renderComponentShowcaseMarkup(
  manifest: ComponentManifest,
  params: Record<string, ParamValue>,
): string {
  switch (manifest.slug) {
    case 'synced-prism-stage': {
      const metalness = Number(params['metalness'] ?? 0.65);
      const roughness = Number(params['roughness'] ?? 0.25);
      const rotationSpeed = Number(params['rotationSpeed'] ?? 0.6);
      const wireframe = Boolean(params['wireframe'] ?? false);
      return `<div class="prism-viewport" id="kw-prism-stage" data-metalness="${metalness}" data-roughness="${roughness}" data-rotation-speed="${rotationSpeed}" data-wireframe="${wireframe ? 'true' : 'false'}">
        <canvas id="kw-prism-canvas" width="520" height="240" aria-label="单 Canvas 3D 棱镜舞台"></canvas>
        <div class="prism-fallback" id="kw-prism-fallback" data-kaiwu-fallback="true" hidden>
          <svg viewBox="0 0 240 140" class="fallback-svg" role="img" aria-label="2D 矢量棱镜降级图">
            <polygon points="120,16 196,56 120,124 44,56" fill="var(--kw-accent)" fill-opacity="0.32" stroke="var(--kw-accent)" stroke-width="2" />
          </svg>
          <div class="fallback-meta">低 GPU / WebGL 失联 2D 矢量棱镜回退层</div>
        </div>
      </div>`;
    }
    case 'command-palette': {
      const blurPx = Number(params['blurPx'] ?? 10);
      const showShortcuts = Boolean(params['showShortcuts'] ?? true);
      return `<div class="comp-showcase-frame comp-cmd-stage" id="kw-comp-demo" style="--kw-cmd-blur:${blurPx}px;">
        <div class="comp-cmd-shell">
          <div class="comp-cmd-input-row">
            <span class="comp-demo-badge">⌘K</span>
            <input type="text" class="kw-input" id="kw-comp-cmd-filter" placeholder="输入命令过滤（如 门禁 / 导出 / 主题）…" aria-label="命令面板实时过滤" />
          </div>
          <div class="comp-cmd-items" id="kw-comp-cmd-list">
            <button type="button" class="comp-cmd-row" data-cmd="门禁 证伪 verify"><span>运行隔离实机门禁</span><kbd class="comp-kbd" ${showShortcuts ? '' : 'hidden'}>⌘⇧V</kbd></button>
            <button type="button" class="comp-cmd-row" data-cmd="主题 宣纸 炭墨 theme"><span>切换宣纸 / 炭墨双模</span><kbd class="comp-kbd" ${showShortcuts ? '' : 'hidden'}>⌘J</kbd></button>
            <button type="button" class="comp-cmd-row" data-cmd="导出 单文件 html export"><span>导出离线单文件 HTML</span><kbd class="comp-kbd" ${showShortcuts ? '' : 'hidden'}>⌘E</kbd></button>
          </div>
        </div>
      </div>`;
    }
    case 'data-metric-card': {
      const compact = Boolean(params['compact'] ?? false);
      return `<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="comp-metric-grid">
          <article class="metric-card ${compact ? 'is-compact' : ''}">
            <div class="metric-head"><span>契约吞吐率</span><span class="badge-pass">+14.2%</span></div>
            <div class="metric-value">1,284 <small>ops/min</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-accent)" stroke-width="2" points="4,34 32,28 60,30 92,18 124,22 152,10 176,8" />
            </svg>
          </article>
          <article class="metric-card ${compact ? 'is-compact' : ''}">
            <div class="metric-head"><span>证伪 P95 耗时</span><span class="badge-neutral">确定性</span></div>
            <div class="metric-value">412 <small>ms</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-pass)" stroke-width="2" points="4,12 32,16 60,14 92,20 124,18 152,24 176,22" />
            </svg>
          </article>
        </div>
      </div>`;
    }
    case 'filter-table-panel': {
      const density = String(params['density'] ?? 'default');
      return `<div class="comp-showcase-frame" id="kw-comp-demo" data-density="${escapeHtmlAttr(density)}">
        <div class="panel-head" style="margin-bottom:8px;">
          <strong style="font-size:13px;">规则门禁台账</strong>
          <input type="search" id="kw-table-filter" class="kw-input" style="max-width:190px;" placeholder="实时检索行…" aria-label="过滤组件表格" />
        </div>
        <div class="table-wrap" style="margin-top:0;">
          <table class="kw-table">
            <thead><tr><th>规则</th><th>领域</th><th>裁决</th></tr></thead>
            <tbody id="kw-table-body">
              <tr data-row-key="ui-01 响应式 溢出"><td><code>UI-01</code></td><td>uiux</td><td><span class="tag-pass">PASS</span></td></tr>
              <tr data-row-key="s3d-03 投影 对齐"><td><code>S3D-03</code></td><td>3d</td><td><span class="tag-accent">≤ 2px</span></td></tr>
              <tr data-row-key="kt-02 样式 泄漏"><td><code>KT-02</code></td><td>kit</td><td><span class="tag-pass">0 Leaks</span></td></tr>
            </tbody>
          </table>
        </div>
      </div>`;
    }
    case 'kinetic-micro-pack': {
      return `<div class="comp-showcase-frame comp-kinetic-stage" id="kw-comp-demo">
        <div class="comp-kinetic-row">
          <button type="button" class="kw-btn kw-btn-primary comp-mag-btn" id="kw-mag-btn">磁吸主按钮 · 按压回弹</button>
          <button type="button" class="kw-btn comp-toggle-btn" id="kw-kinetic-toggle" role="switch" aria-checked="true">弹性开关：开</button>
        </div>
        <div class="comp-kinetic-hint">支持 Snappy / Heavy-Glass / Silk 三档弹簧预设与零抖动降级</div>
      </div>`;
    }
    case 'halo-gain-dial': {
      const gainDb = Number(params['gainDb'] ?? 3);
      const auraIntensity = Number(params['auraIntensity'] ?? 0.65);
      return `<div class="comp-showcase-frame comp-dial-stage" id="kw-comp-demo" style="--kw-aura:${auraIntensity};">
        <div class="halo-dial" id="kw-halo-dial" role="slider" tabindex="0" aria-label="Halo 增益分贝" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${gainDb}">
          <div class="halo-knob" id="kw-halo-knob" style="transform:rotate(${gainDb * 10}deg);"></div>
        </div>
        <div class="comp-dial-readout">
          <strong id="kw-dial-val">${gainDb > 0 ? `+${gainDb}` : gainDb} dB</strong>
          <span>支持方向键 ±1 dB 调节与光晕强度联动</span>
        </div>
      </div>`;
    }
    case 'magnetic-folder-card': {
      const flapTilt = Number(params['flapTilt'] ?? -20);
      const sheetLift = Number(params['sheetLift'] ?? 20);
      return `<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="panel-card folder-card" id="kw-comp-folder" style="--kw-flap-tilt:${flapTilt}deg;--kw-sheet-lift:${sheetLift}px;margin:0 auto;max-width:340px;" tabindex="0" role="button" aria-pressed="false">
          <div class="folder-stage">
            <div class="folder-sheet">契约快照 #05 · CSS 3D 磁吸插页</div>
            <div class="folder-flap">
              <span>悬停或点击展开磁吸归档夹</span>
              <small>倾角 ${flapTilt}° · 抬升 ${sheetLift}px</small>
            </div>
          </div>
        </div>
      </div>`;
    }
    case 'lifting-bookmark-deck': {
      const hoverLift = Number(params['hoverLift'] ?? 14);
      const rotateX = Number(params['rotateX'] ?? 8);
      return `<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="bookmark-deck" id="kw-comp-deck" style="--kw-hover-lift:${hoverLift}px;--kw-rotate-x:${rotateX}deg;margin-bottom:0;">
          <article class="bookmark-card" tabindex="0"><strong>书签 · 01</strong><span>悬停浮升 ${hoverLift}px</span></article>
          <article class="bookmark-card" tabindex="0"><strong>书签 · 02</strong><span>透视倾角 ${rotateX}°</span></article>
          <article class="bookmark-card" tabindex="0"><strong>书签 · 03</strong><span>键盘焦点可达</span></article>
        </div>
      </div>`;
    }
    case 'cylinder-3d-carousel': {
      const radiusPx = Number(params['radiusPx'] ?? 220);
      const activeDeg = Number(params['activeIndex'] ?? 0) * -90;
      return `<div class="comp-showcase-frame comp-cyl-stage" id="kw-comp-demo" style="--kw-cyl-r:${Math.min(130, Math.max(70, Math.round(radiusPx * 0.45)))}px;">
        <div class="comp-cyl-ring" id="kw-cyl-ring" style="transform:rotateY(${activeDeg}deg);">
          <div class="comp-cyl-face" style="transform:rotateY(0deg) translateZ(var(--kw-cyl-r));">幕 01 · 语义骨架</div>
          <div class="comp-cyl-face" style="transform:rotateY(90deg) translateZ(var(--kw-cyl-r));">幕 02 · 物理弹簧</div>
          <div class="comp-cyl-face" style="transform:rotateY(180deg) translateZ(var(--kw-cyl-r));">幕 03 · 实机证伪</div>
          <div class="comp-cyl-face" style="transform:rotateY(270deg) translateZ(var(--kw-cyl-r));">幕 04 · 离线交付</div>
        </div>
        <div class="comp-cyl-controls">
          <button type="button" class="kw-btn" id="kw-cyl-prev">上一面</button>
          <button type="button" class="kw-btn" id="kw-cyl-next">下一面</button>
        </div>
      </div>`;
    }
    case 'scroll-story-hero': {
      const parallaxDepth = Number(params['parallaxDepth'] ?? 24);
      return `<div class="comp-showcase-frame comp-story-stage" id="kw-comp-demo" style="--kw-parallax:${parallaxDepth}px;">
        <div class="sp-kicker">SCROLL STORY HERO · DEPTH ${parallaxDepth}PX</div>
        <h2 style="margin:6px 0;font-size:20px;">单调滚动驱动 · 多幕叙事主视觉</h2>
        <div class="sp-chapters" style="margin-bottom:0;">
          <div class="sp-chapter-card"><strong>第一幕</strong><p>0% → 45% 锚点推进</p></div>
          <div class="sp-chapter-card"><strong>第二幕</strong><p>45% → 100% 棱镜接管</p></div>
        </div>
      </div>`;
    }
    case 'bento-reveal-grid': {
      const columns = Number(params['columns'] ?? 3);
      const gapPx = Number(params['gapPx'] ?? 16);
      return `<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="bento-grid" id="kw-comp-bento" style="--kw-bento-cols:${columns};--kw-bento-gap:${gapPx}px;">
          <article class="bento-card"><h3>模块 A</h3><p>响应式网格自适应</p></article>
          <article class="bento-card"><h3>模块 B</h3><p>Token 双向绑定</p></article>
          <article class="bento-card"><h3>模块 C</h3><p>零横向溢出保障</p></article>
        </div>
      </div>`;
    }
    case 'adaptive-workbench-shell': {
      const railPx = Number(params['railExpandedPx'] ?? 220);
      return `<div class="comp-showcase-frame comp-mini-shell" id="kw-comp-demo" style="--kw-mini-rail:${Math.min(180, Math.max(64, Math.round(railPx * 0.7)))}px;">
        <aside class="comp-mini-rail">
          <strong>导轨</strong>
          <button type="button" class="rail-item is-active">总览</button>
          <button type="button" class="rail-item">契约</button>
          <button type="button" class="rail-item">门禁</button>
        </aside>
        <div class="comp-mini-main">
          <strong>自适应工作台外壳</strong>
          <span>导轨宽 ${railPx}px · 锁定基线外壳 + 独立主舞台滚动</span>
        </div>
      </div>`;
    }
    default:
      return `<div class="comp-tactile-demo" id="kw-comp-demo" tabindex="0">
        <div class="comp-demo-badge">${escapeHtmlText(manifest.category)}</div>
        <div class="comp-demo-title">${escapeHtmlText(manifest.name)}</div>
        <div class="comp-demo-sub">支持实时滑块联动、3 档物理预设、键盘焦点与无障碍降级。</div>
      </div>`;
  }
}

export function renderComponentPreviewHtml(options: {
  manifest: ComponentManifest;
  paramOverrides?: Record<string, ParamValue>;
  controlOrigin: string;
  revision: string;
  mode?: 'light' | 'dark';
}): { html: string; artifactHash: string } {
  const { manifest, paramOverrides = {}, controlOrigin, revision } = options;
  const mergedParams: Record<string, ParamValue> = {};
  for (const ctrl of manifest.controls) {
    mergedParams[ctrl.key] = paramOverrides[ctrl.key] ?? ctrl.defaultValue;
  }
  const recipeId = manifest.category === 'tactile-3d' || manifest.category === 'narrative-blocks'
    ? 'tactile-editorial'
    : 'pro-workbench';
  const defaultMode = options.mode ?? (recipeId === 'tactile-editorial' ? 'dark' : 'light');
  const euId = `eu-comp-${manifest.slug}`;

  const paramChips = manifest.controls
    .map((ctrl) => {
      const val = mergedParams[ctrl.key];
      const keyAttr = escapeHtmlAttr(ctrl.key);
      const labelText = escapeHtmlText(ctrl.label || ctrl.key);
      let controlHtml = '';
      if (ctrl.type === 'range') {
        const min = ctrl.min ?? 0;
        const max = ctrl.max ?? 100;
        const step = ctrl.step ?? 1;
        controlHtml = `<input type="range" class="param-input" data-kaiwu-param="${keyAttr}" min="${min}" max="${max}" step="${step}" value="${escapeHtmlAttr(String(val))}" aria-label="${escapeHtmlAttr(ctrl.label || ctrl.key)}" />`;
      } else if (ctrl.type === 'boolean') {
        controlHtml = `<input type="checkbox" class="param-check" data-kaiwu-param="${keyAttr}" ${val ? 'checked' : ''} aria-label="${escapeHtmlAttr(ctrl.label || ctrl.key)}" />`;
      } else if (ctrl.type === 'select' && ctrl.options?.length) {
        const opts = ctrl.options
          .map((opt) => `<option value="${escapeHtmlAttr(opt)}" ${String(val) === opt ? 'selected' : ''}>${escapeHtmlText(opt)}</option>`)
          .join('');
        controlHtml = `<select class="param-select" data-kaiwu-param="${keyAttr}" aria-label="${escapeHtmlAttr(ctrl.label || ctrl.key)}">${opts}</select>`;
      }
      return `<label class="param-pill" data-param-key="${keyAttr}"><span class="param-head"><span>${labelText}</span><strong data-param-val="${keyAttr}">${escapeHtmlText(String(val))}</strong></span>${controlHtml}</label>`;
    })
    .join('\n');

  const showcaseHtml = renderComponentShowcaseMarkup(manifest, mergedParams);

  const body = `
<main class="comp-stage-root" data-eu-id="${escapeHtmlAttr(euId)}" data-component-id="${escapeHtmlAttr(manifest.id)}">
  <header class="comp-stage-head">
    <div class="sp-kicker">${escapeHtmlText(manifest.id)} · ${escapeHtmlText(manifest.spatialTier)}</div>
    <h1>${escapeHtmlText(manifest.name)}</h1>
    <p>${escapeHtmlText(manifest.description)}</p>
  </header>
  <section class="comp-live-box" id="kw-comp-live" data-eu-id="${escapeHtmlAttr(`${euId}-surface`)}">
    ${showcaseHtml}
    <div class="param-grid" id="kw-comp-params">${paramChips}</div>
  </section>
  <section class="comp-degrade-grid">
    <div class="panel-card"><strong>Reduced Motion 降级策略</strong><p>${escapeHtmlText(manifest.degradation.reducedMotion)}</p></div>
    <div class="panel-card"><strong>Low GPU 降级策略</strong><p>${escapeHtmlText(manifest.degradation.lowGpu)}</p></div>
  </section>
</main>`;

  const html = wrapPreviewDocument({
    title: `${manifest.name} · 开物活体组件预览`,
    recipeId,
    defaultMode,
    controlOrigin,
    revision,
    bodyHtml: body,
  });

  return { html, artifactHash: hashCanonical({ html, revision, id: manifest.id }) };
}

export function renderContractPreviewHtml(options: {
  contract: EUContractGraph;
  paramOverridesByEuId?: Record<string, Record<string, ParamValue>>;
  controlOrigin: string;
  mode?: 'light' | 'dark';
}): { html: string; artifactHash: string } {
  const { contract, paramOverridesByEuId, controlOrigin } = options;
  const defaultMode =
    options.mode ?? (contract.recipeId === 'tactile-editorial' ? 'dark' : 'light');

  let bodyHtml: string;
  if (contract.projectId === 'kaiwu-pro-workbench') {
    bodyHtml = renderProWorkbenchBody(contract, paramOverridesByEuId);
  } else if (contract.projectId === 'kaiwu-spatial-showcase') {
    bodyHtml = renderSpatialShowcaseBody(contract, paramOverridesByEuId);
  } else {
    bodyHtml = renderGenericContractBody(contract);
  }

  const html = wrapPreviewDocument({
    title: `${contract.title} · 开物隔离预览`,
    recipeId: contract.recipeId,
    defaultMode,
    controlOrigin,
    revision: contract.revision,
    bodyHtml,
    contract,
  });

  return {
    html,
    artifactHash: hashCanonical({ html, projectId: contract.projectId, revision: contract.revision }),
  };
}

function wrapPreviewDocument(options: {
  title: string;
  recipeId: 'pro-workbench' | 'tactile-editorial';
  defaultMode: 'light' | 'dark';
  controlOrigin: string;
  revision: string;
  bodyHtml: string;
  contract?: EUContractGraph;
}): string {
  const { title, recipeId, defaultMode, controlOrigin, revision, bodyHtml, contract } = options;
  const safeControlOrigin = JSON.stringify(controlOrigin);
  const safeRevision = JSON.stringify(revision);
  const safeProto = JSON.stringify(KAIWU_PROTOCOL_VERSION);

  return `<!doctype html>
<html lang="zh-CN" data-theme="${defaultMode}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='10' fill='%23C84B31'/%3E%3C/svg%3E" />
<title>${escapeHtmlText(title)}</title>
<style>
${recipeVarsCss(recipeId, defaultMode, contract)}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  max-width: 100%;
  overflow-x: clip;
  background-color: var(--kw-bg);
  color: var(--kw-ink);
  font-family: var(--kw-font-sans);
  line-height: 1.5;
}
code, .metric-value, .proxy-row strong { font-family: var(--kw-font-mono); font-variant-numeric: tabular-nums; }
button:focus-visible, input:focus-visible, [tabindex]:focus-visible {
  outline: 2px solid var(--kw-accent);
  outline-offset: 2px;
}
[data-kw-highlighted="true"] {
  outline: 2px solid var(--kw-accent) !important;
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--kw-specular);
}
.kw-btn {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 7px 12px;
  border-radius: var(--kw-radius-sm);
  font-size: 13px;
  cursor: pointer;
}
.kw-btn-primary {
  background: var(--kw-accent);
  color: var(--kw-accent-ink);
  border-color: var(--kw-accent);
  font-weight: 600;
}
.kw-input {
  width: 100%;
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 7px 10px;
  border-radius: var(--kw-radius-sm);
  font-size: 13px;
}
.pro-shell {
  display: grid;
  grid-template-columns: minmax(170px, var(--kw-rail-width, 220px)) minmax(0, 1fr);
  min-height: 100vh;
}
@media (min-width: 821px) {
  .pro-shell {
    height: 100vh;
    overflow: hidden;
  }
  .pro-column {
    height: 100vh;
    min-height: 0;
    overflow: hidden;
  }
  .pro-main {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
.pro-rail {
  border-right-width: 1px;
  border-right-style: solid;
  border-right-color: var(--kw-border);
  background-color: var(--kw-surface);
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.rail-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; }
.brand-dot { width: 10px; height: 10px; border-radius: 999px; background-color: var(--kw-accent); }
.rail-items { display: flex; flex-direction: column; gap: 6px; }
.rail-item {
  text-align: left;
  border: 1px solid transparent;
  background-color: transparent;
  color: var(--kw-ink);
  padding: 8px 10px;
  border-radius: var(--kw-radius-sm);
  cursor: pointer;
  transform-origin: left center;
  transition-property: transform, background-color;
  transition-duration: 160ms;
  transition-timing-function: var(--kw-motion-snappy, ease);
}
.rail-item.is-active, .rail-item:hover {
  background-color: var(--kw-surface-elevated);
  border-top-color: var(--kw-border);
  border-right-color: var(--kw-border);
  border-bottom-color: var(--kw-border);
  border-left-color: var(--kw-border);
}
.pro-column { min-width: 0; display: flex; flex-direction: column; }
.pro-topbar {
  border-bottom: 1px solid var(--kw-border);
  background: var(--kw-surface);
  padding: 12px 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.pro-title { margin: 0; font-size: 16px; }
.pro-sub { font-size: 12px; color: var(--kw-ink-muted); }
.pro-main { padding: 16px 18px; display: flex; flex-direction: column; gap: 16px; overflow-y: auto; }
.kpi-strip { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.metric-card, .panel-card {
  border-width: 1px;
  border-style: solid;
  border-top-color: var(--kw-border);
  border-right-color: var(--kw-border);
  border-bottom-color: var(--kw-border);
  border-left-color: var(--kw-border);
  background-color: var(--kw-surface);
  border-top-left-radius: var(--kw-radius-md);
  border-top-right-radius: var(--kw-radius-md);
  border-bottom-right-radius: var(--kw-radius-md);
  border-bottom-left-radius: var(--kw-radius-md);
  padding: 14px;
  min-width: 0;
}
.metric-card.is-compact { padding: 10px; }
.metric-head, .panel-head, .cmd-head, .dial-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.metric-head { font-size: 12px; color: var(--kw-ink-muted); }
.metric-value { font-size: 24px; font-weight: 700; margin: 6px 0; }
.metric-value small { font-size: 12px; color: var(--kw-ink-muted); font-weight: 400; }
.sparkline { width: 100%; height: 38px; display: block; }
.pro-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; }
.side-stack { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.panel-card h2 { margin: 0 0 10px; font-size: 14px; }
.panel-head h2 { margin: 0; }
.panel-head .kw-input { max-width: 210px; }
.table-wrap { width: 100%; overflow-x: auto; margin-top: 10px; }
.kw-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.kw-table th, .kw-table td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--kw-border); }
[data-density="compact"] .kw-table td { padding: 4px 6px; }
[data-density="relaxed"] .kw-table td { padding: 12px 6px; }
.badge-pass, .tag-pass { color: var(--kw-pass); font-weight: 600; font-size: 12px; }
.tag-warn { color: var(--kw-warn); font-weight: 600; font-size: 12px; }
.tag-accent { color: var(--kw-accent); font-weight: 600; font-size: 12px; }
.badge-neutral { color: var(--kw-ink-muted); font-size: 12px; }
.folder-stage {
  perspective: var(--kw-folder-perspective, 900px);
  min-height: 112px;
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
}
.folder-sheet {
  border-width: 1px;
  border-style: solid;
  border-top-color: var(--kw-border);
  border-right-color: var(--kw-border);
  border-bottom-color: var(--kw-border);
  border-left-color: var(--kw-border);
  background-color: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 10px;
  font-size: 12px;
  transition-property: transform;
  transition-duration: 240ms;
  transition-timing-function: var(--kw-motion-glass, ease);
}
.folder-flap {
  margin-top: 8px;
  border: 1px solid var(--kw-accent);
  background-color: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  transform-origin: bottom center;
  transition-property: transform;
  transition-duration: 240ms;
  transition-timing-function: var(--kw-motion-glass, ease);
}
.audit-timeline { display: flex; flex-direction: column; gap: 10px; }
.audit-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 13px;
}
.audit-list li {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 12px 14px;
  line-height: 1.55;
}
.folder-flap small { color: var(--kw-ink-muted); font-size: 11px; }
.folder-card:hover .folder-sheet, .folder-card[aria-pressed="true"] .folder-sheet {
  transform: translateY(calc(var(--kw-sheet-lift, 20px) * -0.5));
}
.folder-card:hover .folder-flap, .folder-card[aria-pressed="true"] .folder-flap {
  transform: rotateX(var(--kw-flap-tilt, -20deg));
}
.async-form { display: flex; flex-direction: column; gap: 8px; }
.field-label { font-size: 12px; color: var(--kw-ink-muted); }
.form-feedback { font-size: 12px; color: var(--kw-ink-muted); }
.cmd-overlay {
  position: fixed;
  inset: 0;
  background: rgba(14, 16, 20, 0.45);
  backdrop-filter: blur(var(--kw-cmd-blur, 10px));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 40;
}
.cmd-overlay[hidden] { display: none; }
.cmd-box {
  width: min(460px, 100%);
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-lg);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.cmd-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.cmd-item {
  width: 100%;
  text-align: left;
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  padding: 8px 10px;
  border-radius: var(--kw-radius-sm);
  cursor: pointer;
}
/* Spatial Showcase */
.sp-root { display: flex; flex-direction: column; gap: 28px; padding: 24px 18px 48px; max-width: 1120px; min-height: 1480px; margin: 0 auto; }
.sp-hero {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-lg);
  padding: 28px 22px;
}
.sp-kicker { font-size: 11px; letter-spacing: 0.08em; color: var(--kw-accent); font-weight: 700; }
.sp-headline { margin: 8px 0; font-size: clamp(22px, 3vw, 34px); line-height: 1.2; }
.sp-lead { margin: 0 0 18px; color: var(--kw-ink-muted); font-size: 14px; }
.sp-chapters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
.sp-chapter-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-md);
  padding: 14px;
  transition: transform 240ms var(--kw-motion-silk, ease);
}
.sp-chapter-card p { margin: 6px 0 0; font-size: 13px; color: var(--kw-ink-muted); }
.prism-stage {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-lg);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.prism-viewport {
  position: relative;
  border: 1px solid var(--kw-border);
  border-radius: var(--kw-radius-md);
  background: var(--kw-bg);
  min-height: 240px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.prism-stage-proxy {
  position: absolute;
  inset: 12px;
  border: 1px dashed var(--kw-specular);
  border-radius: var(--kw-radius-sm);
  pointer-events: none;
}
#kw-prism-canvas { width: 100%; height: 240px; display: block; }
#kw-prism-canvas[hidden] { display: none; }
.prism-fallback {
  width: 100%;
  min-height: 240px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
}
.prism-fallback[hidden] { display: none; }
.fallback-svg { width: 220px; height: 130px; }
.fallback-meta { font-size: 12px; color: var(--kw-ink-muted); text-align: center; }
.prism-proxy {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 10px 14px;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.proxy-row { display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--kw-ink-muted); }
.proxy-row strong { color: var(--kw-ink); font-size: 13px; }
.bookmark-deck {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
  perspective: 900px;
}
.bookmark-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-md);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: transform 240ms var(--kw-motion-silk, ease), border-color 240ms var(--kw-motion-silk, ease);
}
.bookmark-card span { font-size: 12px; color: var(--kw-ink-muted); }
.bookmark-card:hover, .bookmark-card:focus-visible {
  transform: translateY(calc(var(--kw-hover-lift, 14px) * -0.5)) rotateX(var(--kw-rotate-x, 8deg));
  border-color: var(--kw-accent);
}
.bento-grid {
  display: grid;
  grid-template-columns: repeat(var(--kw-bento-cols, 3), minmax(0, 1fr));
  gap: var(--kw-bento-gap, 16px);
}
.bento-card {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-md);
  padding: 16px;
}
.bento-card h3 { margin: 0 0 6px; font-size: 14px; }
.bento-card p { margin: 0; font-size: 13px; color: var(--kw-ink-muted); }
.halo-dial {
  margin-top: 10px;
  width: 64px;
  height: 64px;
  border-radius: 999px;
  border: 2px solid var(--kw-accent);
  box-shadow: 0 0 calc(20px * var(--kw-aura, 0.65)) var(--kw-specular);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.halo-knob {
  width: 4px;
  height: 24px;
  background: var(--kw-accent);
  border-radius: 999px;
  transform-origin: center 20px;
}
/* Component Playground */
.comp-stage-root { padding: 24px 18px; max-width: 820px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
.comp-stage-head h1 { margin: 6px 0; font-size: 22px; }
.comp-stage-head p { margin: 0; font-size: 13px; color: var(--kw-ink-muted); }
.comp-live-box {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  border-radius: var(--kw-radius-lg);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.comp-tactile-demo,
.comp-showcase-frame {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-md);
  padding: 18px;
  min-height: 196px;
  height: 196px;
  overflow: hidden;
  transition: transform 240ms ease, border-color 240ms ease;
}
.comp-cmd-stage { display: flex; align-items: center; justify-content: center; background: radial-gradient(circle at top, var(--kw-specular), transparent 70%), var(--kw-surface-elevated); }
.comp-cmd-shell { width: min(480px, 100%); border: 1px solid var(--kw-border); background: var(--kw-surface); border-radius: var(--kw-radius-md); padding: 10px; display: flex; flex-direction: column; gap: 8px; backdrop-filter: blur(var(--kw-cmd-blur, 10px)); }
.comp-cmd-input-row { display: flex; align-items: center; gap: 8px; }
.comp-cmd-items { display: flex; flex-direction: column; gap: 4px; }
.comp-cmd-row { width: 100%; display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; border-radius: var(--kw-radius-sm); border: 1px solid transparent; background: var(--kw-surface-elevated); color: var(--kw-ink); font-size: 12px; cursor: pointer; }
.comp-cmd-row:hover { border-color: var(--kw-accent); }
.comp-kbd { font-family: var(--kw-font-mono); font-size: 10px; padding: 2px 5px; border-radius: 4px; border: 1px solid var(--kw-border); color: var(--kw-ink-muted); }
.comp-metric-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.comp-kinetic-stage { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
.comp-kinetic-row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }
.comp-mag-btn:active { transform: scale(0.95); }
.comp-kinetic-hint { font-size: 12px; color: var(--kw-ink-muted); text-align: center; }
.comp-dial-stage { display: flex; align-items: center; justify-content: center; gap: 22px; flex-wrap: wrap; }
.comp-dial-readout { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--kw-ink-muted); }
.comp-dial-readout strong { font-size: 22px; color: var(--kw-ink); font-family: var(--kw-font-mono); }
.comp-cyl-stage { display: flex; flex-direction: column; align-items: center; justify-content: space-between; perspective: 760px; }
.comp-cyl-ring { position: relative; width: 160px; height: 96px; margin-top: 8px; transform-style: preserve-3d; transition: transform 420ms var(--kw-motion-silk, ease); }
.comp-cyl-face { position: absolute; inset: 0; border: 1px solid var(--kw-accent); background: var(--kw-surface); border-radius: var(--kw-radius-sm); display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; backface-visibility: hidden; }
.comp-cyl-controls { display: flex; gap: 8px; }
.comp-story-stage { display: flex; flex-direction: column; justify-content: center; gap: 8px; }
.comp-mini-shell { display: grid; grid-template-columns: var(--kw-mini-rail, 140px) minmax(0, 1fr); gap: 12px; padding: 12px; }
.comp-mini-rail { border-right: 1px solid var(--kw-border); padding-right: 10px; display: flex; flex-direction: column; gap: 4px; font-size: 12px; }
.comp-mini-main { display: flex; flex-direction: column; justify-content: center; gap: 6px; font-size: 13px; }
.comp-mini-main span { font-size: 12px; color: var(--kw-ink-muted); }
@media (max-width: 600px) {
  .comp-metric-grid, .comp-mini-shell { grid-template-columns: minmax(0, 1fr); }
  .comp-showcase-frame { height: auto; min-height: 196px; }
}
.comp-demo-badge { font-size: 11px; color: var(--kw-accent); font-weight: 700; text-transform: uppercase; }
.comp-demo-title { font-size: 18px; font-weight: 700; margin: 4px 0; }
.comp-demo-sub { font-size: 13px; color: var(--kw-ink-muted); }
.param-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; }
.param-pill {
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  border-radius: var(--kw-radius-sm);
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}
.param-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.param-input, .param-select {
  width: 100%;
  min-width: 0;
}
.comp-degrade-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.comp-degrade-grid p { margin: 6px 0 0; font-size: 12px; color: var(--kw-ink-muted); }
.generic-root { padding: 20px; display: flex; flex-direction: column; gap: 12px; }
.generic-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; }
.generic-node { border: 1px solid var(--kw-border); background: var(--kw-surface); border-radius: var(--kw-radius-md); padding: 12px; }
.generic-node-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.generic-node-meta { margin-top: 6px; font-size: 12px; color: var(--kw-ink-muted); }

[data-reduced-motion="true"] *, [data-reduced-motion="true"] *::before, [data-reduced-motion="true"] *::after {
  animation: none !important;
  transition: none !important;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
    scroll-behavior: auto !important;
  }
}
@media (max-width: 820px) {
  .pro-shell { grid-template-columns: minmax(0, 1fr); }
  .pro-rail { border-right: none; border-bottom: 1px solid var(--kw-border); }
  .rail-items { flex-direction: row; flex-wrap: wrap; }
  .pro-grid, .kpi-strip, .sp-chapters, .bookmark-deck, .bento-grid, .comp-degrade-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
</head>
<body>
${bodyHtml}
<script>
(function () {
  var CONTROL_ORIGIN = ${safeControlOrigin};
  var CURRENT_REV = ${safeRevision};
  var PROTO = ${safeProto};
  var channelPort = null;
  var activeWebGLContexts = 0;
  var reducedMotionSim = false;
  var lowGpuSim = false;
  var prismSpeed = 0.6;
  var rafId = 0;

  function findEuElement(euId) {
    if (!euId) return null;
    return Array.from(document.querySelectorAll('[data-eu-id]')).find(function (el) {
      return el.dataset && el.dataset.euId === euId;
    }) || null;
  }

  function postTelemetry() {
    if (!channelPort) return;
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    channelPort.postMessage({
      proto: PROTO,
      rev: CURRENT_REV,
      type: 'RUNTIME_TELEMETRY',
      activeWebGLContexts: activeWebGLContexts,
      scrollProgress: Number(progress.toFixed(3))
    });
  }

  function setFallbackVisible(visible) {
    var canvas = document.getElementById('kw-prism-canvas');
    var fallback = document.getElementById('kw-prism-fallback');
    if (canvas && fallback) {
      canvas.hidden = visible;
      fallback.hidden = !visible;
      if (visible) {
        activeWebGLContexts = 0;
      }
      postTelemetry();
    }
  }

  function syncProxyElement(el) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    el.setAttribute(
      'data-3d-projected-rect',
      JSON.stringify([
        Number(rect.left.toFixed(2)),
        Number(rect.top.toFixed(2)),
        Number(rect.width.toFixed(2)),
        Number(rect.height.toFixed(2))
      ])
    );
  }

  function updateProxyRect() {
    syncProxyElement(document.getElementById('kw-prism-stage-proxy'));
    syncProxyElement(document.getElementById('kw-prism-proxy'));
  }

  // 单 Canvas WebGL 真实八面体棱镜绘制、隐藏停绘、reduced-motion 静帧与失联 300ms 降级
  var prismCanvas = document.getElementById('kw-prism-canvas');
  if (prismCanvas) {
    var stage = document.getElementById('kw-prism-stage');
    if (stage && stage.dataset.rotationSpeed) {
      prismSpeed = Number(stage.dataset.rotationSpeed) || 0.6;
    }
    var gl = null;
    try {
      gl = prismCanvas.getContext('webgl2', { antialias: true, alpha: false }) ||
        prismCanvas.getContext('webgl', { antialias: true, alpha: false });
    } catch (_) {
      gl = null;
    }
    if (gl) {
      activeWebGLContexts = 1;
      prismCanvas.addEventListener('webglcontextlost', function (ev) {
        ev.preventDefault();
        setFallbackVisible(true);
      });

      var vsSrc = [
        'attribute vec3 aPos;',
        'attribute vec3 aCol;',
        'uniform float uAngle;',
        'varying vec3 vCol;',
        'void main() {',
        '  float c = cos(uAngle);',
        '  float s = sin(uAngle);',
        '  vec3 p = vec3(aPos.x * c - aPos.z * s, aPos.y, aPos.x * s + aPos.z * c);',
        '  float tilt = 0.35;',
        '  float ct = cos(tilt); float st = sin(tilt);',
        '  vec3 r = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);',
        '  float depth = 2.4 - r.z * 0.55;',
        '  gl_Position = vec4(r.x / depth * 1.45, r.y / depth * 1.65, r.z * 0.2, 1.0);',
        '  vCol = aCol * (0.78 + 0.22 * (r.z + 1.0));',
        '}'
      ].join('\\n');
      var fsSrc = [
        'precision mediump float;',
        'varying vec3 vCol;',
        'void main() { gl_FragColor = vec4(vCol, 1.0); }'
      ].join('\\n');

      var compileShader = function (type, source) {
        var sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
      var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
      var program = null;
      var vbo = null;
      var uAngleLoc = null;
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);
            uAngleLoc = gl.getUniformLocation(program, 'uAngle');
            var top = [0, 0.92, 0], bot = [0, -0.92, 0];
            var ring = [[0.78, 0, 0], [0, 0, 0.78], [-0.78, 0, 0], [0, 0, -0.78]];
            var palette = [
              [0.23, 0.51, 0.96], [0.38, 0.65, 0.98], [0.16, 0.36, 0.78], [0.52, 0.75, 0.99],
              [0.14, 0.28, 0.62], [0.29, 0.48, 0.88], [0.19, 0.34, 0.72], [0.42, 0.62, 0.94]
            ];
            var verts = [];
            for (var i = 0; i < 4; i++) {
              var a = ring[i], b = ring[(i + 1) % 4];
              var cTop = palette[i], cBot = palette[i + 4];
              verts.push(top[0], top[1], top[2], cTop[0], cTop[1], cTop[2], a[0], a[1], a[2], cTop[0], cTop[1], cTop[2], b[0], b[1], b[2], cTop[0], cTop[1], cTop[2]);
              verts.push(bot[0], bot[1], bot[2], cBot[0], cBot[1], cBot[2], b[0], b[1], b[2], cBot[0], cBot[1], cBot[2], a[0], a[1], a[2], cBot[0], cBot[1], cBot[2]);
            }
            vbo = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
            var aPos = gl.getAttribLocation(program, 'aPos');
            var aCol = gl.getAttribLocation(program, 'aCol');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
            gl.enableVertexAttribArray(aCol);
            gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 24, 12);
            gl.enable(gl.DEPTH_TEST);
          }
        }
      }

      var phase = 0.45;
      var renderFrame = function () {
        if (gl.isContextLost()) {
          rafId = 0;
          return;
        }
        var mql = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var effectiveSpeed = (reducedMotionSim || mql) ? 0 : prismSpeed;
        var rect = prismCanvas.getBoundingClientRect();
        var visibleNow = !document.hidden && !lowGpuSim && !prismCanvas.hidden && prismCanvas.isConnected && rect.width > 0 && rect.height > 0;
        if (visibleNow) {
          phase += effectiveSpeed * 0.015;
          gl.viewport(0, 0, prismCanvas.width, prismCanvas.height);
          gl.clearColor(0.05, 0.07, 0.12, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          if (program && vbo) {
            gl.useProgram(program);
            if (uAngleLoc) gl.uniform1f(uAngleLoc, phase);
            gl.drawArrays(gl.TRIANGLES, 0, 24);
          }
          updateProxyRect();
        }
        if (effectiveSpeed > 0 && !lowGpuSim && !prismCanvas.hidden) {
          rafId = requestAnimationFrame(renderFrame);
        } else {
          rafId = 0;
        }
      };
      renderFrame();
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && !lowGpuSim && !rafId) {
          renderFrame();
        }
      });
    } else {
      setFallbackVisible(true);
    }
    updateProxyRect();
  }

  // Pro Workbench 真实交互：命令面板 + 焦点归还
  var cmdTrigger = document.getElementById('kw-cmd-trigger');
  var cmdDialog = document.getElementById('kw-cmd-dialog');
  var cmdClose = document.getElementById('kw-cmd-close');
  var cmdInput = document.getElementById('kw-cmd-input');
  function closeCmd() {
    if (!cmdDialog) return;
    cmdDialog.hidden = true;
    cmdDialog.setAttribute('data-state', 'closed');
    cmdDialog.setAttribute('data-fsm-state', 'closed');
    if (cmdTrigger) {
      cmdTrigger.setAttribute('aria-expanded', 'false');
      cmdTrigger.focus();
    }
  }
  if (cmdTrigger && cmdDialog) {
    cmdTrigger.addEventListener('click', function () {
      cmdDialog.hidden = false;
      cmdDialog.setAttribute('data-state', 'open');
      cmdDialog.setAttribute('data-fsm-state', 'open');
      cmdTrigger.setAttribute('aria-expanded', 'true');
      if (cmdInput) cmdInput.focus();
    });
    if (cmdClose) cmdClose.addEventListener('click', closeCmd);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !cmdDialog.hidden) {
        closeCmd();
      }
    });
  }

  // 数据表过滤
  var tableFilter = document.getElementById('kw-table-filter');
  var tableBody = document.getElementById('kw-table-body');
  if (tableFilter && tableBody) {
    tableFilter.addEventListener('input', function () {
      var q = String(tableFilter.value || '').trim().toLowerCase();
      var rows = Array.from(tableBody.querySelectorAll('tr'));
      var visibleCount = 0;
      rows.forEach(function (row) {
        var key = String(row.getAttribute('data-row-key') || '').toLowerCase();
        var show = q.length === 0 || key.includes(q);
        row.hidden = !show;
        if (show) visibleCount += 1;
      });
      var panel = findEuElement('eu-pro-data-panel');
      if (panel) {
        var nextState = q.length === 0 ? 'all' : (visibleCount > 0 ? 'filtered' : 'empty');
        panel.setAttribute('data-state', nextState);
        panel.setAttribute('data-fsm-state', nextState);
      }
    });
  }

  // 异步工单表单校验
  var asyncForm = document.getElementById('kw-async-form');
  var formFeedback = document.getElementById('kw-form-feedback');
  var titleInput = document.getElementById('kw-ticket-title');
  if (asyncForm && formFeedback && titleInput) {
    asyncForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var val = String(titleInput.value || '').trim();
      asyncForm.setAttribute('data-state', 'validating');
      asyncForm.setAttribute('data-fsm-state', 'validating');
      formFeedback.textContent = '状态：validating';
      setTimeout(function () {
        if (val.length < 4) {
          asyncForm.setAttribute('data-state', 'invalid');
          asyncForm.setAttribute('data-fsm-state', 'invalid');
          formFeedback.textContent = '状态：invalid（标题需不少于 4 个字符）';
          titleInput.focus();
        } else {
          asyncForm.setAttribute('data-state', 'submitted');
          asyncForm.setAttribute('data-fsm-state', 'submitted');
          formFeedback.textContent = '状态：submitted（已提交本地校验）';
        }
      }, 60);
    });
  }

  // 单组件 Playground 局部参数控件实时绑定（严格作用域隔离，不修改全局/body 样式）
  var compDemo = document.getElementById('kw-comp-demo');
  document.querySelectorAll('[data-kaiwu-param]').forEach(function (ctrl) {
    var syncParam = function () {
      var key = ctrl.getAttribute('data-kaiwu-param');
      if (!key) return;
      var value = ctrl.type === 'checkbox' ? String(Boolean(ctrl.checked)) : String(ctrl.value);
      var out = Array.from(document.querySelectorAll('[data-param-val]')).find(function (node) {
        return node.getAttribute('data-param-val') === key;
      });
      if (out) out.textContent = value;
      if (compDemo && ctrl.type === 'range') {
        var min = Number(ctrl.min || 0);
        var max = Number(ctrl.max || 100);
        var ratio = max > min ? (Number(ctrl.value) - min) / (max - min) : 0.5;
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        compDemo.style.borderColor = ratio > 0.65 ? 'var(--kw-accent)' : 'var(--kw-border)';
        if (!reduced && !reducedMotionSim) {
          compDemo.style.transform = 'perspective(800px) rotateX(' + ((ratio - 0.5) * 8).toFixed(2) + 'deg)';
        }
      }
    };
    ctrl.addEventListener('input', syncParam);
    ctrl.addEventListener('change', syncParam);
  });

  // 导轨邻近缩放（监听整个 eu-pro-nav-rail 区域，确保指针在导轨任意位置均可调制相邻导航项并在移出时复位）
  var proxRail = document.getElementById('kw-prox-rail');
  var navRailEl = findEuElement('eu-pro-nav-rail') || proxRail;
  if (proxRail && navRailEl) {
    var navBtns = Array.from(proxRail.querySelectorAll('.rail-item'));
    var applyProximity = function (clientY) {
      if (reducedMotionSim) return;
      navBtns.forEach(function (btn, idx) {
        var r = btn.getBoundingClientRect();
        var dy = clientY - (r.top + r.height / 2);
        var dist = Math.abs(dy);
        var falloff = Math.max(0.25, 1 - dist / 420);
        var scale = 1 + (0.04 + falloff * 0.1) * (1 - idx * 0.05);
        btn.style.transform = 'scale(' + scale.toFixed(3) + ')';
      });
    };
    navRailEl.addEventListener('mouseenter', function (ev) { applyProximity(ev.clientY); });
    navRailEl.addEventListener('mousemove', function (ev) { applyProximity(ev.clientY); });
    navRailEl.addEventListener('mouseleave', function () {
      navBtns.forEach(function (btn) { btn.style.transform = ''; });
    });
  }

  // 磁吸文件夹键盘与点击切换（同时覆盖 Pro 工作台与单组件 Playground）
  var folderEl = findEuElement('eu-pro-folder-shelf') || document.getElementById('kw-comp-folder');
  if (folderEl) {
    var toggleFolder = function () {
      var pressed = folderEl.getAttribute('aria-pressed') === 'true';
      folderEl.setAttribute('aria-pressed', pressed ? 'false' : 'true');
    };
    folderEl.addEventListener('click', toggleFolder);
    folderEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleFolder();
      }
    });
  }

  // 单组件 Playground 专属微交互：命令过滤、弹性开关、3D 圆柱轮播
  var compCmdFilter = document.getElementById('kw-comp-cmd-filter');
  var compCmdList = document.getElementById('kw-comp-cmd-list');
  if (compCmdFilter && compCmdList) {
    compCmdFilter.addEventListener('input', function () {
      var q = String(compCmdFilter.value || '').trim().toLowerCase();
      compCmdList.querySelectorAll('.comp-cmd-row').forEach(function (btn) {
        var hay = String(btn.getAttribute('data-cmd') || btn.textContent || '').toLowerCase();
        btn.hidden = q.length > 0 && !hay.includes(q);
      });
    });
  }
  var kineticToggle = document.getElementById('kw-kinetic-toggle');
  if (kineticToggle) {
    kineticToggle.addEventListener('click', function () {
      var checked = kineticToggle.getAttribute('aria-checked') === 'true';
      kineticToggle.setAttribute('aria-checked', checked ? 'false' : 'true');
      kineticToggle.textContent = '弹性开关：' + (checked ? '关' : '开');
    });
  }
  var cylRing = document.getElementById('kw-cyl-ring');
  var cylPrev = document.getElementById('kw-cyl-prev');
  var cylNext = document.getElementById('kw-cyl-next');
  var cylIdx = 0;
  if (cylRing) {
    var rotateCyl = function (delta) {
      cylIdx += delta;
      cylRing.style.transform = 'rotateY(' + (cylIdx * -90) + 'deg)';
    };
    if (cylPrev) cylPrev.addEventListener('click', function () { rotateCyl(-1); });
    if (cylNext) cylNext.addEventListener('click', function () { rotateCyl(1); });
  }

  // Halo 旋钮键盘交互
  var dial = document.getElementById('kw-halo-dial');
  var knob = document.getElementById('kw-halo-knob');
  var dialVal = document.getElementById('kw-dial-val');
  if (dial && knob && dialVal) {
    dial.addEventListener('keydown', function (ev) {
      var cur = Number(dial.getAttribute('aria-valuenow') || '0');
      if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') cur = Math.min(12, cur + 1);
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') cur = Math.max(-12, cur - 1);
      else return;
      ev.preventDefault();
      dial.setAttribute('aria-valuenow', String(cur));
      knob.style.transform = 'rotate(' + (cur * 10) + 'deg)';
      dialVal.textContent = (cur > 0 ? '+' + cur : String(cur)) + ' dB';
    });
  }

  // 滚动单调进度更新
  function updateScrollChapters() {
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    document.querySelectorAll('[data-scroll-chapter]').forEach(function (el) {
      el.setAttribute('data-scroll-progress', p.toFixed(3));
    });
    updateProxyRect();
    postTelemetry();
  }
  window.addEventListener('scroll', updateScrollChapters, { passive: true });
  window.addEventListener('resize', updateProxyRect);

  var jumpBtn = document.getElementById('kw-jump-prism');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', function () {
      var stageEl = document.getElementById('kw-prism-stage');
      if (stageEl) stageEl.scrollIntoView({ behavior: reducedMotionSim ? 'auto' : 'smooth' });
    });
  }

  // 点击任意 data-eu-id 通知父工作台
  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    var euEl = target.closest('[data-eu-id]');
    if (!euEl || !channelPort) return;
    var euId = euEl.dataset.euId;
    if (euId) {
      channelPort.postMessage({
        proto: PROTO,
        rev: CURRENT_REV,
        type: 'SELECT_EU',
        euId: euId
      });
    }
  });

  function applyParams(euId, params) {
    var el = findEuElement(euId);
    if (el) {
      Object.entries(params).forEach(function (entry) {
        var key = entry[0];
        var val = entry[1];
        if (key === 'railExpandedPx') el.style.setProperty('--kw-rail-width', val + 'px');
        if (key === 'flapTilt') el.style.setProperty('--kw-flap-tilt', val + 'deg');
        if (key === 'sheetLift') el.style.setProperty('--kw-sheet-lift', val + 'px');
        if (key === 'density') el.setAttribute('data-density', String(val));
        if (key === 'blurPx') el.style.setProperty('--kw-cmd-blur', val + 'px');
        if (key === 'hoverLift') el.style.setProperty('--kw-hover-lift', val + 'px');
        if (key === 'rotateX') el.style.setProperty('--kw-rotate-x', val + 'deg');
        if (key === 'columns') el.style.setProperty('--kw-bento-cols', String(val));
        if (key === 'gapPx') el.style.setProperty('--kw-bento-gap', val + 'px');
        if (key === 'auraIntensity') el.style.setProperty('--kw-aura', String(val));
        if (key === 'rotationSpeed') {
          prismSpeed = Number(val) || 0;
          var sp = document.getElementById('kw-prism-speed');
          if (sp) sp.textContent = prismSpeed.toFixed(1) + ' rad/s';
        }
        if (key === 'metalness' || key === 'roughness') {
          el.dataset[key] = String(val);
          var st = document.getElementById('kw-prism-stats');
          if (st) {
            st.textContent = '1 Context · Metal ' + Number(el.dataset.metalness || 0.65).toFixed(2) + ' · Rough ' + Number(el.dataset.roughness || 0.25).toFixed(2);
          }
        }
        if (key === 'gainDb' && dial && knob && dialVal) {
          var g = Number(val);
          dial.setAttribute('aria-valuenow', String(g));
          knob.style.transform = 'rotate(' + (g * 10) + 'deg)';
          dialVal.textContent = (g > 0 ? '+' + g : String(g)) + ' dB';
        }
        if (key === 'showShortcuts') {
          document.querySelectorAll('.comp-kbd').forEach(function (kEl) { kEl.hidden = !Boolean(val); });
        }
        if (key === 'compact') {
          document.querySelectorAll('.metric-card').forEach(function (cEl) { cEl.classList.toggle('is-compact', Boolean(val)); });
        }
        if (key === 'radiusPx' && compDemo) {
          compDemo.style.setProperty('--kw-cyl-r', Math.min(130, Math.max(70, Math.round(Number(val) * 0.45))) + 'px');
        }
        if (key === 'activeIndex' && cylRing) {
          cylIdx = Number(val) || 0;
          cylRing.style.transform = 'rotateY(' + (cylIdx * -90) + 'deg)';
        }
      });
    }
    // 同步单组件舞台的参数胶囊、输入控件与专属演示容器
    var compFolder = document.getElementById('kw-comp-folder');
    var compDeck = document.getElementById('kw-comp-deck');
    var compBento = document.getElementById('kw-comp-bento');
    Object.entries(params).forEach(function (entry) {
      var key = entry[0];
      var val = entry[1];
      if (compFolder && key === 'flapTilt') compFolder.style.setProperty('--kw-flap-tilt', val + 'deg');
      if (compFolder && key === 'sheetLift') compFolder.style.setProperty('--kw-sheet-lift', val + 'px');
      if (compDeck && key === 'hoverLift') compDeck.style.setProperty('--kw-hover-lift', val + 'px');
      if (compDeck && key === 'rotateX') compDeck.style.setProperty('--kw-rotate-x', val + 'deg');
      if (compBento && key === 'columns') compBento.style.setProperty('--kw-bento-cols', String(val));
      if (compBento && key === 'gapPx') compBento.style.setProperty('--kw-bento-gap', val + 'px');
      if (compDemo && key === 'railExpandedPx') compDemo.style.setProperty('--kw-mini-rail', Math.min(180, Math.max(64, Math.round(Number(val) * 0.7))) + 'px');
      if (compDemo && key === 'blurPx') compDemo.style.setProperty('--kw-cmd-blur', val + 'px');
      if (compDemo && key === 'auraIntensity') compDemo.style.setProperty('--kw-aura', String(val));
      var valEl = Array.from(document.querySelectorAll('[data-param-val]')).find(function (node) {
        return node.getAttribute('data-param-val') === key;
      });
      if (valEl) valEl.textContent = String(val);
      var ctrlEl = Array.from(document.querySelectorAll('[data-kaiwu-param]')).find(function (node) {
        return node.getAttribute('data-kaiwu-param') === key;
      });
      if (ctrlEl) {
        if (ctrlEl.type === 'checkbox') ctrlEl.checked = Boolean(val);
        else ctrlEl.value = String(val);
      }
    });
  }

  var handshakeConfirmed = false;

  function bindChannelPort(port, sendAckOnPort) {
    if (channelPort) {
      try { channelPort.close(); } catch (_) {}
    }
    channelPort = port;
    channelPort.onmessage = function (ev) {
      var msg = ev.data;
      if (!msg || typeof msg !== 'object' || msg.proto !== PROTO) return;
      if (msg.type === 'HANDSHAKE_INIT') {
        if (typeof msg.rev === 'string' && msg.rev.length > 0) {
          CURRENT_REV = msg.rev;
        }
        handshakeConfirmed = true;
        postTelemetry();
        return;
      }
      if (msg.type === 'HIGHLIGHT_EU') {
        document.querySelectorAll('[data-kw-highlighted="true"]').forEach(function (n) {
          n.removeAttribute('data-kw-highlighted');
        });
        var found = findEuElement(msg.euId);
        if (found) found.setAttribute('data-kw-highlighted', 'true');
      } else if (msg.type === 'SET_PARAMS' && msg.euId && msg.params) {
        applyParams(msg.euId, msg.params);
      } else if (msg.type === 'SET_SIMULATION') {
        if (msg.theme === 'light' || msg.theme === 'dark') {
          document.documentElement.setAttribute('data-theme', msg.theme);
        }
        reducedMotionSim = Boolean(msg.reducedMotion);
        document.documentElement.setAttribute('data-reduced-motion', reducedMotionSim ? 'true' : 'false');
        lowGpuSim = Boolean(msg.lowGpu);
        setFallbackVisible(lowGpuSim);
        updateProxyRect();
      }
    };
    if (sendAckOnPort) {
      handshakeConfirmed = true;
      channelPort.postMessage({
        proto: PROTO,
        rev: CURRENT_REV,
        type: 'HANDSHAKE_ACK'
      });
      postTelemetry();
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== CONTROL_ORIGIN) return;
    var data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.proto !== PROTO || data.type !== 'HANDSHAKE_INIT') return;
    var port = event.ports && event.ports[0];
    if (!port) return;
    if (typeof data.rev === 'string' && data.rev.length > 0) {
      CURRENT_REV = data.rev;
    }
    bindChannelPort(port, true);
  });

  // 在无 allow-same-origin 的严格沙箱 iframe 中，window.origin 为不透明源 "null"；
  // 此时由预览端向精确 CONTROL_ORIGIN 的父窗口移交 MessageChannel port2，避免父->子 targetOrigin 冲突且绝不使用 "*"。
  function initiateSandboxHandshake(attempt) {
    if (handshakeConfirmed || !window.parent || window.parent === window) return;
    if (window.origin !== 'null') return;
    try {
      var ch = new MessageChannel();
      bindChannelPort(ch.port1, false);
      window.parent.postMessage(
        {
          proto: PROTO,
          rev: CURRENT_REV,
          type: 'HANDSHAKE_ACK'
        },
        CONTROL_ORIGIN,
        [ch.port2]
      );
    } catch (_) {
      return;
    }
    if (attempt < 5) {
      setTimeout(function () {
        if (!handshakeConfirmed) {
          initiateSandboxHandshake(attempt + 1);
        }
      }, 90);
    }
  }

  if (window.origin === 'null' && window.parent && window.parent !== window) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        initiateSandboxHandshake(1);
      });
    } else {
      initiateSandboxHandshake(1);
    }
  }
})();
</script>
</body>
</html>`;
}
