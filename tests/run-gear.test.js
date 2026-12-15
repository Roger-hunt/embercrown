'use strict';
const assert = require('node:assert/strict');
const { startServer, launch, openGame, frames, main } = require('./lib');

main(async () => {
  const server = await startServer(3978);
  let browser;
  try {
    browser = await launch();
    const {page, ctx, errors} = await openGame(browser, server.url, {
      context: {locale:'zh-CN'},
      documentTransform: html => html.replace('window.__arenaCtl = ctl;',
        'window.lootTest={BOONS,chooseBoon,updateWave,get preview(){return preview.rig.outfit;}};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(12000);
    await page.click('#hero-knight');
    await page.click('#btnStart');
    const read = () => page.evaluate(() => {
      const {gear, hp, maxHp, dmgMul, rig, beforeGear} = __arena.player;
      return {gear, hp: Math.round(hp), maxHp, dmgMul, outfit: rig.outfit, beforeGear};
    });
    const initial = await read();
    const first = await page.evaluate(() => {
      const a=__arena, g=a.game;
      g.phaseT=500;
      a.hurtEnemy(a.spawnEnemy('goblin',10,0),1e7);
      const [drop]=g.loot;
      return [g.loot.length, !!drop.g.parent, a.player.gear.bag.length, drop.item.slot, drop.item.style];
    });
    assert.deepEqual(first,[1,true,0,'weapon','frost']);
    await page.evaluate(() => {
      const [drop]=__arena.game.loot;
      __arena.player.x=drop.x-2; __arena.player.z=drop.z;
    });
    await page.waitForFunction(() => !__arena.game.loot.length && __arena.player.gear.bag.length===1);
    assert.equal(await page.textContent('#bagCount'),'1');
    await page.keyboard.press('b');
    assert(await page.isVisible('#charPanel')&&await page.isVisible('#bagPanel'),'the compact character sheet and backpack stay open together');
    assert(await page.locator('#bagPanel').evaluate(el=>el.classList.contains('paired')));
    assert.equal(await page.locator('#cpEquipment .cp-gear-row').count(),5);
    await page.click('#bagChar');
    assert(await page.isHidden('#charPanel')&&await page.isVisible('#bagList'),'the character sheet can be collapsed inside the backpack');
    await page.keyboard.press('c');
    assert(await page.isVisible('#charPanel'));
    for(const [width,height] of [[812,375],[375,812]]) {
      await page.setViewportSize({width,height});await frames(page,3);
      const a=await page.locator('#charPanel').boundingBox(),b=await page.locator('.bag-book').boundingBox();
      assert(width>height?a.x+a.width<b.x:a.y+a.height<b.y,'panels must not overlap');
      assert(b.x+b.width<=width && b.y+b.height<=height);
    }
    await page.setViewportSize({width:960,height:540});
    const stopped=await page.evaluate(()=>__arena.game.time);
    await frames(page,5);
    assert.equal(await page.evaluate(()=>__arena.game.time),stopped);
    assert(await page.isHidden('#bagCount'));
    assert(await page.isDisabled('#bagClean'));
    assert.match(await page.locator('#bagList b + .gear-score').textContent(),/^GS [0-9]+$/);
    await page.click('#bagList [data-slot=weapon] button');
    const equipped=await read();
    assert.equal(equipped.outfit.weapon,'frost');
    assert(equipped.dmgMul>1 && equipped.gear.bag.length===0);
    assert.match(await page.textContent('#bagTotals'),/伤害/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('c');
    assert((await page.textContent('#charPanel')).includes('+'+Math.round((equipped.dmgMul-1)*100)+'%'));
    await page.keyboard.press('b');
    assert(await page.isVisible('#cpEquipment [data-slot=weapon] button'));
    await page.keyboard.press('b');
    assert(await page.isVisible('#charPanel') && await page.isHidden('#bagPanel'));
    assert.equal(await page.locator('#cpList dd').count(),8);
    assert.equal(await page.locator('#cpEquipment button').count(),0);
    await page.keyboard.press('c');
    const drops=await page.evaluate(()=>{
      const a=__arena,g=a.game;
      a.startWave(15);
      const boss=a.spawnEnemy('ogre',-15,0), elite=a.spawnEnemy('orc',0,-15,{elite:true});
      const random=Math.random;
      try {
        Math.random=()=>.5;
        a.hurtEnemy(boss,100);
        const dealt=boss.maxHp-boss.hp;
        a.hurtEnemy(boss,1e8);a.hurtEnemy(elite,1e8);
        const items=g.loot.map(d=>d.item.rank);
        const potions=g.pickups.length;
        g.phase='fight';g.spawnQ.length=0;lootTest.updateWave(0);
        return {dealt,items,potions,left:g.loot.length,phase:g.phase,bag:a.player.gear.bag.length};
      } finally { Math.random=random; }
    });
    assert.deepEqual(drops,{dealt:Math.round(100*equipped.dmgMul),items:[9,6],potions:4,left:0,phase:'cleared',bag:2});
    await page.evaluate(()=>{
      const p=__arena.player;
      RunGear.store(p.gear,{slot:'armor',style:'base',rank:9});
      RunGear.store(p.gear,{slot:'cape',style:'base',rank:3});
      __arena.openUpgrade();
    });
    await page.click('#upgradeBag');
    await page.keyboard.press('1');
    assert.equal(await page.evaluate(()=>__arena.game.state),'upgrade');
    await page.click('#bagList [data-slot=armor] button');
    assert.equal((await read()).maxHp,initial.maxHp+60);
    assert.equal((await read()).hp,initial.hp);
    await page.click('#bagClose');
    assert(await page.isVisible('#upgrade'));
    await page.evaluate(()=>{
      const p=__arena.player;
      p.hp=p.maxHp;
      lootTest.chooseBoon(lootTest.BOONS[2]);
      __arena.openUpgrade();lootTest.chooseBoon(lootTest.BOONS[0]);
      __arena.game.phaseT=500;
    });
    const blessed=await read();
    assert.equal(blessed.maxHp,initial.maxHp+60+Math.max(24,Math.round(initial.maxHp*.18)));
    assert.equal(blessed.hp,blessed.maxHp);
    assert.equal(blessed.dmgMul,1.18*equipped.dmgMul);
    await page.keyboard.press('Escape');
    await page.click('#pauseBag');
    await page.click('#cpEquipment [data-slot=armor] button');
    await page.click('#bagList [data-slot=armor] button');
    assert.equal((await read()).hp,blessed.maxHp-60,'no healing on repeated swaps');
    await page.click('#bagClose');
    assert(await page.isVisible('#pause'));
    assert.equal(await page.locator('#btnLoginQuality,#pause .ptool,#btnWardrobe').count(),0);
    assert.equal(await page.locator('[data-lang-btn]').count(),1);
    await page.click('#btnSettings');
    assert(await page.isVisible('#settings') && await page.isHidden('#pause'));
    await page.keyboard.press('b');await page.keyboard.press('c');
    assert(await page.isHidden('#bagPanel') && await page.isHidden('#charPanel'));
    await page.click('#btnKeybinds');
    assert(await page.isVisible('#keybinds') && await page.isHidden('#settings'));
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#settings'));
    await page.click('[data-lang-btn]');assert.equal(await page.textContent('#settingsTitle'),'Settings');
    await page.click('[data-lang-btn]');
    await page.click('#btnQuality');
    await page.keyboard.press('Escape');
    assert(await page.isVisible('#pause') && await page.isHidden('#settings'));
    assert.equal(await page.evaluate(()=>__arena.game.state),'paused');
    const checkpoint=await read();
    assert.equal(checkpoint.outfit.weapon,'frost');
    await page.click('#btnQuit');
    assert.deepEqual(await page.evaluate(()=>lootTest.preview),checkpoint.outfit,'menu matches equipped model');
    await page.click('#btnContinue');
    assert.deepEqual(await read(),checkpoint,'resume keeps loot order, stats and appearance');
    assert.equal(await page.locator('#buffBar button').count(),2);
    await page.click('#btnBag');
    await page.click('#cpEquipment [data-slot=weapon] button');
    const removed=await read();
    assert.equal(removed.dmgMul,1.18);
    assert.equal(removed.outfit.weapon,initial.outfit.weapon);
    await page.click('#bagClose');
    await page.keyboard.press('Escape');await page.click('#btnQuit');
    await page.click('#btnStart');
    assert.deepEqual(await read(),initial,'new runs reset gear');
    await page.evaluate(()=>{
      const a=__arena;a.game.phaseT=500;
      const gear=a.player.gear;
      for(const [slot,style,rank,special] of [
        ['weapon','base',9,'storm'],['weapon','frost',9,'storm'],['weapon','jade',9,'stride'],
        ['weapon','dawn',9,'stride'],['cape','base',6],['cape','jade',3],['shield','lich',1]
      ]) RunGear.store(gear,{slot,style,rank,special});
    });
    await page.keyboard.press('b');
    await page.click('#bagList [data-slot=weapon]:last-child button');
    const beforeClean=await read();
    assert.equal(await page.locator('#cpEquipment [data-slot=weapon] b + .gear-score').textContent(),'GS 93');
    await page.selectOption('#lootFilter','relics');
    assert.equal(await page.textContent('#bagClean'),'一键清理 (1)');
    assert.equal(await page.textContent('#bagList .gear-score.low'),'GS 93 ↓');
    await page.click('#bagClean');
    assert(await page.isDisabled('#bagClean'));
    assert.deepEqual((await read()).gear.bag.map(i=>i.style),['lich','jade','base','dawn','jade']);
    assert.deepEqual(await page.locator('#bagList .gear-score').allTextContents(),['GS 98','GS 98']);
    await page.click('#bagUndo');
    assert.deepEqual(await read(),beforeClean,'undo restores original order and leaves worn gear untouched');
    await page.selectOption('#lootFilter','');
    assert.equal(await page.locator('#bagList .gear-score.low').count(),2);
    await page.click('#bagClean');
    const afterClean=await read();
    assert.deepEqual(afterClean.gear.bag.map(i=>i.style),['lich','base','dawn','jade']);
    assert.deepEqual(afterClean.gear.worn,beforeClean.gear.worn);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec_solo_save_v1).gear),afterClean.gear);
    await page.keyboard.press('b');await page.keyboard.press('Escape');
    await page.click('#btnQuit');await page.click('#btnContinue');
    assert.deepEqual(await read(),afterClean,'resume keeps the cleaned bag');
    await page.keyboard.press('b');
    assert(await page.isHidden('#bagUndo') && await page.isDisabled('#bagClean'));
    const catalog=await page.evaluate(()=>{
      const ranks=Array.from({length:9},(_,i)=>RunGear.tier({rank:i+1}));
      const old=RunGear.create('knight',{bag:[{slot:'weapon',style:'base',rank:1}]});
      const epic=RunGear.create('mage',{bag:[{slot:'weapon',style:'lich',rank:7,special:'storm'}]}).bag[0];
      const boss=RunGear.roll('knight',25,20,{type:'ogre',boss:true},RunGear.create('knight'));
      return {ranks,armor:Object.values(RunGear.proficiency),prefix:!!old.bag[0].prefix,
        epic:RunGear.tier(epic)===3&&!!epic.special&&!epic.prefix,
        power:RunGear.attributes(epic).atkMul===20,boss:boss.style==='blackKnight'&&boss.rank===9&&!!boss.special,
        noSets:!('sets' in RunGear)};
    });
    assert.deepEqual(catalog,{ranks:[0,0,1,1,2,2,3,3,4],armor:['plate','leather','cloth'],prefix:true,epic:true,power:true,boss:true,noSets:true});
    const valid=await page.evaluate(()=>{
      const item={slot:'weapon',style:'base',rank:4};
      const gear=RunGear.create('mage',{worn:{weapon:{...item,dmgMul:99},shield:{...item,slot:'shield'}},
        bag:[{...item,rank:10},{...item,rank:2},{...item,style:'bad'},null,{...item,slot:'shield'}]});
      for(const rank of [5,7,6]) RunGear.store(gear,{...item,rank},true);
      return gear;
    });
    assert.deepEqual(valid,{worn:{weapon:{slot:'weapon',style:'base',rank:4,prefix:'fierce'}},
      bag:[{slot:'weapon',style:'base',rank:6,prefix:'fierce'},{slot:'weapon',style:'base',rank:7,special:'storm'}],unread:2});
    assert.deepEqual(errors,[]);
    await ctx.close();
    const touch=await openGame(browser,server.url,{context:{hasTouch:true,viewport:{width:812,height:375},locale:'en-US'}});
    const mobile=touch.page;
    await mobile.tap('#hero-mage');await mobile.tap('#btnStart');
    await mobile.evaluate(()=>{const a=__arena;a.game.phaseT=500;a.hurtEnemy(a.spawnEnemy('goblin',0,0),1e7);});
    await mobile.waitForFunction(()=>__arena.player.gear.bag.length===1);
    await mobile.tap('#btnPause');await mobile.tap('#btnSettings');
    assert(await mobile.isVisible('#btnHideJump') && await mobile.isHidden('#btnKeybinds'));
    await mobile.tap('#btnSettingsBack');await mobile.tap('#btnResume');
    await mobile.tap('#btnBag');
    assert.equal(await mobile.locator('#cpEquipment .cp-gear-row').count(),4);
    assert.match(await mobile.textContent('#bagList'),/Staff/);
    await mobile.tap('#bagList button');await mobile.tap('#bagClose');
    await mobile.evaluate(()=>{
      const g=__arena.player.gear;
      RunGear.store(g,{slot:'weapon',style:'base',rank:9,special:'stride'});
      RunGear.store(g,{slot:'weapon',style:'jade',rank:6});
    });
    await mobile.tap('#btnBag');await mobile.tap('#bagList [data-slot=weapon]:last-child button');
    await mobile.tap('#bagClean');
    assert.equal(await mobile.locator('#bagList .loot-row').count(),0,'highest worn score clears lower spares');
    await mobile.tap('#bagUndo');
    assert.equal(await mobile.locator('#bagList .loot-row').count(),2);
    await mobile.tap('#cpEquipment [data-slot=weapon] button');
    assert(await mobile.isHidden('#bagUndo'));
    await mobile.tap('#bagList button[aria-label*="Froststar"]');await mobile.tap('#bagClose');
    assert(await mobile.evaluate(()=>__arena.game.state==='playing' && __arena.player.dmgMul>1 && !document.getElementById('stick').hidden));
    assert.deepEqual(touch.errors,[]);
    console.log('PASS solo gear: drops, pickups, combat, pause, blessings, swaps, quality, saves, catalog validation and touch');
  } finally {
    if(browser) await browser.close();
    await server.stop();
  }
});
