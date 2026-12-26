# L06 · 日衡小禾 | 离线网格与关键形

基点 718d26a8bf979998859727d13bb20f56aae9be47。本地网格、关键形修改重开和逐帧渲染通过定向复验。L2D02 和 L2D03 均保留待验，尚无 Cubism Editor 批准、官方 ArtMesh 工程或角色师签收。未连接用户文档，未生成 .cmo3 或运行包。沿用 [L01 权限边界](../../live2d-rights.md)，仅限本地交接。

## 复看

|姿态|朝画面左 −25°|正面|朝画面右 +25°|
|---|---|---|---|
|睁眼合口|![左](p00.png)|![中性](p01.png)|![右](p02.png)|
|睁眼张口|![左](p10.png)|![PSD 原姿](p11.png)|![右](p12.png)|
|闭眼合口|![左](p20.png)|![中](p21.png)|![右](p22.png)|
|闭眼张口|![左](p30.png)|![中](p31.png)|![右](p32.png)|

[逐格参数与误差](poses.json) · [连续扫值 H.264](sweep.mp4) · [L03 设定](../../character-sheet.md) · [L05 参考](../L05/board.png)

视频为 720 × 800，24 fps，145 帧，首尾中性。两眼分别扫值，叠加视线、口型、转头和躯干侧倾。帧号从 0 开始，精确输入由 [check.py](../../../../tests/v37/L06/check.py) 的 sweep(i) 给出。复看十二格和第 6、18 至 138 帧的等间隔抽样，未见明显瞳孔脱出、肩颈空洞或麦头遮口。闭眼弧线、合口下唇和发际轮廓与原画仍有差异。转头时远侧耳廓部分被侧发遮挡，待角色师核对。

## L07、L08 读取

[rig.json](../../../../assets/v37/character/xiaohe/rig.json) 使用本地格式 kaiwu.xiaohe.rig/1。按 L03 的 guide-01 和层序绑定，PSD 与分件表摘要随件。依赖 [L05 逐层索引](../L05/layers.json) 和原 PSD。[rig.py](../../../../assets/v37/character/xiaohe/rig.py) 重开核对层名、框及 RGBA 摘要，支持改动 tracks 中各键的 delta 后 save(data, path) 另存副本，Rig(path) 重开。固定拓扑和遮罩，修改关键形无需重绘或重建原 PSD。

- ranges 按最小、默认、最大排列。ParamAngleX 为 [−25,0,25] 度，ParamEyeLOpen 与 ParamEyeROpen 为 [0,1,1]，ParamMouthOpenY 为 [0,0,1]。按设定补充 ParamBodyAngleZ [−5,0,5] 度，ParamEyeBallX/Y 各 [−1,0,1] 对应 ±4、±2 板单位。L/R 以人物为准。rest 为纹理原姿，口开度 1。传入空对象得到中性合口。I11/I12 接入前须从获准的当前模型实读标识与范围，逐项校准。
- 35 个纹理网格，1139 个顶点，1464 个三角形，77 个非原姿参数键。box 为 PSD 像素框，uv 为 360 × 400 板上原位，乘 4 后减框原点得到局部纹理坐标。triangles 为零基索引。各键按 rest 到 at 的权重叠加 delta，隐层在闭合前最后 1/8 行程淡出。先局部变形，再应用头部位移和躯干剪切，颈部以上继承平移。预乘纹理逐三角形逆映射，虹膜乘同侧眼白覆盖率，牙舌乘口腔覆盖率。
- Python 可直接调用 parameters(dict) 归一到完整参数集，Rig().pose(dict) 返回每层顶点与透明度，Rig().render(dict, scale=2) 返回 RGBA 数组。CLI 传 --pose 加单个 JSON 对象参数，标准输出含 ranges、values、meshCount，校验失败退出 2。无共享模块、端口或 Cargo 接线。仅作本地映射和复验，不授予编辑器写权限。

## 仓根复验

```powershell
python -c "from pathlib import Path; assert Path('assets/v37/character/xiaohe/rig.json').is_file(), 'missing L06 editable rig'"
python -B -X utf8 assets/v37/character/xiaohe/rig.py
python -B -X utf8 tests/v37/L06/check.py
```

首条在基点退出 1，报 AssertionError: missing L06 editable rig。初版还出现 off canvas backHair、侧转 RGB 平均绝对误差 10.3905 超过 10，以及合口下唇断续。将头部随动限制为颈部平移并调整闭唇曲线，保留原阈值。后两条交付件退出 0。仅显式追加 --record 会重制本目录图片、参数和视频。生成与只读复验各 7 项通过，后者 35.421 秒。

- 正面睁眼张口按原分辨率对 PSD 合成图，预乘 RGBA 每像素最大通道差均值 0.004914，差大于 16 的像素为 0。十二姿态逐一重开 PNG 与重渲染逐像素相同，每次复位均与中性相同。缩回板尺寸并铺同一浅底，与 L05 十二格逐格 RGB 平均绝对误差 0.7454–6.1408，正面限 2，侧面限 10。参考不透明区向内收 8 像素后未发现透明度低于 128 的点。
- 648 组边界与默认值组合核对顶点边界、三角形正面积。扫值逐帧检查显隐、眼口遮罩、脸内覆盖与封闭透明孔。OpenCV 顺序解码全部视频帧，与重新渲染的原始 RGB 对比，最大单帧平均绝对误差 1.9544，限 4。FFprobe 确认 H.264 和帧数。误差阈值均为本单工程回归标准。
- 在临时副本将右上睑闭眼键下移 2 单位，重开后闭眼图变化，半开位移 1，睁眼图不变。错遮罩、眼口漏出、非法索引、缺键、翻面、出界、非法参数、重复字段均有拒绝反例。
- 本机 Python 3.13.15、Pillow 12.3.0、NumPy 2.5.5、OpenCV 5.1.0、FFmpeg 6.1.1。使用 ORCA_CHAT_SCRATCH_DIR/L06 隔离根。Pillow 分层偏移处理沿用 L05，其他版本待复测。

## 待补

获准后由绑定师在空白 Cubism 工程真实导入 L05 PSD，对照本地网格、参数表、遮罩及关键形在官方编辑器建模，保存 .cmo3，重开微调、恢复并再次导出，留版本和重开录像。L07 另验授权、文档切换及断连。L08 另验配饰回弹、动作及 .can3。角色师须在官方模型上逐帧排查穿插、断裂、露底、瞳孔边界、配饰及复位后独立签收。