# 施工蓝图 03：原生 `kaiwu-mcp`（Rust + TS 双端平面通解工具）与 `kaiwu-workbench` Skill v3.7 升级（`kw37e-mcp-skill`）

## 1. 任务目标与执行配置
- **唯一目标**：
  1. 在 Rust 原生 `kaiwu-cli` 与 TS `packages/mcp-server` 双端正式补齐开物 v3.7 平面通解 MCP 工具（`kaiwu_editorial_list` 与 `kaiwu_editorial_render`）及 CLI 子命令（`kaiwu editorial list|render`），实现**零外部服务依赖即可经 MCP 列出 3 大母版/12 原语并参数化编译输出高保真离线海报 HTML + SVG + 锁区审计**，同时 100% 保持 v3.6 10 工具 legacy 兼容；
  2. 全面升级内置 `skills/kaiwu-workbench/SKILL.md` 及参考文档（新建 `references/editorial-poster-sop.md`、更新 `references/cli-and-rules.md`），让任何激活 `kaiwu-workbench` 的智能体都能一键掌握开物 v3.7 的「实案 EU 拆骨 → `gflow` 产无版权主体 → `kaiwu_editorial_render` 复刻与换料泛化 → 工作台调参导出」全链路。
- **执行配置**：`--agent codex --model gpt-6.3-astra --effort high`，服务档锁定 `default`（禁加速）。

## 2. 文件边界
- **必读上下文（只读）**：
  - `docs/specs/changes/kw37-editorial-v1/SPEC_00_MASTER_CONTRACT.md`（重点第 3 & 4 节）
  - `assets/v37/editorial/manifest.json`
  - `scripts/check-architecture.ts`（第 137~160 行：严格守住 `checkVersionAndBuiltinSkill` 与 `checkMcpToolRegistration` 红线！）
  - `rust/crates/kaiwu-cli/src/mcp_tools.rs`、`mcp.rs`、`main.rs`、`engine.rs`
  - `packages/mcp-server/src/server.ts`、`index.ts`
  - `skills/kaiwu-workbench/SKILL.md`、`skills/kaiwu-workbench/references/cli-and-rules.md`
- **独占可写白名单（仅可改/建以下 11 个文件）**：
  1. `rust/crates/kaiwu-cli/src/editorial.rs`（新建）
  2. `rust/crates/kaiwu-cli/src/main.rs`（注册 `mod editorial;` 与 `Command::Editorial`）
  3. `rust/crates/kaiwu-cli/src/mcp_tools.rs`（注册 `kaiwu_editorial_list` 与 `kaiwu_editorial_render` 并在 `discovery(true)` 过滤保持 10 个旧工具、在 `discovery(false)` 返回 15 个工具）
  4. `rust/crates/kaiwu-cli/src/mcp.rs`（支持 `KAIWU_V37_MCP=1` 环境变量时 `--standalone` 也能返回完整 15 工具）
  5. `rust/crates/kaiwu-cli/src/engine.rs`（按需暴露 `repo_root()` 辅助方法供 `editorial` 定位 `assets/v37/editorial/`）
  6. `packages/mcp-server/src/server.ts`（同步注册 `kaiwu_editorial_list` 与 `kaiwu_editorial_render`）
  7. `packages/mcp-server/src/index.ts`（保留 `KAIWU_MCP_TOOL_NAMES` 原 10 项导出不变，另导出 `KAIWU_V37_EDITORIAL_TOOL_NAMES`）
  8. `tests/v37/D07/tools.rs`（保持 `discovery(true) == 10` 断言，更新 `discovery(false) == 15` 并新增 `kaiwu_editorial_list`、`kaiwu_editorial_render` 校验！）
  9. `skills/kaiwu-workbench/SKILL.md`（全面升级为 v3.7 指南，保留 `<!-- kaiwu-version: 3.6.0 -->`、`4360`、`4361`、`kaiwu-mcp` 锚点！）
  10. `skills/kaiwu-workbench/references/editorial-poster-sop.md`（新建）
  11. `skills/kaiwu-workbench/references/cli-and-rules.md`（追加 v3.7 CLI 与 MCP 字段说明）
- **严禁触碰黑名单**：`packages/graphic-engine/**`、`apps/**`、`scripts/**`、`docs/v37/**`、`assets/**`、`package.json`、`rust/Cargo.toml`。

