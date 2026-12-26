# MX06 空间镜头与遮罩

从 `apps/workbench/src/v37/motion/spatial/index.tsx` 导入 `bindSpatial` 和 `SpatialStage`。调用 `bindSpatial(snapshot, rig, payloads)`，其中 snapshot 为 MX03 经 reopen 授权的快照，rig 选择同画板 spatial 镜头、path 平面和引导线，payloads 按 payloadRef 提供 D04 原始 JSON。将结果传给 `<SpatialStage scene={scene} index={index} still={still} label="日出"/>`。用 TimelineEditor.onFrame 的第二参数更新 index。工程、裁切或绑定变更时重新绑定并复核静帧，逐帧复用 scene 和 still。服务独立下发 CheckedStill 的 sourceHash、PNG sha256 与 png 字节，禁止从待验工程自签。摘要按 canonicalJson({snapshot,rig}) 计算。缺证或不匹配时不显示旧帧。

- 镜头轨 camera.x/y 为画板中心偏移，camera.yaw/pitch 为度，camera.distance/focal/focus 为画板单位，camera.aperture 控制按层离焦。平面 depth 向观察者为正，同深度按图层顺序。支持 x、y、scale、rotation、opacity。path.progress 按引导轮廓弧长 0–1 定位平面中心，mask.<轮廓ID>.x/y 平移局部遮罩。示例见 tests/v37/MX06/fixture.mjs 和 mount.tsx。
- 基点 1a4ee978，首测 ERR_MODULE_NOT_FOUND 缺 bind.ts。复测 `node --import tsx --test tests/v37/MX06/spatial.test.mts` 3/3，`node node_modules/typescript/bin/tsc -p tests/v37/MX06` 和 `node --import tsx tests/v37/MX06/browser.mjs` 均退出 0。设置独立 TEMP/TMP，完整 Chrome 路径可用 PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH 指定。浏览器输出目录含 source.json、静帧及重开截图。
- record.json 为浏览器单次测量。二实例只获得一个 WebGL2 上下文。离屏和切标签时跳帧未增加绘制，恢复各绘两层一次。第 30 帧重开解码一致。系统减动效、禁用上下文及 WEBGL_lose_context 后截图逐像素等于测试静帧，篡改 PNG 拒绝显示。耗时为扩展调用至丢失事件后首个动画帧检查可见性的间隔。
- 此组件只读，不发起写入、计费或发布。样例为矢量平面透视与分层景深。全局入口、服务持久化绑定和正式核准静帧由集成方接线。未测物理拔卡、其他渲染器共存、完整跨尺寸海报及角色流程，未做人工视觉签收。
