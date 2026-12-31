'use strict';
// Standalone test process. Use the server's actual room/physics functions,
// with no HTTP listeners, persistent database or real time between ticks.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const server=require.resolve('../server');
const source=fs.readFileSync(server,'utf8');
function section(a,b){
  const start=source.indexOf(a),end=source.indexOf(b,start);
  assert(start>=0&&end>start);
  return source.slice(start,end);
}
const {makeRoom,coop,DT,CLS_IDS,kit}=new Function('require',"'use strict';\n"+
  section('const MAX_PLAYERS =','const MAX_CONNECTIONS =')+section('const TICK =','function checkSecret')+section('const rooms = new Map()', 'function tickRoom(')+
  'return {makeRoom,coop,DT,CLS_IDS,kit};')(require('node:module').createRequire(server));
const drive=require('./moon-driver');
// Optional mistake scenario: hide two telegraphs from the driver only.
// The server still casts the song and resolves the flower normally.
const miss=process.argv.includes('--miss');
const award=kit.reward;
kit.reward=(room,source)=>award(room,source,n=>Math.floor(Math.random()*n));
function arena(w,list,id){
  const me=w.p.find(p=>p[0]===id);
  const dist=p=>Math.hypot(p[1]-me[1],p[2]-me[2]);
  const q=w.p.filter((p,i)=>list[i].mob&&p[4]>0).sort((a,b)=>dist(a)-dist(b))[0];
  if(!q||!me[4])return {};
  const mark=w.coop.warning;
  if(mark?.gaze)return {a:Math.atan2(me[1]-mark.x,me[2]-mark.z)};
  const a=Math.atan2(q[1]-me[1],q[2]-me[2]),walk=dist(q)>(me[6]===0?1.8:8)?1:0;
  let mx=Math.sin(a)*walk,mz=Math.cos(a)*walk;
  if(mark?.width){
    const side=Math.cos(mark.angle)*(me[1]-mark.x)-Math.sin(mark.angle)*(me[2]-mark.z);
    const dir=Math.abs(side)<2.8?Math.sign(side||1):0;
    mx=Math.cos(mark.angle)*dir;mz=-Math.sin(mark.angle)*dir;
  }
  return {a,mx,mz,b:7,ax:q[1],az:q[2]};
}
function run(seed,n,tier,lead,geared){
  let rng=seed;
  Math.random=()=>((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/4294967296);
  const moon=tier>=0,r=makeRoom('TEST',0);
  coop.init(r,moon);if(moon)r.coop.tier=tier;
  const party=[];
  for(let i=0;i<n;i++){
    const cls=CLS_IDS[(lead+i)%3],p=coop.seat(r,{},cls,cls);
    const gear=['armor','weapon','headwear','cape'].map(slot=>[slot,'dawn',9,4,'storm',5]);
    p.build=kit.preset(cls,geared?{r:seed%2?[4,1]:[1,4],g:gear}:null);
    party.push(p);
  }
  coop.begin(r,party[0]);
  const c=r.coop;
  for(let frame=0;frame<30*720&&c.stage!=='end';frame++){
    if(c.stage==='quest'||c.stage==='retry')coop.moon.action(r,party[0],r.moon.visit,c.stage);
    if(frame%2===0&&c.stage==='fight'){
      const list=r.players.map(p=>({id:p.id,c:CLS_IDS.indexOf(p.cls),mob:p.mob}));
      const w={coop:coop.state(r),p:r.players.map((p,i)=>[p.id,p.x,p.z,p.face,p.hp,0,list[i].c])};
      if(miss&&moon&&w.coop.world.combat){
        w.coop.world.song=null;w.coop.world.flower=null;
      }
      for(const p of party){
        const input=(moon?drive:arena)(w,list,p.id);
        p.mx=input.mx||0;p.mz=input.mz||0;p.a=input.a||0;
        p.ax=p.ux=input.ax||0;p.az=p.uz=input.az||0;p.pend|=input.b||0;
      }
    }
    r.time+=DT;coop.tick(r);r.ev.length=0;
  }
  const team=r.players.filter(p=>!p.mob&&!p.healer);
  return {seed,n,tier,lead:CLS_IDS[lead],geared,result:c.result||'stuck',at:r.moon?.room||c.wave,
    sec:Math.round(r.time),fight:Math.round(r.fightTicks*DT),deaths:team.reduce((a,p)=>a+p.deaths,0),
    retries:moon?3-r.moon.retries:0,damage:Object.fromEntries(team.map(p=>[p.cls,p.dmg]))};
}
const repeats=Number(process.argv.slice(2).find(x=>x!=='--miss')||1);
assert(Number.isSafeInteger(repeats)&&repeats>0);
for(const geared of [false,true])for(let tier=miss?0:-1;tier<4;tier++)for(let n=1;n<=3;n++)
  for(let lead=0;lead<3;lead++)for(let i=0;i<repeats;i++)
    console.log(JSON.stringify(run(101+i,n,tier,lead,geared)));
