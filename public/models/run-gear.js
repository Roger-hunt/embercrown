'use strict';
// Persist identity, origin and catalog keys. Rebuild every bonus from the catalog.
(typeof window==='undefined'?module.exports:window).RunGear = (() => {
  const catalog = {
    weapon:   {icon:'slash', title:['武器','Weapon'], stats:['atkMul','dmgMul']},
    shield:   {icon:'bash', title:['盾牌','Shield'], stats:['armor','maxHp']},
    headwear: {icon:'helm', title:['头饰','Head'], stats:['crit','cdr']},
    armor:    {icon:'coat', title:['护甲','Armor'], stats:['maxHp','armor']},
    cape:     {icon:'cloak', title:['披风','Cape'], stats:['speed','crit']}
  };
  const armorTypes={
    plate:   {title:['板甲','Plate'],weapon:['战刃','Blade'],headwear:['战盔','Helm'], armor:['胸甲','Breastplate'],trait:'armor'},
    leather: {title:['皮甲','Leather'],weapon:['长弓','Bow'],headwear:['兜帽','Hood'],armor:['皮衣','Jerkin'],trait:'speed'},
    cloth:   {title:['布甲','Cloth'],weapon:['法杖','Staff'],headwear:['法帽','Hat'],armor:['法袍','Robes'],trait:'cdr'}
  };
  const proficiency={knight:'plate',ranger:'leather',mage:'cloth'};
  const stats = {
    dmgMul:['伤害','Damage',4,2], atkMul:['攻速','Atk speed',4,2], crit:['暴击','Crit',2,1],
    armor:['承伤','Dmg taken',2,1], maxHp:['生命上限','Max HP',12,6],
    speed:['移速','Speed',3,1], cdr:['冷却','Cooldown',2,1]
  };
  // Tempering belongs to a class slot. Item rank, GS and set membership stay intrinsic.
  const costs=[4,8,12,18,26];
  const cost=(slot,n)=>costs[n]?Math.max(1,Math.round(costs[n]*(slot==='shield'?.5:1))):undefined;
  function level(gear,slot){
    const n=gear?.temper?.[slot];
    return Number.isInteger(n)&&n>0&&n<=costs.length?n:0;
  }
  const colors=['#ffffff','#64f584','#68afff','#cf8aff','#ff9b3d'];
  const rarity=[['普通','Common'],['优秀','Uncommon'],['精良','Rare'],['史诗','Epic'],['传说','Legendary']];
  const prefixes={
    fierce: {title:['凶猛','Fierce'],stat:'dmgMul'}, swift:{title:['迅捷','Swift'],stat:'atkMul'},
    keen: {title:['锐利','Keen'],stat:'crit'}, agile:{title:['轻盈','Nimble'],stat:'speed'},
    warded:{title:['坚固','Stout'],stat:'armor'}, lucid:{title:['灵悟','Lucid'],stat:'cdr'}
  };
  const appearances={
    base:['赤誓','Ember Oath'],frost:['星霜','Froststar'],dawn:['曜阳','Suncrest'],jade:['翠羽','Jadewing'],
    goblin:['哥布林','Goblinhide'],deepOne:['深潜','Deep-Sea Scale'],
    skeleton:['骸骨','Bone'],cultist:['教团','Cult Relic'],
    lich:['巫妖','Lich'],blackKnight:['黑骑士','Black Knight']
  };
  // Single-slot drops never enter the shared random appearance or set pools.
  const standalone={
    windfan:{cls:'knight',slot:'weapon',title:['风剑·三档强风','Gale Force Fanblade'],
      lore:['「一档微风，二档凉快，三档请握紧剑柄。」','“Low for a breeze. Medium to cool off. On high, hold on tight.”']},
    drumstick:{cls:'mage',slot:'weapon',title:['鸡腿杖·加辣','Spicy Drumstaff'],
      lore:['「附魔师叮嘱她每面烤三分钟。」','“The enchanter said three minutes on each side.”']},
    citrus:{cls:'ranger',slot:'weapon',title:['橙弓·鲜榨','Fresh-Squeezed Bow'],
      lore:['「每次拉满，都是百分百纯果汁。」','“Full draw. No pulp.”']},
    oathbreaker:{cls:'knight',slot:'shield',title:['背誓者之盾','Oathbreaker’s Shield'],
      lore:['「他折断了誓剑，把断刃钉在盾上。」','“He broke his oathblade and riveted the shards to his shield.”']}
  };
  // Advancement weapons are physical drops, never unlockable wardrobe skins.
  const advanced={
    twinfang:{cls:'ranger',path:1,slot:'weapon',title:['夜鸦双刃','Raven Twins'],requirement:['刺客','Assassin'],
      lore:['刺客专属 · 1 米内双刃突刺，远处切弓射箭。','Assassin only · Twin strikes within 1 m, bow shots beyond.']},
    sunbow:{cls:'ranger',path:0,slot:'weapon',title:['逐日重弩','Sunseeker Crossbow'],requirement:['神射手','Sharpshooter'],
      lore:['神射手专属 · 以弩矢代替长箭。','Sharpshooter only · Fires bolts instead of arrows.']},
    greatblade:{cls:'knight',path:1,slot:'weapon',title:['断岳双手剑','Mountainbreaker'],requirement:['狂战士','Berserker'],
      lore:['狂战士专属 · 双手持剑，盾牌自动放回背包。','Berserker only · Two-handed. Returns your shield to your bag.']}
  };
  const unique={...standalone,...advanced};
  const specialist=style=>Object.hasOwn(advanced,style)?advanced[style]:null;
  function weaponDrop(cls,ranks,style){
    const id=Object.keys(advanced).find(k=>advanced[k].cls===cls&&ranks?.[advanced[k].path]===4);
    return id&&Math.random()<.5?id:style;
  }
  const singles=(cls,slot)=>Object.keys(standalone).filter(id=>standalone[id].cls===cls&&(!slot||standalone[id].slot===slot));
  const validStyle=(slot,style,armorType)=>Object.hasOwn(appearances,style)||
    (Object.hasOwn(standalone,style)&&standalone[style].slot===slot&&proficiency[standalone[style].cls]===armorType);
  const specialties={
    storm:{title:['迅击','Quickening'],stat:'atkMul',amount:4},
    vital:{title:['丰饶','Vitality'],stat:'maxHp',amount:28},
    fortitude:{title:['壁垒','Bulwark'],stat:'armor',amount:4},
    arcane:{title:['奥术','Arcane'],stat:'cdr',amount:4},
    execution:{title:['处决','Execution'],stat:'dmgMul',amount:5},
    precision:{title:['精准','Precision'],stat:'crit',amount:4},
    stride:{title:['疾行','Stride'],stat:'speed',amount:5}
  };
  const sets={
    base:{title:appearances.base,two:{maxHp:36},four:{armor:7}},
    frost:{title:appearances.frost,two:{cdr:5},four:{dmgMul:10}},
    dawn:{title:appearances.dawn,two:{crit:5},four:{atkMul:10}},
    jade:{title:appearances.jade,two:{speed:6},four:{crit:8}},
    plate:{title:['白枝卫队','Whitebough Guard'],two:{armor:5},effect:['破釜沉舟持续时间 +1 秒','Last Stand lasts 1s longer']},
    leather:{title:['逐月猎手','Moonstalker'],two:{crit:5},effect:['2 秒内连续命中同一目标，后续伤害 +12%','Repeat hits on one target within 2s deal +12% damage']},
    cloth:{title:['沉星祭司','Starfall Priest'],two:{cdr:5},effect:['技能在 0.5 秒内命中不同目标，回 6 法力，每 2 秒一次','Skill hits on distinct foes within 0.5s restore 6 mana every 2s']}
  };
  const families=['base','frost','dawn','jade'];
  const styles=Object.keys(appearances);
  const slots=cls=>Object.keys(catalog).filter(k=>k!=='shield'||cls==='knight');
  // Pre-quality saves retain their original affixes, stats and salvage values.
  const tier=item=>item.curio?0:item.quality??Math.min(4,Math.floor((item.rank-1)/2));
  function rollQuality(boss,elite){
    const n=Math.random();
    const [green,blue,purple]=boss?[.08,.38,.83]:elite?[.24,.67,.95]:[.66,.93,.995];
    return n<green?1:n<blue?2:n<purple?3:4;
  }
  // Keep high endless levels meaningful without allowing cooldown or damage taken to reach zero.
  function growth(item){
    const extra=item.rank-9;
    return extra<=0?item.rank-1:8+30*extra/(30+extra);
  }
  const roundStat=n=>Math.round(n*100)/100;
  const stat=item=>catalog[item.slot].stats[['frost','dawn'].includes(item.style)?1:0];
  const value=item=>{
    const [, ,base,step]=stats[stat(item)];
    return roundStat(base+growth(item)*step);
  };
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const prefixPool=item=>Object.keys(prefixes).filter(k=>prefixes[k].stat!==stat(item));
  const dawnCape=item=>item?.slot==='cape'&&item.style==='dawn'&&item.source==='ruins:well';
  function setId(item){
    if(!item||item.rank<7||!families.includes(item.style))return null;
    if(dawnCape(item)||item.source==='ruins:court'||item.source==='ruins:tower'||item.source==='ruins:west')return item.armorType;
    return item.style;
  }
  function counts(gear){
    const result={};
    for(const item of Object.values(gear.worn)){
      const key=setId(item);
      if(key)add(result,key,1);
    }
    return result;
  }
  function setText(gear,item,t){
    const key=setId(item);
    if(!key)return '';
    const def=sets[key],n=counts(gear)[key]||0;
    const statsText=values=>Object.entries(values).map(([k,v])=>bonus(k,v,t)).join(' / ');
    return t(...def.title)+' '+Math.min(n,4)+'/4  ·  '+(n>=2?'✓ ':'')+t('2件 ','2pc ')+statsText(def.two)
      +'  ·  '+(n>=4?'✓ ':'')+t('4件 ','4pc ')+(def.effect?t(...def.effect):statsText(def.four));
  }
  function flavor(item,t){
    if(Object.hasOwn(unique,item.style))return t(...unique[item.style].lore);
    if(dawnCape(item))return t('「钟鸣则卸甲，旗落则交守。白昼归你了，接班人。」','“At the bell, lay down your arms. At the lowering of the banner, pass the watch. The day is yours.”');
    if(item.slot==='cape'&&item.source==='ruins:grove'&&item.style==='jade')
      return t('「落叶掩埋了许多名字，风却记得谁守到了最后。」','“Leaves bury many names. The wind remembers who stood until the end.”');
    return '';
  }
  function name(cls,item,t) {
    if(item.curio)return t(...curios[item.curio][item.variant]);
    if(Object.hasOwn(unique,item.style))return t(...unique[item.style].title);
    if(dawnCape(item))return t('初晓披风','Dawn Cape');
    const type=armorTypes[item.armorType||proficiency[cls]],noun=type[item.slot]||catalog[item.slot].title;
    const adornment=item.prefix?t(...prefixes[item.prefix].title)+t('的',' '):'';
    const appearance=sets[setId(item)]?.title||appearances[item.style];
    return adornment+t(...appearance)+t('',' ')+t(...noun);
  }
  function bonus(key,n,t) {
    const sign=key==='armor'||key==='cdr'?'−':'+';
    return t(...stats[key])+' '+sign+n+(key==='maxHp'?'':'%');
  }
  function add(result,key,n) { result[key]=(result[key]||0)+n; }
  function attributes(item,upgrade=0) {
    const key=stat(item);
    // Above the campaign ceiling, keep forged slots relevant without changing GS.
    const late=Math.max(0,growth(item)-8);
    const temper=upgrade*(1+Math.min(.25,late*.05));
    const result={[key]:value(item)+temper*stats[key][3]};
    if(item.slot==='armor'){
      if(key!=='maxHp')add(result,'maxHp',8+(growth(item)+temper)*4);
      add(result,'maxHp',late*2);
    }
    if(item.slot==='armor' && item.armorType) add(result,armorTypes[item.armorType].trait,1+tier(item));
    if(item.prefix && tier(item)<3) add(result,prefixes[item.prefix].stat,1+tier(item));
    if(item.special && specialties[item.special] && tier(item)>=3)
      add(result,specialties[item.special].stat,specialties[item.special].amount*(tier(item)===4?1.5:1));
    for(const k in result)result[k]=k==='maxHp'?Math.round(result[k]):roundStat(result[k]);
    return result;
  }
  // GS only ranks items. Affixes, sets and slot upgrades determine actual bonuses.
  function score(item) {
    return item.rank*10+[0,1,3,6,9][tier(item)];
  }
  function cleanupCandidates(gear,visible) {
    // Keep the best representative of each set per slot, even at lower GS.
    const group=item=>item.slot+'/' +(specialist(item.style)?item.style:setId(item)||'');
    const best={};
    const usable=visible.filter(item=>item.armorType===gear.armorType);
    for(const item of [...Object.values(gear.worn),...usable]){
      if(item.curio)continue;
      const slot=item.slot+'/';
      if(!specialist(item.style))best[slot]=Math.max(best[slot]||0,score(item));
      best[group(item)]=Math.max(best[group(item)]||0,score(item));
    }
    return new Set(usable.filter(item=>item.curio||score(item)<best[group(item)]));
  }
  // Ordinary kills have one shared draw for equipment and common curios.
  const curios={
    goblin:[['写着「绝密」的菜单','Top Secret Lunch Menu'],['欠条的复印件','Photocopied IOU'],['左脚穿的右靴','Right Boot for a Left Foot']],
    deepOne:[['一瓶受潮的海水','Damp Seawater'],['防水的鱼','Waterproof Fish'],['退潮申请表','Low Tide Request Form']],
    slime:[['史莱姆的下巴','Slime Chin'],['半勺弹性','Half a Spoon of Bounce'],['没有骨头的证明','Certificate of Bonelessness']],
    skeleton:[['备用膝盖','Spare Kneecap'],['一张过期的寿险单','Expired Life Insurance'],['从没用过的牙线','Unused Floss']],
    orc:[['写反的挑战书','Backwards Challenge Letter'],['哑铃的说明书','Dumbbell Instructions'],['被咬了一口的磨刀石','Half-Eaten Whetstone']],
    cultist:[['召唤失败回执','Summoning Error Receipt'],['恶魔拒接的通话记录','Missed Call to a Demon'],['《如何假装在施法》','How to Look Busy Casting']]
  };
  function roll(cls,wave,kills,e,gear,cycle=0,runId='0',bonus,ranks) {
    if(e.tier)return null;
    const first=kills===1&&cycle===0&&!e.boss&&!e.elite&&!gear?.worn.weapon&&!gear?.bag.some(i=>i.slot==='weapon');
    let windfall=false,curio;
    // Up to three elites spawn each wave. Only bosses and the starter weapon are guaranteed.
    if(e.elite&&!e.boss&&Math.random()>=.05)return null;
    if(!first&&!e.elite&&!e.boss){
      // Keep regular drops scarce even as endless pack sizes keep growing.
      const chance=Math.random()*(cycle===3?Math.max(1,wave/40):1);
      if(chance>=.0025)return null;
      if(chance>=.0015)curio=Object.hasOwn(curios,e.type)?e.type:'goblin';
      windfall=chance<.0001;
    }
    const step=Math.min(2,Math.floor((wave-1)/5));
    // Later cycles restart at wave one, but keep their own loot floor.
    let rank;
    if(curio)rank=1;
    else if(cycle===3)rank=7+Math.floor((wave-1)/5)+(e.boss||windfall?2:e.elite?1:0);
    else if(e.boss)rank=[4+step,step===2?8:7,step===2?9:8][cycle];
    else if(e.elite)rank=cycle<2?[5,7][cycle]:Math.random()<.17?9:8;
    else if(first)rank=1;
    else if(windfall)rank=[4,6,7][cycle]+Number(step===2);
    else rank=[[2,4,5],[5,6,7],[6,7,7]][cycle][step];
    const setBoss=e.boss&&cycle>0;
    const rotation=cycle!==3?['armor','weapon','headwear']:
      cls==='knight'?['armor','weapon','headwear','shield','cape']:['armor','weapon','headwear','cape'];
    // Redirect the existing Lich drop only when the first cycle still lacks a usable chest.
    let slot=first?'weapon':setBoss?rotation[(wave/5-1)%rotation.length]||pick(slots(cls)):pick(slots(cls));
    if(e.boss&&cycle===0&&wave===10){
      const chest=item=>item?.slot==='armor'&&!item.curio&&item.armorType===proficiency[cls];
      if(!chest(gear?.worn?.armor)&&!gear?.bag?.some(chest))slot='armor';
    }
    const creatureLooks={blackKnight:'blackKnight',lich:'lich',cultist:'cultist',goblin:'goblin',deepOne:'deepOne',skeleton:'skeleton',ogre:'blackKnight',orc:'goblin'};
    function makeItem(slot,style){
      const item={slot,style,rank,armorType:proficiency[cls],source:'solo:'+wave,id:newId()};
      if(curio){item.curio=curio;item.variant=Math.floor(Math.random()*curios[curio].length);}
      else item.quality=rollQuality(e.boss||windfall,e.elite);
      if(tier(item)<3)item.prefix=pick(prefixPool(item));
      else item.special=pick(Object.keys(specialties));
      return item;
    }
    // Roll each piece independently before rolling its quality or affixes.
    if(cycle===2&&wave===15&&e.boss&&e.type==='blackKnight'){
      const won=singles(cls).filter(()=>Math.random()<.2);
      if(won.length){
        const [primary,...extra]=won.map(id=>makeItem(standalone[id].slot,id));
        if(bonus)bonus.push(...extra);
        return primary;
      }
    }
    const style=first?'frost':setBoss?families[(parseInt(runId?.[0],16)||0)%4]:
      e.elite&&cycle>0?pick(families):creatureLooks[e.type]||pick(styles);
    return makeItem(slot,slot==='weapon'&&!curio?weaponDrop(cls,ranks,style):style);
  }
  const newId=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
  // Only legacy items lack quality. Keep their original validation and require safe GS arithmetic.
  const validLevel=raw=>Number.isInteger(raw?.rank)&&raw.rank>=1&&(
    raw.quality===undefined?raw.rank<=9:
    Number.isInteger(raw.quality)&&raw.quality>=1&&raw.quality<=4&&Number.isSafeInteger(raw.rank*10+9));
  function parse(raw,fallback) {
    const armorType=raw?.armorType===undefined?fallback:raw.armorType;
    if(!raw || typeof raw.slot!=='string' || !Object.hasOwn(catalog,raw.slot) ||
      (raw.slot==='shield' && armorType!=='plate') || (!validStyle(raw.slot,raw.style,armorType) &&
        !(raw.slot==='weapon' && proficiency[specialist(raw.style)?.cls]===armorType && !raw.curio)) ||
      !validLevel(raw) ||
      typeof armorType!=='string' || !Object.hasOwn(armorTypes,armorType)) return null;
    const id=typeof raw.id==='string' && /^[0-9a-f]{32}$/.test(raw.id)?raw.id:newId();
    const source=typeof raw.source==='string' && /^(solo:[1-9]\d{0,8}|ruins:[a-z]{1,16})$/.test(raw.source)?raw.source:'legacy';
    const item={slot:raw.slot,style:raw.style,rank:raw.rank,armorType,id,source};
    if(item.rank===1&&Object.hasOwn(curios,raw.curio)&&Number.isInteger(raw.variant)&&curios[raw.curio][raw.variant]){
      item.curio=raw.curio;item.variant=raw.variant;
    }
    else if(raw.quality!==undefined)item.quality=raw.quality;
    if(tier(item)<3) {
      const pool=prefixPool(item);
      item.prefix=pool.includes(raw.prefix)?raw.prefix:pool[(Math.max(0,styles.indexOf(item.style))+Object.keys(catalog).indexOf(item.slot))%pool.length];
    } else item.special=Object.hasOwn(specialties,raw.special)?raw.special:Object.keys(specialties)[raw.rank%Object.keys(specialties).length];
    return item;
  }
  function create(cls,saved,importLegacy=false) {
    const gear={armorType:proficiency[cls],worn:{},bag:[],unread:0};
    for(const slot of slots(cls)){
      const n=level(saved,slot);
      if(n)(gear.temper??={})[slot]=n;
    }
    const fallback=saved?.armorType??proficiency[saved?.cls]??gear.armorType;
    for(const slot of Object.keys(catalog)) {
      const item=parse(saved?.worn?.[slot],fallback);
      if(item?.slot!==slot) continue;
      if(item.armorType===gear.armorType) gear.worn[slot]=item;
      else if(importLegacy)gear.bag.push(item);
    }
    // Restore oldest first. Different item levels and qualities can coexist for comparison and salvage.
    const limit=Object.keys(catalog).length*styles.length*(Object.keys(prefixes).length+Object.keys(specialties).length)*Object.keys(armorTypes).length;
    if(Array.isArray(saved?.bag)) for(const entry of saved.bag.slice(0,limit).reverse()) {
      receive(gear,entry,false,fallback,importLegacy);
    }
    gear.unread=Math.min(gear.bag.length,Math.max(0,saved?.unread|0));
    return gear;
  }
  function receive(gear,raw,notify=false,fallback=gear.armorType,importLegacy=false) {
    const item=parse(raw,fallback);
    if(!item||(!importLegacy&&item.armorType!==gear.armorType)) return null;
    // Curios are individual salvageable drops, never replacements for normal equipment.
    const same=other=>{
      if(!other)return false;
      if(item.id===other.id)return true;
      if(item.curio||other.curio)return false;
      // Never overwrite a banked item with a provisional upgrade. Old saves used one slot per variant.
      if((item.quality||other.quality)&&score(item)!==score(other))return false;
      return other.armorType===item.armorType && other.slot===item.slot && other.style===item.style &&
        other.prefix===item.prefix && other.special===item.special && dawnCape(other)===dawnCape(item) && setId(other)===setId(item);
    };
    const worn=gear.worn[item.slot],i=gear.bag.findIndex(same);
    if((same(worn)&&worn.rank>=item.rank)||(i>=0&&gear.bag[i].rank>=item.rank)) return {item,stored:false};
    if(notify && (i<0 || i>=gear.unread)) gear.unread++;
    if(i>=0) gear.bag.splice(i,1);
    gear.bag.unshift(item);
    return {item,stored:true};
  }
  function store(gear,raw,notify=false) {
    return receive(gear,raw,notify)?.stored===true;
  }
  function canEquip(gear,item,ranks){
    const spec=specialist(item.style);
    return item.armorType===gear.armorType && (!spec || (spec.slot===item.slot &&
      proficiency[spec.cls]===gear.armorType && ranks?.[spec.path]===4));
  }
  function reconcile(gear,ranks){
    const weapon=gear?.worn?.weapon;
    if(!weapon||!specialist(weapon.style))return false;
    if(!canEquip(gear,weapon,ranks))return swap(gear,'weapon',null);
    if(weapon.style==='greatblade'&&gear.worn.shield)return swap(gear,'shield',null);
    return false;
  }
  function swap(gear,slot,item,ranks) {
    if(item && (item.slot!==slot || !canEquip(gear,item,ranks) || !gear.bag.includes(item))) return false;
    if(item?.style==='greatblade'&&gear.worn.shield)swap(gear,'shield',null);
    if(item&&slot==='shield'&&gear.worn.weapon?.style==='greatblade')swap(gear,'weapon',null);
    const old=gear.worn[slot];
    if(item) {
      gear.bag.splice(gear.bag.indexOf(item),1);
      gear.worn[slot]=item;
    } else delete gear.worn[slot];
    if(old) store(gear,old);
    return true;
  }
  function totals(gear) {
    const result={};
    // Each piece and set reduces the remaining damage or cooldown.
    const merge=values=>{
      for(const [k,n] of Object.entries(values)){
        const remaining=k==='armor'||k==='cdr'?1-(result[k]||0)/100:1;
        add(result,k,n*remaining);
      }
    };
    for(const item of Object.values(gear.worn)) merge(attributes(item,level(gear,item.slot)));
    for(const [id,n] of Object.entries(counts(gear))){
      if(n>=2)merge(sets[id].two);
      if(n>=4&&sets[id].four)merge(sets[id].four);
    }
    for(const k of ['armor','cdr'])if(result[k])result[k]=Math.round(result[k]*100)/100;
    return result;
  }
  // Blessings own the baseline. Recompute equipment from it on every change,
  // avoiding accumulated rounding errors or HP gained by repeatedly swapping.
  function capture(p) {
    p.beforeGear=Object.fromEntries(Object.keys(stats).map(k=>[k,p[k]]));
  }
  function apply(p) {
    reconcile(p.gear,p.talents);
    const amounts=totals(p.gear);
    const cls=p.gear.armorType;
    p.classSet=counts(p.gear)[cls]>=4?cls:null;
    if(!p.classSet)p.setTarget=null;
    for(const [k,n] of Object.entries(p.beforeGear)) {
      const x=amounts[k]||0;
      if(k==='maxHp') p[k]=n+x;
      else if(k==='crit') p[k]=Math.min(1,n+x/100);
      else if(k==='armor'||k==='cdr') p[k]=n*(1-x/100);
      else if(k==='speed') p[k]=n+(p.def?.speed??n)*x/100;
      else p[k]=n+x/100;
    }
    p.hp=Math.min(p.hp,p.maxHp);
  }
  function skillMultiplier(p,target,skill,now){
    if(p.classSet!=='leather'&&!(p.classSet==='cloth'&&skill))return 1;
    const same=p.setTarget===target,elapsed=now-p.setTime;
    p.setTarget=target;p.setTime=now;
    if(p.classSet==='leather')return same&&elapsed<=2?1.12:1;
    if(!same&&elapsed<=.5&&!(p.manaReady>now)){
      p.res=Math.min(100,p.res+6);p.manaReady=now+2;
    }
    return 1;
  }
  function look(p) {
    const outfit={...p.baseOutfit};
    for(const item of Object.values(p.gear.worn)) outfit[item.slot]=item.style;
    return outfit;
  }
  return {newId,validLevel,rollQuality,costs,cost,level,sets,setId,setText,skillMultiplier,catalog,slots,colors,rarity,tier,stat,value,bonus,name,flavor,roll,create,receive,store,swap,totals,capture,apply,look,
    armorTypes,proficiency,prefixes,appearances,standalone,advanced,unique,specialist,canEquip,reconcile,weaponDrop,singles,validStyle,specialties,attributes,score,cleanupCandidates};
})();
