# SPEC_AGENT_02 · 全仓 17 套旧模板语义名清洗与零裸名内核守卫（Wave 1）

## 1. 任务唯一目标
1. 在 `packages/core-contracts/src/eu-level.ts` 新增 `findRawEuDisplayNameViolations()` 与 `RAW_EU_ID_NAME_PATTERN` 并在 `packages/core-contracts/src/index.ts` 导出，补充单元测试；
2. 一次性清洗全仓除 Batch 2 三套旗舰（`v34-code-xr` / `v34-haven-admin` / `v34-refract-crm`）外的 **17 套含缺陷旧模板 `contract.json`** 中的：
   - 全部 **86 个裸 `/eu_L\d+_/` 展示名**（全仓 92 个减去 `v34-code-xr` 的 6 个）；
   - 全部 **32 组同模板模糊重名**；
   - 全部 **11 个泛化 `分组 #N`** 逻辑组名，以及 `v34-ui-moments-36` 的 `eu_L3_um_c09` 和 `v34-live-activities` 的误抓数字名；
   - 严格只改 `node.name` 字段，**绝不改动任意 `id`、`level`、`parentId`、`childrenIds`、原子或 `template.html`**！

## 2. 文件边界（100% 物理互斥）
- **必读上下文**：
  - `docs/specs/changes/v36-batch2-full-upgrade/SPEC_00_MASTER_CONTRACT.md`
  - `packages/core-contracts/src/eu-level.ts`
  - `packages/core-contracts/src/index.ts`
- **独占白名单（仅允许修改以下文件）**：
  - `packages/core-contracts/src/eu-level.ts`
  - `packages/core-contracts/src/index.ts`
  - `packages/core-contracts/tests/` 下针对 `eu-level` 的单测文件（可新增 `eu-display-name.test.ts` 或追加至已有 `eu-level.test.ts`）
  - 以下 **17 套旧模板的 `contract.json`**（严禁碰它们的 `template.html`！）：
    1. `apps/workbench/templates/v34/v34-amie-collab/contract.json`
    2. `apps/workbench/templates/v34/v34-axiom-hud/contract.json`
    3. `apps/workbench/templates/v34/v34-data-charts-12/contract.json`
    4. `apps/workbench/templates/v34/v34-daylight-eink/contract.json`
    5. `apps/workbench/templates/v34/v34-family-fluid/contract.json`
    6. `apps/workbench/templates/v34/v34-knob-hardware/contract.json`
    7. `apps/workbench/templates/v34/v34-linear-workspace/contract.json`
    8. `apps/workbench/templates/v34/v34-live-activities/contract.json`
    9. `apps/workbench/templates/v34/v34-nogood-brutal/contract.json`
    10. `apps/workbench/templates/v34/v34-nothing-dot/contract.json`
    11. `apps/workbench/templates/v34/v34-poolsuite-os/contract.json`
    12. `apps/workbench/templates/v34/v34-rauno-craft/contract.json`
    13. `apps/workbench/templates/v34/v34-raycast-cmd/contract.json`
    14. `apps/workbench/templates/v34/v34-resend-dev/contract.json`
    15. `apps/workbench/templates/v34/v34-screen-studio/contract.json`
    16. `apps/workbench/templates/v34/v34-ui-moments-36/contract.json`
    17. `apps/workbench/templates/v34/v34-weeksync-paper/contract.json`
- **严禁触碰黑名单**：
  - **严禁触碰** `v34-code-xr/*`、`v34-haven-admin/*`、`v34-refract-crm/*`（归 Wave 2 独占）；
  - **严禁触碰** 任何模板的 `template.html`、`manifest.json`、`witness.json`；
  - **严禁触碰** `scripts/check-architecture.ts`（归 Wave 2 Worker 7 接线）。

## 3. 现状与精确代码锚点
- `packages/core-contracts/src/eu-level.ts` 当前导出 `findEuLevelViolations(graph)`；
- 以上 17 套旧模板的 `contract.json` 此前经过 v3.4 导入器自动取名，残留 86 个直接抄 `id` 的裸名、32 组父子同名的模糊名和 11 个 `分组 #N`。

## 4. 精确契约与全量映射表（零省略）

