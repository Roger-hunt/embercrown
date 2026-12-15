# 回归测试

```bash
bash tests/run.sh            # 默认运行下表九组
bash tests/run.sh scope      # 可选 scope / server / ult / client / feedback / elite / gear / boss / reports
```

需要启动服务器的测试使用隔离实例、临时数据目录和固定测试口令。默认回归使用 3947、3978、3986、3987 和 3993 端口。
浏览器测试里单人遥测上报被拦截，不会往任何服务器写数据。

| 组 | 文件 | 项数 | 守什么 |
| --- | --- | --- | --- |
| `scope` | `scope-check.js` | 2 | 客户端内联脚本与 `server.js` 语法正确；没有「先用后声明」的 `let`/`const`（TDZ）；没有局部变量遮蔽外层函数后被调用 |
| `server` | `server.test.sh` | 26 | 口令与令牌、限流（有效令牌不受限）、蜜罐不封 IP、`TRUST_PROXY` 只信任指定代理、分段请求、gzip、304、重启后令牌仍有效、随机口令不落库 |
| `ult` | `ult.test.js` | 17 | 大招在冷却中 / 资源不足时按下不会让游戏停止渲染；键盘 `4` 与手柄 `RB`、单人与联机各一遍 |
| `client` | `client.test.js` | 11 | 「超神」播报有语音且明显比普通击杀响、别人超神同样响、不削波；首领语音走 Web Audio；观众开关与登录状态刷新后保留；英文界面的口令错误提示；单人从第 1 波开始 |
| `feedback` | `combat-feedback.test.js` | 专项 | 单人和联机开场号角与旋风斩分离、弧光跟随、暴击反馈、群攻音量和静音 |
| `elite` | `elite.test.js` | 专项 | 精英生成、掉落与控制，首领预警和狂暴 |
| `gear` | `run-gear.test.js` | 专项 | 装备掉落、拾取、战斗效果、祝福叠加、换装、续关与触屏操作 |
| `boss` | `boss-enrage.test.js` | 18 场 | 实际祝福成长、计时、伤害与冷却倍率 |
| `reports` | `wave-report.test.js` | 专项 | 清波血量、目标波次、长局和断点续跑 |

## 依赖

不进 `package.json`（两仓的 `package.json` 要求逐字节一致）。按顺序查找，找不到的组**跳过**而不是失败：

| 工具 | 用于 | 怎么指定 |
| --- | --- | --- |
| `playwright-core` | `ult`、`client`、`feedback` | `EC_PLAYWRIGHT=/path/to/node_modules/playwright-core`，或 `EC_MODULE_DIRS=/path/to/node_modules` |
| Chromium | `ult`、`client`、`feedback` | `EC_CHROME=/path/to/chrome`；不设时用 `~/.cache/ms-playwright` 里已有的，或 playwright 自带的 |
| `espree`、`eslint-scope` | `scope` | 装了 eslint 的任何项目都有：`EC_MODULE_DIRS=/path/to/node_modules` |
| `curl`、`sqlite3` | `server` | 系统命令 |

`EC_ROOT` 可以让测试去测另一份代码（默认是 `tests/` 的上一级）。

## 写新测试时

- 用 `lib.js` 的 `startServer(port, env)` 起实例，它已带 `QUEUE_LOAD=99`：机器负载高时服务器会让联机排队，测试里要关掉。
- `openGame()` 默认**不做真实绘制**（软件渲染每秒只有约 2 帧），游戏逻辑照常逐帧运行；要截图或量渲染开销传 `{ render: true }`。
- 等待用 `gameWait(page, 秒)`（按游戏时钟）或 `frames(page, n)`，别用固定的 `sleep` 等逻辑。
- 新版本多了登录加载页：进主菜单一律走 `enter(page)`，刷新页面后也要再调一次。
- 页面暴露了 `window.__arena`（`game` / `net` / `player` / `spawnEnemy` 等）和 `window.__arenaCtl`，测试靠它们读状态。
- `tools/profile.js` 不是测试：`node tests/tools/profile.js - sp 6` 输出绘制调用数、场景网格统计和 CPU 热点，改渲染前后各跑一次做对比。

只覆盖单人段和 `server.js`。eccf 的 `P2PHost` 与 Cloudflare Worker 不在覆盖范围内。

`elite` 组验证第 14/15/20/25 波精英门槛、减伤、控制免疫、必掉药水、史莱姆分裂以及首领狂暴预警和暂停计时。

## 自动实玩探针

