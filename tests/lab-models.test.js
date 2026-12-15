'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {launch, startServer, main} = require('./lib');

main(async () => {
  execFileSync('python3', [path.resolve(__dirname, '../scripts/sync-lab-models.py'), '--check']);
  const server = await startServer(3995);
  let browser;
  try {
    browser = await launch();
    const page = await browser.newPage({viewport:{width:1200,height:800},reducedMotion:'reduce'});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if(m.type()==='error') errors.push(m.text()); });
    const ready = key => page.waitForSelector('[data-ready="'+key+'"]');
    await page.goto(server.url+'lab/models.html');
    await ready('knight');
    assert(await page.isVisible('#captions'));
    const keys = await page.locator('#actor option').evaluateAll(list => list.map(o=>o.value));
    assert.deepEqual([...keys].sort(),await page.evaluate(()=>Object.keys(ModelReference.config).sort()));
    const {directions,alignment} = await page.evaluate(()=>{
      const rig=buildUpgradedModel('knight');
      const sword=rig.sockets.mainHand;
      function pose(s){
        const state={style:'melee',...s};
        ModelReference.pose(rig,state,0);
        rig.root.updateMatrixWorld(true);
      }
      const axis=(x,y,z)=>new THREE.Vector3(x,y,z).transformDirection(sword.matrixWorld);
      const directions=[{},{moving:true,walk:Math.PI/2},{moving:true,walk:-Math.PI/2},
        {casting:true},{atkT:.272,atkDur:.68},{}].map(s=>{
        pose(s);
        return axis(0,0,1).toArray();
      });
      // Compare the leading edge with the motion across the blade during the swing.
      function point(t){
        pose({atkT:.68*(1-t),atkDur:.68});
        return new THREE.Vector3(0,0,1).applyMatrix4(sword.matrixWorld);
      }
      const alignment=[.05,.15,.25,.35,.45,.55].map(t=>{
        const motion=point(t+.001).sub(point(t-.001));
        point(t);
        return motion.projectOnPlane(axis(0,0,1)).normalize().dot(axis(1,0,0));
      });
      return {directions,alignment};
    });
    assert(alignment.every(dot=>dot>.97),alignment.join(','));
    for(const [x,y,z] of directions.slice(0,3)) assert(x<0 && y>.4 && z>0, [x,y,z].join(','));
    assert(directions[3][1]>.9 && directions[4][1]<0);
    assert.deepEqual(directions[5],directions[0]);
    const failures=await page.evaluate(keys=>{
      const issues=[];
      for(const key of keys) {
        const g=buildUpgradedModel(key), cfg=ModelReference.config[key];
        const check=(ok,why)=>{if(!ok) issues.push(key+' '+why);};
        const groups=[];
        g.root.traverse(o=>{if(o.isGroup) groups.push(o);});
        groups.forEach(o=>ModelReference.bake(o));
        for(const [name,socket] of Object.entries(g.sockets)) {
          const replacement=new THREE.Group(), old=g.equip(name,replacement);
          check(old&&!old.parent && replacement.parent===socket,'swap '+name);
          check(g.equip(name,old)===replacement && old.parent===socket,'restore '+name);
        }
        if(!g.body) continue;
        const {mainHand,offHand}=g.sockets;
        check(g.armR.position.x<0 && g.armL.position.x>0,'anatomical right and left');
        check(!cfg.handR || mainHand?.parent===g.handR,'GLB right hand');
        check(!cfg.handL || offHand?.parent===g.handL,'GLB left hand');
        const style=g.drawBow?'bow':['mage','cultist','lich'].includes(key)?'cast':
          ['orc','ogre'].includes(key)?'smash':'melee';
        const pose=motion=>{
          const state={style,...motion};
          ModelReference.pose(g,state,0);g.root.updateMatrixWorld(true);
          return [g.handR,g.handL,g.head].flatMap(o=>o.matrixWorld.elements);
        };
        const idle=pose({}), wind=pose({windK:1});
        if(g.drawBow) {
          const arrow=offHand.getObjectByName('nockedArrow');
          check(arrow.visible && arrow.getWorldPosition(new THREE.Vector3()).distanceTo(
            g.handR.getWorldPosition(new THREE.Vector3()))<1e-5,'draw hand contact');
        }
        const close=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<.0001);
        check(close(wind,pose({atkT:.68,atkDur:.68})),'windup continuity');
        for(let i=1;i<32;i++) check(pose({atkT:.68*(1-i/32),atkDur:.68}).every(Number.isFinite),'finite pose');
        check(close(idle,pose({atkT:.000001,atkDur:.68})),'recovery continuity');
      }
      return issues;
    },keys);
    assert.deepEqual(failures,[]);
    for(const key of keys) {
      await page.selectOption('#actor',key);
      await ready(key);
      assert.equal(new URL(page.url()).hash,'#'+key);
    }
    assert(!await page.isVisible('[data-pose="attack"]'));
    assert(!await page.isVisible('[data-pose="cast"]'));
    await page.click('#next'); await ready('knight');
    assert(await page.isVisible('[data-pose="attack"]'));
    assert(await page.isVisible('[data-pose="cast"]'));
    await page.click('#prev'); await ready('chicken');
    await page.selectOption('#actor','ranger'); await ready('ranger');
    await page.click('#gear summary');
    const faces=()=>page.textContent('#partsCount');
    const dressed=await faces();
    await page.click('[data-slot="headwear"]');
    await page.waitForFunction(n=>document.getElementById('partsCount').textContent!==n,dressed);
    assert.equal(await page.getAttribute('[data-slot="hair"]','aria-pressed'),'true');
    await page.click('#reset');
    await page.waitForFunction(n=>document.getElementById('partsCount').textContent===n,dressed);
    await page.click('#gear summary');
    await page.selectOption('#actor','mage'); await ready('mage');
    const snapshot = async () => {
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
      return page.locator('canvas').screenshot();
    };
    const pictures=[];
    for(const v of ['0','2','1']) {
      await page.click('[data-view="'+v+'"]');
      assert(!await page.isVisible('#captions'));
      pictures.push(await snapshot());
    }
    assert.equal(new Set(pictures.map(b=>b.toString('base64'))).size,3);
    await page.locator('canvas').press('ArrowLeft');
    assert(!pictures[2].equals(await snapshot()));
    await page.click('#reset');
    assert(pictures[2].equals(await snapshot()));
    for(const pose of ['run','cast','attack']) {
      await page.click('[data-pose="'+pose+'"]');
      assert(!pictures[2].equals(await snapshot()));
    }
    await page.click('#spin');
    assert.equal(await page.textContent('#pause'),'暂停');
    await page.locator('#scrub').evaluate(el=>{el.value='642';el.dispatchEvent(new Event('input'));});
    assert.equal(await page.textContent('#pause'),'播放');
    assert.equal(await page.inputValue('#scrub'),'642');
    assert((await snapshot()).equals(await snapshot()));
    await page.setViewportSize({width:375,height:812});
    await page.reload(); await ready('mage');
    assert.equal(await page.getAttribute('[data-view="1"]','aria-pressed'),'true');
    await page.click('[data-view="all"]');
    assert(await page.isVisible('#captions'));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS lab models: '+keys.length+' models, 3 versions, knight poses, motion and camera controls, mobile layout');
    return 0;
  } finally { await browser?.close(); await server.stop(); }
});
