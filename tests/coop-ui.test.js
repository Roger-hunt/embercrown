'use strict';
const assert=require('node:assert/strict');
const {launch,openGame,startServer,main,sleep}=require('./lib');

// Drive the same input packets as a player. Never inject damage, HP or server state.
function controls(){
  localStorage.ec_quality='low';
  localStorage.ec_lang='zh';
  const Native=window.WebSocket;
  window.WebSocket=class extends Native{
    constructor(...args){
      super(...args);
      window.socket=this;
      this.addEventListener('message',ev=>{
        const msg=JSON.parse(ev.data);
        if(msg.t==='welcome')this.hero=msg;
        if(msg.t==='roster')this.mobs=msg.list.filter(p=>p.mob).map(p=>p.id);
        if(msg.t==='s'){
          this.world=msg.w;
          const w=msg.w.coop?.warning;
          if(w){
            const stats=(this.received??={})[w.id]??={packets:0,first:Math.round(performance.now())};
            stats.last=Math.round(performance.now());stats.packets++;
          }
        }
      });
    }
    send(data){
      const packet=JSON.parse(data),w=this.world;
      if(window.assist&&packet.t==='in'&&w?.coop?.stage==='fight'){
        const me=w.p.find(p=>p[0]===this.hero.id);
        const dist=p=>Math.hypot(p[1]-me[1],p[2]-me[2]);
        const tg=w.p.filter(p=>this.mobs.includes(p[0])&&p[4]>0).sort((a,b)=>dist(a)-dist(b))[0];
        if(tg){
          const a=Math.atan2(tg[1]-me[1],tg[2]-me[2]),walk=dist(tg)>(this.hero.cls==='knight'?1.8:8)?1:0;
          const gaze=w.coop.warning?.gaze;
          if(gaze){
            // Exercise the regular keyboard/touch orientation packet without injected attacks.
            packet.b=0;
          }else Object.assign(packet,{a,mx:Math.sin(a)*walk,mz:Math.cos(a)*walk,ax:tg[1],az:tg[2],b:7});
          const mark=w.coop.warning;
          if(mark?.width){
            const side=Math.cos(mark.angle)*(me[1]-mark.x)-Math.sin(mark.angle)*(me[2]-mark.z);
            const dir=Math.abs(side)<2.8?Math.sign(side||1):0;
            packet.mx=Math.cos(mark.angle)*dir;packet.mz=-Math.sin(mark.angle)*dir;
          }
        }
      }
      super.send(JSON.stringify(packet));
    }
  };
}
main(async()=>{
 const srv=await startServer(13963);
 const browser=await launch(),clients=[];
 const shots=process.env.EC_SHOTS;
 const jitter=process.env.EC_JITTER==='1';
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
 async function lobby(mobile){
   const c=await openGame(browser,srv.url,{render:!!shots,documentTransform:shots?still:null,
     context:mobile?{viewport:{width:740,height:360},hasTouch:true}:{viewport:{width:1140,height:620}},init:jitter?'('+require('./net-jitter').toString()+')();('+controls.toString()+')();':controls});
   clients.push(c);
   const p=c.page;
   p.setDefaultTimeout(24000);
   await p.click('#btnOnline');
   await p.waitForSelector('#btnCoop');
   if(mobile)await p.tap('#pvp-ranger');
   await shot(p,mobile?'mobile':'desktop');
   return p;
 }
 try{
   const a=await lobby(false),b=await lobby(true);
   const saved=()=>Promise.all([a,b].map(p=>p.evaluate(()=>Object.entries(localStorage)
     .filter(([k])=>/gear|solo|talent|ruins|progress/.test(k)).sort())));
   for(const p of [a,b])await p.evaluate(()=>{
     localStorage.ec_solo_save_v1=JSON.stringify({cls:'knight',wave:13});
     localStorage.ec_ruins_v1=JSON.stringify({cls:'mage',checkpoint:2});
     localStorage.ec_gear_stash_v1=JSON.stringify({v:1,
       classes:{knight:{worn:{armor:{slot:'armor',style:'base',rank:9,quality:4,special:'vital'}}}},
       profiles:{knight:{talents:[4,0],earlyAdvancement:true}},claims:{test:true},imported:{}});
   });
   const initial=await saved();
   assert.match(await a.innerText('#btnCoop'),/竞技场副本/);await a.click('#btnCoop');await a.waitForSelector('#coopGo');
   await a.waitForFunction(()=>__arena.net.kit?.stats.maxHp===12);
   assert.deepEqual(await a.evaluate(()=>__arena.net.kit.ranks),[4,0]);
   assert.match(await a.innerText('#coopBuild'),/圣骑士|Paladin/);
   const code=(await a.innerText('#coopKicker')).slice(-4);
   await b.tap('#btnOpenJoin');await b.fill('#inJoinRoom',code);await b.tap('#btnJoinGo');
   await b.waitForSelector('#coopRows strong');
   assert(await b.isHidden('#coopGo'));
   await a.waitForFunction(()=>document.querySelectorAll('#coopRows strong').length===2);
   await shot(a,'party');await shot(b,'guest');
   // Observe from the first frame. Waiting until after guest rejoin can miss
   // a whole cast under load. Require the actual HUD and matching snapshot.
   await a.evaluate(()=>{
     window.marks={};window.maxGap=0;let last=performance.now();
     const visible=id=>document.getElementById(id).getClientRects().length>0;
     function sample(){
       const now=performance.now();
       window.maxGap=Math.max(window.maxGap,Math.round(now-last));last=now;
       const c=socket.world?.coop,w=c?.warning;
       if(w&&visible('bossBar')&&visible('bossCast')&&(!w.gaze||visible('bossDirection'))){
         const name=document.getElementById('bossSpell').innerText;
         if(name===w.name[0])marks[w.id]={wave:c.wave,name};
       }
       if(c?.stage!=='end')requestAnimationFrame(sample);
     }
     sample();
   });
   await a.click('#coopGo');
   for(const page of [a,b]){
     await page.waitForSelector('#coopHUD');
     await page.waitForSelector('.ntag:not(.friendly) span');
     assert(await page.isHidden('#mpPlate'));
   }
   console.log('PASS two signed-in clients, create, code join, party, wave and enemy tags');
   // First use the normal binding. The server must acknowledge the knight's wall before assisted combat.
   await a.keyboard.down('Digit3');
   try{await a.waitForFunction(()=>socket.world.p.some(p=>p[0]===socket.hero.id&&(p[5]&262144)),null,{timeout:4000});}
   finally{await a.keyboard.up('Digit3');}
   console.log('PASS unmodified keyboard input triggers server-side knight defense');
   for(const p of [a,b])await p.evaluate(()=>{window.assist=true;});
   await sleep(1100);
   if(jitter){
     const stats=await a.evaluate(()=>({ping:Math.round(__arena.net.ping),...__arena.net.perf}));
     console.log('shaped link',stats);
     assert(stats.hz>0&&stats.bufferMs>=75&&stats.fps>0&&stats.ping>=40);
   }
   await shot(a,'wave');await shot(b,'touch');
   const id=await b.evaluate(()=>socket.hero.id);
   await b.evaluate(()=>socket.close());
   await b.waitForSelector('#btnJoinGo');
   assert.equal(await b.inputValue('#inJoinRoom'),code);
   await a.waitForFunction(()=>document.getElementById('ruinsParty').textContent.includes('接管'));
   await b.tap('#btnJoinGo');await b.waitForSelector('#coopHUD');
   assert.equal(await b.evaluate(()=>socket.hero.id),id);
   console.log('PASS browser disconnect, visible takeover, resume in same slot');
   for(const [id,wave,name] of [['quake',3,'裂地震波'],['slam',3,'碎岩重锤'],['gaze',6,'蚀目凝视'],['echo',6,'移形追闪'],['cut',9,'断门斩'],['cross',9,'十字返刃']]){
     await a.waitForFunction(id=>!!marks[id]||socket.world.coop.stage==='end',id,{timeout:155000});
     const seen=await a.evaluate(()=>({marks,received:socket.received,maxGap,stage:socket.world.coop.stage,wave:socket.world.coop.wave,result:socket.world.coop.result}));
     assert.deepEqual(seen.marks[id],{wave,name},JSON.stringify(seen));
     if(id==='gaze'&&await a.evaluate(()=>socket.world.coop.warning?.id==='gaze')){
       await a.keyboard.down('s');await sleep(350);await a.keyboard.up('s');
     }
     await shot(id==='echo'||id==='slam'?b:a,id);
     console.log('PASS',wave,name,seen.received[id].packets,'packets so far, max frame gap',seen.maxGap);
   }
   for(const p of [a,b]){
     await p.waitForSelector('#coopPanel',{timeout:60000});
     assert.equal(await p.locator('#coopRecap tr').count(),4);
     assert.equal(await p.evaluate(()=>__arena.net.kit.drops.length),3);
     assert.match(await p.innerText('#coopBuild'),/本场护符/);
     assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#banner')).opacity),'0');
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
     if(process.env.EC_REPORTS)await p.screenshot({timeout:90000,path:process.env.EC_REPORTS+'/coop-'+(p===a?'desktop':'touch')+'.png'});
     assert.equal(await p.innerText('#coopTitle'),'小队胜利');
     assert(await p.isHidden('#mpEnd'));
     assert(await p.isHidden('#bossBar'));
     assert.match(await p.innerText('#coopDesc'),/9 \/ 9/);
   }
   assert.equal(await a.innerText('#coopDesc'),await b.innerText('#coopDesc'));
   await shot(a,'win');await shot(b,'mobile-win');
   await b.tap('#coopAgain');
   await b.waitForFunction(()=>__arena.net.coop?.stage==='waiting'&&__arena.net.kit?.drops.length===0);
   assert.equal(await b.evaluate(()=>__arena.net.cls),'ranger');
   console.log('PASS local record, touch rematch, class retained, charms cleared');
   await a.click('#coopLeave');await a.waitForSelector('#btnQuick');
   assert.deepEqual(await saved(),initial);
   await a.click('#btnQuick');await a.click('#btnDiffGo');
   await a.waitForSelector('#mpPlate');
   assert(await a.evaluate(()=>!socket.hero.coop&&!__arena.net.kit&&__arena.net.me.maxHp===215));
   for(const id of ['coopPanel','coopBoss','coopHUD','ruinsParty'])assert(await a.isHidden('#'+id));
   console.log('PASS same-tab PvP quick match clears party UI');
   for(const c of clients)assert.deepEqual(c.errors,[]);
   console.log('PASS 9 waves, 6 warnings, team result, lobby return and unchanged save');
 } finally{
   for(const c of clients)if(c.errors.length)console.log(c.errors.slice(0,3));
   await browser.close();await srv.stop();
 }
});