## 3. 精确实现契约（零省略）
1. **Rust 原生平面通解编译器（`rust/crates/kaiwu-cli/src/editorial.rs`）**：
   - 不依赖外部 Node 进程、纯 Rust 实现与 `SPEC_00` 第 3 & 4 节完全一致的：
     - `list_templates(template_id: Option<&str>) -> Value`：返回 `{ version: "3.7.0", primitiveCatalog: [...12 items], templates: [...3 EditorialTemplateMeta] }`；
     - `render_editorial(repo_root: &Path, input: Value) -> Result<Value>`：
       - 严格校验 `templateId`（`ark-chronos` | `kinetic-collage` | `anime-duality`）、`aspect`（`3:4` | `16:9` | `1:1` | `9:16`）、`polarity`（`dark` | `vivid` | `inverted`）、`dualityState`（`sweet` | `intense`）、颜色 Hex 格式、滑块边界；
       - 默认从 `repo_root.join("assets/v37/editorial/<file>")` 读取对应的原创透明 RGBA PNG 并 base64 编码为 `data:image/png;base64,...`（支持用户传 `subjectImagePath` / `secondarySubjectImagePath` 覆盖，校验文件存在且 ≤ 20 MB，拒绝路径穿越到非法空路径，无文件时优雅降级矢量占位）；
       - 按 3 大母版精确视觉语法（5 层景深穿插栈 `data-eu-id` + `data-eu-mutable="LOCKED"`、罗马天文钟盘刻度、克莱因蓝倾斜贴片、竖排古韵宋体、半调网点与故障拉丝切片、磨砂玻璃卡片、后景倾斜描边巨字、发光果冻立体桃心、前景雕花衬线大字、双态/极性切换交互条）生成 **100% 离线自包含、XML 严格转义、零外网 URL** 的 `poster.svg` 与 `poster.html`；
       - 计算 `svgSha256`、`htmlSha256`、`audit`（`ok: true`、`externalUrlCount: 0`、`lockedEuIds`、`primitiveCount`）；
       - 若传入 `outDir`，创建目录并安全写入 `poster.svg`、`poster.html`、`spec.json`，在返回 JSON 中附 `writtenFiles`；
     - 内置 Rust `#[cfg(test)] mod tests`（至少 5 个单测：`list_returns_three_templates_and_twelve_primitives`、`render_all_three_templates_offline_zero_external_urls`、`render_generalized_custom_copy_and_inverted_polarity`、`render_rejects_invalid_template_and_escapes_xml`、`render_writes_files_to_temp_dir`）。
2. **CLI 子命令（`rust/crates/kaiwu-cli/src/main.rs`）**：
   - 在 `Command` 枚举新增 `Editorial { #[command(subcommand)] action: EditorialAction }`：
     - `kaiwu editorial list [--template <id>] [--json]`
     - `kaiwu editorial render --template <id> [--aspect 3:4] [--polarity dark] [--duality sweet] [--title ...] [--secondary-title ...] [--backdrop-display ...] [--accent ...] [--subject-image <path>] [--out-dir <dir>] [--json]`
3. **MCP 双端同步与向后兼容（`mcp_tools.rs`、`mcp.rs`、`packages/mcp-server/src/server.ts`、`index.ts`）**：
   - `mcp_tools.rs`：
     - `definitions()` 新增 `kaiwu_editorial_list` 与 `kaiwu_editorial_render`（严格 `additionalProperties: false` schema，对齐 `SPEC_00` 第 4 节）；
     - `discovery(true)` 过滤掉 `kaiwu_media_analyze | kaiwu_image_generate | kaiwu_job_inspect | kaiwu_editorial_list | kaiwu_editorial_render`，确保 legacy 严格为 10 工具；
     - `discovery(false)` 返回全部 **15 工具**；
     - `call_tool` 分派这两枚新工具到 `crate::editorial`；
   - `mcp.rs:206`：
     - `let force_v37 = std::env::var("KAIWU_V37_MCP").ok().as_deref() == Some("1");`
     - `let legacy = !force_v37 && matches!(runtime, Runtime::Local(engine) if !engine.studio_root().join("projects-v37").is_dir());`
   - `packages/mcp-server/src/server.ts`：
     - 在 `createKaiwuMcpServer` 中同步注册 `kaiwu_editorial_list` 与 `kaiwu_editorial_render`（支持复用 `deps` 或内联调用，若在 `studio` 不可用时仍可通过 `@kaiwu/graphic-engine/editorial` 或内置只读契约清晰返回；注意检查 `packages/mcp-server/package.json` 依赖，**严禁改动 `package.json`**！因此 TS 侧可直接提供与 Rust 同构的轻量实现或优雅转发，避免引入未声明 workspace 依赖导致类型报错！）；
     - `packages/mcp-server/src/index.ts`：保持原有导出完全不变（`KAIWU_MCP_TOOL_NAMES` 来自 `runtime.ts` 保持 10 项不变，确保 `pnpm check:arch` 100% 绿灯！），另导出 `export const KAIWU_V37_EDITORIAL_TOOL_NAMES = ['kaiwu_editorial_list', 'kaiwu_editorial_render'] as const;`。
