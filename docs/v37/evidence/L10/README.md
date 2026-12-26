# L10 讲解舞台

基点 5b6f247edbeb8779264aefcf6e6d80cb20ce2fbd。基点执行 `node --input-type=module -e "import './apps/workbench/src/v37/character/stage.ts'"` 得 ERR_MODULE_NOT_FOUND。

仓根设置独立 TEMP、TMP 后执行以下命令。两条均退出 0，Node 命中 3 项。浏览器使用临时回环端口、合成 PCM、原创小禾和模拟 Framework，产物写入 TEMP。

```sh
node node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --jsx react-jsx --resolveJsonModule apps/workbench/src/components/CharacterStage.tsx
node --import tsx --test tests/v37/L10/check.mjs
```

[动作演示](demo.png) · [静态回退](fallback.png) · [原片微秒事件表](events.json)。双击问候及播报各触发一次，失焦暂停后继续不重发首段，拖动到 1.8 秒进入第二段，2 倍速自然结束、手动待机和切场均可停止。撤销音轨后保留字幕，撤销场景后清空讲解。拒绝、缺音轨、减少动效均保留静态内容。Chrome WEBGL_lose_context 后模拟实例归零，语音继续。resources 是三次挂载和退出时的活动 WAV 对象 URL 数。独立端口测试在 pose 覆写后从 model.update 读回 1.5、0。

管控接线用命名导出 `CharacterStage({scene, sceneId, grant, still, product, onEvent?})`，保持同一场景的不可变对象引用稳定，切换或撤回时替换或卸载。still 和 product 由宿主分别提供获准的静态角色和产品信息。scene 为已校验项目快照，StageGrant 只由可信宿主按修订和场景明确批准后传入，禁止直接从文档恢复授权。段落按同一原片时间排序，以 findingId、decisionRef、sourceId 和批准的 intent 绑定 confirmed 结论。B04 未确认建议不可使用。voice 传 L09 openLipSync 的返回值，源轨覆盖全部段落，缺失或身份不符只读字幕。visual 省略时静态，local-demo 仅本地，实模需 L04 authorize、framework、动作组名/索引和表情名称映射，宿主 UserModel 暴露当前 Core 的 coreParameters，手工校准走 lipSync.manual。

未改全局入口，正式工作台与可信审批接入待管控。未取得实模和 SDK 批准，L2D04 的人工标注、十分钟实测、P95 和闭口时延、L2D05 实模恢复与资源计数、视觉签收仍待验。
