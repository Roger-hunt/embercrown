'use strict';
// Rebuild the fitting-room atlas from the same sockets as the live hero.
// Run with node scripts/render-wardrobe.js using the browser test dependencies.
const fs=require('node:fs');
const path=require('node:path');
const {launch,main}=require('../tests/lib');
const root=path.resolve(__dirname,'../public');
main(async()=>{
  const browser=await launch();
  try {
    const page=await browser.newPage();
    for(const file of ['vendor/three.min.js','lab/model-reference.js','models/knight-sample.js','models/model-upgrade.js','models/equipment.js','models/run-gear.js'])
      await page.addScriptTag({path:path.join(root,file)});
    const data=await page.evaluate(()=>{
      const T=THREE,scene=new T.Scene();
      const styles=[...Object.keys(RunGear.appearances),'eclipse'];
      const cols=HeroGear.heroes.reduce((n,cls)=>n+RunGear.slots(cls).length,0),rows=styles.length;
      const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
      renderer.setSize(cols*128,rows*128);
      const camera=new T.OrthographicCamera(0,cols,0,-rows,.1,30);
      camera.position.z=10;
      const sun=new T.DirectionalLight(0xfff4df,.76);
      sun.position.set(-3,5,4);
      scene.add(sun,new T.HemisphereLight(0xfffaff,0xd5e1ff,.42));
      function place(rig,cls,slot,col,row,yaw=.19){
        const item=new T.Group();
        for(const name of HeroGear.parts(cls)[slot]){
          // A leg and a quiver follow their items but are outside the icon crop.
          if(/^(thigh|boot|back)/.test(name))continue;
          const part=rig.sockets[name].children[0].clone(true);
          if(slot==='armor')part.applyMatrix4(rig.sockets[name].matrixWorld);
          item.add(part);
        }
        if(slot==='weapon'){
          if(cls==="ranger"){item.rotation.y=-1.35;item.scale.z=1.35;}
          else {
            item.rotation.x=-Math.PI/2;
            // Show the broad face of the blade even on the rolled combat grip.
            if(cls==='knight'){
              const axis=item.children[0].children.find(p=>p.isGroup);
              if(axis)axis.rotation.y=0;
            }
          }
          item.rotateOnWorldAxis(new T.Vector3(0,0,1),-.73);
        }else item.rotation.set(.17,slot==='cape'?Math.PI-.22:slot==='headwear'?.49:yaw,0);
        item.updateMatrixWorld(true);
        // Fit visible triangles, ignoring empty sockets and the hidden arrow.
        const box=new T.Box3(),p=new T.Vector3();
        item.traverseVisible(mesh=>{
          if(!mesh.isMesh)return;
          const attr=mesh.geometry.attributes.position;
          for(let i=0;i<attr.count;i++)box.expandByPoint(p.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld));
        });
        const size=box.getSize(p),scale=.92/Math.max(size.x,size.y);
        if(!Number.isFinite(scale))throw Error('Empty slot '+cls+' '+slot);
        item.scale.multiplyScalar(scale);
        item.position.set(col+.5,-row-.5,0).addScaledVector(box.getCenter(p),-scale);
        scene.add(item);
      }
      styles.forEach((style,row)=>{
        let col=0;
        for(const cls of HeroGear.heroes){
          const rig=buildUpgradedModel(cls,'standard',ModelReference,style);
          rig.drawBow?.(0);
          rig.root.updateMatrixWorld(true);
          for(const slot of RunGear.slots(cls))place(rig,cls,slot,col++,row);
        }
      });
      renderer.render(scene,camera);
      const atlas=document.createElement('canvas');
      atlas.width=cols*64;atlas.height=rows*64;
      atlas.getContext('2d').drawImage(renderer.domElement,0,0,atlas.width,atlas.height);
      const output={'wardrobe-refined':atlas.toDataURL('image/webp',.95).split(',')[1]};
      scene.remove(...scene.children.filter(o=>o.isGroup));
      renderer.setSize(256,256);camera.right=1;camera.bottom=-1;camera.updateProjectionMatrix();
      const unique=buildUpgradedModel('knight','standard',ModelReference,'oathbreaker');
      place(unique,'knight','shield',0,0,.34);
      renderer.render(scene,camera);
      output.oathbreaker=renderer.domElement.toDataURL('image/webp',.98).split(',')[1];
      return output;
    });
    for(const [name,bytes] of Object.entries(data))
      fs.writeFileSync(path.join(root,'assets/icons/'+name+'.webp'),Buffer.from(bytes,'base64'));
  } finally {await browser.close();}
});
