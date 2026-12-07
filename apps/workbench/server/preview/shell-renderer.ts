import type { ComponentManifest, EUContractGraph, EUContractNode, ParamValue } from '@kaiwu/core-contracts';
import { escapeHtmlAttr, escapeHtmlText } from '../security.js';

export function getNodeParams(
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

export function renderProWorkbenchBody(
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

export function renderGenericContractBody(contract: EUContractGraph): string {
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

export function renderComponentShowcaseMarkup(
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

export const PRO_LAYOUT_CSS = `.pro-shell {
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
.pro-sub { font-size: 12px; color: var(--kw-ink-muted); }`;

export const COMPONENT_CSS = `/* Component Playground */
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
.generic-node-meta { margin-top: 6px; font-size: 12px; color: var(--kw-ink-muted); }`;

export const PREVIEW_RESPONSIVE_CSS = `@media (max-width: 820px) {
  .pro-shell { grid-template-columns: minmax(0, 1fr); }
  .pro-rail { border-right: none; border-bottom: 1px solid var(--kw-border); }
  .rail-items { flex-direction: row; flex-wrap: wrap; }
  .pro-grid, .kpi-strip, .sp-chapters, .bookmark-deck, .bento-grid, .comp-degrade-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}`;
