'use strict';
const assert = require('node:assert/strict');
const {startServer,launch,openGame,frames,main}=require('./lib');

main(async()=>{
  const server=await startServer(3998);
  let browser;
  try {
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url);
    await page.click('#btnStart'); await page.click('#boon-0');
    await frames(page,2);
    const result=await page.evaluate(()=>{
      const a=window.__arena, issues=[],seen=new Set();
      const check=(v,msg)=>{if(!v) issues.push(msg);};
      const verify=(actor,name)=>{
        const rig=actor.rig;
        check(rig.modelKey===name && rig.root===actor.root && !rig.isKayKit,name+' model');
        seen.add(rig.modelKey);
        rig.root.updateMatrixWorld(true);
        rig.root.traverse(o=>check(o.matrixWorld.elements.every(Number.isFinite),name+' transform '+o.name));
        for(const socket of Object.values(rig.sockets)) check(rig.root.getObjectByName(socket.name)===socket,name+' socket');
      };
      for(const cls of ['mage','knight','ranger']) {
        a.startGame({cls,wave:1,hp:100});document.querySelector('#boon-0').click();
        verify(a.player,cls);
        check(a.player.shield.parent===a.player.root,'shield');
      }
a.startWave(15);
      const types=['goblin','deepOne','slime','skeleton','orc','cultist','ogre','lich','blackKnight'];
      const mobs=types.map((type,i)=>a.spawnEnemy(type,i*3,12));
      const small=a.spawnEnemy('slime',-6,12,{tier:1});
      const elite=a.spawnEnemy('orc',-7,12,{elite:true});
      const second=a.spawnEnemy('skeleton',-8,12);
      const counts=[];
      for(let i=0;i<3;i++) {
        document.getElementById('btnQuality').click();
        verify(a.player,'ranger');
        check(a.player.shield.parent===a.player.root,'shield on quality change');
        for(const mob of mobs) {
          verify(mob,mob.type);
          check(mob.ice.parent===mob.root && mob.debuff.slow.parent===mob.root,'effects '+mob.type);
        }
        check(a.game.critters.length===4,'critters');
        for(const c of a.game.critters) verify(c,'chicken');
        check(Math.abs(small.baseS/mobs[2].baseS-.6)<1e-6,'split scale');
        check(Math.abs(elite.baseS/mobs[4].baseS-1.18)<1e-6,'elite scale');
        const first=mobs[3].rig,other=second.rig;
        first.adjustPose({style:'bow',windK:1});
        other.adjustPose({style:'bow'});
        check(first.nockedArrow.visible && !other.nockedArrow.visible,'independent animation');
        check(first.nockedArrow.children[0].geometry===other.nockedArrow.children[0].geometry,'shared geometry');
        first.setVisible('headwear',false);
        check(other.sockets.headwear.visible,'independent equipment');
        let faces=0;
        a.player.rig.root.traverseVisible(o=>{if(o.isMesh) faces+=(o.geometry.index||o.geometry.attributes.position).count/3;});
        counts.push(faces);
      }
      return {actors:seen.size,issues,counts,glb:performance.getEntriesByType('resource').filter(r=>r.name.includes('.glb')).length};
    });
    await frames(page,4);
    assert.deepEqual(errors,[]);assert.deepEqual(result.issues,[]);
    assert.equal(result.actors,13);assert.equal(result.glb,0);
    const [high,low,med]=result.counts;assert(high>med && med>low);
    console.log('PASS game models',result);
  } finally {await browser?.close();await server.stop();}
});
