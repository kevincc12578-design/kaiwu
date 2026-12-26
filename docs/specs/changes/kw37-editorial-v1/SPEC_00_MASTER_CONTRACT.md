# 开物 v3.7 平面通解引擎、3 大复刻旗舰母版、MCP 与 Skill 升级总契约（`kw37-editorial-v1`）

Status: Done · Verified · 2026-12-13 · 合入 `kevincc/ctrl-kw37 @ b588f4c`（8 张实拍图 + 15 工具原生 MCP + Skill 同步完成）

## 1. 架构总览、核心目标、非目标与绝对红线

### 核心目标（重走开物正统路线：顶级实案复刻 → 逼出引擎通解 → 母版/MCP/Skill 沉淀）
以用户精选的 3 组高难度顶级平面/视觉样板为标杆，反向抽出 **12 枚可复用平面构成通解原语** 与 **3 套高颜值参数化旗舰平面母版**，接入工作台实时调参（免反复抄核准码）、升级原生 `kaiwu-mcp`（Rust + TS 双端）与内置 `kaiwu-workbench` Skill，并用**原图复刻 + 换图换字换色泛化 + 工作台真机 1440×900 实拍**全链路验证：

1. **母版 1 · `ark-chronos`（舟式美学 · 秩序构成，复刻标杆：章章晴子《时序·流转》）**：
   - 视觉语法：深空暗底 + 细网格坐标骨架 + 精密罗马数字天文刻度环/准星 + 左右错落竖排古韵宋体大字 + 去背高对比单色羽翼雕塑主体 + 局部高饱和克莱因蓝倾斜排文贴片 + 疏密飞鸟剪影群；
   - 默认原创主体：`assets/v37/editorial/chronos-wings.png`（720×964 透明 RGBA PNG，gflow `nano2` 实拍）。
2. **母版 2 · `kinetic-collage`（故障拼贴 · 双极反相，复刻标杆：佚名《构成与概念拼贴》图 4/5/7）**：
   - 视觉语法：高冲突色板（警戒明黄 `#FFD400` × 纯黑 `#090B0E` / 克莱因蓝紫极光 / **一键反相白底 `#F4F6FA`**）+ 矢量半调网点矩阵 + 水平像素拉丝故障切片 + 透视网格底纹 + 黑胶唱片/磨砂毛玻璃音乐信息浮卡 + 大字与雕塑碎裂主体的前后景深穿插；
   - 默认原创主体：`assets/v37/editorial/fracture-bust.png`（720×964 透明 RGBA PNG，gflow `nano2` 实拍）。
3. **母版 3 · `anime-duality`（二次元角色 · 层次穿插双态 KV，复刻标杆：道晨光《CHERRY KISS · 甜蜜的偏执》）**：
   - 视觉语法：严格 5 层景深穿插栈（暖琥珀深红光晕背景 → **后景巨幅倾斜厚重描边大字 + 硬投影** → **中景透明去背角色主体** → **前景浮游半透明发光果冻立体桃心 + 重叠雕花衬线大字 `CHERRY KISS` + 手写花体副标 `Sweet Obsession`**）+ **State A（甜美闭眼）↔ State B（偏执心瞳睁眼）一键无缝双态切换**；
   - 默认原创双态主体：`assets/v37/editorial/duality-sweet.png` 与 `assets/v37/editorial/duality-obsess.png`（960×536 像素对齐透明 RGBA PNG，gflow `nano2` 参考一致生成）。
4. **原生 `kaiwu-mcp` 与 `kaiwu-workbench` Skill 全面升级**：
   - 在 Rust 原生 `kaiwu-cli` 与 TS `packages/mcp-server` 双端新增 2 枚一级平面通解 MCP 工具：`kaiwu_editorial_list` 与 `kaiwu_editorial_render`，以及 CLI 子命令 `kaiwu editorial list|render`；
   - 升级 `skills/kaiwu-workbench/SKILL.md` 并新增 `skills/kaiwu-workbench/references/editorial-poster-sop.md`，完整沉淀 v3.6 空间旗舰 + v3.7 平面通解复刻 SOP 与 MCP 调用契约。

