import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ART_DIRECTION_RECIPES, generateRecipeCss } from '../packages/registry/src/recipes.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const studio37 = process.argv.includes('--v37');
const outHtml = studio37
  ? join(process.env.KAIWU_DEMO_DIR ?? join(root,'demos'), 'motion-craft-studio-v37', 'index.html')
  : fileURLToPath(new URL('../demos/motion-craft-studio/index.html', import.meta.url));
const require = createRequire(new URL('../packages/compiler/package.json', import.meta.url));
const { buildSync } = require('esbuild');

const entrySource = `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MorphActionButton } from './packages/registry/src/components/morph-action-button/index.tsx';
import { BlurTextMorph } from './packages/registry/src/components/blur-text-morph/index.tsx';
import { OnboardingChecklist } from './packages/registry/src/components/onboarding-checklist/index.tsx';
import { OtpMorphInput } from './packages/registry/src/components/otp-morph-input/index.tsx';
import { SdkCodeSwitcher } from './packages/registry/src/components/sdk-code-switcher/index.tsx';
import { InlineStackConfirm } from './packages/registry/src/components/inline-stack-confirm/index.tsx';
import { CommuteRouteSwitcher } from './packages/registry/src/components/commute-route-switcher/index.tsx';
import { HolographicCheckoutCard } from './packages/registry/src/components/holographic-checkout-card/index.tsx';
import { CoverDropImporter } from './packages/registry/src/components/cover-drop-importer/index.tsx';
import { WeatherCurveScrubber } from './packages/registry/src/components/weather-curve-scrubber/index.tsx';
import { FluidAccordion } from './packages/registry/src/components/fluid-accordion/index.tsx';
import { SubscriptionPausePicker } from './packages/registry/src/components/subscription-pause-picker/index.tsx';
import { TabGroupBar } from './packages/registry/src/components/tab-group-bar/index.tsx';
import { BreadcrumbFileExplorer } from './packages/registry/src/components/breadcrumb-file-explorer/index.tsx';
import { AiStreamCitations } from './packages/registry/src/components/ai-stream-citations/index.tsx';
import { SecretKeyMaskRow } from './packages/registry/src/components/secret-key-mask-row/index.tsx';
import { FrostedFolderArchive } from './packages/registry/src/components/frosted-folder-archive/index.tsx';
import { InlineRewriteDraft } from './packages/registry/src/components/inline-rewrite-draft/index.tsx';

type Category = 'all' | 'primitives' | 'auth-billing' | 'workspace' | 'ai-dev';

const ITEMS: Array<{
  id: string;
  label: string;
  tag: string;
  category: Exclude<Category, 'all'>;
  render: (opts: { reducedMotion: boolean; lowGpu: boolean }) => React.ReactElement;
}> = [
  { id: 'onboarding', label: '01 · Onboarding Checklist', tag: '@kaiwu/onboarding-checklist', category: 'auth-billing', render: (o) => <OnboardingChecklist euId="eu_demo_onboarding" {...o} /> },
  { id: 'otp', label: '02 · OTP Morph Input', tag: '@kaiwu/otp-morph-input', category: 'auth-billing', render: (o) => <OtpMorphInput euId="eu_demo_otp" {...o} /> },
  { id: 'sdk', label: '03 · SDK Code Switcher', tag: '@kaiwu/sdk-code-switcher', category: 'ai-dev', render: (o) => <SdkCodeSwitcher euId="eu_demo_sdk" {...o} /> },
  { id: 'stack-confirm', label: '04 · Inline Stack Confirm', tag: '@kaiwu/inline-stack-confirm', category: 'workspace', render: (o) => <InlineStackConfirm euId="eu_demo_stack" {...o} /> },
  { id: 'commute', label: '05 · Commute Route Switcher', tag: '@kaiwu/commute-route-switcher', category: 'workspace', render: (o) => <CommuteRouteSwitcher euId="eu_demo_commute" {...o} /> },
  { id: 'checkout', label: '06 · Holographic Checkout Card', tag: '@kaiwu/holographic-checkout-card', category: 'auth-billing', render: (o) => <HolographicCheckoutCard euId="eu_demo_checkout" {...o} /> },
  { id: 'cover-drop', label: '07 · Cover Drop Importer', tag: '@kaiwu/cover-drop-importer', category: 'workspace', render: (o) => <CoverDropImporter euId="eu_demo_cover" {...o} /> },
  { id: 'weather', label: '08 · Weather Curve Scrubber', tag: '@kaiwu/weather-curve-scrubber', category: 'workspace', render: (o) => <WeatherCurveScrubber euId="eu_demo_weather" {...o} /> },
  { id: 'accordion', label: '09 · Fluid Accordion', tag: '@kaiwu/fluid-accordion', category: 'auth-billing', render: (o) => <FluidAccordion euId="eu_demo_accordion" reducedMotion={o.reducedMotion} /> },
  { id: 'pause-picker', label: '10 · Subscription Pause Picker', tag: '@kaiwu/subscription-pause-picker', category: 'auth-billing', render: (o) => <SubscriptionPausePicker euId="eu_demo_pause" {...o} /> },
  { id: 'tab-group', label: '11 · Tab Group Bar', tag: '@kaiwu/tab-group-bar', category: 'workspace', render: (o) => <TabGroupBar euId="eu_demo_tabs" reducedMotion={o.reducedMotion} /> },
  { id: 'breadcrumbs', label: '12 · Breadcrumb File Explorer', tag: '@kaiwu/breadcrumb-file-explorer', category: 'workspace', render: (o) => <BreadcrumbFileExplorer euId="eu_demo_explorer" {...o} /> },
  { id: 'ai-stream', label: '13 · AI Stream Citations', tag: '@kaiwu/ai-stream-citations', category: 'ai-dev', render: (o) => <AiStreamCitations euId="eu_demo_stream" {...o} /> },
  { id: 'api-key', label: '14 · Secret Key Mask Row', tag: '@kaiwu/secret-key-mask-row', category: 'ai-dev', render: (o) => <SecretKeyMaskRow euId="eu_demo_apikey" {...o} /> },
  { id: 'folders', label: '15 · Frosted Folder Archive', tag: '@kaiwu/frosted-folder-archive', category: 'workspace', render: (o) => <FrostedFolderArchive euId="eu_demo_folders" {...o} /> },
  { id: 'rewrite', label: '16 · Inline Rewrite Draft', tag: '@kaiwu/inline-rewrite-draft', category: 'ai-dev', render: (o) => <InlineRewriteDraft euId="eu_demo_rewrite" {...o} /> },
  { id: 'morph-btn', label: '17 · Morph Action Button', tag: '@kaiwu/morph-action-button', category: 'primitives', render: (o) => <MorphActionButton euId="eu_demo_morph_btn" {...o} /> },
  { id: 'blur-text', label: '18 · Blur Text Morph', tag: '@kaiwu/blur-text-morph', category: 'primitives', render: (o) => <BlurTextMorph euId="eu_demo_blur_text" {...o} /> },
];

function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [reducedMotion, setReducedMotion] = useState(false);
  const [lowGpu, setLowGpu] = useState(false);
  const [category, setCategory] = useState<Category>('all');

  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.reducedMotion = String(reducedMotion);
    document.documentElement.dataset.lowGpu = String(lowGpu);
  }, [theme, reducedMotion, lowGpu]);

  const filtered = category === 'all' ? ITEMS : ITEMS.filter((item) => item.category === category);

  return (
    <div data-eu-id="eu_L0_motion_craft_studio" className="mc-shell">
      <header data-eu-id="eu_L1_mc_topbar" className="mc-topbar">
        <div>
          <h1 className="mc-title">Kaiwu v3.6 · Motion Craft Studio</h1>
          <p className="mc-subtitle">
            18 live spring-physics micro-interaction components · Compositor-only M-01..M-04 verified
          </p>
        </div>
        <div className="mc-toolbar">
          <div role="tablist" aria-label="组件分类" className="mc-group">
            {([
              ['all', 'All (18)'],
              ['auth-billing', 'Auth & Billing'],
              ['workspace', 'Workspace'],
              ['ai-dev', 'AI & Dev'],
              ['primitives', 'Primitives'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={category === id}
                onClick={() => setCategory(id)}
                className={category === id ? 'mc-chip mc-chip-active' : 'mc-chip'}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mc-group">
            <button type="button" onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))} className="mc-chip">
              Theme: {theme}
            </button>
            <button type="button" aria-pressed={reducedMotion} onClick={() => setReducedMotion((v) => !v)} className={reducedMotion ? 'mc-chip mc-chip-active' : 'mc-chip'}>
              Reduced motion
            </button>
            <button type="button" aria-pressed={lowGpu} onClick={() => setLowGpu((v) => !v)} className={lowGpu ? 'mc-chip mc-chip-active' : 'mc-chip'}>
              Low GPU
            </button>
          </div>
        </div>
      </header>

      <main data-eu-id="eu_L1_mc_gallery" className="mc-grid">
        {filtered.map((item) => (
          <article key={item.id} className="mc-cell">
            <div className="mc-cell-head">
              <span className="mc-cell-title">{item.label}</span>
              <code className="mc-cell-tag">{item.tag}</code>
            </div>
            <div className="mc-cell-stage">
              {item.render({ reducedMotion, lowGpu })}
            </div>
          </article>
        ))}
      </main>
    </div>
  );
}

const mount = document.getElementById('root');
if (mount) createRoot(mount).render(<App />);
`;

