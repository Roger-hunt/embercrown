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
        'window.probe={castDone,branchPortrait,hurtPlayer,updateEnemies,updateHUD,updateWave,heroAttack,useSkill,ultCast,updateZones,updatePlayer,heroCharge,updateFx,renderBuffs,buildSkillBar,renderControlGuide,setPad,clearWorld,gpMenuNav,padGlyph};window.__arenaCtl = ctl;')
    });
    const click=id=>page.click('#'+id);
    await click('talentButton');
    assert.equal(await page.locator('#branches .art').count(),8);
    assert.equal(await page.locator('#branches .art').first().evaluate(el=>getComputedStyle(el).backgroundSize),'600% 400%');
    await page.locator('#branches button').first().click();
    assert.match(await page.textContent('#talentStatus'),/不足/);
    await page.keyboard.press('Escape');
    // Each milestone is independently idempotent, including a W15 first kill
    // saved before its wave-clear checkpoint. A fourth dungeon gives no point.
    await page.evaluate(()=>{
      for(const cls of ['knight','ranger','mage']){
        const records=[];
        const check=earned=>{
          const state=Talents.read(cls);
          if(state.earned!==earned)throw Error(cls+' expected '+earned+' points');
          for(const ranks of [[4,0],[0,4],[4,1],[1,4],[3,3],[4,2],[4,4]]){
            const cost=ranks.reduce((s,r)=>s+[0,1,3,5,8][r],0);
            if(Talents.valid(ranks,earned)!==(cost<=earned))throw Error('Budget '+ranks);
          }
        };
        check(0);
        for(let cycle=0;cycle<3;cycle++){
          for(const [i,wave] of [5,15].entries()){
            if(!GearStash.recordBoss(cls,cycle,wave)||GearStash.recordBoss(cls,cycle,wave)||
              GearStash.recordBoss(cls,cycle,10))throw Error('Unexpected repeat reward');
            check(cycle*3+i+1);
          }
          records.push({[cls]:1});
          localStorage.ec_ruins_collection_v1=JSON.stringify({records});
          check(cycle*3+3);
        }
        localStorage.ec_ruins_collection_v1=JSON.stringify({records:[...records,{[cls]:1}]});
        check(9);
        GearStash.saveTalents(cls,[3,0]);GearStash.saveTalents(cls,[4,1]);
        for(const ranks of [[1,4],[0,0],[4,0]]){
          let locked=false;
          try{GearStash.saveTalents(cls,ranks);}catch{locked=true;}
          if(!locked||Talents.read(cls).free!==0)throw Error('Unpaid refund');
        }
        if(GearStash.resetTalents(cls,GearStash.talentResetQuote(cls)))throw Error('Empty wallet');
        const stash=GearStash.load();
        Object.assign(stash.profiles[cls],{dust:8,embers:2,lastSalvage:'old'});
        localStorage.ec_gear_stash_v1=JSON.stringify(stash);
        const bill=GearStash.talentResetQuote(cls);
        if(bill.split||!GearStash.resetTalents(cls,bill)||GearStash.resetTalents(cls,bill))throw Error('Dust payment');
        const paid=GearStash.load().profiles[cls];
        if(paid.dust!==3||paid.embers!==2||paid.lastSalvage||Talents.read(cls).free!==9)throw Error('Dust balance');
        GearStash.saveTalents(cls,[1,4]);
        if(GearStash.resetTalents(cls,bill))throw Error('Stale reset');
        localStorage.removeItem('ec_gear_stash_v1');
        localStorage.removeItem('ec_ruins_collection_v1');
      }
    });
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
      Object.assign(db.profiles.knight,{talents:[2,4],dust:7,embers:1});
      db.profiles.ranger={talents:[4,0],journey:{waves:[15,15,0]}};
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
      if(Talents.read('knight').ranks.join()!=='1,4'||Talents.read('ranger').ranks.join()!=='4,0')throw Error('legacy specialization');
      for(const ranks of [[4,4],[4,2],[3,3]]){
        let refused=false;
        try{GearStash.saveTalents('knight',ranks);}catch{refused=true;}
        if(!refused)throw Error('accepted over-budget build');
      }
      if(!GearStash.resetTalents('knight',GearStash.talentResetQuote('knight')))throw Error('legacy reset');
    });
    await click('talentButton');
    await page.evaluate(()=>{
      const buttons=document.querySelectorAll('#branches button');
      for(const i of [0,2,4,6,1,3,5])buttons[i].click();
    });
    await click('talentSave');
    assert.equal(await page.locator('#kit .art-knight').count(),5,'saving from the lobby refreshes skills without reloading');
    await reloadToMenu(page);
    assert.deepEqual(await page.evaluate(()=>Talents.read('knight').ranks),[4,1]);
    assert.equal(await page.locator('#hero-knight .art-knight').count(),1);
    assert.equal(await page.locator('#kit button').nth(3).getAttribute('aria-label'),'圣光回旋');
    await click('talentButton');
    await page.evaluate(()=>{
      // Cross the two branches on a short screen, including rows below the fold.
      probe.setPad(true);
      const list=document.getElementById('branches');
      for(const [key,index] of [[-1,0],[13,2],[13,4],[13,6],[15,7],[12,5],[12,3],[12,1]]){
        probe.gpMenuNav(.01,0,0,()=>false,i=>i===key);
        const node=list.children[index],rect=node.getBoundingClientRect(),box=list.getBoundingClientRect();
        if(!node.classList.contains('gp-focus')||rect.top<box.top-1||rect.bottom>box.bottom+1)
          throw Error('offscreen gamepad talent '+index);
      }
      probe.gpMenuNav(.01,0,0,()=>false,i=>i===1);
      probe.setPad(false);
      if(!document.getElementById('talentPanel').hidden)throw Error('gamepad Back');
      for(let i=0;i<20;i++){
        const el=document.createElement('div');el.innerHTML=probe.padGlyph(i);
        if(!el.querySelector('svg[data-pad="'+i+'"] path')||el.innerText)throw Error('pad glyph '+i);
      }
    });
    await page.evaluate(()=>__arena.startGame({cls:'knight',wave:3,cycle:0,opening:true,boons:[{i:1,c:1}]}));
    assert(await page.isHidden('#pingPlate')&&await page.isVisible('#btnPause'));
    await page.keyboard.press('n');
    assert(await page.isVisible('#talentPanel')&&await page.isHidden('#menu'));
    await page.locator('#branches button').first().click();
    assert.match(await page.textContent('#talentStatus'),/不能单独退点/);
    await click('talentReset');
    assert.match(await page.textContent('#talentBill'),/分解 1 碎片.*剩余 7 粉尘/);
    await page.keyboard.press('Escape');
    assert(await page.isHidden('#talentBill'));
    assert.deepEqual(await page.evaluate(()=>GearStash.materials('knight')),{dust:2,embers:1});
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>__arena.player.talents.join()),'4,1');
    await click('btnPause');await click('pauseTalents');
    const stopped=await page.evaluate(()=>__arena.game.time);
    await click('talentReset');
    assert.equal(await page.evaluate(()=>__arena.game.time),stopped);
    await click('talentSave');
    assert.deepEqual(await page.evaluate(()=>GearStash.materials('knight')),{dust:7,embers:0});
    assert.deepEqual(await page.evaluate(()=>GearStash.materials('mage')),{dust:0,embers:0});
    assert(await page.isDisabled('#talentReset'));
    await click('talentClose');await click('btnResume');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.state,__arena.player.talents,Talents.read('knight').free]),['playing',[0,0],9]);
    assert.equal(await page.textContent('#talentCount'),'9');
    assert.equal(await page.locator('#skills .art-knight').count(),0,'reset restores base kit');
    assert.equal(await page.textContent('#skills [data-k=u] .sname'),'旋风斩');
    await click('btnPause');
    assert.equal(await page.locator('#pause .mini-btn .art:visible').count(),4);
    await click('pauseTalents');
    await page.evaluate(()=>{const b=document.querySelectorAll('#branches button');for(const i of [0,2,4,6,1])b[i].click();});
    await click('talentSave');
    assert(await page.isVisible('#pause')&&await page.isHidden('#talentCount'));
    assert.match(await page.textContent('#hName'),/圣骑士/);
    assert.equal(await page.locator('#skills .art-knight').count(),5);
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
      const bossLabel=()=>document.querySelector('#bossName').textContent;
      const greta=bossLabel();
      hit(e);tick(4.3);h.updateHUD();
      ok(greta!==bossLabel()&&!document.querySelector('#bossPortrait'),'successor updates the compact boss label');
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
      const twin=RunGear.receive(p.gear,{slot:'weapon',rank:8,quality:2,style:'twinfang',source:'solo:18'}).item;
      ok(twin&&RunGear.swap(p.gear,'weapon',twin,p.talents),'equip twin blades');
      h.heroAttack(p,0,e);ok(g.projectiles.length>0,'bow beyond 1m');
      g.projectiles.length=0;p.cds.atk=0;e.z=1+(e.r||0)-.1;
      h.heroAttack(p,0,e);ok(!g.projectiles.length&&p.res===5,'twin strikes');
      const health=p.hp;p.inv=0;h.hurtPlayer(20,0,3);
      ok(!p.bladeGuard&&health-p.hp===Math.round(20*p.armor*.65),'one guarded hit');
      p.inv=0;h.hurtPlayer(20,0,3);
      ok(health-p.hp===Math.round(20*p.armor*.65)+Math.round(20*p.armor),'guard consumed');
      p=run(18,'mage');p.talents=[4,0];e=boss('ogre');e.z=3;
      h.useSkill(p,0,0);hit(e,1,{kind:'fire',act:{}});
      ok(p.iceWard>0&&!e.chill,'boss shatter');
      p.talents=[0,4];h.ultCast(0,3);h.updateZones(.2);
      ok(p.hp<p.maxHp&&e.hex>0,'blood inferno');
      hit(e,10,{kind:'meteor',sk:1,act:{}});ok(!e.hex,'meteor detonation');
      // Both presentations use the original combat data, including when inputs change.
      const find=sel=>document.querySelector(sel);
      for(const [cls,ranks,path,ult] of [
        ['ranger',[4,0],'sharpshooter','落日齐射'],['ranger',[0,4],'assassin','裂影齐射'],
        ['mage',[4,0],'whiteMage','极光焰'],['mage',[0,4],'warlock','血焰祭']
      ]){
        p=run(4,cls,0);p.talents=ranks;h.buildSkillBar();h.renderControlGuide();
        const icons=[...document.querySelectorAll('#skills .art-'+cls)];
        ok(new Set(icons.map(el=>el.style.backgroundPosition)).size===5,path+' skills');
        ok(h.branchPortrait(cls,ranks).includes('art-'+cls)&&find('#castBar').dataset.path===path,path+' portrait');
        ok(find('#kbGrid [data-bind=u] span').textContent===ult,path+' bindings');
        h.heroAttack(p,0);h.useSkill(p,0,0);h.useSkill(p,1,0);h.ultCast(0,8);
        if(cls==='ranger'){
          ok(find('#castBar span').textContent===ult,path+' draw');
          h.castDone(p);
          ok(g.projectiles.filter(o=>o.kind==='blastarrow'&&o.dmg===10).length===5,path+' volley');
        }else ok(g.zones.some(o=>o.kind==='inferno'&&o.blood===(path==='warlock')),path+' inferno');
        const shots=[...g.zones,...g.projectiles].filter(o=>o.team===0);
        ok(shots.length>=3&&shots.every(o=>o.theme?.id===path),path+' launch');
        p.talents=[0,0];h.buildSkillBar();h.updateZones(.8);h.updateFx(.04);
        ok(!find('#skills .art-'+cls)&&!find('#castBar').dataset.path&&shots.every(o=>o.theme?.id===path),path+' reset');
      }
      for(const [ranks,ult,ward] of [[[4,0],'圣光回旋','圣佑'],[[0,4],'血刃风暴','狼魂']]){
        p=run(4,'knight',0);p.talents=ranks;h.buildSkillBar();
        const icons=[...document.querySelectorAll('#skills .art-knight')];
        ok(new Set(icons.map(el=>el.style.backgroundPosition)).size===5,'five distinct skills');
        ok(find('#skills [data-k=jump] .art-skills'),'jump stays shared');
        for(const pad of [false,true]){
          h.setPad(pad);h.renderControlGuide();
          ok(find('#kbGrid [data-bind=u] span').textContent===ult&&find('#kbGrid [data-bind=u] .art-knight'),'bindings');
        }
        h.setPad(false);
        h.heroAttack(p,0);h.useSkill(p,0,0);h.useSkill(p,1,0);h.ultCast(0,0);
        h.updatePlayer(.04);h.updateFx(.04);h.updateHUD();h.renderBuffs();
        ok(p.shield.visible&&p.shield.children[0].visible&&find('#castBar span').textContent===ult,'wall and spin');
        ok(find('#buffBar [data-effect=wall]').getAttribute('aria-label')===ward&&find('#buffBar [data-effect=spin] .art-knight'),'active statuses');
        ok(p.def.ult.name==='旋风斩'&&p.def.ult.dmg===19&&p.def.ult.cd===20,'shared class intact');
        p=run(4,'knight',0);p.talents=ranks;
        h.heroCharge(p,0,null);h.updatePlayer(.04);h.updateFx(.04);
        ok(p.charging&&p.chargeDist>0,'charge trail');
      }
      h.clearWorld();
    });
    assert.deepEqual(errors,[]);
    console.log('PASS talents, milestones, input, class combos, boss transitions, rescue, succession and continuous packs');
  }finally{await browser?.close();await server.stop();}
});
