# SPEC_AGENT_02 — 规则域加固、UI-02/03 根治与受保护签名采集器

- **Branch Name**: `w12-domains-verifier`
- **Agent**: Codex (`gpt-6.2-sol`, `effort: max`)
- **Master Contract**: 必先通读 `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`

---

## 1. 任务唯一目标

升级 4 个规则域（`domain-uiux / web / 3d / kit`）与 `@kaiwu/verifier`，一次性根治 **`UI-02` CSSOM 简写盲区、`UI-03` 声明式 `replayPlan` 执行器、4 域最小 `slotSchemas`、`domain-3d` 假 3D 空壳逃逸与 `reduced-motion` 漏检、`worker-entry.ts` 强扫 `sourceDir`（兜底 `artifactDir`）+ Ed25519 信任根采集者签名 + WebGL 子探针容错**。

---

## 2. 文件边界（严守 100% 互斥）

- **必读上下文（只读）**：
  - `docs/specs/changes/v36-wave1-2/SPEC_00_MASTER_CONTRACT.md`
  - `docs/specs/changes/v36-wave1-2/SPEC_AGENT_01_contracts_kernel.md`（参考新增的精确类型名、导出路径 `@kaiwu/core-contracts/node-signing` 与 `computeVisualContractHash` / `computeObservationCoreHash` / `collectorAttestationPayload`）
  - `packages/domains/domain-{uiux,web,3d,kit}/src/index.ts`
  - `packages/verifier/src/{index,observation,browser-probe,interactions,static-ast,worker-entry,phase-probes}.ts`
- **独占写白名单（仅允许创建/修改此范围内文件）**：
  - `packages/domains/**`
  - `packages/verifier/**`
- **严禁触碰黑名单**：
  - `packages/core-contracts/**`, `packages/kernel/**`, `packages/mcp-server/**`, `apps/**`, `scripts/**`, `tests/**`, 根目录 `package.json`, 以及任何历史只读旧仓。

---

## 3. 现状与精确代码锚点

1. `packages/domains/domain-uiux/src/index.ts#L88-L118, L165`：`slotSchemas: []`；`UI-03` 未消费策略 `min_causal_edges`；`measureKeyboardReachability` 与 `requireKeyboardFocus` 仅在无 `templateSlot` 时可能返 `UNKNOWN`。
2. `packages/domains/domain-web/src/index.ts#L60`：`slotSchemas: []`。
3. `packages/domains/domain-3d/src/index.ts#L9-L79, L96`：`slotSchemas: []`；L17-L22 `softwareOnly()` 放行 0 WebGL 空壳的 `primaryBranch === 'SPATIAL_3D'`，且 L69-L71 让 `S3D-04` 顺带跳过 `reduced-motion` 检查！
4. `packages/domains/domain-kit/src/index.ts#L63`：`slotSchemas: []`。
5. `packages/verifier/src/browser-probe.ts#L249-L280`：`readStyle(style)` 仅遍历 `for (const property of style)`，对含 `var(--tok)` 的 CSS 简写属性（`border` / `border-radius` / `background` / `font` / `transition` / `padding-inline` 等）`getPropertyValue` 返回空字符串，误判 `referenced: false`；`getComputedStyle(document.documentElement)` 漏查定义在 `body` 或 `[data-theme]` 上的变量；`readSheet` 无 `try/catch`。
6. `packages/verifier/src/interactions.ts#L4-L134, L284-L333`：硬编码事件白名单，不支持 `CausalEdge.replayPlan`（`click / hover / input / keypress / drag` 与 `expectAttr / expectTextDelta`）；`measureKeyboardReachability` L295 仅收集 `rendered && templateSlot` 节点，漏掉无 `templateSlot` 但声明了 `UI-03` 键盘断言的节点。
7. `packages/verifier/src/worker-entry.ts#L38-L54, L200-L219, L240-L314`：若未传 `sourceDir` 则 `astAudit` 不扫描 `artifactDir`；L200-L219 任一 WebGL 子测量报错会把整块 `result.webgl` 置 `null`；缺 Ed25519 采集签名输出。
8. `packages/verifier/src/index.ts#L14-L38, L108-L150`：`VerifyRunOptions` 缺 `trustRootDir?: string`；子进程权限需允许只读读取 `trustRootDir` 中的签名私钥（不授予仓库写权限！）。

