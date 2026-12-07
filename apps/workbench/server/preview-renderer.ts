import { hashCanonical, type ComponentManifest, type EUContractGraph, type ParamValue } from '@kaiwu/core-contracts';
import { escapeHtmlAttr, escapeHtmlText } from './security.js';
import { buildSandboxBridgeScript } from './preview/bridge-injector.js';
import { COMPONENT_CSS, PREVIEW_RESPONSIVE_CSS, PRO_LAYOUT_CSS, renderComponentShowcaseMarkup, renderGenericContractBody, renderProWorkbenchBody } from './preview/shell-renderer.js';
import { SPATIAL_CSS, renderSpatialShowcaseBody } from './preview/spatial-renderer.js';
import { PREVIEW_BASE_CSS, PREVIEW_MOTION_CSS, SHARED_CONTROLS_CSS, recipeVarsCss } from './preview/token-css.js';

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
  return `<!doctype html>
<html lang="zh-CN" data-theme="${defaultMode}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='10' fill='%23C84B31'/%3E%3C/svg%3E" />
<title>${escapeHtmlText(title)}</title>
<style>
${recipeVarsCss(recipeId, defaultMode, contract)}
${PREVIEW_BASE_CSS}
${PRO_LAYOUT_CSS}
${SHARED_CONTROLS_CSS}
${SPATIAL_CSS}
${COMPONENT_CSS}
${PREVIEW_MOTION_CSS}
${PREVIEW_RESPONSIVE_CSS}
</style>
</head>
<body>
${bodyHtml}
${buildSandboxBridgeScript({ controlOrigin, revision, mode: 'full' })}
</body>
</html>`;
}