const built = buildSync({
  absWorkingDir: root,
  nodePaths: [
    fileURLToPath(new URL('../apps/workbench/node_modules', import.meta.url)),
    fileURLToPath(new URL('../packages/registry/node_modules', import.meta.url)),
  ],
  stdin: {
    contents: entrySource,
    resolveDir: root,
    loader: 'tsx',
  },
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  define: { 'process.env.NODE_ENV': '"production"' },
  write: false,
});

const lightTokens = Object.entries(ART_DIRECTION_RECIPES['pro-workbench'].modes.light)
  .map(([k, v]) => `  ${k}: ${v};`)
  .join('\n');
const darkTokens = Object.entries(ART_DIRECTION_RECIPES['pro-workbench'].modes.dark)
  .map(([k, v]) => `  ${k}: ${v};`)
  .join('\n');

const html = `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Kaiwu v3.6 · Motion Craft Studio (18 Live Components)</title>
<style>
${generateRecipeCss('pro-workbench', 'light')}
:root, html[data-theme="light"] {
${lightTokens}
}
html[data-theme="dark"] {
${darkTokens}
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  min-height: 100%;
  background: var(--kw-bg);
  color: var(--kw-ink);
  font-family: var(--kw-font-sans);
  -webkit-font-smoothing: antialiased;
}
.mc-shell {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px clamp(14px, 3vw, 32px) 48px;
}
.mc-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 18px;
  margin-bottom: 22px;
  border-bottom: 1px solid var(--kw-border);
}
.mc-title {
  margin: 0;
  font-size: clamp(20px, 2.4vw, 28px);
  letter-spacing: -0.03em;
}
.mc-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--kw-ink-muted);
}
.mc-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}
.mc-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mc-chip {
  padding: 6px 11px;
  border-radius: 999px;
  border: 1px solid var(--kw-border);
  background: var(--kw-surface);
  color: var(--kw-ink);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
}
.mc-chip-active {
  background: var(--kw-ink);
  color: var(--kw-surface);
  border-color: var(--kw-ink);
}
.mc-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr));
  gap: 18px;
  align-items: start;
}
.mc-cell {
  border-radius: var(--kw-radius-lg);
  border: 1px solid var(--kw-border);
  background: var(--kw-surface-elevated);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.mc-cell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.mc-cell-title {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--kw-ink);
}
.mc-cell-tag {
  font-family: var(--kw-font-mono);
  font-size: 11px;
  color: var(--kw-ink-muted);
}
.mc-cell-stage {
  display: flex;
  justify-content: center;
  min-width: 0;
}
@media (prefers-reduced-motion: reduce) {
  .mc-chip { transition: none; }
}
</style>
</head>
<body>
<div id="root"></div>
<script>${built.outputFiles[0]!.text.replaceAll('</script>', '<\\/script>')}</script>
</body>
</html>
`;

const output = studio37
  ? (await import('../packages/compiler/src/v37-motion/studio.js')).compileMotionStudio37(html)
  : html;
mkdirSync(dirname(outHtml), { recursive: true });
writeFileSync(outHtml, output, 'utf8');
console.log(`Built ${outHtml} (${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB)`);
