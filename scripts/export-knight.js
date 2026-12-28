'use strict';
// Export the same rigid, joint-parented meshes the game draws. No skin weights,
// external textures or Blender installation are needed for this model.
const fs=require('node:fs');
const path=require('node:path');
const {launch,main}=require('../tests/lib');
const out=path.resolve(process.argv[2]||'dist/starshield.glb');

async function exportRig(){
  const ref=ModelReference;
  const rig=HeroGear.factory({...ref,knightSample:buildKnightSample})('knight','med');
  const gltf={asset:{version:'2.0',generator:'Embercrown knight preview'},scene:0,scenes:[{nodes:[0]}],
    nodes:[],meshes:[],animations:[],bufferViews:[],accessors:[],materials:[{name:'Painted plate',
      pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.89}}]};
  const chunks=[],objects=[],ids=new Map();
  let offset=0;
  function attr(values,size,target){
    const data=new Float32Array(values);
    if(!data.every(Number.isFinite)||data.length%size)throw Error('Bad vertex or pose');
    const view={buffer:0,byteOffset:offset,byteLength:data.byteLength};
    if(target)view.target=target;
    const min=Array(size).fill(Infinity),max=Array(size).fill(-Infinity);
    for(let i=0;i<data.length;i++){
      const k=i%size;
      min[k]=Math.min(min[k],data[i]);max[k]=Math.max(max[k],data[i]);
    }
    offset+=data.byteLength;chunks.push(new Uint8Array(data.buffer));
    return gltf.accessors.push({bufferView:gltf.bufferViews.push(view)-1,componentType:5126,
      count:data.length/size,type:['','SCALAR','VEC2','VEC3','VEC4'][size],min,max})-1;
  }
  function pose(state,time){
    ref.pose(rig,{def:{id:'knight'},style:'melee',seed:0,walk:0,atkT:0,atkDur:.32,...state},time);
  }
  pose({},0);
  rig.root.traverse(o=>{ids.set(o,objects.length);objects.push(o);});
  const trs={translation:'position',rotation:'quaternion',scale:'scale'};
  for(const o of objects){
    const node={name:o.name||'part-'+ids.get(o)};
    for(const [key,prop] of Object.entries(trs))node[key]=o[prop].toArray();
    if(o.children.length)node.children=o.children.map(c=>ids.get(c));
    if(o.isMesh){
      const {position,normal,color}=o.geometry.attributes;
      if(o.geometry.index||!color||position.count%3)throw Error('Expected baked triangle lists');
      // Three r128 uses the palette's display values directly. glTF vertex
      // colours are linear, so convert them once in the portable copy.
      const linear=color.array.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      const attributes={POSITION:attr(position.array,3,34962),NORMAL:attr(normal.array,3,34962),
        COLOR_0:attr(linear,3,34962)};
      node.mesh=gltf.meshes.push({name:node.name,primitives:[{attributes,material:0}]})-1;
    }
    gltf.nodes.push(node);
  }
  function clip(name,duration,frames,sample){
    const times=Array.from({length:frames+1},(_,i)=>duration*i/frames);
    const animation={name,samplers:[],channels:[]},input=attr(times,1);
    const tracks=[];
    for(const o of objects)if(!o.isMesh)for(const prop of ['translation','rotation'])
      tracks.push({o,prop,values:[]});
    for(let i=0;i<=frames;i++){
      sample(i/frames);
      for(const {o,prop,values} of tracks)values.push(...o[trs[prop]].toArray());
    }
    for(const {o,prop,values} of tracks){
      const size=prop==='rotation'?4:3,node=ids.get(o),base=gltf.nodes[node][prop];
      if(values.every((v,i)=>Math.abs(v-base[i%size])<1e-6))continue;
      const sampler=animation.samplers.push({input,output:attr(values,size),interpolation:'LINEAR'})-1;
      animation.channels.push({sampler,target:{node,path:prop}});
    }
    gltf.animations.push(animation);
  }
  const tau=Math.PI*2;
  clip('Idle',tau/2.4,60,t=>pose({},tau*t/2.4));
  clip('Run',.64,32,t=>pose({moving:true,walk:t*tau},0));
  clip('Slash',.32,24,t=>pose({atkT:(1-t)*.32},0));
  gltf.buffers=[{byteLength:offset}];
  const json=new TextEncoder().encode(JSON.stringify(gltf));
  const len=(json.length+3)&~3,buffer=new ArrayBuffer(28+len+offset);
  const data=new DataView(buffer),bytes=new Uint8Array(buffer);
  function write(start,...values){values.forEach((value,i)=>data.setUint32(start+i*4,value,true));}
  write(0,0x46546c67,2,bytes.length,len,0x4e4f534a);
  bytes.fill(32,20,20+len);bytes.set(json,20);
  write(20+len,offset,0x004e4942);
  let cursor=28+len;
  for(const chunk of chunks){bytes.set(chunk,cursor);cursor+=chunk.length;}
  // The bundled minimal loader handles the hierarchy but not animation clips.
  // Read the binary samplers back separately and compare world-space joints.
  const loaded=await GLTFLite.parse(buffer),nodes=[];
  loaded.children[0].traverse(n=>nodes.push(n));
  if(nodes.length!==objects.length)throw Error('Lost nodes');
  const read=i=>{
    const acc=gltf.accessors[i],v=gltf.bufferViews[acc.bufferView];
    return new Float32Array(buffer,28+len+v.byteOffset,v.byteLength/4);
  };
  for(const animation of gltf.animations){
    const times=read(animation.samplers[0].input);
    for(let i=0;i<times.length;i++){
      const t=i/(times.length-1);
      if(animation.name==='Idle')pose({},tau*t/2.4);
      if(animation.name==='Run')pose({moving:true,walk:t*tau},0);
      if(animation.name==='Slash')pose({atkT:(1-t)*.32},0);
      nodes.forEach((n,j)=>{
        for(const [prop,key] of Object.entries(trs))n[key].fromArray(gltf.nodes[j][prop]);
      });
      for(const {sampler,target} of animation.channels){
        const a=animation.samplers[sampler],size=target.path==='rotation'?4:3;
        nodes[target.node][trs[target.path]].fromArray(read(a.output),i*size);
      }
      rig.root.updateMatrixWorld(true);loaded.updateMatrixWorld(true);
      objects.forEach((o,j)=>{
        if(o.matrixWorld.elements.some((v,k)=>Math.abs(v-nodes[j].matrixWorld.elements[k])>1e-5))
          throw Error('Pose mismatch '+animation.name+' '+i+' '+j);
      });
    }
  }
  let result='';
  for(let i=0;i<bytes.length;i+=16384)result+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {binary:btoa(result),nodes:nodes.length,meshes:gltf.meshes.length,clips:gltf.animations.map(a=>a.name)};
}
main(async()=>{
  const browser=await launch();
  try{
    const page=await browser.newPage();
    for(const file of ['vendor/three.min.js','vendor/gltf-lite.js','lab/model-reference.js','models/model-motion.js',
      'models/knight-sample.js','models/model-upgrade.js','models/equipment.js'])
      await page.addScriptTag({path:path.resolve(__dirname,'../public',file)});
    const {binary,...stats}=await page.evaluate(exportRig);
    fs.writeFileSync(out,Buffer.from(binary,'base64'));
    console.log('PASS GLB export and pose replay',out,stats);
  }finally{await browser.close();}
});