### 4.1 内核函数契约（`packages/core-contracts/src/eu-level.ts`）
```ts
export interface RawEuDisplayNameViolation {
  euId: string;
  name: string;
  message: string;
}

export const RAW_EU_ID_NAME_PATTERN = /\beu_L\d+_[a-zA-Z0-9_]+/;

export function findRawEuDisplayNameViolations(
  graph: Pick<EUContractGraph, 'nodes'>,
): RawEuDisplayNameViolation[] {
  const violations: RawEuDisplayNameViolation[] = [];
  for (const node of graph.nodes) {
    const trimmed = node.name.trim();
    if (trimmed.length === 0) {
      violations.push({
        euId: node.id,
        name: node.name,
        message: `EU "${node.id}" display name must not be empty`,
      });
    } else if (RAW_EU_ID_NAME_PATTERN.test(trimmed)) {
      violations.push({
        euId: node.id,
        name: node.name,
        message: `EU "${node.id}" display name "${node.name}" must be human-readable instead of a raw eu_L* identifier`,
      });
    }
  }
  return violations;
}
```
在 `packages/core-contracts/src/index.ts` 重新导出上述符号。

### 4.2 17 套旧模板精确 `node.id → 新 node.name` 清洗总表（逐条全覆盖）

1. **`v34-amie-collab`**
   - `eu_L0_am_workspace` → `Amie AI 会议与日程协同工作台`
   - `eu_L3_am_skip_entry` → `跳至日程规划区`
   - `eu_L1_am_nav` → `左侧导航栏`
   - `eu_L4_am_rail_proximity` → `侧栏磁吸导航组`
   - `eu_L1_am_stage` → `协同主工作舞台`
   - `eu_L3_am_topbar` → `顶部导航与视图栏`
   - `eu_L4_am_route_pills` → `顶栏视图切换胶囊`
   - `eu_L3_am_schedule_array` → `第 47 周日程矩阵区`
   - `eu_L4_am_filter_export` → `日程筛选与导出工具栏`
2. **`v34-axiom-hud`**
   - `eu_L0_ax_workspace` → `Axiom 极暗数据 HUD 与 APL 终端`
   - `eu_L3_ax_skip_entry` → `跳至 APL 查询台`
   - `eu_L1_ax_stage` → `遥测终端主舞台`
   - `eu_L3_ax_hero_deck` → `平台首屏宣言区`
   - `eu_L3_ax_query_hud` → `APL 遥测查询 HUD`
   - `eu_L4_ax_apl_editor` → `APL 查询语句编辑器`
   - `eu_L3_ax_results_array` → `事件分布结果区`
   - `eu_L4_ax_filter_export` → `结果筛选与导出栏`
3. **`v34-data-charts-12`**
   - `eu_L0_dc_kit` → `One Dataset 十二幅动态图谱`
   - `eu_L3_dc_skip_entry` → `跳至十二幅动态图谱`
   - `eu_L1_dc_header` → `顶部标题与变形模式栏`
   - `eu_L4_dc_mode_ctrl` → `自动变形与慢放控制栏`
   - `eu_L1_dc_matrix__grp_1` → `图谱上组 · 笛卡尔与极坐标 (01–06)`
   - `eu_L1_dc_matrix__grp_2` → `图谱下组 · 分布与层级 (07–12)`
   - `eu_L3_dc_c01` → `01 · 柱状对比图 (Column)`
   - `eu_L3_dc_inspector_dialog` → `图表数据详情检视弹窗`
4. **`v34-daylight-eink`**
   - `eu_L0_dl_workspace` → `Daylight DC-1 琥珀墨水屏工作台`
   - `eu_L3_dl_skip_entry` → `跳至墨水屏主舞台`
   - `eu_L1_dl_nav` → `左侧 Sol:OS 导航栏`
   - `eu_L4_dl_rail_proximity` → `侧栏磁吸导航组`
   - `eu_L1_dl_stage` → `墨水屏阅读主舞台`
   - `eu_L3_dl_topbar` → `顶栏状态与模式切换`
   - `eu_L3_dl_notes_array` → `纸感研究笔记台账区`
   - `eu_L4_dl_filter_export` → `笔记筛选与导出工具栏`
5. **`v34-family-fluid`**
   - `eu_L0_fm_workspace` → `Family 流体抽屉钱包台`
   - `eu_L3_fm_skip_entry` → `跳至资产组合主区`
   - `eu_L1_fm_nav` → `左侧钱包导航栏`
   - `eu_L4_fm_rail_proximity` → `钱包快捷操作坞组`
   - `eu_L1_fm_stage` → `链上资产组合主舞台`
   - `eu_L3_fm_topbar` → `顶部钱包账户栏 (benji.eth)`
   - `eu_L3_fm_tx_array` → `链上交易与回执列表区`
   - `eu_L4_fm_filter_export` → `交易记录筛选导出栏`
