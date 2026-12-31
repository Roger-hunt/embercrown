'use strict';
// Presentation only. Combat and telegraphs always consume the newest server snapshot.
// Compare to the last SENT heading, including when a high-rate frame
// arrived too early to send. Analog drift should not trigger extra packets.
function turnNow(ax,az,bx,bz){
  const len=Math.hypot(ax,az)*Math.hypot(bx,bz);
  return len>.0225 && ax*bx+az*bz<len*.5;
}
function createNetMotion(context){
  let offset,latest,arrival,renderAt,frameAt,extra=0;
  let start,frames=0,maxFrame=0,maxGap=0,packets=0;
  let x=0,z=0,baseX=0,baseZ=0;
  const sent=new Map(),recent=[],incidents=[];
  let ackMax=0,ackCount=0,actions=0;
  function report(){return {recent:recent.slice(),incidents:incidents.slice()};}
  function record(now){
    const row={atMs:Math.round(now*1000),...stats,ackCount,actions,...context()};
    recent.push(row);
    while(recent.length>30||recent[0].atMs<row.atMs-30000)recent.shift();
    if(row.frameMs>=80||row.gapMs>=140||row.ackMs>=200){
      incidents.push({atMs:row.atMs,before:recent.slice(-6),after:[]});
      if(incidents.length>5)incidents.shift();
    }
    for(const i of incidents)if(row.atMs>i.atMs&&i.after.length<3)i.after.push(row);
    ackMax=ackCount=actions=0;
  }
  const stats={fps:0,frameMs:0,gapMs:0,hz:0,bufferMs:0};
  function resetWalk(){
    sent.clear();x=z=baseX=baseZ=0;
  }
  // Remember only ordinary walking since the acknowledged input. Never replay
  // abilities, knockback or corrections as if they were user input.
  function send(seq,now,buttons=0){
    if(context)actions|=buttons;
    sent.set(seq,{now,x,z});
    if(sent.size>64)sent.delete(sent.keys().next().value);
  }
  function walk(dx,dz){x+=dx;z+=dz;}
  function observe(ts,now,ack){
    const input=sent.get(ack);
    if(input){
      if(context){
        // A snapshot acknowledges all earlier inputs. Include coalesced edges.
        for(const [seq,item] of sent){
          if(seq>ack)break;
          ackMax=Math.max(ackMax,(now-item.now)*1000);ackCount++;sent.delete(seq);
        }
      }else sent.delete(ack);
      baseX=input.x;baseZ=input.z;
    }
    const gap=now-arrival,off=ts-now;
    if(arrival!==undefined)maxGap=Math.max(maxGap,gap);
    if(latest===undefined||gap>.5||ts<latest||Math.abs(off-offset)>.5){
      offset=off;extra=0;renderAt=undefined;
      if(latest!==undefined)resetWalk();
    }else{
      // Delay spikes must not pull the clock back. Retain a small cushion
      // after a burst, then decay it over several seconds.
      offset+=Math.max(-.003,Math.min(.003,(off-offset)*.06));
      extra=Math.min(.075,Math.max(extra*Math.exp(-gap/3),gap-(ts-latest)-.012));
    }
    latest=ts;arrival=now;packets++;
    return input?(now-input.now)*1000:null;
  }
  function sample(now){
    const dt=now-frameAt;
    if(start===undefined)start=now;
    if(frameAt!==undefined)maxFrame=Math.max(maxFrame,dt);
    frameAt=now;frames++;
    if(now-start>=1){
      stats.fps=Math.round(frames/(now-start));stats.frameMs=Math.round(maxFrame*1000);
      stats.hz=Math.round(packets/(now-start));
      stats.gapMs=Math.round(Math.max(maxGap,arrival===undefined?0:now-arrival)*1000);
      stats.bufferMs=Math.round((.075+extra)*1000);
      if(context){stats.ackMs=ackCount?Math.round(ackMax):null;record(now);}
      frames=packets=maxGap=maxFrame=0;start=now;
    }
    if(latest===undefined)return 0;
    const target=now+offset-.075-extra;
    if(renderAt===undefined||!(dt<.5))renderAt=target;
    else{
      const err=target-(renderAt+dt);
      renderAt+=dt*(1+Math.max(-.14,Math.min(.14,err*6)));
    }
    renderAt=Math.min(latest+.01,renderAt);
    return renderAt;
  }
  // Bound prediction when the connection stalls or the player runs into a unit.
  function reconcile(lp,sx,sz,dt,strong,moving){
    const dx=x-baseX,dz=z-baseZ,k=Math.min(1,1.1/(Math.hypot(dx,dz)||1));
    const ex=sx+dx*k-lp.x,ez=sz+dz*k-lp.z,d=Math.hypot(ex,ez);
    const allow=moving ? .14 : .04;
    if(d>allow){
      const f=(1-allow/d)*(1-Math.exp(-(strong?14:6)*dt));
      lp.x+=ex*f;lp.z+=ez*f;
    }
  }
  return {send,walk,observe,sample,resetWalk,reconcile,stats,report};
}
if(typeof module!=='undefined')module.exports={createNetMotion,turnNow};
