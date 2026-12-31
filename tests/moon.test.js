'use strict';
const {startServer,main,PASS,sleep}=require('./lib');
const assert=require('node:assert/strict'),WS=require('ws'),drive=require('./moon-driver');
main(async()=>{
 const tier=Number(process.env.EC_MOON_TIER||0);
 assert([0,1,2,3].includes(tier));
 const size=Number(process.env.EC_MOON_SIZE||2);
 assert([1,2,3].includes(size));
 const server=await startServer(13969+size),clients=[],seen=new Set(),mechanics=new Set();
 const until=async fn=>{for(let i=0;i<200;i++){if(fn())return;await sleep(25);}throw Error('Timed out');};
 async function join(opt){
   const ws=new WS(server.url.replace('http:','ws:')+'ws');
   const c={ws,seq:0,list:[],send:m=>ws.send(JSON.stringify(m))};
   clients.push(c);
   ws.on('open',()=>c.send({t:'join',ver:'2.8.0',pass:PASS,moonV:1,coopV:1,...opt}));
   ws.on('message',s=>{
     const m=JSON.parse(s);
     if(m.t==='roster')c.list=m.list;
     else if(m.t==='coopKit')c.kit=m;
     else if(m.t==='s')c.w=m.w;
     else c.hello??=m;
   });
   await until(()=>c.hello);return c;
 }
 try{
   const a=await join({create:true,coop:true,dungeon:true,cls:'knight'}),room=a.hello.room;
   assert(a.hello.coop.dungeon);
   assert.equal((await join({room,moonV:0})).hello.why,'version');
   const party=[a];
   for(const cls of ['ranger','mage'].slice(0,size-1))party.push(await join({room,cls}));
   const b=party.at(-1);
   if(size>1)b.send({t:'moonAction',tier:3});
   a.send({t:'moonAction',tier:4});
   await until(()=>b.w);
   assert.equal(b.w.coop.tier,0);
   a.send({t:'moonAction',tier:2});await until(()=>b.w.coop.tier===2);
   a.send({t:'moonAction',tier});a.send({t:'coopStart'});
   await until(()=>a.w.coop.world);
   console.log('PASS version gate, leader authority, tier selection and NPC healer');
   assert(a.list.some(p=>p.healer));assert.equal(a.list.length,4);
   assert.equal(a.list.filter(p=>!p.b).length,size);
   assert.equal(a.w.coop.humans,size);assert.equal(a.w.coop.tier,tier);
   console.log('Connected players',size,'tier',tier);
   const start=Date.now();let last='',lastTime=start;
   for(;;){
     const c=a.w.coop,m=c.world;
     assert.equal(a.ws.readyState,1);
     const key=[m.room,c.stage,m.combat,m.quest,m.puzzle].join('/');
     if(key!==last){last=key;lastTime=Date.now();console.log(Math.round((lastTime-start)/1000),key);}
     if(Date.now()-lastTime>130000||Date.now()-start>500000)throw Error(JSON.stringify([c,a.w.p]));
     seen.add(m.room);
     if(m.drain)mechanics.add('drain');
     if(m.song&&!m.song.lesson)mechanics.add('song');
     if(m.flower)mechanics.add('flower');
     if(m.actors.filter(e=>a.list.find(p=>p.id===e.id)?.mob==='pin').length===2)mechanics.add('twins');
     if(c.stage==='end')break;
     if(['quest','retry'].includes(c.stage))a.send({t:'moonAction',stage:c.stage,visit:m.visit});
     for(const peer of party)if(peer.w?.coop.world){
       if(size===3)peer.w.coop.world.doors=peer.w.coop.world.doors.filter(d=>d.to!=='grove');
       peer.send({t:'in',s:++peer.seq,...drive(peer.w,peer.list,peer.hello.id)});
     }
     await sleep(45);
   }
   for(const peer of party){
     await until(()=>peer.w.coop.stage==='end');
     assert.equal(peer.w.coop.result,'win');
     assert.equal(peer.w.coop.durationMs,a.w.coop.durationMs);
     assert.deepEqual(peer.kit.drops.map(d=>d.source),['court','tower','well']);
     assert.deepEqual(a.w.coop.world.done,peer.w.coop.world.done);
   }
   console.log('Combat ms',a.w.coop.combatMs,'Total ms',a.w.coop.durationMs);
   assert.equal(seen.size,size===3?8:9);
   assert.equal(!!a.w.coop.world.done.grove,size!==3);
   console.log('PASS all platforms, objectives and shared ending',Array.from(mechanics));
   for(const id of ['drain','twins','song','flower'])assert(mechanics.has(id));
 }catch(e){console.log(require('fs').readFileSync(server.logFile,'utf8').slice(-580));throw e;}
 finally{for(const c of clients)c.ws.terminate();await server.stop();}
});