6. **`v34-knob-hardware`**
   - `eu_L0_kb_workspace` → `KNOB 工业机械键盘发布站`
   - `eu_L3_kb_skip_entry` → `跳至硬件展示主区`
   - `eu_L1_kb_stage` → `硬件叙事展示主舞台`
   - `eu_L3_kb_topbar` → `顶部品牌与产品线栏`
   - `eu_L3_kb_hardware_rig` → `超薄机械键盘首屏展区`
   - `eu_L4_kb_rotary_encoders` → `键盘机身与双旋钮互动台`
   - `eu_L3_kb_specs_array` → `工程模块与触感参数区`
   - `eu_L4_kb_filter_export` → `规格参数筛选导出栏`
7. **`v34-linear-workspace`**
   - `eu_L0_ln_workspace` → `Linear 等轴测研发工作台`
   - `eu_L3_ln_skip_entry` → `跳至研发工作区`
   - `eu_L1_ln_nav` → `左侧工作区导航栏`
   - `eu_L4_ln_rail_proximity` → `侧栏磁吸导航组`
   - `eu_L1_ln_stage` → `研发周期主工作舞台`
   - `eu_L3_ln_topbar` → `周期顶栏 (KAI / Cycle 42)`
   - `eu_L4_ln_route_switch` → `顶栏视图切换标签组`
   - `eu_L3_ln_issue_stage` → `架构与活跃议题网格区`
   - `eu_L4_ln_isometric_svg` → `等轴测架构矢量脉冲卡`
   - `eu_L3_ln_diff_array` → `交互式代码差异审查区`
   - `eu_L4_ln_filter_export` → `代码差异筛选导出栏`
8. **`v34-live-activities`**
   - `eu_L0_la_kit` → `Live Activities OLED 灵动微件墙`
   - `eu_L3_la_skip_entry` → `跳至灵动微件墙`
   - `eu_L1_la_header` → `顶部标题与景深帧率栏`
   - `eu_L4_la_mode_ctrl` → `景深与帧率模式控制栏`
   - `eu_L1_la_matrix__grp_1` → `灵动微件 · 第 1 组 (01–06)`
   - `eu_L1_la_matrix__grp_2` → `灵动微件 · 第 2 组 (07–12)`
   - `eu_L1_la_matrix__grp_3` → `灵动微件 · 第 3 组 (13–15)`
   - 同时检查 `eu_L3_la_c01..c15`：结合 `v34-live-activities/template.html` 中对应卡片的 `data-name` 属性，将如 `"149"` / `"7:42"` / `"24:29"` / `"1:03"` / `"74%"` 等纯数字误抓名称全部改为 `"01 · <中文语义名>"` ~ `"15 · 迷你状态胶囊墙"`，保证 15 枚卡片命名可读且互不重名！
9. **`v34-nogood-brutal`**
   - `eu_L0_ng_workspace` → `NoGood 酸性绿新粗野网格站`
   - `eu_L3_ng_skip_entry` → `跳至新粗野主画布`
   - `eu_L1_ng_stage` → `新粗野视觉主画布`
   - `eu_L3_ng_marquee_nav` → `顶部跑马灯与导航区`
   - `eu_L3_ng_artwork_hero` → `复古科技插画宣言首屏`
   - `eu_L4_ng_radio_toggle` → `电台音频流开关条`
   - `eu_L4_ng_filter_export` → `系统日志筛选工具栏`
10. **`v34-nothing-dot`**
    - `eu_L0_nd_workspace` → `Nothing OS 点阵控制 HUD`
    - `eu_L3_nd_skip_entry` → `跳至点阵控制 HUD`
    - `eu_L1_nd_stage` → `点阵硬件主控舞台`
    - `eu_L3_nd_topbar` → `顶部系统状态栏 (NOTHING OS 3.2)`
    - `eu_L4_nd_filter_export` → `微件总线筛选工具栏`
11. **`v34-poolsuite-os`**
    - `eu_L0_ps_workspace` → `Poolsuite OS 9 复古夏日桌面`
    - `eu_L3_ps_skip_entry` → `跳至复古桌面主区`
    - `eu_L1_ps_stage` → `复古多窗桌面主舞台`
    - `eu_L3_ps_topbar` → `顶部复古系统菜单栏`
    - `eu_L3_ps_desktop_stage` → `夏日音频台多窗画布`
    - `eu_L1_ps_nav` → `左侧桌面快捷图标栏`
    - `eu_L4_ps_rail_proximity` → `图标磁吸感应组`
    - `eu_L3_ps_telemetry_array` → `FM 频道队列窗口`
    - `eu_L4_ps_filter_export` → `频道筛选与导出工具栏`
