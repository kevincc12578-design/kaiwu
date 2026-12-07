# SPEC_AGENT_03 · 升格 3 套极客交互 HUD（Raycast CMD + Nothing Dot + Rauno Craft）

## 1. 任务唯一目标
一次性将 3 套高质感极客交互 HUD 原地升格为 **12/12 规则、100/100 语义健康度 `v36-dual` 双轨旗舰**：
1. `v34-raycast-cmd` → `@kaiwu/raycast-command-hud`（`RaycastCommandHud`，20 EU / 20 `--ry-*` Token）
2. `v34-nothing-dot` → `@kaiwu/nothing-dot-hud`（`NothingDotHud`，22 EU / 20 `--nd-*` Token）
3. `v34-rauno-craft` → `@kaiwu/rauno-craft-lab`（`RaunoCraftLab`，20 EU / 20 `--rn-*` Token）

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-all-phase-b/SPEC_00_MASTER_CONTRACT.md`
  - 只读原 `apps/workbench/templates/v34/{v34-raycast-cmd,v34-nothing-dot,v34-rauno-craft}/template.html`
  - `packages/registry/src/components/refractive-glass-dock/index.tsx`（复用 `SlidingSegmentedControl`, `useGlassSheen`, `OrbitProgressArc`）
- **独占白名单**：
  - `packages/registry/src/components/raycast-command-hud/{manifest.ts,raycast-theme.ts,raycast-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/nothing-dot-hud/{manifest.ts,nothing-theme.ts,nothing-data.ts,styles.ts,index.tsx}`
  - `packages/registry/src/components/rauno-craft-lab/{manifest.ts,rauno-theme.ts,rauno-data.ts,styles.ts,index.tsx}`
  - `apps/workbench/templates/v34/v34-raycast-cmd/contract.json`
  - `apps/workbench/templates/v34/v34-nothing-dot/contract.json`
  - `apps/workbench/templates/v34/v34-rauno-craft/contract.json`
- **严禁触碰黑名单**：严禁改动任何 `template.html`、`runtime.ts`、`manifest.json`、`scripts/*`、`tests/*`。

## 3. 精确契约（逐套零省略，遇契约缺失立即 `ask` 熔断）
共性要求（3 套均须满足）：纯 `dependencies: ['react']`，0 `https?://`，0 位图，0 禁词，0 `!important`，0 锁区 `position: fixed`，`1440×900` 顶栏 `<= 68px` & 文档高 `<= 1160px`，3 断点 0 溢出，3 色板 × 深浅双模（正文 `>= 5.0:1`），3 布局 WAAPI FLIP（`duration: 460` on `eu_L1_<xx>_stage`），常驻 `<dialog data-eu-id="eu_L1_<xx>_dialog">`（焦点陷阱 + Escape 焦点归还）与 `<div data-eu-id="eu_L1_<xx>_toast">`。

1. **`v34-raycast-cmd`（`@kaiwu/raycast-command-hud` / `20 EU` / `20 --ry-*`）**：
   - 纯 CSS 火焰星尘微光底纹 + 顶栏 3 视图 Tab（`clipboard/keyboard/extensions`）+ 双栏内联搜索命令面板（实时过滤+`ExactGlyphReel` 匹配数+右栏色板/代码预览）+ **3×6 背光虚拟机械键帽矩阵**（18 枚键帽可点击切换点亮 + `Flash Chord` 和弦预设）+ 5 分类扩展命令卡阵与 CSV 导出 + `Assign Global Hotkey` 弹窗（`#ry-hotkey-trigger` 一键绑定 3 组和弦）；
   - 色板：`flame-obsidian`（火焰按钮 `#ff6363` 配深黑字 `#160606` ≥5.9:1）/ `crimson-carbon` / `studio-ivory`；叙事 Key：`ry.narrative.hero_kicker`、`ry.narrative.hero_title`（`#ry-hero-title`）；锁区：`eu_L2_ry_palette_hud`、`eu_L3_ry_keycap_matrix`；5 条可回放因果边。
2. **`v34-nothing-dot`（`@kaiwu/nothing-dot-hud` / `22 EU` / `20 --nd-*`）**：
   - 纯黑 14px 微白点阵工业风格 + 顶栏 3 硬件模式 Tab（`GLYPH / STUDIO / QUIET` 联动全 6 卡重算）+ 紧凑 3 列 6 卡全矢量点阵遥测矩（3×5 点阵时钟、4 区 Glyph 灯环 `Z1..Z4` 独立开关 + `PULSE`、NPU 峰值标红波形、16×8 圆点音频频谱 + `RESAMPLE`、24 点步数环配 `ExactGlyphReel` `8,420`、28 节点 5 阶热力矩阵）+ 底部 4 分类 Widget Bus（点击切 `ARMED/IDLE`）与 CSV 导出 + `GLYPH DIAGNOSTICS` 弹窗（`#nd-diag-trigger`，含 `IGNITE ALL` / `STEALTH ZERO`）；
   - 色板：`nothing-red`（Nothing 红 `#d71921` 配纯白字 5.18:1）/ `mono-phosphor` / `eink-slate`；叙事 Key：`nd.narrative.os_header`（`#nd-os-header`）、`nd.narrative.node_subtitle`；锁区：`eu_L3_nd_dot_chrono`、`eu_L3_nd_glyph_ring`；5 条可回放因果边。
3. **`v34-rauno-craft`（`@kaiwu/rauno-craft-lab` / `20 EU` / `20 --rn-*`）**：
   - 暗炭琥珀实验台 + 顶栏 3 原型模式 Tab（`radial/precision/flashlight`）+ **全局慢动作开关 `1.0x ↔ 0.25x`**（驱动 `--rn-slow-scale`）+ 紧凑双遥测读数（`TIMESCALE` / `PRECISION TIER` + `ExactGlyphReel` 当前时刻 `14:25`）+ **Prototype 01 极坐标 8 扇区径向菜单**（指针极角追踪 + 点击扇区激活）+ **Prototype 02 自适应降挡精度时间尺**（15m/5m/1m 精度切换 + 滑块实时联动刻度与时间）+ **Prototype 03 4 列聚光灯卡片阵**（消费 `useGlassSheen` 跨卡追光 + 分类筛选）+ `Spring Physics Parameters` 弹窗（`#rn-curves-trigger`）；
   - 色板：`amber-craft`（琥珀金 `#f59e0b` 配深黑字 `#0b0b0c` 9.5:1）/ `emerald-lab` / `drafting-paper`；叙事 Key：`rn.narrative.hero_title`（`#rn-hero-title`）、`rn.narrative.hero_eyebrow`；锁区：`eu_L3_rn_radial_menu`、`eu_L3_rn_precision_ruler`；5 条可回放因果边。

## 4. 秒级自检与完工提交（严禁启常驻服务或跑全量重验）
```powershell
pnpm --filter @kaiwu/registry typecheck; npx tsx -e "import fs from 'node:fs'; import { EUContractGraphSchema, auditContractSemantics, findRawEuDisplayNameViolations } from './packages/core-contracts/src/index.ts'; for (const [id, eu] of [['v34-raycast-cmd',20],['v34-nothing-dot',22],['v34-rauno-craft',20]]) { const c = EUContractGraphSchema.parse(JSON.parse(fs.readFileSync('apps/workbench/templates/v34/'+id+'/contract.json','utf8'))); const h = auditContractSemantics(c, { strict: true }); const { evidence, ...rest } = c.atoms; const tok = Object.values(rest).flatMap(s => Object.values(s)).filter(a => a.cssVar).length; console.log(id, { eu: c.nodes.length, tok, score: h.score, ok: h.ok, raw: findRawEuDisplayNameViolations(c).length }); if (!h.ok || h.score !== 100 || c.nodes.length !== eu || tok !== 20) process.exit(1); }"
```
通过后 `git commit -m "feat(phase-b): upgrade raycast-cmd, nothing-dot and rauno-craft to v36-dual"`，向管控 AGY 回报 `worker_done`。
