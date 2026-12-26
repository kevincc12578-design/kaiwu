# 施工单 02：样板 1 · 舟式美学全集 4 套高保真可编辑复刻母版（`kw37v4-ark-pack`）

## 1. 任务目标与模型约束
- **唯一目标**：严格对照样板 1 视频（章章晴子《舟式美学平面构成海报设计》）全部 4 幅核心作品的真实图层与混合模式语法，产出 **4 套全图层可编辑 `EditorialLayerDocV2` 复刻母版**（`ark-chronos`、`ark-crow-spire`、`ark-seashell`、`ark-branch-bird`），每个视觉元素均拆为独立可移动/可改字/可换图/可调混合模式的真实图层。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`SPEC_AGENT_01_layer_kernel.md`、`assets/v37/editorial/manifest.json`（及 Wave 0 备齐的 `assets/v37/editorial/packs/manifest.json`）
- **独占写入白名单**：
  - `packages/graphic-engine/src/editorial/packs/ark-pack.ts`（新建）
  - `tests/v37/EDITORIAL/ark-pack.test.ts`（新建）
- **严禁触碰**：`doc-schema.ts`、`blend-primitives.ts`、`doc-renderer.ts`、`collage-pack.ts`、`live2d-pack.ts`、`apps/**`、`rust/**`。

## 3. 精确原画图层拆解（100% 对照原图，严禁脑补硬劈卡片穿模）

### 3.1 `ark-chronos`（《时序流转》——还原原画 PS 真实图层栈！）
共 **11 个独立可编辑图层**（按底→顶绘制序）：
1. `layer_bg_grad` (`backdrop-gradient`)：暗黑夜空渐变底 `#07090F → #111623`；
2. `layer_split_plane` (`split-plane`)：中部斜切冷灰反相面（`#7B7F87`，斜向切割中下区域，与上层差值钟表产生原画“上半黑底白刻度、下半浅底黑刻度”的经典视觉冲击！）；
3. `layer_pocket_watch` (`astrolabe-dial`, **`blendMode: 'difference'`**)：巨型机械怀表表冠 + 粗罗马数字表盘，**必须使用 `mix-blend-mode: difference`**（还原原视频字幕「钟表的图层模式改差值」！）；
4. `layer_snow_mountains` (`mountain-silhouette`)：底部左右锋利黑白雪山剪影；
5. `layer_star_chain_back` (`orbit-stars`)：环绕天使颈肩的四芒星芒星链后半弧（克莱因蓝 `#0B28FF`）；
6. `layer_subject_angel` (`subject-image`, `locked: true`, `outline: { enabled: true, color: '#0B28FF', offsetX: -6, offsetY: 5, strokeWidth: 5 }`)：透明羽翼雕塑主体 + **克莱因蓝实时轮廓偏移描边**；
7. `layer_star_chain_front` (`orbit-stars`)：环绕胸前的克莱因蓝四芒星芒星链前半弧（与后半弧一前一后穿插主体，形成真 3D 环绕纵深！）；
8. `layer_text_bird_clip` (`clipped-text-silhouette`)：右上角**克莱因蓝文字填充剪影飞鸟/蝴蝶**（还原原视频字幕「鸟的部分用文字填充」——`<clipPath>` 剪影内填满可编辑诗意小字，零穿模！）；
9. `layer_flock_birds` (`particle-flock`)：黑/白/克莱因蓝双色飞鸟群，避开天使面部中心；
10. `layer_title_left` (`vertical-calligraphy`)：左上竖排古韵宋体「时序」+ 竖向英文副标 `TIME HAS ITS ORDER`；
11. `layer_title_right` (`vertical-calligraphy`)：右侧错落竖排宋体「流转」+ 底部小标语黑底白字标签。