12. **`v34-rauno-craft`**
    - `eu_L0_rn_workspace` → `Rauno 慢动作微交互实验台`
    - `eu_L3_rn_skip_entry` → `跳至微交互实验舞台`
    - `eu_L1_rn_stage` → `交互实验主舞台`
    - `eu_L3_rn_topbar` → `顶部标题与慢动作顶栏`
    - `eu_L4_rn_slowmo_ctrl` → `慢动作与曲线控制栏`
    - `eu_L3_rn_flashlight_array` → `近场聚光灯实验阵列`
    - `eu_L4_rn_array_feat` → `聚光灯阵列交互说明栏`
13. **`v34-raycast-cmd`**
    - `eu_L0_ry_workspace` → `Raycast 命令面板与键阵 HUD`
    - `eu_L3_ry_skip_entry` → `跳至命令面板主区`
    - `eu_L1_ry_stage` → `命令中心主舞台`
    - `eu_L3_ry_topbar` → `顶部品牌与状态栏`
    - `eu_L3_ry_palette_hud` → `命令面板与键阵交互区`
    - `eu_L4_ry_key_glow` → `快捷键光效矩阵卡`
    - `eu_L3_ry_extensions_array` → `扩展命令清单区`
    - `eu_L4_ry_filter_export` → `扩展筛选与导出工具栏`
14. **`v34-resend-dev`**
    - `eu_L0_rs_workspace` → `Resend 开发者光束控制台`
    - `eu_L3_rs_skip_entry` → `跳至开发者控制台`
    - `eu_L1_rs_stage` → `邮件工程主舞台`
    - `eu_L3_rs_topbar` → `顶部导航与环境栏`
    - `eu_L3_rs_console` → `多 SDK 联调控制台`
    - `eu_L4_rs_stream_send` → `实时发送流式日志面板`
    - `eu_L3_rs_webhooks_array` → `模块化 Webhook 监测区`
    - `eu_L4_rs_filter_export` → `Webhook 筛选与导出栏`
15. **`v34-screen-studio`**
    - `eu_L0_ss_workspace` → `Screen Studio 多轨运镜剪辑台`
    - `eu_L3_ss_skip_entry` → `跳至时间轴剪辑区`
    - `eu_L1_ss_nav` → `左侧剪辑模块导航栏`
    - `eu_L4_ss_rail_proximity` → `侧栏磁吸模块组`
    - `eu_L1_ss_stage` → `多轨剪辑主舞台`
    - `eu_L3_ss_topbar` → `顶部工程与导出栏`
    - `eu_L3_ss_zoom_stage` → `运镜预览画布区`
    - `eu_L4_ss_autozoom_camera` → `自动变焦模拟窗口`
    - `eu_L3_ss_timeline_array` → `多轨时间轴编排面板`
    - `eu_L4_ss_filter_export` → `轨道筛选与导出工具栏`
