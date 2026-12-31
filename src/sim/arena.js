'use strict';
// Private arena dungeon. The exact third-cycle windups and hit tests also run in the solo client.
const {ArenaBoss}=require('../../public/models/arena-boss');
const stages=[
  ['goblin','goblin','goblin','goblin','goblin'],
  ['orc','goblin','orc','goblin','orc'],
  ['ogre'],
  ['skeleton','goblin','orc','goblin','skeleton'],
  ['cultist','orc','goblin','goblin','orc','cultist'],
  ['lich'],
  ['skeleton','orc','orc','orc','skeleton'],
  ['cultist','orc','goblin','orc','goblin','orc','cultist'],
  ['blackKnight']
];
const units={
  goblin:{name:'哥布林',radius:.45,hp:82,speed:5.2,reach:1.45,hit:9},
  orc:{name:'兽人蛮兵',radius:.85,hp:175,speed:3.7,reach:1.9,hit:17},
  skeleton:{name:'骷髅弓手',radius:.5,hp:96,speed:3.6,reach:12,hit:10,shot:'arrow'},
  cultist:{name:'暗影术士',radius:.5,hp:125,speed:3.2,reach:11,hit:14,shot:'orb'},
  ogre:{name:'碎岩食人魔',radius:1.7,hp:2200,speed:3.6,reach:3.7,hit:24,boss:true},
  lich:{name:'枯冠巫妖',radius:1.1,hp:2300,speed:3.2,reach:12,hit:15,boss:true},
  blackKnight:{name:'「黑暗骑士」格雷塔',radius:1.2,hp:2900,speed:4.5,reach:3.2,hit:22,boss:true}
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
function createArena({DT,CLS,makePlayer,confine,damage,shoot,addZone}){
  function spawn(r,kind,x,z){
    const u=units[kind],m=makePlayer(r,u.name,'knight',null);
    Object.assign(m,{mob:kind,type:kind,radius:u.radius,hp:u.hp,maxHp:u.hp,x,z,
      face:0,prot:0,cool:.4,ai:null,stationary:!!u.boss,spawnT:0,state:'chase',spellCD:2,turn:0});
    confine(m);
    return m;
  }
  function next(r){
    const c=r.coop, wave=stages[c.wave++];
    r.players=r.players.filter(p=>!p.mob);
    Object.assign(c,{stage:'fight',left:0,cast:null,stage2:false,warning:null});
    wave.forEach((kind,i)=>spawn(r,kind,(i-(wave.length-1)/2)*2.6,-6-i%2*1.4));
    r.rosterDirty=true;
  }
  function step(m,a,length){
    m.x+=Math.sin(a)*length;m.z+=Math.cos(a)*length;m.moving=true;confine(m);
  }
  function attack(r,m,k='strike'){
    r.ev.push({e:'atk',id:m.id,k,a:m.face});
  }
  function special(r,m,target,previous){
    if(previous?.gaze){
      const spot=ArenaBoss.blink({...m,r:m.radius},target,p=>{p.radius=p.r;confine(p);});
      m.x=spot.x;m.z=spot.z;
    }
    const w=r.coop.warning=ArenaBoss.lock(m,target,previous);
    m.face=w.width?w.angle:angle(m,target);
  }
  function resolve(r,m,target,team,w){
    if((w.left-=DT)>0)return;
    for(const p of team){
      if(p.dead)continue;
      if(!ArenaBoss.danger(w,p)){p.handled=(p.handled||0)+1;continue;}
      const hit=w.gaze?(p.maxHp||CLS[p.cls].hp)*(w.follow?.2:.3):units[m.mob].hit*1.15;
      damage(r,p,hit,m,{sk:1,kb:w.gaze?0:4,fx:m.x,fz:m.z});
    }
    attack(r,m);
    r.ev.push({e:'arenaImpact',id:m.id,k:w.id,x:w.x,z:w.z});
    if(!w.follow){
      special(r,m,team.find(p=>!p.dead)||target,w);
    }else{
      r.coop.warning=null;
      m.specialCD=m.hp<=m.maxHp*.5?10:14;
      m.spellCD=Math.max(m.spellCD,1.2);
      if(w.gaze)m.summonLock=3;
    }
  }
  function zone(r,m,k,x,z,radius,delay,damage){
    const o={x,z,radius:.1};confine(o);
    addZone(r,m,k,o.x,o.z,{delay,r:radius,dmg:damage,kb:4});
  }
  function windup(r,m,q){
    const lich=m.mob==='lich',ogre=m.mob==='ogre',d=distance(m,q);
    let k,duration;
    if(lich){
      k=['ring','blast','summon','blink'][m.turn++%4];
      if(k==='summon'&&(m.summonLock||r.players.some(p=>p.mob&&!p.dead&&p!==m)))k='ring';
      duration=.8;
    }else if(ogre){
      k=m.stage2&&m.turn%2===0?'rock':d<5.6?'smash':'cwind';
      m.turn++;duration=k==='smash'?1:k==='rock'?.9:.85;
    }else{
      k=m.turn++%2?'wave':d<4.5?'cleave':'cwind';
      duration=k==='wave'?.75:k==='cleave'?.62:.72;
    }
    const cast=r.coop.cast={k,left:duration,duration,x:m.x,z:m.z,a:m.face};
    if(k==='cwind')Object.assign(cast,{length:ogre?17:16,width:2*(m.radius+(ogre?1:1.05))});
    if(k==='smash')zone(r,m,'rock',m.x,m.z,5.8,1,30);
    if(k==='rock')for(let i=0;i<6;i++)
      zone(r,m,'rock',q.x+(i?Math.random()*14-7:0),q.z+(i?Math.random()*14-7:0),2.6,1.05+i*.2,20);
  }
  function release(r,m,q,c){
    r.coop.cast=null;
    const k=c.k,ogre=m.mob==='ogre',enr=m.stage2;
    const orb=(a,speed,life)=>shoot(r,m,m.mob==='lich'?'venom':'orb',a,{speed,life,dmg:units[m.mob].hit,sk:1});
    attack(r,m);
    m.spellCD=enr?1.6:2.4;
    if(k==='cwind'){
      m.rush={a:c.a,left:ogre?.68:.56,speed:ogre?25:27,hit:new Set()};
    }else if(k==='cleave'){
      for(const t of r.players)if(!t.dead&&!t.mob&&distance(m,t)<5.1&&Math.cos(angle(m,t)-c.a)>Math.cos(1.45))
        damage(r,t,27.5,m,{sk:1,kb:12,fx:m.x,fz:m.z});
      if(enr)zone(r,m,'hex',m.x+Math.sin(c.a)*2.8,m.z+Math.cos(c.a)*2.8,3.1,.75,20);
    }else if(k==='wave'){
      const n=enr?2:1;
      for(let i=-n;i<=n;i++)orb(c.a+i*.22,10.5,3.4);
    }else if(k==='ring'){
      const n=enr?18:12;
      for(let i=0;i<n;i++)orb(c.a+i*Math.PI*2/n,7.5,4.5);
    }else if(k==='blast'){
      for(let i=0;i<(enr?6:4);i++)zone(r,m,'hex',q.x+(i?Math.random()*10-5:0),q.z+(i?Math.random()*10-5:0),2.8,.9+i*.3,18);
    }else if(k==='summon'){
      m.summonLock=3;
      for(const i of [-1,0,1])spawn(r,i?'goblin':'skeleton',m.x+2*i,m.z+2);
      r.rosterDirty=true;
    }else if(k==='blink'){
      const a=Math.random()*Math.PI*2;
      m.x=Math.sin(a)*12;m.z=Math.cos(a)*12;confine(m);m.face=angle(m,q);
      for(let i=-2;i<=2;i++)orb(m.face+i*.2,9,4);
    }
  }
  function boss(r,m,team,q,u){
    const c=r.coop,lich=m.mob==='lich';
    if(c.warning){resolve(r,m,q,team,c.warning);return;}
    if(c.cast){
      const cast=c.cast;
      if((cast.left-=DT)<=0)release(r,m,q,cast);
      return;
    }
    if(m.rush){
      const dash=m.rush;
      step(m,dash.a,dash.speed*Math.min(DT,dash.left));
      for(const p of team)if(!p.dead&&!dash.hit.has(p)&&distance(m,p)<m.radius+(m.mob==='ogre'?1:1.05)){
        dash.hit.add(p);damage(r,p,30,m,{sk:1,kb:15,fx:m.x,fz:m.z});
      }
      if((dash.left-=DT)<=0||Math.hypot(m.x,m.z)>=24-m.radius-.3){
        if(m.stage2&&m.mob==='blackKnight')zone(r,m,'hex',m.x,m.z,3.4,.8,22);
        m.rush=null;
      }
      return;
    }
    if(!m.stage2&&m.hp<=m.maxHp*.5){
      c.stage2=m.stage2=true;m.inv=1.2;
      r.ev.push({e:'slam',id:m.id,x:m.x,z:m.z,r:6});
      for(const p of team)if(!p.dead&&distance(m,p)<6){
        const a=angle(m,p);p.kx+=12*Math.sin(a);p.kz+=12*Math.cos(a);
      }
    }
    if(m.inv>0){m.inv=Math.max(0,m.inv-DT);return;}
    if(ArenaBoss.ready(m,2,DT)){special(r,m,q);return;}
    m.face=angle(m,q);
    if((m.spellCD-=DT)<=0){windup(r,m,q);return;}
    const d=distance(m,q);
    if(d>u.reach-.6)step(m,m.face,u.speed*(m.stage2&&!lich?1.25:1)*DT);
    else if(lich&&d<7)step(m,m.face+Math.PI,u.speed*DT);
    if(!m.cool&&d<=(lich?20:u.reach)){
      attack(r,m);
      if(lich)shoot(r,m,'venom',m.face,{speed:12,life:3,dmg:u.hit*.24,sk:1});
      else damage(r,q,u.hit*.55,m,{kb:5,fx:m.x,fz:m.z});
      m.cool=m.stage2?1.05:1.4;
    }
  }
  function foe(r,m,team){
    const u=units[m.mob];
    m.moving=false;
    for(const key of ['stun','freeze','slow','stunDR','cool'])m[key]=Math.max(0,m[key]-DT);
    let q,best=Infinity;
    for(const t of team)if(!t.dead){
      const score=distance(t,m)-(t.cls==='knight'?2:0);
      if(score<best){q=t;best=score;}
    }
    if(!q)return;
    if(u.boss)return boss(r,m,team,q,u);
    m.x+=m.kx*DT;m.z+=m.kz*DT;m.kx*=.84;m.kz*=.84;confine(m);
    if(m.stun||m.freeze)return;
    m.face=angle(m,q);
    if(distance(m,q)>u.reach)step(m,m.face,u.speed*DT*(m.slow?.5:1));
    else if(!m.cool){
      attack(r,m);
      if(u.shot)shoot(r,m,u.shot,m.face,{speed:13,life:2,dmg:u.hit,sk:1});
      else damage(r,q,u.hit,m);
      m.cool=u.shot?2.25:1.55;
    }
  }
  return {next,foe,total:stages.length,upcoming:i=>stages[i]};
}
// Substitute players keep the existing combat AI except during locked mechanics.
function avoidSpecial(w,p){
  if(!w)return false;
  const a=angle(w,p);
  p.pend=0;p.mx=p.mz=0;
  if(w.gaze){p.a=a;return true;}
  const d=distance(w,p);
  if(w.width){
    const side=(p.x-w.x)*Math.cos(w.angle)-(p.z-w.z)*Math.sin(w.angle);
    if(Math.abs(side)<w.width/2+.8){
      p.mx=Math.cos(w.angle)*Math.sign(side||1);p.mz=-Math.sin(w.angle)*Math.sign(side||1);
    }
  }else if(d<w.radius+.8&&(!w.inner||d>w.inner-.8)){
    const dir=w.inner&&d<(w.inner+w.radius)/2?-1:1;
    p.mx=dir*Math.sin(a);p.mz=dir*Math.cos(a);
  }
  return true;
}
module.exports={createArena,avoidSpecial};
