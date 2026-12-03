import React, {
  useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState,
} from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { useReducedMotion } from '../../shared/hooks.js';
import { KevinProjectDrawing, KevinSectionProfile, KevinVectorFallback } from './KevinVectorFallback.js';
import {
  estimateKevinForming, INITIAL_KEVIN_LEDGER, KEVIN_CAREER, KEVIN_CHAPTERS, KEVIN_CONTACTS, KEVIN_METRICS,
  KEVIN_MOLD_ACTIONS, KEVIN_PRESETS, KEVIN_PRINCIPLES, KEVIN_PROJECTS, KEVIN_SECTORS, KEVIN_SKILLS,
  kevinResume, resolveKevinNarrative, updateKevinLedger, type KevinFormingInput, type KevinMoldAction, type KevinSector,
} from './kevin-data.js';
import {
  applyKevinTheme, isKevinLayout, isKevinPalette, isKevinTheme, KEVIN_LAYOUT_ORDER, KEVIN_LAYOUTS, KEVIN_PALETTE_ORDER,
  KEVIN_PALETTES, kevinGpuSpectrum, type KevinLayout, type KevinPalette, type KevinTheme,
} from './kevin-theme.js';
import { mountKevinField, type KevinFieldSettings, type KevinGpuMode } from './kevin-webgl.js';
import { KEVIN_STYLES_CSS } from './styles.js';

const usePageLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
type LabPane = 'visual' | 'resume';
type SandboxTab = 'forming' | 'mold';
type LabTuning = { viscosity: number; pitch: number; warmth: number };

export interface KevinFdeChronicleProps {
  euId?: string;
  theme?: KevinTheme;
  palette?: KevinPalette;
  layout?: KevinLayout;
  semanticContent?: SemanticContentPayload;
  reducedMotion?: boolean;
  lowGpu?: boolean;
}

function Arrow({ down = false }: { down?: boolean }) {
  return <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
    <path d={down ? 'M10 3v13m-6-6 6 6 6-6' : 'M4 15 15 4M5 4h10v10'} />
  </svg>;
}

function PaletteChoices({ palette, select }: {
  palette: KevinPalette; select: (p: KevinPalette) => void;
}) {
  return <div className="kf-lab-palettes" role="group" aria-label="工程场色板">
    {KEVIN_PALETTE_ORDER.map((id) => <button key={id} type="button" aria-label={KEVIN_PALETTES[id].label}
      aria-pressed={palette === id} data-lab-palette={id} data-palette-choice={id} onClick={() => select(id)}>
      <i aria-hidden="true" style={{ background: `linear-gradient(135deg, ${KEVIN_PALETTES[id].channels[1]} 0 48%, ${KEVIN_PALETTES[id].channels[5]} 50%)` }} />
      {KEVIN_PALETTES[id].label}
    </button>)}
  </div>;
}

function RangeControl({ id, label, value, units, min, max, step, digits = 0, set }: {
  id: string; label: string; value: number; units: string; min: number; max: number; step: number;
  digits?: number; set: (value: number) => void;
}) {
  return <div className="kf-range">
    <label htmlFor={id}>{label}</label><output htmlFor={id}>{value.toFixed(digits)} {units}</output>
    <input type="range" id={id} min={min} max={max} step={step} value={value} onChange={(e) => set(e.currentTarget.valueAsNumber)} />
  </div>;
}

