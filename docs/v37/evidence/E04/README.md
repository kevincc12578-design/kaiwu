# E04 联动画板

基点 1a4ee978。首跑 `pnpm exec tsx --test tests/v37/E04/verify.ts` 报 ERR_MODULE_NOT_FOUND（graphic-engine/src/variants）。实现后同命令 4/4，`pnpm --filter @kaiwu/workbench typecheck` 退出 0。

在独立 TEMP/TMP 下执行 `pnpm exec tsx tests/v37/E04/replay.mjs`，需本机 Windows Arial、Chrome 和 Playwright 录像工具。1 次组件回放通过，见 [9.44 秒原录像](variants.webm)，FFmpeg 全片解码通过。横方竖 12.18 → 12.25，方版独改 01.01，其余改为 12.31，3.35 秒可见覆盖预览。取消、确认、撤销、重新加载后核对逐字 SVG 和裁切框。末段故意拒绝写入与模拟版本冲突，连续两次点击只提交一次。未调用生成或计费服务。

- E07 从 workbench 的 v37/studio/variants/index.ts 引入 VariantLinks，每字段一组，master、copies[].id 均为文本层 ID，每板一层，businessRefs 经 finding.target 对应 fieldId。品牌固定 id 和 version。保留源证据与未解决项。
- MX08 挂载 components/VariantBoard.tsx 的 VariantBoard，传 state（doc、links、按摘要索引的 texts 和 fonts）、renderBoard、workspace、context 和 onCommit。后者需按 base 与 baseLinks 同事务核验授权、版本并保存 candidate、links 和文本数据，成功后回传更新的 props，修订递增 1。侧文件独立于严格 GraphicProject。会话内支持撤销最近一次操作。引擎暂用相对路径，公共包导出 ./variants 由集成方处理。
- 使用 R01 合成工程、C02 场景、E01 IndexedDB 品牌库和测试宿主 localStorage。正式服务写入、跨进程重开、GD01 产品遮挡和出血综合判定、人工视觉签收待集成。
