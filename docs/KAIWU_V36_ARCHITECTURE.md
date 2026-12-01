# 开物 v3.6 终极合一架构宪章（KAIWU v3.6 ARCHITECTURE）

- **版本基线**：`v3.6.0`（独立仓库 `D:\orca库\开物v3.6`，工作台端口 `4360 / 4361`）
- **状态**：`Approved`（经 Gemini 网页版 Google AI Ultra × ChatGPT 网页版 GPT 6 Pro 3 轮交叉质询融合 [KAIWU_V36_KICKOFF.md](file:///D:/orca库/开物v3.5/开物v3.5/docs/KAIWU_V36_KICKOFF.md) 与 EU 2.0 务实改造方案后正式拍板）
- **只读历史红线**：严禁向 `D:\orca库\开物v3.5\开物v3.5`（`HEAD=bfc3736d81f9789cb39a87677e463c75b5a38828`）、`D:\gemini库\开物v3.3`（`HEAD=2557835e013e898bf61414165bb83e0811e214d7`）、`D:\gemini库\开物v3.2代码审查` 写入任何文件。

---

## 一、八条系统不变量（Golden Invariants）

1. **行为实现唯一，DOM 属性写入者唯一**：高频滚轮、FLIP、拖拽与 Shader 由无框架纯 TS 内核通过显式 `ref` 与统一帧调度执行，严禁逐帧 `setState` 或引擎私自增删 React 托管子节点。
2. **三域物理隔离，运行产物零外链**：控制端（`4360`）、预览与只读字体端（`4361`）和无 `allow-same-origin` 沙盒 `iframe` 物理隔离；编译器、IR 解释器与门禁代码严禁混入运行产物。
3. **离线验签具信任根，证据强绑定版本与哈希**：Witness 由独立受保护采集者以 Ed25519 私钥签名（信任根在 Agent 写域之外），绑定 `policyId + ruleSetRev + artifactHash + visualContractHash + observationHash`；热更新立刻失效受影响旧证据。
4. **局部 Patch 必验基线、AST 写集、禁改黑名单与影响闭包**：禁任意新增 JS，禁改 `html/body/:root`、层序、共享 Token、`@property`/注册 API、字体与全局 `@keyframes`；候选进沙盒实测锁区与哨兵越界拒收。
5. **验收预期冻结不可自改，Visual Critic 绝不生成工程 PASS**：实现代码与验收断言分离权限；工程结论（`engineering`）与视觉签收（`visual`）两轴分列，3 档 `permissions` 只读派生、`admission` 仅作兼容投影，禁止手填。
6. **增量复用严守观测等价，生产导出强制全量**：Tier 0 仅为审批重新裁决（不洗白假设为实测 PASS）；Tier 1 踢出 `typography` 与阴影，仅在读写闭包不相交且经对照证伪后开放；`productionExport` 必跑 Tier 2 全量。
7. **双格式产物独立断网复验，单活跃渲染后端按设备分级预算**：React 源码构建与离线单文件 HTML 断网重开执行同一套 Playwright 回放；全页保持唯一活跃渲染后端，分级为 Shader（1/1/1 + 帧耗预算）与 Instanced Mesh（Phase 2+ 设备预算档）。
8. **候选原子提交、失败自动回滚、修补硬熔断**：默认最多修补 3 轮，同一失败签名连续 2 轮即刻熔断，保留最近一次全绿合法版本并输出结构化冲突报告。

---

## 二、统一正交状态模型

```json
{
  "artifactHash": null,
  "visualContractHash": null,
  "policy": { "id": "standard_v36", "ruleSetRev": null },
  "evidence": { "witness": null, "approval": null, "visualReview": null },
  "engineering": "UNKNOWN",
  "visual": "PENDING",
  "admission": "BLOCKED",
  "permissions": {
    "preview": false,
    "stagingShare": false,
    "productionExport": false
  }
}
```

- `preview`：隔离环境 + `GN-01` + `static-ast`/安全预检通过即可预览（允许预览调试未过工程门禁的草稿）。
- `stagingShare`：离线验签（含 Ed25519 信任根签名与哈希绑定）通过 + `engineering === "PASS"`；允许待签收视觉或未闭合假设并显式标识。
- `productionExport`：基于全量 Tier 2 实机观测的离线验签有效 + `engineering === "PASS"` + 策略要求假设全闭合 + 策略要求视觉签收有效。
- `admission`：只读兼容投影（`BLOCKED | PROVISIONAL | RELEASE_READY`）。

---

## 三、Phase 1 两大合入批次与 Phase 2/3 演进

- **第一批（`v36-wave1-2` · 正在执行）**：
  - **Wave 1**：独立新仓 `4360/4361` 骨架迁移、全动态端口 `port:0`、P0-1 升级版（Ed25519 信任根受保护采集者签名 + 离线 `verifyWitness()` + 防裸哈希自洽伪造）、P0-2（`GN-03` 臆测升格拦截 + `GN-05` 接通 `static-ast` 与强传 `sourceDir`）、两轴状态模型 + 外置 `kaiwu-policies.json`。
  - **Wave 2**：`UI-02`（`cssText`+静态+CSSOM 双扫）、`UI-03`（`CausalEdge.replayPlan` + `superRefine`）、P0-3（4 域最小 `slotSchemas` + `domain-3d` 堵假 3D 空壳与 `reduced-motion` 补漏）、P1-3（拆解 `preview-renderer.ts` 为 4 模块 + 单源 `manifest.json` 消 3 处硬编码 + `legacy-html` 兼容通道 + 内容哈希刷新 + `check-architecture.ts` 维护守卫）、Tier 0 重新裁决（`<50ms` 根治确认假设倒退 `BLOCKED`）+ 新一代工作台 UI。
- **第二批（`v36-wave3-4` · 紧随其后）**：
  - **Wave 3**：`flagship-veltrix-revenue` 单旗舰路线 B 收敛版双目标构建 + `V-Gate L0/L1/L2` + `LOCKED` 物理隔离（AST 黑名单 + 修正 `@layer`/`@scope` + 沙盒 `DOMRect` 拒收）+ 防“自改卷子” + 3 轮/同签名 2 轮熔断器。
  - **Wave 4**：Vanilla vs React CSR vs 预渲染同机实测基准 + 保守 Tier 1 局部复用对照证伪开放 + 最终双产物全量取证后签发 `manifest.json`。
- **Phase 2 & 3 闸门**：仅当 **≥2 套不同结构旗舰稳定复用、0 模板特判、双产物回放一致** 时抽离独立 `@kaiwu/theme-engine` 与 `@kaiwu/layout-engine`；Phase 3 补齐确定性 `ReferenceSpec` 与权限隔离的 9 工具 MCP 闭环。