function Reports({ reduced, lowGpu }: { reduced: boolean; lowGpu: boolean }) {
  const [sector, setSector] = useState<KevinSector>('all');
  const projects = KEVIN_PROJECTS.filter((p) => sector === 'all' || p.sector === sector);
  return <section id="kf-reports" className="kf-chapter kf-reports" aria-labelledby="kf-reports-title"
    data-eu-id="eu_L2_kf_reports" data-scroll-chapter="reports" data-scroll-progress="0" data-scroll-start=".22" data-scroll-end=".43">
    <div className="kf-heading"><div><p className="kf-kicker">Selected projects</p><h2 id="kf-reports-title">工程战报</h2></div>
      <span className="kf-count" aria-live="polite">{projects.length} / 5 项</span></div>
    <div data-eu-id="eu_L3_kf_filters" className="kf-options" role="group" aria-label="筛选项目领域">
      {(Object.keys(KEVIN_SECTORS) as KevinSector[]).map((id) => <button key={id} type="button" data-sector={id}
        aria-pressed={id === sector} aria-controls="kf-case-list" onClick={() => setSector(id)}>{KEVIN_SECTORS[id]}</button>)}
    </div>
    <ul id="kf-case-list" className="kf-projects" data-eu-id="eu_L3_kf_cases" data-active-sector={sector} data-visible-count={projects.length}>
      {projects.map((p) => <li key={p.id} data-operation={p.id}><details>
        <summary><span className="kf-card-art"><KevinProjectDrawing index={KEVIN_PROJECTS.indexOf(p)} /></span>
          <span className="kf-project-name"><small>{KEVIN_SECTORS[p.sector]}</small><strong>{p.title}</strong></span>
          <span className="kf-project-result">{p.result}</span><span className="kf-expand" aria-hidden="true">＋</span></summary>
        <div className="kf-debrief"><p>{p.detail}</p><p className="kf-mono">{p.process}</p></div>
      </details></li>)}
    </ul>
    <div className="kf-metric-head"><h3>项目指标</h3></div>
    <div className="kf-metrics" data-eu-id="eu_L3_kf_metrics" role="group" aria-label="四项现场工程指标">
      {KEVIN_METRICS.map((m) => <ExactGlyphReel key={m.euId} euId={m.euId} value={m.value} label={m.label}
        showControls compact fontSizePx={36} reducedMotion={reduced} lowGpu={lowGpu} />)}
    </div>
  </section>;
}

function KevinLab({ open, pane, setPane, close, theme, setTheme, layout, setLayout, palette, setPalette,
  tuning, setTuning, mode, toggleGpu, summary, notify, message }: {
  open: boolean; pane: LabPane; setPane: (p: LabPane) => void; close: (restore?: boolean) => void;
  theme: KevinTheme; setTheme: (theme: KevinTheme) => void; layout: KevinLayout; setLayout: (layout: KevinLayout) => void;
  palette: KevinPalette; setPalette: (p: KevinPalette) => void; tuning: LabTuning; setTuning: (t: LabTuning) => void;
  mode: KevinGpuMode; toggleGpu: () => void; summary: string; notify: (s: string) => void; message: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  usePageLayout(() => {
    const el = ref.current;
    if (el && open && !el.open) { el.showModal(); el.querySelector<HTMLElement>('#kf-lab-close')?.focus(); }
    else if (el?.open && !open) el.close();
  }, [open]);
  function trap(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]'))
      .filter((el) => el.getClientRects().length > 0);
    const next = event.shiftKey ? controls.at(-1) : controls[0];
    const edge = event.shiftKey ? controls[0] : controls.at(-1);
    if (next && edge === document.activeElement) { event.preventDefault(); next.focus(); }
  }
  function download(format: 'md' | 'json') {
    const url = URL.createObjectURL(new Blob([kevinResume(format, summary)], {
      type: format === 'json' ? 'application/json;charset=utf-8' : 'text/markdown;charset=utf-8',
    }));
    const a = document.createElement('a');
    a.href = url; a.download = 'Kevin-Wang-FDE.' + format; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('已导出 ' + a.download);
  }
  return <dialog ref={ref} id="kf-lab" data-eu-id="eu_L1_kf_dialog" data-state={open ? 'open' : 'closed'} data-pane={pane}
    aria-labelledby="kf-lab-title" onKeyDown={trap} onCancel={(e) => { e.preventDefault(); close(); }}
    onClose={() => { if (open && !ref.current?.open) close(); }}>
    <div className="kf-dialog-head"><div><p className="kf-kicker">Kevin Wang / FDE</p><h2 id="kf-lab-title">Visual Lab 与履历</h2></div>
      <button id="kf-lab-close" type="button" aria-label="关闭弹窗" onClick={() => close()}>×</button></div>
    <div className="kf-tabs" role="group" aria-label="选择弹窗内容">
      <button type="button" aria-pressed={pane === 'visual'} onClick={() => setPane('visual')}>Visual Lab</button>
      <button type="button" aria-pressed={pane === 'resume'} onClick={() => setPane('resume')}>完整履历</button></div>
    <div hidden={pane !== 'visual'} className="kf-lab-content">
      <nav className="kf-lab-nav" aria-label="章节目录">{KEVIN_CHAPTERS.map((ch) =>
        <a key={ch.id} href={'#kf-' + ch.id} onClick={() => close(false)}>{ch.label}</a>)}</nav>
      <h3>工程场色板</h3><PaletteChoices palette={palette} select={setPalette} />
      <div className="kf-spectrum" aria-label="八色工程场通道">
        {KEVIN_PALETTES[palette].channels.map((color) => <i key={color} />)}</div>
      <div className="kf-lab-preferences">
        <div className="kf-options" role="group" aria-label="章节布局">{KEVIN_LAYOUT_ORDER.map((id) =>
          <button type="button" key={id} data-layout-choice={id} aria-pressed={layout === id} onClick={() => setLayout(id)}>
            {KEVIN_LAYOUTS[id]}
          </button>)}</div>
        <button id="kf-theme-toggle" type="button" aria-pressed={theme === 'light'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? '浅色图纸' : '深色图纸'}</button>
      </div>
      <RangeControl id="kf-viscosity" label="流体黏度" min={.3} max={1.8} step={.01} digits={2} units=""
        value={tuning.viscosity} set={(viscosity) => setTuning({ ...tuning, viscosity })} />
      <RangeControl id="kf-pitch" label="半调点距" min={.58} max={1.8} step={.01} digits={2} units="×"
        value={tuning.pitch} set={(pitch) => setTuning({ ...tuning, pitch })} />
      <RangeControl id="kf-spectrum" label="冷暖偏移" min={-38} max={38} step={1} units=""
        value={tuning.warmth} set={(warmth) => setTuning({ ...tuning, warmth })} />
      <div className="kf-lab-mode"><span>{mode === 'webgl' ? 'WebGL2 · 单 Pass 工程场' : 'SVG · 工程剖面与线框'}</span>
        <button id="kf-gpu-toggle" data-eu-id="eu_L2_kf_gpu" type="button" aria-pressed={mode !== 'webgl'}
          disabled={mode === 'low-gpu'} onClick={toggleGpu}>
          {mode === 'webgl' ? '模拟 GPU 失联' : mode === 'low-gpu' ? '低 GPU 模式' : '恢复 GPU 渲染'}</button></div>
    </div>
    <div hidden={pane !== 'resume'} className="kf-lab-content kf-resume">
      <h3>王凯诚 · 个人履历</h3><p>{summary}</p>
      <dl>{KEVIN_CAREER.map((c) => <div key={c.name}><dt>{c.period} · {c.name}</dt><dd>{c.role}。{c.detail}</dd></div>)}
        <div><dt>核心技术栈</dt><dd>{KEVIN_SKILLS.map((s) => s.tools.join('、')).join(' · ')}</dd></div>
        <div><dt>代表项目</dt><dd>{KEVIN_PROJECTS.map((p) => <p key={p.id}>{p.title} · {p.result}</p>)}</dd></div></dl>
    </div>
    <div className="kf-dialog-foot"><output aria-live="polite">{message}</output><button type="button" data-export="md" onClick={() => download('md')}>下载 Markdown</button>
      <button type="button" data-export="json" onClick={() => download('json')}>下载 JSON</button></div>
  </dialog>;
}

