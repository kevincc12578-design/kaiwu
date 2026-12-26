import {
  buildEuAssemblySingleFileHtml,
  compileEuAssemblyProject,
  isEuAssemblyCompileError,
} from '@kaiwu/compiler';
import {
  KAIWU_FROZEN_SKINS,
  isKaiwuFrozenSkinId,
  type ArtDirectionRecipe,
  type ComponentManifest,
  type KaiwuFrozenSkinId,
  type KaiwuFrozenThemeMode,
} from '@kaiwu/core-contracts';
import {
  EU3_BASELINE_MANIFESTS,
  type Eu3BaselineComponentManifest,
} from '@kaiwu/registry/eu3-baseline';
import type { StoredEuAssemblyRecord } from './eu-assembly-store.js';
import type { WorkbenchProjectDetail } from './runtime-bridge.js';
import { WorkbenchHttpError } from './security.js';

export interface FrozenSkinDescriptor {
  readonly id: KaiwuFrozenSkinId;
  readonly name: string;
  readonly tagline: string;
}

export const FROZEN_SKIN_DESCRIPTORS: readonly FrozenSkinDescriptor[] = Object.freeze([
  { id: 'kaiwu-paper', name: '开物宣纸', tagline: '宣纸暖白 / 墨夜黑 + 朱砂主色' },
  { id: 'linear-obsidian', name: '深墨冷靛', tagline: '极简工程师风 · 锐利细线 + 冷靛主色' },
  { id: 'daylight-ink', name: '纸墨护眼', tagline: '暖米纸 / 深咖炭 + 墨绿主色' },
]);

export interface EuAssemblyPreviewContext {
  readonly controlOrigin: string;
  readonly mode?: KaiwuFrozenThemeMode;
  readonly skin?: KaiwuFrozenSkinId;
  readonly revision?: string;
}

/**
 * 在 `/api/v1/registry` 响应中增量附加 17 枚 EU 基线组件元数据与 3 套冻结皮肤目录，
 * 严格保持既有 `components`（68 枚）与 `recipes`（2 枚）计数零污染。
 */
export function augmentRegistryResponse(base: {
  components: ComponentManifest[];
  recipes: ArtDirectionRecipe[];
}): {
  components: ComponentManifest[];
  recipes: ArtDirectionRecipe[];
  eu3Baseline: readonly Eu3BaselineComponentManifest[];
  frozenSkins: readonly FrozenSkinDescriptor[];
} {
  return {
    components: base.components,
    recipes: base.recipes,
    eu3Baseline: EU3_BASELINE_MANIFESTS,
    frozenSkins: FROZEN_SKIN_DESCRIPTORS,
  };
}

/** `GET /api/v1/eu3-baseline` 独立清单元数据载荷 */
export function buildEu3BaselineApiPayload(): {
  components: readonly Eu3BaselineComponentManifest[];
  skins: readonly FrozenSkinDescriptor[];
  skinIds: readonly KaiwuFrozenSkinId[];
} {
  return {
    components: EU3_BASELINE_MANIFESTS,
    skins: FROZEN_SKIN_DESCRIPTORS,
    skinIds: KAIWU_FROZEN_SKINS,
  };
}

/** 组装 `GET /api/v1/projects/:id` 详情载荷（透传权威 eu3Projection / eu3Report / assemblyDocument） */
export function formatProjectDetailResponse(detail: WorkbenchProjectDetail, previewOrigin: string) {
  return {
    contract: detail.contract,
    latestWitness: detail.latestWitness,
    previewUrl: `${previewOrigin}/preview/${detail.contract.projectId}`,
    witnessVerifiedOffline: detail.witnessVerifiedOffline ?? false,
    format: detail.format ?? 'v36-dual',
    policyId: detail.policyId ?? 'standard_v36',
    ...(detail.eu3Projection ? { eu3Projection: detail.eu3Projection } : {}),
    ...(detail.eu3Report ? { eu3Report: detail.eu3Report } : {}),
    ...(detail.assemblyDocument ? { assemblyDocument: detail.assemblyDocument } : {}),
  };
}

