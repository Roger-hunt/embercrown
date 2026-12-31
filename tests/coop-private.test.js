'use strict';
const assert=require('node:assert/strict'),WS=require('ws');
const {startServer,main,PASS,sleep}=require('./lib');
main(async()=>{
  const srv=await startServer(13989),clients=[];
  async function wait(fn){
    const end=Date.now()+6000;
    while(!fn()){assert(Date.now()<end,'room timeout');await sleep(15);}
  }
  async function join(opts){
    const ws=new WS(srv.url.replace('http:','ws:')+'ws');
    const c={ws,send:m=>ws.send(JSON.stringify(m))};
    clients.push(c);
    ws.on('open',()=>c.send({t:'join',ver:'2.9.0',pass:PASS,coopV:1,moonV:1,arenaV:1,cls:'ranger',...opts}));
    ws.on('message',raw=>{
      const m=JSON.parse(raw);
      if(m.t==='s')c.world=m.w;
      else c[m.t]=m;
    });
    await wait(()=>c.welcome&&c.world);
    return c;
  }
  try{
    const preset={r:[4,1],g:[['armor','base',999,4,'vital',5]],stats:{maxHp:9999},drops:[{amount:999}]};
    const a=await join({create:true,coop:true,dungeon:true,preset}),room=a.welcome.room;
    const b=await join({room,preset:{r:[4,4],stats:{crit:100},g:[['weapon','greatblade',9,4,'storm',5]]}});
    assert.deepEqual(a.coopKit.stats.maxHp,12);
    assert.deepEqual(a.coopKit.drops,[]);
    assert.deepEqual(b.coopKit.ranks,[0,0]);
    assert.equal(b.coopKit.count,0);
    assert(!/stats|drops|ticket|ranks|preset/.test(JSON.stringify([a.roster,b.world])));
    b.send({t:'moonAction',tier:3});b.send({t:'coopKit',stats:{maxHp:999},drops:[1]});
    a.send({t:'coopStart'});
    await wait(()=>a.world.coop.stage==='rest');
    assert.equal(a.world.coop.tier,0);
    const hp=(c,id)=>c.world.p.find(p=>p[0]===id)[4];
    assert.equal(hp(a,a.welcome.id),152);assert.equal(hp(a,b.welcome.id),140);
    a.ws.close();
    await wait(()=>b.roster.list.some(p=>p.sub));
    const back=await join({room,ticket:a.welcome.ticket,cls:'mage',preset:{r:[0,0]}});
    assert.equal(back.welcome.cls,'ranger');assert.deepEqual(back.coopKit,a.coopKit);
    const pvp=await join({create:true,bots:0,preset});
    assert(!pvp.coopKit&&!pvp.world.coop);assert.equal(hp(pvp,pvp.welcome.id),140);
    console.log('PASS WebSocket rejected forged stats, shares no kit, retains seat build and isolates PvP');
  }finally{for(const c of clients)c.ws.terminate();await srv.stop();}
});