16. **`v34-ui-moments-36`**（37 裸名 + `c09` + 2 重名 + 6 分组）
    - `eu_L0_um_kit` → `UI Moments 36 微交互矩阵`
    - `eu_L3_um_skip_entry` → `跳至微交互矩阵舞台`
    - `eu_L1_um_header` → `顶部标题与轮播控制栏`
    - `eu_L4_um_mode_ctrl` → `自动轮播与慢放控制栏`
    - `eu_L1_um_matrix__grp_1` → `微交互矩阵 · 第 1 行 (01–06)`
    - `eu_L1_um_matrix__grp_2` → `微交互矩阵 · 第 2 行 (07–12)`
    - `eu_L1_um_matrix__grp_3` → `微交互矩阵 · 第 3 行 (13–18)`
    - `eu_L1_um_matrix__grp_4` → `微交互矩阵 · 第 4 行 (19–24)`
    - `eu_L1_um_matrix__grp_5` → `微交互矩阵 · 第 5 行 (25–30)`
    - `eu_L1_um_matrix__grp_6` → `微交互矩阵 · 第 6 行 (31–36)`
    - `eu_L3_um_c01` → `01 · 八点环轨加载`
    - `eu_L3_um_c02` → `02 · 明暗主题切换`
    - `eu_L3_um_c03` → `03 · 实时搜索展开`
    - `eu_L3_um_c04` → `04 · 弹性点赞反馈`
    - `eu_L3_um_c05` → `05 · 保存状态胶囊`
    - `eu_L3_um_c06` → `06 · 声波扫描加载`
    - `eu_L3_um_c07` → `07 · 中心聚散点阵`
    - `eu_L3_um_c08` → `08 · 筛选标签切换`
    - `eu_L3_um_c09` → `09 · 底部抽屉弹层`
    - `eu_L3_um_c10` → `10 · 播放暂停形变`
    - `eu_L3_um_c11` → `11 · 输入框一键清空`
    - `eu_L3_um_c12` → `12 · 分裂菱形加载`
    - `eu_L3_um_c13` → `13 · 单选滑块切换`
    - `eu_L3_um_c14` → `14 · 阶梯接力加载`
    - `eu_L3_um_c15` → `15 · 可撤销提示条`
    - `eu_L3_um_c16` → `16 · 上传队列进度`
    - `eu_L3_um_c17` → `17 · 链接悬停预览`
    - `eu_L3_um_c18` → `18 · 六点缩放弧轨`
    - `eu_L3_um_c19` → `19 · 文件夹拖放展开`
    - `eu_L3_um_c20` → `20 · 柱条缩放渐隐`
    - `eu_L3_um_c21` → `21 · 快捷回复气泡`
    - `eu_L3_um_c22` → `22 · 静音状态开关`
    - `eu_L3_um_c23` → `23 · 双圆脉冲加载`
    - `eu_L3_um_c24` → `24 · 表情回应托盘`
    - `eu_L3_um_c25` → `25 · 专注锁状态键`
    - `eu_L3_um_c26` → `26 · 置顶图钉开关`
    - `eu_L3_um_c27` → `27 · 信号轨迹描边`
    - `eu_L3_um_c28` → `28 · 跑道循环轨道`
    - `eu_L3_um_c29` → `29 · 列表与网格切换`
    - `eu_L3_um_c30` → `30 · 权限确认门闸`
    - `eu_L3_um_c31` → `31 · 人脸识别扫描`
    - `eu_L3_um_c32` → `32 · 画幅裁剪选框`
    - `eu_L3_um_c33` → `33 · 半环旋转加载`
    - `eu_L3_um_c34` → `34 · 拖拽排序手柄`
    - `eu_L3_um_c35` → `35 · 字符扫光波纹`
    - `eu_L3_um_c36` → `36 · 自由缩放画框`
17. **`v34-weeksync-paper`**
    - `eu_L0_ws_workspace` → `WeekSync 奶油纸感排班沙盒`
    - `eu_L3_ws_skip_entry` → `跳至周排班沙盒`
    - `eu_L1_ws_stage` → `纸感周排班主舞台`
    - `eu_L3_ws_rail_dock` → `侧栏排班视图坞`
    - `eu_L4_ws_rail_proximity` → `侧栏总工时容量标`
    - `eu_L4_ws_days_weeks` → `日/周粒度与排程操作栏`
    - `eu_L3_ws_planner_grid` → `成员周排班网格`
    - `eu_L4_ws_hours_calc` → `周负荷统计列`
    - `eu_L4_ws_filter_export` → `项目筛选与汇总工具栏`

## 5. 逐步施工步骤
1. 修改 `packages/core-contracts/src/eu-level.ts` 与 `packages/core-contracts/src/index.ts`，实现并导出 `RAW_EU_ID_NAME_PATTERN`、`RawEuDisplayNameViolation`、`findRawEuDisplayNameViolations`；
2. 在 `packages/core-contracts/tests/` 补充针对正常中文名、裸 `eu_L3_xxx` 名、空字符串名的单测用例；
3. 按第 4.2 节全量映射表逐一更新 17 套旧模板的 `contract.json`（保留 2 空格缩进与尾换行，只改目标节点的 `name` 字段；对 `v34-live-activities` 先读 `template.html` 核对 `c01..c15` 的 `data-name` 后逐一补全清晰中文名）；
4. 用一行 node 脚本校验这 17 套模板：`0` 裸 `eu_L*_` 名、`0` 同模板重复 `name`、`0` `分组 #` 残留、`0` Schema 校验错误。

## 6. 边界条件与严禁事项（Don'ts）
- 严禁修改任何节点的 `id`、`level`、`parentId`、`childrenIds`、`atomRefs`、`atoms`、`edges`；
- 严禁触碰 `v34-code-xr`、`v34-haven-admin`、`v34-refract-crm` 及任意 `template.html`；
- 严禁引入面向用户的禁词；免跑全量构建与长耗时门禁。

## 7. 秒级自检指令
```powershell
pnpm --filter @kaiwu/core-contracts test
```

## 8. 极简完工回执格式
完工后在当前子分支将白名单改动 `git add` & `git commit -m "chore(templates): humanize 17 legacy template EU names and add raw-name validator"`，确认 `git status --short` 干净，向管控 AGY 发 `worker_done`（3~5 行：分支名、commit SHA、改动文件数、17 套模板 0 裸名/0 重名核查与单测结果）。
