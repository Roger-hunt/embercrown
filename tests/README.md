# 回归测试

```bash
bash tests/run.sh                 # 默认运行十三组
bash tests/run.sh scope           # 只运行静态检查
bash tests/run.sh pve party gear  # 副本流程、阵容和装备
bash tests/run.sh p1 p2 blessings # 联动存档、仓库、三周目、套装与祝福
bash tests/run.sh progress joystick clearance  # P0 补充专项，单独运行
```

需要启动服务器的测试使用隔离实例、临时数据目录和固定测试口令。默认回归使用 3947、3952、3958、3967、3976、3978、3986、3987 和 3993 端口。
浏览器测试里单人遥测上报被拦截，不会往任何服务器写数据。

| 组 | 文件 | 项数 | 守什么 |
| --- | --- | --- | --- |
| `scope` | `scope-check.js` | 2 | 客户端内联脚本与 `server.js` 语法正确；没有「先用后声明」的 `let`/`const`（TDZ）；没有局部变量遮蔽外层函数后被调用 |
| `server` | `server.test.sh` | 26 | 口令与令牌、限流（有效令牌不受限）、蜜罐不封 IP、`TRUST_PROXY` 只信任指定代理、分段请求、gzip、304、重启后令牌仍有效、随机口令不落库 |
| `ult` | `ult.test.js` | 17 | 大招在冷却中 / 资源不足时按下不会让游戏停止渲染；键盘 `4` 与手柄 `RB`、单人与联机各一遍 |
| `client` | `client.test.js` | 11 | 「超神」播报有语音且明显比普通击杀响、别人超神同样响、不削波；首领语音走 Web Audio；观众开关与登录状态刷新后保留；英文界面的口令错误提示；单人从第 1 波开始 |
| `feedback` | `combat-feedback.test.js` | 专项 | 单人和联机开场号角与旋风斩分离、弧光跟随、暴击反馈、群攻音量和静音 |
| `cycles` | `cycles.test.js` | 专项 | 周目首领触发、位置和朝向判定、键鼠与摇杆输入、二连招、减伤、暂停与转场 |
| `elite` | `elite.test.js` | 专项 | 精英生成、掉落与控制，首领预警和狂暴 |
| `ranged` | `ranged.test.js` | 专项 | 锁定、拦截、打断、掩体、无敌、散射和无尽小怪成长 |
| `node tests/explosive-volley.test.js` | `explosive-volley.test.js` | 专项 | 端口 3991，移动蓄力、翻滚取消、五箭方向、延时爆炸与联机读条。与触摸专项串行运行 |
| `props` | `arena-props.test.js` | 专项 | 端口 3942，三档画质新怪、火药桶群杀、清波自爆和场地词条输入 |
| `gear` | `run-gear.test.js` | 专项 | 装备归属、换装、套装手动分解、无尽第 38 波重复装备与续关、触屏撤销和粉尘合成 |
| `wardrobe` | `wardrobe.test.js` | 专项 | 端口 3975，收藏、试穿、清理、传说首通、续关与房间外观同步 |
| `blessings` | `blessings.test.js` | 专项 | 端口 3974，开场三选一、旧档迁移、装备加算、顺劈与旋风斩、清波、游侠侧箭与回血 |
| `boss` | `boss-enrage.test.js` | 18 场 | 开场祝福属性、计时、伤害与冷却倍率 |
| `reports` | `wave-report.test.js` | 专项 | 清波血量、目标波次、长局和断点续跑 |
| `pve` | `ruins.test.js` | 专项 | 英文配音解码、片尾时长与跳过、遗迹手册预览和返回、城门重复奖励与重复结算、入口跳转、暂停与重试、复生、索命影、支线、首领头衔与阶段、伊温行礼、披风黄字、结局回看与无尽存档隔离 |
| `party` | `ruins-party.test.js` | 两种阵容 | 骑士随机输出队友、刷新与重试保留阵容、嘲讽、医者治疗、群盾和印记 |
| `p2` | `campaign.test.js`、`sets.test.js`、`forge.test.js` | 专项 | 端口 3973，脚本清波与结算，三轮解锁、续关、套装、清理、碎片结算、粉尘合成与撤销、强化、写入中断恢复、无尽等级成长和独立品质 |
| `p1` | `progression.test.js` | 专项 | 跨模式仓库、奖励原子恢复、旧档迁移、职业配装、四档解锁、移动端横屏和 PvP 属性隔离 |

### P0 补充专项

这些专项使用 Playwright 和 Chromium，按需运行。手柄由标准按键和轴输入模拟，触屏使用 Chromium 多点触摸事件。真机手感仍需实测。完整复查 P0 时可在仓库根目录串行运行以下命令，检查汇总中是否有跳过或失败。

```bash
bash tests/run.sh scope gear pve party progress p1 p2 wardrobe joystick clearance
node tests/equipment.test.js
python3 scripts/sync-timeline-animation.py --check
```

