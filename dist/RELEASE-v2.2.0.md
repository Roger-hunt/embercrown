### v2.2.0 更新内容

- **守旗人委托与独立传说钥匙**：《眠月遗迹》新增「破碎的钟舌」「最后一班岗」任务线及落叶城门 / 钟楼 / 月井往返传送门；完成史诗难度「最后一班岗」独立获取传说钥匙（与史诗钥匙分离）。
- **无尽装备等级、独立品质与 GS 重构**：无尽每 5 波提升一档掉落等级，各级独立抽取绿 / 蓝 / 紫 / 橙品质（`GS = 等级 × 10 + 1 / 3 / 6 / 9`）；同款重复装备结算自动分解成余烬粉尘，背包新增手动分解；掉率调整为精英 **5%**、普通怪 **0.15%**（含 **0.01%** 越阶）与 **0.10%** 趣味白装（无尽第 40 波后递减）。
- **远程判定、无尽折缓与 `/lab` 曲线**：优化远程弹道追踪、打断与掩体判定，引入无尽小怪波次折缓（`packWave` / `packGap`）并同步更新 `scripts/balance_model.py`（含周目倍率与 `bal_cap(n, cycle)`）及 `/lab` 竞技场曲线视图（`arena-curve.json`）。
- **手柄图标与操作增强**：标准手柄按键提示改用矢量图标（避免中文字体缺字形），新增 **L3 + 右摇杆** 拉近 / 拉远镜头以及人物面板左摇杆 / 触屏虚拟摇杆滚动。
- **遥测、多端同步与许可更新**：
  - 新增周目 / 无尽 / GS /《眠月遗迹》运行遥测（`mode`、`cycle`、`endless`、`gs`、`pve`），对齐 `server.js` 与 Cloudflare Worker（含 `sanitizeMp` 短哈希 `h`）；
  - 修复 Cloudflare 端联机幻化 `look` 断链（`mpConnect` 补回 `look`、`P2PHost` 校验并广播 `look`），同步 `M.flashSkin`、`noFlash`、`syncQualityUI()`、`effDpr`、`hqGeo` / 弓矢模型与姿态、英文 `verList` 及根目录音频镜像，并强化 `parity-check.mjs` 与 `build.mjs` 防漂移门禁；
  - 清理已到期的旧官服 `api.game.needcoffee.icu:13888`（`REALMS` / `TP_EXTRA_ORIGINS`），移除上游写死的官服到期提示，修复离线包 `strip-telemetry.py` 剥离 `reportRuins` 与 `build-solo.sh` 域名（`https://embercrown.rogergong.cv`）；
  - 修复 `README.md` / `README_EN.md` 版本与环境变量默认值（`KILL_TARGET=10`、`ROUND_TIME=150`）并移除未跟踪内部文档链接；
  - 项目代码协议切换为 **MIT + NO CLAUDE License (MITNC-1.0)**。

### v2.1.0patch4 更新内容（上一版）

- **首领与精英普攻补全**：竞技场三大首领及近战、远程、史莱姆精英与副本三位首领补充技能间隙普通攻击并缩短后摇。
- **无尽成长与难度平衡**：非主属性为生命的胸甲补充基础生命（R9+5 `+60 HP`），平滑后期伤害二次曲线与首领血量，移除无尽 15/30 波锯齿倍率。
- **联机爆裂箭残留修复**：为 Cloudflare P2P 主机端补齐游侠大招 `blastarrow`，并对区域延迟引爆与换局清理增加兜底。

### 单机离线版 (`embercrown-solo-v2.2.0.zip`)

解压后直接用现代浏览器打开 `index.html` 即可免口令游玩单人无尽波次与《眠月遗迹》PvE 副本（已内置 Three.js、语音与副本资源）。  
本版单机包不含任何上报代码（打包时整块剥离），并附带 `LICENSE`、`CREDITS.md` 与 `licenses/`。

> 产物：`embercrown-solo-v2.2.0.zip`（由 GitHub Actions 自动构建并回填精确大小与 `sha256sum`）
