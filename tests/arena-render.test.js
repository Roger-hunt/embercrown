'use strict';
// Compare the same WebGL frame with and without mob instancing. Draw counts
// work on SwiftShader too, unlike elapsed frame times.
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main}=require('./lib');
main(async()=>{
  const server=await startServer(3980),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      render:true,context:{viewport:{width:844,height:390}},
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='0';},
      documentTransform:html=>html.replace('requestAnimationFrame(frame);\n  flashesThisFrame',
        'requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
        .replace('renderer.render(scene, camera);','')
        .replace('window.__arenaCtl = ctl;',`
          window.renderTest={scene,renderer,camera,crowd,updateCamera,updateEnemies,setFlash};
          window.__arenaCtl = ctl;`)
    });
    await page.click('#btnStart');await page.click('#boon-0');
    const result=await page.evaluate(()=>{
      window.manual=true;
      const {scene,renderer,camera,crowd,updateCamera,updateEnemies,setFlash}=renderTest;
      const check=(ok,label)=>{if(!ok)throw Error(label);};
      renderer.setSize(422,195,false);
      const gl=renderer.getContext();
      function draw(){
        renderer.render(scene,camera);
        check(!gl.getError(),'WebGL error');
        return {...renderer.info.render};
      }
      const stands=scene.children.filter(m=>m.name.startsWith('crowd-'));
      check(stands.length===4&&stands.every(m=>m.isInstancedMesh&&!m.castShadow&&!m.receiveShadow),'four unshadowed sections');
      const versions=stands.map(m=>m.instanceMatrix.version);
      const counts=['high','med','low'].map(q=>{
        crowd.sync(true,q);return stands.reduce((n,m)=>n+m.count,0);
      });
      check(counts[0]>counts[1]&&counts[1]>counts[2]&&counts[2]>0,'tiered attendance');
      __arena.startGame({cls:'knight',cycle:3,wave:38,opening:true,boons:[{i:1,c:1}]});
      for(let i=0;i<50;i++)updateCamera(.04);
      for(let i=0;i<24;i++){
        const e=__arena.spawnEnemy(['goblin','skeleton','slime','orc'][i%4],(i%6-2.5)*2,(Math.floor(i/6)-2)*2-1);
        e.root.scale.setScalar(e.baseS);e.spawnT=0;e.hp=Math.round(e.maxHp*(.25+i/32));
      }
      updateEnemies(.01);updateCamera(.01);
      const before=scene.onBeforeRender;
      scene.onBeforeRender=()=>{};
      const original=draw();
      scene.onBeforeRender=before;
      const batched=draw();
      check(batched.calls<original.calls*.55&&batched.triangles===original.triangles,'same visible geometry with fewer draws');
      const first=__arena.game.enemies[0];
      setFlash(first,true);
      const hit=draw();
      check(hit.triangles===original.triangles&&hit.calls>batched.calls,'individual flash');
      for(const mob of __arena.game.enemies)setFlash(mob,true);
      scene.onBeforeRender=()=>{};
      const rawFlash=draw();
      scene.onBeforeRender=before;
      const packHit=draw();
      check(packHit.triangles===rawFlash.triangles&&packHit.calls<rawFlash.calls*.55,'group hit batching');
      const memory=renderer.info.memory.geometries;
      for(let i=0;i<3;i++){
        for(const [index,mob] of __arena.game.enemies.entries())setFlash(mob,(index+Math.floor(index/4))%2===0);
        const mixed=draw();
        check(mixed.triangles===batched.triangles&&mixed.calls<rawFlash.calls*.75,'mixed hit and normal batches');
        for(const mob of __arena.game.enemies)setFlash(mob,false);
        check(draw().calls===batched.calls&&renderer.info.memory.geometries===memory,'reuse batches');
      }
      crowd.update(3,1,false);
      check(draw().calls===batched.calls,'normal shading restored');
      check(stands.every((m,i)=>m.instanceMatrix.version===versions[i]),'no seating matrix uploads');
      crowd.sync(false,'low');
      check(draw().calls===batched.calls-4,'crowd toggle');
      for(const e of __arena.game.enemies)e.root.visible=false;
      check(draw().triangles<batched.triangles,'hidden actors removed from batches');
      return {counts,original:original.calls,batched:batched.calls,flashBefore:rawFlash.calls,flashAfter:packHit.calls};
    });
    assert.deepEqual(errors,[]);
    console.log('PASS crowd, combat geometry and draw calls',result);
  }finally{await browser.close();await server.stop();}
});
