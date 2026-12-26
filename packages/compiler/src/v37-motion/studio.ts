import { buildSync } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Explicit migration for the trusted, self-contained 3.6 Motion Craft Studio.
// Keep the original document and all of its controls, labels and actions.
export function compileMotionStudio37(source: string): string {
  if (!source.includes('<title>Kaiwu v3.6 · Motion Craft Studio') ||
      !source.includes('</head>') || !source.includes('</body>') || source.includes('data-kw-motion="3.7"')) {
    throw Error('Expected unmodified 3.6 Motion Craft Studio');
  }
  const bundle = buildSync({
    entryPoints: [fileURLToPath(new URL('./studio-runtime.ts', import.meta.url))],
    bundle: true, write: false, minify: true, format: 'iife', platform: 'browser',
  }).outputFiles[0]!.text;

  // Reserve the citation row even when React removes the region. Longer text
  // remains free to grow. The spinner makes one turn, then retains its label.
  const styles = `<style data-kw-motion="3.7">
    [data-eu-id="eu_demo_stream"] > div:last-child {
      display: grid !important;
      grid-template-rows: auto auto minmax(96px,auto);
    }
    [data-eu-id="eu_demo_morph_btn"] .kw-mab-layer[aria-hidden=true] .kw-mab-spinner {
      animation-name: none;
    }
    [data-eu-id="eu_demo_morph_btn"] .kw-mab-spinner { animation-iteration-count: 1 }
    [data-eu-id="eu_demo_checkout"] [role=tablist] > span { transition: none !important }
    /* In 3.6 the compact text effect can cancel its own reveal on rerender.
       Keep the current price legible even when that effect is interrupted. */
    [data-eu-id="eu_demo_checkout"] > div:first-of-type > div:first-child span[aria-hidden=true] {
      display: none;
    }
    [data-eu-id="eu_demo_checkout"] > div:first-of-type > div:first-child span[aria-hidden=true] + span {
      opacity: 1 !important;
      transform: none !important;
      filter: none !important;
    }
    @media (prefers-reduced-motion: reduce) {
      [data-kw-interactive] *, [data-kw-interactive] { animation: none !important; transition: none !important }
    }
  </style>`;
  return source.replace('<title>Kaiwu v3.6', '<title>Kaiwu v3.7')
    .replace('</head>', () => styles + '</head>')
    .replace('</body>', () => '<script>' + bundle.replaceAll('</script>', '<\\/script>') + '</script></body>');
}