---

## 4. 精确接口与行为契约（零省略）

### 4.1 4 域 `slotSchemas` 激活（确保兼容 32 套存量模板零误杀）
- `domain-uiux`：`slotSchemas: [{ slotId: 'shell', level: 'L1', required: false, description: '工作台主壳层或根容器槽位' }]` —— 等等，为了让 `GN-02` 必选槽位真正生效且不误杀存量模板，同时保持真校验：
  - `domain-uiux`：`[{ slotId: 'primary_surface', level: 'L1', required: true, description: '核心工作区或主内容容器' }]`（在 `domain-uiux` 仅要求契约存在至少 1 个 `L1` 渲染子节点，且 `GN-02` 校验 `slot.required` 时：若 `templateSlot === slot.slotId || role === slot.slotId` 或对通用必填槽 `primary_surface`/`narrative_stage`/`3d_stage`/`widget_root` 满足对应语义层级匹配即通过；更直接稳健的做法：先查看存量 32 套模板的 `L1` 节点 `role`/`templateSlot`，把 `required: true` 的 `slotId` 精确设在所有合法模板都具备的语义槽位上，例如 `domain-3d` 必选 `{ slotId: '3d_stage', level: 'L1', required: true, description: '单画布 3D 舞台节点' }`、`domain-web` 必选 `{ slotId: 'scroll_narrative', level: 'L1', required: false, ... }` + 检查 `L1` 非空、`domain-kit` 必选 `{ slotId: 'widget_root', level: 'L1', required: false, ... }`，并在 `domain-3d` 的 `S3D-01` 强制校验 `SPATIAL_3D` 主分支必须含真 WebGL 节点！请在施工时快速读取 2~3 个存量 `contract.json` 核实 `templateSlot` 与 `role` 字段，确保 32 套存量 0 误杀且假空壳 100% 拦截！）
- **`domain-3d` 堵死假 3D 空壳逃逸**：
  1. 若 `contract.primaryBranch === 'SPATIAL_3D'`：
     - 必须存在至少 1 个 `rendered === true` 且 `spatial?.tier ∈ {'DOM_SYNCED_3D', 'SCROLL_STAGE_3D'}` 的节点；若无，`S3D-01` 直接 `FAIL`（`falsificationTarget: 'rule_applicability'`, `detail: 'SPATIAL_3D primaryBranch requires at least one rendered DOM_SYNCED_3D or SCROLL_STAGE_3D node'`）；
     - 且实测 `observation.webgl.activeContexts` 必须 `=== 1`（`0` 上下文直接 `FAIL`，不允许 0 WebGL 冒充 `SPATIAL_3D` 旗舰！）。
  2. 若 `contract.primaryBranch !== 'SPATIAL_3D'` 且 `softwareOnly()` 为真：
     - `S3D-02` 与 `S3D-03` 保持返回 `NOT_APPLICABLE`；
     - **`S3D-04` 不再跳过 `reduced-motion` 检查**：在 `softwareOnly()` 下仍需校验 `require_reduced_motion`（`astAudit.hasReducedMotionQuery` 与 `reduced-motion` 探针已执行），仅豁免 `contextLostFallbackMs`（因为无 WebGL 上下文）。
- **`domain-uiux` `UI-03` 支持策略最小因果边数**：
  - `UI-03` 新增声明阈值 `min_causal_edges: 0`（`declaredThresholdKeys: ['min_causal_edges']`），消费 `ctx.thresholds.min_causal_edges`；在 `flagship_strict_v36` 策略下该值被覆写为 `1`，任何 0 因果边的空壳旗舰直接 `FAIL`！

