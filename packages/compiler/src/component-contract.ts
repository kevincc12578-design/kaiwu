import type { ComponentManifest, EUContractGraph, ParamValue, RecipeId } from '@kaiwu/core-contracts';

export function validWorkControls(manifest: ComponentManifest, params?: Record<string, ParamValue>) {
  if (!params || !manifest.sourceWorkId) return true;
  return Object.entries(params).every(([key, value]) => {
    if (key === 'title') return typeof value === 'string';
    const control = manifest.controls.find(item => item.key === key);
    if (!control) return false;
    if (control.type === 'boolean') return typeof value === 'boolean';
    if (control.type === 'select') return typeof value === 'string' && !!control.options?.includes(value);
    return typeof value === 'number' && Number.isFinite(value) &&
      value >= (control.min ?? -Infinity) && value <= (control.max ?? Infinity);
  });
}

/** Canonical one-component contract used by both standalone export and the workbench. */
export function componentContract(
  manifest: ComponentManifest, recipeId: RecipeId, overrides?: Record<string, ParamValue>,
): EUContractGraph {
  const rootId = `eu-comp-${manifest.slug}`;
  const defaults = Object.fromEntries(manifest.controls.map(({ key, defaultValue }) => [key, defaultValue]));
  return {
    schemaVersion: '3.6.0', projectId: manifest.slug, revision: manifest.version, title: manifest.name,
    activeDomains: ['uiux'], primaryBranch: 'WIDGET_ASSET', recipeId, rootId,
    nodes: [{
      id: rootId, name: manifest.name, level: 'L0', parentId: null, childrenIds: [],
      role: manifest.defaultEuRole, nodeKind: 'component', templateSlot: null, rendered: true, mutable: 'OPEN',
      atomRefs: [], assertions: [],
      componentRef: {
        registryId: manifest.id, versionRange: manifest.version, variant: 'default',
        paramOverrides: { ...defaults, ...overrides },
      },
      epistemic: {
        origin: 'observed', validation: 'pending',
        lineage: { sourceRefs: [manifest.id], parentRefs: [], operatorRef: 'kaiwu_artifact_export', ruleRevRefs: [], baseSnapshotRev: manifest.version },
      },
    }],
    edges: [], atoms: { surface: {}, typography: {}, layout: {}, motion: {}, spatial3d: {}, narrative: {}, evidence: {} },
    opaqueArtifactRefs: [], unresolvedRegions: [], assumptions: [],
  };
}
