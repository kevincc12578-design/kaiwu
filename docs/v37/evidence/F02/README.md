# F02 · 本机断网重开

基点 ed29eb29f36cffd9137ecfc89a7037eabc53d3a1。原入口缺失（accessSync 检查 outputs/index.tsx 返回 ENOENT），旧 reflowPoster 要求 date 等固定 ID。现从 apps/workbench/src/v37/motion/outputs/index.tsx 导入。

- ctrl 挂载 `<MotionOutputs input={input} access={access} font={font} authorize={authorize}/>`。使用 E07 的 GraphicInput、C07 的 GraphicAccess 和此会话已安装且获准的 TextFont。函数 `await output({input,access,font}, format, authorize, boardId?)` 返回 blob、sha256、sourceHash、name。默认 poster → story，motion → wide，hero → cover，screen → wide。
- `authorize({identity,sourceHash,timelineHash,boardId,format,sha256,blob}) => boolean | Promise<boolean>` 仅 true 放行。受信服务须比对当前修订、许可、撤回状态、工程包及时间线摘要和此次交付字节。sourceHash 是 packGraphic 的 SHA-256，timelineHash 是 timeline 的 canonicalJson 摘要。重开前 `await verifyOutput(blob, trustedSha256)`，摘要来自可信交付记录。裸 HTML 不自行授予审批。
- MX09 用 `const f = await prepareFrames({input,access,font}, 'wide')`，按 f.timeline.fps 和 f.samples.length 取 f.frame(i) 的独立 canvas，f.samples[i][0] 为整数微秒，f.frame(null) 取静帧。E07 无轨时用 4 秒 30 fps 的图像平移，固定文字和品牌。已存单时间线仅接本板图片的 MX08 可检查平移，其他轨道拒绝。旧工程沿用再导出的 reflowPoster 和其 frame(i)（含字幕与强调），不自动改写为 E07。
- 定向复验 `pnpm --filter @kaiwu/workbench exec tsc --noEmit --pretty false` 和 `node --import tsx tests/v37/F02/replay.mjs` 均退出 0。TEMP/TMP 设在下述独立根的 tmp。测试使用 E07 工业模板、合成图和本机测试字体，测试回调只核验摘要，未接正式审批。四次双击各仅一次授权，无项目写入或外发计费。
- 实物在 `D:\kw37-build\ed29eb29-F02-a2e7bb6d\tmp\F02-open-eCiWsr\`，文件为 poster.png、motion.html、hero.html、screen.html。四份静帧与三个网页各第 0、15、119 帧断网换进程读回一致，375 px 无横向溢出。results.json 保存文件和 canvas PNG data URL 摘要。8 个拒绝项覆盖权限、旧修订、断联、锁层、最终拒绝、授权期间改源、帧越界、替换文件。
- 系统减动效和双核信号为 Chrome 模拟。正式工作台接线、真实低配机、异机和人工签收待验。音视频封装与逐帧独立解码归 MX09。