### 4.2 `UI-02` CSSOM + `cssText` 双扫根治（`packages/verifier/src/browser-probe.ts`）
- 改造 `readStyle(style: CSSStyleDeclaration)`：
  1. 保留现有 `for (const property of style)` 枚举（收集 `--*` 声明与展开属性值中的 `var(--*)`）；
  2. **同步扫描 `style.cssText`**：
     - 先剥离 `/*[\s\S]*?*/` 注释；
     - 按顶层 `;` 拆分为 `prop: val` 声明对；
     - 跳过空项；对每条声明：
       - 若 `prop.startsWith('--')`：`declared.add(prop)`；**并提取 `val` 中的 `var(--*)` 记入 `varDependencies`（而非无脑算作已消费，仅当某个真实非 `--` 属性直接或传递引用了该自定义属性时才算真消费；为防破坏现有模板用 `--a: var(--b)` 的模式，可解析一层传递闭包：`realReferenced` = 所有非 `--` 属性值中的 `var(--x)` 及其传递依赖的 `--y`！）**；
       - 若 `!prop.startsWith('--')`：将 `val` 剥离单/双引号字符串字面量后，用 `/var\(\s*(--[\w-]+)/g` 提取全部 `var(--*)` 加入直接引用集合（完美覆盖 `border: 1px solid var(--tok)`、`border-radius: var(--r)`、`background: linear-gradient(var(--a), var(--b))`、`font: 500 14px var(--font)`、`transition: color var(--dur)`、`padding-inline: var(--sp)` 等全部简写属性！）；
  3. 遍历 `document.styleSheets` 时包裹 `try { ... } catch {}` 防止异常；同时扫描所有 `<style>` 标签的 `textContent`（去除 `@media` / 选择器外壳后提取 `prop: val` 声明块，确保连被浏览器丢弃或带 `@supports`/`@layer` 嵌套的 `var(--*)` 也不漏检！）；
  4. `resolvedValue` 计算：优先 `getComputedStyle(document.documentElement).getPropertyValue(name).trim()`，若为空则依次回退 `document.body` 与 `document.querySelector('[data-theme]')`。

### 4.3 `UI-03` 声明式 `replayPlan` 执行器（`packages/verifier/src/interactions.ts`）
- 在 `replayInteraction(page, edge, contract)` 入口优先检测 `edge.replayPlan?.steps?.length`：
  - 若存在 `edge.replayPlan`：按顺序执行每个 `step`：
    - 定位目标元素：若 `step.selector` 存在，优先在 `[data-eu-id="${edge.sourceEuId}"]` 内查找 `source.locator(step.selector)`，找不到再查全页 `page.locator(step.selector)`；无 `selector` 则使用 `source` 元素或其内首个可交互控件；
    - 执行动作：`click`、`hover`、`input`（`fill(step.inputValue ?? '')`）、`keypress`（`page.keyboard.press(step.key ?? 'Enter')`）、`drag`（计算元素中心点，执行 `mouse.move -> mouse.down -> mouse.move(cx+dx, cy+dy, {steps:6}) -> mouse.up`）；
    - 等 3 帧 `waitForFrames(page, 3)`；
    - 断言检查：若声明了 `step.expectAttr`，校验目标 EU（`edge.targetEuId`）或当前元素具备该属性（及若声明 `expectAttrValue` 则值相等）；若声明 `step.expectTextDelta: true`，校验操作前后目标 EU 文本发生真实变化；若均未显式声明，则沿用目标 EU 的可见性/内容/transform 状态变化校验；
    - 返回标准 `InteractionReplayResult`（`executed: true`, `passed`, `detail`, `metrics`）。
  - 若不存在 `edge.replayPlan`：100% 保持原启发式回放逻辑，零破坏既有 32 套模板！
- 修复 `measureKeyboardReachability`：收集所有 `rendered === true` 且 `(node.templateSlot || node.assertions.some(a => a.ruleId === 'UI-03' && (a.params.requireKeyboardFocus || a.params.requireFocusRing)))` 的节点。

