# MX01 / MXT01

起点 992ab12。原探针 packages/verifier/src/browser-probe.ts 只取前四个候选，不能证明演练场逐项通过。旧整页正例和宽度挤压反例继续执行。未改阈值、旧作品或旧凭据。

## 离线复现

在仓根执行。依赖使用 pnpm install --offline --frozen-lockfile --ignore-scripts，退出 0。

- pnpm --filter @kaiwu/domain-motion test
- cargo test --manifest-path rust/Cargo.toml --locked --offline -p kaiwu-kernel --lib mx01

原始红灯来自 tests/v37/MX01/vectors.json 的 no controls。将等号边界样本的 sampledControls 从 1 改为 0。首次 TS 退出 1，22 passed / 1 failed，实际 [PASS,PASS,PASS,PASS]。Rust 冷编译 15.19 s，退出 1，shared_vectors 的 left "PPPP"、right "PUUU"。复现可在隔离副本仅将两个规则实现恢复为起点，保留新增测试。

修订后两条命令均退出 0。TS 23/23，Rust shared_vectors 1/1，另一个回放测试默认忽略。16 条共享输入覆盖等号、逐项越界、布尔失败、缺探针、空计时与零样本。两端各 64 项判定符合相同预期，未发现判定差异。M-01 依赖样式审计，零控件时仍可判定。M-02 至 M-04 在零控件时均为 UNKNOWN。

- pnpm --filter @kaiwu/domain-motion typecheck 与 pnpm exec tsc -p tests/v37/MX01 退出 0。
- pnpm exec tsx tests/v37/MX01/offline.ts 退出 0。核对已提交 HTML 的 18 个 EU 标识和 90 个计划项，并显式执行 Rust browser_replay 1/1，读回 16 个向量和 2 个空观测，均为合成输入。

## 管控实测入口

在仓根执行 pnpm exec tsx tests/verify_motion_craft_gate.ts。使用已安装 Chromium 或 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH、playwright-core、离线 Cargo 与既有工作区依赖，无需新模块注册。控制台打印独立临时目录。信任根和负例临时页在结束时删除。留存 planned.json、studio.json、negative.json、截图、每条轨迹、matrix.json、replay.json、rust.json 和 comparison.json。Rust 回放复用测试契约，仅替换探针与实测动效字段，比较四条规则的判定，不签发产品凭据。

每条输入重新载入演练场。rapid 首次触发后反向十次，间隔目标 35 ms，实际时间见 events。reduced 同时启用系统偏好和演练场开关。touch 为 Chromium 触摸模拟，keyboard 为目标控件按键。frames 依次为时间、帧间隔、最大邻居偏移、活动动画数、组件内焦点，时间单位 ms，位置单位 CSS px。baseline、positions 依 peers 顺序保存文档坐标与宽高。changes 记录 rAF 中首次见到文本或控件状态变化的时间，首响是 DOM 采样，不能替代逐像素审片。收敛取末次状态改变与动画停止的较晚时间。每组件取五种输入的最差计时与抖动，M-01 沿用整页 CSS 审计。缺输入、帧、邻居或响应时保留错误，组件回放无完整观测，不能通过。

## 逐项待验

下表均待管控实测，浏览器版本、GPU、帧样本量、首响、焦点、卡住、截图和实测双端差异均无证据。未作视觉签收。

| EU 后缀 | 正常 | 十次反向 | 减动效 | 触摸 | 键盘 |
|---|---|---|---|---|---|
| onboarding | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| otp | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| sdk | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| stack | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| commute | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| checkout | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| cover | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| weather | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| accordion | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| pause | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| tabs | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| explorer | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| stream | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| apikey | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| folders | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| rewrite | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| morph_btn | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
| blur_text | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN |
