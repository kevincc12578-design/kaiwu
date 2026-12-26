# L01 复现记录

基线 992ab12ad456adec6811ee5b4c3b31df81796a1f，Python 3.13.15。所有输入由 tests/v37/character/test_preflight.py 在隔离临时目录或内存生成。没有读写生产审批、真实角色或 SDK。

1. 在尚无 preflight.py 时运行 `python -X utf8 tests/v37/character/test_preflight.py`，退出 1，[红灯](red.txt) 为 1 项失败。子进程因缺入口退出 2，未按预期返回缺配音授权的阻断。日志隐去解释器和仓根路径。原输入为 sample() 的 fixed、local-demo 清单，台账移除 voice 授权，最初产品字段仅 productReviewRef 为 mock-product。实现后改成含状态和期限的 product 对象，保留缺配音条件。
2. 运行 `python -X utf8 tests/v37/character/preflight.py --self-test`，退出 0，[绿灯](green.txt) 为 17 项通过。缺配音反例实际子进程退出 1，报告 NEED_EVIDENCE mock-voice。另一 CLI 测试在同一目录重写审批记录，三次启动对 edit、offline-delivery 的编辑器批准、撤回、待审依次得到 0、1、1，均未授权发布。
3. 再跑单项可用 `python -X utf8 tests/v37/character/test_preflight.py CliTests.test_missing_voice_grant`。完整集合另覆盖用途与渠道错配、必需类别缺失、重复 ID 与键、时间边界和摘要替换等。

结果仅证明离线检查路径。L2D01、原创绑定和 L2D06 仍待独立补证，见[用途矩阵](../../live2d-rights.md)。
