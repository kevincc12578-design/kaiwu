# 国越技术部系统 v1.2.0 · Apple Pro 全套 UI 设计资产（14 界面 / 卡片 / 折叠组件）

> **归档位置**：开物库 `demos/guoyue-apple-pro-v120/`  
> **离线画廊**：直接双击打开 [`index.html`](./index.html)（零外链，支持瓷白/深空钛金双态切换、14 张高清图灯箱浏览、实时可点击折叠手风琴组件演示与 CSS Tokens 一键复制）  
> **前端 Token**：[`tokens.css`](./tokens.css)  
> **设计基线**：对应「国越技术部系统 `v1.2.0`」（`main@4b5a096`），采用 **Apple Industrial Pro Aesthetic**（macOS Sequoia Liquid Glass 毛玻璃、CNC 阳极氧化航空铝 3D 渲染、超椭圆圆角与呼吸感大留白）。

---

## 核心产品与红线约束（全套界面均已落实）

1. **纯内网 JWT 安全登录**：严禁无密码登录与角色头伪造，401/403 权限阻断显式可见。
2. **去金蝶强绑定（通用采购 / ERP 协同）**：物料主表导入、BOM 导出与增量变更单按通用标准 Excel/CSV 表达，保留「兼容金蝶列预设」选项但不强绑定金蝶。
3. **诚实工程态，绝不静默降级**：无 `.techmesh` 展示诚实空态（绝不放假支架）、区分 `CalculiX 2.24 真求解` 与 `解析预估`、显式标注 `WebGL2` 硬件加速态。
4. **外协物理防泄漏隔离**：免登录外协门户严禁露出 `.SLDPRT/.SLDASM/.SLDDRW` 源码及内部备注，下载 PDF 强制叠加密闭防泄漏动态水印。

---

## 全套 14 张高清 Apple Pro 视觉设计总索引

