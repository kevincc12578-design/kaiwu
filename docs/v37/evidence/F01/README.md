# F01 · 仅供审阅

基点 4c8c911db88a65dd01dd43ec2a5b8808c7d7e425。E03 的 channels.paper 经 proposeChannel 后直接调用 D05 exportTypographyBoard(input,'main','pdf',access) 退出 1，报 UNSUPPORTED_FORMAT。新出口独立于旧格式列表，无新包、共享文件改动或外发。

## 入口与复验

仓根 PowerShell，已安装锁定依赖、本机 Chrome、黑体、Arial、Python PyMuPDF、Pillow、OpenCV、NumPy。未启动服务或使用端口。

```powershell
$env:TEMP=$env:TMP='D:\kw37-build\4c8c911d-F01-54a1960c\tmp'
New-Item -ItemType Directory -Force $env:TEMP
$p='apps/workbench/src/v37/studio/print'
node apps/workbench/scripts/build-print-review.mjs
pnpm --filter @kaiwu/workbench typecheck
node --import tsx tests/v37/F01/replay.mjs
$d='docs/v37/evidence/F01'
$r=(Get-Content -Raw "$d/readback.json" | ConvertFrom-Json).paper
python -B "$p/preflight.py" "$d/paper.pdf" --trim 210 297 --bleed 3 4 3 4 --dpi 127 --srgb $r.sourceIcc --output-hash $r.outputHash
```

前三条程序退出 0。打开第一条打印的 local.html 可离线将自有静态 PNG 制成审阅件。只接受已含出血且尺寸匹配的图，不读取工作台项目或代授许可。最后一条仅用于复核留存件，预检退出 2 表示已读取、禁生产，1 表示读取或绑定失败。正式验收须从批准的独立计划取得摘要与尺寸。预检器只面向本机受控生成的单页文件。

离线 Chrome 在临时根 F01-lpOzCi 中重开 C07 包，经工作台组件下载 paper.pdf，测试宿主仅提供夹具授权。另由独立入口下载三份二维码 PDF。7 项拒绝覆盖旧修订、缺授权、缺配置许可、ICC 摘要不符、最终拒绝、中途撤权和并发改稿，核对原包不变。没有写入服务、计费或重试。6 次独立读回见 [报告](readback.json)，另拒绝按原摘要换件。报告坐标为左上原点两角毫米值。

- [A4](paper.pdf) 含出血 218 × 303 mm，1090 × 1515 px，四边真实背景、裁切标记和标题经 MuPDF 重开检查。删除 BleedBox、替换内嵌源 ICC 均失败。源配置为测试时 LittleCMS 生成的 sRGB，仅供 RGB 审阅。画面白底合层，文字、渐变与矢量栅格化，字体不嵌入，业务字段仍未决。保留母稿编辑。
- [正常码](normal.pdf) 按成品 100 × 60 mm、254 dpi 裁切解码为 KW37-F01，模糊码未读出，错误码为 KW37-F02。纸样未扫码。

## 接线与缺证

从 studio/print/index.tsx 引用 PrintReview 或 exportReview({input,access,boardId,profile?,authorize})。profile 由宿主提供已授权且按摘要锁定的 sRGB 源配置。管控需在 standard/index.tsx 挂载并在 studio_standard.rs 增加仅审阅的 pdf-review 授权，绑定 PrintRequest 的工程、修订、画板、pinHash、sourceHash、iccHash 和成品摘要，实时重核权限。未接通正式服务。无需注册 Rust 模块。

独立筛查目标选 PDF/X-4。审阅件缺 XMP 版本、印厂输出意图和文件 ID。未接专业认证器、真实印厂 ICC、生产许可、实体签样、人工视觉签收。边缘有色像素不能证明安全区和全部出血内容正确。E06 可取单码 decoded 作为 Qr 观测，paper 保持 None。禁止用源 ICC 充当印厂配置、从母稿抄录安全区测量或构造已签样 Print。R04 尚无 PDF 读取端口。GD06、GD07 不放行。
