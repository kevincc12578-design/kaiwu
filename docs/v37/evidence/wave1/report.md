# 首波联调 · In-Progress

被测提交 cfed5c417ca8ed0686cea3db2c1941910fee4db1。工作树干净，隔离数据和信任根，临时端口。基线 824 文件树、五项原始材料和两项锁摘要与 BASELINE.json 一致。新增的知识库成员和锁条目在 7a84aeb。首波超过 5 分钟目标，保留全部测量。

## 构建与入口

- `cargo build --locked --offline --manifest-path rust/Cargo.toml -p kaiwu-cli --bin kaiwu` 和 `pnpm --filter @kaiwu/workbench build` 退出 0。scratch 下 cargo-target/debug/kaiwu.exe 的 SHA-256 为 eb7949a35b6f6a3a3a326ef55e966323291baf0aa59f81ff673da4b2fefff6f2。apps/workbench/dist/index.html 为 5042f4706540b0599fbd3e06cc3a79150f8514f9f5da0ddb885489640ad9a832。
- `pnpm check:arch` 退出 1，旧清单只列 8 个 crate。cc06a34 增列 kaiwu-knowledge，保留精确成员比较，定向复跑退出 0。
- `node scripts/v37/contracts/verify.mjs` 在接线时退出 0，双端 7 个重开摘要、66 个拒绝结果一致。R01 和工作台类型检查退出 0。K01 的三组原题及幂等、重开、复发在离线测试覆盖，尚未串接真实项目事务。

## V09 代表路径

工作台以 workbench --control-port 0 --preview-port 0 启动。Chrome 159.0.8154.58，PID 45896，端口 53611/53612。选择 v34-defined-aurora → 实机证伪 → 导出 → React 19 源码、单文件 HTML。验证及两次导出各返回 200，两个 witnessVerifiedOffline 均为 true。22 个源码文件外加 1 个锁文件，逐项复核 ZIP 清单、字节数及 SHA-256。下载的 HTML 内容与响应相同。页面错误记录为空。这不赋予发布许可。

- 下载 ZIP 的 SHA-256 为 0e1a01e33eefb1410228f2a42d2b8ae1ab12aba0e7d4194fedf600e4250fd5d4，HTML 为 523a08883d5971e58722bed034e42019d18c83b764d8b910c08d3b05facf79c2。仓外解包，`pnpm install --offline --frozen-lockfile --ignore-scripts` 和 `pnpm run build` 均退出 0。离线重开及刷新均读到 Build the AI Frontier，无页面错误。独立组件路径 `node --import tsx tests/v37/A05/rebuild.mjs <临时目录>` 退出 0，浏览器在完成截图后关闭超时，管控终止了该次启动的无头浏览器。
- 同批脚本还检查 v34-nothing-dot，缩放 iframe 内的定位器点击未打开对话框，合并脚本退出 1。独立键盘 Enter 打开后退出 0。一次复试导航超时。Chromium 156.0.8078.4，PID 54508，端口 54910，按 iframe 实际缩放换算坐标后以鼠标点击 Diagnostics 成功，Tab、Tab、Shift+Tab、Escape 后焦点恢复至 nd-diag-trigger，aria-expanded=false，独立 ShiftLeft 按下和释放均为受信事件，[事件记录](focus.json)，退出 0。仍需 A08 原计划 21 套原生回放和双轨重开。

## MXT01 未通过

`pnpm exec tsx tests/verify_motion_craft_gate.ts` 退出 1。Chromium 156.0.8078.4，SwiftShader 软件渲染。18 个组件各跑正常、连点、减动效、触摸和键盘。90 项均有响应和焦点，双端 18 组判定相同。onboarding 和 stream 邻居位移分别为 38 和 66.59375 px。checkout 快速输入及 morph_btn 的四种非减动效输入有未收敛动画，未通过 M-03、M-04。MX05 需按原阈值定向复验。保留 [原始轨迹](traces.zip)、[逐项指标](matrix.json) 和 [双端对照](comparison.json)。缺独立硬件 GPU 结果。
