#!/bin/bash
# 一键回归：bash tests/run.sh [scope|server|ult|client|feedback ...]   不带参数 = 全部
# 每组都在隔离实例上跑（临时数据目录），不碰线上进程和 data/。
# 退出码：0 全部通过（可含跳过）· 1 有失败。缺工具的组以「跳过」计，不算失败。
# 兼容：macOS 自带 bash 3.2 没有关联数组（declare -A），这里用 case 代替。
cd "$(dirname "$0")" || exit 2

cmd_of() {
  case "$1" in
    scope)  echo "node scope-check.js ../public/models/coop-records.js ../public/index.html ../public/pve/ruins.js ../public/pve/moon-online.js ../public/pve/ruins-story.js ../public/pve/ruins-stage.js ../public/pve/ruins-models.js ../public/models/arena-boss.js ../public/models/arena-crowd.js ../public/models/talents.js ../public/models/run-gear.js ../public/models/gear-stash.js ../public/models/wardrobe.js ../public/models/equipment.js ../public/models/model-upgrade.js ../public/models/knight-sample.js" ;;
    net-motion) echo "node net-motion.test.js" ;;
    net-combat) echo "node net-combat.test.js" ;;
    net-render) echo "node net-render.test.js" ;;
    net-play) echo "node net-play.test.js" ;;
    net-spacing) echo "node net-spacing.test.js" ;;
    net-portal) echo "node net-portal.test.js" ;;
    net-portal-touch) echo "node net-portal.test.js --touch" ;;
    moon-rules) echo "node moon-rules.test.js" ;;
    moon) echo "node moon.test.js" ;;
    moon-ui) echo "node moon-ui.test.js" ;;
    coop) echo "node coop.test.js" ;;
    coop-ui) echo "node coop-ui.test.js" ;;
    coop-private) echo "node coop-private.test.js" ;;
    coop-records) echo "node coop-records.test.js" ;;
    coop-build) echo "node coop-build.test.js" ;;
    coop-rules) echo "node coop-rules.test.js" ;;
    server) echo "bash server.test.sh" ;;
    ult)    echo "node ult.test.js" ;;
    client) echo "node client.test.js" ;;
    feedback) echo "node combat-feedback.test.js" ;;
    party) echo "node ruins-party.test.js" ;;
    pve) echo "node ruins.test.js" ;;
    well) echo "node ruins-well.test.js" ;;
    gear) echo "node run-gear.test.js" ;;
    progress) echo "node gear-progress.test.js" ;;
    wardrobe) echo "node wardrobe.test.js" ;;
    blessings) echo "node blessings.test.js" ;;
    p2) echo "node campaign.test.js" ;;
    p1) echo "node progression.test.js" ;;
    slots) echo "node class-slots.test.js" ;;
    joystick) echo "node joystick-input.test.js" ;;
    clearance) echo "node hero-clearance.test.js" ;;
    talents) echo "node talents.test.js" ;;
    cycles) echo "node cycles.test.js" ;;
    elite) echo "node elite.test.js" ;;
    hud) echo "node combat-hud.test.js" ;;
    scenes) echo "node art-scenes.test.js" ;;
    art) echo "node art-review.test.js" ;;
    knight) echo "node knight-sample.test.js" ;;
    render) echo "node arena-render.test.js" ;;
    props) echo "node arena-props.test.js" ;;
    ranged) echo "node ranged.test.js" ;;
    boss) echo "node boss-enrage.test.js" ;;
    reports) echo "node wave-report.test.js" ;;
    *)      echo "" ;;
  esac
}
what_of() {
  case "$1" in
    scope)  echo "静态检查：语法 + 先用后声明 + 遮蔽调用" ;;
    server) echo "服务器：口令/令牌/限流/蜜罐/代理/分段/压缩/重启" ;;
    net-motion) echo "联机回拉与收包抖动" ;;
    net-combat) echo "联机冲锋撞停、翻滚、闪现" ;;
    net-render) echo "联机副本小怪合批绘制" ;;
    net-play) echo "多人副本键盘移动与预热" ;;
    net-spacing) echo "联机队友站位与接管" ;;
    net-portal) echo "联机过门按住方向键" ;;
    net-portal-touch) echo "联机过门保持触摸摇杆" ;;
    moon-rules) echo "多人遗迹：难度、任务、复活与机制" ;;
    moon) echo "多人遗迹：WebSocket 九平台全程" ;;
    moon-ui) echo "多人遗迹：双浏览器开局、重连、结局和回单机" ;;
    coop) echo "三人组队、接管与九波实战" ;;
    coop-ui) echo "双浏览器联机和结算" ;;
    coop-private) echo "配装与席位隔离" ;;
    coop-records) echo "本机合作挑战纪录" ;;
    coop-build) echo "装备封顶、联机天赋与个人护符" ;;
    coop-rules) echo "团灭、超时和波间复活" ;;
    ult)    echo "大招：键盘 4 与手柄 RB，单人与联机，不卡死" ;;
    boss) echo "首领专项：成长恢复、计时、狂暴与倍率" ;;
    reports) echo "报告：逐波结束生命值采用清波遥测" ;;
    talents) echo "天赋与首领机制" ;;
    cycles) echo "单人：周目首领预警、背对、追闪和换场" ;;
    elite) echo "单人：精英生成、减伤、控制、掉落与首领狂暴" ;;
    hud) echo "战斗状态、首领血条和手柄改键" ;;
    scenes) echo "竞技场和眠月九平台对照" ;;
    art) echo "三档角色、敌人、换装与动作对照" ;;
    knight) echo "骑士样板切换、挂点、碰撞和绘制预算" ;;
    render) echo "竞技场观众与低画质批量绘制" ;;
    props) echo "竞技场新怪、火药桶连锁和场地词条输入" ;;
    ranged) echo "远程追踪、打断、掩体与无尽成长" ;;
    party) echo "眠月遗迹队伍编成、嘲讽与医者技能" ;;
    pve) echo "眠月遗迹：入口、检查点、战斗机制、支线与结局" ;;
    well) echo "倒悬月井：首帧上传、喊话定位和延迟语音" ;;
    progress) echo "手柄换装与无尽清波续关" ;;
    wardrobe) echo "幻化收藏、传说首通、跨模式显示和联机外观同步" ;;
    blessings) echo "开场祝福、旧档、加成、清波与骑士群攻" ;;
    p2) echo "P2：三周目、套装、碎片强化与无尽竞技场" ;;
    p1) echo "P1：共享装备仓库、跨模式存档与副本难度" ;;
    slots) echo "各职业竞技场和副本续关、失败与中断恢复" ;;
    joystick) echo "触屏摇杆、多指开包与旋转" ;;
    clearance) echo "法帽与法杖混搭和装备挂点" ;;
    gear) echo "单人装备掉落、拾取、换装、战斗加成和续关" ;;
    client) echo "客户端：语音与超神音量、观众开关、英文门禁、首领语音" ;;
    feedback) echo "开场号角与旋风斩、群攻音量、暴击和静音" ;;
    *)      echo "" ;;
  esac
}

