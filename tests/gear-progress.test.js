'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,reloadToMenu,frames,main}=require('./lib');

main(async()=>{
  const server=await startServer(3979);
  let browser;
  try {
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url,{
      init:()=>{
        localStorage.setItem('ec_autoatk','0');
        window.padTest={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
        navigator.getGamepads=()=>[padTest];
      },
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.progressTest={updateWave,showOver,held};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(45000);
    await page.click('#hero-knight');await page.click('#btnStart');
    const button=async(i,pressed)=>{await page.evaluate(([i,v])=>{padTest.buttons[i].pressed=v;},[i,pressed]);await frames(page,4);};
    const press=async i=>{await button(i,true);await button(i,false);};
    const focused=async selector=>assert.equal(await page.locator(selector+' .gp-focus').count(),1,'expected pad focus in '+selector);
    await press(8);await button(1,true);
    assert(await page.isVisible('#upgrade'));await button(1,false);
    await press(2);
    assert.deepEqual(await page.evaluate(()=>[__arena.game.wave,__arena.player.boons.length]),[1,1]);
    assert(await page.isVisible('#btnPause')&&await page.isHidden('.hud-tools'));
    await press(14);await focused('#talentPanel');
    await press(8);assert(await page.isHidden('#bagPanel'));
    await press(1);assert(await page.isHidden('#talentPanel'));
    assert.equal(await page.evaluate(()=>__arena.game.state),'playing');
    await press(12);
    assert.ok(await page.isVisible('#charPanel .hint svg[data-pad="12"]'));
    assert.equal(await page.locator('#skills .key svg').count(),6);
    assert(await page.locator('#skills .slot:not(.touch-only)').evaluateAll(slots=>slots.length===5&&slots.every(slot=>{
      const rect=sel=>slot.querySelector(sel).getBoundingClientRect();
      const key=rect('.key'),label=rect('.sname'),art=rect('.ico');
      return key.width>0&&key.right<=label.left+.5&&key.top>=art.bottom-1&&Math.abs(key.bottom-label.bottom)<1;
    })),'controller bindings sit beside skill names below the artwork');
    const drive=async (axis,value)=>{await page.evaluate(([axis,value])=>{padTest.axes[axis]=value;},[axis,value]);await frames(page,4);};
    const scroll=()=>page.locator('#charPanel').evaluate(el=>el.scrollTop);
    const motion=()=>page.evaluate(()=>__arenaCtl.ml);
    await drive(1,1);assert(await scroll()>0,'left stick scrolls the character sheet');
    assert.equal(await motion(),0);
    await press(12);assert.equal(await motion(),0,'held scroll cannot move the hero on close');
    await drive(1,0);await drive(1,-1);assert(await motion()>.9);
    await drive(1,0);
    const camera=()=>page.evaluate(()=>{const {dist,pitch,camYaw}=__arenaCtl;return {dist,pitch,camYaw};});
    const original=await camera();
    await button(10,true);await drive(3,-1);
    const near=await camera();assert(near.dist<original.dist);assert.equal(near.pitch,original.pitch);
    // Sample after releasing the stick. Another animation frame can run between Playwright calls.
    await drive(3,1);await drive(3,0);const far=await camera();assert(far.dist>near.dist);assert.equal(far.pitch,original.pitch);
    await button(10,false);await drive(3,1);
    assert((await camera()).pitch>far.pitch);assert.equal((await camera()).dist,far.dist);
    await drive(3,0);await press(12);
    await page.keyboard.press('KeyC');await page.keyboard.press('KeyC');
    assert.match(await page.innerText('#charPanel .hint'),/C/);
    await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointerdown',{pointerType:'touch'})));
    assert.ok(await page.isHidden('#charPanel .hint'));
    assert.equal(await page.locator('#skills .key:visible').count(),0);
    await press(12);assert.ok(await page.isHidden('#charPanel'));
    await page.keyboard.press('KeyC');await page.keyboard.press('KeyC');
    await page.evaluate(()=>{
      __arena.game.phaseT=500;
      RunGear.store(__arena.player.gear,{slot:'weapon',style:'base',rank:3});
    });
    await press(8);await focused('#bagList');assert(await page.isVisible('#bagPadGuide'));
    const focusOn=async id=>assert.equal(await page.evaluate(()=>document.querySelector('#bagPanel .gp-focus')?.id),id);
    assert(await page.isDisabled('#bagClean'));
    await press(12);await focusOn('lootFilter');
    await press(0);assert.equal(await page.inputValue('#lootFilter'),'relics');
    await press(4);await focusOn('lootFilter');
    await press(12);await focusOn('bagForge');
    await press(0);assert(await page.isVisible('#forgeBody'));
    await press(1);await focusOn('bagForge');
    await press(15);await focusOn('bagChar');await press(0);assert(await page.isHidden('#charPanel'));
    await press(15);await focusOn('bagClose');await press(14);await press(0);assert(await page.isVisible('#charPanel'));
    await press(13);await focusOn('lootFilter');await press(13);await focused('#bagList');
    await press(0);await focused('#cpEquipment');assert.equal(await page.locator('#bagList button').count(),0);
    await press(0);await focused('#bagList');await press(0);
    await press(8);
    await page.evaluate(()=>{
      const gear=__arena.player.gear;
      RunGear.store(gear,{slot:'cape',style:'base',rank:6});
      RunGear.store(gear,{slot:'cape',style:'jade',rank:3});
      __arena.game.pendingLoot=gear.bag.map(item=>item.id);
    });
    await press(8);await focused('#bagList');
    await page.evaluate(()=>{padTest.axes[1]=-1;});await frames(page,2);
    await page.evaluate(()=>{padTest.axes[1]=0;});await frames(page,2);
    await focusOn('bagClean');
    await press(14);await focusOn('lootFilter');
    await press(14);await focusOn('bagSalvage');await press(0);await press(13);
    await press(0);await press(0);await focusOn('bagUndo');
    await press(0);await focusOn('bagSalvage');
    await press(1);await focusOn('bagSalvage');
    await press(15);await focusOn('lootFilter');await press(15);await focusOn('bagClean');
    await press(0);await focusOn('bagUndo');assert.equal(await page.locator('#bagList button').count(),1);
    await press(0);await focusOn('bagClean');assert.equal(await page.locator('#bagList button').count(),2);
    await press(12);await focusOn('bagForge');await press(13);await focusOn('lootFilter');
    await press(13);await focused('#bagList');await press(14);await focused('#cpEquipment');
    await page.evaluate(()=>{
      for(const style of Object.keys(RunGear.appearances)) for(const slot of ['armor','weapon'])
        RunGear.store(__arena.player.gear,{slot,style,rank:8});
    });
    await press(5);assert.equal(await page.inputValue('#lootFilter'),'relics');
    await press(5);assert.equal(await page.inputValue('#lootFilter'),'weapon');
    await press(4);assert.equal(await page.inputValue('#lootFilter'),'relics');
    await press(15);await focused('#bagList');await press(0);await focused('#cpEquipment');
    assert.equal(await page.evaluate(()=>__arena.player.gear.worn.weapon.rank),8);
    await press(15);await press(13);await press(12);await press(14);await focused('#cpEquipment');
    await press(15);
    await page.evaluate(()=>{padTest.axes[1]=1;});
    await page.waitForFunction(()=>document.querySelector('.bag-body').scrollTop>40);
    await page.evaluate(()=>{padTest.axes[1]=0;});await frames(page,2);
    assert(await page.evaluate(()=>{
      const box=s=>document.querySelector(s).getBoundingClientRect(),b=box('#bagList .gp-focus');
      return b.top>=box('.stash-head').bottom&&b.bottom<=box('.bag-body').bottom;
    }));
    await button(5,true);await button(1,true);
    assert.deepEqual(await page.evaluate(()=>[__arena.game.state,progressTest.held('e'),progressTest.held('u'),__arenaCtl.aiming]),['playing',false,false,false]);
    await button(5,false);await button(1,false);
    await press(9);await press(8);await focused('#bagList');await press(1);
    assert(await page.isVisible('#pause'));await press(9);
    console.log('PASS gamepad character scroll, zoom, toolbars, cleanup, undo, filters, columns, scroll, swap, held buttons, pause and blessings');

    const reload=async()=>{
      await reloadToMenu(page);
      await page.click('#btnContinue');
    };
    const best=()=>page.evaluate(()=>GearStash.load().profiles[__arena.player.def.id]?.best||0);
    for(const [cls,wave,previous] of [['knight',10,0],['ranger',20,0],['mage',30,0]]) {
      if(cls!=='knight') {
        await page.keyboard.press('Escape');await page.click('#btnQuit');
        await page.click('#hero-'+cls);await page.click('#btnStart');await page.click('#boon-0');
      }
      assert.equal(await best(),previous,'each class starts independently');
      await page.evaluate(n=>{
        const a=__arena;a.startWave(n);a.player.dead=true;a.game.phase='fight';a.game.spawnQ.length=0;
        progressTest.updateWave(0);progressTest.showOver();
      },wave);
      assert.equal(await best(),previous);assert.equal(await page.evaluate(()=>Number(localStorage['embercrown-best-'+__arena.player.def.id])),wave);
      await page.click('#btnRetry');await page.click('#boon-0');
      await page.evaluate(n=>{
        const a=__arena;a.startWave(n);a.game.phase='fight';a.game.spawnQ.length=0;progressTest.updateWave(0);
      },wave);
      assert.equal(await best(),wave);
      await reload();assert(await page.isHidden('#upgrade'));assert.equal(await best(),wave);
      assert.deepEqual(await page.evaluate(()=>[__arena.player.def.id,__arena.player.boons.length]),[cls,1]);
      await reload();
      assert.deepEqual(await page.evaluate(()=>[__arena.game.state,__arena.game.wave]),['playing',wave+1]);
      assert.equal(await best(),wave);
    }
    await page.evaluate(()=>{
      const a=__arena;a.startWave(1);a.game.phase='fight';a.game.spawnQ.length=0;progressTest.updateWave(0);
    });
    assert.equal(await page.evaluate(()=>__arena.game.phase),'cleared');
    assert.equal(await best(),30,'clearing a lower wave cannot reduce the class record');
    assert.deepEqual(await page.evaluate(()=>['knight','ranger','mage'].map(cls=>GearStash.load().profiles[cls].best)),[10,20,30]);
    assert.deepEqual(errors,[]);console.log('PASS independent waves 10/20/30 across classes, defeat, clear, reload, one blessing and automatic resume');
  } finally {if(browser) await browser.close();await server.stop();}
});
