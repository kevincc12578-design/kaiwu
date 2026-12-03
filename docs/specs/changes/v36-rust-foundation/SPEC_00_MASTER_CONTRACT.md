# SPEC_00 · 开物 v3.6 全面 Rust 化 Wave 1 基石总契约（`v36-rust-foundation`）

- **Status**: `Done`（已合入 `main` 提交 `7acfeba`，32/32 Workspace 单测全绿，`clippy -D warnings` 0 警告，32/32 语义 100/100、64/64 证物 128 次真实 Ed25519 离线验签通过，51/2/32 静态目录跨 crate 互读 `EXACT`，19/19 TS 架构守卫全绿）
- **Owner**: Orca Master（架构总设计师 & 扁平直管调度汇报官）
- **Version Baseline**: `3.6.0-phase3`（与全仓 18 处 TS/Skill 版本标记完全一致）
- **Rust Toolchain**: `rustc 1.99.1` / `cargo 1.99.1` / `stable-x86_64-pc-windows-msvc` / Edition `2024`
- **Shared Build Cache**: `$env:CARGO_TARGET_DIR = "D:\orca库\开物v3.6\.shared-target"`，`$env:CARGO_BUILD_JOBS = "4"`
- **Execution Architecture**: **扁平直管 3 分支（2 施工 + 1 专职批评验收官）** —— Wave 1 先固化全量零依赖的 Rust 基石层（`kaiwu-contracts`、`kaiwu-fonts`、`kaiwu-preview`、`rust/assets/registry-catalog.json`），为 Wave 2（4 路并发：`kaiwu-kernel` / `kaiwu-compiler` / `kaiwu-verifier` / `kaiwu-server`）与 Wave 3（总装单一原生 `kaiwu.exe` + 共享守护进程 + 宿主全面切换）铺平零编译阻塞、零虚拟内存膨胀的原生底座。

---

## 1. 架构总览、核心目标、非目标与绝对红线

### 1.1 全面 Rust 化总战略与 Wave 1 定位
- **用户核心诉求**：消灭当前 Node/V8 + `tsx` + 常驻 `esbuild` 导致的 **~3.1 GB 虚拟内存 Commit 膨胀**（8 份 `kaiwu-mcp` 各吃 340 MB + `workbench` 吃 430 MB），彻底改用 **Rust 原生多核编译产物**，让 CPU 多核与真实物理内存直接干活（目标常驻内存 `< 25 MB`）。
- **Wave 1 核心交付物**：
  1. `rust/crates/kaiwu-contracts`：100% 字节级兼容现有 TypeScript `@kaiwu/core-contracts` 的全部数据契约、ECMAScript 兼容 Canonical JSON、SHA-256、Ed25519 PKCS#8/SPKI Trust Root 签发/离线验签、语义健康分（8 桶 + `L0-L5` 连续性 + 零裸名）与策略文件加载；**必须在全仓 32 份真实 `contract.json` 与 32 份真实 `witness.json`（含主证物 + `.react` 共 64 份 Ed25519 签名）上离线验签 100% PASS**。
  2. `scripts/export-rust-catalog.ts` + `rust/assets/registry-catalog.json`：将现有 51 枚活体组件 `ComponentManifest`、2 份 `ArtDirectionRecipe` 与 32 套 `SHELL_STYLE_BUNDLES` 导出为确定性 JSON 静态资产，使 Rust 二进制启动时 **0ms 零 Node 加载**。
  3. `rust/crates/kaiwu-fonts`：100% 兼容 `@kaiwu/fonts` 的 6 组本地字体目录扫描（`inter`、`space-grotesk`、`instrument-serif`、`jetbrains-mono`、`noto-sans-sc`、`noto-serif-sc`）、`/fonts/kaiwu-fonts.css` 生成、防穿越 `.woff2` 静态解析、字体引用检测与内联 base64 `<style data-kaiwu-fonts="inline">` 注入。
  4. `rust/crates/kaiwu-preview`：100% 兼容 `apps/workbench/server/preview/{token-css,shell-renderer,spatial-renderer,bridge-injector}.ts` 与 `v34-templates.ts` 的纯 Rust HTML/CSS/MessageChannel 双向沙箱桥接渲染器（支持普通异源与严格 `window.origin === 'null'` 沙箱握手）。