### 非目标
- 不修改 v3.6 的 31 套双轨模板（`apps/workbench/templates/v34/**`）与 68 枚原有组件；
- 不修改 `package.json` / `Cargo.toml` / `SKILL.md` 中的 `3.6.0` 一致性版本标记（避免破坏 `check:arch` 与 `A08`）；
- 不修改 `docs/v37/evidence/**`、`docs/v37/release-matrix/**`、`docs/v37/status/**`、`docs/specs/changes/kaiwu-v37/**` 历史冻结证据；
- 不把抖音第三方原图提交到 Git（仅使用 Wave 0 已落盘的 4 张原创 `gflow` 透明 RGBA PNG）。

### 绝对红线
1. **反硬编码铁律**：12 枚构成原语必须为参数化通用实现；3 套母版均必须通过「换文案 + 换点缀色/极性 + 换主体图 + 切画幅（`3:4`/`16:9`/`1:1`/`9:16`）」的通解泛化测试，绝不允许只能画死一张图！
2. **主体锁区保护（开物基因）**：每张渲染产出均带有明确 `data-eu-id`（L0–L2 语义树，0 裸 ID）与主体锁区 `data-eu-mutable="LOCKED"`；提供 `auditEditorialSpec` 验证主体居中边界、安全留白、对比度与零外部网络请求。
3. **100% 离线自包含、零外网**：生成的 HTML/SVG 不含任何外链 URL（`https://` / `http://` 字体或图片均禁止），所有主体图片经内联 Data URI 或本机回环加载，系统字体栈优雅降级。
4. **既有门禁零破坏**：
   - `pnpm check:arch` 必须退出 `0`（`packages/mcp-server/src/index.ts` 导出的 `KAIWU_MCP_TOOL_NAMES` 保持 10 个 v3.6 工具常量不变；`SKILL.md` 保留 `<!-- kaiwu-version: 3.6.0 -->`、`4360`、`4361`、`kaiwu-mcp`）；
   - `rust/crates/kaiwu-cli/src/mcp_tools.rs` 的 `discovery(true)` 保持精确 10 个 v3.6 工具，`discovery(false)` 返回完整 **15 个** v3.7 工具；
   - `tests/v37/C08/trial.mjs`、`STANDARD/channels.mjs`、`KBWIRE/workbench.mjs`、`server-security.test.ts` 全部继续绿灯。
5. **唯一共享构建缓存**：`CARGO_TARGET_DIR=D:\orca库\.shared-target-kw37`、`CARGO_BUILD_JOBS=4`；全员 `codex` + `gpt-6.3-astra`，服务档 `default`（禁加速）。

---

## 2. 冻结路由与目录拓扑契约

- 新增原创展示主体目录（Wave 0 已提交）：`assets/v37/editorial/{chronos-wings,fracture-bust,duality-sweet,duality-obsess}.png` + `manifest.json`
- 新增平面通解引擎子包导出：`@kaiwu/graphic-engine/editorial` → `packages/graphic-engine/src/editorial.ts`
- 工作台入口路由：`/?editorial=<ark-chronos|kinetic-collage|anime-duality>`（直达平面母版实验室，挂起后台 3D iframe 保持冷开 < 300 ms）以及 `TopBar` 按钮「平面母版」
- Rust 原生 CLI 与 MCP：`kaiwu editorial list [--json]`、`kaiwu editorial render --template <id> ...`；MCP 工具 `kaiwu_editorial_list`、`kaiwu_editorial_render`
- 实机复刻与泛化图库输出目录（不提交 Git）：`D:\orca库\开物v3.7\build\Kaiwu-v3.7-Editorial\`

---

## 3. 全量零省略数据 Schema（TS 与 Rust 双端严格一致，camelCase JSON）

### 3.1 核心枚举与类型（冻结在 `packages/graphic-engine/src/editorial/schema.ts`）
```ts
export type EditorialTemplateId = 'ark-chronos' | 'kinetic-collage' | 'anime-duality';
export type EditorialAspect = '3:4' | '16:9' | '1:1' | '9:16';
export type EditorialPolarity = 'dark' | 'vivid' | 'inverted';
export type EditorialDualityState = 'sweet' | 'intense';

