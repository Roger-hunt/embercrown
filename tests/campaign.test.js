'use strict';
require('./sets.test');
require('./forge.test');
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');
async function firstJourney(browser,url){
  const {page,ctx,errors}=await openGame(browser,url,{
    context:{locale:'zh-CN',viewport:{width:1280,height:640}},
    documentTransform:html=>html.replace('window.__arenaCtl = ctl;', 'window.tickWave=updateWave;window.tickCorpses=updateCorpses;window.loseArena=killPlayer;window.__arenaCtl = ctl;')
      .replace('function geo(kind, ...a) {',`function geo(kind, ...a) {
        if(kind==='ico'&&a[0]===.19&&a[1]===0)window.skulls++;
        if(window.breakPortal&&kind==='circle'&&a[0]===1.15)throw Error('preview interrupted');
      `)
  });
  try{
    const click=id=>page.click('#'+id);
    await page.evaluate(async()=>{
      const a=__arena,g=a.game;
      document.getElementById('btnStart').click();document.getElementById('boon-0').click();
      for(let wave=1;wave<=15;wave++){
        if(wave%5===0){
          const boss=g.spawnQ[0];
          a.hurtEnemy(a.spawnEnemy(boss.type||boss,4,3),1e7);
        }
        g.phase='fight';g.spawnQ.length=0;tickWave(0);
        if(!document.getElementById('ruinsPanel').hidden||(!document.getElementById('cycleFinish').hidden&&wave<15))
          throw Error('Unexpected panel on wave '+wave);
        if(wave%5===0){
          const corpse=g.corpses.at(-1);
          if(g.state!==(wave===15?'cycleClear':'playing')||!corpse?.e.boss)throw Error('Boss death interrupted play');
          const root=corpse.e.root,scale=root.scale.clone();
          tickCorpses(1.5);
          if(root.rotation.x>-1||!root.parent||!root.scale.equals(scale))throw Error('Expected a full-size fallen boss');
          tickCorpses(1.1);
          if(root.parent)throw Error('Corpse not removed');
        }
        if(wave<15)document.getElementById('btnSkipWait').click();
      }
      window.skulls=0;
    });
    assert.deepEqual(await page.evaluate(()=>GearStash.journey('knight').waves),[15,0,0]);
    await page.keyboard.press('Space');
    await page.waitForSelector('#cycleFinish');
    assert.equal(await page.locator('#cycleReward').innerText(),'获得普通副本钥匙 ×1');
    assert.ok(await page.locator('#ruinsPanel').isHidden());
    await click('journeyDungeon');
    assert.ok(await page.locator('#cycleFinish').isHidden());
    assert.equal(await page.evaluate(()=>window.skulls),0);
    assert.doesNotMatch(await page.locator('.ruins-intro').innerText(),/暂不可用/);
    assert.equal(await page.locator('.ruins-class:visible').count(),3);
    assert.match(await page.locator('#ruinsDifficulty').innerText(),/普通/);
    assert.ok(await page.locator('#ruinsStart').isVisible());
    await reloadToMenu(page);
    assert.equal(await page.locator('#btnRuins').innerText(),'普通副本');
    assert.match(await page.locator('#cycleButton').innerText(),/15\/15.*普通副本钥匙/);
    await page.evaluate(()=>{window.breakPortal=true;});
    await click('btnRuins');
    assert.match(await page.locator('.ruins-intro').innerText(),/暂不可用/);
    await click('ruinsBack');await click('btnRuins');
    await page.evaluate(()=>{window.breakPortal=false;});
    await click('ruinsStart');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.ruins.room,__arena.game.ruins.difficulty,__arena.game.ruins.party.length]),['gate',0,2]);
    assert.equal(await page.evaluate(()=>GearStash.journey('knight').waves[0]),15);
    await reloadToMenu(page);await click('btnRuins');
    assert.match(await page.locator('#ruinsDifficulty').innerText(),/一周目清完 15 波/);
    assert.ok(await page.locator('#ruinsContinue').isVisible());
    assert.deepEqual(await page.evaluate(()=>GearStash.journey('knight').keys),[0,0,0,0]);
    await click('ruinsContinue');
    const wipe=async()=>{
      await page.evaluate(()=>{__arena.game.ruins.rescued=true;__arena.player.dead=true;});
      await page.waitForFunction(()=>__arena.game.state==='ruinsFailed');
    };
    for(let remaining=2;remaining>=0;remaining--){
      await wipe();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.ec_ruins_v1).retries),remaining);
      if(remaining===1){
        await reloadToMenu(page);await click('btnRuins');await click('ruinsContinue');
      }else await click('ruinsRetry');
      assert.equal(await page.evaluate(()=>__arena.game.ruins.retries),remaining);
    }
    await wipe();
    assert.equal(await page.evaluate(()=>localStorage.getItem('ec_ruins_v1')),null);
    assert.equal(await page.locator('#ruinsRetry').count(),0);
    await click('ruinsBack');await click('btnRuins');await click('ruinsStart');
    assert.ok(await page.locator('#ruinsTier0').isVisible());
    assert.equal(await page.evaluate(()=>__arena.game.ruins),null);
    await click('ruinsBack');await click('ruinsBack');
    await click('btnStart');await click('boon-0');
    const banked=await page.evaluate(()=>{
      const a=__arena;
      a.startWave(6);
      const {item}=RunGear.receive(a.player.gear,{slot:'weapon',rank:9,style:'lich',source:'solo:6'});
      a.game.pendingLoot.push(item.id);
      loseArena();
      return [localStorage.getItem('ec_solo_save_v1'),GearStash.embers('knight'),item.id];
    });
    assert.equal(banked[0],null);
    await click('btnRetry');
    assert.deepEqual(await page.evaluate(id=>[__arena.game.wave,__arena.player.boons.length,
      __arena.player.gear.bag.some(item=>item.id===id),GearStash.embers('knight')],banked[2]),[1,0,false,banked[1]]);
    console.log('PASS arena defeat clears checkpoint immediately and resets temporary loot and blessing');
    console.log('PASS 3 retries survive reload, fourth wipe ends run and requires another key');
    assert.deepEqual(errors,[]);
    console.log('PASS fresh 15 waves, Normal roster, reload, preview failure and dungeon entry');
  }finally{await ctx.close();}
}
main(async()=>{
  const server=await startServer(3973),browser=await launch();
  try{
    await firstJourney(browser,server.url);
    const {page,errors}=await openGame(browser,server.url,{
      context:{locale:'zh-CN'},
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='0';},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.campaignTest={updateWave,ruins};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(45000);
    const click=id=>page.click('#'+id);
    const route=()=>page.evaluate(()=>{
      const j=campaignTest.ruins.path();
      return [j.highest,...[0,1,2,3].map(i=>j.open(i))];
    });
    const clear=async n=>page.evaluate(wave=>{
      const a=__arena,g=a.game;
      a.startWave(wave);g.phase='fight';g.spawnQ.length=0;
      campaignTest.updateWave(0);
    },n);
    assert.deepEqual(await route(),[0,false,false,false,false]);
    await click('btnRuins');await click('ruinsStart');
    assert.equal(await page.locator('.ruinsTiers button:disabled').count(),4);
    await click('ruinsBack');await click('ruinsBack');
    for(let i=0;i<3;i++){
      await click(i===0?'btnStart':'ruinsNext');
      assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave,__arena.player.boons.length]),[i,1,0]);
      await click('boon-0');
      if(i===0)await page.evaluate(()=>{
        const {player:p,game:g}=__arena;
        const {item}=RunGear.receive(p.gear,{slot:'weapon',style:'frost',rank:4,source:'solo:14'});
        g.pendingLoot.push(item.id);
        RunGear.swap(p.gear,'weapon',item);
        RunGear.apply(p);
      });
      if(i===1){
        const status=()=>page.evaluate(()=>{
          const p=__arena.player;
          return [GearStash.embers('knight'),RunGear.level(p.gear,'weapon'),Math.round(100*p.dmgMul/p.beforeGear.dmgMul)];
        });
        const [balance,level,dmg]=await status();
        assert.deepEqual([balance,level],[10,0]);
        await page.keyboard.press('b');await click('bagForge');
        const forge=page.locator('#forgeList [data-slot=weapon] button');
        await forge.click();
        assert.deepEqual(await status(),[6,1,dmg+2]);
        assert.ok(await forge.isDisabled());
        assert.equal(await page.locator('#forgeList .lit').count(),1);
        await click('bagForge');await click('bagClose');
        console.log('PASS arena + dungeon embers, forge cost, live damage and insufficient balance');
      }
      await clear(14);await click('btnSkipWait');
      await reloadToMenu(page);await click('btnContinue');
      assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[i,15]);
      if(i===1)assert.deepEqual(await page.evaluate(()=>[GearStash.embers('knight'),RunGear.level(__arena.player.gear,'weapon')]),[6,1]);
      assert.equal((await route())[i+1],false);
      if(i===0)await page.evaluate(()=>{
        const set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){
          if(k==='ec_gear_stash_v1'){Storage.prototype.setItem=set;throw Error('settlement failed');}
          return set.call(this,k,v);
        };
      });
      await clear(15);
      if(i===0){
        await page.waitForSelector('#retryBank');
        assert.equal((await route())[1],false);
        assert.ok(await page.locator('#cycleKey').isHidden());
        assert.ok(await page.locator('#journeyDungeon').isHidden());
        await click('retryBank');
      }
      assert.equal(await page.evaluate(()=>localStorage.getItem('ec_solo_save_v1')),null);
      assert.equal((await route())[i+1],true);
      await page.waitForSelector('#cycleFinish');
      assert.equal(await page.locator('#cycleReward').innerText(),'获得'+['普通','英雄','史诗'][i]+'副本钥匙 ×1');
      assert.ok(await page.locator('#ruinsPanel').isHidden());
      assert.equal((await route())[0],i);
      assert.equal(await page.evaluate(i=>GearStash.journey('knight').keys[i],i),1);
      await click('journeyDungeon');
      assert.doesNotMatch(await page.locator('.ruins-intro').innerText(),/暂不可用/);
      assert.ok((await page.locator('#ruinsDifficulty').innerText()).includes(['普通','英雄','史诗'][i]));
      await click('ruinsStart');
      assert.equal(await page.evaluate(()=>__arena.game.ruins.difficulty),i);
      assert.equal(await page.evaluate(i=>GearStash.journey('knight').keys[i],i),0);
      if(i===1)assert.equal(await page.evaluate(()=>RunGear.level(__arena.player.gear,'weapon')),1);
      // The full encounter and its mechanics are exercised in ruins.test.js.
      await page.evaluate(()=>{__arena.player.z=2;});
      await page.waitForFunction(()=>__arena.game.ruins.combat);
      await require('./keeper-helper')(page);
      await page.waitForSelector('#ruinsPanel.film');await click('ruinsBack');
      await page.waitForSelector('#ruinsPanel.report');
      assert.equal(await page.locator('#ruinsNext').innerText(),['进入二周目','进入三周目','进入无尽竞技场'][i]);
      assert.equal((await route())[0],i+1);
      assert.equal(await page.evaluate(()=>GearStash.journey('knight').keys[3]),i===2?1:0);
      console.log('PASS cycle',i+1,'resume, boss settlement and next dungeon');
    }
    assert.deepEqual(await route(),[3,true,true,true,true]);
    await click('ruinsNext');await click('boon-0');await clear(15);await click('btnSkipWait');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave,GearStash.journey('knight').endless[__arena.player.def.id]]),[3,16,15]);
    await page.keyboard.press('Escape');await click('btnQuit');await click('cycleButton');await click('cycle-0');await click('btnStart');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[0,1]);
    await click('boon-0');await clear(15);
    await page.waitForSelector('#cycleFinish');
    assert.equal(await page.locator('#cycleReward').innerText(),'获得普通副本钥匙 ×1');
    await click('cycleMenu');
    assert.ok(await page.locator('#menu').isVisible());
    await click('btnStart');
    // A pre-cycle save beyond wave 15 stays playable, without granting a fresh endless run.
    await page.evaluate(()=>{
      const old=JSON.parse(localStorage.ec_solo_save_v1);delete old.cycle;old.wave=21;
      localStorage.ec_solo_save_v1=JSON.stringify(old);
      localStorage.removeItem('ec_gear_stash_v1');
      localStorage['embercrown-best-cleared']='20';
      localStorage.ec_ruins_collection_v1=JSON.stringify({v:1,best:{},records:[{},{knight:213}]});
    });
    await reloadToMenu(page);
    assert.deepEqual(await route(),[2,true,true,true,false]);
    await click('btnContinue');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[3,21]);
    assert.deepEqual(errors,[]);
    console.log('PASS optional Legendary, endless wave 16, per-class best and cycle replay');
  }finally{await browser.close();await server.stop();}
});