4. **`kaiwu-workbench` Skill 全面升级（`skills/kaiwu-workbench/`）**：
   - `SKILL.md`：
     - frontmatter `description` 升级覆盖开物 v3.7 平面构成复刻、12 枚构成原语、3 大旗舰母版（舟式美学/故障拼贴/二次元双态 KV）、`gflow` 主体生图去背协同、`kaiwu_editorial_list`/`kaiwu_editorial_render` MCP 与 v3.6 31 套空间旗舰；
     - **严守红线**：第 9 行保留 `<!-- kaiwu-version: 3.6.0 -->`（与全仓 `checkVersionConsistency` 一致），正文保留 `4360`、`4361`、`kaiwu-mcp`；
     - 补充清晰的「开物正统开发路线（顶级实案 EU 拆骨 → 逼出通解原语 → 母版参数化复刻 + 换料泛化）」、15 工具 `kaiwu-mcp` 完整速查表与 `/?editorial=` 工作台直达方式；
   - `references/editorial-poster-sop.md`（新建）：详写 3 大复刻母版 EU 骨相、12 枚原语参数字典、`gflow` 无版权透明主体制作规范、MCP 一键调用示例与「原图 vs 复刻 vs 换料泛化」三图验收清单；
   - `references/cli-and-rules.md`：追加 `kaiwu editorial list|render` 与 2 枚新 MCP 工具参数表。

## 4. 逐步施工步骤
1. 实现 `rust/crates/kaiwu-cli/src/editorial.rs` 及内嵌单测，接入 `main.rs`、`engine.rs`、`mcp_tools.rs`、`mcp.rs` 并更新 `tests/v37/D07/tools.rs`。
2. 更新 `packages/mcp-server/src/server.ts` 与 `index.ts`（确保不引入未声明包依赖、不破坏 `KAIWU_MCP_TOOL_NAMES` 10 项红线）。
3. 升级 `skills/kaiwu-workbench/SKILL.md`、新建 `references/editorial-poster-sop.md`、更新 `references/cli-and-rules.md`。
4. 在共享构建缓存下运行轻量自检，提交干净 commit 回报 `ctrl-kw37`。

## 5. 边界条件与严禁事项
- Rust 检查必须使用共享构建目录 `$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"; $env:CARGO_BUILD_JOBS = "4"`；
- 严禁改动 `package.json`、`rust/Cargo.toml`、`scripts/check-architecture.ts`、`scripts/mcp-tool-contract.ts`；
- 严禁修改宿主 `~/.gemini/` 或 `~/.codex/` 目录（仅维护仓内代码与 `skills/kaiwu-workbench/`）。

## 6. 轻量自检指令（≤ 60 秒）
```powershell
$env:CARGO_TARGET_DIR = "D:\orca库\.shared-target-kw37"
$env:CARGO_BUILD_JOBS = "4"
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu editorial:: -- --nocapture --test-threads=1
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu d07_cases:: -- --nocapture --test-threads=1
pnpm --filter @kaiwu/mcp-server typecheck
pnpm check:arch
```

## 7. 完工回执格式
提交干净 commit 后发 `worker_done` 给 `ctrl-kw37`，附分支名、commit SHA、`git diff --stat` 与 4 条轻量自检退出码。