```bash
node tests/tools/autoplay.js --class mage --seconds 300
node tests/tools/autoplay.js --class knight --wave 15 --seconds 180 --out /tmp/knight-w15.json
node tests/tools/autoplay.js --class ranger --seconds 300 --seed 2 --out /tmp/ranger.json
```

脚本在独立端口 3988 和临时数据目录中启动真实游戏客户端，自动选敌、走位、普攻、释放技能和大招、选祝福并跳过清波等待。死亡、时限或 Ctrl+C 后输出 JSON，包括逐波耗时/承伤/残血、精英生成与击杀、首领击杀与狂暴时刻、祝福选择和浏览器错误。每 15 秒打印进度。全部遥测请求在浏览器内拦截，不写本地常驻服务的数据库。

`--class` 支持 `knight/ranger/mage`；`--wave` 默认 1，指定高波次时角色仍为无祝福的新角色，不能直接与正常成长到该波次的真人比较。`--seed` 固定随机流，帧时序仍会影响结果。自动策略只是基础机器人，未模拟触屏操作；默认跳过真实绘制，不能测帧率。建议同参数跑多个 seed，用于发现卡波、崩溃和极端数值，再保留少量人工体验验证。

自动策略已加入飞弹轨迹、地面危险区、柱子和边界的候选走位评估；高风险时优先移动并按冷却使用位移。`--until 50` 指定目标通关波次（默认 50），死亡或 `--seconds` 墙钟时限会提前结束。多个职业可用不同 `--port` / `--out` 同时运行。报告 `waves[].seconds` 使用游戏内时间，遥测 `dur/ttk` 使用墙钟时间，并行无头运行时两者不可混用。

2026-11-20，种子 1、预测躲避策略、正常角色成长的 1–50 波探针：骑士与游侠完成 50 波，法师在第 20 波死亡；三组均无浏览器错误、无狂暴触发。仅为单种子机器人结果，不作职业平衡结论。该次汇总与明细在 `/tmp/wow-autoplay-dodge-1-50/`，临时目录可能被系统清理。

法师策略 `mage-kite-v3`：近身冰环、保留法力、危险时闪现、侧移风筝、低血量寻药；生命上限不足 230 或血量低于一半时提高防御祝福优先级。2026-11-20，种子 1/2 两次从第 1 波成长均通过第 50 波，剩余 150/606 血，各击杀 93 只精英；种子 2 在第 45 波黑骑狂暴后约 5 秒完成击杀。原始报告 `/tmp/wow-mage-v3/seed1.json` 与 `seed2.json`。策略和祝福选择同时改变，不能将提升单独归因于走位。

## 首领专项（直接补成长，跳过普通波）

```bash
# 中期18场：三职业 × 第15/20/25波 × 正常/直接狂暴
node tests/tools/boss-probe.js --matrix mid --out /tmp/wow-boss-mid
# 全矩阵72场，增加后期首领和第二个战斗种子
node tests/tools/boss-probe.js --matrix all --out /tmp/wow-boss-all
# 单场
node tests/tools/boss-probe.js --class mage --wave 25 --scenario enraged --loadout mage-seed1
# 短回归：包含18个场景的成长属性、冻结、预警和倍率断言
bash tests/run.sh boss
```

`tests/fixtures/boss-loadouts.json` 固化匿名祝福选择顺序，按目标波前的 `wave - 1` 次选择顺序调用真实祝福函数，验证条件和预算；不复用最终第50波满配。满血、正常初始资源、冷却就绪开战。只有预生成普通小怪和中立小鸡被关闭，巫妖召唤技能保留。测试专用绑定由 Playwright 改写测试响应注入，不修改线上页面。

策略由 `tests/tools/autoplay-policy.js` 与完整波次脚本共用。每场记录实际属性、正常/狂暴倒计时、事件时间轴、出招状态和召唤数量，结束后写 JSON、CSV、Markdown。`observedDamage` 是采样净掉血，可能被采样间回血抵消，不能当作精确伤害来源统计。游戏秒数与墙钟时间分列；死亡、限时、脚本错误分别报告。测试不等同于含普通波压力和残血入场的真实首领波。

2026-11-21 规则更新：首领统一90游戏秒狂暴，狂暴时本体伤害一次性乘1.2。首领专项保留本波小怪队列（仅去除已直接生成的首领，避免重复），断言验证20%伤害不叠加；旧无小怪报告保留为历史记录。完整波次脚本支持 `--until death --seconds 86400`，每15秒更新同名 `.live.json` 进度，最终报告标注死亡/墙钟超时/中断。

