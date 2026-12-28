import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const DEFAULT_REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));

const FORBIDDEN_LEGACY_COLOR_RE = /#(?:1358b3|0e4691|114e91|2058e8|116354|a72843|b42135|b93f26)(?![0-9a-f])/gi;
const PREFERS_DARK_MEDIA_RE = /@media[^{]*prefers-color-scheme\s*:\s*dark/gi;
const COLOR_SCHEME_LIGHT_LOCK_RE = /color-scheme\s*:\s*light(?:\s*!important)?(?=\s*(?:;|}|$))/gi;
const CORE_TOKEN_OVERRIDE_RE = /(?:^|[{;\s])(--kw-(?:bg|ink|border|accent))\s*:/gm;
const TRANSITION_ALL_RE = /\btransition(?:-property)?\s*:\s*[^;{}]*\ball\b/gi;

const REDLINE_EU_SELECTOR_RE =
  /^(?:\[data-theme="dark"\]\s+)?\.kw-eu-level\[data-level(?:="L[0-5]"|-mismatch="true")\]$|^\.kw-eu-legend$/;

const REQUIRED_EU3_EXPORTS = [
  'projectContractToEu3',
  'projectGraphicToEu3',
  'projectEditorialV1ToEu3',
  'projectEditorialV2ToEu3',
  'projectSceneMotionToEu3',
  'projectHeadRigToEu3',
  'projectLayeredWallpaperToEu3',
  'projectSwissToEu3',
  'projectShellLensToEu3',
  'validateEu3Projection',
  'summarizeEu3EpistemicBucket',
];

const REQUIRED_EU3_KERNEL_EXPORTS = [
  { file: 'archetypes.ts', symbol: 'EU_ARCHETYPE_CATALOG' },
  { file: 'archetypes.ts', symbol: 'EU_BASELINE_LIMITS' },
  { file: 'assembly-schema.ts', symbol: 'EU_ASSEMBLY_SCHEMA_VERSION' },
  { file: 'assembly-schema.ts', symbol: 'assemblyToneToEpistemic' },
  { file: 'assembly-schema.ts', symbol: 'epistemicToAssemblyTone' },
  { file: 'joint-verifier.ts', symbol: 'verifyEuAssembly' },
  { file: 'joint-verifier.ts', symbol: 'compileAssemblyToEu3Projection' },
  { file: 'joint-verifier.ts', symbol: 'projectAssemblyToEu3' },
  { file: 'joint-verifier.ts', symbol: 'evaluateAccountFormula' },
  { file: 'assembly-bridge.ts', symbol: 'compileAssemblyToContractGraph' },
];

const EXPECTED_EU3_SLOTS = ['work', 'surface', 'region', 'subject', 'content', 'decorator'];
const EXPECTED_FROZEN_SKINS = ['kaiwu-paper', 'linear-obsidian', 'daylight-ink'];
const REQUIRED_GOLDEN_ASSEMBLIES = [
  'supply-chain-ops.eu3.json',
  'ai-eval-console.eu3.json',
  'customer-success-hub.eu3.json',
];

const FORBIDDEN_EU3_REVERSE_IMPORTS = [
  /^@kaiwu\/graphic-engine(?:\/|$)/,
  /^@kaiwu\/live2d-runtime(?:\/|$)/,
  /^@kaiwu\/registry(?:\/|$)/,
  /^@kaiwu\/compiler(?:\/|$)/,
  /(?:^|\/)demos\//,
  /(?:^|\/)baseline-starter\//,
];

const FLAGSHIP_THEME_LEAK_RE =
  /veltrix|talmo|edith|quadrupole|kinetic[-_]?loaders|code[-_]?xr|haven|refract|defined[-_]?aurora|atelier[-_]?os|kinetix[-_]?(?:compute|studio)|aether[-_]?spatial|scrolltide|ui[-_]?moments|spatial[-_]?editorial|linear[-_]?issue|screen[-_]?studio|family[-_]?wallet|poolsuite|axiom[-_]?telemetry|resend[-_]?dev|raycast[-_]?command|nothing[-_]?dot|rauno[-_]?craft|--(?:vx|tm|ed|qp|kl|cx|hv|rf|df|at|kx|ae|st|um|ln|ss|fm|ps|ax|rs|ry|nd|rn)-/i;

function listFilesRecursive(dir, predicate, excludeDirNames = new Set()) {
  if (!existsSync(dir)) return [];
  const results = [];
  const walk = (currentDir) => {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (!excludeDirNames.has(entry.name)) {
          walk(fullPath);
        }
      } else if (entry.isFile() && predicate(entry.name, fullPath)) {
        results.push(fullPath);
      }
    }
  };
  walk(dir);
  return results.sort((a, b) => a.localeCompare(b));
}

