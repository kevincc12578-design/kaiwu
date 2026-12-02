# SPEC_AGENT_02 · 升格 3 套品牌硬件与暗金光路工作台（KNOB + NoGood + FluxBeam）

## 1. 任务唯一目标
将 3 套品牌硬件展陈与局域网光路工作台原地升格为 **100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-knob-hardware` → `@kaiwu/knob-hardware-showcase`（`KnobHardwareShowcase`, `NARRATIVE_SITE`, 14/14, 18 EU / 20 `--kb-*`）
2. `v34-nogood-brutal` → `@kaiwu/nogood-brutal-site`（`NogoodBrutalSite`, `NARRATIVE_SITE`, 14/14, 18 EU / 20 `--ng-*`）
3. `fluxbeam-kinetix` → `@kaiwu/fluxbeam-kinetix-workspace`（`FluxbeamKinetixWorkspace`, `APP_WORKBENCH`, 12/12, 20 EU / 20 `--fb-*`）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：`docs/specs/changes/v36-all-phase-c/SPEC_00_MASTER_CONTRACT.md`、只读原 3 份 `template.html`、`packages/registry/src/components/refractive-glass-dock/index.tsx`。
- **独占白名单**：
  - `packages/registry/src/components/knob-hardware-showcase/{manifest.ts,knob-theme.ts,knob-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/nogood-brutal-site/{manifest.ts,nogood-theme.ts,nogood-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/fluxbeam-kinetix-workspace/{manifest.ts,fluxbeam-theme.ts,fluxbeam-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/{v34-knob-hardware,v34-nogood-brutal,fluxbeam-kinetix}/contract.json`
- **严禁触碰黑名单**：严禁修改任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（遇假 API 立即 `ask` Master 熔断，严禁硬编假实现）
共性红线：纯 `dependencies: ['react']`，**严禁任何 `https?://` 外链字面量**（除 SVG `xmlns`），0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，3 断点 0 溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`。

1. **`v34-knob-hardware`（`NARRATIVE_SITE` / `uiux,web,visual` / 14/14 / 18 EU / 20 `--kb-*`）**：
   - 修复原 HTML `font-size: var(--kb-font-serif)` 旧 Bug，显式声明规范字号 token；
   - 顶栏 4 产品线切换（`Keyboard / Numpad / Keysets / Lightswitch`，用 `SlidingSegmentedControl` 联动 Hero 与 LCD）+ 电黄 CTA（`#d4e600` 配 `#0b0b09` 深墨字）+ **3D 倾斜交互式 `k.no.b.1` 键盘机台**（23 枚可按压键帽含铁锈红功能键同步 LCD `KEY:` 读数 + 琥珀 LCD 状态屏配 `ExactGlyphReel` `LUX`/`BPM` + **2 枚点击/滚轮旋转滚花旋钮**调 `LUX 10–100%` 与 `BPM 60–180`）+ 4 分类规格卡阵 + 预购弹窗（`#kb-order-trigger`）；
   - 色板：`anodized-volt` / `rust-graphite` / `brushed-silver`；叙事 Key：`kb.narrative.hero_title`（`#kb-hero-title`）、`kb.narrative.hardware_tagline`；锁区：`eu_L2_kb_hardware_rig`、`eu_L2_kb_specs_band`；5 因果边。
2. **`v34-nogood-brutal`（`NARRATIVE_SITE` / `uiux,web,visual` / 14/14 / 18 EU / 20 `--ng-*`）**：
   - 0px 硬直角 + `1.5px` 黑硬网格 + 顶部黑底酸绿跑马灯（`reducedMotion` 静止）+ 5 路由切换（`Work/Sketchbook/Shop/About/Now`）+ `NOGOOD RADIO` 开关切 `ON AIR` + 原生矢量赛博朋克护目镜插画 SVG + 朱红 `SHOP` 卡快速加购联动 `ExactGlyphReel` 购物车金额 + `SYSTEM LOG` 4 筛选 + 购物车弹窗（`#ng-cart-trigger`）；
   - **V-02 强校准**：朱红商店/On-Air 卡底色加深至 `#c92a1b` 配纯白字（≥5.6:1），修复原 `font-size: var(--ng-font-body)` Bug；色板：`acid-signal`（默认浅酸绿）/ `risograph-paper` / `obsidian-acid`；叙事 Key：`ng.narrative.hero_title`（`#ng-hero-title`）、`ng.narrative.radio_banner`；锁区：`eu_L2_ng_artwork_hero`、`eu_L2_ng_shop_card`；5 因果边。
3. **`fluxbeam-kinetix`（`APP_WORKBENCH` / `uiux,visual` / 12/12 / 20 EU / 20 `--fb-*` / 中文 `zh-CN`）**：
   - **`1440×900` 顶栏 `<= 68px` & 文档高 `<= 1160px`**；
   - **零外链硬排坑**：原示例消息里的 `https://...` 全部改为站内无协议虚拟路径（如 `android.design.local/guide`、`material.spec.local/tokens`、`kinetix.lan/share/01`）与 `#link-*` 锚点，源码与产物中严禁出现 `https?://`！
   - 标志性功能：暗金光路双视图切换（`消息` / `文件`）+ 本机视角切换（`电脑视角`/`手机视角`）+ 左侧 `我的设备`（Windows 工作站 / 我的手机 / 随身平板，复用 `RefractiveGlassDock`）+ **33 条贝塞尔射线 + 双侧 10 环光学耦合器 SVG 光路图**（发消息/传文件触发光包动画，`reducedMotion` 静止）+ 消息气泡发送/复制/折叠 + 文件流式队列 + 右侧 `会话链接` 书架配 `ExactGlyphReel` 计数 + 全部链接弹窗（`#fb-links-trigger`）；
   - 原 `fb.*` 旧 ID 与禁用 `product` 全部重建为标准 `eu_L*` 中文语义节点；色板：`honey-obsidian`（暗金默认）/ `mint-graphite` / `warm-parchment`；叙事 Key：`fb.narrative.workspace_title`（`#fb-workspace-title`）、`fb.narrative.link_summary`；锁区：`eu_L2_fb_optics_hero`、`eu_L2_fb_chat_panel`；5 因果边。

## 4. 轻量自检（≤ 60 秒，严禁启常驻服务或跑重回归）与完工提交
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-knob-hardware',18],['v34-nogood-brutal',18],['fluxbeam-kinetix',20]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-c): upgrade knob-hardware, nogood-brutal and fluxbeam-kinetix to v36-dual"`，向 Master 回报 `worker_done`。