## 批量采样与校准模型

见 [采样与校准流程](../docs/AUTOPLAY-CALIBRATION.md)。`bash scripts/run-autoplay-calibration.sh` 执行三职业各5局50波、整局留出校准、参数扫描和浏览器实跑验证；所有候选参数仅注入测试响应，不修改生产游戏。`python3 tests/calibration_model.test.py` 验证模型的数据分组和样本保护。


## Timeline 观测界面

```bash
python3 scripts/sync-timeline-animation.py --check
node tests/timeline-ui.test.js
node tests/timeline-status.test.js
node tests/hero-clearance.test.js
node tests/equipment.test.js
node tests/explosive-volley.test.js
node tests/volley-input.test.js
```

UI回归使用临时3996端口和隔离数据库，覆盖游戏原生12技能、读条时间、自动轮播/手动开关、日志来源区分和去重、职业筛选/滚动跟随、320–1440px布局、减少动态偏好与WebGL降级。不改生产游戏或正在采样的进程。完整说明见 [Timeline](../docs/TIMELINE.md)。

装备外观回归使用 3997 隔离端口，覆盖 Lab 保存、刷新与进入战斗、取消试穿、分职业存储、三档画质、弓弦重新绑定、远端角色隔离和损坏存档回退。

角色穿模回归使用3992隔离端口，分别检查游戏程序化模型和 GLB 参考模型。在普攻、引导、蓄力、待机、跑动、跑动普攻六种状态下各采样 61 次，用实际网格三角形检查游侠拉弦手臂与脸部、法杖与帽子是否相交，覆盖原装和星霜法杖与帽子的四种组合。

颜色与结论专项：

```bash
node tests/model-color.test.js
node tests/timeline-evidence.test.js
node scripts/report-autoplay-conclusions.js
```

颜色测试在3993隔离端口运行真实WebGL，直接对照像素原色，覆盖游戏旧线性输出、sRGB输出、高曝光、重复调用、共享材质隔离、材质克隆与5种实际GLB资产。结论测试不需要浏览器，确保未完成复测不会被写成通过、W50死亡不算通关、通关时间中位数排除死亡、跨种子不计算时钟差。

## 触屏摇杆回归

默认只执行输入和界面断言。如需保存调试截图，运行 `EC_JOYSTICK_SCREENSHOTS=1 node tests/joystick-input.test.js`。截图按职业和视口宽度保存在 `/tmp/` 下。部分环境在手指按住期间截图可能超时。

多人手柄大招遵循游戏提示：按住 RB 瞄准，松开释放；大招回归会分别断言按住时进入瞄准及松开后服务端启动冷却。
`node tests/joystick-input.test.js` 使用3991隔离端口，通过 Chromium 原生多指触控事件验证844×390横屏、390×844强制横屏和2560×1440缩放界面：摇杆边界、固定位置、角色实际移动、双指移动与转视角、越界拖动、取消、暂停恢复，以及游侠/法师大招拖动期间不误走。大招专项同时检查落指附近的摇杆边界、其他操作按钮临时隐藏与禁用、松手释放、拖回起点取消、触摸取消及暂停后的按钮与移动摇杆恢复。

## 正常时钟成对扩样与顺序回归（2026-12-01）

执行器为 scripts/run-autoplay-followup.js。复用2026-11-21冻结源码和两组骑士、法师种子1报告，分别补原参数与降伤5%的种子2–5，共16局新增样本。两组按顺序运行，并发2，每局目标50波、7200秒墙钟保护。

扩样结束后自动生成独立报告，再顺序运行语法、动画同步、成对报告证据、既有证据、校准模型、爆裂齐射、大招输入、触屏摇杆、穿模、颜色、后台、实验室UI、完整六组回归与差异空白检查。所有浏览器实例及数据库沿用测试隔离方式。跳过或失败会单独记录，不计为全通过。

进度与原始阶段日志位于 data/autoplay-followup-20261201/，总状态为 workflow.json；最终执行记录写入 docs/FOLLOWUP-20261201.md，扩样报告为 docs/AUTOPLAY-PAIRED-20261201.md。执行器检测到已有队列时拒绝重复启动。

报告脚本为 node scripts/report-realtime-paired.js，可用 --source 与 --output 指定独立批次；逐波对照同时保存在批次目录的 paired-summary.json。node tests/realtime-paired.test.js 验证死亡波、共同清波边界、承伤、祝福检查点、错误样本、源码与参数一致性和未完成阶段。