function toPosixRelative(repoRoot, filePath) {
  return path.relative(repoRoot, filePath).replaceAll('\\', '/');
}

function lineNumberAt(text, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

/** 剥离 CSS 注释并保留所有换行符，保证行号 100% 精确 */
function stripCssCommentsKeepLines(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
}

/**
 * 找出 styles.css 中必须保留字面 Hex 的红线规则区间：
 * .kw-eu-level[data-level="L0".."L5"] / .kw-eu-level[data-level-mismatch="true"] / .kw-eu-legend
 */
function findRedlineProtectedRanges(cleanCss) {
  const ranges = [];
  const ruleRe = /([^{}@;][^{}]*?)\{([^{}]*)\}/g;
  for (const match of cleanCss.matchAll(ruleRe)) {
    const rawSelector = (match[1] ?? '').trim();
    const selectors = rawSelector
      .split(',')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (selectors.length > 0 && selectors.every((sel) => REDLINE_EU_SELECTOR_RE.test(sel))) {
      ranges.push([match.index ?? 0, (match.index ?? 0) + match[0].length]);
    }
  }
  return ranges;
}

function isOffsetInRanges(offset, ranges) {
  return ranges.some(([start, end]) => offset >= start && offset < end);
}

function extractCssClassNames(cleanCss, prefixRe) {
  const names = new Set();
  for (const match of cleanCss.matchAll(prefixRe)) {
    names.add(match[1]);
  }
  return names;
}

export function checkCssGuards(repoRoot = DEFAULT_REPO_ROOT) {
  const workbenchCssDir = path.join(repoRoot, 'apps', 'workbench', 'src');
  const cssFiles = listFilesRecursive(workbenchCssDir, (name) => name.endsWith('.css'));
  const swissCss = path.join(repoRoot, 'demos', 'swiss-overprint-studio', 'src', 'styles.css');
  if (existsSync(swissCss)) cssFiles.push(swissCss);

  const violations = [];
  const counts = {
    legacyConflictColor: 0,
    prefersColorSchemeDark: 0,
    colorSchemeLightLock: 0,
    coreTokenOverride: 0,
  };

  for (const filePath of cssFiles) {
    const rel = toPosixRelative(repoRoot, filePath);
    const raw = readFileSync(filePath, 'utf8');
    const clean = stripCssCommentsKeepLines(raw);
    const isTokensSource = rel === 'apps/workbench/src/styles/tokens.css';
    const isWorkbenchStyles = rel === 'apps/workbench/src/styles.css';
    const protectedRanges = isWorkbenchStyles ? findRedlineProtectedRanges(clean) : [];

    // 1. 旧冲突色（豁免 styles.css 中 .kw-eu-level / .kw-eu-legend 红线块）
    for (const match of clean.matchAll(FORBIDDEN_LEGACY_COLOR_RE)) {
      const offset = match.index ?? 0;
      if (isOffsetInRanges(offset, protectedRanges)) continue;
      counts.legacyConflictColor += 1;
      violations.push({
        gate: 'G-CSS-01',
        rule: 'legacy_conflict_color',
        file: rel,
        line: lineNumberAt(clean, offset),
        match: match[0],
        message: `检测到已废除的旧冲突色 ${match[0]}，请改用 tokens.css 语义变量`,
      });
    }

    // 2. @media (prefers-color-scheme: dark)
    for (const match of clean.matchAll(PREFERS_DARK_MEDIA_RE)) {
      const offset = match.index ?? 0;
      counts.prefersColorSchemeDark += 1;
      violations.push({
        gate: 'G-CSS-01',
        rule: 'prefers_color_scheme_dark',
        file: rel,
        line: lineNumberAt(clean, offset),
        match: match[0].trim(),
        message: '禁止使用 @media (prefers-color-scheme: dark)，统一由 [data-theme="dark"] 驱动',
      });
    }

    // 3. 组件级 color-scheme: light 锁死（豁免 tokens.css 唯一源）
    if (!isTokensSource) {
      for (const match of clean.matchAll(COLOR_SCHEME_LIGHT_LOCK_RE)) {
        const offset = match.index ?? 0;
        if (isOffsetInRanges(offset, protectedRanges)) continue;
        counts.colorSchemeLightLock += 1;
        violations.push({
          gate: 'G-CSS-01',
          rule: 'color_scheme_light_lock',
          file: rel,
          line: lineNumberAt(clean, offset),
          match: match[0].trim(),
          message: '禁止在业务 CSS 中锁死 color-scheme: light',
        });
      }

      // 4. 业务 CSS 私自覆写核心 Token（豁免 tokens.css 唯一源）
      for (const match of clean.matchAll(CORE_TOKEN_OVERRIDE_RE)) {
        const tokenName = match[1];
        const offset = (match.index ?? 0) + match[0].indexOf(tokenName);
        if (isOffsetInRanges(offset, protectedRanges)) continue;
        counts.coreTokenOverride += 1;
        violations.push({
          gate: 'G-CSS-01',
          rule: 'core_token_override',
          file: rel,
          line: lineNumberAt(clean, offset),
          match: tokenName,
          message: `禁止在业务 CSS 中私自覆写核心 Token ${tokenName}（仅允许在 styles/tokens.css 定义）`,
        });
      }
    }
  }

  return {
    gate: 'G-CSS-01',
    ok: violations.length === 0,
    filesScanned: cssFiles.length,
    counts,
    totalViolations: violations.length,
    violations,
  };
}

export function checkShellGuards(repoRoot = DEFAULT_REPO_ROOT) {
  const srcDir = path.join(repoRoot, 'apps', 'workbench', 'src');
  const files = listFilesRecursive(
    srcDir,
    (name) => /\.[cm]?tsx?$/.test(name) && !/\.test\.tsx?$/.test(name),
  );

  const dialogs = [];
  const nestedDialogs = [];
  const windowConfirms = [];
  const details = [];

  for (const filePath of files) {
    const rel = toPosixRelative(repoRoot, filePath);
    const source = readFileSync(filePath, 'utf8');
    const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, scriptKind);

    const lineOf = (node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;

    const visit = (node, dialogDepth) => {
      let nextDialogDepth = dialogDepth;

      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        const tag = node.tagName.getText(sf);
        if (tag === 'dialog') {
          const entry = { file: rel, line: lineOf(node), tag: '<dialog>' };
          dialogs.push(entry);
          if (dialogDepth > 0) {
            nestedDialogs.push(entry);
          }
          if (ts.isJsxOpeningElement(node)) {
            nextDialogDepth = dialogDepth + 1;
          }
        } else if (tag === 'details') {
          details.push({ file: rel, line: lineOf(node), tag: '<details>' });
        }
      }

      if (ts.isCallExpression(node)) {
        const expr = node.expression;
        if (
          ts.isPropertyAccessExpression(expr) &&
          expr.name.text === 'confirm' &&
          (expr.expression.getText(sf) === 'window' ||
            expr.expression.getText(sf) === 'globalThis' ||
            expr.expression.getText(sf) === 'self')
        ) {
          windowConfirms.push({
            file: rel,
            line: lineOf(node),
            expr: expr.getText(sf),
          });
        }
      }

      ts.forEachChild(node, (child) => visit(child, nextDialogDepth));
    };

    visit(sf, 0);
  }

  const violations = [];
  if (dialogs.length > 1) {
    violations.push({
      gate: 'G-SHELL-01',
      rule: 'dialog_count_exceeded',
      message: `原生 <dialog> 声明数为 ${dialogs.length}（阈值 <= 1，全应用仅允许 BoundaryApprovalSheet）`,
      locations: dialogs,
    });
  }
  if (nestedDialogs.length > 0) {
    violations.push({
      gate: 'G-SHELL-01',
      rule: 'nested_dialog',
      message: `检测到 ${nestedDialogs.length} 处嵌套 <dialog>（阈值 === 0）`,
      locations: nestedDialogs,
    });
  }
  if (windowConfirms.length > 0) {
    violations.push({
      gate: 'G-SHELL-01',
      rule: 'window_confirm_forbidden',
      message: `检测到 ${windowConfirms.length} 处 window.confirm 调用（阈值 === 0）`,
      locations: windowConfirms,
    });
  }
  if (details.length > 8) {
    violations.push({
      gate: 'G-SHELL-01',
      rule: 'details_count_exceeded',
      message: `原生 <details> 总数为 ${details.length}（阈值 <= 8）`,
      locations: details,
    });
  }

  return {
    gate: 'G-SHELL-01',
    ok: violations.length === 0,
    filesScanned: files.length,
    metrics: {
      dialogCount: dialogs.length,
      dialogLimit: 1,
      nestedDialogCount: nestedDialogs.length,
      windowConfirmCount: windowConfirms.length,
      detailsCount: details.length,
      detailsLimit: 8,
    },
    dialogs,
    windowConfirms,
    details,
    violations,
  };
}

