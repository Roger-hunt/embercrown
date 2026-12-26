'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');

main(async()=>{
  const server=await startServer(3964);
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url,{
      context:{locale:'zh-CN',viewport:{width:812,height:375}},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.probe={updateEnemies,updateHUD,updateWave,heroAttack,useSkill,ultCast,updateZones,updatePlayer,clearWorld,gpMenuNav,padGlyph};window.__arenaCtl = ctl;')
    });
    const click=id=>page.click('#'+id);
    await click('talentButton');
    assert.equal(await page.locator('#branches .art').count(),8);
    assert.equal(await page.locator('#branches .art').first().evaluate(el=>getComputedStyle(el).backgroundSize),'600% 400%');
    await page.locator('#branches button').first().click();
    assert.match(await page.textContent('#talentStatus'),/不足/);
    await page.keyboard.press('Escape');
    const earned=await page.evaluate(()=>{
      const db=GearStash.load();
      db.profiles.knight={journey:{waves:[15,15,15],legacyTier:-1,endless:{}}};
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
      localStorage.ec_ruins_collection_v1=JSON.stringify({v:1,best:{knight:50},records:[1,2,3,4].map(knight=>({knight}))});
      return [Talents.read('knight').earned,GearStash.recordBoss('knight',1,10),Talents.read('mage').earned,GearStash.recordBoss('knight',0,5),
        GearStash.recordBoss('mage',0,5),GearStash.recordBoss('mage',0,5),Talents.read('mage').earned];
    });
    assert.deepEqual(earned,[9,false,0,false,true,false,1]);
    await page.evaluate(()=>{
      if(GearStash.recordBoss('ranger',0,10))throw Error('W10 granted a new point');
      const db=GearStash.load();
      db.profiles.knight.talents=[2,4];
      db.profiles.ranger={talents:[4,0],journey:{waves:[15,15,0]}};
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
      if(Talents.read('knight').ranks.join()!=='1,4'||Talents.read('ranger').ranks.join()!=='4,0')throw Error('legacy specialization');
      for(const ranks of [[4,4],[4,2],[3,3]]){
        let refused=false;
        try{GearStash.saveTalents('knight',ranks);}catch{refused=true;}
        if(!refused)throw Error('accepted over-budget build');
      }
      GearStash.saveTalents('knight',[0,0]);
    });
    await click('talentButton');
    await page.evaluate(()=>{
      const buttons=document.querySelectorAll('#branches button');
      for(const i of [0,2,4,6,1,3,5])buttons[i].click();
    });
    await click('talentSave');
    await reloadToMenu(page);
    assert.deepEqual(await page.evaluate(()=>Talents.read('knight').ranks),[4,1]);
    await click('talentButton');
    await page.evaluate(()=>{
      probe.gpMenuNav(.01,0,0,()=>false,i=>i===1);
      if(!document.getElementById('talentPanel').hidden)throw Error('gamepad Back');
      for(let i=0;i<20;i++){
        const el=document.createElement('div');el.innerHTML=probe.padGlyph(i);
        if(!el.querySelector('svg[data-pad="'+i+'"] path')||el.innerText)throw Error('pad glyph '+i);
      }
    });
    await page.evaluate(()=>__arena.startGame({cls:'knight',wave:3,cycle:0,opening:true,boons:[{i:1,c:1}]}));
    assert(await page.isHidden('#pingPlate')&&await page.isVisible('#btnTalents'));
    assert.equal(await page.textContent('#btnTalents kbd'),'N');
    await page.keyboard.press('n');
    assert(await page.isVisible('#talentPanel')&&await page.isHidden('#menu'));
    await click('talentReset');await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>__arena.player.talents.join()),'4,1');
    await click('btnTalents');
    const stopped=await page.evaluate(()=>__arena.game.time);
    await click('talentReset');
    assert.equal(await page.evaluate(()=>__arena.game.time),stopped);
    await click('talentSave');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.state,__arena.player.talents,Talents.read('knight').free]),['playing',[0,0],9]);
    assert.equal(await page.textContent('#talentCount'),'9');
    await click('btnPause');
    assert.equal(await page.locator('#pause .mini-btn .art:visible').count(),3);
    await click('pauseTalents');
    await page.evaluate(()=>{const b=document.querySelectorAll('#branches button');for(const i of [0,2,4,6,1])b[i].click();});
    await click('talentSave');
    assert(await page.isVisible('#pause')&&await page.isHidden('#talentCount'));
    assert.match(await page.textContent('#hName'),/圣骑士/);
    await click('btnResume');
    await page.evaluate(()=>{
      const a=__arena,g=a.game,h=probe;
      const ok=(v,label)=>{if(!v)throw Error(label);};
      const run=(wave,cls='knight',cycle=3)=>{
        a.startGame({cls,wave,cycle,opening:true,boons:[{i:1,c:1}],stream:true});
        g.phase='fight';g.spawnQ=[];a.player.crit=0;a.player.res=100;
        return a.player;
      };
      const boss=type=>{
        const e=a.spawnEnemy(type,0,8);e.spawnT=0;e.root.scale.setScalar(e.baseS);return e;
      };
      const hit=(e,dmg=1e9,o)=>a.hurtEnemy(e,dmg,o);
      const tick=seconds=>{for(let i=0;i<seconds*50;i++)h.updateEnemies(.02);};
      let p=run(5,'knight',0),e=boss('ogre');
      ok(p.talents[0]===4,'saved build');
      p.hp-=50;const hp=p.hp;
      h.useSkill(p,1,0);ok(p.hp>hp&&p.chargeCleaveBuff,'party heal and empowered cleave');
      e.hp=e.maxHp*.51;hit(e,e.maxHp*.03);const half=e.hp;
      hit(e);h.updateHUD();
      ok(e.hp===half&&e.stage2&&e.invT>0&&!document.getElementById('dangerClock').hidden,'phase immunity');
      tick(1.25);hit(e,1);ok(!e.invT&&e.hp<half,'single transition');
      hit(e);ok(e.dead&&g.kills===1,'normal death');
      run(20);e=boss('ogre');hit(e);
      ok(e.runner&&g.kills===0&&!e.dead,'runner pending');
      hit(e.runner);ok(g.kills===1&&!g.boss&&!g.enemies.length,'one reward after intercept');
      run(20);e=boss('ogre');hit(e);tick(5);
      ok(e.reviveT>0&&e.hp>0&&e.hp<e.maxHp,'revive started');
      hit(e);tick(9.2);ok(e.revived&&!e.immune&&e.hp===e.maxHp,'revival completes');
      hit(e);ok(g.kills===1&&!g.boss,'no second rescue');
      run(25);e=boss('lich');e.hp*=.65;tick(.02);ok(e.special?.gaze,'endless gaze');
      run(30);e=boss('blackKnight');hit(e);const preview=e.duel.hero;
      ok(preview.root.parent&&g.kills===0,'execution pending');
      run(30);ok(!preview.root.parent,'hero cleaned up');
      e=boss('blackKnight');h.updateHUD();
      const bossPortrait=()=>document.querySelector('#bossPortrait .art-enemies').style.backgroundPosition;
      const greta=bossPortrait();
      hit(e);tick(4.3);h.updateHUD();
      ok(greta!==bossPortrait(),'successor has a new portrait');
      ok(g.boss?.champion&&g.enemies.length===1&&g.kills===0,'no early reward');
      tick(2.5);hit(g.boss);ok(g.kills===1&&g.pickups.length===6,'champion reward');
      run(16);ok(g.streaming,'endless experiment');
      h.updateWave(.01);ok(g.wave===17&&g.streaming,'continuous next wave');
      run(20);ok(!g.streaming,'boss unchanged');
      const elite=a.spawnEnemy('cultist',0,3,{elite:true,affix:'renew'});
      const act={};for(let i=0;i<3;i++)hit(elite,1,{sk:1,act});
      ok(elite.guard===2,'one break per cast');
      hit(elite,1,{sk:1,act:{}});hit(elite,1,{sk:1,act:{}});
      ok(elite.guard===0&&elite.stun>0,'shield broken');
      p=run(18,'ranger');p.talents=[4,0];e=boss('ogre');e.slow=3;
      for(let i=0;i<3;i++)hit(e,1,{act:{}});
      p.res=0;h.useSkill(p,0,0);ok(!p.freeFan&&g.projectiles.length===7,'free fan');
      p=run(18,'ranger');p.talents=[0,4];p.res=0;e=boss('ogre');e.z=3;
      h.heroAttack(p,0,e);ok(!g.projectiles.length&&p.res===5,'twin strikes');
      p=run(18,'mage');p.talents=[4,0];e=boss('ogre');e.z=3;
      h.useSkill(p,0,0);hit(e,1,{kind:'fire',act:{}});
      ok(p.iceWard>0&&!e.chill,'boss shatter');
      p.talents=[0,4];h.ultCast(0,3);h.updateZones(.2);
      ok(p.hp<p.maxHp&&e.hex>0,'blood inferno');
      hit(e,10,{kind:'meteor',sk:1,act:{}});ok(!e.hex,'meteor detonation');
      h.clearWorld();
    });
    assert.deepEqual(errors,[]);
    console.log('PASS talents, milestones, input, class combos, boss transitions, rescue, succession and continuous packs');
  }finally{await browser?.close();await server.stop();}
});
