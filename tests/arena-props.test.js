'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main}=require('./lib');

main(async()=>{
  const server=await startServer(3942);
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url,{
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.propTest={updateProjectiles,updateEnemies,updateZones,updateArenaProps,updateWave,pollGamepad,createRig,heroCharge,updatePlayer,hitKegsInRadius,updateHUD,useSkill,pillars,R_ARENA,launchKeg};window.__arenaCtl = ctl;')
    });
    await page.click('#btnStart');await page.click('#boon-0');
    const checks=await page.evaluate(()=>{
      const {game:g,player:p,startWave,spawnEnemy}=__arena;
      const {updateEnemies,updateZones,updateArenaProps,updateWave,pollGamepad,createRig,heroCharge,updatePlayer,hitKegsInRadius,updateHUD,useSkill}=propTest;
      const ok={};
      for(const type of ['sapper','bannerOrc']){
        for(const quality of ['low','medium','high']){
          const a=createRig(type,quality),b=createRig(type,quality);
          ok[type+quality]=a.modelKey===type&&a.torso!==b.torso&&a.head!==b.head;
        }
      }
      const retained=g.props.slice(1),spots=retained.map(k=>[k.x,k.z]);
      startWave(2);
      ok.retained=retained.length===2&&retained.every((k,i)=>g.props.includes(k)&&k.x===spots[i][0]&&k.z===spots[i][1]&&k.g.parent);
      startWave(3);
      g.spawnQ=[];g.phase='fight';
      updateArenaProps(.01);
      const keg=g.props.find(k=>k.kind==='keg');
      let disposed=0;
      for(const m of keg.materials)m.addEventListener('dispose',()=>disposed++);
      const victims=['sapper','bannerOrc','goblin'].map(t=>spawnEnemy(t,keg.x,keg.z));
      for(const e of victims)e.hp=1;
      victims[2].kx=9;
      p.cds.u=11;
      updateEnemies(.01);
      ok.multi=victims.every(e=>e.dead)&&!g.enemies.length&&!g.props.includes(keg)&&p.cds.u===11&&disposed===2;
      ok.fuse=g.zones.some(z=>z.kind==='sapperblast');
      updateWave(.01);
      const bar=document.getElementById('arenaModBar'),island=document.getElementById('waveIsland');
      updateHUD();
      ok.clearNotice=island.matches('.open.cleared')&&island.querySelector('#waveStatus.timing #left')?.textContent==='6s';
      ok.choice=g.phase==='cleared'&&g.phaseT===6&&!bar.hidden&&bar.children.length===3&&bar.querySelectorAll("svg.mod-art").length===3;
      p.x=keg.x;p.z=keg.z;p.inv=0;
      const hp=p.hp;
      updateZones(.9);
      ok.safe=p.hp===hp;
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit2'}));
      bar.firstChild.click();
      ok.keyboard=bar.hidden&&g.arenaMods.join()==='pillarSlam';
      startWave(6);g.spawnQ=[];g.phase='fight';updateWave(.01);
      const gp={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
      navigator.getGamepads=()=>[gp];
      pollGamepad(.02);gp.buttons[1].pressed=true;pollGamepad(.02);
      ok.refill=g.props.length===3&&!g.props.includes(keg)&&g.props.includes(retained[1])&&g.props[2]!==retained[1];
      ok.pad=bar.hidden&&g.arenaMods.join()==='pillarSlam,chainWave'&&bar.querySelectorAll('kbd svg').length===3;
      startWave(7);g.phase='fight';
      updateHUD();
      ok.waveNotice=island.matches('.open:not(.cleared)')&&island.querySelector('#waveMessage').textContent.includes('7')&&
        !island.querySelector('#waveStatus.timing')&&!document.querySelector('#banner.show');
      g.time+=3;updateHUD();
      ok.compact=!island.classList.contains('open')&&island.querySelector('#waveN').textContent==='7'&&
        Number(island.querySelector('#left').textContent)===g.spawnQ.length+g.enemies.length;
      const [seal,barrel,second]=g.props;
      Object.assign(second,{x:12,z:0});
      Object.assign(barrel,{x:0,z:2});
      Object.assign(p,{x:0,z:1.9});
      updatePlayer(.01);
      ok.solid=Math.abs(p.z-(barrel.z-p.r-barrel.r))<.001;
      p.z=0;
      const enemy=spawnEnemy('goblin',0,2);
      enemy.hp=enemy.maxHp=500;
      heroCharge(p,0,null,.28);updatePlayer(.05);
      updateArenaProps(.2);hitKegsInRadius(barrel.x,barrel.z,3);
      ok.flight=!!barrel.flight&&barrel.z>2&&barrel.body.position.y>1&&!barrel.dead;
      updateArenaProps(.3);hitKegsInRadius(barrel.x,barrel.z,3);
      ok.armed=!barrel.dead&&!barrel.flight&&barrel.fuse>.7;
      updateArenaProps(.7);
      ok.delay=!barrel.dead;
      updateArenaProps(.2);
      ok.blast=barrel.dead&&!g.props.includes(barrel);
      const q=document.querySelector('.slot[data-k=q]'),e=document.querySelector('.slot[data-k=e]');
      const killOnSeal=()=>__arena.hurtEnemy(spawnEnemy('goblin',seal.x,seal.z),10000);
      killOnSeal();updateHUD();
      ok.simultaneous=seal.kills===1&&q.matches('.primed.gathering')&&e.matches('.gathering:not(.primed)')&&
        getComputedStyle(q).borderColor!==getComputedStyle(e).borderColor;
      useSkill(p,0,0);updateHUD();
      ok.spent=!q.classList.contains('primed')&&q.classList.contains('gathering');
      p.cds.q=p.cds.e=3;
      for(let i=1;i<5;i++)killOnSeal();
      updateHUD();
      ok.refresh=!g.props.includes(seal)&&p.cds.q===0&&p.cds.e===0&&q.matches('.charged')&&e.matches('.charged');
      g.time+=1;updateHUD();
      ok.expire=!q.matches('.gathering,.charged')&&!e.matches('.gathering,.charged');
      g.arenaMods.push('spiritHaste');startWave(11);
      ok.fixed=g.props[0].segments.length===4&&seal.x===g.props[0].x&&seal.z===g.props[0].z;
      const [,wallKeg,pillarKeg]=g.props,post=propTest.pillars[0];
      Object.assign(wallKeg,{x:0,z:propTest.R_ARENA-3});
      Object.assign(pillarKeg,{x:post.x,z:post.z-5});
      for(const keg of [wallKeg,pillarKeg])propTest.launchKeg(keg,{dashX:0,dashZ:1});
      updateArenaProps(.04);
      const flight=wallKeg.flight;
      startWave(12);
      ok.airborne=!!flight&&wallKeg.flight===flight&&flight.t===.04&&g.props.includes(wallKeg);
      updateArenaProps(.46);
      ok.wall=Math.abs(wallKeg.z+wallKeg.r-propTest.R_ARENA)<.001;
      ok.pillar=Math.abs(pillarKeg.z+pillarKeg.r+post.r-post.z)<.001;
      const fuse=wallKeg.fuse;
      startWave(13);
      ok.lit=fuse>0&&wallKeg.fuse===fuse&&g.props.includes(wallKeg);
      updateArenaProps(1);
      ok.consumed=wallKeg.dead&&pillarKeg.dead&&g.props.length===1;
      startWave(14);
      const [,a,b]=g.props;
      Object.assign(a,{x:0,z:3});Object.assign(b,{x:0,z:6});
      hitKegsInRadius(0,3,.1);
      ok.chain=a.dead&&!b.dead&&b.fuse>0;
      updateArenaProps(.16);
      ok.chain=ok.chain&&b.dead;
      for(const cls of ['ranger','mage']){
        for(const enabled of [false,true]){
          __arena.startGame({cls,cycle:3,wave:14,opening:true,boons:[{i:1,c:1}],arenaMods:enabled?['pillarSlam']:[]});
          g.phase='fight';g.spawnQ=[];
          const hero=__arena.player,foe=spawnEnemy('orc',post.x,post.z-3);
          foe.hp=foe.maxHp=1e5;foe.spawnT=0;foe.z=post.z-post.r-foe.r-1.45;
          Object.assign(hero,{x:foe.x,z:foe.z-5,res:100});
          __arena.aim.set(foe.x,0,foe.z);
          useSkill(hero,cls==='mage'?1:0,0);
          for(let frame=0;frame<40;frame++){
            propTest.updateProjectiles(.02);updateZones(.02);
          }
          for(let frame=0;frame<16;frame++)updateEnemies(.016);
          ok[cls+'Slam'+enabled]=foe.hp<foe.maxHp&&(enabled?foe.stun>0&&foe.vulnT>2:!foe.vulnT);
        }
      }
      const runToChoice=()=>{
        __arena.startGame({cls:'knight',cycle:0,wave:3,opening:true,boons:[{i:1,c:1}]});
        g.spawnQ=[];g.phase='fight';updateWave(.01);
      };
      runToChoice();
      const first=g.arenaOffers.slice();
      updateWave(6.1);
      ok.timeout=bar.hidden&&g.wave===4&&g.arenaMods.length===1&&first.some(m=>m.id===g.arenaMods[0]);
      ok.randomIcon=!!document.querySelector('#buffBar [data-effect="'+g.arenaMods[0]+'"] svg');
      startWave(6);g.spawnQ=[];g.phase='fight';updateWave(.01);
      const secondOffers=g.arenaOffers.slice();
      document.getElementById('btnSkipWait').click();
      ok.skip=g.wave===7&&g.arenaMods.length===2&&new Set(g.arenaMods).size===2&&secondOffers.some(m=>m.id===g.arenaMods[1]);
      runToChoice();
      __arena.startGame(GearStash.checkpoint('solo','knight'));
      const picked=g.arenaMods.join();
      ok.resume=g.wave===4&&g.arenaMods.length===1;
      __arena.startGame(GearStash.checkpoint('solo','knight'));
      ok.stable=picked===g.arenaMods.join();
      runToChoice();bar.firstChild.click();updateWave(6.1);
      ok.manual=g.wave===4&&g.arenaMods.join()==='kegFire';
      return ok;
    });
    for(const [k,v] of Object.entries(checks))assert(v,k+' '+JSON.stringify(checks));
    assert.deepEqual(errors,[]);
    await page.context().close();

    // DOM clicks also work off screen. Tap the painted cards, including after auto-rotation.
    const touch=await openGame(browser,server.url,{
      context:{hasTouch:true,isMobile:true,viewport:{width:844,height:390}},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',`
        window.clearWave=n=>{
          startWave(n);game.phase='fight';game.spawnQ=[];updateWave(.01);updateHUD();
        };window.__arenaCtl = ctl;`)
    });
    await touch.page.tap('#btnStart');await touch.page.tap('#boon-0');
    const cdp=await touch.ctx.newCDPSession(touch.page);
    for(const [wave,width,height,index] of [[3,844,390,1],[6,390,844,2]]){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:1});
      await touch.page.waitForFunction(rot=>document.body.classList.contains('rot90')===rot,height>width);
      await touch.page.evaluate(n=>clearWave(n),wave);
      const hits=await touch.page.locator('.amod-btn,#btnSkipWait').evaluateAll(buttons=>buttons.map(b=>{
        const r=b.getBoundingClientRect();
        return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&
          b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      }));
      assert.deepEqual(hits,[true,true,true,true],'touch offers at wave '+wave);
      await touch.page.locator('.amod-btn').nth(index).tap();
      assert(await touch.page.isHidden('#arenaModBar'));
    }
    assert.deepEqual(await touch.page.evaluate(()=>__arena.game.arenaMods),['pillarSlam','chainWave']);
    assert.deepEqual(touch.errors,[]);
    console.log('PASS variant rigs, barrel launch and fuse, fixed seals, skill indicators and modifiers');
  }finally{await browser?.close();await server.stop();}
});
