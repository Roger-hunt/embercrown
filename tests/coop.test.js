'use strict';
const assert=require('node:assert/strict');
const {startServer,main,PASS,sleep}=require('./lib');
const WebSocket=require('ws');
main(async()=>{
 const server=await startServer(13961),clients=[];
 async function join(opt={}){
   const ws=new WebSocket(server.url.replace('http:','ws:')+'ws');
   const c={ws,events:[],roster:[],last:null,seq:0,send(m){ws.send(JSON.stringify(m));}};
   clients.push(c);
   ws.on('open',()=>c.send({t:'join',ver:'2.8.0',coopV:1,arenaV:1,pass:PASS,cls:'knight',...opt}));
   ws.on('message',data=>{
     const m=JSON.parse(data);
     if(m.t==='s'){c.last=m.w;c.events.push(...m.w.ev);}
     else if(m.t==='roster')c.roster=m.list;
     else if(!c.hello)c.hello=m;
   });
   await until(()=>c.hello,'welcome');
   return c;
 }
 async function until(fn,where,ms=3500){
   const stop=Date.now()+ms;
   while(!fn()){if(Date.now()>stop)throw Error('Timed out: '+where);await sleep(25);}
 }
 try{
   assert.equal((await join({create:true,coop:true,coopV:0})).hello.why,'version');
   assert.equal((await join({create:true,coop:true,arenaV:0})).hello.why,'version');
   const leader=await join({create:true,coop:true});
   const side={room:leader.hello.room};
   const second=await join(side),third=await join(side);
   assert.equal((await join(side)).hello.why,'full');
   leader.ws.close();
   await until(()=>second.last?.coop.host===second.hello.id,'captain migration');
   second.ws.close();third.ws.close();
   await sleep(150);
   assert.equal((await join(side)).hello.t,'noroom');
   console.log('PASS capacity, handoff and empty room cleanup');
   const a=await join({create:true,coop:true}),{room,id}=a.hello;
   assert.equal(a.hello.t,'welcome',JSON.stringify(a.hello));
   assert.equal(a.hello.coop.host,id);
   const guest=await join({room,cls:'ranger'}),who=guest.hello.id;
   assert.equal(guest.hello.coop.stage,'waiting');
   assert.equal((await join({room,coopV:0})).hello.t,'coopDenied');
   const match=await join({bots:0});
   assert.notEqual(match.hello.room,room);assert(!match.hello.coop);
   const res=await fetch(server.url+'rooms',{headers:{'x-demo-pass':PASS}});
   assert.equal(res.status,200);
   const listed=(await res.json()).map(r=>r.code);
   assert(listed.includes(match.hello.room)&&!listed.includes(room));
   match.ws.close();
   guest.send({t:'coopStart'});
   await until(()=>a.roster.length===2,'roster');
   assert.equal(a.last.coop.stage,'waiting');
   assert(!JSON.stringify(a.roster).includes(guest.hello.ticket));
   a.send({t:'coopStart'});
   await until(()=>a.roster.length===3,'fill');
   assert(a.roster.some(q=>q.b&&q.c===2));
   assert.equal((await join({room,ticket:'invalid'})).hello.t,'coopDenied');
   guest.ws.close();
   await until(()=>a.roster.some(q=>q.id===who&&q.sub===1),'substitute');
   const b=await join({room,cls:'mage',ticket:guest.hello.ticket});
   assert.equal(b.hello.id,who);assert.equal(b.hello.cls,'ranger');
   assert.notEqual(b.hello.ticket,guest.hello.ticket);
   assert.equal((await join({room,ticket:guest.hello.ticket})).hello.t,'coopDenied');
   await until(()=>b.last?.coop.stage==='fight','start',5000);
   console.log('PASS private room, host start, fill, takeover, ticket rotation and PvP isolation');
   const allies=a.roster.filter(p=>!p.mob).map(p=>p.id);
   let wave=0;const spells=new Set(),bosses=[];
   const stop=Date.now()+370000;
   while(a.last.coop.stage!=='end'){
     const w=a.last;
     if(Date.now()>stop||a.ws.readyState!==1)throw Error('Stopped '+JSON.stringify(w.coop));
     if(w.coop.wave!==wave){wave=w.coop.wave;console.log('wave',wave,w.coop.remaining,'HP',w.p.slice(0,3).map(p=>p[4]));
       const mobs=a.roster.filter(p=>p.mob);
       if(wave%3===0){assert.equal(mobs.length,1);bosses.push(mobs[0].mob);}
       else assert(mobs.length>=5);}
     if(w.coop.warning)spells.add(w.coop.warning.id);
     for(const peer of [a,b]){
       const me=w.p.find(p=>p[0]===peer.hello.id);
       const d=p=>Math.hypot(p[1]-me[1],p[2]-me[2]);
       const target=w.p.filter(p=>!allies.includes(p[0])&&p[4]>0).sort((x,y)=>d(x)-d(y))[0];
       if(!target)continue;
       const angle=Math.atan2(target[1]-me[1],target[2]-me[2]),walk=d(target)>(peer===a?1.8:8)?1:0;
       const mark=w.coop.warning;
       const aim=mark?.gaze?Math.atan2(me[1]-mark.x,me[2]-mark.z):angle;
       let mx=Math.sin(angle)*walk,mz=Math.cos(angle)*walk;
       if(mark?.width){
         const side=Math.cos(mark.angle)*(me[1]-mark.x)-Math.sin(mark.angle)*(me[2]-mark.z);
         const dir=Math.abs(side)<2.8?Math.sign(side||1):0;
         mx=Math.cos(mark.angle)*dir;mz=-Math.sin(mark.angle)*dir;
       }
       peer.send({t:'in',s:++peer.seq,a:aim,mx,mz,b:mark?.gaze?0:7,ax:target[1],az:target[2]});
     }
     await sleep(45);
   }
   await until(()=>b.last.coop.stage==='end','shared result');
   console.log('bosses',bosses,'spells',[...spells]);
   assert.equal(wave,9);assert.deepEqual(bosses,['ogre','lich','blackKnight']);
   assert.deepEqual([...spells],['quake','slam','gaze','echo','cut','cross']);assert.equal(a.last.coop.result,'win');
   assert.deepEqual(a.last.coop,b.last.coop);
   assert(a.roster.filter(r=>!r.mob).reduce((n,r)=>n+r.dmg,0)>=7400);
   assert(a.roster.filter(r=>!r.mob).reduce((n,r)=>n+r.k,0)>=36);
   assert(!a.events.some(v=>v.e==='hit'&&allies.includes(v.by)&&allies.includes(v.id)));
   for(const peer of [a,b])assert(a.events.some(e=>e.e==='hit'&&e.by===peer.hello.id));
   const final=a.roster,summary=a.last.coop;
   b.ws.close();
   await until(()=>a.roster!==final,'result refresh');
   assert.deepEqual(a.roster,final);
   assert.deepEqual(a.last.coop,summary);
   console.log('PASS 9 waves, boss warning, no friendly damage, shared victory and stable results after leave');
   a.ws.close();
   const idle=await join({create:true,coop:true,cls:'mage'});
   const mages=[idle];
   for(let i=0;i<2;i++)mages.push(await join({room:idle.hello.room,cls:'mage'}));
   idle.send({t:'coopStart'});
   await until(()=>mages.every(c=>c.last?.coop.stage==='end'),'idle party wipe',70000);
   for(const c of mages){
     assert.equal(c.last.coop.result,'wipe');
     assert.equal(c.last.coop.cleared,0);
     assert.equal(c.roster.filter(q=>!q.mob&&q.d===1).length,3);
   }
   console.log('PASS three connected idle players share defeat on wave 1');
 }catch(err){console.error(require('fs').readFileSync(server.logFile,'utf8').slice(-640));throw err;}
 finally{for(const {ws} of clients)ws.terminate();await server.stop();}
});
