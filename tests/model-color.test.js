'use strict';
const assert=require('assert/strict');
const {startServer,launch,main}=require('./lib');
main(async()=>{
  const srv=await startServer(3993);let browser;
  try{
    browser=await launch();const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(srv.url+'lab/models.html');
    const result=await page.evaluate(async()=>{
      const T=THREE,renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setSize(16,16);
      const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,10);camera.position.z=2;
      const geo=new T.PlaneGeometry(2,2),native=[90,47,150],texture=new T.DataTexture(new Uint8Array([...native,255]),1,1,T.RGBAFormat);
      texture.needsUpdate=true;const material=new T.MeshBasicMaterial({map:texture});material.userData.gltfLinearColor=true;
      const mesh=new T.Mesh(geo,material);scene.add(mesh);GLTFLite.prepareMaterials(scene);
      const gl=renderer.getContext(),pixel=()=>{renderer.render(scene,camera);const p=new Uint8Array(4);gl.readPixels(8,8,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);return [...p].slice(0,3);};
      const samples=[];
      for(const [output,tone,exposure] of [[T.LinearEncoding,T.NoToneMapping,1],[T.sRGBEncoding,T.NoToneMapping,1],[T.sRGBEncoding,T.ACESFilmicToneMapping,2.5]]){
        renderer.outputEncoding=output;renderer.toneMapping=tone;renderer.toneMappingExposure=exposure;samples.push(pixel());
      }
      const legacy=new T.MeshBasicMaterial({color:0x357a46}),before=legacy.color.toArray();mesh.material=legacy;
      GLTFLite.prepareMaterials(scene);const converted=mesh.material,linear=converted.color.toArray();GLTFLite.prepareMaterials(scene);
      const idempotent=converted===mesh.material&&linear.every((v,i)=>v===mesh.material.color.toArray()[i]);
      const legacyPixel=pixel(),sharedUntouched=before.every((v,i)=>v===legacy.color.toArray()[i])&&legacy!==mesh.material;
      // Material.clone does not retain onBeforeCompile; preparation must restore it without decoding twice.
      mesh.material=converted.clone();GLTFLite.prepareMaterials(scene);const clonePixel=pixel();
      const assets=[];
      for(const file of ['Knight','Ranger','Mage','UM_Orc','staff']){
        const root=await GLTFLite.load('/assets/models/'+file+'.glb');let meshes=0,mapped=0,prepared=true,skinning=true;
        root.traverse(o=>{if(!o.isMesh)return;meshes++;const m=o.material;prepared&&=m.userData.gltfColorPrepared===true&&m.toneMapped===false;if(m.map){mapped++;prepared&&=m.map.encoding===T.sRGBEncoding;}if(o.isSkinnedMesh)skinning&&=m.skinning===true;});assets.push({file,meshes,mapped,prepared,skinning});
      }
      renderer.dispose();geo.dispose();texture.dispose();return {native,samples,legacyPixel,clonePixel,idempotent,sharedUntouched,assets};
    });
    const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<=2);
    assert(result.samples.every(p=>near(p,result.native)),'native albedo must match in legacy-linear, sRGB and filmic renderers: '+JSON.stringify(result));
    assert(near(result.legacyPixel,[53,122,70]));assert(near(result.clonePixel,[53,122,70]));
    assert(result.idempotent);assert(result.sharedUntouched,'model preparation must not recolor shared arena materials');
    assert(result.assets.every(a=>a.meshes>0&&a.mapped>0&&a.prepared&&a.skinning));assert.deepEqual(errors,[]);
    console.log('PASS model color: native albedo pixels agree across 3 renderer modes; no double conversion, shared-material mutation or lost skinning; 5 actual GLB assets prepared');
    return 0;
  }finally{if(browser)await browser.close();await srv.stop();}
});
