import React, { useCallback, useEffect, useInsertionEffect, useLayoutEffect, useRef, useState, useId } from 'react';
import type { SemanticContentPayload } from '@kaiwu/core-contracts';
import { cancelFlipAnimations, captureChildRects, playFlipFromRects } from '@kaiwu/layout-engine';
import { applyDocumentThemeState, isThemeMode, type ThemeMode } from '@kaiwu/theme-engine';
import { useReducedMotion } from '../../shared/hooks.js';
import { ExactGlyphReel } from '../exact-glyph-reel/index.js';
import { RefractiveGlassDock, type DockRouteGroup, SlidingSegmentedControl } from '../refractive-glass-dock/index.js';
import { FLUXBEAM_LAYOUTS, FLUXBEAM_PALETTES } from './fluxbeam-theme.js';
import { FLUXBEAM_STYLES_CSS } from './styles.js';
import { CLOCK, DEVICES, DEVICE_IDS, EXAMPLES, FLUXBEAM_NARRATIVE, RAYS, STORAGE_PREFIX, VIEWS, archiveFile,
  archivedFiles, formatBytes, isSessionLink, mergeById, messageParts, openFileArchive, readMessages, readText, samePair,
  writeText, type DeviceId, type HostId, type Message, type SessionLink, type SharedFile, type View } from './fluxbeam-data.js';

type Layout = keyof typeof FLUXBEAM_LAYOUTS;
type Palette = keyof typeof FLUXBEAM_PALETTES;
const layouts = Object.keys(FLUXBEAM_LAYOUTS) as Layout[];
const palettes = Object.keys(FLUXBEAM_PALETTES) as Palette[];
const isLayout = (v: unknown): v is Layout => typeof v === 'string' && Object.hasOwn(FLUXBEAM_LAYOUTS, v);
const isPalette = (v: unknown): v is Palette => typeof v === 'string' && Object.hasOwn(FLUXBEAM_PALETTES, v);
const useDocumentLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export interface FluxbeamKinetixWorkspaceProps {
  readonly euId?: string;
  readonly theme?: string;
  readonly palette?: string;
  readonly layout?: string;
  readonly semanticContent?: SemanticContentPayload;
  readonly reducedMotion?: boolean;
  readonly lowGpu?: boolean;
}

function useDisplay(props: FluxbeamKinetixWorkspaceProps) {
  const stage = useRef<HTMLElement>(null);
  const firstRects = useRef<Map<string, DOMRect> | null>(null);
  const lastLayoutProp = useRef(props.layout);
  const [layout, setLayout] = useState<Layout>(isLayout(props.layout) ? props.layout : 'split');
  const [palette, setPalette] = useState<Palette>(isPalette(props.palette) ? props.palette : 'honey-obsidian');
  const [theme, setTheme] = useState<ThemeMode>(isThemeMode(props.theme) ? props.theme : 'dark');
  const systemReduced = useReducedMotion();
  const reduced = systemReduced || Boolean(props.reducedMotion || props.lowGpu);

  useInsertionEffect(() => {
    if (document.getElementById('kaiwu-fluxbeam-styles') ||
        getComputedStyle(document.documentElement).getPropertyValue('--fb-body-size').trim()) return;
    const style = document.createElement('style');
    style.id = 'kaiwu-fluxbeam-styles';
    style.textContent = FLUXBEAM_STYLES_CSS;
    document.head.prepend(style);
  }, []);

  const chooseLayout = useCallback((next: Layout) => {
    if (next === layout) return;
    cancelFlipAnimations(stage.current);
    firstRects.current = stage.current && !reduced ? captureChildRects(stage.current) : null;
    setLayout(next);
  }, [layout, reduced]);

  useDocumentLayout(() => { if (isThemeMode(props.theme)) setTheme(props.theme); }, [props.theme]);
  useDocumentLayout(() => { if (isPalette(props.palette)) setPalette(props.palette); }, [props.palette]);
  useDocumentLayout(() => {
    if (lastLayoutProp.current !== props.layout && isLayout(props.layout)) chooseLayout(props.layout);
    lastLayoutProp.current = props.layout;
  }, [props.layout, chooseLayout]);
  useDocumentLayout(() => {
    applyDocumentThemeState(stage.current?.ownerDocument, { theme, palette, layout });
  }, [theme, palette, layout]);
  useDocumentLayout(() => {
    const element = stage.current;
    if (element && firstRects.current) {
      playFlipFromRects(element, firstRects.current, { durationMs: 200, easingCssVar: '--fb-ease', reducedMotion: reduced });
    }
    firstRects.current = null;
    return () => cancelFlipAnimations(element);
  }, [layout, reduced]);

  function narrative(key: keyof typeof FLUXBEAM_NARRATIVE) {
    const value = props.semanticContent?.narrativeAtoms[key];
    return typeof value === 'string' ? value : FLUXBEAM_NARRATIVE[key];
  }
  return { stage, theme, setTheme, palette, setPalette, layout, chooseLayout, reduced, narrative };
}

