# VERIFY 平面文件核验

在 4c8c911db88a65dd01dd43ec2a5b8808c7d7e425 隔离副本注册，初次 cargo check 报 E0583 缺 studio_verify。工作树未改公共文件。管控合入模块后应用 `git apply tests/v37/VERIFY/register.patch`，包含 CLI 模块、受保护分流、C08 与标准入口、base64.workspace 和 quick-xml 0.42.0 及锁。补丁正向和已接线副本反向检查均通过。部署 kaiwu-readback 与 kaiwu 在同一目录。

`VerificationPanel({api,projectId,baseRev,boardId?})` 默认 poster，标准工程传当前画板。选取本机导出文件，受保护 POST /api/v1/studio/projects/{id}/commands 传 `{projectId,graphicVerify:{baseRev,boardId,format,content}}`。format 为 png、jpg 或 svg，content 是不带前缀的 Base64，原文件最多 1,500,000 字节以适配现有 2 MiB 请求上限。CLI `studio_verify::handle(&Service,Actor,&str,&Value) -> v37::Result<Value>`。仅核对本次字节，交付前应重新选择最终件。

## 权限

现有新建策略未含 VERIFY，默认 DENIED。管控需独立为获准工作台配置 Action::Verify。只读复核当前 R03 授权、修订、pin 和 epoch。没有 HTTP 授权、签收或写回入口。返回的编号供核对，禁止照抄回授。以下 digest 为 kaiwu_project::digest，独立构造示例见 tests/v37/VERIFY/run.mjs 的 fixture（仅限自产测试数据）。

- Access.decisions 独立固定 outputRef，即 digest(["VERIFY-output/1", projectId, revision, pinHash, epoch, boardId, mime]) 拼接原始输出 SHA-256。每个位置仅一份。替换返回 RECHECK_REQUIRED。
- GD05 对每层另核 decisions 中的 digest(["VERIFY-plate/1", identity, pinHash, epoch, boardId, layerId, payloadRef, 字图 PNG SHA-256])。标签相同但字图无授权仍未知。未做 OCR。
- 精确 E06 plan.decision_id() 放 decisions，独立核实并归档的 observations.evidence_id(plan) 放 evidence。绑定读取器摘要与来源摘要、测量实现摘要。缺任一项不报通过。MEASURED 仅表示规则已执行，需逐项读 checks。

## 定向复验

D:\kw37-build\4c8c911d-VERIFY-51a4c251 下 src 为注册副本，cargo-target 独占，TEMP/TMP 为 tmp，CARGO_BUILD_JOBS=2。冷构建 122 秒。下列命令退出 0，依赖使用离线冻结安装。脚本自建数据、信任根和临时端口，使用本机 Chrome、simhei.ttf 与 Python Pillow。

```powershell
cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-verifier --bin kaiwu-readback -p kaiwu-cli --bin kaiwu
cargo test --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu studio_verify::tests
pnpm --filter @kaiwu/workbench typecheck
pnpm --filter @kaiwu/workbench build
node tests/v37/VERIFY/run.mjs
```

Rust 1 项，Chrome 8 组，实物和完整回复在上述根的 tmp\VERIFY-xnoDc3，见 [逐项结果](results.json)。两种工程真实导出三格式、退出、换目录重开。独立脚本用已知样本、R04 和数值重算期望，离线构造隔离策略。SVG 正例 GD04、GD05 通过，按画板 DPI 检查每输出像素至少一个原始像素，限基础平铺层和内嵌 PNG。改一个标签字触发 FIELD_MISMATCH，替换字图保留标签时像素摘要变化并要求重审。还核对缺计划、缺证据、伪造、跨项目、旧修订、混入生成动作、重复读回和 state 字节不变。PNG/JPG 实读成功但未授予输出基准，八项未知。GD01–03、06–08 缺完整测量，未签收、未验真实外部授权或计费。