| 序号 | 文件 | 分类 | 模式 | 核心内容与设计亮点 |
| :---: | :--- | :---: | :---: | :--- |
| **01** | [`assets/01_login_and_design_tokens.jpg`](./assets/01_login_and_design_tokens.jpg) | 核心工作台 | 瓷白 + 玻璃 | CNC 航空铝 3D 硬件柔光底图 + macOS Liquid Glass 安全登录浮岛 + Apple Pro 5 色材质规范 |
| **02** | [`assets/02_files_3d_diff_pro_studio.jpg`](./assets/02_files_3d_diff_pro_studio.jpg) | 核心工作台 | 深空钛金 | 全屏沉浸 3D 审图台：CNC 铝件 A0→A1 翡翠绿/宝石红磨砂差分 + XYZ 实时剖切 Dock + Ø12.00/孔心距 63.00mm 标尺 |
| **03** | [`assets/03_bom_eco_generic_erp.jpg`](./assets/03_bom_eco_generic_erp.jpg) | 核心工作台 | 瓷白 Studio | 无竖线通透多级 BOM 清单 + 通用采购/ERP 增量 `.xlsx`（兼容金蝶预设）× ECO 两级电子签名与车间发布码 |
| **04** | [`assets/04_delivery_dfm_supplier_portal.jpg`](./assets/04_delivery_dfm_supplier_portal.jpg) | 核心工作台 | 瓷白双窗 | 内部 DFM 受理（内部备注严禁外泄 vs 对外公开回复隔离）× 免登录外协门户斜向红灰动态水印真 PDF 预览 |
| **05** | [`assets/05_sim_kb_kanban_pro.jpg`](./assets/05_sim_kb_kanban_pro.jpg) | 核心工作台 | 深空钛金 | `CalculiX 2.24 真求解` 折弯 FEA 应力云图 × 512 维离线知识避坑检索 × 4 列工程任务 Kanban（含 3D 批注防越权锁） |
| **06** | [`assets/06_sw_addin_and_executive.jpg`](./assets/06_sw_addin_and_executive.jpg) | 核心工作台 | 瓷白双窗 | SolidWorks 嵌入式毛玻璃窄栏 TaskPane 插件（L1 `<500ms` 快检、标准库只读锁）× 管理层总览与 48h 应急旁路/哈希链 |
| **07** | [`assets/07_apple_card_system_showcase.jpg`](./assets/07_apple_card_system_showcase.jpg) | 卡片与折叠 | 双态全集 | 8 类 Apple Pro 业务卡片体系（上排瓷白 4 卡：主角反差 KPI / 零件 CAS / DFM 隔离 / 车间 QR；下排暗色玻璃 4 卡：3D 批注 / CalculiX / 512D 知识 / 48h 旁路） |
| **08** | [`assets/08_collapsible_accordion_components.jpg`](./assets/08_collapsible_accordion_components.jpg) | 卡片与折叠 | 双态全集 | 5 类高定折叠与手风琴组件收起/展开全态：参数手风琴组、多级部装树折叠器、可折叠门禁校验条、48px↔280px 侧边属性栏、版本审计折叠时间线 |
| **09** | [`assets/09_bento_overview_home_dashboard.jpg`](./assets/09_bento_overview_home_dashboard.jpg) | 核心工作台 | 瓷白 Bento | 登录后默认「工作台」首屏：顶部悬浮大胶囊导航 + 4 张 Bento KPI 卡 + 2:1 部装可折叠进度轨道 & 深空钛金「下一步焦点」主角卡 |
| **10** | [`assets/10_desktop_server_client_apps.jpg`](./assets/10_desktop_server_client_apps.jpg) | 桌面与移动 | 瓷白 + 钛黑 | 原生 Windows 双端桌面程序：`国越技术部-服务端.exe`（局域网 IP 主角卡 + 健康监控 + 可折叠黑框实时日志）× `国越技术部-客户端.exe` |
| **11** | [`assets/11_command_palette_and_drawers.jpg`](./assets/11_command_palette_and_drawers.jpg) | 状态与浮层 | 暗色液态玻璃 | Spotlight 级全局命令盘（`⌘K`）× 右侧滑出真实 CAD/TechMesh 签入上传抽屉（含可折叠高级属性）× 高危吊销确认弹窗 |
| **12** | [`assets/12_version_history_and_where_used.jpg`](./assets/12_version_history_and_where_used.jpg) | 卡片与折叠 | 瓷白 Studio | 不可变版本历史折叠时间轴（无损回滚为新次版本并自动标脏 DRW）× Where-Used / Contains 可折叠双向引用关系图谱 |
| **13** | [`assets/13_honest_empty_error_and_redline_states.jpg`](./assets/13_honest_empty_error_and_redline_states.jpg) | 状态与浮层 | 2×2 双态 | 4 大诚实边界状态卡：诚实 3D 空态、409 红线门禁折叠阻断清单、403 权限显式拦截、无 `ccx` 诚实解析降级提示 |
| **14** | [`assets/14_mobile_workshop_qr_scanner.jpg`](./assets/14_mobile_workshop_qr_scanner.jpg) | 桌面与移动 | iPad / iPhone | 车间扫码追溯自适应端：iPad Pro 触控 3D + 可折叠工艺/公差/DFM/首件实测手风琴卡；iPhone 16 Pro 现行有效绿盾与旧版 A0 红屏防误加工提示 |

---

## 视觉预览速览

| 01 安全登录与规范 | 02 3D 红绿差分 Pro |
| :---: | :---: |
| ![01](./assets/01_login_and_design_tokens.jpg) | ![02](./assets/02_files_3d_diff_pro_studio.jpg) |

| 07 核心卡片体系 | 08 折叠与手风琴体系 |
| :---: | :---: |
| ![07](./assets/07_apple_card_system_showcase.jpg) | ![08](./assets/08_collapsible_accordion_components.jpg) |

| 09 Bento 工作台首屏 | 10 双端原生桌面应用 |
| :---: | :---: |
| ![09](./assets/09_bento_overview_home_dashboard.jpg) | ![10](./assets/10_desktop_server_client_apps.jpg) |