for p in 3968 3986 3987; do (exec 3<>/dev/tcp/127.0.0.1/$p) 2>/dev/null && { echo "端口 $p 被占用，先停掉占用它的进程再跑测试"; exit 2; }; done

fail=0; skip=0; pass=0; summary=""
if [ $# -gt 0 ]; then ORDER="$@"; else ORDER="scope server ult client feedback elite ranged props hud cycles talents gear boss reports pve party net-motion net-play net-combat net-spacing coop-build coop-private coop-records coop-rules coop coop-ui moon-rules"; fi

for k in $ORDER; do
  c="$(cmd_of "$k")"
  [ -z "$c" ] && { echo "未知测试组: $k（可选 scope server ult client feedback elite ranged props hud cycles talents gear boss reports pve party net-motion net-play net-combat net-spacing net-portal net-portal-touch net-render coop-build coop-private coop-records coop-rules coop coop-ui moon-rules moon moon-ui progress p1 p2 slots well blessings wardrobe joystick clearance render knight art scenes）"; exit 2; }
  echo; echo "=== $k — $(what_of "$k") ==="
  $c; rc=$?
  if [ $rc -eq 0 ]; then pass=$((pass+1)); summary="$summary  通过  $k
"
  elif [ $rc -eq 77 ]; then skip=$((skip+1)); summary="$summary  跳过  $k（缺工具，见上方 SKIP 行）
"
  else fail=$((fail+1)); summary="$summary  失败  $k（退出码 $rc）
"; fi
done
echo; echo "===== 汇总 ====="; printf '%s' "$summary"; echo "通过 $pass · 跳过 $skip · 失败 $fail"
[ $fail -eq 0 ]
