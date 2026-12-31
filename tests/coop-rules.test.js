'use strict';
const assert=require('node:assert/strict');
const {createCoop,opposing}=require('../src/sim/coop');
const {CLS}=require('../src/sim/combat');
const noop=()=>{};
const coop=createCoop({
  DT:1/30,CLS,respawn:(_r,p)=>{p.dead=false;},brain:()=>({}),
  makePlayer:(r,name,cls,ws)=>{
    const p={id:r.nextId++,bot:!ws,ws,cls,name,hp:CLS[cls].hp,stun:0,freeze:0,slow:0,stunDR:0,kx:0,kz:0};
    r.players.push(p);return p;
  },updatePlayer:noop,confine:noop,separate:noop,damage:noop,updateZones:noop,updateProj:noop
});
function fight(){
  const r={players:[],nextId:1,ev:[],phase:'play'};
  coop.init(r);
  const hero=coop.seat(r,{},'mage','player');
  coop.begin(r,hero);
  for(let i=0;i<91;i++)coop.tick(r);
  assert.equal(r.coop.stage,'fight');
  assert.equal(new Set(r.players.filter(p=>!p.mob).map(p=>p.cls)).size,3);
  return r;
}
for(const result of ['wipe','timeout']){
  const r=fight();
  if(result==='timeout')r.roundT=.01;
  else for(const p of r.players)if(!p.mob)p.dead=true;
  coop.tick(r);
  assert.equal(r.coop.result,result);
  assert.equal(r.phase,'end');
  const summary=coop.state(r);
  assert(summary.durationMs>summary.combatMs&&summary.combatMs>0);
  coop.begin(r,r.players[0]);
  for(let i=0;i<120;i++)coop.tick(r);
  assert.deepEqual(coop.state(r),summary);
}
const r=fight(),[a,b]=r.players;
assert(!opposing(a,b));
assert(opposing(a,r.players[3]));
a.dead=true;a.hp=0;
for(const p of r.players)if(p.mob)p.dead=true;
coop.tick(r);
assert.equal(r.coop.cleared,1);
assert.equal(r.coop.stage,'rest');
assert.equal(a.dead,false);
assert.equal(a.hp,Math.ceil(CLS[a.cls].hp*.5));
console.log('PASS wipe, timeout, finality, party roles and revive between waves');

const {createArena,avoidSpecial}=require('../src/sim/arena');
const {ArenaBoss}=require('../public/models/arena-boss');
for(const [wave,first,follow] of [[3,'quake','slam'],[6,'gaze','echo'],[9,'cut','cross']]){
  const hit=[];
  const arena=createArena({DT:1/30,CLS,makePlayer:(r,name)=>{
    const p={name,id:3,stun:0,freeze:0,slow:0,stunDR:0};
    r.players.push(p);return p;
  },confine:noop,damage:(_,p)=>hit.push(p.id)});
  const team=[{id:1,cls:'knight',x:0,z:0,face:Math.PI},{id:2,cls:'mage',x:7,z:8,face:0}];
  const room={players:[...team],coop:{wave:wave-1},ev:[]};
  arena.next(room);
  const boss=room.players[2],tick=()=>arena.foe(room,boss,team);
  boss.hp=boss.maxHp*.71;tick();
  assert.equal(room.coop.warning,null);
  boss.hp=boss.maxHp*.7;tick();
  const mark=room.coop.warning;
  assert.equal(mark.id,first);
  assert(ArenaBoss.danger(mark,team[0])&&!ArenaBoss.danger(mark,team[1]));
  const bot={...team[0]};
  assert(avoidSpecial(mark,bot));
  if(mark.gaze)assert(!ArenaBoss.danger(mark,{...bot,face:bot.a}));
  else assert(Math.hypot(bot.mx,bot.mz)>.99);
  for(let i=0;i<90&&room.coop.warning===mark;i++)tick();
  assert.deepEqual(hit,[1]);
  const second=room.coop.warning;
  assert.equal(second.id,follow);
  if(mark.gaze)assert(second.z>0&&mark.z<0);
  if(mark.width)assert.equal(second.angle-mark.angle,Math.PI/2);
  for(let i=0;i<90&&room.coop.warning;i++)tick();
  assert.equal(room.coop.warning,null);assert.equal(boss.specialCD,14);
  boss.hp=boss.maxHp/2;tick();assert(room.coop.stage2&&boss.inv>1);
}
console.log('PASS wave 3/6/9 threshold, safe player, NPC avoidance, chained casts and phase II');
{
  const {spaceParty}=require('../src/sim/coop');
  const clip=p=>{
    const d=Math.hypot(p.x,p.z);
    if(d>13.5){p.x*=13.5/d;p.z*=13.5/d;}
  };
  for(const size of [3,4])for(const x of [0,13.5]){
    const team=Array.from({length:size},(_,i)=>({id:i+1,x,z:0,bot:i>0}));
    const ignore=[{id:5,x,z:0,mob:'guard'},{id:6,x,z:0,bot:true,dashT:.2},{id:7,x,z:0,dead:true}];
    const room={players:[...team,...ignore]};
    for(let i=0;i<12;i++)spaceParty(room,clip);
    assert.equal(team[0].x,x);assert.equal(team[0].z,0);
    assert(ignore.every(p=>p.x===x&&p.z===0));
    for(const a of team){
      assert(Math.hypot(a.x,a.z)<=13.5001);
      for(const b of team)if(a!==b)assert(Math.hypot(a.x-b.x,a.z-b.z)>1.55);
    }
  }
  console.log('PASS arena and Moonfall party spacing at center and rim, even on exact overlap');
}

{
  const room=fight(),[lead,fill]=room.players;
  assert.equal(room.coop.humans,1);
  assert.equal(fill.fillDamage,.92);assert.equal(lead.fillDamage,undefined);
  coop.leave(room,lead);
  assert.equal(lead.fillDamage,undefined);
  assert.equal(room.coop.humans,1);
  room.roundT=.01;coop.tick(room);
  assert.equal(room.coop.usedSub,true);
  console.log('PASS original count and fill multiplier frozen on takeover');
}
