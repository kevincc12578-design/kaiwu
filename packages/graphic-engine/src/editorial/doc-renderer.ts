import { renderLayer } from './blend-primitives.js';
import { buildLive2DRuntimeScript } from './cherry-kiss-rig.js';
import { assertEditorialDocV2, type EditorialLayerDocV2 } from './doc-schema.js';
import { escapeXml as xml } from './primitives.js';

export function renderEditorialDocSvg(doc: EditorialLayerDocV2): string {
  assertEditorialDocV2(doc);
  const { width, height } = doc;
  // Preserve source values, hidden layers, asset originals and optional rig/DNA for re-editing.
  return `<svg xmlns="http:&#47;&#47;www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" data-doc-id="${xml(doc.docId)}" data-polarity="${doc.polarity}" style="isolation:isolate">
    <title>${xml(doc.title)}</title><metadata id="editorial-doc-v2">${xml(JSON.stringify(doc))}</metadata>
    ${doc.layers.map(layer => renderLayer(doc, layer)).join('\n')}</svg>`;
}

// Fixed executable code only. All user data is read from text/attributes, never interpolated into JS.
const controls = `<nav aria-label="作品预览">
  <select id="focus" aria-label="单层查看"><option value="">全部图层</option></select>
  <button id="theme">切换极性</button><button id="svg">导出 SVG</button><button id="png">导出 PNG</button>
  <output role="status"></output>
</nav>
<script>
(() => {
  const svg = document.querySelector('main svg'), select = document.getElementById('focus');
  const layers = Array.from(svg.querySelectorAll(':scope > g[data-layer-id]'));
  const hidden = layers.map(g => g.getAttribute('display') === 'none');
  layers.forEach((g,i) => select.add(new Option(g.querySelector('title').textContent, String(i))));
  select.onchange = () => layers.forEach((g,i) => {
    const hide = select.value === '' ? hidden[i] : String(i) !== select.value;
    if (hide) g.setAttribute('display','none');
    else g.removeAttribute('display');
  });
  svg.addEventListener('click', event => {
    const layer = event.target.closest('g[data-layer-id]');
    select.value = layer && !select.value ? String(layers.indexOf(layer)) : '';
    select.onchange();
  });
  const modes = ['dark','vivid','inverted'], original = svg.dataset.polarity;
  document.getElementById('theme').onclick = () => {
    const next = modes[(modes.indexOf(svg.dataset.polarity)+1)%3];
    svg.dataset.polarity = next;
    const invert = (original === 'inverted') !== (next === 'inverted');
    const tone = next === 'vivid' ? 'saturate(1.7) contrast(1.12)' : 'saturate(.9) brightness(.9)';
    svg.style.filter = next === original ? '' : (invert ? 'invert(1) hue-rotate(180deg) ' : '') + tone;
  };
  function save(blob, ext) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'editorial-' + svg.dataset.polarity + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  }
  function snapshot() {
    return new Blob([new XMLSerializer().serializeToString(svg)],{ type:'image/svg+xml;charset=utf-8' });
  }
  document.getElementById('svg').onclick = () => save(snapshot(),'svg');
  document.getElementById('png').onclick = async () => {
    const url = URL.createObjectURL(snapshot()), image = new Image(), output = document.querySelector('output');
    try {
      output.textContent = '';
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image,0,0);
      const png = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
      if (!png) throw Error('PNG_ENCODE_FAILED');
      save(png,'png');
    } catch (error) { output.textContent = '导出失败 ' + error.message; }
    finally { URL.revokeObjectURL(url); }
  };
})();
</script>`;

export function renderEditorialDocHtml(doc: EditorialLayerDocV2,
  opts: { interactive?: boolean; live2dAutoplay?: boolean } = {}): string {
  const svg = renderEditorialDocSvg(doc);
  const player = doc.live2d?.mode === 'procedural-layered' && doc.live2d.rigId === 'cherry-kiss-v1'
    ? buildLive2DRuntimeScript(doc.live2d, doc, true) : '';
  const driver = doc.live2d ? `<script type="application/json" id="live2d-rig" data-autoplay="${opts.live2dAutoplay !== false}">${JSON.stringify(doc.live2d).replaceAll('<','\\u003c')}</script>
    <script id="live2d-driver">
      document.addEventListener('DOMContentLoaded', () => {
        const node = document.getElementById('live2d-rig');
        window.dispatchEvent(new CustomEvent('editorial:live2d-ready', { detail: {
          stage: document.getElementById('live2d-stage'), rig: JSON.parse(node.textContent),
          autoplay: node.dataset.autoplay === 'true'
        }}));
      });
    </script>${player}` : '';
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>${xml(doc.title)}</title>
    <style>
      body{margin:0;background:#16171b;color:white;min-height:100dvh;display:grid;place-items:center}
      main{width:min(100vw,${100*doc.width/doc.height}dvh)}svg{display:block;width:100%;height:auto}
      nav{position:fixed;top:12px;right:12px;display:flex;gap:6px;max-width:92vw;flex-wrap:wrap;padding:6px;border-radius:10px;background:#16171bee}
      select,button{font:600 13px system-ui;color:inherit;background:#34353b;padding:8px 12px;max-width:50vw;cursor:pointer;border:0;border-radius:6px}
      button:hover,button:focus-visible,#png{background:#f7f7fa;color:#111}
      output:empty{display:none}
    </style></head><body><main${doc.live2d?' id="live2d-stage"':''}>${svg}</main>${driver}${opts.interactive===false?'':controls}</body></html>`;
}