export function KevinFdeChronicle(props: KevinFdeChronicleProps = {}) {
  const { euId = 'eu_L0_kf_site', semanticContent, lowGpu = false } = props;
  const prefersReduced = useReducedMotion();
  const reduced = prefersReduced || Boolean(props.reducedMotion);
  const [theme, setTheme] = useState<KevinTheme>(isKevinTheme(props.theme) ? props.theme : 'dark');
  const [palette, setPalette] = useState<KevinPalette>(isKevinPalette(props.palette) ? props.palette : 'cobalt-gold');
  const [layout, setLayout] = useState<KevinLayout>(isKevinLayout(props.layout) ? props.layout : 'chronicle');
  const [input, setInput] = useState<KevinFormingInput>(KEVIN_PRESETS[0].values);
  const [dimension, setDimension] = useState(0);
  const [tuning, setTuning] = useState<LabTuning>({ viscosity: 1, pitch: 1, warmth: 0 });
  const [gpuMode, setGpuMode] = useState<KevinGpuMode>('unavailable');
  const [manual, setManual] = useState(false);
  const [open, setOpen] = useState(false);
  const [pane, setPane] = useState<LabPane>('visual');
  const [message, setMessage] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const controller = useRef<ReturnType<typeof mountKevinField> | null>(null);
  const bindingId = useId();
  const timer = useRef<number | undefined>(undefined);
  const narrative = resolveKevinNarrative(semanticContent);
  const estimate = estimateKevinForming(input);
  const spectrum = useMemo(() => kevinGpuSpectrum(palette), [palette]);
  const settings = useMemo<KevinFieldSettings>(() => ({
    input, residual: estimate.residual, spectrum, dimension, light: theme === 'light', reduced, paused: open, lowGpu, manual,
    viscosity: tuning.viscosity, pitch: tuning.pitch, warmth: tuning.warmth / 38,
  }), [input, estimate.residual, spectrum, dimension, theme, reduced, open, lowGpu, manual, tuning]);
  const currentSettings = useRef(settings);

  usePageLayout(() => {
    const existing = document.getElementById('kaiwu-kevin-styles');
    if (existing) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-kevin-styles'; style.textContent = KEVIN_STYLES_CSS;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);
  const changeLayout = useCallback((next: KevinLayout) => {
    if (stage.current?.dataset.layout === next) return;
    if (stage.current) {
      cancelFlipAnimations(stage.current);
      firstRects.current = captureChildRects(stage.current);
    }
    setLayout(next);
  }, []);
  usePageLayout(() => {
    if (isKevinTheme(props.theme)) setTheme(props.theme);
  }, [props.theme]);
  usePageLayout(() => {
    if (isKevinPalette(props.palette)) setPalette(props.palette);
  }, [props.palette]);
  usePageLayout(() => {
    if (isKevinLayout(props.layout)) changeLayout(props.layout);
  }, [props.layout, changeLayout]);
  usePageLayout(() => {
    applyKevinTheme(document, theme, palette, layout);
    if (stage.current && firstRects.current) {
      playFlipFromRects(stage.current, firstRects.current, { durationMs: 460, easingCssVar: '--kf-ease', reducedMotion: reduced });
      firstRects.current = null;
    }
    if (reduced) cancelFlipAnimations(stage.current);
  }, [theme, palette, layout, reduced]);
  useEffect(() => {
    const el = document.documentElement;
    const observer = new MutationObserver(() => {
      if (isKevinTheme(el.dataset.theme)) setTheme(el.dataset.theme);
      if (isKevinPalette(el.dataset.palette)) setPalette(el.dataset.palette);
      if (isKevinLayout(el.dataset.layout) && el.dataset.layout !== stage.current?.dataset.layout) changeLayout(el.dataset.layout);
    });
    observer.observe(el, { attributes: true, attributeFilter: ['data-theme', 'data-palette', 'data-layout'] });
    return () => observer.disconnect();
  }, [changeLayout]);
  usePageLayout(() => {
    currentSettings.current = settings;
    controller.current?.update();
  }, [settings]);
  usePageLayout(() => {
    if (!root.current || !host.current) return;
    const field = mountKevinField(root.current, host.current, bindingId, () => currentSettings.current, setGpuMode);
    controller.current = field;
    const main = stage.current;
    return () => { field.dispose(); controller.current = null; cancelFlipAnimations(main); window.clearTimeout(timer.current); };
  }, [bindingId]);
  function showLab(from: HTMLButtonElement, page: LabPane) {
    opener.current = from; setPane(page); setMessage(''); setOpen(true);
  }
  function closeLab(restore = true) {
    root.current?.querySelector<HTMLDialogElement>('#kf-lab')?.close();
    setOpen(false);
    if (restore) opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }
  function notify(text: string) {
    window.clearTimeout(timer.current); setMessage(text);
    timer.current = window.setTimeout(() => setMessage(''), 4000);
  }
  async function copyContact(value: string) {
    try { await navigator.clipboard.writeText(value); notify('已复制 ' + value); return; }
    catch { /* Sandboxed or offline documents can use a local selection. */ }
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.value = value; field.className = 'kf-copy-buffer'; root.current?.appendChild(field); field.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* The contact remains visible. */ }
    field.remove(); if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
    notify(copied ? '已复制 ' + value : '请选中并复制 ' + value);
  }
  function toggleGpu() {
    if (manual || gpuMode === 'webgl') setManual(!manual);
    else controller.current?.update(true);
  }
  return <div ref={root} className="kf-site" data-eu-id={euId} data-eu-role="document" data-eu-mutable="SLOT_ONLY"
    data-theme={theme} data-palette={palette} data-layout={layout} data-reduced-motion={reduced}
    data-budget-tier="shader_single_pass" data-gpu-fallback={gpuMode !== 'webgl'}>
    <div className="kf-canvas-host" ref={host} data-eu-role="3d_stage" aria-hidden="true" />
    <header className="kf-mast" data-eu-id="eu_L1_kf_hud"><div className="kf-mast-inner">
      <a className="kf-brand" href="#kf-forge" aria-label="kevin.fde，返回个人简介">
        <svg width="9" height="20" viewBox="0 0 14 33" aria-hidden="true">
          <circle cx="7" cy="7" r="5.2" fill="#ffd97d"/><circle cx="7" cy="25" r="5.1" fill="none" stroke="currentColor" strokeWidth="1.35"/>
        </svg>
        <span>kevin.fde</span>
      </a>
      <nav className="kf-nav" aria-label="章节导航">{KEVIN_CHAPTERS.slice(1, 5).map((ch) =>
        <a key={ch.id} href={'#kf-' + ch.id}>{ch.label}</a>)}</nav>
      <button id="kf-lab-trigger" type="button" data-eu-id="eu_L2_kf_lab_trigger" className="kf-lab-trigger"
        aria-label="打开视觉实验室" aria-controls="kf-lab" aria-haspopup="dialog" aria-expanded={open && pane === 'visual'}
        onClick={(e) => showLab(e.currentTarget, 'visual')}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="6" r="2.6"/><circle cx="6" cy="18" r="2.6"/><circle cx="18" cy="18" r="2.6"/>
        </svg>
      </button>
    </div></header>
    <main ref={stage} className="kf-stage" data-eu-id="eu_L1_kf_stage" data-layout={layout}>
      <section id="kf-forge" className="kf-hero" data-eu-id="eu_L2_kf_hero" data-eu-mutable="LOCKED"
        data-scroll-chapter="forge" data-scroll-progress="0" data-scroll-start="0" data-scroll-end=".22" aria-labelledby="kf-hero-title">
        <figure role="img" className="kf-port kf-hero-port" data-kf-port="field" data-eu-id="eu_L3_kf_field"
          aria-label="随滚动溶解为半调网点的冲压磁流体工程场"><KevinVectorFallback view="field" /></figure>
        <div className="kf-hero-card">
          <div className="kf-hero-copy">
            <div>
              <p className="kf-identity">FDE / AI 工业解决方案工程师 · 华中科技大学 材料成型及控制工程</p>
              <h1 id="kf-hero-title" lang="en">{narrative.title}</h1>
              <p className="kf-mission">{narrative.summary}</p>
            </div>
            <div className="kf-hero-actions">
              <button type="button" aria-haspopup="dialog" aria-controls="kf-lab" onClick={(e) => showLab(e.currentTarget, 'resume')}>查看完整履历</button>
              <a href="#kf-reports">浏览项目实践 <Arrow down /></a>
              <a href="#kf-sandbox">体验工程沙盒 <Arrow /></a>
            </div>
          </div>
          <dl className="kf-hero-index" aria-label="个人关键背景">
            <div><dt>01 · Education</dt><dd><strong>华中科技大学</strong><small>本科 · 材料成型及控制工程</small></dd></div>
            <div><dt>02 · Current Focus</dt><dd><strong>冲压成形仿真与自动化</strong><small>AutoForm R13 · CATIA · UG/NX</small></dd></div>
            <div><dt>03 · FDE Practice</dt><dd><strong>现场业务系统与 AI 原型</strong><small>Codex · 状态校验 · 快速现场交接</small></dd></div>
          </dl>
        </div>
      </section>
      <Reports reduced={reduced} lowGpu={gpuMode !== 'webgl'} />
      <Career />
      <Sandbox input={input} setInput={setInput} {...estimate} />
      <section id="kf-instruments" className="kf-chapter" data-eu-id="eu_L2_kf_instruments"
        data-scroll-chapter="instruments" data-scroll-progress="0" data-scroll-start=".86" data-scroll-end="1" aria-labelledby="kf-instruments-title">
        <div className="kf-heading"><div><p className="kf-kicker">Tolerance &amp; capabilities</p><h2 id="kf-instruments-title">公差分析与专业能力</h2></div></div>
        <div className="kf-instruments"><div className="kf-instrument-card"><div className="kf-plate-head"><b>八角扭力管公差仪</b><span>GAUGE / 08</span></div>
          <figure className="kf-port kf-model" data-kf-port="gauge" data-eu-id="eu_L3_kf_gauge" data-eu-3d-proxy="eu_L3_kf_gauge"
            role="img" aria-label="双层八角管截面、参考公差环与径向游标刻度"><KevinVectorFallback view="gauge" dimension={dimension} /></figure></div>
          <div className="kf-capabilities"><h3>技术覆盖</h3><div className="kf-options" role="group" aria-label="能力维度">
            {KEVIN_SKILLS.map((s, i) => <button key={s.id} type="button" data-skill={s.id} aria-pressed={dimension === i}
              aria-controls="kf-skill-list" onClick={() => setDimension(i)}>{s.label}</button>)}</div>
            <ul id="kf-skill-list" aria-live="polite">{KEVIN_SKILLS[dimension]!.tools.map((tool) => <li key={tool}>{tool}</li>)}</ul></div>
        </div>
        <footer className="kf-contacts" id="kf-contact"><h3>联系王凯诚</h3><div>{Object.entries(KEVIN_CONTACTS).map(([kind, value]) =>
          <button type="button" key={kind} data-copy={value} aria-label={'复制' + kind + ' ' + value} onClick={() => void copyContact(value)}>
            <small>{kind}</small><span>{value}</span></button>)}</div><a className="kf-link" href="#kf-forge">回到顶部 ↑</a></footer>
      </section>
    </main>
    <KevinLab open={open} pane={pane} setPane={setPane} close={closeLab} palette={palette} setPalette={setPalette}
      theme={theme} setTheme={setTheme} layout={layout} setLayout={changeLayout}
      tuning={tuning} setTuning={setTuning} mode={gpuMode} toggleGpu={toggleGpu} summary={narrative.summary} notify={notify} message={message} />
    <div data-eu-id="eu_L1_kf_toast" className="kf-toast" role="status" aria-live="polite">{open ? '' : message}</div>
  </div>;
}

export default KevinFdeChronicle;

function Career() {
  const [principle, setPrinciple] = useState(0);
  return <section id="kf-career" className="kf-chapter" data-eu-id="eu_L2_kf_career" aria-labelledby="kf-career-title"
    data-scroll-chapter="career" data-scroll-progress="0" data-scroll-start=".43" data-scroll-end=".60">
    <div className="kf-heading"><div><p className="kf-kicker">Education &amp; experience</p><h2 id="kf-career-title">编年履历</h2></div></div>
    <ol className="kf-timeline">{KEVIN_CAREER.map((c) => <li key={c.name}>
      <span className="kf-period">{c.period}</span><h3>{c.name}</h3><p>{c.role}</p>
    </li>)}</ol>
    <div data-eu-id="eu_L3_kf_principles" className="kf-principles" role="group" aria-label="四项工程原则">
      <h3>工程原则</h3><div><div className="kf-options">
        {KEVIN_PRINCIPLES.map(([name], i) => <button key={name} type="button" aria-pressed={principle === i}
          aria-controls="kf-principle" onClick={() => setPrinciple(i)}>{name}</button>)}</div>
        <p id="kf-principle" aria-live="polite">{KEVIN_PRINCIPLES[principle]![1]}</p></div>
    </div>
  </section>;
}

function Sandbox({ input, setInput, residual, thinning, wrinkle, verdict }: {
  input: KevinFormingInput; setInput: (p: KevinFormingInput) => void;
} & ReturnType<typeof estimateKevinForming>) {
  const [tab, setTab] = useState<SandboxTab>('forming');
  const [ledger, dispatch] = useReducer(updateKevinLedger, INITIAL_KEVIN_LEDGER);
  const presetId = KEVIN_PRESETS.find(({ values }) => values.compensation === input.compensation &&
    values.pressure === input.pressure && values.strength === input.strength)?.id;
  function selectTabWithKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    const other = tab === 'forming' ? 'mold' : 'forming';
    const next = ({ ArrowRight: other, ArrowLeft: other, Home: 'forming', End: 'mold' } as Record<string, SandboxTab>)[event.key];
    if (next) { event.preventDefault(); setTab(next); document.getElementById('kf-tab-' + next)?.focus(); }
  }
  return <section id="kf-sandbox" className="kf-chapter" data-eu-id="eu_L2_kf_sandbox" data-eu-mutable="LOCKED"
    data-scroll-chapter="sandbox" data-scroll-progress="0" data-scroll-start=".60" data-scroll-end=".86" aria-labelledby="kf-sandbox-title">
    <div className="kf-heading"><div><p className="kf-kicker">Field sandbox</p><h2 id="kf-sandbox-title">交互式工程沙盒</h2></div></div>
    <div className="kf-tabs" role="tablist" aria-label="沙盒模式">
      {(['forming', 'mold'] as const).map((id) => <button key={id} type="button" role="tab" id={'kf-tab-' + id} data-sb-tab={id}
        aria-selected={tab === id} aria-controls={'kf-panel-' + id} tabIndex={tab === id ? 0 : -1}
        onKeyDown={selectTabWithKey} onClick={() => setTab(id)}>{id === 'forming' ? '冲压回弹估算' : '模具三层台账'}</button>)}
    </div>
    <div className="kf-forming" id="kf-panel-forming" hidden={tab !== 'forming'} role="tabpanel" aria-labelledby="kf-tab-forming">
      <div className="kf-instrument-card"><div className="kf-plate-head"><b>Ω 抱箍成形曲面</b><span>FORM / Ω</span></div>
        <figure className="kf-port kf-model" data-kf-port="omega" data-eu-id="eu_L3_kf_omega"
          data-eu-3d-proxy="eu_L3_kf_omega" data-residual={residual.toFixed(4)} role="img" aria-label="当前冲压工况的三维 Ω 抱箍回弹曲面">
          <KevinVectorFallback view="omega" residual={residual} />
        </figure>
        <div className="kf-profile-row"><div><b>回弹剖面</b><small>虚线目标 · 实线回弹后</small></div><KevinSectionProfile residual={residual} /></div>
      </div>
      <div className="kf-form-controls"><h3>工况参数</h3><div className="kf-options" role="group" aria-label="典型工况预设">
        {KEVIN_PRESETS.map((p) => <button key={p.id} type="button" data-sim-preset={p.id} aria-pressed={presetId === p.id}
          onClick={() => setInput(p.values)}>{p.label}</button>)}</div>
        <RangeControl id="kf-sim-bhf" label="压边力 BHF" value={input.pressure} min={40} max={180} step={2} units="kN"
          set={(pressure) => setInput({ ...input, pressure })} />
        <RangeControl id="kf-sim-ys" label="屈服强度 σs" value={input.strength} min={235} max={550} step={5} units="MPa"
          set={(strength) => setInput({ ...input, strength })} />
        <RangeControl id="kf-sim-comp" label="模具补偿角" value={input.compensation} min={-3} max={3} step={.1} digits={1} units="°"
          set={(compensation) => setInput({ ...input, compensation })} />
        <dl className="kf-results" aria-live="polite">
          <div><dt>残余回弹角</dt><dd id="kf-residual">{residual > 0 ? '+' : ''}{residual.toFixed(2)}°</dd></div>
          <div><dt>最大减薄率</dt><dd>{thinning.toFixed(1)}%</dd></div><div><dt>起皱风险</dt><dd>{wrinkle}</dd></div>
        </dl><p className="kf-verdict" data-pass={verdict.startsWith('PASS')}><span>工艺结论</span><strong>{verdict}</strong></p>
      </div>
    </div>
    <div id="kf-panel-mold" className="kf-ledger" role="tabpanel" hidden={tab !== 'mold'} aria-labelledby="kf-tab-mold"
      data-eu-id="eu_L3_kf_ledger" data-state={ledger.locked ? 'checked-out' : 'in-stock'} data-audit={ledger.audit}>
      <div><div className="kf-serials">{[['型号', 'GQ-OCT-088'], ['版本', 'REV-C3'], ['实物', '#M-0417']].map(([key, serial]) =>
        <div key={key}><small>{key}</small><b>{serial}</b></div>)}</div>
        <p className="kf-mold-state"><strong>{ledger.locked ? '已领出锁定' : '在库可用'}</strong>
          <span>累计 {ledger.shots.toLocaleString('en-US')} 冲次</span><span>实领 {ledger.issued} 件</span></p>
        <div className="kf-options">{(Object.keys(KEVIN_MOLD_ACTIONS) as KevinMoldAction[]).map((op) =>
          <button key={op} type="button" data-mold-op={op} onClick={() => dispatch(op)}>{KEVIN_MOLD_ACTIONS[op]}</button>)}</div>
      </div><div className="kf-audit"><h3>实时审计流水</h3><ol aria-live="polite" aria-relevant="additions">
        {ledger.log.map((entry) => <li key={entry.sequence}><b data-status={entry.status}>{entry.status}</b><span>{entry.text}</span></li>)}</ol></div>
    </div>
  </section>;
}
