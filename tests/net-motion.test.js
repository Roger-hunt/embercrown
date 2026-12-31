'use strict';
const assert=require('node:assert/strict');
const {createNetMotion}=require('../public/models/net-motion');

// A 30 Hz authoritative actor at constant speed. The return link stalls
// every second, then delivers the backlog in order. Render at 60 Hz.
function run(burst){
  const clock=createNetMotion(),dt=1/60;
  let offset,latest,seq=0,lastArrival=0,oldTime,newTime;
  const old={stops:0,maxStep:0},current={stops:0,maxStep:0};
  for(let frame=0;frame<1200;frame++){
    const now=frame*dt;
    for(;;){
      const ts=seq/30;
      const arrival=Math.max(lastArrival,ts+.03+(seq%30===15?burst:0));
      if(arrival>now)break;
      lastArrival=arrival;latest=ts;
      const off=ts-arrival;
      offset=offset===undefined?off:offset+(off-offset)*.05;
      clock.observe(ts,arrival,seq++);
    }
    if(latest===undefined)continue;
    const a=Math.min(latest+.01,now+offset-.1),b=clock.sample(now);
    if(frame>60){
      for(const [log,delta] of [[old,a-oldTime],[current,b-newTime]]){
        if(delta<.001)log.stops++;
        log.maxStep=Math.max(log.maxStep,Math.round(delta*10000)/10);
      }
      assert(b>=newTime&&b<=latest+.01001);
    }
    oldTime=a;newTime=b;
  }
  console.log('burst',burst*1000,'ms, frames stalled / peak timeline step (ms)',{old,current});
  assert(current.maxStep<=19.1);
  if(burst)assert(current.stops<old.stops);
  else assert.equal(current.stops,0);
}
run(0);run(.11);run(.15);

// Position snapshots lag intent by 60 ms. No server knockback. An ordinary
// hit used to pull the local player backwards for .4 seconds on each hit.
const clock=createNetMotion(),lp={x:0,z:0},dt=.01;
let oldX=0,oldMax=0,newMax=0,sx=0;
for(let frame=0;frame<300;frame++){
  const now=frame*dt,moving=frame<200,dx=moving?.07:0;
  if(frame%3===0)clock.send(frame,now);
  if(frame>=6&&frame%3===0){
    sx=Math.min(frame-6,200)*.07;
    assert(Math.abs(clock.observe(now-.03,now,frame-6)-60)<1e-6);
  }
  const hit=frame%80<40;
  lp.x+=dx;clock.walk(dx,0);oldX+=dx;
  clock.reconcile(lp,sx,0,dt,hit,moving);
  const allow=hit?0:moving?.9:.04,d=oldX-sx;
  if(Math.abs(d)>allow)oldX-=Math.sign(d)*(Math.abs(d)-allow)*(1-Math.exp(-(hit?14:6)*dt));
  const expected=Math.min(frame+1,200)*.07;
  oldMax=Math.max(oldMax,Math.abs(oldX-expected));newMax=Math.max(newMax,Math.abs(lp.x-expected));
}
console.log('60 ms scripted return, max walk error (m)',{old:oldMax,current:newMax});
assert(newMax<.05&&oldMax>.35);
clock.resetWalk();
clock.reconcile(lp,lp.x-1,0,dt,true,true);
assert(lp.x<13.9,'server knockback still reconciles');
clock.observe(60,70,301);
assert(Math.abs(clock.sample(70)-59.925)<.001,'resume resets the clock');

const {turnNow}=require('../public/models/net-motion');
assert(turnNow(0,1,1,0)&&turnNow(0,1,0,-1)&&!turnNow(0,1,.1,1));
const trace=createNetMotion(()=>({mode:'moon'}));
for(let i=0;i<=2700;i++){
  const now=i/60;
  if(i%2===0){
    trace.send(i,now-.06,4);trace.send(i+1,now-.04,2);
    trace.observe(now,now,i+1);
  }
  if(i<=480||i>490)trace.sample(now);
}
const log=trace.report();
assert(log.recent.length<=30&&log.recent.length>=29);
assert.equal(log.recent.at(-1).ackMs,60);
assert.equal(log.recent.at(-1).actions,6);
assert.equal(log.incidents.length,1);
assert.equal(log.incidents[0].after.length,3);
assert(log.incidents[0].before.at(-1).frameMs>=180);
console.log('PASS turn edge, cumulative ACK latency, 30s window and preserved stall');