/** 解析 4361 预览请求 query 参数中的 mode 与 skin */
export function parsePreviewQueryContext(
  parsedUrl: URL,
  controlOrigin: string,
): EuAssemblyPreviewContext {
  const modeParam = parsedUrl.searchParams.get('mode');
  const skinParam = parsedUrl.searchParams.get('skin');
  return {
    controlOrigin,
    mode: modeParam === 'light' || modeParam === 'dark' ? modeParam : undefined,
    skin: isKaiwuFrozenSkinId(skinParam) ? skinParam : undefined,
  };
}

/** 4361 隔离沙箱预览编译：直接调用 `@kaiwu/compiler` 的 `buildEuAssemblySingleFileHtml` */
export async function renderEuAssemblyPreview(
  record: StoredEuAssemblyRecord,
  context: EuAssemblyPreviewContext,
): Promise<{ html: string; artifactHash: string; revision: string }> {
  const revision = context.revision ?? record.contract.revision;
  const doc =
    revision === record.assemblyDocument.revision
      ? record.assemblyDocument
      : { ...record.assemblyDocument, revision };
  try {
    const built = await buildEuAssemblySingleFileHtml(doc, {
      includeBridge: true,
      fontMode: 'inline',
      renderMode: 'prerender',
      controlOrigin: context.controlOrigin,
      mode: context.mode ?? doc.theme,
      skin: context.skin ?? doc.skin,
    });
    return {
      html: built.html,
      artifactHash: built.artifactHash,
      revision,
    };
  } catch (error) {
    if (isEuAssemblyCompileError(error)) {
      throw new WorkbenchHttpError(422, error.code, error.message, error.report);
    }
    throw error;
  }
}

/** 真机证伪产物编译（无 Bridge、内联字体、SSR 首屏预渲染） */
export async function renderEuAssemblyVerifyArtifact(
  record: StoredEuAssemblyRecord,
  controlOrigin: string,
): Promise<{ html: string; artifactHash: string }> {
  try {
    const built = await buildEuAssemblySingleFileHtml(record.assemblyDocument, {
      includeBridge: false,
      fontMode: 'inline',
      renderMode: 'prerender',
      controlOrigin,
      mode: record.assemblyDocument.theme,
      skin: record.assemblyDocument.skin,
    });
    return { html: built.html, artifactHash: built.artifactHash };
  } catch (error) {
    if (isEuAssemblyCompileError(error)) {
      throw new WorkbenchHttpError(422, error.code, error.message, error.report);
    }
    throw error;
  }
}

/** EU 装配项目导出（支持 single-file-html 与 react-source 双轨） */
export async function exportEuAssemblyArtifact(
  record: StoredEuAssemblyRecord,
  target: 'react-source' | 'single-file-html',
  controlOrigin: string,
): Promise<{ target: string; files: Array<{ path: string; content: string }>; artifactHash: string }> {
  try {
    if (target === 'single-file-html') {
      const built = await buildEuAssemblySingleFileHtml(record.assemblyDocument, {
        includeBridge: false,
        fontMode: 'inline',
        renderMode: 'prerender',
        controlOrigin,
      });
      return {
        target,
        files: [{ path: `${record.projectId}.standalone.html`, content: built.html }],
        artifactHash: built.artifactHash,
      };
    }
    const compiled = await compileEuAssemblyProject(record.assemblyDocument, {
      target: 'react-source',
      includeBridge: false,
      fontMode: 'inline',
      renderMode: 'prerender',
      controlOrigin,
    });
    return {
      target,
      files: compiled.reactSource?.files ?? compiled.files ?? [],
      artifactHash: compiled.reactSource?.artifactHash ?? compiled.artifactHash,
    };
  } catch (error) {
    if (isEuAssemblyCompileError(error)) {
      throw new WorkbenchHttpError(422, error.code, error.message, error.report);
    }
    throw error;
  }
}
