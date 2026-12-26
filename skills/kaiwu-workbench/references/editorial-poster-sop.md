# 平面海报 SOP · 从实案拆解到换料验收

前五节保留旧版三套海报的换料流程。多图层工作室从第六节开始。

## 1. 先量骨架

保留用户授权范围内的参照图和来源，登记原始宽高、裁切、主轴、主体透明边界、视线或手势锚点、前后遮挡与留白。坐标用相对画布的比例记录。原图留在获准位置，禁止将第三方整图做底图、提交到仓库或直接外发给生图服务。

调用 `kaiwu_editorial_list`，参数为 `{}`。从 `templates` 选母版，记录 `defaultAspect`、`primitives`、`defaultPrimaryAsset`、可选的 `defaultSecondaryAsset` 与 `euNodes`。L0 是画布，L1 按下表从后到前叠放，L2 是锁区里的主体图像。图层用 `data-eu-id` 追踪，面向用户显示 `displayName`。中景及其图像节点保留 `data-eu-mutable="LOCKED"`。

| L1 | 舟式美学 · ark-chronos | 故障拼贴 · kinetic-collage | 双态 KV · anime-duality |
| --- | --- | --- | --- |
| backdrop | 3:4 暗底，#07090F 至 #0D1324。网格、双环罗马盘、准星同心 | 3:4 鲜明，#FFD400 斜切 #0A0B0D。远点透视线、右半调 | 16:9 鲜明，#1E0905 至 #9C3B14 暖光晕 |
| bgTypography | CHRONOS 细描边穿过刻度 | FRACTURE 粗字与左下黑胶在雕塑后方 | チュッ 倾斜 −8°，6px 浅色描边与偏移硬投影，头发遮住部分字 |
| midSubject | 羽翼雕塑沿中央准星定位，检查翼尖和钟摆 | 石膏头像与飞鸽成组，切片错位不改变主体中心 | A 态闭眼，B 态心瞳睁眼，手、发梢、肩线配准 |
| fgAccent | #1B3BFF 贴片右上旋转 −10°，微字与飞鸟形成疏密 | 横切条、色散、磨砂音乐卡片和播放进度 | 桃心用粉色渐变、高光和弥散光，避开眼睛和手势 |
| fgTypography | 左高右低，时序与流转用竖排宋体 | SOLAR FRACTURE 跨越主体下缘，失真重构错落叠放 | CHERRY KISS 衬线主标、雕花与 Sweet Obsession 斜体手写副标 |

## 2. 原语参数字典