### 1.2 非目标（Wave 1 严禁越界）
- Wave 1 **不修改**任何现有 TypeScript 生产包（`packages/**`、`apps/workbench/**`）、不修改 `package.json`、不切换宿主 MCP 配置（留待 Wave 2/3）。
- Wave 1 **不修改** `rust/Cargo.toml`（已在 Wave 0 基线锁定 workspace 成员与本地缓存 crate 版本）。

### 1.3 绝对红线
1. **32 份历史 `apps/workbench/templates/v34/*/template.html`、32 份 `contract.json`、32 份 `witness.json` 零字节不可修改**。
2. **19/19 既有 TS 架构守卫（`pnpm check:arch`）与全仓 18 处版本标记 `3.6.0-phase3` 不得破坏**。
3. **零外部网络下载**：仅允许使用 `rust/Cargo.toml` 中已锁定且本地已缓存的 crate；严禁向任何 crate 添加未在 `rust/Cargo.toml` 声明的新第三方依赖（除非先 `ask` Master 批准）。
4. **严禁静态全局变量绕过或假验签**：Ed25519 验签必须真实校验 71 字节 `payloadHash` ASCII 字符串与 64 字节无填充 base64url 签名，严禁只比对 `payloadHash` 或跳过密码学校验！

---

## 2. 冻结目录拓扑与共享依赖契约

```text
D:\orca库\开物v3.6\
├── rust/
│   ├── Cargo.toml                         # Wave 0 已冻结，Wave 1 禁止施工分支修改
│   ├── assets/
│   │   └── registry-catalog.json          # [Agent 02] 51 组件 + 2 配方 + 32 壳 CSS 静态资产
│   └── crates/
│       ├── kaiwu-contracts/               # [Agent 01] 核心契约、Canonical JSON、Ed25519、语义审计
│       │   ├── Cargo.toml
│       │   └── src/
│       │       ├── lib.rs
│       │       ├── protocol.rs
│       │       ├── hash.rs
│       │       ├── signing.rs
│       │       ├── eu_level.rs
│       │       ├── contract.rs
│       │       ├── witness.rs
│       │       ├── semantics.rs
│       │       ├── policy.rs
│       │       └── registry.rs
│       ├── kaiwu-fonts/                   # [Agent 02] 6 组本地字体解析与内联注入
│       │   ├── Cargo.toml
│       │   └── src/{lib.rs, catalog.rs, css.rs, inline.rs}
│       └── kaiwu-preview/                 # [Agent 02] 纯 Rust 预览渲染与 MessageChannel 桥接
│           ├── Cargo.toml
│           └── src/{lib.rs, token_css.rs, bridge.rs, shell_renderer.rs, spatial_renderer.rs, legacy.rs}
└── scripts/
    └── export-rust-catalog.ts             # [Agent 02] 从 @kaiwu/registry 导出 rust/assets/registry-catalog.json
```

---

## 3. 全量零省略跨模块数据与密码学契约

### 3.1 协议常量（必须与 `packages/core-contracts/src/protocol.ts:4-8` 完全一致）
- `KAIWU_VERSION: &str = "3.6.0-phase3"`
- `KAIWU_PROTOCOL_VERSION: &str = "kaiwu-3.6"`
- `DEFAULT_CONTROL_PORT: u16 = 4360`
- `DEFAULT_PREVIEW_PORT: u16 = 4361`
- `SESSION_HEADER_NAME: &str = "x-kaiwu-session"`