function Appearance({ display }: { display: ReturnType<typeof useDisplay> }) {
  const light = display.theme === 'light';
  return <div className="fb-appearance" role="group" aria-label="显示设置">
    <div className="fb-swatches" role="group" aria-label="色板">{palettes.map((id) =>
      <button type="button" key={id} title={FLUXBEAM_PALETTES[id].label} aria-label={FLUXBEAM_PALETTES[id].label}
        data-palette-choice={id} aria-pressed={display.palette === id} onClick={() => display.setPalette(id)}>
        <i style={{ backgroundColor: FLUXBEAM_PALETTES[id].tokens['--fb-accent'] }} />
      </button>)}</div>
    <button type="button" id="fb-theme-toggle" className="fb-theme" aria-label={light ? '切换深色模式' : '切换浅色模式'}
      onClick={() => display.setTheme(light ? 'dark' : 'light')}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d={light ? 'M20 14a8 8 0 0 1-10-10 8.5 8.5 0 1 0 10 10Z' : 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'}/>
      </svg>
    </button>
    <div className="fb-layouts" role="group" aria-label="布局">{layouts.map((id) =>
      <button type="button" key={id} data-layout-choice={id} aria-pressed={display.layout === id}
        onClick={() => display.chooseLayout(id)}>{FLUXBEAM_LAYOUTS[id]}</button>)}</div>
  </div>;
}

function useDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  function show() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
    dialog.current.querySelector('button')?.focus();
  }
  function restore() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return { dialog, trigger, open, show, restore, close: () => dialog.current?.close() };
}

function trapTab(event: React.KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab') return;
  const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled)'));
  const first = controls[0], last = controls[controls.length - 1];
  if ((event.shiftKey ? first : last) === event.currentTarget.ownerDocument.activeElement) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

const glyphs = {
  monitor: 'M3 4h18v13H3zM8 21h8m-4-4v4', phone: 'M7 2h10v20H7zM11 18h2', tablet: 'M4 3h16v18H4zM11 18h2',
  link: 'm10 14 4-4m-6 6-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 8a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-1 1',
  file: 'M5 3h9l5 5v13H5zM14 3v6h5M8 14h8m-8 3h5', send: 'm3 12 17-8-5 16-4-6-8-2Zm8 2 9-10',
  copy: 'M8 8h12v13H8zM5 17H3V3h12v2', attach: 'm8 13 6-6a3 3 0 0 1 4 4l-8 8a5 5 0 1 1-7-7l9-9',
} as const;

function Icon({ name }: { name: keyof typeof glyphs }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round"><path d={glyphs[name]}/></svg>;
}

