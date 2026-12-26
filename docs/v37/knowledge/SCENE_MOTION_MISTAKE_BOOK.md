# 开物 v3.7 · 动态壁纸、物理与 HeadRig 颅面实证错题本（`SM-ERR-01 ~ SM-ERR-11`）

> **定位**：记录开物 v3.7 从 V5 到 Phase 5A（含 4 轮 60fps 物理视频优化、头顶发根修复与 Phase 5A 流程/几何返工）全部真机踩坑、量化根因与双端防退化硬门禁。  
> **机读台账**：[scene-motion-error-ledger.json](scene-motion-error-ledger.json)（与哈希锁定的仓根《开物v3.7_知识与错题本_种子库.json》正交隔离，零破坏历史基线）。

---

## 一屏错题总览矩阵

| 编号 | 踩坑现象（用户/实机发现） | 真实根因 | 双端通解修复（Commit） | 永久防退化红线（对应规则） |
| :--- | :--- | :--- | :--- | :--- |
| **SM-ERR-01** | 抠图贴渐变 + 扁平 SVG 字显得廉价割裂 | 走错 2D 贴纸拼装路线，缺统一光场 | 满画幅完稿 + Banana Pro 深度图（对齐 `0.9884`）+ 4 通道遮罩 + 操控点 + 景深粒子（`46f629c`） | 满画幅统一光场、C++20/WebGL2 协议同源（`SM-RULE-01`） |
| **SM-ERR-02** | 面部特写现眉心白痘、嘴唇拉糊、脸颊凹坑 | 粒子 Additive 过眉心；呼吸 B 通道渗入嘴唇 `163/255`；腮红深度误判凹坑 | 五官区 `Wind/Ripple/Breath` 清零 `0.00`、脸部深度抚平、去 `closeLips()`、粒子眉心 `faceClear`（`d5ee82e`） | 五官保护区零遮罩渗漏、12 格面部特写零脏点（`SM-RULE-02`） |
| **SM-ERR-03** | 眨眼纵向压扁成翻白眼扁眼，眼珠不能追随 | `warped` 纵向缩放挤压整片眼区；单贴片无法在眼眶内平移虹膜 | 删除 `warped`；落地 **NB3 4 层 Eye Kit**（`sclera` 裁切 + 完整 `iris` + 上下睫毛）+ 无损回填 `restore-part-pixels.py`（`47aa798` / `750f813`） | 严禁压扁眼球；三态眼眶内互异、眼眶外漏出严格 **`0/255`**（`SM-RULE-03`） |
| **SM-ERR-04** | 玻璃心锯齿边、前景悬崖视差拉丝、冷帧 `17.6ms` | `ripple=0.0055` 过强无边衰；单步视差精度低；加载无 GPU 预热 | `ripple→0.0012` + `fwidth` 柔化；8+4 步二分 Steep Parallax；加载末无回读 Flush（`fb4cbee`） | 热帧 `<= 2.0ms`、前景轮廓零锯齿、无缝循环 **`0.000/255`**（`SM-RULE-04`） |
| **SM-ERR-05** | 急停回摆仅 `1.70px` 难察觉、27 帧撞硬顶且扯歪眼角嘴角 `235/255` | 单通道小增益硬截断 + 四摆动钉单分量无五官/边缘隔离 | **双通道错相解析半步弹簧 + `tanh` 软限幅**（发丝先回、玻璃心延后）+ 五官及 4px 边带零惯性隔离（`f939a41`） | 四档 **`0/1/2/4 拍`**（标准档 `~9px/867ms`）、双端 34,560 组误差 **`0`**、五官/四边 **`0/255`**（`SM-RULE-05`） |
| **SM-ERR-06** | 快甩时头顶发根相对头部反向滑动，高光带切出 `8.69px` 断层 | 头顶发根惯性盖过头部视差 + 顶边过渡过窄 + 顶部深度未低通与弱 G 外溢 | 网格/自然风/二阶惯性共用平滑头顶发根附着曲线 + 顶部深度低通 + 限制弱 G 外溢（未改原图与求解器，`c911d73`） | 横甩与上下轻晃反向帧 **`0`**、顶边跨 8 行错位 **`<= 0.5px`**（实测 `0.25px`）（`SM-RULE-06`） |
| **SM-ERR-07** | 单帧截图与单测全绿却漏掉动态手感与时序瑕疵 | 缺少 60fps 固定编排视频对比、光流曲线与双端放大接触表 | 固化 `kaiwu_motion.exe audit-sheet`、MCP `audit-sheet`、`capture-spring.mjs`、`measure-crown.py` 与独立 `d07_cases`（`750f813` / `c911d73`） | 凡动效迭代必走 **12 格质检表 + 60fps 分屏/放大实录对比 + 负测反假绿** 闭环（`SM-RULE-07`） |
| **SM-ERR-08** | 只看缩略图和全绿数字草率签收，漏掉仰头拉长、锯齿刘海与底边黑角 | `pitchChinStretchRatio=1.638` 未入阻断 `gates`；验收未出 2× 脸部高倍特写图 | 全指标入闸 `rig-qa-metrics.mjs` + 强制输出 2× 高倍特写 `qa-closeup-2x.png`（`b05bd94`） | 严禁缩略图签收；`pitchChinStretchRatio`、`upChinRatio`、`bodyRollBottomGapPx` 全入硬闸（`SM-RULE-08`） |
| **SM-ERR-09** | 仰头拉成鞋拔子/锥子马脸、歪头切出底边黑角、侧转露粉红月牙肉边 | 仰头眼嘴移 `-76px` 下颌钉死仅移 `-9.7px`；`body` 随头再旋 `22°`；脸外硬推 `28px` 粉红 `headBackRim` | 双端同源重构仰俯协同抬升 + `body` 与头 `roll` 解耦锁底边 + 废除粉红月牙外边（`b05bd94`） | `0.72 <= pitchChinStretchRatio <= 1.18`、`upChinRatio <= 1.06`、歪头底边黑角 **`0 px`**（`SM-RULE-09`） |
| **SM-ERR-10** | 程序刘海成楼梯瓦片锯齿且未盖眉；厚涂展示图偷用旧 6 片贴塑料线嘴 | `abs(i)*13` 错落矩形带拼刘海且垂长过短；画廊绕过 NB3 复用缺眼/口/侧发旧裁片 | 重写光滑发冠 + 垂落覆眉曲线刘海使透刘海生效；柔和厚涂融合且禁止旧 6 片冒充真 NB3（`b05bd94`） | `bangsOverlapBrowRatio > 0.15`、额头零阶梯锯齿、真立绘必用真 16 层拆件验收（`SM-RULE-10`） |
| **SM-ERR-11** | 假色块 stub 掩盖 NB3 脚本与 MCP 的 4 颗真机必炸地雷 | 死盯精确层数、`p2∥p3` 并发抢 Playwright Profile 锁、MCP 缺 `--project`/断点缓存超时全毁、不出工程文件 | 默认串行 + `.nb3-cache` 断点续跑 `--resume/--stage` + 弹性层数语义归类 + 直出 `headrig-project.json` + MCP 全参透传（`b05bd94`） | 少层/碎层弹性通过、中断可 `--resume` 续跑、拆完直出合法可渲染工程、MCP 严守 `19/10/10`（`SM-RULE-11`） |