export type EditorialPrimitiveId =
  | 'DepthStack'
  | 'HalftoneMatrix'
  | 'GlitchSlice'
  | 'AstrolabeDial'
  | 'VerticalCalligraphy'
  | 'StrokedBackdropType'
  | 'EditorialSerifLockup'
  | 'GlassCardOverlay'
  | 'LuminousStickerField'
  | 'InvertedPolarityTheme'
  | 'DualityStateSwitch'
  | 'SubjectLockZone';

export interface EditorialPalette {
  backdrop: string;      // 主画布底色 Hex
  backdropAlt: string;   // 渐变副底色 Hex
  accent: string;        // 核心高饱和撞色 Hex（克莱因蓝 / 警戒黄 / 炽热暖橘等）
  accentSecondary: string; // 次点缀色 Hex（朱红 / 荧光紫 / 粉金等）
  ink: string;           // 主文字色 Hex
  inkMuted: string;      // 辅文/刻度细线色 Hex
  stroke: string;        // 粗体描边色 Hex
}

export interface EditorialCopy {
  primaryTitle: string;    // 主标题（如 "时序" / "SOLAR FRACTURE" / "CHERRY KISS"）
  secondaryTitle: string;  // 副标题或右侧竖排字（如 "流转" / "失真重构" / "Sweet Obsession"）
  backdropDisplay: string; // 后景巨幅穿插字（如 "CHRONOS" / "FRACTURE" / "チュッ"）
  tagline: string;         // 英文/微标说明（如 "TIME HAS ITS ORDER" / "CONCEPT COLLAGE 05" / "SWEET OBSESSION"）
  microNote: string;       // 倾斜色块/毛玻璃卡片内小字（多行以 \n 分隔）
  stampCode: string;       // 序号/印章徽码（如 "ARK-01 // 05.30" / "KINETIC-05" / "NO.03 // DUALITY"）
}

export interface EditorialKnobs {
  halftoneDensity: number;   // 0..1 半调网点强度
  glitchIntensity: number;   // 0..1 像素拉丝/错位切片强度
  dialOpacity: number;       // 0..1 刻度星盘/轨道细线不透明度
  stickerCount: number;      // 0..24 漂浮粒子/飞鸟/发光果冻桃心数量
  backdropTypeScale: number; // 0.6..1.5 后景穿插巨字缩放系数
  subjectScale: number;      // 0.7..1.35 中景主体缩放（受 SubjectLockZone 安全约束）
  seed: number;              // 正整数，保证随机粒子/切片 100% 确定性复现
}

export interface EditorialGlassCard {
  enabled: boolean;
  label: string;       // 如 "NOW PLAYING" / "SPEC 05"
  title: string;       // 如 "Love Me · Soft Spot"
  subtitle: string;    // 如 "01:42 / 03:28"
}

export interface EditorialEuNode {
  id: string;
  level: 'L0' | 'L1' | 'L2';
  displayName: string;
  mutable: 'OPEN' | 'LOCKED';
  layerRole: 'backdrop' | 'bgTypography' | 'midSubject' | 'fgAccent' | 'fgTypography';
}

export interface EditorialPosterSpecV1 {
  schemaVersion: '3.7.0';
  templateId: EditorialTemplateId;
  aspect: EditorialAspect;
  polarity: EditorialPolarity;
  dualityState: EditorialDualityState;
  palette: EditorialPalette;
  copy: EditorialCopy;
  knobs: EditorialKnobs;
  glassCard: EditorialGlassCard;
  subjectPrimaryRef: string;    // 默认指向内置资产 key 或自定义键
  subjectSecondaryRef?: string; // 双态第二状态主体 key（anime-duality 默认启用）
  primitives: EditorialPrimitiveId[];
  euNodes: EditorialEuNode[];
}

export interface EditorialAssetMap {
  primaryDataUri?: string;   // data:image/png;base64,... 或 SVG data URI
  secondaryDataUri?: string; // 双态 State B data URI
}

