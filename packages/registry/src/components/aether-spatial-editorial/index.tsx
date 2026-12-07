import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { clamp, useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { AetherCaseDrawings, AetherCasePlate, AetherSectionDrawing, AetherVectorFallback } from './AetherVectorFallback.js';
import {
  AETHER_CASES, AETHER_CATEGORIES, AETHER_CHAPTERS, AETHER_PARAMETERS, AETHER_PROCESS,
  aetherTuning, matchAetherCase, matchesAetherQuery, readAetherNarrative,
  type AetherCase, type AetherCategory, type AetherTuning,
} from './aether-data.js';
import {
  AETHER_LAYOUT_ORDER, AETHER_LAYOUTS, AETHER_MATERIALS, AETHER_PALETTE_ORDER, applyAetherTheme,
  isAetherLayout, isAetherPalette, type AetherLayout, type AetherPalette, type AetherTheme,
} from './aether-theme.js';
import { AETHER_INITIAL_ORBIT, mountAetherPrism, syncAetherProjection, type AetherGpuMode } from './aether-webgl.js';
import { AETHER_STYLES_CSS } from './styles.js';

export interface AetherSpatialEditorialProps {
  euId?: string; theme?: AetherTheme; palette?: AetherPalette; layout?: AetherLayout;
  semanticContent?: SemanticContentPayload; reducedMotion?: boolean; lowGpu?: boolean;
}
const usePageLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
type DialogPage = 'index' | AetherCase | null;
const layoutPaths = {
  monograph: 'M3 3h14v14H3z M7 3v14',
  matrix: 'M3 3h14v14H3z M10 3v14 M3 10h14',
  compact: 'M3 4h14 M3 8h14 M3 12h14 M3 16h14',
};

function Mark() {
  return <svg viewBox="0 0 32 32" width="33" height="33" fill="none" stroke="currentColor" strokeWidth="1.65" aria-hidden="true">
    <path d="m16 3 13 24H3L16 3Zm0 9 7.6 13.3M16 12 8.4 25.3m0 0 16-7.1" strokeLinejoin="round" />
  </svg>;
}
function Arrow({ down = false }: { down?: boolean }) {
  return <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
    <path d={down ? 'M8 2v11m-5-5 5 5 5-5' : 'M3 13 13 3M4 3h9v9'} />
  </svg>;
}

function Cover({ content, reduced, lowGpu }: { content?: SemanticContentPayload; reduced: boolean; lowGpu: boolean }) {
  const { title, summary } = readAetherNarrative(content);
  return <section id="overview" className="ae-cover" data-eu-id="eu_L2_ae_hero" data-scroll-chapter="ch-01"
    data-scroll-progress="0" aria-labelledby="ae-hero-title" tabIndex={-1}>
    <div className="ae-cover-grid">
      <div className="ae-manifesto" data-eu-id="eu_L3_ae_manifesto">
        <p className="ae-kicker"><i aria-hidden="true" /> Aether Spatial Studio</p>
        <h1 id="ae-hero-title">{title.split('\n').map((line, i) =>
          <React.Fragment key={i}>{i > 0 && '\n'}<span className={i ? 'ae-outline' : undefined}>{line}</span></React.Fragment>)}</h1>
        <p className="ae-lead">以光刻形，让空间发生。</p>
        <p id="ae-manifesto-summary" className="ae-summary">{summary}</p>
        <div className="ae-actions"><a className="ae-solid" href="#sculpture">进入雕塑舞台 <Arrow down /></a>
          <a className="ae-link" href="#projects">浏览建成案例 <Arrow /></a></div>
      </div>
      <figure className="ae-drawing" data-eu-id="eu_L3_ae_drawing">
        <div className="ae-plate-label"><strong>SECTION A—A</strong><span>折光展厅空间剖面</span></div>
        <AetherSectionDrawing />
        <figcaption className="ae-plate-label"><span>折板 · 中庭 · 入射光</span><span className="ae-ruler" aria-hidden="true" /><span>AXONOMETRIC</span></figcaption>
      </figure>
    </div>
    <div className="ae-indicators" data-eu-id="eu_L3_ae_indicators">
      <div className="ae-metric"><span>建成空间</span><strong>42 <small>座</small></strong></div>
      <div className="ae-metric ae-optical"><span>投影公差</span><div className="ae-optical-value">
        <div className="ae-reel-window"><ExactGlyphReel euId="eu_L4_ae_tolerance" value="0.08" label="投影公差 / mm" compact showControls={false}
          fontSizePx={32} reducedMotion={reduced} lowGpu={lowGpu} /></div><small>mm</small></div></div>
      <div className="ae-metric"><span>实时光影</span><strong>60 <small>fps</small></strong></div>
      <div className="ae-readout"><label htmlFor="ae-progress">阅读进度</label><output id="ae-progress-value" htmlFor="ae-progress">0%</output>
        <progress id="ae-progress" max="100" value="0" /></div>
    </div>
  </section>;
}

function PrismLab({ palette, tuning, selectMaterial, setTuning, reduced, lowGpu, hostRef }: {
  palette: AetherPalette; tuning: AetherTuning; selectMaterial: (p: AetherPalette) => void;
  setTuning: React.Dispatch<React.SetStateAction<AetherTuning>>; reduced: boolean; lowGpu: boolean;
  hostRef: React.RefObject<HTMLDivElement | null>;
}) {
  const binding = useId();
  const [mode, setMode] = useState<AetherGpuMode>('unavailable');
  const [orbit, setOrbit] = useState(AETHER_INITIAL_ORBIT);
  const [spinAtRest, setSpinAtRest] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const controller = useRef<ReturnType<typeof mountAetherPrism> | null>(null);
  const current = useRef({ palette, tuning, reduced, lowGpu, dragging, orbit });
  usePageLayout(() => {
    current.current = { palette, tuning, reduced, lowGpu, dragging, orbit };
    controller.current?.update();
  }, [palette, tuning, reduced, lowGpu, dragging, orbit]);
  usePageLayout(() => {
    if (!hostRef.current) return;
    const prism = mountAetherPrism(hostRef.current, binding, () => current.current, (next, spin) => {
      setMode(next); setSpinAtRest(spin);
    });
    controller.current = prism;
    return () => { controller.current = null; prism.dispose(); };
  }, [binding, hostRef]);
  function rotate(dx: number, dy: number) {
    setOrbit((p) => ({ yaw: p.yaw + dx, pitch: clamp(p.pitch + dy, -1.3, 1.3) }));
  }
  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null; setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }
  const fallbackOrbit = useMemo(() => ({ yaw: orbit.yaw + spinAtRest, pitch: orbit.pitch }), [orbit, spinAtRest]);
  const fallback = mode !== 'webgl';
  return <section id="sculpture" className="ae-chapter" data-eu-id="eu_L2_ae_sculpture" data-eu-mutable="LOCKED"
    data-scroll-chapter="ch-02" data-scroll-progress="0" aria-labelledby="ae-sculpture-title" tabIndex={-1}>
    <div className="ae-section-head"><div><p className="ae-kicker">Interactive sculpture</p>
      <h2 id="ae-sculpture-title">光落在截面上。</h2></div>
      <p>旋转棱晶，沿开口观察内核，再用同一束光比较四种建筑表面。</p></div>
    <div className="ae-studio-grid">
      <figure className="ae-figure">
        <div className="ae-plate-label"><strong>PRISM / CUTAWAY</strong><span>晶壳与内核</span></div>
        <div id="ae-prism-view" ref={hostRef} className="ae-prism" role="img" tabIndex={0}
          aria-label={'可旋转的双核建筑棱晶，' + AETHER_MATERIALS[palette].label} aria-describedby="ae-gesture"
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown" data-eu-role="3d_stage"
          data-eu-id="eu_L3_ae_prism_canvas" data-eu-3d-proxy="eu_L3_ae_prism_canvas"
          data-spatial-tier="DOM_SYNCED_3D" data-render-budget-tier="shader_single_pass" data-gpu-fallback={fallback}
          data-active-material={palette} data-yaw={orbit.yaw} data-pitch={orbit.pitch}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; setDragging(true);
          }}
          onPointerMove={(e) => {
            const anchor = drag.current;
            if (!anchor || anchor.id !== e.pointerId) return;
            rotate((e.clientX - anchor.x) * .011, (e.clientY - anchor.y) * .011);
            anchor.x = e.clientX; anchor.y = e.clientY;
          }}
          onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
          onKeyDown={(e) => {
            const delta: Record<string, [number, number]> = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, -.14], ArrowDown: [0, .14] };
            const step = delta[e.key]; if (step) { e.preventDefault(); rotate(...step); }
          }}>
          <AetherVectorFallback orbit={fallbackOrbit} tuning={tuning} palette={palette} />
        </div>
        <figcaption className="ae-plate-label"><strong>{fallback ? '矢量剖面 A—A' : 'WebGL2 · 132 面'}</strong><span id="ae-gesture">拖动或使用方向键旋转</span></figcaption>
      </figure>
      <div className="ae-lab" data-eu-id="eu_L3_ae_material_lab" role="region" aria-labelledby="ae-material-title">
        <div className="ae-lab-heading"><p className="ae-kicker">Material lab</p><h3 id="ae-material-title">材质与光影实验室</h3></div>
        <div className="ae-presets" data-eu-id="eu_L4_ae_presets" role="group" aria-label="建筑材质预设">
          {AETHER_PALETTE_ORDER.map((p) => <button type="button" key={p} data-material={p} title={AETHER_MATERIALS[p].finish}
            aria-pressed={palette === p} onClick={() => selectMaterial(p)}>
            <i className="ae-swatch" style={{ background: AETHER_MATERIALS[p].metalInk }} aria-hidden="true" />{AETHER_MATERIALS[p].label}</button>)}
        </div>
        <div className="ae-parameters" data-eu-id="eu_L4_ae_parameters" role="group" aria-label="棱晶物理参数">
          {AETHER_PARAMETERS.map(({ id, label, unit, min, max, step }) => <div className="ae-parameter" key={id}>
            <label htmlFor={'ae-' + id}>{label}</label><output htmlFor={'ae-' + id}>{tuning[id]}{unit}</output>
            <input id={'ae-' + id} name={id} type="range" min={min} max={max} step={step} value={tuning[id]}
              aria-valuetext={tuning[id] + unit} onChange={(e) => {
                const value = e.currentTarget.valueAsNumber; setTuning((p) => ({ ...p, [id]: value }));
              }} /></div>)}
        </div>
        <div className="ae-gpu"><span className="ae-gpu-state" role="status">{fallback ? '建筑剖面' : '实时渲染'}</span>
          <button type="button" id="ae-gpu-toggle" data-eu-id="eu_L4_ae_gpu_mode" aria-pressed={fallback}
            aria-controls="ae-prism-view" disabled={mode === 'low-gpu'} onClick={() => controller.current?.toggle()}>
            {mode === 'low-gpu' ? '低功耗视图' : fallback ? '重新连接 GPU' : '模拟 GPU 失联'}</button></div>
      </div>
    </div>
  </section>;
}