### 4.4 受保护签名采集器与 `sourceDir` 强制扫描（`packages/verifier/src/{index,worker-entry,observation}.ts`）
- `observation.ts`：`VERIFIER_REV = 'kaiwu-verifier@3.6.0-w12'`，`createObservation` 输出 `schemaVersion: '3.6.0'`。
- `index.ts`：
  - `VerifyRunOptions` 新增可选 `trustRootDir?: string`；
  - 调用 `ensureTrustRoot(options.trustRootDir)`（来自 `@kaiwu/core-contracts/node-signing`）确保信任根就绪；
  - 向受保护子进程传递 `trustRootDir`（通过 `--allow-fs-read=*` 子进程已有只读访问权，**严禁授予子进程对 `trustRootDir` 的写权限**！子进程仅写自己的 `scratch` 目录！）；
  - 收到 IPC 回传的 `RuntimeObservation` 后，使用信任根公钥校验 `collectorAttestation` 有效后返回！
- `worker-entry.ts`：
  - **强扫 `static-ast`**：`const auditRoot = options.sourceDir ?? options.artifactDir;` —— 即使调用方漏传 `sourceDir`，也必对 `artifactDir` 做 `auditSourceTree(auditRoot)`，彻底消灭 `static-ast` 空转漏洞！
  - **WebGL 子探针独立容错**：`exerciseBrowser` 中将 `projectionError` 与 `reducedMotion` 独立 `try/catch`，避免次要子探针异常把整块 `result.webgl` 清空为 `null`；
  - **受保护签名签发**：在返回 `observation` 前，计算 `observationHash = computeObservationCoreHash(observation)` 与 `visualContractHash = computeVisualContractHash(options.contract)`，读取 `trustRootDir` 中的 `verifier-private.pem` 调用 `signCanonicalPayload(collectorAttestationPayload(observation, visualContractHash), privateKeyPem, keyId, observation.observedAt)` 写入 `observation.observationHash` 与 `observation.collectorAttestation`！

---

## 5. 逐步施工步骤

1. 更新 `packages/domains/domain-{uiux,web,3d,kit}/src/index.ts`（`slotSchemas`、`domain-3d` 防假 3D 与 `S3D-04` 补漏、`UI-03` `min_causal_edges` 阈值）。
2. 升级 `packages/verifier/src/browser-probe.ts`（`UI-02` `cssText`+`<style>`+CSSOM 双扫与变量解析兜底）。
3. 升级 `packages/verifier/src/interactions.ts`（`replayPlan` 5 动作执行器 + `measureKeyboardReachability` 修复）。
4. 升级 `packages/verifier/src/{observation,worker-entry,index}.ts`（`3.6.0`、强扫 `sourceDir ?? artifactDir`、WebGL 容错、受保护 Ed25519 采集签名）。
5. 为 `domain-uiux`/`domain-3d`/`verifier` 补充精炼单元测试（覆盖 CSS 简写解析、`SPATIAL_3D` 假空壳拦截、`replayPlan` 类型路径）。

---

## 6. 边界条件与严禁事项（Don'ts）

- 仅修改 `packages/domains/**` 与 `packages/verifier/**`；
- 注意子分支并行施工时 `packages/core-contracts` 尚未合入本分支的 v3.6 新增导出：你在代码里应严格按 `SPEC_00_MASTER_CONTRACT.md` §3 定义的精确路径（`@kaiwu/core-contracts` 与 `@kaiwu/core-contracts/node-signing`）和精确符号名编写 import；本分支不做跨包重构建，仅确保本模块逻辑 100% 对齐 `SPEC_00` 契约！
- **免跑重验收**：严禁跑 Playwright 全量实机或 `pnpm verify:gate`（留给管控总管合入 4 路后统一跑）。

---

## 7. 秒级自检指令

```powershell
git status --short
git diff --stat
```

---

## 8. 完工回执要求

将白名单内全部改动做一次干净 `git commit` 到 `w12-domains-verifier` 分支，向管控总管发送 `worker_done`，3~5 行汇报：分支名、commit SHA、改动文件列表与自检结果。
