// One column per specialization in talents.webp. A build stores just two depths.
(typeof window==='undefined'?module.exports:window).Talents = (()=>{
  const trees={
    knight:[
      [
        ['坚守','Stand Fast','盾墙期间每次受击获得 6 怒气。','Gain 6 rage when hit during Last Stand.'],
        ['裁决','Judgment','开启盾墙强化下一次顺劈，免费且必暴击。','Last Stand primes a free critical Cleave.'],
        ['庇护之翼','Shelter','开启盾墙时治疗 8 米内全队 6% 生命。','Last Stand heals the party within 8 m for 6% HP.'],
        ['圣骑士','Paladin','旋风斩每次命中时治疗附近全队 2% 生命，单次旋转只触发一次。','Each Whirlwind pulse that hits heals nearby allies and you for 2% HP.']
      ],[
        ['沸腾','Fury','重斩命中额外获得 4 怒气。','Gain 4 extra rage on a successful basic attack.'],
        ['血饮','Bloodlust','每第三次重斩命中回复 3% 生命。','Every third successful basic attack heals 3% HP.'],
        ['追猎','Pursuit','强化顺劈命中使冲锋冷却缩短 2 秒。','Landing an empowered Cleave cuts Charge cooldown by 2s.'],
        ['狂战士','Berserker','可掉落双手剑，装备时卸盾。旋风斩命中产生 8 怒气，结束后立即可冲锋。','Unlock greatsword drops (replaces shield). Each Whirlwind pulse that hits grants 8 rage. Reset Charge when the spin ends.']
      ]
    ],
    ranger:[
      [
        ['鹰眼','Eagle Eye','8 米外普攻命中回复 3 能量，每轮射击一次。','Basic hits beyond 8 m restore 3 energy once per shot.'],
        ['透骨','Pierce','普攻箭矢多穿透 2 个目标。','Basic arrows pierce 2 more targets.'],
        ['定身箭','Pin Down','箭雨每次命中施加 1 秒减速。','Arrow Rain slows targets for 1s on each hit.'],
        ['神射手','Sharpshooter','可掉落重弩。触发弱点后，下一次扇形齐射立即可用且免能量。','Unlock crossbow drops. Exposing a weak spot resets Fan Shot and makes it free.']
      ],[
        ['贴身','Ambush','4 米内的普攻命中使翻滚冷却缩短 0.3 秒。','Basic hits within 4 m cut Roll cooldown by 0.3s.'],
        ['烟幕','Smoke','翻滚时减速起点 4 米内敌人 2 秒。','Roll slows foes within 4 m of the start for 2s.'],
        ['蛇吻','Venom','翻滚后 3 秒内第一次近身普攻必暴击。','First close basic hit within 3s of rolling critically strikes.'],
        ['刺客','Assassin','可掉落双刃。装备后 1 米内普攻改为双刃突刺，第二击回复 5 能量，1.2 秒内下一次受伤降低 35%。','Unlock twin blade drops. Equip to replace arrows within 1 m with twin strikes. The second restores 5 energy and reduces the next hit within 1.2s by 35%.']
      ]
    ],
    mage:[
      [
        ['霜盾','Ice Ward','闪现后获得 2 秒护盾，抵挡一次伤害的 60%。','Blink grants a 2s shield, blocking 60% of the next hit.'],
        ['寒链','Frostbind','冰霜新星的冻结和首领减速延长 1 秒。','Nova freezes or slows bosses for 1s longer.'],
        ['回春','Renew','冰霜新星治疗 8 米内全队 5% 生命。','Nova heals the party within 8 m for 5% HP.'],
        ['白袍法师','White Mage','碎冰触发霜盾并为附近全队回复 3% 生命，冷却 3 秒。','Shatter grants Ice Ward and heals nearby allies and you for 3% HP. 3s cooldown.']
      ],[
        ['暗焰','Dark Flame','火球直接命中留下 4 秒暗印。','Direct fireball hits leave a 4s shadow mark.'],
        ['邪眼','Evil Eye','陨石引爆暗印，额外造成 40% 伤害。','Meteor consumes the mark for 40% extra damage.'],
        ['汲魂','Siphon','引爆暗印回复 4% 生命与 8 法力，每次施法一次。','Detonating a mark restores 4% HP and 8 mana once per cast.'],
        ['术士','Warlock','生命高于 30% 时，火海消耗 8% 生命上限，伤害提高 35% 并施加暗印。','Above 30% HP, Inferno spends 8% max HP for 35% more damage and applies marks.']
      ]
    ]
  };
  const waves=[5,15],limit=9,costs=[1,2,2,3];
  const totals=[0];
  for(const cost of costs)totals.push(totals.at(-1)+cost);
  const spent=ranks=>ranks.reduce((sum,n)=>sum+totals[n],0);
  function valid(ranks,earned){
    return Array.isArray(ranks)&&ranks.length===2&&ranks.every(n=>Number.isInteger(n)&&n>=0&&n<=4)
      &&spent(ranks)<=Math.min(limit,earned);
  }
  // Preserve the deeper branch. Equal depths favor the left branch.
  function trim(saved,earned){
    if(!Array.isArray(saved)||saved.length!==2||!saved.every(n=>Number.isInteger(n)&&n>=0&&n<=4))return [0,0];
    const ranks=saved.slice(),secondary=ranks[0]>=ranks[1]?1:0;
    while(spent(ranks)>earned)ranks[ranks[secondary]?secondary:1-secondary]--;
    return ranks;
  }
  function read(cls,stash){
    let earned=0,ranks=[0,0],adjusted=false;
    try{
      const account=(stash||GearStash.load()).profiles[cls]||{};
      const collection=JSON.parse(localStorage.getItem('ec_ruins_collection_v1')||'null');
      const records=collection?.records||[collection?.best];
      for(let i=0;i<3;i++){
        for(const wave of waves)
          if(account.journey?.waves?.[i]>=wave||account.bossWins?.[i+'-'+wave])earned++;
        const record=records[i]?.[cls];
        if(Number.isFinite(record)&&record>0)earned++;
      }
      // A previously unlocked specialization remains available after respec.
      // This floor is absorbed by future milestones, never added to the cap.
      const saved=account.talents;
      if(account.earlyAdvancement||(!account.talentVersion&&Array.isArray(saved)&&saved.includes(4)))
        earned=Math.max(earned,totals[4]);
      ranks=trim(saved,earned);
      adjusted=!!saved&&!valid(saved,earned);
    }catch{}
    return {earned,ranks,adjusted,free:earned-spent(ranks)};
  }
  return {trees,read,valid,costs,spent,waves,limit};
})();
