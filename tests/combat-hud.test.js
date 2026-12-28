'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main}=require('./lib');

main(async()=>{
  const server=await startServer(3972),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      documentTransform:html=>html
        .replace('requestAnimationFrame(frame);\n  flashesThisFrame','requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
        .replace('window.__arenaCtl = ctl;',`
          window.hudTest={renderBuffs,ctlTarget,updateHUD,togglePause,setPad,pollGamepad,updateZones,ultCast,combatEffects};
          window.__arenaCtl = ctl;`)
    });
    await page.click('#btnStart');await page.click('#boon-0');
    await page.evaluate(()=>{
      window.manual=true;
      const a=__arena,g=a.game,h=hudTest,find=sel=>document.querySelector(sel);
      const check=(ok,msg)=>{if(!ok)throw Error(msg);};
      const enemy=key=>find('#targetEffects [data-effect="'+key+'"]');
      const hero=key=>find('#buffBar [data-effect="'+key+'"]');
      const target=e=>{__arenaCtl.target=e;h.ctlTarget(a.player);h.updateHUD();h.renderBuffs();};
      a.startGame({cls:'mage',cycle:3,wave:14,boons:[{i:1,c:1}],opening:true});
      g.phase='fight';g.spawnQ=[];
      const p=a.player,e=a.spawnEnemy('bannerOrc',0,3,{elite:true,affix:'renew'});
      e.hp=e.maxHp=1e5;p.res=100;p.talents=[0,4];
      target(e);
      check(!find('#tName').textContent.includes('×')&&enemy('renew').textContent==='3','affix moved under HP');
      const old=enemy('renew'),badge=old.querySelector('b').getBoundingClientRect(),frame=old.getBoundingClientRect();
      check(badge.top<frame.top&&badge.right>frame.right&&badge.height<=11,'compact top right stack');
      old.click();
      a.hurtEnemy(e,1,{kind:'fire',sk:1,act:{}});h.renderBuffs();
      check(enemy('renew')===old&&old.textContent==='2'&&!find('#buffPop').hidden,'stable stacks and detail');
      check(enemy('hex').classList.contains('debuff'),'mark');
      a.hurtEnemy(e,1,{kind:'meteor',sk:1,act:{}});a.hurtEnemy(e,1,{sk:1,act:{}});
      h.renderBuffs();
      check(!enemy('hex')&&!enemy('renew')&&enemy('broken')&&enemy('stun')&&find('#buffPop').hidden,'consumed effects');
      h.ultCast(0,3);h.updateZones(.2);h.renderBuffs();
      check(enemy('inferno')&&enemy('slow'),'active DoT');
      e.x=12;h.renderBuffs();
      check(!enemy('inferno')&&enemy('slow'),'leaving a field keeps only its lingering slow');
      p.iceWard=1.7;h.renderBuffs();
      check(hero('ice').textContent==='1.7s'&&find('#buffBar [data-effect^=boon]'),'ward with boon');
      hero('ice').click();p.iceWard=0;h.renderBuffs();
      check(!hero('ice')&&find('#buffPop').hidden,'expired buff closes details');
      const boss=a.spawnEnemy('ogre',0,14);boss.hp=boss.maxHp*.5;target(boss);
      check(!enemy('stun')&&find('#targetEffects').hidden,'switch target');
      check(find('#bossPercent').textContent==='50%','boss percentage');
      const mp=h.combatEffects({flags:32|64|262144|4096},true,true);
      check(mp.map(e=>e.key).sort().join()==='giant,slow,stun,wall','online control and item flags');
      const r={time:3,pools:[{kind:'flower',x:p.x,z:p.z,r:2,left:4}],flower:{target:p,left:2},drain:{left:1}};
      g.ruins=r;p.ward=15;p.wardUntil=7;h.renderBuffs();
      check(hero('pool')&&hero('ward')&&hero('drain')&&hero('flower'),'ruins hazards and protection');
      p.x+=4;r.flower=null;h.renderBuffs();
      check(!hero('pool')&&!hero('flower'),'leave pool');
      g.ruins=null;target(e);
    });
    // Starting a run enters fullscreen. Resize the emulated viewport, not the OS window.
    await page.emulateMedia({reducedMotion:"reduce"});
    const cdp=await page.context().newCDPSession(page);
    for(const [width,height] of [[1280,720],[812,375],[640,360]]){
      await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1});
      await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height]);
      assert.ok(await page.evaluate(()=>{
        const rect=sel=>document.querySelector(sel).getBoundingClientRect();
        const boss=rect('#bossBar'),bar=rect('#buffBar');
        const menu=rect('#btnPause'),hud=rect('#hud');
        const buffs=document.querySelector('#buffBar'),icon=rect('#buffBar .buff-btn');
        buffs.hidden=true;
        const empty=rect('#bossBar');
        buffs.hidden=false;
        const island=rect('#waveIsland'),line=document.querySelector('#waveLine');
        return island.left>=rect('#tFrame').right&&island.right<=rect('.hud-right').left&&
          line.scrollWidth<=line.clientWidth&&rect('#waveEvent').width>0&&
          boss.left>innerWidth/2&&boss.top>=bar.bottom&&boss.top===empty.top&&boss.left===empty.left&&
          !rect('.hud-tools').width&&menu.width>=32&&menu.width===menu.height&&
          Math.abs(menu.right-hud.right)<1&&menu.top===hud.top&&bar.right<=menu.left&&
          menu.bottom<=boss.top&&getComputedStyle(document.querySelector('#btnPause')).borderRadius==='50%'&&
          icon.width>=27&&icon.top===hud.top&&
          rect('#targetEffects').top>=rect('#tFrame').bottom&&
          ['#bossBar','.boss-head'].every(s=>getComputedStyle(document.querySelector(s)).backgroundColor==='rgba(0, 0, 0, 0)');
      }),'unobstructed HUD at '+width);
    }
    await page.click('#btnPause');
    assert(await page.isVisible('#pause.solo-menu'));
    assert.equal(await page.locator('#pause .mini-btn:visible').count(),4);
    assert.match(await page.textContent('#pauseP'),/无尽|Endless/);
    await page.click('#pauseChar');await page.click('#cpClose');
    assert.equal(await page.evaluate(()=>__arena.game.state),'paused');
    await page.click('#btnResume');
    await page.evaluate(()=>{
      const h=hudTest,find=s=>document.querySelector(s);
      const gp={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
      navigator.getGamepads=()=>[gp];
      const press=i=>{gp.buttons[i].pressed=true;h.pollGamepad(.02);gp.buttons[i].pressed=false;h.pollGamepad(.02);};
      h.togglePause();h.setPad(true);find('#btnSettings').click();find('#btnKeybinds').click();
      h.pollGamepad(.02);
      if(!find('[data-part="7"].mapped')||!find('[data-part="3"].mapped'))throw Error('default attack mapping');
      press(13);
      if(!find('[data-part="2"].mapped'))throw Error('navigate to Q');
      press(0);press(1);
      if(!find('[data-part="1"].mapped')||!find('[data-bind=e] kbd [data-pad="2"]'))throw Error('swap conflicting bindings');
      find('#btnResetBinds').click();find('#btnPadGuide').click();
      gp.axes[0]=1;gp.buttons[7].pressed=true;h.pollGamepad(.02);
      if(!find('[data-part="7"].pressed')||!find('[data-stick="10"]').getAttribute('transform').includes('6'))throw Error('live preview');
    });
    assert.ok(await page.isVisible('#kbFoot .pad-action:first-of-type'));
    assert.equal(await page.locator('#kbFoot strong').count(),2);
    assert.deepEqual(errors,[]);
    console.log('PASS target and hero effects, modifier lifetimes, boss HUD and interactive controller bindings');
  }finally{await browser.close();await server.stop();}
});