### 3.2 `ark-crow-spire`（《鸦守孤堡 · High Wall》——还原原画清冷蓝白哥特构成！）
共 **10 个独立可编辑图层**（底→顶）：
1. `layer_paper_white` (`backdrop-gradient`)：极简纸白底 `#F6F8FC`；
2. `layer_spire_watermark` (`palace-wave-motif` / 哥特尖塔淡蓝双塔剪影，opacity `0.28`)；
3. `layer_cobalt_bottom` (`split-plane`)：下部 38% 满宽超高饱和克莱因蓝底面 `#0B28FF` + 细微建筑暗纹；
4. `layer_star_frame` (`accent-plate`)：居中矩形蓝白星图质感画框（`#1D6BFF` 渐变叠加细线网格与圆月）；
5. `layer_cross_back` (`orbit-stars`)：淡蓝十字架与星轨细弧线；
6. `layer_subject_crow` (`subject-image`, `locked: true`, `outline: { enabled: true, color: '#FFFFFF', strokeWidth: 7 }`)：展翅黑乌鸦透明主体 + **纯白手绘感粗描边轮廓**；
7. `layer_orbit_beads` (`orbit-stars`)：环绕乌鸦的黑色细曲线轨道 + 黑白小圆珠 + 黑色锐利四芒星阵；
8. `layer_blue_flowers` (`particle-flock`)：3 朵高饱和克莱因蓝野花点缀于左上/左下/右下视觉三角；
9. `layer_titles_top` (`text-block`)：左上错落宋体「鸦守孤 / 堡静静而立」+ 右上窄高蓝色衬线 `CROW CIRCLES / THE SPIRE` + 右下竖错落白色「暮色 渐浓渐深」；
10. `layer_script_bottom` (`stroked-display-type`)：底部巨幅白色优雅花体衬线 `High Wall` + 居中英文诗句微字。

### 3.3 `ark-seashell`（《拾贝 · SEASHELL》——极简白底 + 双环路径文字！）
共 **8 个独立可编辑图层**（底→顶）：
1. `layer_white_canvas` (`backdrop-gradient`)：纯净冷白底 `#F7F9FC`；
2. `layer_blue_block` (`accent-plate`)：居中偏左高饱和克莱因蓝竖矩形 `#1E4BFF`；
3. `layer_ring_text` (`path-ring-text`)：同心细蓝双圆环 + **沿圆周弯曲排布的诗意中文弧形文字**；
4. `layer_subject_shell` (`subject-image`, `locked: true`)：蓝白线雕海螺透明主体（带白色微辉光）；
5. `layer_hollow_stars` (`orbit-stars`)：外围白色与蓝线空心细长四芒星阵；
6. `layer_inset_crop` (`accent-plate`)：左下局部纹理切片小方框；
7. `layer_title_cn` (`vertical-calligraphy`)：竖排厚描边「拾贝」+ 左上「海 贝 / 小 壳」错落排印 + 底部「海风轻轻吹了过来」；
8. `layer_footer_serif` (`stroked-display-type`)：底部顶满幅宽的蓝线空心巨字 `SEASHELL`。

### 3.4 `ark-branch-bird`（《枝头鸟 · BIRD ON THE TREE》——留白水墨枯枝 + 蓝方块！）
共 **8 个独立可编辑图层**（底→顶）：
1. `layer_mist_paper` (`backdrop-gradient`)：极浅灰白渐变宣纸底 `#F2F4F7 → #E5E9F0`；
2. `layer_mist_mountains` (`mountain-silhouette`)：底部水墨点染山石剪影；
3. `layer_cobalt_square` (`accent-plate`)：中上部居中偏左克莱因蓝纯色正方形块 `#1638FF` + 细几何参考框；
4. `layer_subject_branch` (`subject-image`, `locked: true`)：苍劲高对比黑白枯枝斜穿画布（压在蓝方块之上）；
5. `layer_white_birds` (`particle-flock`)：成群白色飞鸟穿越克莱因蓝方块并向左下飞散；
6. `layer_diagonal_poem` (`text-block`, `rotation: -32`)：沿极细蓝紫对角线倾斜排布的诗意微字；
7. `layer_title_cn` (`vertical-calligraphy`)：左上细高宋体竖排「枝头鸟」+ 细线英文 `BIRD ON THE TREE`；
8. `layer_micro_stamp` (`text-block`)：右上角「飞鸟 / 恋树」与右下角「枝头飞鸟 自在鸣唱」微印章。

## 4. 零省略契约与假 API 熔断
- 导出 `ARK_PACK_ENTRIES: EditorialPackEntry[]` 与 `createArkPackDoc(id, overrides?)`，严格遵循 `SPEC_00` 第 3.1 节类型。
- 每个母版支持独立传入任意自定义 `assets` 替换主体（缺失位图时自动退化至优雅矢量剪影占位，绝不白屏报错）。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/ark-pack.test.ts`（需在 `01` 合入后或本地通过类型断言验证：4 套母版全部 `auditEditorialDocV2(doc).ok === true`、每套 `layers.length >= 8`、`ark-chronos` 含 `blendMode === 'difference'` 与 `clipped-text-silhouette`、`ark-seashell` 含 `path-ring-text`）。
