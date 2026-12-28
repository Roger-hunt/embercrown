'use strict';
const assert = require('assert/strict');
const { startServer, launch, main } = require('./lib');

// Check actual deformed triangles, not bone angles or projected screenshots.
main(async () => {
  const server = await startServer(3992);
  let browser;
  try {
    browser = await launch();
    const page = await browser.newPage({reducedMotion:'reduce'});
    await page.goto(server.url + 'lab/');
    await page.waitForFunction(() => document.querySelector('#arenaStage').dataset.ready === '3');
    // Load the original GLB comparison rigs only inside this test.
    await page.addScriptTag({url:server.url+'vendor/gltf-lite.js'});
    await page.addScriptTag({url:server.url+'lab/model-reference.js'});
    const result = await page.evaluate(async () => {
      const T = THREE, ref = ModelReference;
      await Promise.all(['Mage', 'Ranger', 'staff', 'bow_withString'].map(async f =>
        ref.hqCache.set(f, await GLTFLite.load('/assets/models/' + f + '.glb'))));
      const scene = new T.Scene(), engine = ArenaGameAnimation.create(scene);
      const mage = engine.makeActor('mage'), ranger = engine.makeActor('ranger');
      const frostMage = engine.makeActor('mage'), frostRanger = engine.makeActor('ranger');
      for (const actor of [frostMage, frostRanger]) actor.rig.wear({headwear:'frost',weapon:'frost',armor:'frost',cape:'frost'});
      const styles = ['dawn','jade','goblin','deepOne','skeleton','cultist','lich','blackKnight','eclipse'];
      const otherMages = styles.map(style => {
        const actor = engine.makeActor('mage');
        actor.rig.wear({headwear:style,weapon:style});
        return actor.rig;
      });
      const mageRigs = [mage.rig, frostMage.rig, ...otherMages];
      const knight = engine.makeActor('knight'), tower = engine.makeActor('knight');
      tower.rig.wear({shield:'oathbreaker'});
      const towerShield=tower.rig.sockets.offHand,point=new T.Vector3();
      const tips=new Set();
      towerShield.traverseVisible(mesh=>{
        if(!mesh.isMesh)return;
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          point.fromBufferAttribute(pos,i);
          if(point.z>.5)tips.add(point.toArray().join(','));
        }
      });
      if(tips.size!==9)throw Error('Expected nine distinct shield spikes, got '+tips.size);
      function checkAttachments(rig) {
        const {shoulderL,shoulderR,cape,offHand,bracerL,bracerR,bootL,bootR,belt}=rig.sockets;
        for(const [socket,parent] of [[shoulderL,rig.armL],[shoulderR,rig.armR],[cape,rig.torso],
            [bracerL,rig.foreL],[bracerR,rig.foreR],[bootL,rig.kneeL],[bootR,rig.kneeR],
            [belt,rig.torso],[offHand,rig.handL]]) {
          const part=socket.children[0];
          if(socket.parent!==parent||!part||part.position.length()>1e-6||!part.matrixWorld.elements.every(Number.isFinite))
            throw Error('Detached '+socket.name+' on '+JSON.stringify(rig.outfit));
        }
        if(rig.nockedArrow?.visible) for(const line of [rig.upperString,rig.lowerString]) {
          const end=new T.Vector3(0,1,0).applyMatrix4(line.matrixWorld);
          if(end.distanceTo(new T.Vector3().setFromMatrixPosition(rig.nockedArrow.matrixWorld))>1e-5)
            throw Error('Detached string on '+rig.outfit.weapon);
        }
      }
      const oldMage = ref.glb('mage'), oldRanger = ref.glb('ranger');
      scene.add(oldMage.root,oldRanger.root);
      function triangles(mesh) {
        const g = mesh.geometry, index = g.index, positions = g.attributes.position, vertices = [];
        for (let i = 0; i < positions.count; i++) {
          const v = new T.Vector3().fromBufferAttribute(positions, i);
          if (mesh.isSkinnedMesh) mesh.boneTransform(i, v);
          vertices.push(v.applyMatrix4(mesh.matrixWorld));
        }
        const output = [];
        for (let i = 0; i < (index ? index.count : positions.count); i += 3) {
          const points = [0, 1, 2].map(k => vertices[index ? index.getX(i + k) : i + k]);
          output.push({ triangle: new T.Triangle(...points), box: new T.Box3().setFromPoints(points) });
        }
        return output;
      }
      function crosses(a, b) {
        if (!a.box.intersectsBox(b.box)) return false;
        const t = a.triangle, u = b.triangle;
        for (const [start, end] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
          const direction = end.clone().sub(start), length = direction.length();
          if (length < 1e-8) continue;
          const point = new T.Ray(start, direction.normalize()).intersectTriangle(u.a, u.b, u.c, false, new T.Vector3());
          if (point && point.distanceTo(start) <= length + 1e-6) return true;
        }
        return false;
      }
      const intersects = (a, b) => a.some(x => b.some(y => crosses(x, y) || crosses(y, x)));
      // Rigid parts have exact local vertex bounds. For the skinned reference
      // meshes, compute bounds only after applying the current bone transforms.
      // A posed hat is compared to every staff. Reuse its world-space
      // triangles only until the next pose, including any equipment changes.
      const bounds=new Map(), surfaces=new Map();
      function box(root){
        if(!bounds.has(root))bounds.set(root,new T.Box3().setFromObject(root));
        return bounds.get(root);
      }
      function checkParts(a, b) {
        const common = box(a).clone().intersect(box(b));
        if (common.isEmpty()) return false;
        function collect(root) {
          if(!surfaces.has(root)){
            const out=[];
            root.traverseVisible(o=>{if(o.isMesh)out.push(...triangles(o));});
            surfaces.set(root,out);
          }
          return surfaces.get(root).filter(t=>t.box.intersectsBox(common));
        }
        return intersects(collect(a), collect(b));
      }
      const hat = [], face = [];
      const skin = ranger.rig.head.children.find(o => o.isMesh);
      for (let frame = 0; frame <= 60; frame++) for (const mode of ['attack', 'channel', 'windup', 'idle', 'run', 'runningAttack']) {
        bounds.clear();surfaces.clear();
        const time = frame / 10;
        if(frame%6===0) {
          const i=frame/6, style=k=>styles[(i+k)%styles.length];
          for(const actor of [knight,frostRanger]) actor.rig.wear({armor:style(0),cape:style(1),weapon:style(2),shield:style(3),headwear:'frost'});
        }
        for (const actor of [mage, ranger, knight]) {
          actor.atkT = (mode === 'attack' || mode === 'runningAttack') ? actor.atkDur * (1 - frame / 61) : 0;
          actor.casting = mode === 'channel';
          actor.windK = mode === 'windup' ? frame / 60 : 0;
          actor.moving = mode === 'run' || mode === 'runningAttack';
          actor.walk = time * 8;
          engine.pose(actor.rig, actor, time);
          if(actor===knight)continue;
          engine.pose(actor === mage ? frostMage.rig : frostRanger.rig, actor, time);
          ref.pose(actor === mage ? oldMage : oldRanger, actor, time);
        }
        engine.pose(tower.rig, knight, time);
        for (const rig of otherMages) engine.pose(rig, mage, time);
        scene.updateMatrixWorld(true);
        checkAttachments(tower.rig);
        // Check actual vertices. The corners of a transformed bounding box
        // extend well beyond the curved plate when the knight leans forward.
        towerShield.traverseVisible(mesh=>{
          if(!mesh.isMesh)return;
          const pos=mesh.geometry.attributes.position;
          for(let i=0;i<pos.count;i++){
            if(point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).y<0)
              throw Error('Tower shield below ground '+mode+' '+frame);
          }
        });
        checkAttachments(knight.rig);checkAttachments(frostRanger.rig);
        scene.traverse(o => { if (o.isSkinnedMesh) o.skeleton.update(); });
        for (const hatRig of mageRigs) for (const staffRig of mageRigs) {
          if (checkParts(hatRig.sockets.headwear, staffRig.sockets.mainHand))
            hat.push({ frame, mode, hat:hatRig.outfit.headwear, staff:staffRig.outfit.weapon });
        }
        if (checkParts(skin, frostRanger.rig.foreR)) face.push({ frame, mode, frost:true });
        if (checkParts(skin, ranger.rig.foreR)) face.push({ frame, mode });
        const weapon = [];
        oldMage.handR.traverse(o => { if (o.isMesh) weapon.push(...triangles(o)); });
        if (intersects(triangles(oldMage.root.getObjectByName('Mage_Hat')), weapon)) hat.push({ frame, mode, glb:true });
        if (intersects(triangles(oldRanger.root.getObjectByName('Ranger_Head')), triangles(oldRanger.root.getObjectByName('Ranger_ArmRight')))) face.push({ frame, mode, glb:true });
      }
      engine.dispose();
      return { hat, face };
    });
    assert.deepEqual(result.hat, [], 'staff must clear the deformed hat mesh');
    assert.deepEqual(result.face, [], 'draw arm must clear the deformed face mesh');
    console.log('PASS hero clearance: 9 shield spikes, grip and ground, 11 × 11 hat/staff pairs and reference meshes clear across 61 samples each of attacks, channels, windups, idle, runs and running attacks');
    return 0;
  } finally {
    if (browser) await browser.close();
    await server.stop();
  }
});
