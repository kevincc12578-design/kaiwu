# L03 · 小禾静态设计复验

基点 `222b7834d688347ad0c22220d13540b0eb877374`。仓根运行以下命令，首条为实现前缺件复现，原输出 `AssertionError: missing L03 parts.json`，退出 1。第二条为交付复验，退出 0，5 项通过。

```powershell
python -X utf8 -c "from pathlib import Path; assert Path('assets/v37/character/xiaohe/parts.json').is_file(), 'missing L03 parts.json'"
python -B -X utf8 tests/v37/L03/check.py
```

- 依赖本机 Python、Pillow、Playwright 和 Edge。临时根与重开截图位于 `$env:ORCA_CHAT_SCRATCH_DIR\L03`，文件名为 master.png、poses.png、studies.png。使用离线 file 页面，无监听端口、Cargo 构建、编辑器、付费或上传。
- test_rebuild 在内存重绘并比对 SVG 字节和清单数据。test_layers 独立解析原件，核对摘要、35 层顺序、唯一标识、遮罩和父级引用。test_b04 对照 B04 保存样例，两个字段均待确认，旧值和候选均未进入图稿。
- test_reject 覆盖悬空遮罩、重复编号、错误摘要和擅自放行。test_edge_reopen 在 Edge 打开、刷新三份 SVG，逐像素比较截图，核对 12 个不同面部裁区与各自眼口显隐。复看发现左转侧发端点突出，修整后重跑并复看首排和正面。
- [设定和图稿入口](../../character-sheet.md) 可直接离线查看。显式执行 `python -B -X utf8 assets/v37/character/xiaohe/draw.py` 会重写三份图稿与清单，日常复验无需写回。无需新增公共模块。
- L2D02 仍待真实分层与绑定后重开工程，录制十二姿态及连续扫值，角色师检查露底、穿插、断裂、瞳孔、回弹和复位。静态检查不证明实机表现。未取得许可或人工签收。
