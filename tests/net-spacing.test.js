'use strict';
// Enter Moonfall in a private room. Move sideways along the safe start line
// so the leader, another human and NPCs try to occupy the same ground.
const assert=require('node:assert/strict');
const WS=require('ws');
const {startServer,main,PASS,sleep}=require('./lib');
main(async()=>{
  const srv=await startServer(13986),clients=[];
  async function wait(fn){
    const end=Date.now()+6000;
    while(!fn()){assert(Date.now()<end,'server snapshot timeout');await sleep(10);}
  }
  async function join(options){
    const ws=new WS(srv.url.replace('http:','ws:')+'ws');
    const c={ws,seq:0,send:m=>ws.send(JSON.stringify(m))};
    clients.push(c);
    ws.on('open',()=>c.send({t:'join',ver:'2.8.0',pass:PASS,coopV:1,moonV:1,arenaV:1,...options}));
    ws.on('message',raw=>{
      const m=JSON.parse(raw);
      if(m.t==='welcome')c.hello=m;
      if(m.t==='s')c.world=m.w;
    });
    await wait(()=>c.hello);
    return c;
  }
  function measure(c,label){
    const ps=c.world.p;
    const gaps=ps.flatMap((a,i)=>ps.slice(i+1).map(b=>Math.hypot(a[1]-b[1],a[2]-b[2])));
    console.log(label,ps.map(p=>p.slice(0,3)),Math.min(...gaps));
    return Math.min(...gaps);
  }
  try{
    const a=await join({create:true,coop:true,dungeon:true,cls:'knight'});
    const b=await join({room:a.hello.room,cls:'ranger'});
    a.send({t:'coopStart'});
    await wait(()=>a.world?.coop.stage==='fight'&&b.world?.coop.stage==='fight');
    const move=mx=>a.send({t:'in',s:++a.seq,a:Math.PI,mx,mz:0,b:0});
    const start=a.world.ts;
    measure(a,'start');
    move(1);
    await wait(()=>a.world.ts>=start+.22);
    move(0);
    await sleep(650);
    const left=measure(a,'leader'),right=measure(b,'guest');
    b.ws.close();
    await sleep(350);
    move(1);await sleep(1000);move(0);
    await sleep(1200);
    const trail=measure(a,'followers');
    assert.equal(a.world.coop.world.combat,false);
    assert(Math.min(left,right,trail)>1.4,'party members stacked');
  }finally{
    for(const c of clients)c.ws.terminate();
    await srv.stop();
  }
});
