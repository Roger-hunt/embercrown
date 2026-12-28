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
        'window.lootTest={gearIcon,dropGear,collectLoot,BOONS,chooseBoon,updateWave,get preview(){return preview.rig.outfit;}};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(12000);
    await page.click('#hero-knight');
    await page.click('#btnStart');await page.click('#boon-0');
    const read = () => page.evaluate(() => {
      const {gear, hp, maxHp, dmgMul, rig, beforeGear} = __arena.player;
      return {gear, hp: Math.round(hp), maxHp, dmgMul, outfit: rig.outfit, beforeGear};
    });
    // Keep the first wave in its intro while the sprite sheets load.
    await page.evaluate(()=>{__arena.game.phaseT=500;});
    // Each set piece has a distinct cell, including the three class-specific Dawn Capes.
    const sprites=await page.evaluate(async()=>{
      const icons=[];
      for(const [cls,armorType] of Object.entries(RunGear.proficiency)){
        for(const style of ['base','frost','dawn','jade']){
          for(const slot of RunGear.slots(cls))icons.push([cls,{slot,armorType,style,rank:7}]);
        }
        for(const [slot,style,source] of [['weapon','frost','tower'],['headwear','dawn','west'],['armor','jade','court']]){
          icons.push([cls,{slot,armorType,style,rank:7,source:'ruins:'+source}]);
        }
        icons.push([cls,GearStash.dawnReward(cls,1)]);
      }
      return Promise.all(icons.map(async ([cls,item])=>{
        const img=lootTest.gearIcon(cls,item.slot,item).querySelector('img');
        await img.decode();
        return [img.getAttribute('src'),img.style.left,img.style.top].join(' ');
      }));
    });
    assert.equal(new Set(sprites).size,64);
    assert(sprites.every(sprite=>sprite.startsWith('assets/icons/set-')));
    const loose=await page.evaluate(()=>{
      const cells=new Set();
      for(const [cls,armorType] of Object.entries(RunGear.proficiency)){
        for(const slot of RunGear.slots(cls))for(const style of Object.keys(RunGear.appearances)){
          const img=lootTest.gearIcon(cls,slot,{slot,armorType,style,rank:2}).querySelector('img');
          if(img.getAttribute('src')!==StyleGallery.atlas.src)throw Error('wrong equipment sprite');
          cells.add(img.style.left+'/'+img.style.top);
        }
      }
      return cells.size;
    });
    assert.equal(loose,130,'each loose piece maps to its own wardrobe cell');
    const initial = await read();
    const first = await page.evaluate(() => {
      const a=__arena, g=a.game;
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
    assert(await page.isVisible('#hud.menu-notice #btnPause'));
    await page.keyboard.press('b');
    assert(await page.isVisible('#charPanel')&&await page.isVisible('#bagPanel'),'the compact character sheet and backpack stay open together');
    assert(await page.locator('#bagPanel').evaluate(el=>el.classList.contains('paired')));
    assert.equal(await page.locator('#cpEquipment .cp-gear-row>.gear-icon+div').count(),5);
    const weaponIcon=page.locator('#bagList [data-slot=weapon] .gear-icon');
    assert.equal(await weaponIcon.getAttribute('aria-label'),'武器');
    assert(await weaponIcon.evaluate(async badge=>{
      await badge.querySelector('img').decode();
      const info=badge.nextElementSibling;
      info.append(document.createElement('br'),document.createElement('br'),document.createElement('br'));
      return badge.clientWidth>=28 && badge.getBoundingClientRect().top===info.getBoundingClientRect().top;
    }),'a long description should leave the gear image aligned with the name');
    await page.click('#bagForge');
    assert.equal(await page.locator('#forgeList .gear-icon img').count(),5);
    await page.click('#bagForge');
    await page.click('#bagChar');
    assert(await page.isHidden('#charPanel')&&await page.isVisible('#bagList'),'the character sheet can be collapsed inside the backpack');
    await page.keyboard.press('c');
    assert(await page.isVisible('#charPanel'));
    await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});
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
    const curio=await page.evaluate(()=>{
      const {game,player}=__arena;
      const random=Math.random;
      try{
        Math.random=()=>.002;
        lootTest.dropGear({type:'goblin',x:player.x,z:player.z});
        const drop=game.loot[0];
        lootTest.collectLoot(0,true);
        return [drop.item.rank,game.loot.length,player.gear.bag[0].id===drop.item.id,
          game.pendingLoot.includes(drop.item.id),document.querySelector('#lootToast').textContent];
      }finally{Math.random=random;}
    });
    assert.deepEqual(curio.slice(0,4),[1,0,true,true]);
    assert.match(curio[4],/拾取 写着「绝密」的菜单/);
    await page.keyboard.press('b');
    assert.match(await page.innerText('#bagList'),/趣味白装/);
    await page.click('#bagClean');
    assert.match(await page.innerText('#dustHint'),/待清波 \+1/);
    await page.click('#bagUndo');
    assert.match(await page.innerText('#bagList'),/写着「绝密」的菜单/);
    await page.click('#bagClean');await page.click('#bagClose');
    const drops=await page.evaluate(()=>{
      const a=__arena,g=a.game;
      // This fixture needs another blessing after the third boss, so use endless.
      g.cycle=3;g.soloId='0'.repeat(32);a.startWave(15);
      const boss=a.spawnEnemy('ogre',-15,0), elite=a.spawnEnemy('orc',0,-15,{elite:true});
      const random=Math.random;
      try {
        Math.random=()=>.5;
        a.hurtEnemy(boss,100);
        const dealt=boss.maxHp-boss.hp;
        a.hurtEnemy(boss,1e8);a.hurtEnemy(elite,1e8);
        const items=g.loot.map(d=>d.item.rank);
        const potions=g.pickups.length;
        for(const [slot,rank] of [['armor',9],['cape',3]]){
          const {item}=RunGear.receive(a.player.gear,{slot,style:'base',rank,source:'solo:15'});
          g.pendingLoot.push(item.id);
        }
        g.phase='fight';g.spawnQ.length=0;lootTest.updateWave(0);
        return {dealt,items,potions,left:g.loot.length,phase:g.phase,bag:a.player.gear.bag.length};
      } finally { Math.random=random; }
    });
    assert.deepEqual(drops,{dealt:Math.round(100*equipped.dmgMul),items:[11],potions:4,left:0,phase:'cleared',bag:3});
    assert.equal(await page.evaluate(()=>__arena.game.state),'playing');
    await page.keyboard.press('b');
    await page.keyboard.press('1');
    assert.equal(await page.evaluate(()=>__arena.game.state),'paused');
    await page.click('#bagList [data-slot=armor] button');
    assert.equal((await read()).maxHp,initial.maxHp+60);
    assert.equal((await read()).hp,initial.hp);
    await page.click('#bagClose');
    await page.click('#btnSkipWait');
    await page.evaluate(()=>{__arena.game.phaseT=500;});
    const blessed=await read();
    assert.equal(blessed.maxHp,initial.maxHp+60);
    assert.equal(blessed.dmgMul,equipped.dmgMul);
    assert.equal(blessed.beforeGear.atkMul,1.09);
    await page.keyboard.press('Escape');
    await page.click('#pauseBag');
    await page.evaluate(()=>{__arena.player.hp=__arena.player.maxHp;});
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
    const attack=page.locator('#skills [data-k=atk]');
    assert(await attack.locator('.sname .auto-tag').isVisible());
    await page.click('#btnHideAttack');
    assert(await attack.isHidden());
    await page.click('#btnAutoAtk');
    assert(await attack.isVisible() && await attack.locator('.auto-tag').isHidden());
    await page.click('#btnAutoAtk');
    assert(await attack.isHidden());
    await page.click('#btnHideAttack');
    assert(await attack.isVisible() && await attack.locator('.auto-tag').isHidden());
    await page.click('#btnHideAttack');
    assert(await attack.locator('.auto-tag').isVisible());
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
    assert.equal(await page.locator('#buffBar button').count(),1);
    await page.keyboard.press('b');
    await page.click('#cpEquipment [data-slot=weapon] button');
    const removed=await read();
    assert.equal(removed.dmgMul,1);
    assert.equal(removed.outfit.weapon,initial.outfit.weapon);
    await page.click('#bagClose');
    await page.keyboard.press('Escape');await page.click('#btnQuit');
    await page.click('#btnStart');await page.click('#boon-0');
    const fresh=await read();
    assert.deepEqual(fresh.gear.worn,removed.gear.worn,'new runs keep the loadout');
    assert.deepEqual(fresh.gear.bag.map(x=>x.id).sort(),removed.gear.bag.map(x=>x.id).sort());
    assert.deepEqual(fresh.beforeGear,initial.beforeGear,'new runs reset blessings');
    assert.equal(fresh.hp,fresh.maxHp);
    await page.evaluate(()=>{
      const a=__arena;a.game.phaseT=500;
      // Isolate the score/cleanup fixtures from the previous run's banked drops.
      const gear=a.player.gear=RunGear.create('knight');RunGear.apply(a.player);
      for(const [slot,style,rank,special] of [
        ['weapon','base',9,'storm'],['weapon','skeleton',8,'storm'],['weapon','jade',9,'stride'],
        ['weapon','dawn',9,'stride'],['cape','base',6],['cape','jade',3],['shield','lich',1]
      ]) RunGear.store(gear,{slot,style,rank,special});
      a.game.pendingLoot=gear.bag.map(item=>item.id);
    });
    await page.keyboard.press('b');
    await page.click('#bagList [data-slot=weapon]:last-child button');
    const beforeClean=await read();
    assert.equal(await page.locator('#cpEquipment [data-slot=weapon] b + .gear-score').textContent(),'GS 99');
    await page.selectOption('#lootFilter','relics');
    assert.equal(await page.textContent('#bagClean'),'一键清理 (1)');
    assert.equal(await page.textContent('#bagList .gear-score.low'),'GS 86 ↓');
    const materials=()=>page.evaluate(()=>GearStash.materials(__arena.player.def.id));
    const initialMaterials=await materials();
    await page.click('#bagClean');
    assert.match(await page.textContent('#dustHint'),/待清波 \+10/);
    assert.deepEqual(await materials(),initialMaterials);
    assert(await page.isDisabled('#bagClean'));
    assert.deepEqual((await read()).gear.bag.map(i=>i.style),['lich','jade','base','dawn','jade']);
    assert.deepEqual(await page.locator('#bagList .gear-score').allTextContents(),['GS 99','GS 99']);
    await page.click('#bagUndo');
    assert.equal(await page.evaluate(()=>__arena.game.pendingSalvage.length),0);
    assert.deepEqual(await read(),beforeClean,'undo restores original order and leaves worn gear untouched');
    // A protected set piece can be individually salvaged and undone.
    await page.click('#bagSalvage');
    const protectedPiece=page.locator('#bagList .loot-row').filter({has:page.locator('.gear-set')}).first().locator('button');
    await protectedPiece.click();
    assert.equal(await protectedPiece.textContent(),'确认分解');
    assert.deepEqual(await read(),beforeClean);
    await protectedPiece.click();
    assert.match(await page.textContent('#dustHint'),/待清波 \+16/);
    await page.click('#bagUndo');
    assert.deepEqual(await read(),beforeClean);
    await page.click('#bagSalvage');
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
    assert.match(await page.textContent('#dustHint'),/待清波 \+13/);
    await page.click('#bagClose');
    await page.evaluate(()=>{
      const a=__arena,g=a.game;
      g.phase='fight';g.spawnQ.length=0;lootTest.updateWave(0);
    });
    assert.deepEqual(await materials(),{dust:(initialMaterials.dust+13)%10,embers:initialMaterials.embers+Math.floor((initialMaterials.dust+13)/10)});
    assert.ok(await page.evaluate(()=>GearStash.wardrobe('knight').unlocked.weapon.includes('skeleton')));
    const catalog=await page.evaluate(()=>{
      const ranks=Array.from({length:9},(_,i)=>RunGear.tier({rank:i+1}));
      const old=RunGear.create('knight',{bag:[{slot:'weapon',style:'base',rank:1}]});
      const epic=RunGear.create('mage',{bag:[{slot:'weapon',style:'lich',rank:7,special:'storm'}]}).bag[0];
      const boss=RunGear.roll('knight',25,20,{type:'ogre',boss:true},RunGear.create('knight'),3);
      return {ranks,armor:Object.values(RunGear.proficiency),prefix:!!old.bag[0].prefix,
        epic:RunGear.tier(epic)===3&&!!epic.special&&!epic.prefix,
        power:RunGear.attributes(epic).atkMul===20,boss:boss.rank===13&&!!(boss.special||boss.prefix),
        sets:Object.keys(RunGear.sets).length,loose:RunGear.setId(epic)===null};
    });
    assert.deepEqual(catalog,{ranks:[0,0,1,1,2,2,3,3,4],armor:['plate','leather','cloth'],prefix:true,epic:true,power:true,boss:true,sets:7,loose:true});
    const valid=await page.evaluate(()=>{
      const item={slot:'weapon',style:'base',rank:4};
      const gear=RunGear.create('mage',{worn:{weapon:{...item,dmgMul:99},shield:{...item,slot:'shield'}},
        bag:[{...item,rank:10},{...item,rank:2},{...item,style:'bad'},null,{...item,slot:'shield'}]});
      for(const rank of [5,7,6]) RunGear.store(gear,{...item,rank},true);
      return gear;
    });
    for(const item of [valid.worn.weapon,...valid.bag]) {
      assert.match(item.id,/^[0-9a-f]{32}$/);
      assert.equal(item.source,'legacy');assert.equal(item.armorType,'cloth');
      delete item.id;delete item.source;delete item.armorType;
    }
    assert.deepEqual(valid,{armorType:'cloth',worn:{weapon:{slot:'weapon',style:'base',rank:4,prefix:'fierce'}},
      bag:[{slot:'weapon',style:'base',rank:6,prefix:'fierce'},{slot:'weapon',style:'base',rank:7,special:'storm'}],unread:2});
    const ownership=await page.evaluate(()=>{
      const armor={slot:'armor',style:'base',rank:2};
      const knight=RunGear.create('knight',{worn:{armor}});
      const mage=RunGear.create('mage',JSON.parse(JSON.stringify(knight)));
      const plate=knight.worn.armor;
      RunGear.store(mage,armor);
      RunGear.store(mage,{...armor,style:'jade',rank:9});
      const discard=RunGear.cleanupCandidates(mage,mage.bag);
      return {foreign:mage.bag.some(x=>x.armorType==='plate'),swap:RunGear.swap(mage,'armor',plate),
        totals:RunGear.totals(mage),discard:[...discard].map(i=>i.armorType),
        old:RunGear.create('mage',{cls:'knight',bag:[armor]}).bag.length};
    });
    assert.equal(ownership.foreign,false);assert.equal(ownership.old,0);
    assert.equal(ownership.swap,false);assert.deepEqual(ownership.totals,{});
    assert.deepEqual(ownership.discard,['cloth']);
    const pickup=await page.evaluate(()=>{
      const a=__arena,g=a.game;
      g.cycle=3;a.startWave(38);g.phaseT=500;
      const random=Math.random;
      try{
        for(let i=0;i<2;i++){
          let first=true;
          Math.random=()=>first?(first=false,.01):.5;
          lootTest.dropGear({type:'orc',elite:true,x:0,z:0});
        }
        lootTest.collectLoot(0,true);
      }finally{Math.random=random;}
      return [g.pendingLoot.length,g.pendingSalvage.length,g.pendingSalvage[0].rank,
        g.pendingSalvage[0].quality,document.querySelector('#lootToast').textContent];
    });
    assert.deepEqual(pickup.slice(0,4),[1,1,15,2]);
    assert.match(pickup[4],/余烬粉尘 \+6/);
    const wallet=await materials();
    await page.keyboard.press('Escape');await page.click('#btnQuit');await page.click('#btnContinue');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.wave,__arena.game.pendingSalvage[0].rank]),[38,15]);
    assert.deepEqual(await materials(),wallet);
    await page.evaluate(()=>{
      const g=__arena.game;
      g.phase='fight';g.spawnQ.length=0;lootTest.updateWave(0);
    });
    assert.deepEqual(await materials(),{dust:(wallet.dust+6)%10,embers:wallet.embers+Math.floor((wallet.dust+6)/10)});
    assert.equal(await page.evaluate(()=>GearStash.fresh('knight').bag.filter(x=>x.rank===15&&x.quality===2).length),1);
    assert.deepEqual(errors,[]);
    await ctx.close();
    const touch=await openGame(browser,server.url,{context:{hasTouch:true,viewport:{width:812,height:375},locale:'en-US'}});
    const mobile=touch.page;
    await mobile.tap('#hero-mage');await mobile.tap('#btnStart');await mobile.tap('#boon-0');
    await mobile.evaluate(()=>{const a=__arena;a.game.phaseT=500;a.hurtEnemy(a.spawnEnemy('goblin',0,0),1e7);});
    await mobile.waitForFunction(()=>__arena.player.gear.bag.length===1);
    await mobile.tap('#btnPause');await mobile.tap('#btnSettings');
    assert(await mobile.isVisible('#btnHideJump') && await mobile.isHidden('#btnKeybinds'));
    await mobile.tap('#btnSettingsBack');await mobile.tap('#btnResume');
    await mobile.tap('#btnPause');await mobile.tap('#pauseBag');
    assert.equal(await mobile.locator('#cpEquipment .cp-gear-row').count(),4);
    assert.match(await mobile.textContent('#bagList'),/Staff/);
    assert.equal(await mobile.locator('#bagList .gear-icon').getAttribute('aria-label'),'Weapon');
    assert.deepEqual(await mobile.locator('#bagList .gear-icon img').evaluate(img=>[img.style.left,img.style.top]),['-900%','-100%']);
    await mobile.tap('#bagList button');await mobile.tap('#bagClose');await mobile.tap('#btnResume');
    await mobile.evaluate(()=>{
      const g=__arena.player.gear;
      RunGear.store(g,{slot:'weapon',style:'base',rank:9,special:'stride'});
      RunGear.store(g,{slot:'weapon',style:'jade',rank:6});
      const db=GearStash.load();(db.profiles.mage??={}).dust=9;
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
      GearStash.save('solo',{gear:g,cls:'mage',runId:'fixture',cycle:0,wave:1},g.bag);
    });
    await mobile.tap('#btnPause');await mobile.tap('#pauseBag');await mobile.tap('#bagList [data-slot=weapon]:last-child button');
    assert.match(await mobile.textContent('#dustHint'),/Salvage \+6 → ◆ \+1/);
    await mobile.tap('#bagClean');
    assert.match(await mobile.textContent('#bagTotals'),/Crafted ◆ \+1/);
    assert.deepEqual(await mobile.evaluate(()=>GearStash.materials(__arena.player.def.id)),{embers:1,dust:5});
    assert.equal(await mobile.locator('#bagList .loot-row').count(),0,'highest worn score clears lower spares');
    await mobile.tap('#bagUndo');
    assert.deepEqual(await mobile.evaluate(()=>GearStash.materials(__arena.player.def.id)),{embers:0,dust:9});
    assert.equal(await mobile.locator('#bagList .loot-row').count(),2);
    await mobile.tap('#bagSalvage');
    const banked=mobile.locator('#bagList button').last();
    await banked.tap();await banked.tap();
    assert.deepEqual(await mobile.evaluate(()=>GearStash.materials('mage')),{embers:1,dust:5});
    await mobile.tap('#bagUndo');await mobile.tap('#bagSalvage');
    assert.deepEqual(await mobile.evaluate(()=>GearStash.materials('mage')),{embers:0,dust:9});
    await mobile.tap('#cpEquipment [data-slot=weapon] button');
    assert(await mobile.isHidden('#bagUndo'));
    await mobile.tap('#bagList button[aria-label*="Froststar"]');await mobile.tap('#bagClose');await mobile.tap('#btnResume');
    assert(await mobile.evaluate(()=>__arena.game.state==='playing' && __arena.player.dmgMul>1 && !document.getElementById('stick').hidden));
    assert.deepEqual(touch.errors,[]);
    console.log('PASS solo gear: drops, pickups, combat, pause, blessings, swaps, quality, saves, catalog validation and touch');
  } finally {
    if(browser) await browser.close();
    await server.stop();
  }
});