| 组 | 文件 | 端口 | 验收范围 |
| --- | --- | --- | --- |
| progress | gear-progress.test.js | 3979 | View 开包、双栏、长列表、过滤、穿脱、返回时按住技能键，三职业依次验证第 10、20、30 波战败、清波刷新、祝福续关与低波不覆盖最高记录 |
| joystick | joystick-input.test.js | 3991 | 游侠和法师在三种尺寸的多指操作、开关背包、从暂停返回、横竖屏切换和手柄切回触屏 |
| clearance | hero-clearance.test.js | 3992 | 8 × 8 组法帽和法杖，六种动作各 61 帧，游侠和骑士的混搭挂点 |

## 依赖

不进 `package.json`（两仓的 `package.json` 要求逐字节一致）。按顺序查找，找不到的组**跳过**而不是失败：

| 工具 | 用于 | 怎么指定 |
| --- | --- | --- |
| `playwright-core` | `ult`、`client`、`feedback`、`elite`、`gear`、`boss`、`pve`、`party` | `EC_PLAYWRIGHT=/path/to/node_modules/playwright-core`，或 `EC_MODULE_DIRS=/path/to/node_modules` |
| Chromium | `ult`、`client`、`feedback`、`elite`、`gear`、`boss`、`pve`、`party` | `EC_CHROME=/path/to/chrome`；不设时用 `~/.cache/ms-playwright` 里已有的，或 playwright 自带的 |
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

覆盖单人无尽、眠月遗迹与 Node 联机等路径。eccf 的 `P2PHost` 与 Cloudflare Worker 不在覆盖范围内。

`elite` 组验证第 14/15/20/25 波精英门槛、减伤、控制免疫、必掉药水、史莱姆分裂以及首领狂暴预警和暂停计时。无尽第 38、98 波各生成 1 万次真实出怪队列，分别检查装备、含趣味白装的宝箱与多件掉落频率。

## 眠月遗迹

`pve` 使用端口 3958，通过脚本调整位置、伤害及计时边界验证流程。`party` 使用端口 3967，控制随机结果覆盖两种骑士阵容，刷新时故意改变预览结果，检查续关仍保留原队友。

