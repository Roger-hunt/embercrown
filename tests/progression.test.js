'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,enter,frames,main}=require('./lib');

main(async()=>{
  const server=await startServer(3968),browser=await launch();
  try{
    // Real mouse clicks must enter native fullscreen before asynchronous login.
    {
      const {ctx,page,errors}=await openGame(browser,server.url,{
        gate:false,context:{viewport:{width:1280,height:720}},
        init:()=>{
          window.orientationLocks=0;
          screen.orientation.lock=async()=>{window.orientationLocks++;};
        }
      });
      await page.fill('#inPass',require('./lib').PASS);
      await page.click('#btnGate');
      await page.click('#btnEnterGame');
      const fullscreen=()=>page.waitForFunction(()=>document.fullscreenElement===document.documentElement,null,{timeout:5000});
      await fullscreen();
      await page.waitForSelector('#btnStart');
      await page.evaluate(()=>document.exitFullscreen());
      await page.click('#btnStart');
      await fullscreen();
      await page.waitForSelector('#boon-0');
      assert.equal(await page.evaluate(()=>window.orientationLocks),0,'desktop does not lock orientation');
      assert.deepEqual(errors,[]);
      await ctx.close();
      console.log('PASS desktop native fullscreen on entering the game and starting a run');
    }
  const {page,errors}=await openGame(browser,server.url,{
      gate:false,
      context:{locale:'zh-CN',viewport:{width:390,height:844},hasTouch:true,isMobile:true},init:()=>{
        localStorage.ec_autoatk='0';localStorage.ec_quality='low';window.__fsRequestCount=0;
        const request=Element.prototype.requestFullscreen;
        if(request)Element.prototype.requestFullscreen=function(...args){window.__fsRequestCount++;return request.apply(this,args);};
      },
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.testP1={updateWave,collectLoot,chooseBoon,BOONS,mpEnt,CLS_IDS,startGame,loadSoloState};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(45000);
    await enter(page,require('./lib').PASS);
    const homeUrl=page.url();
    await page.click('#btnRuins');
    await page.waitForSelector('#ruinsStart');
    assert.equal(page.url(),homeUrl,'the PVE lobby stays inside the main page');
    assert.equal(await page.evaluate(()=>document.getElementById('menu').hidden),true,'the main-menu controls do not remain behind the PVE lobby');
    assert.equal(await page.locator('#ruinsPanel button:visible').count()>=5,true,'the embedded lobby keeps its selection controls available');
    assert.ok(await page.evaluate(()=>window.__fsRequestCount>0),'entering from the login screen requests fullscreen');
    assert.equal(await page.evaluate(()=>document.body.classList.contains('rot90')),true,'the embedded PVE lobby defaults to landscape on touch screens');
    const home=async()=>{
      await page.goto(server.url);await page.waitForSelector('#gate[hidden]',{state:'attached'});await enter(page);
      assert.equal(await page.evaluate(()=>document.body.classList.contains('rot90')),true,'the main menu defaults to landscape after entering on touch screens');
      assert.ok(await page.evaluate(()=>window.__fsRequestCount>0),'the enter-game tap requests fullscreen before the main menu');
    };
    const click=id=>page.click('#'+id);
    const gear=()=>page.evaluate(()=>__arena.player.gear);
    const read=key=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    const solo='ec_solo_save_v1',ruins='ec_ruins_v1',stash='ec_gear_stash_v1',collection='ec_ruins_collection_v1';
    const cross=async()=>{await page.evaluate(()=>{__arena.player.z=2;});await page.waitForFunction(()=>__arena.game.ruins.combat);};
    const win=async()=>{await page.evaluate(()=>{__arena.game.ruins.victory=true;});await frames(page,3);};
    const checkTiers=async(waves,expected,cls='knight')=>{
      await page.evaluate(([w,cls])=>{
        const db=GearStash.load(),journey=GearStash.journey(cls);
        journey.waves=w;journey.keys=[...w.map(n=>Number(n===15)),journey.keys[3]];
        (db.profiles[cls]??={}).journey=journey;
        localStorage.ec_gear_stash_v1=JSON.stringify(db);
      },[waves,cls]);
      await click('ruinsDifficulty');
      assert.deepEqual(await page.locator('.ruinsTiers button').evaluateAll(list=>list.map(b=>!b.disabled)),expected);
    };
    await click('ruinsBack');
    await page.evaluate(()=>testP1.startGame());await click('boon-0');
    const weapon=await page.evaluate(()=>{
      const a=__arena;a.startWave(10);a.game.phaseT=500;
      a.hurtEnemy(a.spawnEnemy('goblin',4,2),1e7);testP1.collectLoot(0,true);
      return a.player.gear.bag[0];
    });
    await page.keyboard.press('b');await page.click('#bagList button');await click('bagClose');
    assert.equal(await read(stash),null,'mid-wave gear is provisional');
    await page.evaluate(()=>{
      const a=__arena;a.game.phase='fight';a.game.spawnQ.length=0;testP1.updateWave(0);
      window.waveHint=document.querySelector('#waveDetail').textContent;testP1.updateWave(2.1);a.game.phaseT=500;
    });
    assert.equal((await read(stash)).profiles.knight.best,10);
    assert.match(await page.evaluate(()=>waveHint),/再清 5 波|5 more waves/);
    const first=await read(solo);assert.equal(first.wave,11);assert.equal(first.boons.length,1);
    assert.equal((await read(stash)).classes.knight.worn.weapon.id,weapon.id);
    await page.keyboard.press('Escape');await click('btnQuit');await click('btnRuins');
    await page.waitForSelector('#ruinsStart');
    assert.match(await page.textContent('#ruinsDifficulty'),/一周目清完 15 波|Clear Cycle I/);
    await page.evaluate(()=>{localStorage['embercrown-best']='99';localStorage.ec_ruins_collection_v1=JSON.stringify({v:1,best:{knight:100}});});
    await checkTiers([15,14,0],[true,false,false,false]);assert.match(await page.textContent('#ruinsTier0'),/1:40/);await click('ruinsBack');
    await checkTiers([15,15,0],[true,true,false,false]);await click('ruinsBack');
    await checkTiers([15,15,15],[true,true,false,false]);await click('ruinsTier1');await click('ruinsStart');
    assert.equal((await gear()).worn.weapon.id,weapon.id);
    assert.equal(await page.evaluate(()=>__arena.player.boons.length),0);
    assert(await page.isHidden('#wavePlate')&&await page.isHidden('#pingPlate'));
    assert(await page.isHidden('.hud-tools'));
    await page.tap('#ruinsMap');
    assert(await page.isVisible('#pause.solo-menu'));
    const paused=()=>page.evaluate(()=>[__arena.game.state,__arena.game.ruins.time]);
    const frozen=await paused();
    assert.equal(frozen[0],'paused');
    for(const [id,close] of [['pauseChar','cpClose'],['btnSettings','btnSettingsBack'],['pauseTalents','talentClose']]){
      await page.tap('#'+id);
      assert(await page.isHidden('#btnResume'));
      await page.tap('#'+close);
      assert(await page.isVisible('#btnResume'));
      assert.deepEqual(await paused(),frozen);
    }
    await page.tap('#btnResume');
    assert.equal((await paused())[0],'playing');
    await page.keyboard.press('n');
    assert(await page.isVisible('#talentPanel')&&await page.isHidden('#stick'));
    await page.tap('#talentClose');
    assert.equal(await page.evaluate(()=>__arena.game.ruins.room),'gate');
    const before=await read(ruins);await cross();
    assert.deepEqual(await page.evaluate(()=>[__arena.game.enemies[0].maxHp,__arena.game.enemies[0].dmg]),[Math.round(430*1.35),Math.round(10*1.25)],"Heroic gate guard");
    // Fail just the checkpoint write after committing the stash and receipt.
    await page.evaluate(()=>{
      const set=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k==='ec_ruins_v1')throw Error('interrupted');return set.call(this,k,v);};
    });
    await win();assert.equal((await read(stash)).pending.data.done.gate,true);
    assert(!((await read(ruins)).done.gate));
    await page.reload();await enter(page);await click('btnRuins');await click('ruinsContinue');
    const after=await read(ruins),loot=after.gear.bag[0];
    assert.equal(loot.source,'ruins:gate');assert.equal(loot.rank,4);assert.equal(after.difficulty,1);
    assert.equal(after.partner,before.partner);assert.equal((await read(stash)).pending,undefined);
    assert.deepEqual((await read(stash)).claims['knight:'+before.runId],['gate']);
    await page.tap('#ruinsMapMenu .map-key');
    await page.tap('#pauseBag');await page.click('#bagList button');await click('bagClose');
    assert(await page.isVisible('#pause'));
    await page.keyboard.press('Escape');
    assert.equal((await paused())[0],'playing');
    assert.equal((await read(stash)).classes.knight.worn.weapon.id,loot.id);
    await home();await click('btnContinue');
    assert.equal((await gear()).worn.weapon.id,weapon.id);
    assert.ok((await gear()).bag.some(item=>item.id===loot.id),'A continued solo run can equip a dungeon drop');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.wave,__arena.player.boons.length]),[11,1]);
    await page.keyboard.press('Escape');await click('btnQuit');await click('btnStart');
    assert.equal((await gear()).worn.weapon.id,loot.id);
    assert.equal(await page.evaluate(()=>__arena.player.boons.length),0);
    await click('boon-0');await page.keyboard.press('Escape');await click('btnQuit');await click('btnRuins');await click('ruinsContinue');
    assert.equal((await gear()).worn.weapon.id,loot.id);
    await page.evaluate(()=>{const p=__arena.player,d=__arena.game.ruins.doors[0];p.x=d.x;p.z=d.z;});
    await click('questAction');
    await page.evaluate(()=>{__arena.player.z=0;});await frames(page,2);
    await page.evaluate(()=>{const p=__arena.player,d=__arena.game.ruins.doors[0];p.x=d.x;p.z=d.z;});
    await page.waitForFunction(()=>__arena.game.ruins.room==='court');await cross();
    await page.evaluate(()=>{__arena.game.ruins.rescued=true;__arena.player.dead=true;});await click('ruinsRetry');
    assert.deepEqual(await page.evaluate(()=>{const r=__arena.game.ruins;return [r.difficulty,r.party[0].id,r.room];}),[1,before.partner,'court']);
    assert.equal((await gear()).worn.weapon.id,loot.id);
    console.log('PASS two-way gear, independent saves, interrupted settlement recovery and retry');
    // Trigger real victory settlement, keeping the separate full boss flow in ruins.test.js.
    async function finish(){
      await cross();await require('./keeper-helper')(page);
      await click('ruinsBack');
      assert.match(await page.textContent('.report .ruins-intro'),/无名的守旗人/);
      assert.doesNotMatch(await page.textContent('.report .ruins-intro'),/伊温/);
      await click('ruinsAgain');
    }
    await finish();
    const c=await read(collection);assert.equal(c.records[0].knight,100);assert(c.records[1].knight>0);
    const cape=c.last.reward.item;
    assert.deepEqual([cape.rank,cape.source,cape.armorType],[8,'ruins:well','plate']);
    await page.evaluate(()=>localStorage.removeItem('embercrown-best-cleared'));
    await home();
    assert.equal((await read(stash)).profiles.knight.best,10,'Recover the solo receipt without counting a reached-only record of 99');
    await click('btnStart');await click('boon-0');
    assert.ok((await gear()).bag.some(item=>item.id===cape.id));
    const beforeCape=await page.evaluate(()=>[__arena.player.speed,__arena.player.crit]);
    await page.keyboard.press('b');
    assert.match(await page.textContent('#bagList .gear-lore'),/交守/);
    await page.click('#bagList [data-slot="cape"] button');
    assert.match(await page.textContent('#cpEquipment .gear-lore'),/交守/);
    await click('bagClose');
    assert.equal((await gear()).worn.cape.id,cape.id);
    assert.ok(await page.evaluate(([speed,crit])=>__arena.player.speed>speed&&__arena.player.crit>crit,beforeCape));
    await page.keyboard.press('Escape');await click('btnQuit');await click('btnRuins');
    await click('ruins-mage');
    assert.equal(await page.locator('#ruinsReplay').count(),0);
    await checkTiers([15,15,15],[true,false,false,false],'mage');await click('ruinsBack');
    await click('ruins-knight');assert.ok(await page.isVisible('#ruinsReplay'));
    await click('ruins-mage');
    await page.evaluate(()=>{
      const c=JSON.parse(localStorage.ec_ruins_collection_v1);
      c.records[1].mage=999;localStorage.ec_ruins_collection_v1=JSON.stringify(c);
    });
    await checkTiers([15,15,14],[true,true,false,false],'mage');await click('ruinsBack');
    await checkTiers([15,15,15],[true,true,true,false],'mage');await click('ruinsTier2');await click('ruinsStart');
    await finish();await checkTiers([15,15,15],[true,true,true,true],'mage');await click('ruinsBack');
    assert.equal((await read(collection)).reports.knight.reward.item.id,cape.id);
    await click('ruins-knight');await click('ruinsReplay');await click('ruinsBack');
    assert.match(await page.innerText('.report .ruins-intro'),/无名的守旗人/);
    await click('ruinsAgain');await click('ruins-mage');
    await checkTiers([15,15,15],[true,true,true,true],'mage');await click('ruinsTier3');await click('ruinsStart');
    assert.equal((await read(ruins)).difficulty,3);assert.equal((await read(collection)).last.difficulty,2);
    console.log('PASS independent records, replays and class unlock thresholds');
    // Simulate the two pre-stash formats with no IDs, one worn piece per class.
    await page.evaluate(()=>{
      localStorage.removeItem('ec_gear_stash_v1');
      const r=JSON.parse(localStorage.ec_ruins_v1);delete r.runId;delete r.difficulty;
      r.gear={worn:{cape:{slot:'cape',style:'jade',rank:3}},bag:[]};localStorage.ec_ruins_v1=JSON.stringify(r);
      localStorage.ec_solo_save_v1=JSON.stringify({v:1,cls:'ranger',wave:4,gear:{worn:{armor:{slot:'armor',style:'jade',rank:5}},bag:[]}});
    });
    await page.reload();await enter(page);await click('btnRuins');
    assert.equal(await page.locator('#ruinsContinue').count(),0,'Ranger cannot resume a mage checkpoint');
    await click('ruins-mage');await click('ruinsContinue');assert.equal((await gear()).worn.cape.armorType,'cloth');
    const migrated=await read(stash);await home();await click('btnContinue');assert.equal((await gear()).worn.armor.armorType,'leather');
    assert.deepEqual(await read(stash),migrated);
    assert.deepEqual(await page.evaluate(()=>{
      const {mpEnt,CLS_IDS}=testP1,n=__arena.net;n.cfg={cls:{ranger:{hp:123,speed:4}}};n.id=7;
      const e=mpEnt(7,CLS_IDS.indexOf('ranger'));return [e.maxHp,e.speed,!!e.gear];
    }),[123,4,false]);
    assert.deepEqual(errors,[]);console.log('PASS both legacy checkpoints, stable IDs and PvP server stats');
  }finally{await browser.close();await server.stop();}
});
