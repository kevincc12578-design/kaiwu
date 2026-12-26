# B06 素材入库与离线重开

基点 `4e3ba528fea33c5c8d10aaf950a2fb1f942beb20`。交付范围为组件和本机服务。GD04 仅覆盖原件移走后的可读性，放置尺寸、有效分辨率、渠道档案和真实细节签收仍待 C05 及联调。未上传、付费或操作真实账号。

## 定向复验

在仓根执行。依赖按锁离线安装，浏览器使用本机 Chromium 和 Playwright FFmpeg，可用 B06_CHROME 指定可执行文件。运行器将 Rust 临时副本、cargo-target、数据和录像留在 ORCA_CHAT_SCRATCH_DIR/B06 范围，编译并发 2。浏览器加载本地文件，标准输入输出连接测试进程，不监听端口。重跑记录另存到该临时根的 recording-*。

```powershell
pnpm --filter @kaiwu/workbench typecheck
python -B -X utf8 tests/v37/B06/run.py --ui
```

- [基线红灯](red.txt) 在服务文件尚不存在时用临时 main.rs 注册模块，运行不加 --ui 的命令，退出 101，冷编译至失败约 81 秒。第一次实现中 Windows 长路径下两例 persist 返回 os error 3，规范化私有服务根后通过。
- [定向结果](green.txt) 两条命令均退出 0。Rust 三例覆盖未确认不入库、非法 PNG、缺失输出、撤权、期限、修订、跨项目、重试、过时替换、同内容去重、重开、原件与索引损坏。ignored 的 bridge 是测试进程入口，--ui 单独显式调用两次。
- [断网录屏](offline.webm) 和 [采用清单](manifest.json) 来自同一次组件回放。隔离 B01 台账注入程序合成的静态 PNG，按预览、取消、新增、替换操作，再停止 Rust 进程、移走 jobs-v37、重启服务、重新打开页面并切换 A → B → A。Chromium 上下文全程离线，HTTP(S) 请求数为零。比较重开前后清单、浏览器解码的两张 320 × 180 图片和 Node 独立重算的字节数与 SHA-256。测试桥接只模拟会话和人工授权，未经过正式 App、HTTP 或 MCP，也无真实 B05 服务回执。

## 管控接线

仅需现有 B01、B05 依赖。kaiwu-cli/src/main.rs 可按临时副本方式注册，保持 asset_store、jobs 同级。

```rust
#[path = "../../../../apps/workbench/src/v37/studio/asset_tray.rs"]
mod asset_tray;
#[cfg(test)]
mod b06_cases {
    include!("../../../../tests/v37/B06/cases.rs");
}
```

1. 服务独占 `Tray::open(service_root)`，与 Ledger 同根。采用库在 adopted-v37/jobs-v37，复用 Store 的项目与内容双摘要路径、读回和原子索引。清单是服务私有的跨项目索引，禁止直接向客户端返回文件。用 `list(&Scope)` 和 `read(&Scope, &asset_id)` 限定访问。Scope 由控制面按当前会话独立解析。Origin、License 和每个 scope 条目的 Permission 必须有效，过期或授权不全时该项目清单拒绝读取。
2. 用 B01 Record.outputs 和 job.requestId 构造候选。调用 `preview(&Ledger, &Scope, &request_id, &output_id, replaces)`，返回 (Preview, PNG 字节)。控制面暂存 Preview，绑定短时票据、会话、项目和修订，只传 selection()、图像及票据。取消、换项目和过期应释放票据。仅接收 B05 范围内静态 PNG。
3. 人工确认才调用 `confirm(&Ledger, &Scope, &Preview, approval)`。回调按完整 Selection 核实人工选择并返回独立 Approval 引用，不能沿用生成许可，不能从模型或预览接收写权。相同决定重放返回原版本。替换指向当前素材 ID，保留历史原件。返回 Version.selection.asset 可纳入 Project.assets，replaces 提供更新图层引用的旧 ID。由 ctrl 在现有控制面串行处理修订、COMMIT、幂等和项目引用，未改 B01 的 RECEIVED 状态或直接写共享快照。采用库与项目快照的跨域事务仍待接线核验。
4. App 引入命名导出 `AssetTray`，传 `service: AssetTrayService` 和 `candidates: readonly Candidate[]`。服务对象在同一会话、项目和修订内保持稳定，切换账号时卸载。接口见 apps/workbench/src/components/AssetTray.tsx，图像以 image/png Blob 传输。沿用现有身份、CSRF、权限与错误脱敏。真实账号、授权样本、完整外壳、物理断电及人工视觉签收均未验。