function Gallery({ prefix, open }: { prefix: string; open: (item: AetherCase, from: HTMLElement) => void }) {
  const [category, setCategory] = useState<AetherCategory>('all'), [query, setQuery] = useState('');
  const visible = AETHER_CASES.filter(p => (category === 'all' || p.category === category) && matchAetherCase(p, query));
  return <section id="projects" className="ae-chapter ae-gallery" data-eu-id="eu_L2_ae_gallery" data-eu-mutable="LOCKED"
    data-scroll-chapter="ch-03" data-scroll-progress="0" aria-labelledby="ae-gallery-title" tabIndex={-1}>
    <div className="ae-section-head"><div><p className="ae-kicker">Built precedents</p><h2 id="ae-gallery-title">空间作品集</h2></div>
      <p>六座建成空间，三种设计命题。查阅项目剖面、尺度与设计方法。</p></div>
    <div className="ae-gallery-tools" data-eu-id="eu_L3_ae_gallery_tools">
      <div role="group" aria-label="项目类型" className="ae-categories">{(Object.keys(AETHER_CATEGORIES) as AetherCategory[]).map((id) =>
        <button type="button" key={id} data-category={id} aria-controls="ae-case-grid" aria-pressed={category === id}
          onClick={() => setCategory(id)}>{AETHER_CATEGORIES[id]}</button>)}</div>
      <label className="ae-search"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor">
        <circle cx="8" cy="8" r="5.5" /><path d="m12 12 5 5" /></svg>
        <input type="search" id="ae-gallery-search" aria-label="搜索项目、城市或设计方" placeholder="搜索项目、城市或设计方"
          aria-controls="ae-case-grid" value={query} onChange={(e) => setQuery(e.currentTarget.value)} /></label>
    </div>
    <p className="ae-result-count" role="status">{visible.length} 个项目</p>
    <div className="ae-case-grid" id="ae-case-grid" data-eu-id="eu_L3_ae_case_index" data-visible-count={visible.length} data-category={category}>
      {visible.map(item => <article key={item.id} data-case={item.id}><button className="ae-case" type="button"
        aria-haspopup="dialog" aria-controls="ae-dialog" onClick={(e) => open(item, e.currentTarget)}>
        <AetherCasePlate id={item.id} prefix={prefix} />
        <span className="ae-case-copy"><span className="ae-case-meta">{AETHER_CATEGORIES[item.category]} <span> / </span> {item.year}</span>
          <strong>{item.title}</strong><span className="ae-case-meta">{item.city} · {item.areaLabel} {item.area}</span></span>
        <span className="ae-case-arrow" aria-hidden="true"><Arrow /></span>
      </button></article>)}
      {!visible.length && <div className="ae-empty"><p>没有符合条件的项目。</p>
        <button type="button" onClick={() => { setCategory('all'); setQuery(''); }}>清除筛选</button></div>}
    </div>
  </section>;
}