export function checkEu3StaticGuards(repoRoot = DEFAULT_REPO_ROOT, options = {}) {
  const strictNoIsland = options.strictNoIsland !== false;
  const violations = [];
  const warnings = [];
  const eu3Dir = path.join(repoRoot, 'packages', 'core-contracts', 'src', 'eu3');
  const typesFile = path.join(eu3Dir, 'types.ts');
  const projectorsFile = path.join(eu3Dir, 'projectors.ts');
  const themeFile = path.join(repoRoot, 'packages', 'theme-engine', 'src', 'workbench-theme.ts');

  if (!existsSync(typesFile)) {
    violations.push({
      gate: 'G-EU-01',
      rule: 'missing_eu3_types',
      file: toPosixRelative(repoRoot, typesFile),
      message: '缺少 packages/core-contracts/src/eu3/types.ts',
    });
  } else {
    const typesSource = readFileSync(typesFile, 'utf8');
    const slotMatch = /export\s+const\s+EU3_META_SLOTS\s*=\s*\[([\s\S]*?)\]\s*as\s+const/.exec(typesSource);
    if (!slotMatch) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'missing_closed_slots',
        file: toPosixRelative(repoRoot, typesFile),
        message: '未找到 EU3_META_SLOTS 封闭槽位声明',
      });
    } else {
      const declaredSlots = [...slotMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
      if (
        declaredSlots.length !== EXPECTED_EU3_SLOTS.length ||
        declaredSlots.some((slot, idx) => slot !== EXPECTED_EU3_SLOTS[idx])
      ) {
        violations.push({
          gate: 'G-EU-01',
          rule: 'invalid_closed_slots',
          file: toPosixRelative(repoRoot, typesFile),
          message: `EU3_META_SLOTS 偏离永久封闭 6 槽定义：got [${declaredSlots.join(', ')}]`,
        });
      }
    }
  }

  if (!existsSync(projectorsFile)) {
    violations.push({
      gate: 'G-EU-01',
      rule: 'missing_eu3_projectors',
      file: toPosixRelative(repoRoot, projectorsFile),
      message: '缺少 packages/core-contracts/src/eu3/projectors.ts',
    });
  } else {
    const projectorsSource = readFileSync(projectorsFile, 'utf8');
    for (const exportName of REQUIRED_EU3_EXPORTS) {
      const pattern = new RegExp(
        `(?:export\\s+(?:function|const)\\s+${exportName}\\b|export\\s*\\{[^}]*\\b${exportName}\\b[^}]*\\})`,
      );
      if (!pattern.test(projectorsSource)) {
        violations.push({
          gate: 'G-EU-01',
          rule: 'missing_projector_export',
          file: toPosixRelative(repoRoot, projectorsFile),
          message: `projectors.ts 缺少必需导出：${exportName}`,
        });
      }
    }
  }

  // 检查唯一 EU 3.0 装配内核关键导出（原版单源，取代孤岛 eu-kernel）
  for (const { file, symbol } of REQUIRED_EU3_KERNEL_EXPORTS) {
    const full = path.join(eu3Dir, file);
    if (!existsSync(full)) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'missing_eu3_kernel_file',
        file: toPosixRelative(repoRoot, full),
        message: `缺少唯一 EU 3.0 内核模块：${file}`,
      });
      continue;
    }
    const src = readFileSync(full, 'utf8');
    const pattern = new RegExp(
      `(?:export\\s+(?:function|const|type|interface)\\s+${symbol}\\b|export\\s*\\{[^}]*\\b${symbol}\\b[^}]*\\})`,
    );
    if (!pattern.test(src)) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'missing_eu3_kernel_export',
        file: toPosixRelative(repoRoot, full),
        message: `唯一 EU 3.0 内核 ${file} 缺少必需导出：${symbol}`,
      });
    }
  }

  // 检查 core-contracts/src/eu3/** 零反向依赖
  const eu3Files = listFilesRecursive(eu3Dir, (name) => /\.[cm]?ts$/.test(name));
  for (const filePath of eu3Files) {
    const rel = toPosixRelative(repoRoot, filePath);
    const source = readFileSync(filePath, 'utf8');
    const sf = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const checkSpec = (specNode) => {
      if (!specNode || !ts.isStringLiteralLike(specNode)) return;
      const dep = specNode.text;
      if (FORBIDDEN_EU3_REVERSE_IMPORTS.some((re) => re.test(dep))) {
        violations.push({
          gate: 'G-EU-01',
          rule: 'reverse_dependency_violation',
          file: rel,
          line: sf.getLineAndCharacterOfPosition(specNode.getStart(sf)).line + 1,
          match: dep,
          message: `@kaiwu/core-contracts/eu3 禁止反向导入 ${dep}`,
        });
      }
    };
    const visit = (node) => {
      if (ts.isImportDeclaration(node) || (ts.isExportDeclaration(node) && node.moduleSpecifier)) {
        checkSpec(node.moduleSpecifier);
      }
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        checkSpec(node.arguments[0]);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  // 检查 theme-engine 入口单文件自包含、模板中立与 3×2 官方冻结皮肤
  const themeIndexFile = path.join(repoRoot, 'packages', 'theme-engine', 'src', 'index.ts');
  let extraScanned = 0;
  if (existsSync(themeIndexFile)) {
    extraScanned += 1;
    const themeIndexSource = readFileSync(themeIndexFile, 'utf8');
    const leak = FLAGSHIP_THEME_LEAK_RE.exec(themeIndexSource);
    if (leak) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'theme_template_leak',
        file: toPosixRelative(repoRoot, themeIndexFile),
        match: leak[0],
        message: `theme-engine/src/index.ts 必须保持模板中立，禁止硬编码旗舰标识 "${leak[0]}"`,
      });
    }
    const relImport = /^\s*(?:import|export)\b[^;\n]*\bfrom\s+['"]([^'"]+)['"]/m.exec(themeIndexSource);
    if (relImport) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'theme_engine_not_self_contained',
        file: toPosixRelative(repoRoot, themeIndexFile),
        match: relImport[1],
        message: `theme-engine/src/index.ts 必须保持单文件自包含（兼容原生 C++20 kaiwu 编译器），禁止引用 "${relImport[1]}"`,
      });
    }

    // 校验 3×2 冻结皮肤单一事实源
    const skinListMatch = /export\s+const\s+KAIWU_FROZEN_SKINS\s*=\s*\[([\s\S]*?)\]\s*as\s+const/.exec(
      themeIndexSource,
    );
    if (!skinListMatch) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'missing_frozen_skins',
        file: toPosixRelative(repoRoot, themeIndexFile),
        message: 'packages/theme-engine/src/index.ts 缺少 KAIWU_FROZEN_SKINS 冻结皮肤声明',
      });
    } else {
      const skins = [...skinListMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
      if (
        skins.length !== EXPECTED_FROZEN_SKINS.length ||
        skins.some((skin, idx) => skin !== EXPECTED_FROZEN_SKINS[idx])
      ) {
        violations.push({
          gate: 'G-EU-01',
          rule: 'invalid_frozen_skins',
          file: toPosixRelative(repoRoot, themeIndexFile),
          message: `KAIWU_FROZEN_SKINS 偏离官方三皮肤定义：got [${skins.join(', ')}]`,
        });
      }
      for (const reqSymbol of [
        'KAIWU_FROZEN_SKIN_TOKENS',
        'renderFrozenSkinsCss',
        'verifyFrozenSkinsContrast',
      ]) {
        if (!new RegExp(`\\bexport\\s+(?:const|function)\\s+${reqSymbol}\\b`).test(themeIndexSource)) {
          violations.push({
            gate: 'G-EU-01',
            rule: 'missing_frozen_skin_api',
            file: toPosixRelative(repoRoot, themeIndexFile),
            message: `packages/theme-engine/src/index.ts 缺少 3×2 皮肤必需导出：${reqSymbol}`,
          });
        }
      }
      for (const skin of EXPECTED_FROZEN_SKINS) {
        const skinBlockRe = new RegExp(
          `['"]${skin}['"]\\s*:\\s*(?:Object\\.freeze\\s*\\(\\s*)?\\{[\\s\\S]*?\\blight\\s*:[\\s\\S]*?\\bdark\\s*:`,
        );
        if (!skinBlockRe.test(themeIndexSource)) {
          violations.push({
            gate: 'G-EU-01',
            rule: 'incomplete_frozen_skin_modes',
            file: toPosixRelative(repoRoot, themeIndexFile),
            message: `冻结皮肤 "${skin}" 缺少 light/dark 双模定义`,
          });
        }
      }
    }
  }

  // 检查 workbench-theme.ts 存在且模板中立
  if (!existsSync(themeFile)) {
    violations.push({
      gate: 'G-EU-01',
      rule: 'missing_workbench_theme',
      file: toPosixRelative(repoRoot, themeFile),
      message: '缺少 packages/theme-engine/src/workbench-theme.ts',
    });
  } else {
    extraScanned += 1;
    const themeSource = readFileSync(themeFile, 'utf8');
    const leak = FLAGSHIP_THEME_LEAK_RE.exec(themeSource);
    if (leak) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'theme_template_leak',
        file: toPosixRelative(repoRoot, themeFile),
        match: leak[0],
        message: `workbench-theme.ts 必须保持模板中立，禁止硬编码旗舰标识 "${leak[0]}"`,
      });
    }
  }

  // 检查 packages/registry/src/eu3-baseline/baseline.css（若已落盘）：0 transition:all & 0 与工作台 .kw-* 冲突
  const baselineCssFile = path.join(repoRoot, 'packages', 'registry', 'src', 'eu3-baseline', 'baseline.css');
  if (existsSync(baselineCssFile)) {
    extraScanned += 1;
    const relBaselineCss = toPosixRelative(repoRoot, baselineCssFile);
    const cleanBaselineCss = stripCssCommentsKeepLines(readFileSync(baselineCssFile, 'utf8'));

    for (const match of cleanBaselineCss.matchAll(TRANSITION_ALL_RE)) {
      violations.push({
        gate: 'G-EU-01',
        rule: 'baseline_transition_all_forbidden',
        file: relBaselineCss,
        line: lineNumberAt(cleanBaselineCss, match.index ?? 0),
        match: match[0].trim(),
        message: 'packages/registry/src/eu3-baseline/baseline.css 禁止使用 transition: all',
      });
    }

    const workbenchStylesFile = path.join(repoRoot, 'apps', 'workbench', 'src', 'styles.css');
    if (existsSync(workbenchStylesFile)) {
      const cleanWorkbenchCss = stripCssCommentsKeepLines(readFileSync(workbenchStylesFile, 'utf8'));
      const wbKwClasses = extractCssClassNames(cleanWorkbenchCss, /\.(kw-[a-z0-9_-]+)/gi);
      const baseKwClasses = extractCssClassNames(cleanBaselineCss, /\.(kw-[a-z0-9_-]+)/gi);
      const collisions = [...baseKwClasses].filter((cls) => wbKwClasses.has(cls)).sort();
      if (collisions.length > 0) {
        violations.push({
          gate: 'G-EU-01',
          rule: 'baseline_css_prefix_collision',
          file: relBaselineCss,
          match: collisions.join(', '),
          message: `基线样式与工作台 styles.css 存在 ${collisions.length} 处 .kw-* 类名冲突（须统一使用 .kwb-* 前缀）：${collisions.join(', ')}`,
        });
      }
    }
  }

  // 反孤岛永久红线 NO_ISOLATED_BASELINE_STARTER（默认严格拦截，禁止孤岛回流）
  const isolatedTargets = [
    { rel: 'baseline-starter', label: '孤立演示目录 baseline-starter/' },
    { rel: 'scripts/init-baseline-app.mjs', label: '孤立脚手架脚本 scripts/init-baseline-app.mjs' },
    { rel: 'build/一键打开-固定前端生成基线.cmd', label: '孤立玩具入口脚本 build/一键打开-固定前端生成基线.cmd' },
  ];
  const presentIslands = isolatedTargets.filter((item) =>
    existsSync(path.join(repoRoot, ...item.rel.split('/'))),
  );
  for (const island of presentIslands) {
    const entry = {
      gate: 'G-EU-01',
      rule: 'NO_ISOLATED_BASELINE_STARTER',
      file: island.rel,
      message: `检测到禁止长期存在的孤岛产物：${island.label}（须焊入原版并物理删除）`,
    };
    if (strictNoIsland) {
      violations.push(entry);
    } else {
      warnings.push(entry);
    }
  }

  return {
    gate: 'G-EU-01',
    ok: violations.length === 0,
    filesScanned: eu3Files.length + extraScanned,
    strictNoIsland,
    isolatedIslandsFound: presentIslands.map((i) => i.rel),
    warnings,
    violations,
  };
}

