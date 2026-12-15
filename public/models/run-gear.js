'use strict';
// Only catalog keys and rank are serialized. Rebuild every bonus from the catalog.
window.RunGear = (() => {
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
  const specialties={
    storm:{title:['迅击','Quickening'],stat:'atkMul',amount:4},
    vital:{title:['丰饶','Vitality'],stat:'maxHp',amount:28},
    fortitude:{title:['壁垒','Bulwark'],stat:'armor',amount:4},
    arcane:{title:['奥术','Arcane'],stat:'cdr',amount:4},
    execution:{title:['处决','Execution'],stat:'dmgMul',amount:5},
    precision:{title:['精准','Precision'],stat:'crit',amount:4},
    stride:{title:['疾行','Stride'],stat:'speed',amount:5}
  };
  const styles=Object.keys(appearances);
  const slots=cls=>Object.keys(catalog).filter(k=>k!=='shield'||cls==='knight');
  const tier=item=>Math.min(4,Math.floor((item.rank-1)/2));
  const stat=item=>catalog[item.slot].stats[['frost','dawn'].includes(item.style)?1:0];
  const value=item=>{
    const [, ,base,step]=stats[stat(item)];
    return base+(item.rank-1)*step;
  };
  const pick=list=>list[Math.floor(Math.random()*list.length)];
  const prefixPool=item=>Object.keys(prefixes).filter(k=>prefixes[k].stat!==stat(item));
  function name(cls,item,t) {
    const type=armorTypes[proficiency[cls]],noun=type[item.slot]||catalog[item.slot].title;
    const adornment=item.prefix?t(...prefixes[item.prefix].title)+t('的',' '):'';
    const appearance=appearances[item.style];
    return adornment+t(...appearance)+t('',' ')+t(...noun);
  }
  function bonus(key,n,t) {
    const sign=key==='armor'||key==='cdr'?'−':'+';
    return t(...stats[key])+' '+sign+n+(key==='maxHp'?'':'%');
  }
  function add(result,key,n) { result[key]=(result[key]||0)+n; }
  function attributes(item) {
    const result={[stat(item)]:value(item)};
    if(item.slot==='armor' && item.armorType) add(result,armorTypes[item.armorType].trait,1+tier(item));
    if(item.prefix && tier(item)<3) add(result,prefixes[item.prefix].stat,1+tier(item));
    if(item.special && specialties[item.special] && tier(item)>=3)
      add(result,specialties[item.special].stat,specialties[item.special].amount*(tier(item)===4?1.5:1));
    return result;
  }
  // Rank dominates. Convert extra stats to equivalent growth steps so HP
  // and percentages are comparable, even when a bonus adds to the main stat.
  function score(item) {
    const extras=attributes(item);
    extras[stat(item)]-=value(item);
    let points=0;
    for(const [key,n] of Object.entries(extras)) points+=n/stats[key][3];
    return item.rank*10+Math.round(points);
  }
  function cleanupCandidates(gear,visible) {
    const best={};
    for(const item of [...Object.values(gear.worn),...visible])
      best[item.slot]=Math.max(best[item.slot]||0,score(item));
    return new Set(visible.filter(item=>score(item)<best[item.slot]));
  }
  function roll(cls,wave,kills,e,gear) {
    if(e.tier) return null;
    const first=kills===1;
    if(!first && !e.elite && !e.boss && Math.random()>=.11) return null;
    const step=Math.floor((wave-1)/5);
    // Bosses guarantee a high-rank item. Elites can roll epic gear at later waves.
    const rank=wave>5 && !first && !e.boss && !e.elite && step<6 && Math.random()<.10 ? 7 :
      Math.min(9,1+step+(e.boss?6:e.elite?3+(Math.random()<.35?1:0):Math.floor(Math.random()*2)));
    const available=slots(cls), slot=first?'weapon':pick(available);
    const creatureLooks={blackKnight:'blackKnight',lich:'lich',cultist:'cultist',goblin:'goblin',deepOne:'deepOne',skeleton:'skeleton',ogre:'blackKnight',orc:'goblin'};
    const style=first?'frost':creatureLooks[e.type]||pick(styles);
    const item={slot,style,rank};
    Object.defineProperty(item,'armorType',{value:proficiency[cls],enumerable:false,writable:true});
    if(tier(item)<3) item.prefix=pick(prefixPool(item));
    else item.special=pick(Object.keys(specialties));
    return item;
  }
  function parse(raw,armorType) {
    if(!raw || typeof raw.slot!=='string' || !Object.hasOwn(catalog,raw.slot) ||
      (raw.slot==='shield' && armorType!=='plate') || !styles.includes(raw.style) ||
      !Number.isInteger(raw.rank) || raw.rank<1 || raw.rank>9 ||
      (raw.armorType!==undefined && raw.armorType!==armorType)) return null;
    const item={slot:raw.slot,style:raw.style,rank:raw.rank};
    Object.defineProperty(item,'armorType',{value:armorType,enumerable:false,writable:true});
    if(tier(item)<3) {
      const pool=prefixPool(item);
      item.prefix=pool.includes(raw.prefix)?raw.prefix:pool[(styles.indexOf(item.style)+Object.keys(catalog).indexOf(item.slot))%pool.length];
    } else item.special=Object.hasOwn(specialties,raw.special)?raw.special:Object.keys(specialties)[raw.rank%Object.keys(specialties).length];
    return item;
  }
  function create(cls,saved) {
    const valid=slots(cls), gear={worn:{},bag:[],unread:0};
    Object.defineProperty(gear,'armorType',{value:proficiency[cls],enumerable:false,writable:true});
    for(const slot of valid) {
      const item=parse(saved?.worn?.[slot],gear.armorType);
      if(item?.slot===slot) gear.worn[slot]=item;
    }
    // Restore oldest first, retaining every distinct build and the highest rank of each variant.
    const limit=valid.length*styles.length*(Object.keys(prefixes).length+Object.keys(specialties).length);
    if(Array.isArray(saved?.bag)) for(const entry of saved.bag.slice(0,limit).reverse()) {
      store(gear,entry);
    }
    gear.unread=Math.min(gear.bag.length,Math.max(0,saved?.unread|0));
    return gear;
  }
  function store(gear,raw,notify=false) {
    const item=parse(raw,gear.armorType);
    if(!item) return false;
    const same=other=>other?.slot===item.slot && other.style===item.style && other.prefix===item.prefix && other.special===item.special;
    const worn=gear.worn[item.slot],i=gear.bag.findIndex(same);
    if((same(worn)&&worn.rank>=item.rank)||(i>=0&&gear.bag[i].rank>=item.rank)) return false;
    if(notify && (i<0 || i>=gear.unread)) gear.unread++;
    if(i>=0) gear.bag.splice(i,1);
    gear.bag.unshift(item);return true;
  }
  function swap(gear,slot,item) {
    if(item && (item.slot!==slot || item.armorType!==gear.armorType || !gear.bag.includes(item))) return false;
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
    const merge=values=>{for(const [k,n] of Object.entries(values)) add(result,k,n);};
    for(const item of Object.values(gear.worn)) merge(attributes(item));
    return result;
  }
  // Blessings own the baseline. Recompute equipment from it on every change,
  // avoiding accumulated rounding errors or HP gained by repeatedly swapping.
  function capture(p) {
    p.beforeGear=Object.fromEntries(Object.keys(stats).map(k=>[k,p[k]]));
  }
  function apply(p) {
    const amounts=totals(p.gear);
    for(const [k,n] of Object.entries(p.beforeGear)) {
      const x=amounts[k]||0;
      if(k==='maxHp') p[k]=n+x;
      else if(k==='crit') p[k]=Math.min(1,n+x/100);
      else p[k]=n*(1+(k==='armor'||k==='cdr'?-x:x)/100);
    }
    p.hp=Math.min(p.hp,p.maxHp);
  }
  function look(p) {
    const outfit={...p.baseOutfit};
    for(const item of Object.values(p.gear.worn)) outfit[item.slot]=item.style;
    return outfit;
  }
  return {catalog,slots,colors,rarity,tier,stat,value,bonus,name,roll,create,store,swap,totals,capture,apply,look,
    armorTypes,proficiency,prefixes,appearances,specialties,attributes,score,cleanupCandidates};
})();