function Commission({ notify }: { notify: (message: string) => void }) {
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (key: string) => String(data.get(key) ?? '').trim();
    for (const key of ['name', 'city', 'scope']) {
      if (field(key)) continue;
      const input = event.currentTarget.elements.namedItem(key) as HTMLInputElement | HTMLTextAreaElement;
      input.setCustomValidity('请填写此栏。'); input.reportValidity(); return;
    }
    const date = new Date().toLocaleDateString('zh-CN');
    const text = ['Aether Spatial Studio · 空间设计委托书', date, '', '委托人　' + field('name'), '联系邮箱　' + field('email'),
      '项目类型　' + field('type'), '项目城市　' + field('city'), '', '项目目标与要求', field('scope')].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' }));
    const city = field('city').replace(/[\\/:*?"<>|]/g, '-');
    setFile({ url, name: 'Aether-' + city + '-空间设计委托书.txt' });
    notify('已生成' + field('city') + '项目的设计委托书。');
  }
  return <section id="commission" className="ae-chapter" data-eu-id="eu_L2_ae_commission" data-scroll-chapter="ch-04"
    data-scroll-progress="0" aria-labelledby="ae-process-title" tabIndex={-1}>
    <div className="ae-section-head"><div><p className="ae-kicker">Design to delivery</p><h2 id="ae-process-title">从场地到建成。</h2></div>
      <p>四个阶段把空间策略变成可加工、可安装、可维护的设计。</p></div>
    <ol className="ae-process" data-eu-id="eu_L3_ae_process">
      {AETHER_PROCESS.map(([code, name, detail], i) => <li key={code}><span>{String(i + 1).padStart(2, '0')} / {code}</span><h3>{name}</h3><p>{detail}</p></li>)}
    </ol>
    <div className="ae-commission-grid">
      <div><p className="ae-kicker">Commission an environment</p><h2 id="ae-brief-title">开启空间委托。</h2>
        <p className="ae-summary">写下项目地点与目标，生成一份可保存、可传阅的设计委托书。</p></div>
      <form id="ae-brief-form" data-eu-id="eu_L3_ae_brief_form" aria-labelledby="ae-brief-title" onSubmit={generate}
        data-state={file ? 'ready' : 'draft'} onChange={(e) => {
          const input = e.nativeEvent.target;
          if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement) input.setCustomValidity('');
          setFile(null);
        }}>
        <div className="ae-form-grid">
          <label>姓名<input name="name" required maxLength={80} autoComplete="name" /></label>
          <label>电子邮箱<input type="email" name="email" required maxLength={254} autoComplete="email" /></label>
          <label>项目类型<select name="type" required defaultValue=""><option value="">请选择</option>
            {Object.entries(AETHER_CATEGORIES).filter(([id]) => id !== 'all').map(([id, name]) => <option key={id}>{name}</option>)}<option>其他空间</option></select></label>
          <label>项目城市<input name="city" required maxLength={80} autoComplete="address-level2" /></label>
        </div>
        <label>项目目标与要求<textarea name="scope" required maxLength={1600} rows={3} placeholder="开放时间、场地面积与期望的空间体验" /></label>
        <div className="ae-actions"><button className="ae-solid" type="submit">生成委托书 <Arrow /></button>
          <div data-eu-id="eu_L4_ae_submission" role="status">{file && <a id="ae-brief-download" className="ae-link" href={file.url} download={file.name}>下载委托书 <Arrow down /></a>}</div>
        </div>
      </form>
    </div>
  </section>;
}