/**
 * G-EU-02：使用唯一 TS 内核（@kaiwu/core-contracts/eu3）联合验收主仓全部 *.eu3.json 装配单，
 * 0 重复手抄校验逻辑，并强制核验 3 份 Golden 装配单存在且全绿。
 */
export async function checkEuAssemblyFixturesGuard(repoRoot = DEFAULT_REPO_ROOT) {
  const violations = [];
  const assemblies = [];

  const goldenDir = path.join(repoRoot, 'tests', 'fixtures', 'eu3-assemblies');
  for (const requiredName of REQUIRED_GOLDEN_ASSEMBLIES) {
    const requiredPath = path.join(goldenDir, requiredName);
    if (!existsSync(requiredPath)) {
      violations.push({
        gate: 'G-EU-02',
        rule: 'missing_golden_assembly',
        file: toPosixRelative(repoRoot, requiredPath),
        message: `缺少必需的 Golden 装配单夹具：${requiredName}`,
      });
    }
  }

  const excludedDirs = new Set([
    'node_modules',
    '.git',
    'dist',
    'target',
    'baseline-starter',
    '.cache',
  ]);
  const scanRoots = [
    path.join(repoRoot, 'tests', 'fixtures', 'eu3-assemblies'),
    path.join(repoRoot, 'skills', 'kaiwu-workbench', 'assets'),
    path.join(repoRoot, 'apps'),
    path.join(repoRoot, 'packages'),
  ];
  const foundFiles = new Set();
  for (const dir of scanRoots) {
    for (const f of listFilesRecursive(dir, (name) => name.endsWith('.eu3.json'), excludedDirs)) {
      foundFiles.add(f);
    }
  }
  const targetFiles = [...foundFiles].sort((a, b) => a.localeCompare(b));

  const eu3EntryPath = path.join(repoRoot, 'packages', 'core-contracts', 'src', 'eu3', 'index.ts');
  let eu3Kernel;
  try {
    const { tsImport } = await import('tsx/esm/api');
    eu3Kernel = await tsImport(pathToFileURL(eu3EntryPath).href, import.meta.url);
  } catch (error) {
    violations.push({
      gate: 'G-EU-02',
      rule: 'eu3_kernel_load_failed',
      file: toPosixRelative(repoRoot, eu3EntryPath),
      message: `加载唯一 EU 3.0 内核失败：${error instanceof Error ? error.message : String(error)}`,
    });
    return {
      gate: 'G-EU-02',
      ok: false,
      filesScanned: targetFiles.length,
      assemblies,
      violations,
    };
  }

  for (const filePath of targetFiles) {
    const rel = toPosixRelative(repoRoot, filePath);
    let doc;
    try {
      doc = JSON.parse(readFileSync(filePath, 'utf8'));
    } catch (error) {
      violations.push({
        gate: 'G-EU-02',
        rule: 'invalid_assembly_json',
        file: rel,
        message: `JSON 解析失败：${error instanceof Error ? error.message : String(error)}`,
      });
      assemblies.push({ file: rel, ok: false, verdict: 'invalid_json', unitCount: 0, edgeCount: 0 });
      continue;
    }

    const report = eu3Kernel.verifyEuAssembly(doc);
    const projection = eu3Kernel.compileAssemblyToEu3Projection(doc);
    const projCheck = eu3Kernel.validateEu3Projection(projection);

    let contractOk = true;
    let contractError = null;
    if (report.ok) {
      try {
        eu3Kernel.compileAssemblyToContractGraph(doc, { strictVerify: true });
      } catch (err) {
        contractOk = false;
        contractError = err instanceof Error ? err.message : String(err);
      }
    }

    const itemOk = report.ok && projCheck.ok && contractOk;
    assemblies.push({
      file: rel,
      assemblyId: doc?.assemblyId ?? null,
      ok: itemOk,
      verdict: report.verdict,
      unitCount: report.stats.totalUnits,
      edgeCount: report.stats.totalEdges,
    });

    if (!report.ok) {
      for (const issue of report.issues) {
        violations.push({
          gate: 'G-EU-02',
          rule: issue.code,
          file: rel,
          message: `[${issue.attribution}/${issue.epistemicStatus}] ${issue.message}`,
        });
      }
    }
    if (!projCheck.ok) {
      for (const issue of projCheck.issues) {
        violations.push({
          gate: 'G-EU-02',
          rule: issue.code,
          file: rel,
          message: `Eu3Projection 校验失败：${issue.message}`,
        });
      }
    }
    if (!contractOk) {
      violations.push({
        gate: 'G-EU-02',
        rule: 'contract_bridge_failed',
        file: rel,
        message: `EUContractGraph 桥接失败：${contractError}`,
      });
    }
  }

  return {
    gate: 'G-EU-02',
    ok: violations.length === 0,
    filesScanned: targetFiles.length,
    assemblies,
    violations,
  };
}

