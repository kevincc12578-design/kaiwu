# 动态工坊 · 再次生成

在离线工作室选择「动态插画 · 壁纸工坊」。氛围壁纸处理整张画的景深和局部运动，HeadRig 2.5D 用同一套几何与物理参数驱动不同角色。切换模式前可导出 C++ 工程 ZIP 保存修改。

## 生成和交接

通过既有 kaiwu-mcp 工具 `kaiwu_scene_motion_render` 传入以下 action。生成用未占用的本地绝对路径 outDir，首次可设 dryRun 检查参数，实际生成时移除 dryRun。默认回归显式指定 provider 为 `offline-local`。仅当用户同意上传相应参考图且允许调用时使用 `gflow-nano-pro`。离线提示词走程序化生成，不能据此宣称完成 AI 拆件。

1. `auto-generate` 传 imagePath 或 prompt，mode 设 auto。设 runAudit 为 true 可联跑原生质检。保留 manifest.json、project.json 与同目录 PNG。打开「氛围壁纸」导入带内嵌素材的 JSON，或导入含 project.json 和素材的 ZIP。直接导入单图使用浏览器启发式遮罩，检查五官和发根后再用画笔修正。风景可跳过眼部拆件。
2. `headrig-generate` 从 imagePath、prompt、preset 三选一，可加 seed、hair。打开「活头模 2.5D」导入 headrig-project.json。试转头、左右 Wink、口型及歪头急停，再按「再次生成随机新角色」。记录种子和工程，导出独立 HTML 后断网重开。摄像头仅本地处理，授权后用 Center 校准，离开时关闭。
3. `headrig-audit` 传 projectPath 和 outPath（PNG）。把同一工程的原生输出与工坊「导出 12 格质检表 PNG」并排核对。禁止引用外链贴图。

## 陌生图盲测

从仓库根执行，先构建本机原生引擎和单文件工作室。保留 Wave 0 原图及哈希，禁止修图、预选人工坐标或替换为 CHERRY KISS。

```powershell
pnpm build:editorial-html
node scripts/v37/render-editorial-gallery.mjs --phase4
node scripts/v37/motion/capture-headrig.mjs
```

默认目录为 ../build/Kaiwu-v3.7-Generative-P4。检查 editorial-gallery-report.json 与 headrig-video/capture-headrig-report.json。人像和神社风景都要导入 JSON、重开 ZIP、独立解码两端 1600×900 表。人像 faceProtectionMax8 和遮罩顶行必须为零。另查发根反向帧、双耳遮挡、眼眶和口腔边界、耳坠回摆，顶行静态检查无法证明动态结果。随机换角应保持骨骼动作一致。两条 H.264 视频每条 8 秒、60 fps、独立解码 480 帧全异。

外网请求、页面及控制台错误、横向溢出均须为零。损坏图应报 INVALID_IMAGE，原生引擎拒绝外链应报 KM_ERR_EXTERNAL_URL，禁用 WebGL2 应显示「Canvas2D 降级」，拒绝相机应显示 CAMERA_UNAVAILABLE。拒权测试不证明真机校准可用，工程检查与人工目审分开记录。