function SpatialDialog({ page, prefix, close, setPage, jump }: {
  page: DialogPage; prefix: string; close: () => void; setPage: (page: DialogPage) => void; jump: (id: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  usePageLayout(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!page) { if (dialog.open) dialog.close(); return; }
    if (!dialog.open) dialog.showModal();
    if (page === 'index') { setQuery(''); search.current?.focus(); }
    else dialog.querySelector<HTMLButtonElement>('#ae-dialog-close')?.focus();
  }, [page]);
  function handleKeys(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]'));
    const end = event.shiftKey ? controls[0] : controls.at(-1);
    if (document.activeElement === end) {
      event.preventDefault(); (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  }
  const chapters = AETHER_CHAPTERS.filter((c) => matchesAetherQuery(query, c.id + ' ' + c.label));
  const cases = AETHER_CASES.filter((c) => matchAetherCase(c, query));
  return <dialog ref={ref} className="ae-dialog" id="ae-dialog" data-eu-id="eu_L1_ae_dialog" data-state={page ? 'open' : 'closed'}
    aria-modal="true" aria-labelledby="ae-dialog-title" onKeyDown={handleKeys} onCancel={(e) => { e.preventDefault(); close(); }}
    onClick={(e) => { if (e.target === e.currentTarget) {
      const { left, right, top, bottom } = e.currentTarget.getBoundingClientRect();
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) close();
    } }}>
    <div className="ae-dialog-head"><div><p className="ae-kicker">{page && page !== 'index' ? AETHER_CATEGORIES[page.category] : 'Studio index'}</p>
      <h2 id="ae-dialog-title">{page && page !== 'index' ? page.title : '章节与作品速览'}</h2></div>
      <button id="ae-dialog-close" type="button" onClick={close} aria-label="关闭弹窗">关闭</button></div>
    {page === 'index' && <><input className="ae-cmd-search" type="search" ref={search} aria-label="检索章节、作品或地点" placeholder="检索章节、作品或地点"
      value={query} onChange={(e) => setQuery(e.currentTarget.value)} onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        if (chapters[0]) jump(chapters[0].id); else if (cases[0]) setPage(cases[0]);
      }} />
      <ul className="ae-command-list">
        {chapters.map((c) => <li key={c.id}><button type="button" onClick={() => jump(c.id)}><span>{c.label}</span><small>章节 <Arrow down /></small></button></li>)}
        {cases.map((c) => <li key={c.id}><button type="button" onClick={() => setPage(c)}><span>{c.title}</span><small>{c.city} <Arrow /></small></button></li>)}
        {!chapters.length && !cases.length && <li role="status">没有匹配的章节或作品。</li>}
      </ul></>}
    {page && page !== 'index' && <div className="ae-case-detail"><AetherCasePlate id={page.id} prefix={prefix} />
      <dl>{[['地点', page.city], ['建成年份', page.year], [page.areaLabel, page.area]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <p>{page.description}</p><p className="ae-credit">项目资料 · {page.credit}</p></div>}
  </dialog>;
}

function syncReading(stage: HTMLElement) {
  const page = document.scrollingElement ?? document.documentElement;
  const extent = Math.max(1, page.scrollHeight - page.clientHeight);
  const offset = clamp(window.scrollY, 0, extent), percent = Math.round(offset / extent * 100);
  const bar = stage.querySelector<HTMLProgressElement>('#ae-progress'), value = stage.querySelector('#ae-progress-value');
  if (bar && bar.value !== percent) bar.value = percent;
  if (value && value.textContent !== percent + '%') value.textContent = percent + '%';
  let active = 'overview';
  for (const chapter of stage.querySelectorAll<HTMLElement>('[data-scroll-chapter]')) {
    const rect = chapter.getBoundingClientRect();
    const start = clamp(rect.top + offset - innerHeight * .32, 0, extent - 1);
    const end = clamp(rect.bottom + offset - innerHeight * .32, start + 1, extent);
    chapter.dataset.scrollProgress = clamp((offset - start) / (end - start), 0, 1).toFixed(4);
    if (rect.top <= innerHeight * .32 || offset >= extent - 1) active = chapter.id;
  }
  return active;
}

export function AetherSpatialEditorial({ euId = 'eu_L0_ae_site', semanticContent, reducedMotion, lowGpu = false, ...props }: AetherSpatialEditorialProps) {
  const [theme, setTheme] = useState<AetherTheme>(props.theme === 'light' ? 'light' : 'dark');
  const [palette, setPalette] = useState<AetherPalette>(isAetherPalette(props.palette) ? props.palette : 'obsidian-titanium');
  const [layout, setLayout] = useState<AetherLayout>(isAetherLayout(props.layout) ? props.layout : 'monograph');
  const [tuning, setTuning] = useState(() => aetherTuning(palette));
  const [active, setActive] = useState('overview');
  const [dialogPage, setDialogPage] = useState<DialogPage>(null), [toast, setToast] = useState('');
  const opener = useRef<HTMLElement | null>(null), cmdTrigger = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLElement>(null), prism = useRef<HTMLDivElement>(null);
  const first = useRef<Map<string, DOMRect> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const prefix = useId();
  const systemReduced = useReducedMotion();
  const reduced = systemReduced || reducedMotion === true;

  const selectMaterial = useCallback((p: AetherPalette) => {
    setPalette(p); setTuning((v) => aetherTuning(p, v.speed));
  }, []);
  const changeLayout = useCallback((next: AetherLayout) => {
    if (!stage.current || stage.current.dataset.layout === next) return;
    cancelFlipAnimations(stage.current); first.current = captureChildRects(stage.current); setLayout(next);
  }, []);
  usePageLayout(() => {
    if (document.getElementById('kaiwu-aether-styles') || getComputedStyle(document.documentElement).getPropertyValue('--ae-flip-duration').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-aether-styles'; style.textContent = AETHER_STYLES_CSS; document.head.appendChild(style);
    return () => style.remove();
  }, []);
  usePageLayout(() => { if (props.theme === 'dark' || props.theme === 'light') setTheme(props.theme); }, [props.theme]);
  usePageLayout(() => { if (isAetherPalette(props.palette)) selectMaterial(props.palette); }, [props.palette, selectMaterial]);
  usePageLayout(() => { if (isAetherLayout(props.layout)) changeLayout(props.layout); }, [props.layout, changeLayout]);
  usePageLayout(() => { applyAetherTheme(document, theme, palette, layout); }, [theme, palette, layout]);
  usePageLayout(() => {
    const main = stage.current;
    if (!main) return;
    let frame: number | undefined;
    if (first.current) {
      const animated = playFlipFromRects(main, first.current, { durationMs: 200, easingCssVar: '--ae-ease', reducedMotion: reduced });
      first.current = null;
      function projectDuringFlip() {
        if (prism.current) syncAetherProjection(prism.current);
        if (main?.getAnimations({ subtree: true }).some(a => a.playState === 'running')) frame = requestAnimationFrame(projectDuringFlip);
      }
      if (animated) projectDuringFlip();
    }
    if (prism.current) syncAetherProjection(prism.current);
    return () => { if (frame !== undefined) cancelAnimationFrame(frame); cancelFlipAnimations(main); };
  }, [layout, reduced]);
  useEffect(() => {
    const html = document.documentElement;
    const observer = new MutationObserver(() => {
      if (html.dataset.theme === 'dark' || html.dataset.theme === 'light') setTheme(html.dataset.theme);
      if (isAetherPalette(html.dataset.palette) && html.dataset.palette !== root.current?.dataset.palette) selectMaterial(html.dataset.palette);
      if (isAetherLayout(html.dataset.layout)) changeLayout(html.dataset.layout);
    });
    observer.observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-palette', 'data-layout'] });
    return () => observer.disconnect();
  }, [changeLayout, selectMaterial]);
  usePageLayout(() => {
    const main = stage.current; if (!main) return;
    function read() { if (main) setActive(syncReading(main)); }
    read();
    const resize = new ResizeObserver(read);
    resize.observe(main); Array.from(main.children).forEach(child => resize.observe(child));
    window.addEventListener('scroll', read, { passive: true }); window.addEventListener('resize', read);
    return () => { resize.disconnect(); window.removeEventListener('scroll', read); window.removeEventListener('resize', read); window.clearTimeout(timer.current); };
  }, []);
  const close = useCallback(() => {
    const dialog = root.current?.querySelector<HTMLDialogElement>('#ae-dialog');
    if (dialog?.open) dialog.close();
    setDialogPage(null); opener.current?.focus({ preventScroll: true });
  }, []);
  const open = useCallback((page: Exclude<DialogPage, null>, origin: HTMLElement) => {
    opener.current = origin; setDialogPage(page);
  }, []);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((!e.metaKey && !e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      if (dialogPage) { close(); return; }
      const from = document.activeElement;
      const origin = from instanceof HTMLElement && from !== document.body ? from : cmdTrigger.current;
      if (origin) open('index', origin);
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [dialogPage, open, close]);
  function notify(message: string) {
    window.clearTimeout(timer.current); setToast(message); timer.current = window.setTimeout(() => setToast(''), 4000);
  }
  return <div ref={root} className="ae-site" data-eu-id={euId} data-eu-role="document" data-eu-mutable="SLOT_ONLY"
    data-theme={theme} data-palette={palette} data-layout={layout} data-reduced-motion={reduced}>
    <AetherCaseDrawings prefix={prefix} />
    <header className="ae-nav" data-eu-id="eu_L1_ae_nav"><div className="ae-nav-inner">
      <a className="ae-brand" href="#overview" aria-label="Aether Studio 首页"><Mark /><span>AETHER <small>STUDIO</small></span></a>
      <nav aria-label="图册章节">{AETHER_CHAPTERS.map(c => <a key={c.id} href={'#' + c.id} aria-current={active === c.id ? 'location' : undefined}>{c.label}</a>)}</nav>
      <div className="ae-toolbar">
        <button id="ae-cmd-trigger" className="ae-cmd-trigger" ref={cmdTrigger} type="button" data-eu-id="eu_L2_ae_cmd_trigger"
          aria-expanded={dialogPage !== null} aria-haspopup="dialog" aria-controls="ae-dialog" aria-keyshortcuts="Meta+K Control+K"
          onClick={(e) => open('index', e.currentTarget)}>速览 <kbd>⌘ K</kbd></button>
      </div></div></header>
    <main className="ae-stage" ref={stage} data-eu-id="eu_L1_ae_stage" data-layout={layout}>
      <Cover content={semanticContent} reduced={reduced} lowGpu={lowGpu} />
      <PrismLab palette={palette} tuning={tuning} selectMaterial={selectMaterial} setTuning={setTuning} reduced={reduced}
        lowGpu={lowGpu} hostRef={prism} />
      <Gallery prefix={prefix} open={open} /><Commission notify={notify} />
    </main>
    <footer className="ae-footer">
      <strong>AETHER STUDIO</strong><span>空间建筑与数字体验</span><a href="#overview">返回首屏 ↑</a>
      <div className="ae-appearance" role="group" aria-label="图册显示设置">
        <button className="ae-icon" type="button" id="ae-theme-toggle" aria-label={theme === 'dark' ? '切换浅色图册' : '切换深色图册'}
          title="切换明暗" aria-pressed={theme === 'light'} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="10" cy="10" r="6.8" /><path d="M10 3.2a6.8 6.8 0 0 0 0 13.6z" fill="currentColor" /></svg></button>
        <div className="ae-tool-group" role="group" aria-label="图册色板">{AETHER_PALETTE_ORDER.map(p =>
          <button key={p} type="button" className="ae-icon" data-palette-choice={p} aria-pressed={p === palette}
            aria-label={AETHER_MATERIALS[p].label + '色板'} title={AETHER_MATERIALS[p].finish} onClick={() => selectMaterial(p)}>
            <i className="ae-swatch" style={{ background: AETHER_MATERIALS[p].metalInk }} /></button>)}</div>
        <div className="ae-tool-group" role="group" aria-label="图册版式">{AETHER_LAYOUT_ORDER.map(id =>
          <button key={id} type="button" className="ae-icon" data-layout-choice={id} aria-label={AETHER_LAYOUTS[id] + '版式'}
            title={AETHER_LAYOUTS[id]} aria-pressed={id === layout} onClick={() => changeLayout(id)}>
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.25" aria-hidden="true"><path d={layoutPaths[id]} /></svg></button>)}</div>
      </div>
    </footer>
    <SpatialDialog page={dialogPage} setPage={setDialogPage} prefix={prefix} close={close} jump={(id) => {
      close(); const dest = document.getElementById(id); dest?.focus({ preventScroll: true }); dest?.scrollIntoView();
    }} />
    <div className="ae-toast" data-eu-id="eu_L1_ae_toast" role="status" aria-live="polite">{toast}</div>
  </div>;
}

export default AetherSpatialEditorial;
