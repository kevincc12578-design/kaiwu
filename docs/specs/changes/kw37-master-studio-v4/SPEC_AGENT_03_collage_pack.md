# 施工单 03：样板 2 · 概念构成拼贴全集 11 套高保真可编辑复刻母版（`kw37v4-collage-pack`）

## 1. 任务目标与模型约束
- **唯一目标**：将样板 2（佚名《概念构成拼贴》图集）全部 **11 张实际作品原图（`s2_collage_04..15`，不含 2 张纯封面文字图）** 逐一拆解成 **11 套全图层可编辑 `EditorialLayerDocV2` 复刻母版**，每一套都具备鲜明的构成语法、混合模式、半调/故障/弹窗/播放卡/月相/射线原语与可拖拽编辑图层。
- **执行配置**：`codex` / `gpt-6.3-astra` / `high` / 标准服务档 `default`。

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`SPEC_00_MASTER_CONTRACT.md`、`SPEC_AGENT_01_layer_kernel.md`、`assets/v37/editorial/packs/manifest.json`
- **独占写入白名单**：
  - `packages/graphic-engine/src/editorial/packs/collage-pack.ts`（新建）
  - `tests/v37/EDITORIAL/collage-pack.test.ts`（新建）
- **严禁触碰**：`doc-schema.ts`、`blend-primitives.ts`、`ark-pack.ts`、`live2d-pack.ts`、`apps/**`、`rust/**`。

## 3. 11 套拼贴母版逐一精确图层规格（每套 8~14 个独立可编辑图层）

