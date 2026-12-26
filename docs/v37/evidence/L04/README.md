# L04 现有模型的网页预览

基点 a09d427e445d70dd860467033d638f8d1d97ce20。浏览器生命周期和回退通过定向检查。L2D01 真实加载、L2D05 完整合验仍待实测。没有收到可核验的 SDK、匹配 Core、模型或运行授权。未引入第三方运行资源。

## 复验

在仓根使用锁定依赖和本机 Python Playwright Chromium。独立临时根为 ORCA_CHAT_SCRATCH_DIR/L04 的随机子目录。浏览器请求在进程内截获，无监听端口，无 Cargo 构建。

~~~powershell
pnpm install --offline --frozen-lockfile --ignore-scripts
pnpm exec tsc --strict --noUncheckedIndexedAccess --target es2022 --module esnext --moduleResolution bundler --skipLibCheck --noEmit packages/live2d-runtime/src/loader.ts
python -X utf8 tests/v37/L04/run.py
ffprobe -v error -count_frames -show_entries stream=width,height,codec_name,nb_read_frames -show_entries format=duration docs/v37/evidence/L04/offline.webm
~~~

- 初次类型检查退出 2。浏览器首轮退出 1，丢失上下文时绘制帧抢先报通用错误，见 [红灯](red.txt)。已按绘制时的 WebGL 状态分类。
- 最终以上各命令退出 0。Chromium 156.0.8078.4 共 23 个检查点，含拒绝、过期、版本不符、摘要变化、缺图集、改名动作、过时读取、撤权、减少动效、重复退出、上下文丢失和更换画布重开。[记录](results.json) 含合成输入摘要、状态和时间。模拟用户模型创建及释放各 16 次，最终无活动实例或存活的测试纹理。
- [录像](offline.webm) 为 VP9，800×420，126 帧，5.04 秒。[静态回退](fallback.png) 保留字幕与产品信息。真实浏览器使用 SwiftShader 解码后上传测试 PNG，通过 WEBGL_lose_context 触发丢失。框架、批准、角色、动作和表情均为测试替身，色块仅表示绘制调用，切换断言只查调用顺序。无真实角色视觉签收、GPU 长时内存或实机兼容性结论。

## ctrl 接线

1. 注册 packages/live2d-runtime/src/loader.ts 的 openPreview(host: PreviewHost)，同时提供 web.ts 的 WebFramework 类型。无新增 npm 依赖。App 在已隔离的预览页提供独占 HTML canvas、独立获准的静态 HTMLElement 和状态 HTMLElement，字幕和产品信息放在画布之外。B06 仅可经授权读回静态 PNG，不能提供模型文件。切换项目、卸载或退出时调用 dispose()，上下文丢失后换新 canvas 再开。
2. authorize(signal) 由可信控制面按会话、项目修订、渠道、用途和时效独立复核 L01，拒绝返回 null。成功交付 PreviewGrant，package 直接对应 L02 成功值，entry 是包根相对入口，sdk 和 core 为批准的精确配对，expiresAt 为毫秒时间戳，revoked 在撤权时中止。read(file, signal) 只按本次预检和审批绑定的文件身份返回 ArrayBuffer，响应取消。严禁直接信任包内授权或将路径拼成任意 URL。加载器再次校验原始 SHA-256。
3. 拿到许可后由宿主初始化和释放共享 Framework，注入实际构建版本、Core 版本读取函数、CubismUserModel 子类工厂、投影矩阵工厂及动作释放函数。子类公开 web.ts 所需的模型、管理器、物理和姿态访问器，按获准版本适配渲染器及动作管理器签名。参考 [C5 加载流程](https://docs.live2d.com/en/cubism-sdk-manual/model-web/)。此处为本地适配接口，尚未绑定或编译验证厂商版本。
4. ready 在首帧调用完成后给出版本、文件记录和可选名称，失败或取消返回 null。用 active 判定当前状态，motion('组名/0') 与 expression('名称') 只选清单内动作和表情。宿主勿把首帧回执当成真实像素验收。加载器不启动音频。

取得许可后由集成方以同一入口在目标浏览器回放获准包、缺图集副本及改名动作副本，留存实际 Core、SDK、模型版本与摘要、真实纹理和切换录像、退出计数。L2D05 的热点、后台切换、音轨互斥及缺音轨仍需和 L09、L10、L11 联验。生产审批和 App 入口由 ctrl 负责。
