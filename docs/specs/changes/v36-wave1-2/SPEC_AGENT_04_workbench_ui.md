# SPEC_AGENT_04 — 开物 v3.6 工作台前端 UI（单源驱动 + 两轴状态 + 3 档许可 + 离线验签）

- **Branch Name**: `w12-workbench-ui`
- **Agent**: Antigravity（专攻前端 UI、视觉克制感与微交互质感）
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

升级开物工作台前端（`apps/workbench/src/**`、`index.html`、`vite.config.ts`）：**彻底删除所有硬编码旗舰 ID 分组与默认项目 ID，改为 100% 由 `/api/v1/projects` 下发的 `tier / group / sortOrder / format` 驱动；升级品牌与端口配置至 `v3.6`（`4360 / 4361 / dev 4362`）；在 `TopBar` 与 `RightInspector` 以克制、高密度的工业级视觉呈现「两轴状态（Engineering / Visual）+ 只读派生 3 档许可（Preview / Staging / Export）+ Ed25519 离线验签徽章 + 策略选择器（`standard_v36` / `flagship_strict_v36`）+ `legacy-html` 标记 + Tier 0 审批即时生效反馈」**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`（重点读 §4.2 DTO 与 §5 量化视觉 Token / `data-testid` 锚点）
  - `apps/workbench/src/{App,styles}.css` / `App.tsx`
  - `apps/workbench/src/components/{TopBar,LeftExplorer,PreviewStage,RightInspector}.tsx`
  - `apps/workbench/src/lib/api-client.ts`
  - `apps/workbench/index.html`, `apps/workbench/vite.config.ts`
- **独占写白名单（仅允许修改此范围内文件）**：
  - `apps/workbench/src/**`
  - `apps/workbench/index.html`
  - `apps/workbench/vite.config.ts`
- **严禁触碰黑名单**：
  - `apps/workbench/server/**`, `apps/workbench/templates/**`, `packages/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `apps/workbench/index.html#L7, L14`：硬编码 `http://127.0.0.1:4351` 与 `<title>开物 v3.5 · 三域隔离实时调参工作台</title>`。
2. `apps/workbench/vite.config.ts#L26`：`port: 4352`（改为 `4362`）。
3. `apps/workbench/src/App.tsx#L54, L58, L141`：硬编码默认项目 `'flagship-atelier-os'` 与回退 `'v34-code-xr'`（改为优先选 `projects[0]?.projectId` 即后端按 `sortOrder` 排出的首席旗舰！）。
4. `apps/workbench/src/components/TopBar.tsx#L108-L110, L140-L194`：
   - L108-L110 硬编码 `v3.5`；
   - L140-L166 硬编码 `ORIGINAL_FLAGSHIP_IDS`、`CLASSIC_FLAGSHIP_IDS`、`KIT_MATRIX_IDS`（**必须彻底删除！**）。
5. `apps/workbench/src/components/RightInspector.tsx#L370-L580`：
   - Tab 2（实机门禁）仅显示单轴 `admission`，无两轴（`engineering` / `visual`）、无 3 档只读 `permissions`、无 `policyId / ruleSetRev`、无 Ed25519 离线验签通过标志、无 `adjudicationTier` 展示；
   - Tab 3（假设与源码）点签认假设后无 Tier 0 `<50ms` 重新裁决反馈，导出按钮未关联 `permissions.productionExport` 状态提示。
6. `apps/workbench/src/lib/api-client.ts#L17-L74, L238`：DTO 缺 `group / tier / sortOrder / format / policyId / engineering / visual / permissions / witnessVerifiedOffline`；`verifyProject` 缺 `policyId` 参数支持。

---

## 4. 精确视觉与接口契约（零省略）

### 4.1 颜色与排版量化规范（严守 `SPEC_00` §5）
- 浅模 Canvas `#F5F4F0` / Surface `#FFFFFF` / Border `#E4E2DC` / Ink `#141413` / Muted `#6B6963`；
- 深模 Canvas `#0E0F12` / Surface `#16181D` / Border `#272A33` / Ink `#F2F1EC` / Muted `#9A9CA6`；
- 语义态色（对比度 `>= 4.5:1`）：
  - PASS / Verified / Allowed：`#0E6F4E`（深 `#34D399`），底 `rgba(16, 185, 129, 0.12)`；
  - PENDING / PROVISIONAL：`#9A5B06`（深 `#FBBF24`），底 `rgba(245, 158, 11, 0.14)`；
  - FAIL / BLOCKED / UNKNOWN：`#B42318`（深 `#F87171`），底 `rgba(239, 68, 68, 0.14)`；
  - `legacy-html` 标签：`#52525B`（深 `#A1A1AA`），11px 等宽胶囊。
- **单行顶栏高度克制**：桌面 `1440×900` 顶栏高度保持 `<= 56px`，零换行挤压，零水平溢出。

### 4.2 必须具备的 UI 元素与 `data-testid` 锚点
1. **TopBar**：
   - 品牌标识更新为 `开物 v3.6`；
   - 项目选择器：完全按 `projects` 数组中后端返回的 `group`（保持组内按 `sortOrder` 排序、组间按各组最小 `sortOrder` 排序）动态生成 `<optgroup>`，项名称旁标注简洁的 `HTML-only`（当 `format === 'legacy-html'` 时）或省略噪音；
   - 策略切换器 `select[data-testid="kw-policy-select"]`：`standard_v36`（标准 v3.6）/ `flagship_strict_v36`（旗舰严苛 v3.6），切换后点击「实机证伪」传入对应 `policyId`；
   - 紧凑双轴状态芯片：`[data-testid="kw-engineering-badge"]`（`ENG: PASS|FAIL|UNKNOWN`）与 `[data-testid="kw-visual-badge"]`（`VIS: PENDING|SIGNED_OFF|REJECTED`），保留对 `admission` 的辅助 Tooltip 展示（保持与既有 UI 习惯平滑衔接）。
2. **RightInspector（Tab 2 实机门禁）**：
   - 新增 **「三档只读许可栏」**：
     - `[data-testid="kw-perm-preview"]`（预览调试）
     - `[data-testid="kw-perm-staging"]`（联调分享）
     - `[data-testid="kw-perm-export"]`（生产导出）
     各自清晰显示 `ALLOWED` / `BLOCKED` 与只读派生说明；
   - 新增 **「可信验签与策略元信息条」**：
     - `[data-testid="kw-witness-signature-badge"]`：展示 `Ed25519 离线验签通过` 或 `未签名 / 验签失败`；
     - 展示 `policyId`、`ruleSetRev`、`adjudicationTier`（`Tier 0 审批重裁` / `Tier 2 全量实测`）与 `reusedObservationFromRev`（若有）；
   - 保留逐条规则列表与五目标归因块（自动兼容新增的 `GN-05` 规则展示）。
3. **RightInspector（Tab 3 假设与源码导出）**：
   - 假设签认后，若返回 `witness.adjudicationTier === 'tier0_readjudicate'`，在台账顶部呈现克制提示条：`已基于既有签名观测完成 Tier 0 重新裁决（0 次浏览器重启）`；
   - 当 `format === 'legacy-html'` 且用户切到 `react-source` 导出时，展示清晰的诚实提示：`当前项目为 v3.5 存量 legacy-html 模板（HTML-only），React 导出将输出契约骨架而非原样迁移源码`。
4. **LeftExplorer**：
   - 修复 L39/L180 硬编码数字 `12`，改为动态显示 `components.length`。

### 4.3 `api-client.ts` DTO 对齐 `SPEC_00` §4.2
- 为 `ProjectSummaryDto`、`HealthDto`、`ProjectDetailDto`、`VerifyProjectDto`、`ManageAssumptionsDto` 补全全部可选/新增字段（对旧字段保持兼容默认值兜底，避免过渡态报错）；
- `verifyProject(projectId: string, options?: { forceRebuild?: boolean; policyId?: PolicyId })`（同时兼容传 `boolean` 第二参以防旧测试调用）。

---

## 5. 逐步施工步骤

1. 更新 `apps/workbench/index.html`（`4361` 预览默认源 + `v3.6` 标题）与 `apps/workbench/vite.config.ts`（`port: 4362`）。
2. 更新 `apps/workbench/src/lib/api-client.ts` 对齐 `SPEC_00` §4.2 全部 DTO 与 `verifyProject` 签名。
3. 重构 `apps/workbench/src/App.tsx`：移除硬编码默认项目 ID，新增 `selectedPolicyId` 状态（默认 `'standard_v36'`）与 `witnessVerifiedOffline` / `projectFormat` 状态透传，优化 `manageAssumptions` 返回后即时刷新两轴与权限态。
4. 重构 `apps/workbench/src/components/TopBar.tsx`：彻底删除 `ORIGINAL_FLAGSHIP_IDS`、`CLASSIC_FLAGSHIP_IDS`、`KIT_MATRIX_IDS`，实现按 `group / sortOrder` 纯数据驱动分组，集成双轴徽章与策略选择器。
5. 升级 `apps/workbench/src/components/RightInspector.tsx`、`LeftExplorer.tsx` 与 `apps/workbench/src/styles.css`：落地三档只读许可栏、Ed25519 验签徽章、Tier 0 反馈、`legacy-html` 诚实提示与浅/深双模高对比样式。

---

## 6. 边界条件与严禁事项（Don'ts）

- 严禁出现 `ORIGINAL_FLAGSHIP_IDS`、`CLASSIC_FLAGSHIP_IDS`、`KIT_MATRIX_IDS` 或任何硬编码模板 ID 分组；
- 严禁出现任何禁用占位词（`仅供演示`、`示例数据`、`mock`、`placeholder`、`TODO`）或外部 CDN/字体 URL；
- 严禁在前端代码中手算伪造 `permissions` 或 `witnessVerifiedOffline`，必须严格消费后端返回结果（缺省安全回退 `false` / `'UNKNOWN'` / `'BLOCKED'`）；
- 严禁触碰 `apps/workbench/server/**` 或 `packages/**`；
- **免跑全量重验**：严禁跑 Playwright 或 `pnpm verify:gate`。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w12-workbench-ui` 分支，向管控总管发送 `worker_done`，3~5 行汇报：分支名、commit SHA、改动文件列表与自检结果。