### 3.2 Canonical JSON 字节级兼容规范（对应 `packages/core-contracts/src/hash.ts:5-21`）
Rust 实现 `pub fn canonical_json(value: &serde_json::Value) -> String` 与 `pub fn hash_canonical<T: Serialize>(value: &T) -> Result<String, ContractError>`，**必须与 Node/V8 `canonicalJson()` 100% 字节级一致**：
1. **`Value::Null`**：`"null"`；**`Value::Bool(b)`**：`"true"` / `"false"`。
2. **`Value::Number(n)`**：
   - 整数（`i64` / `u64`）按十进制无小数点输出；
   - 浮点 `f64`：若为整数值且在 JS 安全/常规整型输出范围内（如 `1.0` -> `"1"`、`-0.0` -> `"0"`），必须遵循 ECMAScript `Number::toString` / V8 `JSON.stringify` 规则（不得输出 `"1.0"` 而应输出 `"1"`！使用 `ryu` + JS 指数/整数归一规则，确保对现有 32 份 `contract.json` 与 `witness.json` 中所有整数和浮点（含 `0`, `1`, `0.1`, `1.45`, `4.5`, `3.0`, `150000`, 小数对比度如 `6.72` 等）输出与 Node `JSON.stringify` 逐字节完全一致！）。
3. **`Value::String(s)`**：标准 JSON 字符串转义（同 `serde_json::to_string(s)`）。
4. **`Value::Array(arr)`**：`"[" + items.map(canonical_json).join(",") + "]"`。
5. **`Value::Object(map)`**：键按 **UTF-16 code unit 升序**（等价于 JS `Array.prototype.sort()`，对 ASCII 与 BMP 字符与 Rust `str::cmp` 一致；对增补平面字符按 `encode_utf16()` 比较）排序，输出 `"{" + "\"k\":canonical(v)" 逗号拼接 + "}"`（无多余空格）。
6. **`hash_canonical`**：返回 `format!("sha256:{}", sha256_hex(canonical.as_bytes()))`（64 位小写 hex，总长 71 字节）。

### 3.3 Ed25519 Trust Root 与离线验签字节级规范（对应 `node-signing.ts` / `crypto-node.ts` / `witness-core.ts` / `verify-witness.ts`）
1. **Trust Root 目录**：优先参数 `override_dir` -> `env::var("KAIWU_TRUST_ROOT_DIR")` -> `<HOME>/.kaiwu-trust-root/v36`（Windows 上读 `USERPROFILE` 回退 `HOME`）。
2. **文件**：`verifier-private.pem`（Ed25519 PKCS#8 PEM）、`verifier-public.pem`（Ed25519 SPKI PEM）。
3. **`key_id`**：`sha256_hex(public_key_pem.as_bytes())[..16]`（**对 PEM 原始 UTF-8 字节直接求 SHA-256 hex，绝不 strip 换行符！**）。
4. **签名与验签消息体**：
   - `payload_hash = hash_canonical(&payload)`（71 字节 ASCII 字符串 `"sha256:<64hex>"`）；
   - **Ed25519 签名对象为 `payload_hash.as_bytes()`（71 字节 UTF-8 字符串，不是 32 字节原始摘要！）**；
   - 签名字符串编码为 **无填充 `BASE64_URL_SAFE_NO_PAD`**（64 字节签名 -> 86 字符）；验签时必须严格验证 `decoded.len() == 64` 且重编码与原串逐字相等（拒绝非规范填充或尾随位）。
