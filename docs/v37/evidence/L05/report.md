# L05 · 日衡小禾分层原件

基点 c7e8584afb02a48e24edd530fc7cafeac577c79e。L2D02 离线拆件已复验，Cubism 导入及角色师签收待补。沿用 [L03 来源与许可边界](../../character-sheet.md)，仅供本地交接。

[分层 PSD](../../../../assets/v37/character/xiaohe/xiaohe.psd) 为正面睁眼张口，1440 × 1600、RGB8、透明底。SHA-256 为 be572a983d1479e428f09f2b0acd431228388b1f90a4f81a96b82aaa7325c8ae。按 [parts.json](../../../../assets/v37/character/xiaohe/parts.json) 从底向上取同名 35 层，pivot 乘 4，左右以本人为准。[重开索引](layers.json) 记录左上原点的像素框 [左,上,右,下) 及框内 RGBA 摘要。为保证通道长度为偶数，部分图层右边多留一列透明像素。仅衣身、双袖和领带到达下裁口。

- [补画路径](../../../../tests/v37/L05/raster.js) 在原组内向上延伸颈根、衣身与两侧发根，向内扩展袖片。保留连续脸底、耳根、后发、眼白和口腔。两枚虹膜恢复完整圆形，各自剪贴到正下方同侧眼白。牙舌保留独立原形。导入后逐眼确认剪贴关系，绑定时按表以 cavity 遮罩牙舌。
- [揭层图](reveal.png) 从左到右为脸耳与颈、后发与侧发、领下与肩缝。[十二格](board.png) 按原设定四行三列，使用补画后的静态 SVG 组，未使用模型变形。[逐格结果](checks.json) 以 720 × 800 对照原姿态，原不透明像素未出现透明缺口。首版侧发根向外延伸，左右转头各有 1079、1047 个像素的任一通道差值超过 16。收窄后每排左中右各 4、3、20 个，差异范围在发根和肩线附近。缩图复看未见明显断缝。
- 重开逐层比对名称、框和完整像素，检查揭层内部取样点，再按眼白剪贴独立累积预乘颜色与透明度。与 PSD 合成图相比，通道差值超过 16 的像素为 0。Pillow 12.3.0 的分层解析使用局部缓冲，加载使用整文件，校验器给分层瓦片偏移加回该区段起点。FFmpeg 独立读取合成图所得 RGBA SHA-256 与 Pillow 相同，为 cc30335445dd3764d999a0fb638bd8bcd4b43f7e9978108d1206bb6903d2497c。

## 仓根复验

首条在基点退出 1，报 AssertionError: missing L05 PSD。后两条在交付件退出 0。四项覆盖重开及字节重建、补画覆盖与合成、十二格显隐与差异、偏移和截断反例。

```powershell
python -c "from pathlib import Path; assert Path('assets/v37/character/xiaohe/xiaohe.psd').is_file(), 'missing L05 PSD'"
python -B -X utf8 tests/v37/L05/check.py
ffmpeg -v error -i assets/v37/character/xiaohe/xiaohe.psd -f hash -hash sha256 -pix_fmt rgba -
```

本机 Pillow 12.3.0、NumPy 2.5.5、Playwright 1.64.1 和 Edge 159.0.4402.55。使用离线页面，临时文件位于 $env:ORCA_CHAT_SCRATCH_DIR/L05，无监听端口或 Cargo 编译。字节复验依赖相同光栅化环境。仅显式追加 --build 会覆盖 PSD。无需公共模块接线。

未获 Editor 使用批准，未打开用户工程，无导入截图。待授权后由绑定师在空白 Cubism 工程导入上述 PSD，对照索引逐层切换，尤其检查虹膜、唇口、颈领和肩缝，重开后保存版本与截图。L06/L08 仍需实测十二姿态、连续扫值、瞳孔边界、回弹及复位，由角色师逐帧签收。发布权限保持关闭。