export interface EditorialAuditResult {
  ok: boolean;
  templateId: EditorialTemplateId;
  aspect: EditorialAspect;
  width: number;
  height: number;
  lockedEuIds: string[];
  primitiveCount: number;
  externalUrlCount: number;
  issues: Array<{ code: string; message: string }>;
}

export interface EditorialTemplateMeta {
  id: EditorialTemplateId;
  name: string;
  styleFamily: string;
  referenceNote: string;
  defaultAspect: EditorialAspect;
  supportedAspects: EditorialAspect[];
  supportsDuality: boolean;
  supportsPolarity: EditorialPolarity[];
  primitives: EditorialPrimitiveId[];
  defaultPrimaryAsset: string;
  defaultSecondaryAsset?: string;
  euNodes: EditorialEuNode[];
}
```

### 3.2 `@kaiwu/graphic-engine/editorial` 冻结导出函数签名
```ts
export const EDITORIAL_DIMENSIONS: Record<EditorialAspect, { width: number; height: number }> = {
  '3:4': { width: 900, height: 1200 },
  '16:9': { width: 1280, height: 720 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 900, height: 1600 },
};

export function listEditorialTemplates(): EditorialTemplateMeta[];
export function createEditorialSpec(
  templateId: EditorialTemplateId,
  overrides?: {
    aspect?: EditorialAspect;
    polarity?: EditorialPolarity;
    dualityState?: EditorialDualityState;
    palette?: Partial<EditorialPalette>;
    copy?: Partial<EditorialCopy>;
    knobs?: Partial<EditorialKnobs>;
    glassCard?: Partial<EditorialGlassCard>;
  },
): EditorialPosterSpecV1;
export function applyPolarityPreset(
  spec: EditorialPosterSpecV1,
  polarity: EditorialPolarity,
): EditorialPosterSpecV1;
export function auditEditorialSpec(spec: EditorialPosterSpecV1): EditorialAuditResult;
export function renderEditorialSvg(
  spec: EditorialPosterSpecV1,
  assets?: EditorialAssetMap,
): string;
export function renderEditorialHtml(
  spec: EditorialPosterSpecV1,
  assets?: EditorialAssetMap,
  options?: { interactiveControls?: boolean },
): string;
```

---

## 4. 冻结 MCP 工具契约（Rust + TS 双端一致）

1. **`kaiwu_editorial_list`**（`readOnlyHint: true`）：
   - 入参：`{ templateId?: "ark-chronos" | "kinetic-collage" | "anime-duality" }`（`additionalProperties: false`）
   - 返回：`{ version: "3.7.0", primitiveCatalog: EditorialPrimitiveId[], templates: EditorialTemplateMeta[] }`
2. **`kaiwu_editorial_render`**（`readOnlyHint: false`）：
   - 入参（`additionalProperties: false`）：
     ```json
     {
       "templateId": "ark-chronos | kinetic-collage | anime-duality (required)",
       "aspect": "3:4 | 16:9 | 1:1 | 9:16 (optional)",
       "polarity": "dark | vivid | inverted (optional)",
       "dualityState": "sweet | intense (optional)",
       "primaryTitle": "string (optional)",
       "secondaryTitle": "string (optional)",
       "backdropDisplay": "string (optional)",
       "tagline": "string (optional)",
       "microNote": "string (optional)",
       "accentColor": "hex string (optional)",
       "halftoneDensity": "number 0..1 (optional)",
       "glitchIntensity": "number 0..1 (optional)",
       "stickerCount": "integer 0..24 (optional)",
       "subjectImagePath": "optional local PNG/JPG path to replace subject",
       "secondarySubjectImagePath": "optional local PNG/JPG path for duality state B",
       "outDir": "optional absolute/relative output directory to write poster.svg, poster.html, spec.json",
       "interactiveControls": "boolean (default true)"
     }
     ```
   - 返回：`{ ok: true, templateId, aspect, width, height, polarity, dualityState, audit, spec, svgSha256, htmlSha256, writtenFiles?: { svg, html, specJson }, htmlPreviewChars }`（若未传 `outDir`，直接内联返回 `svg` 与 `html` 摘要及完整 `spec`/`audit`；传入 `outDir` 时安全落盘 `poster.svg`、`poster.html`、`spec.json` 并返回绝对路径与 SHA-256）。

---

## 5. 跨端视觉 Token 与三套复刻母版高保真配色规范

| 母版 | 默认极性 | 精确色板 | 关键层次与视觉签名 |
|---|---|---|---|
| **`ark-chronos`**（舟式美学） | `dark` | 底 `#07090F`→`#0D1324`；撞色克莱因蓝 `#1B3BFF`；次色冰青 `#46D6FF`；字 `#F2F5FA`；细线 `#3A4B6E` | 顶部/底部细坐标刻度 + 中心双环罗马数字天文钟盘 + 透明羽翼雕塑居中 + 右上倾斜克莱因蓝排文贴片（旋转 `-10deg` + 多行微字）+ 左右错落竖排衬线大字「时序」「流转」+ 飞鸟剪影群 |
| **`kinetic-collage`**（故障拼贴） | `vivid`（支持 `dark` 蓝紫极光 & `inverted` 纯白反相 `#F5F7FB`） | `vivid`：底 `#0A0B0D` + 顶部/局部警戒明黄 `#FFD400` 色块，字 `#FFFFFF`，高光 `#FFE64D`；`inverted`：底 `#F5F7FB`，撞色 `#1E3CFF` + `#7B2EFF`，字 `#0E1118` | 矢量半调网点矩阵 + 透视网格地平面 + 裂解石膏白鸽透明主体 + 水平错位故障拉丝切片（`clipPath` 分条水平错移 + 青/黄/红微色散）+ 左下黑胶轮廓 + 中右磨砂毛玻璃音乐卡片（含播放进度条与曲目）+ 穿透主体的大字 |
| **`anime-duality`**（二次元双态 KV） | `vivid`（暖琥珀暗红） | 底 `#1E0905`→`#9C3B14` 径向暖光晕；后景巨字填充 `#120B0A` 描边 `#FFF5EA`（6px）+ 硬投影 `#3D1106`；前景主标 `#FFFDF9`；果冻桃心 `#FF4F8B`→`#FF99C2`；次色 `#FFB347` | **严格 5 层景深**：L1 暖橘暗红径向光晕与暗角 → L2 后景巨幅倾斜厚重描边日/中文粗体大字（左/右穿插在角色头发背后，旋转 `-8deg`）→ L3 中景透明去背比心少女（State A 甜美闭眼 / State B 偏执心瞳睁眼无缝切换）→ L4 环绕人物的半透明发光果冻立体桃心（径向光泽高光 + 外弥散光晕）→ L5 下方居中重叠雕花衬线大字 `CHERRY KISS` + 右侧斜体花体 `Sweet Obsession` |