5. **四大核心哈希与两处签名的精确载荷**：
   - `visual_contract_hash(contract)`：`hash_canonical` 作用于包含且仅包含以下 10 键的对象：`{ projectId, activeDomains, primaryBranch, recipeId, rootId, nodes, edges, atoms, opaqueArtifactRefs, unresolvedRegions }`（排除 `schemaVersion`, `revision`, `title`, `assumptions`, `flagshipSemantics`）。
   - `observation_core_hash(observation)`：克隆 `observation` 为 JSON Object，移除键 `"observationHash"` 与 `"collectorAttestation"` 后求 `hash_canonical`。
   - `collector_attestation` 载荷：`{ observationId, observationHash, visualContractHash, artifactHash, verifierRev, observedAt }`，且 `signedAt == observation.observedAt`。
   - `witness_attestation` 载荷与 `witnessId`：克隆 `witness` 为 JSON Object，移除 `"witnessId"` 与 `"witnessAttestation"` 得 `witnessCore`；载荷 `{ witnessCore, observationHash: witnessCore["observationHash"] }`；验证 `witness.witnessId == hash_canonical(payload) == witnessAttestation.payloadHash` 且 `collectorAttestation.keyId == witnessAttestation.keyId`。

### 3.4 `rust/assets/registry-catalog.json` 冻结 Schema
```json
{
  "schemaVersion": "3.6.0",
  "kaiwuVersion": "3.6.0-phase3",
  "componentCount": 51,
  "recipeCount": 2,
  "shellStyleCount": 32,
  "components": [ /* 51 项 ComponentManifest，顺序与 REGISTRY_MANIFESTS 一致 */ ],
  "recipes": {
    "pro-workbench": { /* ArtDirectionRecipe */ },
    "tactile-editorial": { /* ArtDirectionRecipe */ }
  },
  "shellStyleBundles": {
    "@kaiwu/<shell-slug>": "/* 原始 CSS 文本 */"
  },
  "selfContainedShellIds": [ "@kaiwu/..." ]
}
```

### 3.5 `kaiwu-preview` 桥接协议与安全约束
- 所有 MessageChannel 消息均包含 `proto: "kaiwu-3.6"`、`rev: "<revision>"`；
- 下行消息：`HANDSHAKE_INIT`、`HIGHLIGHT_EU`、`SET_PARAMS`、`SET_SIMULATION`；
- 上行消息：`HANDSHAKE_ACK`、`SELECT_EU`、`RUNTIME_TELEMETRY`（`activeWebGLContexts`, `scrollProgress`）；
- 当 `window.origin === 'null'`（无 `allow-same-origin` 严格沙箱 iframe）时，由子页主动创建 `new MessageChannel()` 并向精确 `controlOrigin`（绝不使用 `'*'`！）发送 `HANDSHAKE_ACK` 移交 `port2`，最多重试 5 次。

---

## 4. 100% 互斥文件归属矩阵与调度配置

| 分支名 | Agent / 模型 / 强度 | 独占白名单 | 严禁触碰黑名单 | 前置依赖 |
| :--- | :--- | :--- | :--- | :--- |
| `rs1-01-contracts-crypto` | `codex / gpt-6.2-sol / max` | `rust/crates/kaiwu-contracts/src/**`、`rust/crates/kaiwu-contracts/tests/**` | `rust/Cargo.toml`、`rust/crates/kaiwu-fonts/**`、`rust/crates/kaiwu-preview/**`、`packages/**`、`apps/**` | 无（Wave 1 并发） |
| `rs1-02-catalog-fonts` | `codex / gpt-6.2-sol / max` | `scripts/export-rust-catalog.ts`、`rust/assets/registry-catalog.json`、`rust/crates/kaiwu-fonts/src/**`、`rust/crates/kaiwu-fonts/tests/**`、`rust/crates/kaiwu-preview/src/**`、`rust/crates/kaiwu-preview/tests/**` | `rust/Cargo.toml`、`rust/crates/kaiwu-contracts/**`、`packages/**`、`apps/**` | 无（Wave 1 并发） |
| `qa-v36-rust-foundation` | `antigravity`（`--keep-open`） | 仅合入并验收以上 2 路，不包办大段代码 | 32 套 `template.html` / `contract.json` / `witness.json`、`apps/**`、`packages/**` | 首路完工即启动 |
