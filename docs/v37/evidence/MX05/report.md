# MX05 · 交互动效

基点 71778a77。保留 wave1/traces.zip、3.6 演练场、MX01 采集器和双端规则。原始 90 条重算定位 onboarding 位移 38 px、stream 位移 66.59375 px、checkout 连点末帧仍有动画且帧间隔 1799.5 ms、morph_btn 四种输入旋转不停止。checkout 的长帧原因无法从历史轨迹确定。另复现切换月付后旧价格可见、新价格透明。

`packages/compiler/src/v37-motion/studio.ts` 的 `compileMotionStudio37(source: string): string` 接收受信的原版演练场 HTML，使用已有 esbuild 输出独立单页。四张卡应用交互状态机。清单保留展开高度，引用预留摘要行，加载态转一圈后保留文字。计费周期滑块使用 4 ms 弹簧采样，按浏览器当前时间取位置和速度反向，保留 React 的最终值和原生控件激活。默认门禁仍验证原版。正式入口需管控接入此编译步骤，未修改共享注册表、App 或 GraphicStudio，旧组件单独使用时不会获得本次升级。

在独立 TEMP、TMP、CARGO_TARGET_DIR 和 CARGO_BUILD_JOBS=2 下执行，$run 为门禁打印目录。

```powershell
pnpm exec tsx tests/verify_motion_craft_gate.ts --mx05
pnpm exec tsx tests/v37/MX05/probe.ts $run
python tests/v37/MX05/recheck.py $run
pnpm exec tsx --test tests/v37/MX05/interaction.test.ts
pnpm exec tsc -p tests/v37/MX05
pnpm --filter @kaiwu/domain-motion test
```

本机输出 `D:\kw37-build\71778a77-MX05-cdba51f9\tmp\kaiwu-mx01-rNHjwK\studio37\index.html`，SHA-256 `92bf8aa9615b3eb656786637609c5c6ae02f6be571706e4f8dd73fa6adaf3889`。interrupt.json 记录键盘、拖动、Escape、触摸取消及浏览器反向曲线。48 ms 反向时相邻样本估计速度为 −3.6492 和 −3.6314 个百分点/4 ms，焦点切换、重复 Enter 单击、月付价格、减动效中断通过。独立脚本从原始邻居坐标和时间戳重算，不读取自报指标。

限 Chromium 触摸模拟与 SwiftShader，缺硬件 GPU、真机及人工视觉签收。MXT05 只覆盖交互写者、中断与回退，角色轨混合、跨标签声画和禁用角色后回退仍待后续联测。未触及权限、保存、付费或外发。

上述命令均退出 0。Chromium 156.0.8078.4 共 90/90 条、6431 帧，独立重算 90 对，四项最差位移均为 0 px，末帧活动动画均为 0。checkout、morph_btn、onboarding、stream 最慢收敛分别为 483.5、667.4、482.1、448.3 ms。TS 和 Rust 18 组一致，Rust 回放 1/1（冷编译 27.50 秒），负例 M-01、M-02 均 FAIL。状态机 5/5、领域 23/23、类型检查通过。traces.zip 可解压后作为 recheck.py 的目录参数。