| # | 母版 ID | 对应原图 | 默认画幅与色板 | 核心可编辑图层构成（底 → 顶） |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **`collage-crimson-shrine`** | `s2_collage_04` | `3:4` 暗黑朱红×青铜 (`#0A090B` / `#C81E1E` / `#2DD4BF`) | 暗夜双联分底 → 红布帘与青红波点半调 → 上联朱红「囍」中轴卷轴与蝴蝶云烟 → 下联青红双色佛像雕塑主体（`locked`）→ 荧光青烟雾飘带（`screen`）→ 横向红青剪纸人拉花链 → 前景发光白莲花与古风竖排字 |
| 2 | **`collage-cobalt-cosmos`** | `s2_collage_05` | `9:16` / `3:4` 深黑×克莱因蓝 (`#06080F` / `#132BFF` / `#FFFFFF`) | 蓝白正交坐标网格底 → 多段分栏分割线 → 放射白色尖芒满月 + 横穿画面的克莱因蓝光带 + 底部雪山 → 中景透明雕像主体（`locked`）+ 线框枯枝与蓝条纹月 → 倾斜星轨环与双色飞鸟群 → 标题与序号印章 |
| 3 | **`collage-scarlet-hands`** | `s2_collage_06` | `16:9` 猩红×电青 (`#EA0B0B` / `#1EF5FF` / `#0C0C0F`) | 高饱和纯猩红底 → 左倾黑色半调三角块 + 居中电青发光光环（`screen`）→ 左侧古典石膏像 + 右侧黑白玫瑰花束 → 中央高对比颗粒双手主体（`locked`）→ 缠绕银蛇与红黑眼睛星芒 → 底部优雅花体主标 `Sample` 与故障方块 |
| 4 | **`collage-twin-landscape`** | `s2_collage_07` | `3:4` 暗黑×绯红×青绿 (`#0B0C0E` / `#B91C1C` / `#3CA696`) | 上下联暗黑底 → 上联对称双红影伸手 + 十二月相圆环 + 中央噪点双生核心主体（`locked`）→ 下联青绿像素拉丝波浪山水（`wave-landscape`）+ 同心圆环切白鸽 → 四角朱红大字「雙 / 生」与顶条竖文金句 |
| 5 | **`collage-win95-cyber`** | `s2_collage_08` | `16:9` 赛博黑×紫×荧光粉 (`#06050B` / `#6D28D9` / `#FF00FF` / `#1B3BFF`) | 暗黑网格与紫蓝故障底纹 → 左上角**层叠 8 层 `Windows 95 / Not found.` 经典报错弹窗瀑布**（`win95-cascade`，文案可改！）→ 左侧荧光粉条与像素花朵 → 中央高对比反白机械肋骨主体（`locked`）→ 右侧故障监控眼框与深蓝蓝屏代码框 `NOT WORTH IT.` → 紫色细折线标注引导线 |
| 6 | **`collage-yellow-vinyl`** | `s2_collage_09` | `3:4` 明黄×纯黑 (`#FFD400` / `#0A0B0D` / `#FFFFFF`) | 明黄斜切底 + 黑底半调网点 + 底部透视地平线网格 → 左侧黑胶唱片（`vinyl-disc`）+ 后景巨字 `FRACTURE` → 中央裂解雕塑白鸽主体（`locked`）+ 水平波形故障拉丝切片（`glitch-bands`）→ 右下磨砂毛玻璃 `iPhone Love Me · Soft Spot` 播放卡（`glass-player-card`）→ 顶部条码/月相 + 底部 `SOLAR FRACTURE / 失真重构` |
| 7 | **`collage-duotone-fish`** | `s2_collage_11` | `3:4` 红蓝暗黑×蓝白点阵 (`#0A0B14` / `#D91E1E` / `#1E3CFF`) | 上下双联底 → 上联红蓝双色半调网格 + 对称双鱼头与银色刀叉 + 红色十字架 + 弧形十二月相 → 下联蓝白方块像素网点渐变 + 放射刻度圆环 + 裂面双头雕像主体（`locked`）+ 底部红色手印与像素方框切片 |
| 8 | **`collage-guoshi-palace`** | `s2_collage_12` | `16:9` 朱红×钴蓝×鎏金 (`#0B1228` / `#E61E1E` / `#1B3CFF` / `#FFFFFF`) | 蓝红浮世绘海浪与传统织锦底纹拼接 → 左侧红色剪影鸟居与落日 → 中央朱红背光+高饱和钴蓝屋檐中式宫殿主体（`locked`）→ 右侧巨幅白色放射刀光撕裂（`pop-rays` + `difference` 局部穿插）→ 左下蓝海浪与底部蓝字「国士无双」 |
| 9 | **`collage-mono-dove-grid`** | `s2_collage_13` | `9:16` / `3:4` 极简灰白×克莱因蓝 (`#EAECEF` / `#143BFF` / `#111318`) | 浅灰网格与半调边框底 → 顶部放射线月相圆盘 → 中部横贯**克莱因蓝纯色矩条**（压在背景层）+ 对称悬停双手/星轨坐标线 → 中景展翅白鸽/天使透明主体（`locked`）+ 居中同心圆线环 → 几何蓝白坐标标尺与散落飞鸟 |
| 10 | **`collage-mobius-invert`** | `s2_collage_14` | `3:4` 双极黑白×钴紫蓝 (`#090B10` ↔ `#F2F4F8` / `#2845FF` / `#7C3AED`) | 支持 `dark` / `inverted` 一键精准双极反相底 + 半调微点 → 细黑/白椭圆星轨轨道群 → 左右双圆盘（左侧花卉暗影、右侧像素化方形点阵头像）→ 中央蓝紫金属质感莫比乌斯环（`mobius-ribbon`）+ 飞鸟主体（`locked`）→ 边缘青白/紫蓝闪电飘带与剪贴矩形框 |
| 11 | **`collage-pop-rays`** | `s2_collage_15` | `3:4` 波普克莱因蓝×草绿×明黄 (`#0A24FF` / `#3F6212` / `#FACC15` / `#FF1E56`) | 纯高饱和克莱因蓝天 + 下方绿色起伏草坡与湖面倒影 → 从右上爆点发射的**多色拼贴放射射线**（`pop-rays`）→ 复古波普贴纸群（黄色笑脸、红蓝炸弹、彩虹流星、警示三角、`CRACK!` 爆炸气泡、眼球向日葵）→ 右下黑影红领带禁声西装主体（`locked`） |

## 4. 零省略契约
- 导出 `COLLAGE_PACK_ENTRIES: EditorialPackEntry[]` 与 `createCollagePackDoc(id, overrides?)`。
- 所有 11 套母版均支持三极性切换（`dark` / `vivid` / `inverted`）与 4 种画幅适配（`3:4` / `16:9` / `1:1` / `9:16`），任意图层可移动、调混合模式、隐藏或换图。

## 5. 极轻自检（≤ 30 秒）
1. `pnpm exec vitest run tests/v37/EDITORIAL/collage-pack.test.ts`（断言全部 11 套 `auditEditorialDocV2(doc).ok === true`、每套 `layers.length >= 8`、无外部 URL、关键特色图层存在如 `win95-cascade` / `mobius-ribbon` / `pop-rays` / `wave-landscape`）。
