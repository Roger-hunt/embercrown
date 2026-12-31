'use strict';
const {main,launch,openGame,startServer,sleep}=require('./lib');
const assert=require('node:assert/strict'),drive=require('./moon-driver');
function controls(){
 localStorage.ec_lang='zh';
 const Native=window.WebSocket;
 window.WebSocket=class extends Native{
   constructor(...args){
     super(...args);window.socket=this;
     this.addEventListener('message',ev=>{
       const m=JSON.parse(ev.data);
       if(m.t==='welcome')this.id=m.id;
       if(m.t==='roster')this.list=m.list;
       if(m.t==='s')this.world=m.w;
     });
   }
   send(data){
     const m=JSON.parse(data);
     if(m.t==='in'&&this.world?.coop?.dungeon&&this.list)
       Object.assign(m,window.drive(this.world,this.list,this.id));
     super.send(JSON.stringify(m));
   }
 };
}
main(async()=>{
 const srv=await startServer(process.env.EC_MOON_HANDOFF==='1'?13974:13973),browser=await launch(),clients=[];
 const shots=process.env.EC_SHOTS,handoff=process.env.EC_MOON_HANDOFF==='1';
 async function shot(page,name){
   if(!shots)return;
   await page.evaluate(()=>{window.paint=true;});
   await page.waitForFunction(()=>!window.paint,null,{timeout:10000});
   try{await page.screenshot({path:shots+'/'+name+'.jpg'});}
   finally{await page.evaluate(()=>{window.still=false;});}
 }
 const still=html=>html.replace('<script src="vendor/three.min.js"></script>',`$&
 <script>
 // Hold the sampled frame while Chromium captures the HUD and the WebGL canvas.
 const raf=window.requestAnimationFrame.bind(window);
 window.requestAnimationFrame=fn=>fn.name!=='frame'?raf(fn):raf(function ready(t){
   if(window.still)raf(ready);else fn(t);
 });
 const GL=THREE.WebGLRenderer;
 THREE.WebGLRenderer=function(opts){
   const r=new GL({...opts,preserveDrawingBuffer:true}),draw=r.render.bind(r);
   r.render=(...args)=>{
     if(window.paint){draw(...args);window.paint=false;window.still=true;}
     else args[1].updateMatrixWorld();
   };
   return r;
 };
 </script>`);
 async function connect(mobile){
   const c=await openGame(browser,srv.url,{init:(process.env.EC_JITTER==='1'?'('+require('./net-jitter').toString()+')();':'')+'window.drive='+drive.toString()+';('+controls.toString()+')();'+(handoff?'localStorage.ec_lang="en";':''),
      render:!!shots,documentTransform:shots?still:null,
      context:mobile?{viewport:{width:740,height:360},hasTouch:true}:{viewport:{width:1140,height:620}}});
   clients.push(c);
   const p=c.page;p.setDefaultTimeout(16000);
   p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url());});
   p.on('pageerror',e=>{if(c.errors.length<3)console.log(e.stack?.slice(0,400));});
   await p.click('#btnOnline');
   if(mobile)await p.tap('#pvp-ranger');
   await shot(p,mobile?'mobile':'desktop');
   return p;
 }
 try{
   const a=await connect(false),b=await connect(true);
   const saved=()=>Promise.all([a,b].map(p=>p.evaluate(()=>Object.entries(localStorage).filter(([k])=>/solo|gear|talent|ruins/.test(k)).sort())));
   for(const p of [a,b])await p.evaluate(()=>{
     localStorage.ec_solo_save_v1=JSON.stringify({cls:'knight',wave:13});
     localStorage.ec_ruins_v1=JSON.stringify({cls:'mage',checkpoint:2});
     localStorage.ec_gear_stash_v1=JSON.stringify({v:1,
       classes:{knight:{worn:{armor:{slot:'armor',style:'base',rank:9,quality:4,special:'vital'}}}},
       profiles:{knight:{talents:[4,0],earlyAdvancement:true}},claims:{test:true},imported:{}});
   });
   const old=await saved();
   await a.click('#btnMoon');await a.waitForSelector('#moonTier');
   await a.waitForFunction(()=>__arena.net.kit?.stats.maxHp===12);
   assert.deepEqual(await a.evaluate(()=>__arena.net.kit.ranks),[4,0]);
   assert.match(await a.innerText('#coopBuild'),/圣骑士|Paladin/);
   const code=(await a.innerText('#coopKicker')).slice(-4);
   await b.tap('#btnOpenJoin');await b.fill('#inJoinRoom',code);await b.tap('#btnJoinGo');
   await b.waitForSelector('#moonTier');
   assert(await b.isDisabled('#moonTier'));
   await a.click('#moonTier');await b.waitForFunction(()=>socket.world?.coop.tier===1);
   await a.waitForFunction(()=>__arena.net.kit.stats.maxHp===16);
   assert.equal(await b.evaluate(()=>__arena.net.kit.count),0);
   for(let i=0;i<3;i++){await a.click('#moonTier');await a.waitForFunction(v=>socket.world.coop.tier===v,(i+2)%4);}
   await shot(a,'ready');await shot(b,'ready-mobile');
   await a.click('#coopGo');
   await b.waitForSelector('#ruinsHUD');
   console.log('PASS public UI login, room, touch guest, synchronized difficulties');
   if(handoff){
     await a.waitForFunction(()=>socket.world?.coop.stage==='quest',null,{timeout:65000});
     await b.waitForFunction(()=>document.querySelector('#coopNote').textContent.includes('Waiting for your leader'));
     const first=await a.evaluate(()=>socket.id);
     await a.evaluate(()=>socket.close());await a.waitForSelector('#btnJoinGo');
     assert.equal(await a.inputValue('#inJoinRoom'),code);
     await b.waitForSelector('#coopGo');await a.click('#btnJoinGo');
     await a.waitForSelector('#ruinsHUD');
     assert.equal(await a.evaluate(()=>socket.id),first);
     assert(await a.isHidden('#coopGo'));
     await b.tap('#coopGo');
     await a.waitForFunction(()=>socket.world.coop.world.room==='court');
     await a.waitForSelector('#ruinsParty');
     assert.match(await a.innerText('#ruinsParty'),/Lingsha/);
     assert.deepEqual(await saved(),old);
     for(const client of clients)assert.deepEqual(client.errors,[]);
     console.log('PASS English quest transfer, prefilled rejoin, touch leader, NPC names and save isolation');
     return;
   }
   let last='',resume=false;
   const seen=new Set(),start=Date.now();
   while(Date.now()-start<480000){
     for(const c of clients)assert.deepEqual(c.errors.slice(0,1),[]);
     const c=await a.evaluate(()=>socket.world?.coop);
     const m=c.world;
     const key=m.room+'-'+c.stage+'-'+m.quest+'-'+m.combat;
     if(last!==key){
       last=key;console.log(key);
       if(process.env.EC_JITTER==='1'&&m.combat)
         console.log('link',await a.evaluate(()=>[Math.round(__arena.net.ping),__arena.net.perf.hz,__arena.net.perf.gapMs]));
     }
     if(c.stage==='end')break;
     if(c.stage==='quest'||c.stage==='retry'){
       await shot(a,key);await a.click('#coopGo');await sleep(350);continue;
     }
     if(c.stage==='film'&&!seen.has('ending')){
       await sleep(1600);await shot(a,'ending');seen.add('ending');
     }
     if(c.stage==='fight'){
       if(m.room==='court'&&!resume&&m.combat){
         const id=await b.evaluate(()=>socket.id);
         await b.evaluate(()=>socket.close());
         await b.waitForSelector('#btnJoinGo');
         await a.waitForFunction(()=>document.querySelector('#ruinsParty').textContent.includes('接管'));
         await b.tap('#btnJoinGo');await b.waitForSelector('#ruinsHUD');
         assert.equal(await b.evaluate(()=>socket.id),id);resume=true;
         console.log('PASS resume during captain fight');
       }
       const frame=m.song?'glyphs':m.flower?'bloom':m.drain&&m.room==='well'?'pins':m.combat||!m.entry?m.room:null;
       if(frame&&!seen.has(frame)){
         await shot(a,frame);if(['gate','court','well'].includes(frame))await shot(b,frame+'-mobile');
         seen.add(frame);
       }
     }
     await sleep(300);
   }
   for(const p of [a,b]){
     await p.waitForSelector('#coopLeave');
     assert.equal(await p.locator('#coopRecap tr').count(),5);
     assert.equal(await p.evaluate(()=>__arena.net.kit.drops.length),3);
     assert.match(await p.innerText('#coopBuild'),/本场护符/);
     assert.match(await p.innerText('#coopBest'),/2 人.*含接管.*本机新纪录/);
     assert(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('ec_coop_best_v1.')&&Number(localStorage[k])===__arena.net.coop.durationMs)));
     assert(await p.evaluate(()=>{
       const card=document.querySelector('#coopPanel .card');
       const button=document.getElementById('coopAgain').getBoundingClientRect();
       return card.scrollWidth<=card.clientWidth+1&&card.scrollHeight<=card.clientHeight+1&&
         button.height>=30&&button.bottom<=innerHeight&&button.top>=0;
     }));
     assert.match(await p.innerText('#coopRecap'),/DPS.*治疗.*承伤/s);
     assert(await p.evaluate(()=>__arena.net.coop.combatMs>0&&__arena.net.coop.durationMs>__arena.net.coop.combatMs));
     if(process.env.EC_REPORTS)await p.screenshot({timeout:90000,path:process.env.EC_REPORTS+'/moon-'+(p===a?'desktop':'touch')+'.png'});
     assert.equal(await p.innerText('#coopTitle'),'报晓钟声');
     assert.match(await p.innerText('#coopNote'),/伊温.*不发放永久奖励/);
   }
   assert(resume&&seen.has('ending'));assert.deepEqual(await saved(),old);
   await shot(a,'win');
   await b.tap('#coopHigher');
   await b.waitForFunction(()=>__arena.net.coop?.stage==='waiting'&&__arena.net.coop.tier===1);
   assert.equal(await b.evaluate(()=>__arena.net.kit.drops.length),0);
   console.log('PASS local record, fresh Heroic room, no carried charms');
   await a.click('#coopLeave');await a.waitForSelector('#btnQuick');
   await a.click('#btnLobbyBack');await a.click('#btnStart');await a.click('#boon-0');await a.waitForSelector('#wavePlate');
   assert(await a.isHidden('#ruinsHUD'));
   await shot(a,'solo');
   console.log('PASS film, shared results, solo saves unchanged, subsequent solo game');
 }finally{
   for(const c of clients)if(c.errors.length)console.log(c.errors.slice(0,2));
   await browser.close();await srv.stop();
 }
});
