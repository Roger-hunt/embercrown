'use strict';
// Drives a party via movement + skill inputs only. Also injected into browser smoke tests.
function driveMoon(w,list,id){
  const c=w.coop,m=c.world;
  if(!m||c.stage!=='fight')return {};
  const all=w.p.map(([id,x,z,a,hp])=>({id,x,z,a,hp,...list.find(p=>p.id===id)}));
  const me=all.find(p=>p.id===id),host=all.find(p=>p.id===c.host);
  if(!me||!me.hp)return {};
  const d=q=>Math.hypot(q.x-me.x,q.z-me.z);
  const priority=q=>d(q)+(q.mob==='stalker'?-100:q.mob==='pin'?-60:0);
  const tg=all.filter(p=>p.mob&&p.hp>0).sort((a,b)=>priority(a)-priority(b))[0];
  let q,stop=.45;
  if(m.song)q=m.song.safe.map(i=>m.moons[i]).sort((a,b)=>d(a)-d(b))[0];
  else if(m.flower?.target===id)q=m.flower.goal;
  else if(m.combat){
    if(m.pools.some(o=>d(o)<o.r+.4))q={x:0,z:0};
    else{q=tg;stop=me.c===0?1.65:6;}
  }else if(me!==host){q=host;stop=2;}
  else if(m.entry)q={x:0,z:0};
  else if(m.room==='grove'&&!m.done.grove)q=m.stones[m.puzzle];
  else q=m.doors.find(p=>p.to!=='lesson'||!m.done.lesson);
  let move=q&&d(q)>stop?1:0;
  const to=t=>Math.atan2(t.x-me.x,t.z-me.z),a=tg?to(tg):q?to(q):0;
  let dir=q?to(q):0;
  if(move&&['gate','court','west','east','stairs'].includes(m.room)){
    for(const s of [-1,1]){
      const o={x:s*m.radius*.52,z:m.room==='court'?3:1.5};
      if(d(o)<2&&Math.cos(to(o)-dir)>.5)dir+=Math.sin(to(o)-dir)>0?-1.3:1.3;
    }
  }
  return {mx:Math.sin(dir)*move,mz:Math.cos(dir)*move,a,b:tg?7|(!move&&d(tg)<(me.c===0?3:10)?32:0):0,ax:tg?.x||0,az:tg?.z||0};
}
module.exports=driveMoon;
