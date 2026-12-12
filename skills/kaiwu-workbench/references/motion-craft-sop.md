# 开物 v3.6 Motion Craft 微交互工程 SOP

本 SOP 定义开物 v3.6 面向 AI Agent 与设计工程师的微交互手感红线、物理弹簧内核调用规范与 `motion` 域（`M-01 ~ M-04`）真机证伪标准。

## 1. 四条手感红线（`M-01 ~ M-04` 机判门禁）

| 规则 | 机判阈值 | 禁止反模式 | 正确工程写法 |
| --- | --- | --- | --- |
| `M-01` 合成层洁净度 | `layout_thrash = 0`, `transition_all = 0` | `transition: all 200ms`, 动画化 `width/height/top/left/margin/padding` | 仅过渡 `transform`、`opacity`、`filter`、`clip-path`、`color`、`background-color`、`border-color`、`stroke-dashoffset`；高度折叠用 `grid-template-rows: 0fr -> 1fr` 或 FLIP |
| `M-02` 交互帧预算与邻居零抖动 | `p95_frame_ms <= 34`, `neighbor_jitter_px <= 1` | 按钮从 `Copy` 切 `Copied` 导致宽度抖动挤偏邻居 | 使用同槽 `display: grid` + `gridArea: 1 / 1` 固定锚槽或 `minWidth` 占位，状态文本原地交叉消融 |
| `M-03` 快速连点可中断性 | `interruptible = true`, `stuck_animations = 0` | 触发新状态时 `cancel()` 硬归零或锁死按钮 | 用 `playInterruptibleFlipFromRects` 读取在途视觉矩形续接，用 `useSpringValue` 保留瞬时速度平滑折返 |
| `M-04` 响应灵敏度与减动效收敛 | `first_response_ms <= 100`, `settle_ms <= 850`, `reduced_settled = true` | 延迟超过 100ms 才反馈、常规按钮过渡超 1s、忽略 `prefers-reduced-motion` | 首次点击 `< 100ms` 产生可见态变，微交互 150–450ms 收敛，同时尊重 `@media (prefers-reduced-motion: reduce)` 与 `data-reduced-motion="true"` |

## 2. 物理弹簧与可中断 FLIP 内核

- **闭式弹簧求解器（`@kaiwu/layout-engine`）**：
  - `SPRING_PRESETS`：`snappy`（`460/34`，高频按钮/Tab/胶囊）、`tactile`（`360/28`，卡片/抽屉/表单）、`smooth`（`260/28`，面板展开）、`bouncy`（`340/20`，拟物夹/微件反馈）、`gentle`（`200/26`，叙事背景）。
  - `generateSpringLinearEasing(preset)`：离线采样生成原生 CSS `linear(...)` 真弹簧曲线与真实收敛毫秒时长，零 JS 逐帧开销。
  - `stepSpring` / `createSpringDriver` / `useSpringValue`：连续拖动（Scrubbing）与数值滚轮的速度继承物理求解器。
  - `playInterruptibleFlipFromRects(container, firstRects, { spring, counterScaleSelector })`：先采集在途实时矩形再取消旧动画，并对 `[data-flip-counter-scale]` 子元素施加逆向 `scale(1/sx, 1/sy)` 防止文字与图标拉扁。

## 3. 18 枚 Motion Craft 复合微交互原语（优先复用）

- **通用原子层（2 枚）**：`@kaiwu/morph-action-button`（原地多态形变按钮）、`@kaiwu/blur-text-morph`（零跳行模糊消融文本替换）。
- **业务高频复合层（16 枚）**：
  - 引导与核验：`@kaiwu/onboarding-checklist`、`@kaiwu/otp-morph-input`、`@kaiwu/secret-key-mask-row`
  - 开发者与文档流：`@kaiwu/sdk-code-switcher`、`@kaiwu/ai-stream-citations`、`@kaiwu/inline-rewrite-draft`
  - 列表、文件与浏览器工作区：`@kaiwu/inline-stack-confirm`、`@kaiwu/tab-group-bar`、`@kaiwu/breadcrumb-file-explorer`、`@kaiwu/frosted-folder-archive`、`@kaiwu/cover-drop-importer`
  - 计费、出行、气候与帮助：`@kaiwu/commute-route-switcher`、`@kaiwu/holographic-checkout-card`、`@kaiwu/weather-curve-scrubber`、`@kaiwu/fluid-accordion`、`@kaiwu/subscription-pause-picker`