function Optics({ host, peer, packet, reduced, label }: { host: HostId; peer: DeviceId; packet: number; reduced: boolean; label: string }) {
  const id = useId(), beam = id + '-beam', glow = id + '-glow';
  return <section className="fb-optics" data-eu-id="eu_L2_fb_optics_hero" data-host={host} data-peer={peer}
    aria-labelledby="fb-workspace-title">
    <div className="fb-optics-heading"><small>{label}</small><h1 id="fb-workspace-title">{DEVICES[peer].name}</h1>
      <div className="fb-peer-meta"><span>{DEVICES[peer].system}</span>
        <span className="fb-state"><i data-online={DEVICES[peer].paired}/>{DEVICES[peer].paired ? '已配对' : '离线设备'}</span></div></div>
    <figure><svg viewBox="0 0 564 146" role="img" aria-label={DEVICES[host].name + ' 到 ' + DEVICES[peer].name + ' 的光学耦合路径'}>
      <defs>
        <linearGradient id={beam}><stop stopColor="var(--fb-beam)" stopOpacity=".38"/><stop offset=".22" stopColor="var(--fb-beam)"/>
          <stop offset=".49" stopColor="#fff2c8"/><stop offset=".72" stopColor="var(--fb-beam)"/><stop offset="1" stopColor="var(--fb-beam)" stopOpacity=".55"/></linearGradient>
        <radialGradient id={glow}><stop stopColor="var(--fb-beam)" stopOpacity=".36"/><stop offset="1" stopColor="var(--fb-beam)" stopOpacity="0"/></radialGradient>
      </defs>
      <ellipse cx="283" cy="73" rx="231" ry="64" fill={'url(#' + glow + ')'}/>
      <g stroke="var(--fb-beam)" strokeWidth=".8" opacity=".6" fill="none"><path d="M13 73h538" strokeDasharray="2 5"/>
        <path d="M21 32h12m-6-6v12m503 70h12m-6-6v12M130 124h300"/>
        {Array.from({ length: 31 },(_,i)=><path key={i} d={'M'+(130+i*10)+' 124v'+(i%5===0?5:2)}/>)}</g>
      <g className="fb-rays" fill="none" stroke={'url(#' + beam + ')'}>{RAYS.map((d,i)=>
        <path key={d} d={d} pathLength={1} opacity={i%4===0?.94:.54} strokeWidth={i%4===0?1.3:.74}/>)}</g>
      {[159,394].map((center,side)=><g key={center} className="fb-coupler" fill="none">{Array.from({length:10},(_,i)=>{
        const x = center + (i-4.5)*3.25, y = side ? 70 : 68, swell = Math.sin(i/9*Math.PI);
        return <ellipse key={i} cx={x} cy={y} rx={12+swell*3} ry={27+swell*12} transform={'rotate(-13 '+x+' '+y+')'}
          stroke={i===7?'#fff0bd':'var(--fb-beam)'} strokeWidth={i===7?1.9:.95} opacity={i===7?1:.75}/>;
      })}</g>)}
      {packet > 0 && !reduced && <path key={packet} className="fb-packet" d={RAYS[16]} pathLength="1" fill="none"
        stroke="#fff3c2" strokeWidth="3.2" strokeLinecap="round" strokeDasharray=".045 1.1"/>}
    </svg><figcaption><span>{DEVICES[host].name}</span><i aria-hidden="true"/><span>{DEVICES[peer].name}</span></figcaption></figure>
  </section>;
}

function downloadFile(file: SharedFile) {
  const url = URL.createObjectURL(file.blob), link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function useFileQueue(report: (message: string) => void) {
  const [files, setFiles] = useState<SharedFile[]>([]);
  const [progress, setProgress] = useState<Record<string,number>>({});
  const archive = useRef<Promise<IDBDatabase | null> | null>(null);
  const readers = useRef(new Map<string,ReadableStreamDefaultReader<Uint8Array>>());
  const mounted = useRef(false);
  useEffect(() => {
    let active = true;
    mounted.current = true;
    const db = openFileArchive();
    archive.current = db;
    async function loadFiles() {
      try {
        const records = await archivedFiles(await db);
        if (active) setFiles((previous) => mergeById(previous, records));
      } catch { if (active) report('读取文件记录失败。'); }
    }
    function sync(event: StorageEvent) { if (event.key === STORAGE_PREFIX + 'files') void loadFiles(); }
    void loadFiles();
    window.addEventListener('storage', sync);
    const pending = readers.current;
    return () => {
      active = false;
      mounted.current = false;
      window.removeEventListener('storage', sync);
      for (const reader of pending.values()) void reader.cancel().catch(() => {});
      void db.then((connection) => connection?.close());
    };
  }, [report]);

  async function save(file: SharedFile) {
    await archiveFile(await archive.current, file);
    if (mounted.current) setFiles((previous) => mergeById(previous, [file]));
    try { writeText('files', file.id + ':' + Date.now()); } catch { /* The committed file remains in its archive. */ }
  }
  async function add(picked: File[], host: HostId, peer: DeviceId) {
    for (const blob of picked) {
      try {
        await save({ id: newId(), from: host, to: peer, at: Date.now(), name: blob.name, size: blob.size, blob, status: 'queued' });
      } catch { if (mounted.current) report('文件未加入队列：' + blob.name); }
    }
  }
  async function transmit(file: SharedFile): Promise<boolean> {
    if (readers.current.has(file.id) || file.status === 'linked' || !DEVICES[file.to].paired) return false;
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      reader = file.blob.stream().getReader();
      readers.current.set(file.id, reader);
      let bytes = 0, lastPaint = 0;
      setProgress((old) => ({ ...old, [file.id]: 0 }));
      while (mounted.current) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (performance.now() - lastPaint >= 45) {
          lastPaint = performance.now();
          setProgress((old) => ({ ...old, [file.id]: bytes }));
        }
      }
      if (!mounted.current || bytes !== file.size) return false;
      await save({ ...file, at: Date.now(), status: 'linked' });
      return true;
    } catch {
      if (mounted.current) report('文件读取失败，可以重新发送。');
      return false;
    } finally {
      readers.current.delete(file.id);
      reader?.releaseLock();
      if (mounted.current) setProgress((old) => { const next = { ...old }; delete next[file.id]; return next; });
    }
  }
  return { files, progress, add, transmit };
}

