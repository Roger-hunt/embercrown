'use strict';
require('./sets.test');
require('./forge.test');
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');
main(async()=>{
  const server=await startServer(3973),browser=await launch();
  try{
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
      await click('btnStart');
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
          return [GearStash.embers(),RunGear.level(p.gear,'weapon'),Math.round(100*p.dmgMul/p.beforeGear.dmgMul)];
        });
        const [balance,level,dmg]=await status();
        assert.deepEqual([balance,level],[11,0]);
        await click('btnBag');await click('bagForge');
        const forge=page.locator('#forgeList [data-slot=weapon] button');
        await forge.click();
        assert.deepEqual(await status(),[5,1,dmg+2]);
        assert.ok(await forge.isDisabled());
        assert.equal(await page.locator('#forgeList .lit').count(),1);
        await click('bagForge');await click('bagClose');
        console.log('PASS arena + dungeon embers, forge cost, live damage and insufficient balance');
      }
      await clear(14);await click('btnSkipWait');
      await reloadToMenu(page);await click('btnContinue');
      assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[i,15]);
      if(i===1)assert.deepEqual(await page.evaluate(()=>[GearStash.embers(),RunGear.level(__arena.player.gear,'weapon')]),[7,1]);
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
        await click('retryBank');
      }
      assert.equal(await page.evaluate(()=>localStorage.getItem('ec_solo_save_v1')),null);
      assert.equal((await route())[i+1],true);
      assert.equal((await route())[0],i);
      await click('journeyDungeon');await click('ruinsStart');
      assert.equal(await page.evaluate(()=>__arena.game.ruins.difficulty),i);
      if(i===1)assert.equal(await page.evaluate(()=>RunGear.level(__arena.player.gear,'weapon')),1);
      // The full encounter and its mechanics are exercised in ruins.test.js.
      await page.evaluate(()=>{__arena.player.z=2;});
      await page.waitForFunction(()=>__arena.game.ruins.combat);
      await page.evaluate(()=>{const r=__arena.game.ruins;r.room='well';r.victory=true;});
      await page.waitForSelector('#ruinsPanel.film');await click('ruinsBack');
      await page.waitForSelector('#ruinsPanel.report');await click('ruinsBack');
      assert.equal((await route())[0],i+1);
      console.log('PASS cycle',i+1,'resume, boss settlement and next dungeon');
    }
    assert.deepEqual(await route(),[3,true,true,true,true]);
    await click('btnStart');await click('boon-0');await clear(15);await click('btnSkipWait');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave,GearStash.journey().endless[__arena.player.def.id]]),[3,16,15]);
    await page.keyboard.press('Escape');await click('btnQuit');await click('cycleButton');await click('cycle-0');await click('btnStart');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[0,1]);
    // A pre-cycle save beyond wave 15 stays playable, without granting a fresh endless run.
    await page.evaluate(()=>{
      const old=JSON.parse(localStorage.ec_solo_save_v1);delete old.cycle;old.wave=21;
      localStorage.ec_solo_save_v1=JSON.stringify(old);
      localStorage.removeItem('ec_gear_stash_v1');
      localStorage['embercrown-best-cleared']='20';
      localStorage.ec_ruins_collection_v1=JSON.stringify({v:1,best:{},records:[{},{mage:213}]});
    });
    await reloadToMenu(page);
    assert.deepEqual(await route(),[2,true,true,true,false]);
    await click('btnContinue');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.cycle,__arena.game.wave]),[3,21]);
    assert.deepEqual(errors,[]);
    console.log('PASS optional Legendary, endless wave 16, per-class best and cycle replay');
  }finally{await browser.close();await server.stop();}
});
