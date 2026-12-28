'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,PASS}=require('./lib');
main(async()=>{
  const server=await startServer(3952),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      render:true,context:{locale:'zh-CN',viewport:{width:960,height:480}},
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='0';},
      documentTransform:html=>html.replace('requestAnimationFrame(frame);\n  flashesThisFrame',
        'requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
        .replace('renderer.render(scene, camera);','')
        .replace('window.__arenaCtl = ctl;',`
          window.kt={scene,renderer,camera,poseHumanoid,confine,pillars,makeRig,createRig,alternateKnight,applyQuality,
            preview:()=>preview.rig,draw(){
              for(let i=0;i<40;i++)updateCamera(.05);
              renderer.render(scene,camera);
              if(renderer.getContext().getError())throw Error('WebGL error');
              return {...renderer.info.render};
            }};
          window.__arenaCtl = ctl;`)
    });
    const shot=async tag=>{
      await page.evaluate(()=>kt.draw());
      if(process.env.EC_KNIGHT_SHOTS)await page.screenshot({path:process.env.EC_KNIGHT_SHOTS+'/'+tag+'.png'});
    };
    const click=id=>page.click('#'+id);
    assert.equal(await page.evaluate(()=>kt.preview().root.userData.appearance),'starshield');
    assert.equal(await page.evaluate(()=>localStorage.ec_knight_sample),undefined);
    await click('knightLook');
    assert.equal(await page.evaluate(()=>kt.preview().root.userData.appearance),undefined);
    await click('knightLook');
    assert.equal(await page.evaluate(()=>kt.preview().root.userData.appearance),'starshield');
    await shot('starshield-lobby');
    await click('btnStart');await click('boon-0');
    const result=await page.evaluate(()=>{
      window.manual=true;
      const {player:p,game:g}=__arena;
      const check=(x,msg)=>{if(!x)throw Error(msg);};
      check(p.root.userData.appearance==='starshield','sample equipped');
      check(kt.makeRig('knight',false).root.userData.appearance==='starshield','companion/remote base set');
      g.spawnQ=[];g.phase='fight';p.x=p.z=0;p.root.position.set(0,0,0);
      const results={};
      for(const q of ['low','med','high']){
        const inspect=rig=>{
          let calls=0,tris=0;
          rig.root.traverseVisible(m=>{if(m.isMesh){calls++;tris+=m.geometry.attributes.position.count/3;}});
          return {calls,tris};
        };
        const original=kt.alternateKnight('knight',q),sample=kt.createRig('knight',q);
        const classic=inspect(original),alt=inspect(sample);
        check(alt.calls<=classic.calls&&alt.tris<=classic.tris,'render budget '+q);
        results[q]={classic,alt};
        const gear=sample.sockets;
        check(Object.keys(gear).sort().join()===Object.keys(original.sockets).sort().join(),'same equipment sockets');
        for(const style of ['frost','dawn','eclipse','blackKnight','none','base']){
          sample.wear({headwear:style,armor:style,cape:style,weapon:style,shield:style});
          for(const key of ['headwear','cape'])check(gear[key].children.length===Number(style!=='none'),'removable '+key);
          check(gear.offHand.parent===sample.handL&&gear.mainHand.parent===sample.handR&&gear.headwear.parent===sample.head,'binding');
        }
        check(inspect(sample).tris===alt.tris,'re-equip base');
        const pose={style:'melee',def:p.def,atkDur:p.atkDur,seed:0};
        const center=new THREE.Vector3(0,.34,0),tri=new THREE.Triangle(),closest=new THREE.Vector3();
        let min=Infinity;
        for(let i=0;i<=120;i++){
          Object.assign(pose,{moving:i<10||i>=60,air:i>=10&&i<20,walk:i*Math.PI/30,vy:8-(i-10)*1.6,atkT:i<20?0:(i<60?(60-i)/40:(120-i)/60)*p.atkDur});
          for(const rig of [sample,original]){
            kt.poseHumanoid(rig,pose);rig.root.updateMatrixWorld(true);
          }
          for(const name of ['handL','handR','torso','legL','legR','head']){
            const a=sample[name].matrixWorld.elements,b=original[name].matrixWorld.elements;
            check(a.every((v,j)=>Number.isFinite(v)&&(name==='head'||(name==='handR'&&pose.atkT>0)||Math.abs(v-b[j])<1e-6)),name+' pose '+i);
          }
          const inverse=sample.head.matrixWorld.clone().invert();
          for(const hand of [gear.mainHand,gear.offHand])hand.traverseVisible(o=>{
            if(!o.isMesh)return;
            const matrix=inverse.clone().multiply(o.matrixWorld),points=o.geometry.attributes.position;
            for(let j=0;j<points.count;j+=3){
              tri.a.fromBufferAttribute(points,j).applyMatrix4(matrix);
              tri.b.fromBufferAttribute(points,j+1).applyMatrix4(matrix);
              tri.c.fromBufferAttribute(points,j+2).applyMatrix4(matrix);
              min=Math.min(min,tri.closestPointToPoint(center,closest).distanceTo(center));
            }
          });
        }
        results[q].headDistance=min;
        check(min>.42,'hand gear enters helmet '+q+' '+min);
      }
      return results;
    });
    console.log('PASS knight geometry and rig',JSON.stringify(result));
    await shot('starshield-combat');
    await click('btnPause');await click('btnSettings');
    const state=()=>page.evaluate(()=>{
      const p=__arena.player,wall=kt.pillars[0],hits=[];
      for(const [x,z] of [[wall.x,wall.z],[999,0],[0,-999]]){
        const s={x,z,r:p.r};kt.confine(s);hits.push([s.x,s.z]);
      }
      return [p.r,p.x,p.z,p.hp,p.maxHp,p.res,p.cds,p.dmgMul,p.armor,p.gear,hits,p.rig.outfit];
    });
    const before=await state();
    for(const sample of [false,true]){
      await click('btnKnightLook');
      assert.equal(await page.evaluate(()=>!!__arena.player.root.userData.appearance),sample);
      assert.deepEqual(await state(),before);
      assert.ok(await page.evaluate(()=>{
        const p=__arena.player;return p.shield.parent===p.root&&p.root.parent===kt.scene;
      }));
    }
    await click('btnSettingsBack');await click('btnResume');
    await page.evaluate(()=>{for(const quality of ['high','med','low'])kt.applyQuality(quality);});
    assert.deepEqual(await state(),before);
    assert.equal(await page.evaluate(()=>__arena.player.root.userData.appearance),'starshield');
    assert.deepEqual(errors,[]);
    console.log('PASS reversible model, outfit, quality, combat numbers and pillar/wall collision');
    await page.close();
    const dungeon=await openGame(browser,server.url+'pve/?class=knight',{
      gate:false,context:{locale:'en-US',viewport:{width:640,height:320},hasTouch:true,isMobile:true},
      init:()=>{localStorage['embercrown-best-cleared']='1';localStorage.ec_quality='low';}
    });
    const mobile=dungeon.page;
    await mobile.fill('#inPass',PASS);await mobile.tap('#btnGate');await mobile.tap('#ruinsStart');
    assert.equal(await mobile.evaluate(()=>__arena.player.root.userData.appearance),'starshield');
    await mobile.tap('#ruinsMap');await mobile.tap('#btnSettings');await mobile.tap('#btnKnightLook');
    assert.equal(await mobile.evaluate(()=>__arena.player.root.userData.appearance),undefined);
    assert.deepEqual(dungeon.errors,[]);
    console.log('PASS mobile dungeon knight and touch switch');
  }finally{await browser.close();await server.stop();}
});
