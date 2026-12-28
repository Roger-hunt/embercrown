'use strict';
// One static instanced mesh per supporter costume. Local +Z faces the ring.
window.ArenaCrowd=function(T,scene,radius){
  const motion=new T.Vector3(),tint=new T.Color();
  const material=new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    uniforms:{motion:{value:motion},tint:{value:tint}},
    vertexShader:`
      uniform vec3 motion,tint;
      attribute vec4 seat; // individual beat, section, entrance, complexion
      attribute vec2 part; // shoulder side, colour group
      varying vec3 paint;
      void main(){
        float time=motion.x;
        float beat=sin(time*3.4+seat.x);
        float wave=.5+.5*sin(seat.y-time*4.2);
        float cheer=motion.y*(.23+.77*wave*wave);
        vec3 p=position;
        if(part.x!=0.){
          vec2 pivot=vec2(.24*sign(part.x),.61);
          float a=part.x*(.08*beat+cheer*(.91+.28*beat));
          float c=cos(a),s=sin(a);
          p.xy=pivot+mat2(c,s,-s,c)*(p.xy-pivot);
        }
        // Keep the feet planted when idle.
        float hop=max(0.,sin(time*6.4+seat.x+.5*seat.y));
        p.y+=.018*beat*max(0.,p.y)+.35*cheer*hop;
        paint=color*tint;
        if(part.y==1.)paint*=instanceColor;
        if(part.y<-.5)paint*=seat.w;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
        if(motion.z*seat.z>.5)gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      varying vec3 paint;
      void main(){gl_FragColor=vec4(paint,1.);}
    `
  });
  // The seats face inward. Hand-shaded facets need neither texture samples nor
  // a per-spectator skeleton, and the sleeves pivot with their hands and flags.
  function model(kind){
    const positions=[],colors=[],parts=[],rgb=new T.Color();
    const cloth=0xffffff,skin=0xffc594,ink=0x33273a,gold=0xffc65c;
    let arm=0;
    function face(color,shade,a,b,c,d){
      rgb.setHex(color).multiplyScalar(shade);
      for(const point of d?[a,b,c,a,c,d]:[a,b,c]){
        positions.push(...point);colors.push(rgb.r,rgb.g,rgb.b);
        parts.push(arm,color===cloth?1:color===skin?-1:0);
      }
    }
    function block(color,x,y,z,w,h,d,taper=1){
      const ring=(r,v)=>[[x-r,v,z+d],[x+r,v,z+d],[x+r,v,z-d],[x-r,v,z-d]];
      const lo=ring(w,y),hi=ring(w*taper,y+h);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        face(color,[.97,.72,.58,.84][i],lo[i],lo[j],hi[j],hi[i]);
      }
      face(color,1.08,...hi);
    }
    block(ink,0,0,0,.21,.24,.16);
    block(cloth,0,.21,0,.215,.48,.18,1.24);
    face(gold,1,[-.18,.69,.19],[.18,.69,.19],[0,.52,.19]);
    block(skin,0,.67,0,.195,.44,.21,1.19);
    for(const s of [-1,1]){
      const x=.099*s;
      face(ink,1,[x-.026,.82,.213],[x+.026,.82,.213],[x+.026,.91,.213],[x-.026,.91,.213]);
      arm=kind==='flag'&&s===1?.43:s;
      block(cloth,s*.32,.51,0,.10,.15,.12);
      block(skin,s*.43,.58,.04,.087,.17,.095);
      arm=0;
    }
    if(kind==='knight'){
      block(0x7d90ac,0,.96,0,.274,.23,.253,.69);
      block(0xf1b852,0,.94,0,.28,.065,.26);
      block(0xd84b40,0,1.19,-.06,.057,.16,.15,.8);
      face(0xbfcde0,1,[-.035,.96,.26],[.035,.96,.26],[0,.83,.26]);
    }else if(kind==='elf'){
      block(0xffd887,0,.97,0,.26,.22,.24,.6);
      for(const s of [-1,1]){
        face(skin,.87,[s*.19,.80,0],[s*.45,1.03,0],[s*.2,.95,.13]);
        face(0xffe7ab,1,[s*.25,1.02,.246],[s*.17,.72,.22],[s*.145,1.02,.246]);
      }
      face(0xffe7ab,1,[-.18,.98,.247],[.12,.98,.247],[-.06,.89,.247]);
    }else if(kind==='mage'){
      block(0x3c2d53,0,.95,0,.36,.063,.335);
      block(cloth,0,1.01,0,.274,.24,.215,.42);
      face(cloth,.88,[-.118,1.245,.21],[.118,1.245,.21],[.235,1.43,0]);
      face(gold,1,[-.06,1.07,.222],[0,1.15,.222],[.06,1.07,.222],[0,.99,.222]);
    }else{
      block(0x793f2b,0,.97,0,.255,.185,.24,.72);
      face(ink,.92,[-.21,.98,.245],[.02,.98,.245],[-.18,.905,.245]);
      face(0x793f2b,1,[.03,.99,.243],[.25,.99,.243],[.20,.84,.243]);
      arm=.43;
      block(0x75432b,.43,.51,.04,.022,1.015,.022);
      face(cloth,1,[.447,1.51,.04],[1.02,1.31,.04],[.447,1.12,.04]);
      face(gold,1,[.454,1.51,.046],[.542,1.474,.046],[.542,1.154,.046],[.454,1.12,.046]);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geo.setAttribute('part',new T.Float32BufferAttribute(parts,2));
    return geo;
  }
  // Sample groups of seats deterministically. Changing quality only adjusts
  // instance counts and never consumes the combat random stream.
  const kinds=['knight','elf','mage','flag'],sections=kinds.map(()=>[]);
  const shirts=[0xd44b3d,0x4974b8,0xe69f37,0x339575,0x83539c,0xb95333,0xffdda0,0x287690];
  let seed=37;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(let row=0;row<3;row++){
    const r=radius+2.8+row*2.6,n=Math.floor(2*Math.PI*r/1.42);
    for(let i=0;i<n;){
      const count=2+Math.floor(random()*4),shirt=Math.floor(random()*shirts.length);
      for(let j=0;j<count&&i<n;j++,i++){
        const a=(i+.3+random()*.35)/n*Math.PI*2;
        const kind=random()<.13?3:Math.floor(random()*3);
        sections[kind].push({x:Math.sin(a)*r,y:2+1.6*row,z:Math.cos(a)*r,a,
          size:.85+.27*random(),phase:random()*6.28,skin:.69+.37*random(),
          shirt:shirts[(shirt+(random()<.45?0:1+Math.floor(random()*7)))%8],
          rank:random()+row*.11});
      }
      i+=1+Math.floor(random()*(3+row));
    }
  }
  const dummy=new T.Object3D(),color=new T.Color();
  const fans=sections.map((seats,k)=>{
    seats.sort((a,b)=>a.rank-b.rank);
    const geo=model(kinds[k]),data=new Float32Array(4*seats.length);
    const mesh=new T.InstancedMesh(geo,material,seats.length);
    mesh.name='crowd-'+kinds[k];mesh.frustumCulled=false;
    mesh.castShadow=false;mesh.receiveShadow=false;
    seats.forEach(({x,y,z,a,size,phase,skin,shirt},i)=>{
      dummy.position.set(x,y,z);dummy.rotation.y=a+Math.PI;dummy.scale.setScalar(size);dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,color.setHex(shirt));
      data.set([phase,a*3,z>0&&Math.abs(x)<3?1:0,skin],4*i);
    });
    geo.setAttribute('seat',new T.InstancedBufferAttribute(data,4));
    scene.add(mesh);
    return mesh;
  });
  return {
    sync(visible,quality){
      for(const mesh of fans){
        mesh.count=Math.round(mesh.instanceMatrix.count*(quality==='low'?.52:quality==='med'?.84:1));
        mesh.visible=visible;
      }
    },
    update(time,excitement,login){motion.set(time,excitement,login?1:0);},
    light(key,fill){tint.setHex(key).lerp(color.setHex(fill),.55);}
  };
};
