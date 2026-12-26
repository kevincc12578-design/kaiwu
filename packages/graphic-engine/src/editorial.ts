export type * from './editorial/schema.js';
export * from './editorial/matting.js';
export { EDITORIAL_DIMENSIONS, EDITORIAL_LAYER_LABELS, roles, auditEditorialSpec } from './editorial/schema.js';
export { listEditorialTemplates, createEditorialSpec, applyPolarityPreset } from './editorial/templates.js';
export { renderEditorialSvg, renderEditorialHtml } from './editorial/render.js';
export * from './editorial/index-v2.js';
export { analyzeReferenceStyle, analyzeReferenceStylePng } from './editorial/style-dna.js';
export { composeFromStyleDna, type StyleCreationInput } from './editorial/style-composer.js';