function newId() { return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2); }

function MessageBubble({ message, mine, expanded, onExpand, onCopy, onSource }: {
  message: Message; mine: boolean; expanded: boolean; onExpand: () => void;
  onCopy: (text: string) => void; onSource: (link: SessionLink) => void;
}) {
  const foldable = message.text.length > 110 || message.text.includes('\n');
  const pieces = messageParts(message);
  return <article className="fb-bubble" data-mine={mine} id={'link-message-'+message.id} tabIndex={-1}>
    <div className="fb-bubble-meta"><b>{DEVICES[message.from].name}</b><time dateTime={new Date(message.at).toISOString()}>{CLOCK.format(message.at)}</time></div>
    <p>{!foldable || expanded ? pieces.map((part,i) => typeof part==='string' ? part :
      <a key={i} href={'#'+part.anchor} onClick={(e)=>{ e.preventDefault(); onSource(part); }}>{part.path}</a>)
      : message.text.split('\n')[0]!.slice(0,100) + '…'}</p>
    <div className="fb-msg-actions"><button type="button" aria-label="复制消息" onClick={() => onCopy(message.text)}><Icon name="copy"/>复制</button>
      {foldable && <button type="button" aria-expanded={expanded} onClick={onExpand}>{expanded?'折叠':'展开'}</button>}</div>
  </article>;
}

