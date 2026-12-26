# E07 模板试做

[21 张审阅样总览](review.png) 每行依次为工业新品、品牌展陈、社交活动。列为 wide 1920×1080、square 1080×1080、story 1080×1920、feed 1080×1350、cover 1200×630、A4、A3。纸张 300 dpi、背景出血 3 mm，PNG 显示裁切后范围。三份 ZIP 使用虚构品牌、程序合成图和同一 R01 测试身份的独立快照，按单独样例打开，不能合并写入同一项目。字体只存摘要，需要本机有许可的匹配黑体。

## 接口

从 apps/workbench/src/v37/studio/templates 导入。TemplateGallery 的 onChoose(id) 由宿主提供异步载入操作，disabled 控制入口。宿主为每次新建分配空图层、空画板、空时间线的 GraphicProject，带一份已授权位图、日期字段绑定及对应 finding。调用 createTemplate(request, access, guard) 得到 C07 GraphicInput 候选。品牌参数 TemplateBrand 可替换名称、色彩、字体、边距和最小标题比例。只在新建时应用，保留旧稿。宿主负责品牌许可、项目身份、并发提交与修订，禁止从扩展读取授权。

- E03 逐板 proposeChannel。E04 用 templateVariants(input, access) 取得 VariantState，wide-date 为母字段。changeVariants 后合并 texts 到 payloads，连同 doc 和 extension.variants 更新一起保存。
- F02/L11 用 channels、roles(boardId) 查找标题、主图、日期、品牌和背景。读取 input.payloads 中的文字 source.text、位图 sha256 和 input.assets 原件，按需用 renderTypographyBoard 生成静态后备。checkTemplateLayout 检查这五层的安全区、遮挡、出血，限已解码的平面模板。

## 定向复验

基点 4c8c911d，初始动态导入 templates/index.ts 报 ERR_MODULE_NOT_FOUND。隔离 TEMP/TMP 后在仓根执行以下命令，三项退出码均为 0。

1. pnpm --filter @kaiwu/workbench typecheck
2. node --import tsx tests/v37/E07/replay.mjs
3. python tests/v37/E07/check.py <上一步打印的第二个目录>

离线 Chrome 点击三个模板，第二进程换目录重开，三套分别改日期、再封包重开并校验撤销候选。品牌替换后原包未变。七个拒绝样例覆盖越界、遮挡、许可、禁止改尺寸、覆盖已有工程、长标题无解、旧修订。Python 独立读取 3 ZIP、105 个图层摘要和 21 张 PNG。原尺寸文件在 D:\kw37-build\4c8c911d-E07-f9e2a6bd\tmp\E07-open-yMWQLP 。

组件测试使用隔离挂载及测试授权。未接全局入口或正式写入服务，无生成、扣费或外发调用。未验 F02/L11 下游、贝塞尔蒙版组合、人工视觉及印厂签收。