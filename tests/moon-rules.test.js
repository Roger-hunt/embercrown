'use strict';
const assert=require('node:assert/strict');
const {createCoop}=require('../src/sim/coop');
const {CLS}=require('../src/sim/combat');
const {world:W}=require('../public/pve/ruins-story');
const noop=()=>{};
const respawn=(r,p)=>Object.assign(p,{hp:CLS[p.cls].hp,dead:false});
const sim=createCoop({
  DT:1/30,CLS,respawn,brain:()=>({}),makePlayer(r,name,cls,ws){
    const p={id:r.nextId++,bot:!ws,name,cls,ws,stun:0,freeze:0,stunDR:0,slow:0,kx:0,kz:0};
    respawn(r,p);r.players.push(p);return p;
  },
  updatePlayer:noop,confine:noop,separate:noop,updateProj:noop,updateZones:noop,
  damage(r,p,v){p.hp-=v;if(p.hp<=0)p.dead=true;}
});
const tick=(r,n=1)=>{while(n-->0)sim.tick(r);};
const room=(tier=0,count=1)=>{
  const r={nextId:1,players:[],ev:[],phase:'play'};
  sim.init(r,true);r.coop.tier=tier;
  for(const cls of ['knight','mage','ranger'].slice(0,count))sim.seat(r,{},cls,cls);
  sim.begin(r,r.players[0]);tick(r,61);
  assert.equal(r.players.length,4);assert(r.players[3].healer);
  assert.equal(r.players.filter(p=>!p.bot).length,count);return r;
};
for(let tier=0;tier<4;tier++){
  const r=room(tier,1+tier%3);
  r.players[0].z=0;tick(r);
  const guard=r.players.find(p=>p.mob==='guard');
  assert.equal(guard.hp,Math.round(W.roster.guard[3]*.52*W.tiers[tier].hp));
  assert.equal(guard.hit,Math.round(W.roster.guard[5]*W.tiers[tier].damage));
  assert.deepEqual(guard.columns,W.columns('gate',14));
  assert.doesNotThrow(()=>JSON.stringify(sim.state(r)));
}
console.log('PASS 1-3 players plus healer, all four tier multipliers and shared geometry');
{
  const r=room(0,2),[a,b]=r.players;
  r.players[0].z=0;tick(r);
  for(let attempt=0;attempt<4;attempt++){
    for(const p of r.players)if(!p.mob)p.dead=true;
    tick(r);
    if(attempt===3)break;
    assert.equal(r.coop.stage,'retry');
    const visit=r.moon.visit;
    sim.moon.action(r,b,visit,'retry');sim.moon.action(r,a,visit-1,'retry');
    assert.equal(r.coop.stage,'retry');
    sim.moon.action(r,a,visit,'retry');sim.moon.action(r,a,visit,'retry');
    assert.equal(r.moon.retries,2-attempt);
    tick(r,61);a.z=0;tick(r);
  }
  assert.equal(r.coop.result,'wipe');
}
console.log('PASS three checkpoint retries, rejected stale or guest actions, final wipe');
{
  const r=room(0,3),[a,b]=r.players,w=r.moon;
  w.entry=false;w.done.gate=true;w.doors=W.exits(w);
  Object.assign(a,w.doors[0]);tick(r);
  assert.equal(r.coop.stage,'quest');sim.moon.action(r,b,w.visit,'quest');
  assert.equal(w.quest,'offer');sim.leave(r,a);
  assert.equal(r.coop.host,b.id);sim.moon.action(r,b,w.visit,'quest');assert.equal(w.quest,'clapper');
  assert.equal(w.doors[0].to,'court');
  const prior=a.ticket;
  const rejoined=sim.seat(r,{},'mage','fake',prior);
  assert.equal(rejoined.id,a.id);assert.equal(rejoined.cls,'knight');assert.notEqual(a.ticket,prior);
  assert(!JSON.stringify(sim.state(r)).includes(a.ticket));
}
console.log('PASS quest ownership follows leader transfer, reconnect keeps original seat');
{
  const r=room(0,3),[a,b]=r.players,w=r.moon;
  w.entry=false;w.moons=[{x:0,z:7}];w.song={safe:[0],left:.01,dur:4};
  a.x=0;a.z=7;b.x=b.z=0;
  tick(r);
  assert.equal(a.hp,a.maxHp);assert.equal(b.hp,b.maxHp-Math.ceil(b.maxHp*.65));
  assert.equal(a.handled,1);assert(!b.handled);
  w.flower={target:b.id,left:.01,dur:4,rim:11};b.hp=b.maxHp;tick(r);
  assert.equal(a.hp,a.maxHp-Math.ceil(a.maxHp*.45));assert.equal(w.pools.length,1);
  const before=b.hp;w.pools[0].tick=.01;tick(r);
  assert.equal(b.hp,before-Math.ceil(b.maxHp*.18));
  w.pools=[];b.z=12;w.flower={target:b.id,left:.01,dur:4,rim:11};
  const safe=a.hp;tick(r);assert.equal(a.hp,safe);
  assert.equal(b.handled,1);
  w.pools=[];w.grace=0;w.drain={left:.01,dur:10,percent:25};tick(r);
  assert.equal(w.drain.percent,35);assert.equal(a.hp,safe-Math.ceil(a.maxHp*.25));
}
console.log('PASS shelter, inner vs outer mark, black water damage and escalating pin drain');
{
  const r=room(0,2),[a,b,npc,healer]=r.players;
  r.moon.entry=false;
  a.hp=1;tick(r);
  assert.equal(a.hp,1+Math.ceil(a.maxHp*.22));
  assert.equal(r.ev.at(-1).priest,healer.id);
  assert.equal(healer.healing,a.hp-1);
  a.dead=npc.dead=true;tick(r);
  assert(!a.dead&&npc.dead);
  assert.equal(a.hp,Math.ceil(a.maxHp*.45));
  tick(r,23*30);
  assert(npc.dead);
  tick(r,32);
  assert(!npc.dead);
  assert.equal(healer.saves,2);
  assert.equal(b.hp,b.maxHp);
}
console.log('PASS healer prioritizes injured players and respects rescue cooldown');
for(const named of [false,true]){
  const r=room(0,2),[a,b]=r.players,w=r.moon;
  w.done={gate:true,well:true,grove:named};w.quest='priest';w.entry=false;
  w.doors=W.exits(w);Object.assign(a,w.doors[0]);tick(r);
  assert.equal(r.coop.stage,'quest');
  sim.moon.action(r,b,w.visit,'quest');assert.equal(r.coop.stage,'quest');
  sim.moon.action(r,a,w.visit,'quest');assert.equal(r.coop.stage,'film');
  tick(r,211);
  assert.equal(w.cue,named?'named':'unnamed');
  tick(r,165);assert.equal(r.coop.result,'win');
  assert.equal(sim.state(r).stage,'end');
}
console.log('PASS both keeper farewells require the final hand-in and complete the film');

for(const [tier,players] of [[0,1],[1,2],[2,3],[3,1]]){
  const r=room(tier,players),[a]=r.players;
  assert.equal(r.coop.humans,players);
  assert.equal(a.fillDamage,undefined);
  if(players<3)assert.equal(r.players[players].fillDamage,players===1 ? .88 : .82);
  r.moon.entry=false;a.hp=1;tick(r);
  assert.equal(r.moon.heals,[1.7,1.7,1.95,2.2][tier]);
}
console.log('PASS Moonfall fill multipliers and tiered healer cadence');