---

## 6. 100% 物理互斥文件归属矩阵与依赖顺序

| 分支 | 模型与档位 | 独占白名单 | 合并序 |
| :--- | :--- | :--- | :---: |
| `kw37e-engine` | `gpt-6.3-astra` · `high` | `packages/graphic-engine/package.json`, `packages/graphic-engine/src/editorial.ts`, `packages/graphic-engine/src/editorial/{schema,primitives,templates,render}.ts`, `tests/v37/EDITORIAL/engine.test.ts` | **1（底座先合）** |
| `kw37e-workbench` | `gpt-6.3-astra` · `medium` | `apps/workbench/src/v37/editorial/{EditorialStudio.tsx,editorial.css}`, `apps/workbench/src/components/TopBar.tsx`, `apps/workbench/src/App.tsx`, `scripts/v37/render-editorial-gallery.mjs` | **2（依赖 1 导出）** |
| `kw37e-mcp-skill` | `gpt-6.3-astra` · `high` | `rust/crates/kaiwu-cli/src/{editorial.rs,main.rs,mcp_tools.rs,mcp.rs,engine.rs}`, `packages/mcp-server/src/{server.ts,index.ts}`, `tests/v37/D07/tools.rs`, `skills/kaiwu-workbench/{SKILL.md,references/editorial-poster-sop.md,references/cli-and-rules.md}` | **3（独立并行）** |
