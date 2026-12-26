/**
 * 工作台与官方冻结皮肤 Token 具名重导出入口。
 * 真实定义内联保存在 `./index.ts`，以确保单文件收集 `packages/theme-engine/src/index.ts` 时零相对导入错误。
 */
export {
  KAIWU_FROZEN_SKINS, KAIWU_FROZEN_SKIN_CATALOG, KAIWU_FROZEN_SKIN_STATIC_TOKENS, KAIWU_FROZEN_SKIN_TOKENS,
  KAIWU_WORKBENCH_THEME_CONFIG, KAIWU_WORKBENCH_THEME_TOKENS, applyDocumentThemeState, computeContrastRatio,
  isKaiwuFrozenSkinId, readDocumentThemeState, relativeLuminanceHex, renderFrozenSkinsCss,
  renderWorkbenchTokensCss, verifyFrozenSkinsContrast,
} from './index.js';
export type {
  DocumentThemePatch, DocumentThemeState, FrozenSkinContrastCheck, FrozenSkinModeTokenName, FrozenSkinModeTokens,
  FrozenSkinStaticTokenName, FrozenSkinStaticTokens, FrozenSkinTokenPair, FrozenSkinsContrastReport,
  KaiwuFrozenSkinId, KaiwuFrozenSkinMeta, RenderFrozenSkinsCssOptions, RenderWorkbenchTokensCssOptions,
  WorkbenchPaletteId, WorkbenchStaticTokenName, WorkbenchStaticTokens, WorkbenchThemeModeTokens,
  WorkbenchThemeTokenName, WorkbenchThemeTokens,
} from './index.js';