---

## 复发排查速查命令

```powershell
# 1. C++20 引擎编译、12 项负测与 300ms 12 格高清质检表
powershell -ExecutionPolicy Bypass -File native/kaiwu-motion-engine/scripts/build.ps1
native/kaiwu-motion-engine/bin/engine_tests.exe
native/kaiwu-motion-engine/bin/kaiwu_motion.exe audit-sheet --project assets/v37/editorial/scene-motion/cherry-kiss-project.json --mode all --out audit.png

# 2. 60fps 实录物理回摆 + 头顶发根反向滑动专项量化复测
node scripts/v37/motion/capture-spring.mjs <scratch_dir> standard standard
python scripts/v37/motion/measure-crown.py --help

# 3. 架构、边界、Vitest 145 项与原生 MCP 19/10/10 守卫
pnpm check:arch; node scripts/v37/boundaries/check.mjs; pnpm exec vitest run tests/v37/EDITORIAL/
```

## 12 · SM-ERR-12 《月海鲸梦》单图 UV 扭曲拉扯

即使划出 11 组控制区，耳坠、脸颊、发丝与远景依然共用同一张合成贴图。耳坠转走时没有藏在下面的脸颊可供取样，发束变形时发环内的海面亮点和瀑布也跟着移动。

[P7A 总契约 §1.2](../../specs/changes/kw37-gflow-layered-pipeline-p7a/SPEC_00_MASTER_CONTRACT.md) 记录了历史对照。耳坠扫 61 角度时，单图脸颊变化 2345/2500，分层补底后为 0/2500。发束摆动 360 帧时，三个发环背景区从 77/77、342/342、480/480 降至 0/77、0/342、0/480，背景 102,528 像素全程静止。P7A 仍需用新原画独立实测。

**SM-RULE-12 动静分层补底铁律**。先分离背景、静体、左右发束和耳坠，配准回原画，检查发环内洞是否真透明。只在遮挡区膨胀羽化范围内补底并复测。仍有破洞或残影分数超过 0.18 时标记 `NEEDS_INPAINT`，摆幅最多 25%。随后绑定独立贴图和网格，发根与耳钉单向继承静体。隔离扫描扣除基准帧和当前帧的真实遮挡，剩余脸颊与孔洞背景必须有有效样本且变化为零，单图 UV 对照必须检出拉扯。
