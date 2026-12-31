'use strict';
// Offline saves are editable. A preset is a request for a legal loadout in
// this private room, never proof of ownership or a permanent reward claim.
const {RunGear:G}=require('../../public/models/run-gear');
const {Talents}=require('../../public/models/talents');
const {CLS}=require('./combat');
const {randomInt}=require('node:crypto');

function preset(cls,input){
  const ranks=Talents.valid(input?.r,9)?input.r.slice():[0,0];
  const worn={},temper={},slots=G.slots(cls);
  for(const entry of Array.isArray(input?.g)?input.g.slice(0,slots.length):[]){
    if(!Array.isArray(entry))continue;
    const [slot,style,rank,quality,affix,level,source]=entry;
    if(!slots.includes(slot)||worn[slot]||typeof style!=='string'||!Number.isSafeInteger(rank)||rank<1||
      !Number.isInteger(quality)||quality<0||quality>4||!Number.isInteger(level)||level<0||level>5)continue;
    const item={slot,style,rank,armorType:G.proficiency[cls],source:typeof source==='string'?source:''};
    if(quality)item.quality=quality;
    if(typeof affix==='string')item.special=item.prefix=affix;
    worn[slot]=item;temper[slot]=level;
  }
  const gear=G.create(cls,{worn,temper});
  G.reconcile(gear,ranks);
  return {ranks,count:Object.keys(gear.worn).length,raw:G.totals(gear),drops:[]};
}
function configure(p,tier){
  const b=p.build;
  if(!b)return;
  // Compress the solo curve. Life is flat, all other fields are percentages.
  const cap=6+2*tier;
  const limits={maxHp:cap*2,dmgMul:cap,atkMul:cap,crit:cap/2,cdr:cap,armor:cap,speed:cap/2};
  b.stats={};
  for(const [k,max] of Object.entries(limits)){
    const v=Math.min(max,Math.round((b.raw[k]||0)*.5));
    if(v)b.stats[k]=v;
  }
  for(const d of b.drops)b.stats[d.key]=(b.stats[d.key]||0)+d.amount;
  p.hp=p.maxHp=CLS[p.cls].hp+(b.stats.maxHp||0);
}
function brief(p){
  const {ranks,count,drops,stats}=p.build;
  return {t:'coopKit',ranks,count,drops,stats};
}
// One room-bound charm per cleared encounter and original human seat.
// Reconnect and roster refresh only replay the same private summary.
function reward(room,source,roll=randomInt){
  if(room.coop.stage!=='fight')return;
  const keys=['dmgMul','armor','cdr','crit','atkMul'];
  for(const p of room.players){
    const b=p.build;
    if(!b||!p.ticket||b.drops.some(d=>d.source===source))continue;
    const key=keys[roll(keys.length)],amount=key==='crit'?1:2;
    b.drops.push({source,key,amount});
    b.stats[key]=(b.stats[key]||0)+amount;
    p.kitDirty=true;
  }
}
function heal(room,p,percent,radius=0){
  for(const q of room.players){
    if(q.dead||q.mob||(!radius&&p!==q)||Math.hypot(q.x-p.x,q.z-p.z)>radius)continue;
    const max=q.maxHp||CLS[q.cls].hp;
    const amount=Math.min(max-q.hp,Math.ceil(max*percent/100));
    if(amount>0){
      p.healing=(p.healing||0)+amount;q.hp+=amount;
      room.ev.push({e:'heal',id:q.id,v:amount,priest:p.id});
    }
  }
}
// Co-op versions of the two talent branches use the network ability set.
function onSkill(room,p,action){
  if(!p.build)return;
  const [left,right]=p.build.ranks;
  if(action==='wall'){
    if(left>=2)p.judgment=true;
    if(left>=3)heal(room,p,6,8);
  }
  if(action==='spin'){
    if(left===4)heal(room,p,2,8);
    if(right===4)p.res=Math.min(100,p.res+8);
  }
  if(action==='roll'){
    if(right>=2)for(const q of room.players)if(q.mob&&!q.dead&&Math.hypot(q.x-p.x,q.z-p.z)<=4)q.slow=Math.max(2,q.slow||0);
    if(right>=3)p.venom=room.time+3;
  }
  if(action==='blink'&&left)p.ward=room.time+2;
  if(action==='nova'&&left>=3)heal(room,p,5,8);
}
function attackBonus(room,p,t,kind){
  if(!p.build)return 1;
  const [left,right]=p.build.ranks;
  if(kind==='slash'){
    if(right)p.res=Math.min(100,p.res+4);
    if(right>=2&&(p.strikes=(p.strikes||0)+1)%3===0)heal(room,p,3);
  }
  if(kind==='cleave'&&right>=3&&p.charged){
    p.cd.dodge=Math.max(0,p.cd.dodge-2);p.charged=false;
  }
  if(kind==='arrow'){
    const range=Math.hypot(t.x-p.x,t.z-p.z);
    if(left&&range>8){
      p.res=Math.min(100,p.res+3);
      if(left===4&&(p.precision=(p.precision||0)+1)%4===0){p.cd.q=0;p.freeFan=true;}
    }
    if(right&&range<=4){
      p.cd.dodge=Math.max(0,p.cd.dodge-.3);
      if(right===4){p.guard=room.time+1.2;p.res=Math.min(100,p.res+5);return 1.2;}
    }
  }
  if(kind==='fire'){
    if(right)(t.marks??=new Map()).set(p.id,room.time+4);
    if(left===4&&t.freeze>0&&!(p.renew>room.time)){
      heal(room,p,3,8);p.ward=room.time+2;p.renew=room.time+3;
    }
  }
  if(kind==='meteor'&&right>=2&&t.marks?.get(p.id)>room.time){
    t.marks.delete(p.id);
    if(right>=3&&p.siphon!==room.time){heal(room,p,4);p.res=Math.min(100,p.res+8);p.siphon=room.time;}
    return 1.4;
  }
  if(kind==='inferno'&&right===4){
    (t.marks??=new Map()).set(p.id,room.time+4);
    return 1.18;
  }
  return 1;
}
module.exports={preset,configure,brief,reward,onSkill,attackBonus};
