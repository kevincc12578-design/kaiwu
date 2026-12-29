# 整页作品与 20 个可复用组件

在仓库根目录完成构建并启动工作台后，打开[整页作品](http://127.0.0.1:4360/?library=works)或[作品组件](http://127.0.0.1:4360/?library=components)。端口有变化时按照启动回执替换链接的地址。点击整页封面进入原作，卡片上的组件数量打开对应组件组。选择「查看原作」回到整页。

## 按来源选组件

### Mo CRM · 液态玻璃工作台

[查看原作](http://127.0.0.1:4360/?projectId=mo-crm-dashboard) · [查看本组组件](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard) · 检索词 `mo-crm-dashboard`

| 组件预览 | 组件编号 | React 导出 | 数据与回调 |
| --- | --- | --- | --- |
| [营收趋势](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-revenue-trend) | `@kaiwu/mo-revenue-trend` | `MoRevenueTrend` | `points`、`goal` → `onPointChange` |
| [销售指标](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-metric-grid) | `@kaiwu/mo-metric-grid` | `MoMetricGrid` | `metrics` → `onMetricChange` |
| [客户日程](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-agenda) | `@kaiwu/mo-agenda` | `MoAgenda` | `events` → `onDoneChange` |
| [业绩目标](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-target-bars) | `@kaiwu/mo-target-bars` | `MoTargetBars` | `monthly`、`weekly` → `onSelectPeriod` |
| [商机漏斗](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-pipeline) | `@kaiwu/mo-pipeline` | `MoPipeline` | `stages` → `onStageChange` |
| [销售排行](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-seller-ranking) | `@kaiwu/mo-seller-ranking` | `MoSellerRanking` | `sellers` → `onSellerChange` |
| [商机表单](http://127.0.0.1:4360/?library=components&work=mo-crm-dashboard&componentId=mo-deal-editor) | `@kaiwu/mo-deal-editor` | `MoDealEditor` | `initialDeal`、`stages` → `onSave`、`onCancel` |

### 雕塑金融驾驶舱

[查看原作](http://127.0.0.1:4360/?projectId=financial-strength-dashboard) · [查看本组组件](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard) · 检索词 `financial-strength-dashboard`

| 组件预览 | 组件编号 | React 导出 | 数据与回调 |
| --- | --- | --- | --- |
| [层叠卡包](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-card-stack) | `@kaiwu/sculpt-card-stack` | `SculptCardStack` | `cards`、`selectedId` → `onCardChange` |
| [信用刻度盘](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-score-dial) | `@kaiwu/sculpt-score-dial` | `SculptScoreDial` | `score`、`reference` → `onReferenceChange` |
| [信用因素](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-factor-grid) | `@kaiwu/sculpt-factor-grid` | `SculptFactorGrid` | `factors` → `onFactorChange` |
| [分数走势](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-score-growth) | `@kaiwu/sculpt-score-growth` | `SculptScoreGrowth` | `data` → `onMonthChange` |
| [资产负债](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-balance) | `@kaiwu/sculpt-balance` | `SculptBalance` | `assets`、`debt` → `onPrivacyChange`、`onInspect` |
| [方案比较](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-offers) | `@kaiwu/sculpt-offers` | `SculptOffers` | `offers` → `onOfferChange` |
| [额度使用](http://127.0.0.1:4360/?library=components&work=financial-strength-dashboard&componentId=sculpt-utilization) | `@kaiwu/sculpt-utilization` | `SculptUtilization` | `used`、`limit` → `onAmountChange` |

### 毛玻璃导航工作室

[查看原作](http://127.0.0.1:4360/?projectId=glassmorphic-studio-menu) · [查看本组组件](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu) · 检索词 `glassmorphic-studio-menu`

| 组件预览 | 组件编号 | React 导出 | 数据与回调 |
| --- | --- | --- | --- |
| [磨砂侧栏](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-glass-nav) | `@kaiwu/studio-glass-nav` | `StudioGlassNav` | `items`、`activeId` → `onNavigate`、`onPreferences` |
| [工作区切换](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-space-switcher) | `@kaiwu/studio-space-switcher` | `StudioSpaceSwitcher` | `spaces` → `onSpaceChange` |
| [工作室搜索](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-command-search) | `@kaiwu/studio-command-search` | `StudioCommandSearch` | `entries` → `onPick` |
| [项目画廊](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-project-grid) | `@kaiwu/studio-project-grid` | `StudioProjectGrid` | `projects` → `onProjectChange` |
| [协作动态](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-activity-feed) | `@kaiwu/studio-activity-feed` | `StudioActivityFeed` | `events` → `onReadChange` |
| [工作室概览](http://127.0.0.1:4360/?library=components&work=glassmorphic-studio-menu&componentId=studio-metric-strip) | `@kaiwu/studio-metric-strip` | `StudioMetricStrip` | `items` → `onMeasureChange` |

## MCP 调用

用 `kaiwu_registry_search` 传入 `{"query":"mo-crm-dashboard"}`，在 `components` 中读取完整组件编号、`sourceWorkId`、`controls` 与 `dependencies`。用 `works[].componentIds` 核对原作与组件的对应关系。组件位于主注册表，EU 基线和 16 个封闭装配原型保持原有边界。将组件装进 React 页面时直接使用导出函数。编写 EU 装配单时仍使用已登记原型。

调用 `kaiwu_artifact_export`，示例把营收目标改为 620,000 并保留原作表面。

```json
{
  "componentId": "@kaiwu/mo-revenue-trend",
  "target": "single-file-html",
  "paramOverrides": { "goal": 620000, "finish": "原作", "showStems": true }
}
```

- 要 React 源码时把 `target` 改为 `react-source`。组件入口 `components/index.ts` 保留控件默认值，宿主显式传入的 props 优先。将 `files` 按原目录一起写出，保留 `shared/`、样式和随组件交付的媒体。使用工作台时可在「源码与导出」中下载组件源码 ZIP。
- `paramOverrides` 只接受已登记的数值、选项、布尔值与文字标题 `title`。数组、事件函数和业务存储交给 React 宿主。原作的 `projectId` 仅用于回读、预览和下载完整 HTML，不能用它代替 `componentId`。
- 原作是保留交互的独立文件。拆分组件各自接受数据，独立预览里的记录仅用于试用。接入真实项目时替换示例数据，按需绑定事件和权限。只要传入空数组就显示空态。商机表单未绑定 `onSave` 时仅提供预览。

## React 接入

以下命令在 Windows 的仓库根目录运行，输出目录选用新的宿主文件夹。

```powershell
.\cpp\bin\kaiwu.exe add mo-revenue-trend --out .\build\revenue-widget
```

宿主使用 React 19、React DOM 和 `lucide-react`。把导出目录放在宿主组件旁，在宿主中引入样式和组件。下面两笔读数仅用于说明输入格式，金额以货币单位传入。

```tsx
import './revenue-widget/styles/kaiwu-tokens.css';
import { MoRevenueTrend } from './revenue-widget/components/index.js';

export function RevenuePanel() {
  return (
    <MoRevenueTrend
      euId="sales-quarter"
      title="本季回款"
      currency="CNY"
      points={[{ label: '10/01', value: 162400 }, { label: '12/18', value: 482400 }]}
      goal={620000}
      onPointChange={point => console.log(point.label, point.value)}
    />
  );
}
```

在开物仓库内可直接从 `@kaiwu/registry` 导入组件与对应的 `Props` 类型。每个实例使用不同的 `euId`。传入 `embedded` 可让宿主负责外层间距和表面，`lowGpu` 与 `reducedMotion` 控制降级。工作室图片采用内嵌 WebP、JPEG 或 PNG。

## 维护与验证

原作登记见 `packages/registry/src/whole-works.ts`，组件清单见 `packages/registry/src/work-components.ts`。原件经授权更新后，核对摘要与封面。使用 `node scripts/v37/sync-work-media.mjs --check` 核对工作室媒体，`pnpm exec tsx scripts/export-cpp-catalog.ts --check` 核对原生目录。启动工作台后执行 `node scripts/v37/verify-work-components.mjs`，会在隔离上下文中实测组件、下载与组合运行。
