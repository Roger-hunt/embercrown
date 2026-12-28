'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,PASS,frames,main}=require('./lib');
main(async()=>{
  const browser=await launch(),server=await startServer(3958);
  try{
    const {page,errors}=await openGame(browser,server.url+'pve/?class=mage',{gate:false,
      documentTransform:html=>html.replace('const ruins = window.MoonRuins',`
        const makeStage=window.MoonStage;
        window.MoonStage=(...args)=>window.testStage=makeStage(...args);
        const ruins = window.MoonRuins`).replace('window.__arenaCtl = ctl;', `
        window.tickDungeon=ruins.tick;window.__arenaCtl = ctl;
        window.speechActor=()=>sayBubbles[0]?.ent;
        window.hasDialogue=()=>!!cancelDialogue;
        window.checkVoice=async id=>{
          const src=MoonStory.voice(id);
          const response=await fetch(src);
          if(!response.ok)throw Error('Missing '+src);
          const b=await AC.decodeAudioData(await response.arrayBuffer());
          return b.duration;
        };`).replace('function playDialogue(src) {','function playDialogue(src) { window.lastDialogue=src;'),
      init:()=>{localStorage['embercrown-best-cleared']??='1';localStorage.setItem('ec_solo_save_v1','unchanged');localStorage.setItem('ec_quality','low');}});
    page.setDefaultTimeout(45000);
    await page.fill('#inPass',PASS);await page.click('#btnGate');await page.waitForSelector('#ruinsStart');
    assert.ok(page.url().endsWith('/pve/?class=mage'));
    const spoken=await page.evaluate(()=>Object.entries(MoonStory.lines).filter(([key,pair])=>key!=='lessonSong'&&/^[^：:]+?\s*[：:]\s*/.test(pair[1])).map(([key])=>[key,MoonStory.voiceSeconds[key]||4]));
    assert.equal(spoken.length,18);
    for(const [id,limit] of spoken){
      const seconds=await page.evaluate(id=>checkVoice(id),id);
      assert.ok(seconds>0.5&&seconds<limit,id+' duration '+seconds);
    }
    const embers=()=>page.evaluate(()=>GearStash.embers('mage'));
    const dialogue=()=>page.evaluate(()=>hasDialogue()?window.lastDialogue.split('?')[0]:null);
    async function speech(id,actor='priest'){
      const info=await page.evaluate(id=>{
        const b=document.querySelector('.say-bub.ruins-speech'),row=document.querySelector('#feed .fd.boss:last-child');
        const ent=speechActor(),quote=b?.textContent;
        return [document.querySelectorAll('.say-bub').length,ent?.kind||ent?.id,
          MoonStory.lines[id].some(text=>{const m=text.match(/^([^：:]+?)\s*[：:]\s*([\s\S]*)$/);return m&&m[1]===row?.querySelector('b')?.textContent&&m[2]===quote;}),
          row?.textContent.includes(quote),document.querySelector('#ruinsCue').textContent.includes(quote)];
      },id);
      assert.deepEqual(info,[1,actor,true,true,false],id);
    }
    const squad=await page.textContent('.ruins-team');
    await page.click('#ruinsJournal');
    for(const id of ['captain','singer','seraya','gate']){
      await page.click('#journal-'+id);await frames(page,2);
      assert.equal(await page.getAttribute('#journal-'+id,'aria-pressed'),'true');
      assert.ok(await page.locator('.journal dd').count()>=2);
      assert.equal(await page.evaluate(()=>localStorage.getItem('ec_ruins_v1')),null);
    }
    await page.keyboard.press('Escape');
    assert.equal(await page.textContent('.ruins-team'),squad);
    await page.click('#ruinsStart');
    assert.equal(await dialogue(),'assets/voice/en/gate.mp3');
    await speech('gate');
    await page.keyboard.down('w');await page.waitForFunction(()=>__arena.game.ruins.combat);await page.keyboard.up('w');
    await page.keyboard.press('Escape');await frames(page,2);
    assert.equal(await dialogue(),null);
    const before=await page.evaluate(()=>__arena.game.ruins.time);await frames(page,5);
    assert.equal(await page.evaluate(()=>__arena.game.ruins.time),before);
    async function resume(){await page.reload({waitUntil:'domcontentloaded'});await page.click('#ruinsContinue');await frames(page,2);}
    await resume();
    // Use real browser frames with scripted positioning, timer boundaries and burst damage.
    const setup=()=>page.evaluate(()=>{
      window.a=window.__arena;
      window.state=()=>a.game.ruins;
      window.move=q=>{if(!q)throw Error('missing destination '+state().room);a.player.x=q.x;a.player.z=q.z;};
      window.slay=e=>a.hurtEnemy(e,1e6);
    });
    await setup();
    assert.deepEqual(await page.evaluate(()=>[a.player.rig.modelKey,...state().party.map(n=>n.rig.modelKey)]),['mage','knight','priest']);
    assert.ok(await page.evaluate(()=>{
      const m=__lastScene.getObjectByName('ruins-vista');
      const map=document.getElementById('ruinsMap').getContext('2d');
      return m&&!m.castShadow&&m.geometry.attributes.position.count<3000&&
        map.getImageData(90,90,1,1).data[3]===255;
    }),'Low quality still renders the next platform and a filled terrain map');
    const act=async fn=>{await page.evaluate(fn);await frames(page,3);};
    const enter=()=>act(()=>move({x:0,z:7}));
    const exit=to=>page.evaluate(to=>move(state().doors.find(d=>d.to===to)),to).then(()=>frames(page,3));
    const wipe=()=>act(()=>a.game.enemies.slice().forEach(slay));
    const check=async room=>assert.equal(await page.evaluate(()=>state().room),room);
    // Reuse the pre-fight checkpoint. Force the victory event to isolate settlement from combat.
    const gate=await page.evaluate(()=>localStorage.ec_ruins_v1);
    for(const rank of [3,5,1,0]){
      await page.evaluate(rank=>{
        // Hold the new independent grade fixed to compare with legacy weapons.
        RunGear.rollQuality=()=>1;
        const gear=a.player.gear;
        if(rank)RunGear.store(gear,{slot:'weapon',style:'frost',rank});
        if(rank>=3)RunGear.swap(gear,'weapon',gear.bag[0]);
        if(rank===3){
          const db=GearStash.load();db.classes.mage=gear;
          localStorage.ec_gear_stash_v1=JSON.stringify(db);
        }
        if(rank===5)RunGear.store(gear,{slot:'cape',style:'jade',rank:1});
      },rank);
      await enter();await act(()=>{state().victory=true;});
      const save=await page.evaluate(()=>JSON.parse(localStorage.ec_ruins_v1));
      assert.equal(save.done.gate,true);assert.equal(save.stats.fights.length,1);
      const cue=await page.textContent('#ruinsCue');
      assert.match(cue,/星霜|Froststar/);
      if(rank===3){
        assert.match(cue,/重复分解|Duplicate/);assert.equal(save.gear.unread,0);
        assert.deepEqual(save.gear.bag,[]);
      }else{
        assert.match(cue,/已收取|Looted/);assert.equal(save.gear.unread,1);
        assert.deepEqual(save.gear.bag.map(i=>[i.rank,i.source]),[[3,'ruins:gate'],...(rank?[[1,'legacy']]:[])]);
      }
      assert.equal(await page.evaluate(()=>GearStash.materials('mage').dust),3,'gate reward settles once');
      await act(()=>{state().victory=true;});
      assert.equal(await page.evaluate(()=>state().stats.fights.length),1);
      if(rank===3){
        await resume();await setup();
        assert.deepEqual(await page.evaluate(()=>[state().entry,state().done.gate,a.player.gear]),[false,true,save.gear]);
      }
      await page.evaluate(snapshot=>{localStorage.ec_ruins_v1=snapshot;},gate);
      await resume();await setup();
    }
    await enter();
    await act(()=>{
      const n=state().party[0];Object.assign(n,{x:a.player.x,z:a.player.z,hp:0,dead:true,progress:0});
    });
    await page.waitForFunction(()=>state().reviving?.progress>.1);
    await act(()=>move({x:4,z:8}));
    assert.equal(await page.evaluate(()=>state().party[0].progress),0);
    await act(()=>move(state().party[0]));
    await page.waitForFunction(()=>state().party[0].raised);
    await act(()=>{a.player.hp=0;a.player.dead=true;state().down=8;});
    await page.waitForFunction(()=>state().rescued);
    assert.equal(await page.evaluate(()=>state().stats.rescues),2);
    await act(()=>{a.player.hp=0;a.player.dead=true;});
    await page.click('#ruinsRetry');await frames(page,3);
    assert.deepEqual(await page.evaluate(()=>[state().entry,state().stats.rescues,state().rescued,a.game.enemies.length]),[true,0,false,0]);
    await enter();
    // Two guards share geometry but have independent hands. Only archers can draw a bow.
    assert.ok(await page.evaluate(()=>{
      const [a,b]=__arena.game.enemies.map(e=>e.rig);
      return a.modelKey==='guard'&&!a.drawBow&&!a.sockets.back&&a.sockets.mainHand.parent===a.handR&&
        a.handR!==b.handR&&a.sockets.mainHand.children[0].children[0].geometry===b.sockets.mainHand.children[0].children[0].geometry;
    }));
    await frames(page,5);
    assert.ok(await page.evaluate(()=>{
      const ready=Object.values(state().gateAdds).flat();
      if(ready.length!==5||ready.some(e=>e.root.parent||e.bar.g.parent))return false;
      a.game.enemies.slice().forEach(slay);
      tickDungeon(.01);
      return a.game.enemies.length===5&&ready.every(e=>a.game.enemies.includes(e));
    }),'Gate shout activates the five prepared enemies together');
    await speech('pin');
    assert.ok(await page.evaluate(()=>{
      const rig=kind=>a.game.enemies.find(e=>e.kind===kind).rig;
      return rig('archer').drawBow&&rig('archer').sockets.offHand.parent===rig('archer').handL&&
        rig('pin').orbit.parent===rig('pin').core&&!rig('pin').handR;
    }));
    assert.deepEqual(await page.evaluate(()=>{
      const r=state(),p=a.player;
      r.party[1].healCD=5;p.hp=p.maxHp;
      r.drain.left=0;tickDungeon(.01);
      const hp=p.hp/p.maxHp,next=r.drain.percent;
      r.drain.left=0;tickDungeon(.01);
      const result=[Math.round(hp*100),next,Math.round(p.hp/p.maxHp*100),r.drain.percent];
      p.hp=p.maxHp;r.party.forEach(n=>n.hp=n.maxHp);
      return result;
    }),[75,35,40,45]);
    await act(()=>{state().drain.left=0;slay(a.game.enemies.find(e=>e.pin));if(!state().bones.length)throw Error('missing bones');state().bones[0].left=0;slay(a.game.enemies.find(e=>e.kind==='pin'));});
    assert.deepEqual(await page.evaluate(()=>[state().bones.length,a.game.enemies.length]),[0,3]);
    assert.equal(await page.evaluate(()=>state().drain),null);
    await wipe();await exit('keeper');
    assert.ok(await page.isVisible('#ruinsPanel.quest'));
    assert.match(await page.textContent('.quest-objectives'),/0 \/ 3/);
    await page.keyboard.press('Escape');
    await act(()=>move({x:0,z:0}));await exit('keeper');await page.keyboard.press('Enter');
    await exit('court');await check('court');
    assert.equal(await page.locator('.say-bub,#feed .fd.boss').count(),0);
    await enter();await speech('court','captain');
    assert.ok(await page.evaluate(()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect();
      const bubble=rect('.say-bub'),map=rect('#ruinsMap'),bar=rect('#bossBar'),goal=rect('#ruinsGoal');
      return bar.top>=map.bottom&&goal.top>=bar.bottom&&bar.right<=map.right+1&&
        (bubble.right<=bar.left||bubble.top>=goal.bottom||bubble.bottom<=bar.top);
    }),'Captain summary and objective sit below the map, clear of speech');
    assert.equal(await page.locator('#bossPortrait').count(),0);
    assert.match(await page.textContent('#bossName small'),/白枝铁卫指挥官|Whitebough/);
    await act(()=>{a.game.boss.hp=2000;});
    assert.ok(await page.evaluate(()=>{
      const e=a.game.enemies.find(e=>e.kind==='shield'),g=e.rig;
      const height=open=>{
        g.adjustPose({...e,open,moving:false,atkT:0,windK:0},0);
        return g.sockets.offHand.getWorldPosition(new THREE.Vector3()).y;
      };
      return g.guard&&!g.drawBow&&g.sockets.offHand.parent===g.handL&&height(0)>height(1)&&
        a.game.boss.rig.sockets.offHand.parent===a.game.boss.rig.handL;
    }));
    await act(()=>slay(a.game.enemies.find(e=>e.kind==='pin')));
    await act(()=>{a.game.boss.stagger=0;});assert.equal(await page.evaluate(()=>a.game.boss.threshold),2);
    await wipe();
    assert.equal(await page.evaluate(()=>a.game.state),'playing');
    assert.ok(await page.evaluate(()=>a.game.corpses.some(c=>c.e.kind==='captain')));
    assert.equal(await dialogue(),'assets/voice/en/courtClear.mp3');
    assert.match(await page.textContent('#ruinsCue'),/点名|Roll call/);
    assert.ok(await page.isHidden('#upgrade'));
    await page.keyboard.press('1');
    await page.waitForSelector('#boon-0');
    assert.equal(await page.locator('.say-bub,#feed .fd.boss').count(),0);
    assert.equal(await embers(),4);
    assert.match(await page.textContent('#upSub'),/余烬碎片 \+4|Embers \+4/);
    const choices=await page.locator('.boon').allTextContents();await resume();
    assert.equal(await embers(),4);
    assert.deepEqual(await page.locator('.boon').allTextContents(),choices);
    await setup();
    await page.click('#boon-0');await exit('hall');
    assert.deepEqual(await page.evaluate(()=>state().layout.links.map(o=>o.id).sort()),['court','east','grove','tower','west']);
    for(const wing of ['east','west']){
      await exit(wing);await check(wing);await enter();
      assert.ok(await page.evaluate(()=>{
        const e=a.game.enemies.find(m=>m.kind==='stalker'),tank=state().party[0];
        Object.assign(tank,{x:e.x,z:e.z});state().taunt(tank);
        const hp=e.hp;a.hurtEnemy(e,10,{ally:tank,amount:10});
        if(e.hp!==hp||e.forced||e.threat.size)return false;
        move(e);e.cd=0;e.d.ai(e,.05);
        return e.warn?.target===a.player;
      }));
      await wipe();
      assert.ok(await page.evaluate(()=>state().doors[0].z>0),'Return bridge is on the entry side');
      assert.match(await page.textContent('#ruinsQuestTrack'),wing==='east'?/1 \/ 3/:/2 \/ 3/);
      await exit('hall');
      assert.equal(await page.evaluate(()=>Math.sign(a.player.x)),wing==='west'?-1:1);
    }
    await exit('grove');await check('grove');
    for(let i=0;i<3;i++){await page.evaluate(i=>move(state().stones[i]),i);await page.waitForFunction(i=>state().puzzle>i,i);}
    await speech('iwen');
    await exit('hall');await exit('lesson');await speech('lessonSong');
    assert.equal(await dialogue(),'assets/voice/en/song.mp3');
    await act(()=>{move(state().song.safe[0]);state().song.left=0;});
    await exit('tower');await enter();
    await page.waitForFunction(()=>Math.hypot(a.game.boss.x,a.game.boss.z+2)>.25);
    await act(()=>{a.game.boss.age=2.5;});
    const locked=()=>page.evaluate(()=>{
      const {x,z,warn}=a.game.boss;return [x,z,warn?.kind,warn?.a];
    });
    const wave=await locked();assert.equal(wave[2],'wave');
    await act(()=>move({x:6,z:1}));const after=await locked();
    // Hits can displace even a massive boss by a fraction of a millimetre.
    assert.ok(Math.hypot(after[0]-wave[0],after[1]-wave[1])<.001);
    assert.deepEqual(after.slice(2),wave.slice(2));
    assert.equal(await page.evaluate(()=>{
      const r=state(),p=a.player,b=a.game.boss;
      b.age=8;tickDungeon(.01);
      move({x:0,z:0});p.hp=p.maxHp;p.ward=p.maxHp;p.inv=5;
      r.song.left=0;tickDungeon(.01);
      const hp=p.hp/p.maxHp;
      p.hp=p.maxHp;r.grace=0;b.songAt=8;
      return Math.round(hp*100);
    }),35,'Missing the long toll costs 65% even with a shield');
    await act(()=>{a.game.boss.age=8;});
    await act(()=>{move(state().song.safe[0]);state().song.left=0;});await wipe();await page.click('#boon-1');
    assert.equal(await embers(),8);
    assert.match(await page.textContent('#ruinsQuestTrack'),/3 \/ 3/);
    await exit('gate');await exit('keeper');
    await page.click('#questAction');assert.equal(await embers(),16);
    await resume();await setup();await exit('keeper');
    assert.match(await page.textContent('.quest-loot'),/初晓披风|Dawn Cape/);
    const capeIcon=await page.locator('.quest-loot .gear-icon img').getAttribute('src');
    assert.equal(capeIcon,'assets/icons/set-ruins.webp?v=poly1');
    await page.click('#questAction');assert.equal(await embers(),16);
    await act(()=>move({x:0,z:0}));
    await exit('stairs');await enter();await wipe();await act(()=>{state().elapsed=5;});await wipe();await exit('well');await check('well');
    assert.ok(await page.evaluate(()=>__lastScene.getObjectByName('ruins-overpass').visible));
    await page.keyboard.press('Digit4');
    await page.waitForFunction(()=>__arenaCtl.aiming&&a.cam.position.y>52);
    await frames(page,12);
    assert.ok(await page.evaluate(()=>{
      const cam=a.cam,scene=__lastScene,v=cam.getWorldDirection(new THREE.Vector3());
      const depth=state().radius*Math.hypot(v.x,v.z)-v.dot(cam.position);
      const feet=new THREE.Vector3(a.player.x,0,a.player.z).project(cam);
      return !scene.getObjectByName('ruins-overpass').visible&&scene.fog.near>depth&&
        Math.abs(feet.x)<.1&&Math.abs(feet.y)<.7;
    }),'Overhead aim keeps the whole floor in front of the fog and removes the ceiling');
    await resume();await setup();
    await enter();
    await act(()=>slay(a.game.boss));
    await resume();
    await setup();
    await check('well');assert.equal(await page.evaluate(()=>state().entry),true);
    await frames(page,8);
    assert.deepEqual(await page.evaluate(()=>{
      const {pin,guard,shield}=state().wellAdds;
      const waiting=[...pin,...guard,...shield];
      return [pin.length,guard.length,shield.length,a.game.enemies.length,
        waiting.every(e=>!e.root.parent&&!e.bar.g.parent)];
    }),[2,2,2,0,true],'Well checkpoint prepares adds without exposing targets or health bars');
    await enter();await speech('well','seraya');
    assert.deepEqual(await page.evaluate(()=>{
      const r=state(),{pin,guard}=r.wellAdds,ready=[pin.at(-1),...guard];
      a.game.boss.age=8;tickDungeon(.01);
      return [r.drain.dur,ready.every(e=>a.game.enemies.includes(e)&&e.root.parent&&e.bar.g.parent),
        ready.slice(1).every(e=>e.pin===ready[0])];
    }),[10,true,true],'First pulse activates the prepared pin and guards');
    await speech('well','seraya');
    for(const phase of [2,3]){
      await act(()=>{slay(a.game.boss);slay(a.game.boss);});
      assert.equal(await page.evaluate(()=>a.game.boss.immune),true);
      await act(()=>{
        const {pin,shield}=state().wellAdds,ready=[...pin,...shield];
        a.game.boss.transition=0;tickDungeon(.01);
        if(a.game.boss.phase===2){
          const links=new Set(ready.filter(e=>e.kind==='shield').map(e=>e.pin));
          if(ready.length!==4||!ready.every(e=>a.game.enemies.includes(e))||links.size!==2||
            !ready.filter(e=>e.kind==='pin').every(e=>links.has(e)))throw Error('Expected two prebuilt pairs in one tick');
        }
      });assert.equal(await page.evaluate(()=>a.game.boss.phase),phase);
      if(phase===2)await speech('twins','seraya');else await speech('last');
      if(phase===2){
        assert.deepEqual(await page.evaluate(()=>{
          const r=state(),b=a.game.boss,p=a.player;
          const dur=r.drain.dur;
          // Exclude the player from the first draw. Run the actual companion movement.
          r.lastMarked=p;b.age=12;tickDungeon(.01);
          const n=r.flower.target;
          for(let i=0;i<81;i++)tickDungeon(.05);
          const placed=r.pools[0],outside=Math.hypot(placed.x,placed.z)>=11;
          // The next draw must be the player when the other candidates are down.
          r.party.forEach(n=>n.dead=true);move({x:0,z:0});p.hp=p.maxHp;
          b.age=b.flowerAt;tickDungeon(.01);
          const playerMarked=r.flower.target===p;
          r.flower.left=0;tickDungeon(.01);
          const burst=Math.round(p.hp/p.maxHp*100);
          r.pools.at(-1).tick=0;tickDungeon(.01);
          const tick=Math.round(p.hp/p.maxHp*100);
          r.party.forEach(n=>n.dead=false);p.hp=p.maxHp;
          return [dur,n!==p,outside,playerMarked,burst,tick];
        }),[14,true,true,true,55,37]);
      }
    }
    await act(()=>{a.game.boss.age=5;});await act(()=>{state().song.left=0;move(state().song.safe[0]);});
    await act(()=>{for(const n of state().party)n.dead=true;a.player.dead=true;slay(a.game.boss);});
    assert.deepEqual(await page.evaluate(()=>[a.game.state,state().done.well,state().doors[0].to,!!__lastScene.getObjectByName('ruins-return')]),['playing',true,'gate',true]);
    assert.ok(await page.isHidden('#ruinsPanel'));
    assert.ok(await page.evaluate(()=>!GearStash.fresh('mage').bag.some(item=>item.source==='ruins:well')));
    await resume();await setup();await exit('gate');await exit('keeper');
    assert.ok(await page.isVisible('#questAction'));
    await page.click('#questAction');await page.waitForSelector('#ruinsPanel.film');
    assert.equal(await dialogue(),'assets/voice/en/farewell.mp3');
    await page.waitForFunction(()=>__lastScene.getObjectByName('ruins-keeper')?.getObjectByName('foreR').rotation.z>1);
    assert.equal(await dialogue(),'assets/voice/en/named.mp3');
    assert.match(await page.textContent('.film p'),/伊温|Iwen/);
    assert.deepEqual(await page.evaluate(()=>{
      const find=name=>__lastScene.getObjectByName('ruins-'+name);
      const k=find('keeper'),cloth=find('standard'),cape=find('dawn-cape'),rope=find('halyard');
      const pose=(time,named)=>{
        testStage.ending(time,named);
        return {height:cloth.parent.position.y,salute:k.getObjectByName('foreR').rotation.z,
          grip:rope.scale.y,cape:cape.position.y};
      };
      const named=pose(4.8,true),pull=pose(5.4,true),lower=pose(6.45,true),last=pose(7.9,true);
      const gone=!k.visible&&cape.visible&&last.cape>named.cape;
      const other=pose(4.8,false);
      return [named.salute>1,other.salute<1,other.height<named.height,
        named.height>pull.height&&pull.height>lower.height,Math.abs(named.grip-pull.grip)>.1,gone];
    }),[true,true,true,true,true,true],'Salute, halyard, lowering and cape handoff in both endings');
    await page.click('#ruinsBack');await page.waitForSelector('#ruinsReplay');
    assert.equal(await dialogue(),null);
    assert.match(await page.textContent('.report .gear-lore'),/交守|pass the watch/);
    assert.ok(await page.evaluate(()=>RunGear.flavor(GearStash.fresh('mage').bag.find(i=>i.source==='ruins:grove'),zh=>zh).includes('落叶')));
    const report=await page.evaluate(()=>JSON.parse(localStorage.ec_ruins_collection_v1).last);
    assert.equal(report.reward.item.source,'ruins:well');
    assert.equal(report.reward.item.rank,7);
    assert.equal(report.embers,8);
    assert.equal(await embers(),16);
    assert.match(await page.textContent('.ruins-loot'),/初晓披风|Dawn Cape/);
    assert.equal(await page.locator('.ruins-loot .gear-icon img').getAttribute('src'),capeIcon);
    assert.equal(report.stats.fights.length,7);assert.equal(report.named,true);assert.equal(report.stats.songs,3);
    assert.equal(await page.evaluate(()=>localStorage.ec_solo_save_v1),'unchanged');
    assert.equal(await page.evaluate(()=>localStorage.getItem('ec_ruins_v1')),null);
    await page.reload({waitUntil:'domcontentloaded'});await page.click('#ruinsReplay');await page.click('#ruinsBack');await page.click('#ruinsAgain');await page.waitForSelector('#ruinsDawn');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.ec_ruins_collection_v1).last),report);
    assert.equal(await page.evaluate(()=>localStorage.getItem('embercrown-best-cleared')),'1');
    const capes=()=>page.evaluate(()=>GearStash.fresh('mage').bag.filter(item=>item.source==='ruins:well'));
    assert.deepEqual(await capes(),[report.reward.item]);
    assert.equal(await embers(),16);
    // A pre-reward clear is paid on startup once, even if the player never replays the film.
    await page.evaluate(()=>{
      const c=JSON.parse(localStorage.ec_ruins_collection_v1);
      delete c.last.reward;localStorage.ec_ruins_collection_v1=JSON.stringify(c);
      localStorage.removeItem('ec_gear_stash_v1');
    });
    await page.reload();await page.waitForSelector('#ruinsReplay');
    const backfill=await capes();assert.equal(backfill.length,1);
    await page.reload();await page.waitForSelector('#ruinsReplay');
    assert.deepEqual(await capes(),backfill);
    assert.equal(await embers(),0);
    assert.deepEqual(errors,[]);console.log('PASS PvE flow, resume, blessings, bones, side quest, ritual, collection, replay, isolation');
  }finally{await browser.close();await server.stop();}
});