export function FluxbeamKinetixWorkspace(props: FluxbeamKinetixWorkspaceProps = {}) {
  const display = useDisplay(props), panel = useDialog();
  const [host, setHost] = useState<HostId>('pc'), [peer, setPeer] = useState<DeviceId>('phone');
  const [view, setView] = useState<View>('messages'), [notice, setNotice] = useState('');
  const [messages, setMessages] = useState<readonly Message[]>(EXAMPLES);
  const [drafts, setDrafts] = useState<Record<string,string>>({});
  const [expanded, setExpanded] = useState<Record<string,boolean>>({});
  const [lastSent, setLastSent] = useState(''), [packet, setPacket] = useState(0);
  const [jump, setJump] = useState(''), [lastPeer, setLastPeer] = useState<Partial<Record<HostId,DeviceId>>>({});
  const picker = useRef<HTMLInputElement>(null), draftInput = useRef<HTMLTextAreaElement>(null), timeline = useRef<HTMLDivElement>(null);
  const pickerPair = useRef({ from: host, to: peer });
  const pair = host + '>' + peer, currentPair = useRef(pair);
  const queue = useFileQueue(setNotice);
  const draft = drafts[pair] ?? '';
  const thread = messages.filter((item) => samePair(item,host,peer)).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  const links = thread.flatMap((item) => messageParts(item).filter(isSessionLink));
  const files = queue.files.filter((item) => samePair(item,host,peer)).sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  const entries = [...thread, ...files.filter((f) => f.status === 'linked')].sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  const peerDevice = DEVICES[peer];

  useDocumentLayout(() => { currentPair.current = pair; }, [pair]);
  useEffect(() => {
    function sync() { setMessages((old) => mergeById(old, readMessages())); }
    function listen(e: StorageEvent) { if (e.key?.startsWith(STORAGE_PREFIX+'m.')) sync(); }
    sync();
    if (new URLSearchParams(window.location.search).get('device') === 'android') { setHost('phone'); setPeer('pc'); }
    window.addEventListener('storage',listen);
    return () => window.removeEventListener('storage',listen);
  }, []);
  useEffect(() => {
    const saved = readText('d.'+pair);
    if (saved) setDrafts((old) => Object.hasOwn(old,pair) ? old : { ...old, [pair]: saved });
  }, [pair]);
  useDocumentLayout(() => {
    if (view !== 'messages' || !jump || panel.open) return;
    const item = document.getElementById('link-message-'+jump);
    if (item) { item.focus({ preventScroll: true }); item.scrollIntoView({ block: 'nearest' }); }
    setJump('');
  }, [view,jump,panel.open]);

  function switchHost(next: HostId) {
    if (host === next) return;
    setLastPeer((old) => ({ ...old, [host]: peer }));
    setHost(next);
    setPeer(lastPeer[next] ?? (next === 'phone' ? 'pc' : 'phone'));
    setLastSent('');
    setPacket(0);
  }
  function chooseDevice(id: string) {
    if (!DEVICE_IDS.includes(id as DeviceId)) return;
    const next = id as DeviceId;
    if (next === host) {
      const other = host === 'pc' ? 'phone' : 'pc';
      setLastPeer((old) => ({ ...old, [host]: peer }));
      setHost(other);
    }
    setPeer(next);
    setLastSent('');
    setPacket(0);
  }
  const groups: DockRouteGroup[] = [{ id: 'devices', label: '我的设备', euId: 'eu_L3_fb_devices', showHeader: false,
    items: DEVICE_IDS.map((id) => ({ id, label: DEVICES[id].name, icon: <Icon name={DEVICES[id].icon}/>, euId: 'eu_L4_fb_route_'+id,
      badge: id === host ? '本机' : DEVICES[id].paired ? '在线' : '离线' })) }];

  function updateDraft(text: string) {
    setDrafts((old) => ({ ...old, [pair]: text }));
    try { writeText('d.'+pair, text); } catch { /* The typed draft stays available in this conversation. */ }
  }
  function send() {
    if (!draft.trim() || !peerDevice.paired) return;
    const message: Message = { id: newId(), from: host, to: peer, text: draft.trim(), at: Date.now() };
    try { writeText('m.'+message.id,JSON.stringify(message)); } catch { setNotice('保存空间不足，草稿已保留。'); return; }
    setMessages((old) => mergeById(old,[message]));
    updateDraft('');
    setLastSent(pair);
    setPacket((old) => old+1);
    setNotice('已发送至'+peerDevice.name+'。');
    draftInput.current?.focus({ preventScroll: true });
  }
  useDocumentLayout(() => {
    if (view === 'messages' && lastSent === pair && timeline.current) timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [messages,view,lastSent,pair]);

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setNotice('已复制到剪贴板。'); return; } catch { /* Try the document clipboard in file exports. */ }
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:absolute;inset-inline-start:0;opacity:0;width:1px;height:1px';
    (panel.dialog.current?.open ? panel.dialog.current : document.body).append(field);
    field.select();
    try { setNotice(document.execCommand('copy') ? '已复制到剪贴板。' : '剪贴板不可用，可选中文字复制。'); }
    catch { setNotice('剪贴板不可用，可选中文字复制。'); }
    finally { field.remove(); if (previous instanceof HTMLElement) previous.focus({ preventScroll: true }); }
  }
  function openSource(link: SessionLink) {
    if (panel.dialog.current?.open) panel.close();
    setView('messages');
    setExpanded((old) => ({ ...old, [link.messageId]: true }));
    setJump(link.messageId);
  }
  function pickFiles() {
    pickerPair.current = { from: host, to: peer };
    picker.current?.click();
  }
  function stageFiles(incoming: File[], from: HostId, to: DeviceId) {
    if (!incoming.length) return;
    setView('files');
    void queue.add(incoming, from, to);
  }
  async function sendFile(file: SharedFile) {
    const sourcePair = pair;
    if (await queue.transmit(file) && currentPair.current === sourcePair) {
      setPacket((old) => old+1);
      setNotice('文件已加入会话：'+file.name);
    }
  }
  function linkCard(link: SessionLink, inDialog: boolean) {
    return <a className="fb-resource" href={'#link-message-'+link.messageId} id={inDialog ? undefined : link.anchor} key={link.anchor}
      onClick={(event) => { event.preventDefault(); openSource(link); }}>
      <span className="fb-link-icon"><Icon name="link"/></span>
      <span className="fb-path"><b>{link.title}</b><small>{link.path}</small></span><span aria-hidden="true">↗</span>
    </a>;
  }

  return <div lang="zh-CN" className="fb-surface" data-eu-id={props.euId ?? 'eu_L0_fb_workspace'} data-reduced-motion={display.reduced} data-low-gpu={Boolean(props.lowGpu)}>
    <a className="fb-skip" href="#fb-stage">跳到当前会话</a>
    <header className="fb-topbar" data-eu-id="eu_L1_fb_topbar"><div className="fb-rail">
      <div className="fb-brand"><span className="fb-mark" aria-hidden="true"><i/><i/><i/></span><b>FluxBeam</b></div>
      <SlidingSegmentedControl euId="eu_L2_fb_views" className="fb-views" options={VIEWS} value={view} onChange={setView}
        ariaLabel="会话视图" reducedMotion={display.reduced}/>
      <div className="fb-host" data-eu-id="eu_L2_fb_host" role="group" aria-label="本机视角">{(['pc','phone'] as const).map((id) =>
        <button id={'fb-host-'+id} type="button" key={id} aria-pressed={id===host} onClick={() => switchHost(id)}
          title={id==='pc'?'电脑视角':'手机视角'} aria-label={id==='pc'?'电脑视角':'手机视角'}>
          <Icon name={DEVICES[id].icon}/>{id===host && (id==='pc'?'电脑视角':'手机视角')}</button>)}</div>
    </div></header>
    <main ref={display.stage} id="fb-stage" tabIndex={-1} className="fb-stage" data-eu-id="eu_L1_fb_stage" data-layout={display.layout} data-route={peer}>
      <RefractiveGlassDock className="fb-dock" euId="eu_L2_fb_route_dock" groups={groups} activeRouteId={peer} onSelectRoute={chooseDevice}
        brandSlot={<h2>我的设备</h2>} ariaLabel="我的设备" reducedMotion={display.reduced} lowGpu={props.lowGpu}
        footerSlot={<div className="fb-local"><Icon name={DEVICES[host].icon}/><span><small>本机设备</small><b>{DEVICES[host].name}</b></span></div>}/>
      <Optics host={host} peer={peer} packet={packet} reduced={display.reduced} label={view==='messages' ? display.narrative('fb.narrative.workspace_title') : '设备文件'}/>
      <section className="fb-chat" data-eu-id="eu_L2_fb_chat_panel" data-view={view} aria-labelledby="fb-workspace-title">
        <div role="log" ref={timeline} className="fb-timeline" data-eu-id="eu_L3_fb_timeline" aria-label="消息记录" aria-live="polite"
          data-state={lastSent===pair?'sent':'ready'} hidden={view!=='messages'} tabIndex={0}>
          {entries.map((entry) => 'text' in entry ? <MessageBubble key={entry.id} message={entry} mine={entry.from===host}
            expanded={!!expanded[entry.id]} onExpand={() => setExpanded((old) => ({ ...old, [entry.id]: !old[entry.id] }))}
            onCopy={copy} onSource={(link) => { const target=document.getElementById(link.anchor); target?.focus({preventScroll:true}); target?.scrollIntoView({ block:'nearest' }); }}/>
            : <div key={entry.id} className="fb-file-bubble"><Icon name="file"/><b>{entry.name}</b><button type="button" onClick={()=>downloadFile(entry)}>保存文件</button></div>)}
          {!entries.length && <p className="fb-empty">当前设备还没有会话记录。</p>}
        </div>
        <form className="fb-composer" data-eu-id="eu_L3_fb_composer" hidden={view!=='messages'} onSubmit={(e) => { e.preventDefault(); send(); }}>
          <textarea id="fb-draft" ref={draftInput} rows={2} value={draft} data-state={draft.trim()?'ready':'empty'} onChange={(e)=>updateDraft(e.target.value)}
            aria-label="消息正文" placeholder={peerDevice.paired?'写消息，或粘贴站内资料路径…':'给离线设备留一份草稿…'}
            onKeyDown={(e) => { if (e.key==='Enter'&&!e.nativeEvent.isComposing&&(e.ctrlKey||e.metaKey)) {e.preventDefault();send();} }}/>
          <div className="fb-compose-tools"><button type="button" onClick={pickFiles} aria-label="添加附件"><Icon name="attach"/></button>
            <span>Ctrl + Enter</span><button className="fb-send" id="fb-send" disabled={!draft.trim()||!peerDevice.paired}>发送<Icon name="send"/></button></div>
        </form>
        <section className="fb-queue" data-eu-id="eu_L3_fb_queue" hidden={view!=='files'} aria-label="文件队列"
          onDragOver={(e)=>{ e.preventDefault(); }} onDrop={(e)=>{e.preventDefault();stageFiles(Array.from(e.dataTransfer.files),host,peer);}}>
          <div className="fb-queue-head"><h3>文件队列</h3><small>{files.length} 个文件</small></div>
          <button type="button" className="fb-drop" onClick={pickFiles}><Icon name="file"/><b>选择或拖入文件</b></button>
          <ul>{files.map((file) => {
            const bytes = queue.progress[file.id], reading = bytes !== undefined;
            return <li key={file.id}><Icon name="file"/><div><b>{file.name}</b>
              <small>{formatBytes(file.size)} · {file.status==='linked'?'已加入会话':reading?'已读取 '+formatBytes(bytes):'待发送'}</small>
              {reading && <progress max={Math.max(1,file.size)} value={bytes} aria-label={file.name+' 读取进度'}/>}</div>
              {file.status==='linked'?<button type="button" onClick={()=>downloadFile(file)}>保存</button>
                : <button type="button" disabled={reading||file.from!==host||!peerDevice.paired} onClick={()=>void sendFile(file)}>发送文件</button>}</li>;
          })}</ul>
          {!files.length && <p className="fb-empty">尚无待传文件。</p>}
        </section>
        <input ref={picker} type="file" multiple hidden onChange={(e) => { const picked=Array.from(e.currentTarget.files ?? []);
          e.currentTarget.value=''; stageFiles(picked,pickerPair.current.from,pickerPair.current.to); }}/>
      </section>
      <aside className="fb-shelf" data-eu-id="eu_L2_fb_link_shelf" aria-labelledby="fb-links-title">
        <div className="fb-shelf-head"><Icon name="link"/><h2 id="fb-links-title">{display.narrative('fb.narrative.link_summary')}</h2>
          <div className="fb-reel"><ExactGlyphReel euId="eu_L3_fb_link_count" label="链接数" value={String(links.length)}
            fontSizePx={24} compact showControls={false} tabularMono reducedMotion={display.reduced}/></div></div>
        <div className="fb-shelf-list">{links.map((link) => linkCard(link,false))}{!links.length && <p className="fb-empty">本次会话尚无资料链接。</p>}</div>
        <button type="button" id="fb-links-trigger" data-eu-id="eu_L3_fb_links_trigger" ref={panel.trigger} aria-expanded={panel.open} aria-haspopup="dialog" onClick={panel.show}>全部链接 <span>↗</span></button>
      </aside>
    </main>
    <dialog ref={panel.dialog} className="fb-dialog" aria-labelledby="fb-dialog-title" data-eu-id="eu_L1_fb_dialog" data-state={panel.open?'open':'closed'}
      onKeyDown={trapTab} onClose={panel.restore}>
      <div className="fb-dialog-head"><h2 id="fb-dialog-title">全部会话链接</h2><button id="fb-dialog-close" type="button" onClick={panel.close}>关闭</button></div>
      {links.map((link)=>linkCard(link,true))}{links.length ? <button type="button" className="fb-copy-links" onClick={()=>void copy(links.map((l)=>l.path).join('\n'))}>复制全部路径</button>
        : <p className="fb-empty">当前会话尚无资料链接。</p>}
    </dialog>
    <div className="fb-toast" data-eu-id="eu_L1_fb_toast" role="status" aria-live="polite">{notice}</div>
    <footer className="fb-footer"><Appearance display={display}/></footer>
  </div>;
}