/** 同步门禁入口（向后兼容 G-CSS-01 / G-SHELL-01 / G-EU-01） */
export function runUiuxGuards(repoRoot = DEFAULT_REPO_ROOT, options = {}) {
  const css = checkCssGuards(repoRoot);
  const shell = checkShellGuards(repoRoot);
  const eu3 = checkEu3StaticGuards(repoRoot, options);
  return {
    ok: css.ok && shell.ok && eu3.ok,
    gates: {
      'G-CSS-01': css,
      'G-SHELL-01': shell,
      'G-EU-01': eu3,
    },
  };
}

/** 全量异步门禁入口（G-CSS-01 / G-SHELL-01 / G-EU-01 / G-EU-02） */
export async function runAllUiuxGuards(repoRoot = DEFAULT_REPO_ROOT, options = {}) {
  const base = runUiuxGuards(repoRoot, options);
  const euAssembly = await checkEuAssemblyFixturesGuard(repoRoot);
  return {
    ok: base.ok && euAssembly.ok,
    gates: {
      ...base.gates,
      'G-EU-02': euAssembly,
    },
  };
}

function formatTextReport(result, reportOnly) {
  const lines = [];
  const {
    'G-CSS-01': css,
    'G-SHELL-01': shell,
    'G-EU-01': eu3,
    'G-EU-02': eu2,
  } = result.gates;

  lines.push(`=== 开物 v3.7 UI/UX 反腐化门禁报告 (${reportOnly ? 'REPORT ONLY' : 'STRICT'}) ===`);
  lines.push('');

  lines.push(
    `[${css.ok ? 'PASS' : 'FAIL'}] G-CSS-01 (扫描 ${css.filesScanned} 份 CSS · 违规 ${css.totalViolations} 处):`,
  );
  lines.push(
    `  - 旧冲突色: ${css.counts.legacyConflictColor} | prefers-color-scheme:dark: ${css.counts.prefersColorSchemeDark} | color-scheme:light 锁白: ${css.counts.colorSchemeLightLock} | 覆写核心 Token: ${css.counts.coreTokenOverride}`,
  );
  const cssByFile = new Map();
  for (const v of css.violations) {
    const entry = cssByFile.get(v.file) ?? [];
    entry.push(v);
    cssByFile.set(v.file, entry);
  }
  for (const [file, items] of cssByFile.entries()) {
    const summary = items.reduce((acc, item) => {
      acc[item.rule] = (acc[item.rule] ?? 0) + 1;
      return acc;
    }, {});
    lines.push(
      `  * ${file} (${items.length} 处): ${Object.entries(summary)
        .map(([k, n]) => `${k}=${n}`)
        .join(', ')}`,
    );
  }

  lines.push('');
  lines.push(`[${shell.ok ? 'PASS' : 'FAIL'}] G-SHELL-01 (扫描 ${shell.filesScanned} 份 TS/TSX):`);
  lines.push(
    `  - <dialog> 声明: ${shell.metrics.dialogCount} (阈值 <= ${shell.metrics.dialogLimit}) | 嵌套 <dialog>: ${shell.metrics.nestedDialogCount} (阈值 = 0)`,
  );
  lines.push(
    `  - window.confirm: ${shell.metrics.windowConfirmCount} (阈值 = 0) | <details> 总数: ${shell.metrics.detailsCount} (阈值 <= ${shell.metrics.detailsLimit})`,
  );
  if (shell.dialogs.length > 0) {
    lines.push(`  * <dialog> 位置: ${shell.dialogs.map((d) => `${d.file}:${d.line}`).join(', ')}`);
  }
  if (shell.windowConfirms.length > 0) {
    lines.push(
      `  * window.confirm 位置: ${shell.windowConfirms.map((c) => `${c.file}:${c.line}`).join(', ')}`,
    );
  }
  if (shell.details.length > 0) {
    const detailsByFile = new Map();
    for (const d of shell.details) {
      detailsByFile.set(d.file, (detailsByFile.get(d.file) ?? 0) + 1);
    }
    lines.push(
      `  * <details> 分布: ${[...detailsByFile.entries()]
        .map(([file, n]) => `${file}(${n})`)
        .join(', ')}`,
    );
  }

  lines.push('');
  lines.push(`[${eu3.ok ? 'PASS' : 'FAIL'}] G-EU-01 (扫描 ${eu3.filesScanned} 份核心契约/主题源码):`);
  if (eu3.violations.length === 0) {
    lines.push('  - 6 封闭元槽、9+1 投影器与唯一 EU 内核导出、0 反向导入、3×2 冻结皮肤单文件模板中立检查全部通过');
  } else {
    for (const v of eu3.violations) {
      lines.push(`  * ${v.file}${v.line ? `:${v.line}` : ''} [${v.rule}] ${v.message}`);
    }
  }
  if (eu3.warnings?.length > 0) {
    for (const w of eu3.warnings) {
      lines.push(`  ! [WARN] ${w.file} [${w.rule}] ${w.message}（传 --strict-no-island 启用硬阻断）`);
    }
  } else if (eu3.isolatedIslandsFound?.length === 0) {
    lines.push('  - NO_ISOLATED_BASELINE_STARTER: 0 孤岛残留');
  }

  if (eu2) {
    lines.push('');
    lines.push(`[${eu2.ok ? 'PASS' : 'FAIL'}] G-EU-02 (唯一内核联合验收 ${eu2.filesScanned} 份 .eu3.json 装配单):`);
    if (eu2.violations.length === 0) {
      for (const item of eu2.assemblies) {
        lines.push(`  - ${item.file} (${item.unitCount} 单元 / ${item.edgeCount} 边 · ${item.verdict})`);
      }
    } else {
      for (const v of eu2.violations) {
        lines.push(`  * ${v.file} [${v.rule}] ${v.message}`);
      }
    }
  }

  lines.push('');
  lines.push(`总结: ${result.ok ? '全部门禁通过' : '存在待清理违规项'}`);
  return lines.join('\n');
}

if (import.meta.main) {
  const args = new Set(process.argv.slice(2));
  const reportOnly = args.has('--report');
  const asJson = args.has('--json');
  const strictNoIsland = !args.has('--allow-island');
  const result = await runAllUiuxGuards(DEFAULT_REPO_ROOT, { strictNoIsland });

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTextReport(result, reportOnly));
  }

  if (!reportOnly && !result.ok) {
    process.exitCode = 1;
  }
}
