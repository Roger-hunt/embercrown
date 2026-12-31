'use strict';
// Private, server-owned encounters. No client inventory, damage or result input.
const { randomUUID } = require('node:crypto');
const teamSize=3;
const kit=require('./coop-build');
const {createArena}=require('./arena');
const opposing=(a,b)=>!!a.mob!==!!b.mob;
const party=r=>r.players.filter(p=>!p.mob);
// Teammates have wider silhouettes than their combat hitboxes. Solve this
// separately so it never enlarges attack ranges or enemy collisions.
const partyGap=1.6;
function spaceParty(room,confine){
  const team=room.players.filter(p=>!p.mob&&!p.dead&&!(p.dashT>0));
  // At most four members. Repeat for chains, e.g. two followers behind a healer.
  for(let pass=0;pass<3;pass++){
    let changed=false;
    for(let i=1;i<team.length;i++)for(let j=0;j<i;j++){
      const a=team[i],b=team[j],dx=a.x-b.x,dz=a.z-b.z,d=Math.hypot(dx,dz);
      if(d>=partyGap-.001)continue;
      // Stable fallback even when both were revived on the exact same spot.
      const nx=d>.001?dx/d:(a.id>b.id?1:-1),nz=d>.001?dz/d:0;
      const gap=partyGap-d;
      // A follower must yield instead of pushing a player off a safe glyph.
      const share=a.bot===b.bot ? .5 : a.bot ? 1 : 0;
      if(share){a.x+=nx*gap*share;a.z+=nz*gap*share;confine(a);}
      if(share<1){b.x-=nx*gap*(1-share);b.z-=nz*gap*(1-share);confine(b);}
      // A wall or pillar can cancel a shove in the normal direction. Give
      // the blocked bot a small tangential step to break the deadlock.
      if((a.bot||b.bot)&&Math.hypot(a.x-b.x,a.z-b.z)<partyGap-.01){
        const p=a.bot?a:b,step=(p.id%2?1:-1)*Math.min(.12,gap);
        p.x-=nz*step;p.z+=nx*step;confine(p);
      }
      changed=true;
    }
    if(!changed)break;
  }
}
function createCoop(api){
  const {DT,CLS,makePlayer,brain,respawn,updatePlayer,confine,separate,damage,updateZones,updateProj}=api;
  const arena=createArena(api);
  const moon=require('./moon').createMoon(api);
  function init(r,dungeon=false){
    r.coop={stage:'waiting',wave:0,host:0,cleared:0,left:0,warning:null};
    if(dungeon)Object.assign(r.coop,{dungeon:true,tier:0});
    r.critters=[]; r.critterTimers=[]; r.roundT=0;
  }
  function seat(r,ws,cls,name,ticket){
    const c=r.coop;
    let p;
    if(c.stage==='waiting'){
      if(r.players.length>=teamSize)return null;
      p=makePlayer(r,name,cls,ws);
      if(!c.host)c.host=p.id;
      p.x=[0,-2.6,2.6].find(x=>!r.players.some(q=>q!==p&&q.x===x));p.z=5;p.a=p.face=Math.PI;
    }else{
      p=party(r).find(q=>q.bot&&q.ticket&&q.ticket===ticket);
      if(!p||c.stage==='end')return null;
      Object.assign(p,{ws,bot:false,ai:null,seq:0,mx:0,mz:0,pend:0,chargeTgId:0,lastAct:Date.now(),afkWarn:0});
    }
    p.ticket=randomUUID();p.kitDirty=true;
    r.rosterDirty=true;
    return p;
  }
  function leave(r,p){
    const c=r.coop;
    if(c.stage==='waiting')r.players=r.players.filter(q=>q!==p);
    else {
      if(c.stage!=='end')r.usedSub=true;
      Object.assign(p,{ws:null,bot:true,ai:brain(),mx:0,mz:0,pend:0,chargeTgId:0});
    }
    if(c.stage!=='end'&&c.host===p.id)c.host=r.players.find(q=>!q.bot)?.id||0;
    r.rosterDirty=true;
  }
  function begin(r,p){
    const c=r.coop;
    if(!c||c.host!==p.id||c.stage!=='waiting')return;
    // Lock composition before AI takes seats. Disconnecting never increases
    // a player seat's damage or changes the initial player count.
    c.humans=r.players.length;
    for(const cls of ['knight','ranger','mage']){
      if(r.players.length===teamSize)break;
      if(r.players.some(q=>q.cls===cls))continue;
      makePlayer(r,{knight:'洛铎',ranger:'弥叶',mage:'星火'}[cls],cls,null);
    }
    for(const q of party(r)){
      if(!q.ticket)q.fillDamage=c.humans===1 ? (c.dungeon ? .88 : .92) : .82;
      kit.configure(q,c.tier||0);q.kitDirty=true;
    }
    r.elapsedTicks=r.fightTicks=0;
    r.humanAct=Date.now();
    if(c.dungeon)return moon.begin(r);
    r.roundT=600;
    c.stage='rest';c.left=3;r.rosterDirty=true;
    r.players.forEach((q,i)=>{
      q.x=(i-1)*2.6;q.z=q.cls==='knight'?3:5;q.a=q.face=Math.PI;q.prot=0;q.pend=0;
      r.ev.push({e:'spawn',id:q.id});
    });
  }
  function finish(r,result){
    r.coop.usedSub=!!r.usedSub;
    r.coop.durationMs=Math.round(r.elapsedTicks*DT*1000);
    r.coop.combatMs=Math.round(r.fightTicks*DT*1000);
    r.coop.stage='end';r.coop.result=result;r.phase='end';r.rosterDirty=true;
    for(const p of r.players){p.moving=false;p.cast=0;p.spinUltT=0;p.dashT=0;}
    r.coop.warning=null;r.coop.cast=null;r.proj=[];r.zones=[];
  }
  function tick(r){
    const c=r.coop;
    if(c.stage==='end'||c.stage==='waiting'){
      for(const p of r.players)p.pend=0;
      return;
    }
    r.elapsedTicks++;
    if(c.stage==='fight'&&(!c.dungeon||r.moon.combat))r.fightTicks++;
    if(c.dungeon)return moon.tick(r,finish);
    if(c.stage==='rest'){
      for(const p of r.players){p.pend=0;p.moving=false;}
      if((c.left-=DT)<=0)arena.next(r);
      return;
    }
    r.roundT-=DT;
    const team=party(r);
    for(const p of team)if(!p.dead)updatePlayer(r,p);
    updateProj(r);updateZones(r);
    for(const m of r.players)if(m.mob&&!m.dead)arena.foe(r,m,team);
    separate(r);
    if(team.every(p=>p.dead))return finish(r,'wipe');
    if(!r.players.some(p=>p.mob&&!p.dead)){
      if(c.wave%3===0)kit.reward(r,'wave'+c.wave);
      c.cleared=c.wave;
      if(c.wave===arena.total)return finish(r,'win');
      c.stage='rest';c.left=4;c.warning=c.cast=null;
      r.proj=[];r.zones=[];
      for(const p of team){
        const max=p.maxHp||CLS[p.cls].hp,hp=p.dead?max*.5:p.hp+max*.25;
        const {x,z,face}=p;
        respawn(r,p);
        Object.assign(p,{x,z,face,a:face,hp:Math.min(max,Math.ceil(hp)),prot:0,
          wallT:0,spinUltT:0,pend:0,moving:false});
      }
      spaceParty(r,confine);
    }else if(r.roundT<=0)finish(r,'timeout');
  }
  function state(r){
    const c=r.coop;
    if(c.dungeon)return {...c,left:Math.ceil(c.left),world:moon.snapshot(r)};
    return {...c,left:Math.ceil(c.left),total:arena.total,upcoming:c.stage==='rest'?arena.upcoming(c.wave):undefined,remaining:r.players.filter(q=>q.mob&&!q.dead).length};
  }
  return {init,seat,leave,begin,tick,state,moon};
}
module.exports={createCoop,opposing,teamSize,spaceParty};
