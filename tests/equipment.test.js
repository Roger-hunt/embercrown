'use strict';
const assert = require('node:assert/strict');
const {startServer,launch,openGame,reloadToMenu,frames,main} = require('./lib');

main(async()=>{
  const server=await startServer(3997);
  let browser;
  try {
    browser=await launch();
    const {page,ctx,errors}=await openGame(browser,server.url,{
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.__testGear={makeRig,get preview(){return preview.rig;}};window.__arenaCtl = ctl;')
    });
    const lab=await ctx.newPage();
    lab.on('pageerror',e=>errors.push(e.message));
    await lab.goto(server.url+'lab/models.html#ranger');
    await lab.waitForSelector('[data-ready=ranger]');
    await lab.click('[data-preset=frost]');
    await lab.click('[data-part=headwear][data-style=none]');
    await lab.click('.gear-save');
    await lab.reload();
    await lab.waitForSelector('[data-ready=ranger]');
    assert.equal(await lab.getAttribute('[data-part=headwear][data-style=none]','aria-pressed'),'true');
    await lab.selectOption('#actor','skeleton');
    assert(await lab.isHidden('#wardrobe'));
    const issues=await lab.evaluate(()=>{
      const make=HeroGear.factory(ModelReference),failures=[];
      const styles=['goblin','deepOne','skeleton','cultist','lich','blackKnight','eclipse'];
      for(const quality of ['low','med','high']) for(const cls of HeroGear.heroes) {
        const rig=make(cls,quality);
        const box=obj=>new THREE.Box3().setFromObject(obj.clone(true));
        for(const [i,style] of styles.entries()) {
          rig.wear({headwear:style,armor:style,cape:styles[(i+1)%styles.length],weapon:style,shield:style});
          const check=(ok,part)=>{if(!ok) failures.push([cls,quality,style,part]);};
          for(const [name,node] of Object.entries(rig.sockets)) check(node.children.length===1,name);
          const hat=box(rig.sockets.headwear);
          check(hat.min.y<.56 && hat.max.y>.65 && hat.min.x<-.32 && hat.max.x>.32,'head contact');
          const hand=cls==='ranger'?'offHand':'mainHand',item=rig.sockets[hand].children[0];
          check(item.position.length()<1e-6 && item.scale.distanceTo(new THREE.Vector3(1,1,1))<1e-6,'grip');
          const weapon=box(item);
          if(cls==='mage') check(weapon.min.z<-.5 && weapon.max.z>1.3 && weapon.max.x<.26,'staff');
          if(cls==='knight') {
            check(weapon.min.z>-.3 && weapon.max.z>1,'blade');
            const guard=box(rig.sockets.offHand);check(guard.max.x>.26 && guard.max.y<.45,'shield');
          }
          rig.adjustPose({style:cls==='mage'?'cast':cls==='ranger'?'bow':'melee',windK:1});
          if(cls==='ranger') {
            check(!rig.ears.visible && !rig.tail.visible,'hood');
            check(rig.nockedArrow.visible && rig.nockedArrow.getWorldPosition(new THREE.Vector3()).distanceTo(rig.handR.getWorldPosition(new THREE.Vector3()))<1e-5,'draw');
          }
        }
        rig.wear({headwear:'none'});
        if(cls==='ranger' && (!rig.ears.visible || !rig.tail.visible))failures.push('uncovered hair');
      }
      return failures;
    });
    assert.deepEqual(issues,[],'monster pieces fit the hero and preserve class weapons');
    await lab.close();
    await page.click('#hero-ranger');
    assert.ok(await page.isVisible('#styleButton'));
    assert.ok(await page.isHidden('#stylePanel'));
    const preview=()=>page.evaluate(()=>__testGear.preview.outfit);
    const ranger={weapon:'frost',armor:'frost',headwear:'none',cape:'frost'};
    assert.deepEqual(await preview(),ranger);
    await page.evaluate(()=>{
      const worn={weapon:{slot:'weapon',style:'lich',rank:9},cape:{slot:'cape',style:'jade',rank:5}};
      localStorage.setItem('ec_solo_save_v1',JSON.stringify({v:1,wave:2,cls:'ranger',gear:{worn,
        bag:[{slot:'armor',style:'goblin',rank:9}]}}));
    });
    await reloadToMenu(page);
    const equipped={...ranger,weapon:'lich',cape:'jade'};
    assert.deepEqual(await preview(),equipped,'reload selects the saved hero and shows only worn gear');
    await page.click('#hero-knight');
    assert(Object.values(await preview()).every(s=>s==='base'));
    await page.click('#hero-ranger');
    assert.deepEqual(await preview(),equipped);
    assert(await page.evaluate(()=>{
      const g=__testGear.makeRig('knight');
      g.wear({shield:'frost',headwear:'none',cape:'none'});
      return g.outfit.shield==='frost' && g.outfit.weapon==='base' && !g.sockets.headwear.children.length &&
        g.sockets.hair.scale.x===1 && !g.sockets.cape.children.length;
    }));
    await page.click('#btnStart'); await page.click('#boon-0');
    await frames(page,3);
    for(let i=0;i<3;i++) {
      const result=await page.evaluate(()=>{
        document.getElementById('btnQuality').click();
        const local=__arena.player.rig,remote=__testGear.makeRig('ranger',false);
        const root=local.root,hand=local.handL,bow=local.bowRoot;
        const checkDraw=()=>{
          local.adjustPose({style:'bow',windK:1});
          return local.bowRoot.parent.parent===hand && local.nockedArrow.visible &&
            local.nockedArrow.getWorldPosition(new THREE.Vector3()).distanceTo(local.handR.getWorldPosition(new THREE.Vector3()))<1e-5 &&
            local.upperString.parent===local.bowRoot && local.lowerString.parent===local.bowRoot;
        };
        const worn=local.outfit,first=checkDraw();
        local.wear({});const second=checkDraw();local.wear(worn);
        return {worn,draw:first&&second&&checkDraw(),isolated:!bow.parent&&root===local.root&&
          remote.outfit.weapon==='base' && remote.sockets.headwear.children.length===1 && !remote.nockedArrow.visible};
      });
      assert.deepEqual(result,{worn:equipped,draw:true,isolated:true});
    }
    assert(await page.evaluate(()=>{
      localStorage.setItem('ec_gear_v1_mage','{');
      const g=__testGear.makeRig('mage');
      const valid=Object.values(g.outfit).every(s=>s==='base');
      g.wear({weapon:'none',headwear:'invalid',shield:'frost'});
      return valid && g.outfit.weapon==='base' && g.outfit.headwear==='base' && !('shield' in g.outfit);
    }));
    assert.deepEqual(errors,[]);
    console.log('PASS equipment: Lab save, reload, worn gear previews, persistent loadout, helmet fit, independent shield, combat, quality, bow rebind, remote isolation and invalid saves');
  } finally {await browser?.close();await server.stop();}
});