另跑 `node tests/tools/ruins-play.js` 可用端口 3964 做三职业加速试玩。每步推进 50 毫秒，只移动与自动普攻，选择第一项祝福并跳过支线。检查每行输出的 `state` 是否为 `ruinsFilm`，仅凭退出码无法判定通关。样本见[副本交接](../handover.md)。真人操作与画面验收见[副本设计](../docs/PVE-ELVEN-RUINS.md#首轮验收清单)。

## 自动实玩探针

```bash
node tests/tools/autoplay.js --class mage --seconds 300
node tests/tools/autoplay.js --class knight --wave 15 --seconds 180 --out /tmp/knight-w15.json
node tests/tools/autoplay.js --class ranger --seconds 300 --seed 2 --out /tmp/ranger.json
```

脚本在独立端口 3988 和临时数据目录中启动真实游戏客户端，自动选敌、走位、普攻、释放技能和大招、选祝福并跳过清波等待。死亡、时限或 Ctrl+C 后输出 JSON，包括逐波耗时/承伤/残血、精英生成与击杀、首领击杀与狂暴时刻、祝福选择和浏览器错误。每 15 秒打印进度。全部遥测请求在浏览器内拦截，不写本地常驻服务的数据库。

`--class` 支持 `knight/ranger/mage`；`--wave` 默认 1，指定高波次时使用空装角色并选一次开场祝福，目标超过 15 波或持续至阵亡时从无尽开始，不能直接与正常成长到该波次的真人比较。`--seed` 固定随机流，帧时序仍会影响结果。自动策略只是基础机器人，未模拟触屏操作；默认跳过真实绘制，不能测帧率。建议同参数跑多个 seed，用于发现卡波、崩溃和极端数值，再保留少量人工体验验证。

自动策略已加入飞弹轨迹、地面危险区、柱子和边界的候选走位评估；高风险时优先移动并按冷却使用位移。`--until 50` 指定目标通关波次（默认 50），死亡或 `--seconds` 墙钟时限会提前结束。多个职业可用不同 `--port` / `--out` 同时运行。报告 `waves[].seconds` 使用游戏内时间，遥测 `dur/ttk` 使用墙钟时间，并行无头运行时两者不可混用。

2026-11-20，种子 1、预测躲避策略、正常角色成长的 1–50 波探针：骑士与游侠完成 50 波，法师在第 20 波死亡；三组均无浏览器错误、无狂暴触发。仅为单种子机器人结果，不作职业平衡结论。该次汇总与明细在 `/tmp/wow-autoplay-dodge-1-50/`，临时目录可能被系统清理。

法师策略 `mage-kite-v3`：近身冰环、保留法力、危险时闪现、侧移风筝、低血量寻药；当前开场选铁石之躯，其他职业选疾风之手。2026-11-20，种子 1/2 两次从第 1 波成长均通过第 50 波，剩余 150/606 血，各击杀 93 只精英；种子 2 在第 45 波黑骑狂暴后约 5 秒完成击杀。原始报告 `/tmp/wow-mage-v3/seed1.json` 与 `seed2.json`。策略和祝福选择同时改变，不能将提升单独归因于走位。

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

`tests/fixtures/boss-loadouts.json` 固化匿名祝福选择顺序，取记录中首个符合新版开场三选一的选项，通过实际按钮选取，整个测试仅生效一次。满血、正常初始资源、冷却就绪开战。保留本波小怪和巫妖召唤技能，移除小鸡。测试专用绑定由 Playwright 改写测试响应注入，不修改线上页面。

策略由 `tests/tools/autoplay-policy.js` 与完整波次脚本共用。每场记录实际属性、正常/狂暴倒计时、事件时间轴、出招状态和召唤数量，结束后写 JSON、CSV、Markdown。`observedDamage` 是采样净掉血，可能被采样间回血抵消，不能当作精确伤害来源统计。游戏秒数与墙钟时间分列；死亡、限时、脚本错误分别报告。测试不等同于含普通波压力和残血入场的真实首领波。

2026-11-21 规则更新：首领统一90游戏秒狂暴，狂暴时本体伤害一次性乘1.2。首领专项保留本波小怪队列（仅去除已直接生成的首领，避免重复），断言验证20%伤害不叠加；旧无小怪报告保留为历史记录。完整波次脚本支持 `--until death --seconds 86400`，每15秒更新同名 `.live.json` 进度，最终报告标注死亡/墙钟超时/中断。

## 批量采样与校准模型

见 [采样与校准流程](../docs/AUTOPLAY-CALIBRATION.md)。`bash scripts/run-autoplay-calibration.sh` 执行三职业各5局50波、整局留出校准、参数扫描和浏览器实跑验证；所有候选参数仅注入测试响应，不修改生产游戏。`python3 tests/calibration_model.test.py` 验证模型的数据分组和样本保护。


## Timeline 观测界面

[采样与恢复步骤](../docs/TIMELINE.md)覆盖当前三周目、四档副本、无尽与三种配装。旧版 50 波验证保留为历史对照。以下回归使用已有快照，不重跑整个采样批次。

```bash
python3 scripts/sync-timeline-animation.py --check
node tests/timeline-ui.test.js
node tests/timeline-status.test.js
node tests/lab-campaign.test.js
node tests/timeline-evidence.test.js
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
`node tests/joystick-input.test.js` 使用3991隔离端口，通过 Chromium 原生多指触控事件验证844×390横屏、390×844强制横屏和2560×1440缩放界面：摇杆边界、固定位置、角色实际移动、双指移动与转视角、越界拖动、取消、暂停恢复，以及游侠/法师大招拖动期间不误走。大招专项同时检查落指附近的摇杆边界、其他操作按钮临时隐藏与禁用、松手释放、拖回起点取消、触摸取消及暂停后的按钮与移动摇杆恢复。另覆盖祝福待选时开关背包，选定祝福后检查摇杆位置、可见性、移动与松手停止。

背包专项使用同一组触点测试两种松手顺序。第一指持续按住摇杆时，第二指可以开关背包、暂停、从暂停菜单查看装备并继续战斗。滑出按钮再松手或收到系统取消事件时，背包应保持关闭。关包后移动原来的第一指不能让角色继续走动。另测快速拨杆后点按、连续三轮开关、手柄开包后触屏关闭和开包期间旋转屏幕。每轮恢复操作后检查摇杆归中、再次移动及松手停止。

## 正常时钟成对扩样与顺序回归（2026-12-01）

执行器为 scripts/run-autoplay-followup.js。复用2026-11-21冻结源码和两组骑士、法师种子1报告，分别补原参数与降伤5%的种子2–5，共16局新增样本。两组按顺序运行，并发2，每局目标50波、7200秒墙钟保护。

扩样结束后自动生成独立报告，再顺序运行语法、动画同步、成对报告证据、既有证据、校准模型、爆裂齐射、大招输入、触屏摇杆、穿模、颜色、后台、实验室UI、`tests/run.sh` 默认回归与差异空白检查。所有浏览器实例及数据库沿用测试隔离方式。跳过或失败会单独记录，不计为全通过。

进度与原始阶段日志位于 data/autoplay-followup-20261201/，总状态为 workflow.json；最终执行记录写入 docs/FOLLOWUP-20261201.md，扩样报告为 docs/AUTOPLAY-PAIRED-20261201.md。执行器检测到已有队列时拒绝重复启动。

报告脚本为 node scripts/report-realtime-paired.js，可用 --source 与 --output 指定独立批次；逐波对照同时保存在批次目录的 paired-summary.json。node tests/realtime-paired.test.js 验证死亡波、共同清波边界、承伤、祝福检查点、错误样本、源码与参数一致性和未完成阶段。