下表区分 MCP 直接入参和 `spec` 内部参数。只有 [字段表](cli-and-rules.md#6-v37-平面工具) 列出的字段可放进 MCP 请求。工作台调参时以实际可见控件为准。

| 原语 | 参数和检查点 |
| --- | --- |
| DepthStack | `aspect` 决定画幅，`euNodes[].layerRole` 固定五层顺序。切方图或长图后复测遮挡 |
| HalftoneMatrix | `halftoneDensity` 在 0–1 之间，0 关闭。检查密度高时卡片文字仍清晰 |
| GlitchSlice | `glitchIntensity` 在 0–1 之间，0 关闭。切片复用主体，`knobs.seed` 为正整数并固定分布 |
| AstrolabeDial | `knobs.dialOpacity` 在 0–1 之间。罗马数字、细分刻度和轨道共用圆心 |
| VerticalCalligraphy | `primaryTitle` 与 `secondaryTitle` 分列左右。优先短句，查生僻字回退和竖向字距 |
| StrokedBackdropType | `backdropDisplay` 决定后景文字，`knobs.backdropTypeScale` 范围 0.6–1.5。确认主体在字前 |
| EditorialSerifLockup | 主副标题、`tagline`、`microNote` 与内部 `copy.stampCode` 组合，检查前景重叠处对比 |
| GlassCardOverlay | `glassCard.enabled/label/title/subtitle` 决定音乐浮卡，检查透明背景、曲名与进度条 |
| LuminousStickerField | `stickerCount` 为 0–24 的整数，控制鸟群、十字或桃心。固定种子后比较位置 |
| InvertedPolarityTheme | `polarity` 可选 dark、vivid、inverted，`accentColor` 定点覆盖。反相检查 #F5F7FB 浅底与深色字 |
| DualityStateSwitch | `dualityState` 选择 sweet 或 intense，HTML 默认带控件，SVG 固定初态 |
| SubjectLockZone | 两张路径映射到 `subjectPrimaryRef` 与 `subjectSecondaryRef`。`knobs.subjectScale` 范围 0.7–1.35，检查留白和位置 |

## 3. 用 gflow 准备原创透明主体

1. 优先核对 `assets/v37/editorial/manifest.json` 里的 SHA-256 和尺寸。原生离线渲染直接读取已有主体。两张雕塑为 720×964，双态角色为 960×536。清单记录的是当次 gflow nano2 生成信息。
2. 要换主体时，确认素材来源、用途授权、出站内容、实际可用模型和额度。仅使用已授权的本机 gflow 配置。若走工作台任务，先提交 `kaiwu_image_generate` 的 `projectId/baseRev/requestId/payloadRef`，按流程审核，再用 `kaiwu_job_inspect` 核对实际状态与输出哈希。草稿或待审回执不能作为出图证据。生成来源本身无法证明商用权利。
3. 提示词只描述原创主体。雕塑可用「原创白色大理石羽翼雕像，正面中轴，侧逆光，双翼完整，单色干净背景，无字无标」。角色先生成「原创成年角色，正面半身，双手比心，甜美闭眼，暖色轮廓光，无字无标」。B 态只参考已获准的 A 态，固定镜头、画幅和人物比例，仅改变眼睛与表情。不要指定现有角色、商标或第三方插画原件。
4. 本地去背，导出直通透明度的 RGBA PNG。用深浅两种底检查羽缘、发丝、手指孔隙和溢色，核对角落透明、主体不透明。双态保留同尺寸画布及一致裁切，叠加检查肩线和手指，禁止分别自动紧裁。记录源图和去背图哈希、授权依据、模型和种子，勿记录密钥。JPG 和 WebP 可在工作室上传或拖入，浏览器本地解码，下载透明主体 PNG 供复用。

### 主体透明防膏药门禁

先用 `auditEditorialAssetAlpha` 记录输入 PNG 的透明边与 `likelyOpaqueBox`。调用 `autoMattePngDataUri`，默认灵敏度 34%、羽化 28%、去溢色开启。双态素材以 `cropPaddingRatio: 0` 保持对齐。对返回的 `dataUri` 再做 `auditEditorialAssetAlpha`，任一主体 `ok !== true` 即判失败。工业样本 industrial-hero.png 必须从实心底板变为至少 95% 透明边。若有白边或误抠，调节滑块并在深浅底复查，未通过前暂停交付。舟式工业换料同步改写印章、卡片微字、顶部参数 `coordLabel` 和底部规格 `footerCode`。

## 4. 复刻、泛化与工作台

用以下 `tools/call` 参数完成首轮。先选新目录，避免覆盖已有文件。

```json
{"name":"kaiwu_editorial_render","arguments":{"templateId":"anime-duality","aspect":"16:9","dualityState":"sweet","interactiveControls":true,"outDir":"proof/duality-a"}}
```

替换下面两张文件为已核验的同姿态素材。保留层次，同时改变文字、点缀色、画幅和初态。

```json
{"name":"kaiwu_editorial_render","arguments":{"templateId":"anime-duality","aspect":"1:1","polarity":"inverted","dualityState":"intense","primaryTitle":"MOON BLOOM","secondaryTitle":"After Midnight","backdropDisplay":"月華","tagline":"NIGHT STUDY","microNote":"LUNA\n02","accentColor":"#7B2EFF","stickerCount":6,"subjectImagePath":"subjects/moon-a.png","secondarySubjectImagePath":"subjects/moon-b.png","outDir":"proof/moon-b"}}
```

舟式母版换成器物剪影和两组短词，观察竖排是否仍平衡。拼贴母版用新雕塑、`halftoneDensity: 0.45`、`glitchIntensity: 0.3`，分别对比三种极性。各母版遍历 3:4、16:9、1:1、9:16，保留每次请求与对应的独立输出目录。

集成版工作台从控制域进入 `/?editorial=ark-chronos`、`/?editorial=kinetic-collage` 或 `/?editorial=anime-duality`。按规格复设文案与色板，调整滑块，观察锁区。保存导出并重新打开。HTML 的切换只调整当前预览，若要改变 SVG 初态须重新编译。

### 图层穿插铁律

单张信息卡片或色块必须完整放在主体前方或后方。严禁把同一张卡片拆成两半跨主体前后绘制。舟式母版默认将倾斜色块卡片整体放在翅膀后方，按原尺寸检查画廊中的 `01_ark_plate_closeup.png`，确认遮挡边缘连续，卡片没有盖到翅膀上。

工作台和单文件 HTML 工作室的「图层堆栈」均按 PS 习惯从顶到底显示。`layerOrder` 按从底到顶的绘制顺序保存，上移使整层更靠前，下移使整层更靠后。眼睛按钮切换 `hiddenLayers`，隐藏的图层仍留在列表中。`midSubject` 锁区始终可见，其他图层可以跨过它。点击「重置」恢复默认顺序并显示全部图层，保留文案、配色和主体素材。

## 5. 原图 vs 复刻 vs 换料泛化

- [ ] 三栏同尺度对照。左栏标注授权来源和关键测量，中栏核对骨架、字体、遮挡、色板，右栏列出变更参数和主体指纹。无原图时标明原图比对待验。
- [ ] 检查 `audit.ok`、`issues`、`lockedEuIds`、`primitiveCount` 与 `externalUrlCount`。如出现 `vector-fallback`，补齐内置资产再验。哈希引用需配套保存授权素材。
- [ ] 独立解析 SVG、解码内嵌图片、复算 SVG 与 HTML 的 SHA-256。断网重开 HTML，记录网络请求、控制台、按钮和双态差异。检查反相后小字、描边、切片与边缘留白。
- [ ] 在 1440×900 工作台实拍默认、调参和导出重开。分别写明工程验证、与参考图的差异、人工视觉签收人及待验项。自动审计只覆盖编译器检查，视觉结论需要实拍和人工审阅。

## 6. 单文件离线 HTML 工作室直出封装交付规范

在仓库根运行 `pnpm build:editorial-html`，默认写入 `../build/开物v3.7-平面与Live2D创作工作室.html`。可用 `--out <FILE>` 指定路径，记录文件大小与 SHA-256。只需交付这一份工作室，零后端零端口，断网双击即开。默认舟式，可在文件 URL 末尾追加 `?template=collage-yellow-vinyl` 或 `?template=live2d-cherry-kiss`。

1. 在 16 套母版中选家族。顶层在列表上方，点选可见非锁图层，拖动中心移动，四角缩放，上方圆点旋转。方向键微调像素。用检查器调整不透明度、混合与描边。主体须先解锁才能替换。工程 JSON 包含资产和可能的原始主体，请按授权保管。
2. 在风格识别页拖入 PNG、JPG 或 WebP，比较五色色板、构图和三项推荐理由。换入自己的产品，填写标题后再创造，刷新种子并复查边缘、遮挡和对比。下载基因 JSON 可供后续 MCP 调用。浏览器将大图等比缩至最长边 4096 像素且最多 800 万像素。
3. 在 Live2D 程序舞台暂停并拖时间轴，调整表情、视差和参数，用 PNG 保存当前帧。动态 HTML 自带一个播放器。WebM 由浏览器实时录制，60 Hz 是播放目标，录像帧率需独立解码确认。程序舞台不代表授权 Cubism 模型已验收。
4. 用当前原生 CLI 与 Chrome 运行 `node scripts/v37/render-editorial-gallery.mjs --out <空目录> --standalone <工作室路径> --bin <CLI路径>`。检查同级总览页、16 张单图、五个时间点、双参考去背及变体和三栏报告。工程实测和人工视觉签收分列。

## WebGL2

1. 从 Live2D 动效舞台右栏选入或拖入 See-Through、Photoshop 的 8 位 RGB 多层 PSD（Raw 或 PackBits RLE）。需要拆层时先按 [Colab CLI 与 kaiwu_live2d_decompose](cli-and-rules.md#see-through) 预检。对照原文件检查名称、可见性、顺序和识别部位。逐层调整形变类型和摆幅。损坏文件应报 INVALID_PSD 并保留原作。
2. 普通 PNG、JPEG、WebP 可直接拖入。浏览器按边缘去背并在同一网格分配肩颈、面部、发丝权重。复杂背景和非正面角色需复核边缘与摆动。已有平面海报先选角色图片层，再点「开启角色 Live2D 动效」。
3. 观察右上徽标与毫秒数。Canvas2D 降级需单独记录。CHERRY KISS 在 WebGL2 应至少有 2000 个三角面。暂停检查 0.14、2.85、5.70 秒，核对双眼、虎牙、手指和发梢。拖动文字验证叠放，改参数后点「写入轨道」保存。
4. 导出 JSON 留源，PNG 与舞台 SVG 保存当前栅格帧。动态 HTML 断网重开，验证自动播放和鼠标视差。WebM 在前台录制，captureStream(60) 仅指定采样目标，用 ffprobe 查实际帧数与时间戳。冷开目标 450 ms，超时列入 advisory。像素变化与美术签收分开记录。

## Scene Motion

### 从海报或插画开始

1. 在「16 套母版复刻」选时序流转等母版，完成文字、画幅与层位置编辑。也可从「风格识别再创造」生成变体。先保存可编辑工程，再点「转动态壁纸」。工坊把当前画面合成为 PNG，自动估算深度与发光区，默认 6 秒一圈。动画工程版本为 3.7.4。
2. 直接进入「动态插画 · 壁纸工坊」可预览满幅 CHERRY KISS。拖入 PNG、JPEG 或 WebP 单图更换主画面。拖入多层 .psd 或点「切换到多层 .psd 模式」回到图层舞台，核对拆层和角色部位，再转动态。
3. 将与原画对齐的 Banana Pro、Depth Anything 或 PS 深度 PNG 拖入「导入深度图 PNG」。确认徽标显示 external-upload。使用「深度图 Depth」检查轮廓和远近关系。损坏、纯黑或平坦图报 INVALID_DEPTH_MAP，保留上一份可用深度。仅使用已获授权素材，离线导入不调用云端。
4. 用「遮罩画笔」选择风吹 Wind、折射 Ripple、呼吸 Breath、圣光 Glow。调半径和强度，在画布按住左键涂抹，用热图确认范围，擦除越界部分。「清空当前通道」仅作用于选中通道。选「操控点」后在稳定部位放蓝色菱形固定钉，发梢等部位放珊瑚圆形摆动钉。拖动改位置，点选调水平与垂直摆幅或删除。
5. 返回视差预览，移动鼠标检查遮挡，拖动时间轴核对首尾。记录真实后端、三角面与帧耗时。Canvas2D 降级单列，不能据此签收 WebGL2。

### 四层 Eye Kit 与互动验收

1. 对获准的原创插画取同一双眼裁片。固定原图坐标、画幅、视角与比例，按层分别提示「只保留双眼眼白，补全虹膜后方的眼白，其他区域透明」「只保留完整的双侧虹膜、瞳孔与原高光，补齐被眼睑挡住的圆弧」「只保留原线条和上睫毛」「只保留下眼睑和下睫毛」。分别命名为 eye-sclera.png、eye-iris.png、eye-upper-lash.png、eye-lower-lash.png，禁止各自紧裁。CHERRY KISS 对应 403 × 157 像素。生成工作须另获素材使用授权。
2. 在素材准备阶段，从仓库根运行 `python scripts/v37/assets/restore-part-pixels.py --source eyes.png --parts eye-sclera.png eye-iris.png eye-lower-lash.png eye-upper-lash.png --out-dir restored --overlap-report restored/overlap.json --dry-run`。eyes.png 是同尺寸原画裁片。确认由后至前的顺序与配准，再去掉 --dry-run 输出副本。脚本只无损回填可见区域的原画 RGB，保留图层透明度与遮挡下补绘。检查重叠区、原位叠合和左右极限是否漏色，再登记四层哈希与统一 bounds。工坊单图导入不会自动拆眼。
3. 在 WebGL2 视差预览中，四层齐全的内置预设默认打开「眼球追随视线」。关闭指针视差和惯性可单独检查视线。播放时快速甩动鼠标再停住，对比二阶物理惯性的关闭、柔和、标准和 Q 弹，观察发梢与桃心回摆。
4. 点「开启摄像头视差」并授权，正对屏幕后点「居中校准 Center」。本地用肤色与运动估计头部位置，无音频、无上传。切换画笔、操控点或退出工坊会停止采集。出现 CAMERA_UNAVAILABLE 时检查设备、浏览器权限和安全上下文。合成视频流验证不能代替真人在实际光照下试用。
5. 打开眼球追随，点「导出质检表 PNG」。解压同一份 C++ 工程后运行 `kaiwu_motion.exe audit-sheet --project project.json --mode all --out audit.png`，逐格核对两份 1600 × 900 的 4×3 面部、视线与视差结果。记录硬件名称和 isHardwareGpu。
6. 从仓库根执行 `node scripts/v37/build-standalone-editorial-html.mjs --out ../build/Kaiwu-v3.7-Motion-P3/studio.html`，再用 `node scripts/v37/render-editorial-gallery.mjs --phase3 --motion-bin <重编后的引擎路径>` 进行离线 Chrome 复验。默认引擎位于输出目录的 native/kaiwu_motion.exe。核对报告的双眼区域哈希、外围像素一致性、急停 120 ms 差异、合成流归零、拒权红条和两端质检表。

### 交付和独立验证

- 动态 HTML 可断网重开。Wallpaper Engine ZIP 解压后保持 project.json、index.html 和 preview.png 同级。先离线重开 index.html 检查自驱动画，再按需要在 Wallpaper Engine 客户端验收。
- 无缝 WebM 需要支持 WebCodecs VP8 的浏览器。以 ffprobe 独立解码检查 6 秒、360 帧和 60 fps。
- C++ 引擎工程 ZIP 解压后保留 project.json 与全部 PNG。Phase 1 C++20 D3D11 引擎使用相对素材路径。在解压目录运行 `kaiwu_motion.exe render-frames --project project.json --out-dir frames --times 0,1.5,3,6`。核对 adapterName、isHardwareGpu 和实际 PNG。preview、render-video、wallpaper 使用同一工程，修改桌面需事先授权。
- 完整 kaiwu-mcp 的 19 项工具中，`kaiwu_scene_motion_render` 接受 action、projectPath。render-frames 加 outDir 与 times，render-video 加 outPath，gen-depth 用 imagePath 与 outPath。壁纸操作仅支持 wallpaper-dry-run。
- 执行 `pnpm build:editorial-html` 后运行 `node scripts/v37/render-editorial-gallery.mjs`。默认在上级 build/Kaiwu-v3.7-SceneMotion-P2 生成实拍与 index.html。独立构建可用 --out 指定工作室 HTML，并将同一路径传给实拍脚本的 --standalone。硬件往返、浏览器验收与人工视觉签收分别记录。

### 动态壁纸与二阶物理错题防坑红线（`SM-ERR-01 ~ SM-ERR-07`）

完整机读台账见 `docs/v37/knowledge/scene-motion-error-ledger.json`，速查手册见 `docs/v37/knowledge/SCENE_MOTION_MISTAKE_BOOK.md`。凡后续改写动效着色器、物理弹簧、眼部微表情或导入新立绘，必须前置核对以下 7 条红线：

1. **满画幅统一光场（`SM-ERR-01`）**：以满画幅完稿 + 对齐深度图 + 4 通道遮罩画笔 + 操控点 + 景深粒子为基准，禁止退回粗抠贴纯色渐变与扁平装饰字。
2. **五官绝对净区（`SM-ERR-02`）**：人脸五官区域的风/折射/呼吸遮罩必须为 `0.00`，脸部深度抚平无腮红凹坑，空气粒子在眉心焦区做 `faceClear` 避让，严禁长时间拉伸揉捏嘴唇。
3. **4 层 Eye Kit 严禁压扁眼球（`SM-ERR-03`）**：禁止用纵向缩放挤压眼睛模拟眨眼；必须采用 `sclera` GPU 裁切 + 完整 `iris` 平移 + 上下睫毛，并经 `restore-part-pixels.py` 无损回填原画像素，实测三态眼眶内互异、眼眶外漏出严格 `0/255`。
4. **深度陡崖与柔波护边（`SM-ERR-04`）**：深度视差采用 8+4 步二分 Steep Parallax + 轮廓深度平滑；折射保持柔和低频并随 `fwidth` 边界衰减；C++ 加载末尾做无回读预热保证冷热帧低延迟。
5. **双通道错相弹簧与五官零牵动（`SM-ERR-05`）**：二阶物理分离轻质发丝（先回）与较重挂件（延后回摆），采用解析半步对称注入 + `tanh` 软限幅避免硬撞顶，四档须呈 `0 / 1 / 2 / 4 拍` 梯度，C++20 与 WebGL2 跨帧率误差为 `0`，五官保护区与画布四边 `4 px` 惯性像素差严格 `0/255`。
6. **发根附着头皮零反向滑动（`SM-ERR-06`）**：头顶发根区域的网格形变、自然风与二阶惯性必须共用平滑发根附着曲线，同时对顶部深度做低通平滑并限制弱 G 通道外溢，实测快甩与上下轻晃的发根反向滑动帧必须为 `0`、顶边跨 8 行高光峰值错位 `<= 0.5 px`。
7. **60fps 实录对比 + 12 格质检表反假绿（`SM-ERR-07`）**：禁止仅靠单帧截图或单测签收动效手感；每次动效与物理优化必须用 `kaiwu_motion.exe audit-sheet`、`scripts/v37/motion/capture-spring.mjs` 与 `measure-crown.py` 走完「Before vs After 60fps 分屏/3× 局部放大实录 → 光流曲线与热力差图自审 → 坏图/坏深度/拒权负测」完整闭环。
