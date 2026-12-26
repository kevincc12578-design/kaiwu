# 施工单 02：PS 标准倒序交互式图层面板 + 实拍局部放大核验（`kw37l-layers-ui`）

- **分支名**：`kw37l-layers-ui`（`codex` / `gpt-6.3-astra` / `medium` / `default`）
- **总契约**：[SPEC_00_MASTER_CONTRACT.md](./SPEC_00_MASTER_CONTRACT.md)

## 1. 独占修改边界
- `apps/workbench/src/v37/editorial/EditorialStudio.tsx`
- `apps/workbench/src/v37/editorial/editorial.css`
- `scripts/v37/render-editorial-gallery.mjs`
- `skills/kaiwu-workbench/references/editorial-poster-sop.md`

## 2. 精确修改要求

### A. 升级左栏「图层与锁区」为真实 PS/Figma 交互面板（`EditorialStudio.tsx` + `editorial.css`）
1. 替换掉原来倒序且不可操作的 `L0/L1/L2` 静态列表：
   - 标题改为 `图层堆栈（顶 → 底）`，右侧附一个精巧的「重置」按钮（一键恢复默认 `layerOrder` 并清空 `hiddenLayers`）；
   - **渲染顺序严格按 PS/Figma 习惯：最前景排最上面、最底层背景排最下面**（即 `[...(spec.layerOrder ?? roles)].reverse()`）；
   - 每行显示对应母版的真实业务元素名（从 `@kaiwu/graphic-engine/editorial` 导入 `EDITORIAL_LAYER_LABELS[id][role]`），并附简洁层标（如 `顶` / `前` / `主🔒` / `后` / `底` 或层级编号 `05..01`）；
   - 每行右侧提供 3 个精巧图标按钮（用现有 `lucide-react` 的 `ArrowUp`、`ArrowDown`、`Eye`、`EyeOff`、`LockKeyhole`）：
     - **上移一层（↑）**：在绘制栈 `layerOrder` 中向后移一位（即在画面中更靠前，UI 列表中往上移一行；已在最顶层时 disabled）；
     - **下移一层（↓）**：在绘制栈 `layerOrder` 中向前移一位（即在画面中更靠后，UI 列表中往下移一行；已在最底层时 disabled）；
     - **显隐开关（👁 / 🚫）**：点击切换该层在 `hiddenLayers` 中的状态（隐藏时行变淡+删除线）；对于 `midSubject` 锁区层显示 `🔒`（不可隐藏，但允许其他层自由跨过它上移/下移！）。
   - 样式克制精致，符合工业级设计工具审美，不挤压左栏导致横向溢出。

### B. 画廊实拍与局部零穿模核验（`scripts/v37/render-editorial-gallery.mjs`）
1. 在 `05_standalone_html_studio` 的 `file://` 真机实测中，增加真实图层面板交互验收：
   - 断言左栏图层面板按「顶 → 底」顺序呈现（第一行是前景标尺与竖排字、最后一行是暗底与天文星盘）；
   - 实测点击「倾斜色块卡片」的上移/下移或显隐开关能实时改变画布 SVG 图层结构并恢复默认状态，零报错；
2. 拍完 `01_ark_chronos_replica.png` 后，在脚本中顺手用 Playwright `page.screenshot({ clip: { x: 420, y: 80, width: 480, height: 360 } })` 或 PNG 裁剪生成局部放大图 **`01_ark_plate_closeup.png`** 到同一输出目录，方便 Master 直接肉眼 1:1 放大检验右上角蓝色卡片与天使翅膀零穿模！

### C. 更新 Skill 规范（`skills/kaiwu-workbench/references/editorial-poster-sop.md`）
- 补充「图层穿插铁律」：严禁将单张信息卡片/色块硬劈成两半跨主体前后穿模；支持通过 `layerOrder` / `hiddenLayers` 在工作台与单文件 HTML 中自由调层（PS 顶→底视图）与显隐。

## 3. 极轻自检（≤ 30 秒）
1. `node --check scripts/v37/render-editorial-gallery.mjs`
2. `pnpm check:arch`
