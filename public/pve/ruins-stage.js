'use strict';
// Static stonework is batched per room. Reuse the same simple meshes for each frame's telegraphs.
window.MoonStage = function (host,companion,makeModel) {
  const {T,scene,P,Gp,bake,pillars,occluders,addOccluder,arena,camera,ctl,$}=host;
  const refined=window.emberRefined;
  const pi=Math.PI, tau=2*pi, gold=0xe9be6e, ivory=0xd5e5ec, jade=0x159a95;
  const mint=0x60ffde, red=0xff6458, violet=0xd592ff, ink=0x272345;
  const bg=scene.background, fog=scene.fog, materials=new Map();
  const map=$('ruinsMap').getContext('2d');
  const terrain=document.createElement('canvas');
  terrain.width=terrain.height=220;
  const view=new T.Vector3();
  let current,skyline,detail,overpass,tree,exhibit,rope;
  let questMarker;
  let farewell,root,flag,keeper,gift,water,foliage,oldPillars,oldOcc,hidden,leaves,clapper,portal,portalCore,portalRim,portalHalo,portalOrbits=[],portalSkulls=[],portalTier=0;
  const perimeter=[], crystals=[], actors=[];
  const owned=[], pools=new Map();
  const sheetMatrices=[], particle=new T.Object3D();
  let drifting, sheetMask=0;
  // Reuse the geometry and material caches. Only the instance buffers belong to the room.
  function instances(kind,args,material,count){
    const mesh=new T.InstancedMesh(host.geo(kind,...args),material,count);
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  const portalColors=[0x6df1c6,0x68c9ff,0xb68aff,0xff6570];
  const skullAngles=[-14,14,-43,43,-72,72];
  function setPortalTier(tier=0){
    portalTier=Math.max(0,Math.min(3,tier|0));
    if(!portalCore)return;
    const color=portalColors[portalTier];portalRim.material=bright(color,.95);portalHalo.material=bright(color,.5);
    for(const [i,orbit] of portalOrbits.entries())for(const mesh of orbit.children)mesh.material=bright(i%2?0xbfeaff:color,.76);
    // Normal has no skulls. Add pairs only when a higher tier is displayed.
    while(portalSkulls.length<portalTier*2){
      const a=skullAngles[portalSkulls.length]*pi/180;
      const skull=makeSkull(portal,Math.sin(a)*1.48,Math.cos(a)*1.48,.11,(a-pi/2)*-.3);
      skull.traverse(portalMesh);
      portalSkulls.push(skull);
    }
    portalSkulls.forEach((skull,i)=>{skull.visible=i<portalTier*2;});
  }
  function portalMesh(o){
    if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.renderOrder=4;}
  }
  function makeSkull(parent,x,y,z,lean){
    const skull=Gp(parent,x,y,z);skull.rotation.z=lean;
    const bone=0xe9e1cf,shade=0x10172b;
    P(skull,'ico',[.19,0],bone,0,.015,0).scale.set(.88,1,.58);
    P(skull,'box',[.22,.105,.12],bone,0,-.145,.025);
    for(const side of [-1,1]){
      P(skull,'ico',[.052,1],shade,side*.068,.025,.148);
      P(skull,'cone',[.045,.19,5],bone,side*.22,-.005,0,0,0,-side*.68);
      P(skull,'box',[.035,.055,.026],0x293148,side*.045,-.15,.09);
    }
    P(skull,'cone',[.04,.09,3],shade,0,-.055,.15,Math.PI/2);
    return skull;
  }
  function makePortal(radius,tier=0){
    portal=Gp(root,0,2.35,-radius-1.12);
    const color=portalColors[Math.max(0,Math.min(3,tier|0))];
    portalCore=P(portal,'circle',[1.15,40],bright(0x09172a,.84));portalCore.position.z=0;
    portalRim=P(portal,'torus',[1.18,.075,8,40],bright(color,.95));portalRim.position.z=.055;
    portalHalo=P(portal,'torus',[1.34,.026,6,40],bright(color,.5));portalHalo.position.z=-.035;portalHalo.rotation.x=.17;
    portalOrbits=[];
    for(const [rad,from,to,offset] of [[.78,0,Math.PI*1.42,.09],[.49,Math.PI*.15,Math.PI*1.28,.13]]){
      const orbit=Gp(portal);orbit.position.z=offset;
      const arc=P(orbit,'ring',[rad,rad+.075,40,from,to],bright(color,.78));arc.renderOrder=5;portalOrbits.push(orbit);
    }
    const motes=Gp(portal);motes.position.z=.16;portalOrbits.push(motes);
    for(let i=0;i<8;i++){
      const a=i*tau/8,m=P(motes,'oct',[.065],bright(i%2?0xe6d7ff:color,.95),Math.cos(a)*.92,Math.sin(a)*.92,0);
      m.scale.set(.72,1.35,.7);
    }
    portal.traverse(portalMesh);
    portalRim.renderOrder=5;setPortalTier(tier);
  }
  function animatePortal(time){
    if(!portal)return;
    portalCore.material.opacity=.8+.06*Math.sin(time*2);
    portalOrbits[0].rotation.z=time*(portalTier%2?-.72:.72);
    portalOrbits[1].rotation.z=-time*1.12;portalOrbits[2].rotation.z=time*.2;
    portalRim.scale.setScalar(.96+.05*Math.sin(time*3.4));
  }
  function bright(color,opacity=1){
    const key=color+'/'+opacity;
    if(!materials.has(key)) materials.set(key,new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity,depthWrite:false}));
    return materials.get(key);
  }
  function batch(g){
    const m=bake(g,{recursive:true,receiveShadow:true});
    if(m) owned.push(m.geometry);
    return m;
  }
  function clear(){
    if(!root)return;
    $('ruinsHUD').classList.remove('overhead');
    if(skyline)skyline.geometry.dispose();
    current=skyline=overpass=tree=foliage=detail=exhibit=rope=null;
    perimeter.length=crystals.length=actors.length=0;
    uploads.length=0;batchPending=false;
    water?.dispose();drifting?.dispose();drifting=leaves=null;
    sheetMatrices.length=0;sheetMask=0;
    scene.remove(root); root=null;
    for(const geo of owned.splice(0))geo.dispose();
    for(const o of occluders.splice(0))for(const mat of o.fadeMats||[])mat.dispose();
    pillars.length=0; pools.clear(); questMarker=farewell=flag=keeper=gift=water=clapper=portal=portalCore=portalRim=portalHalo=null;portalOrbits.length=portalSkulls.length=0;
  }
  function leave(){
    uploadQueue.length=flashQueue.length=0;queued=new WeakMap();batchPending=false;
    clear(); if(!hidden)return;
    pillars.push(...oldPillars);occluders.push(...oldOcc);
    for(const [obj,v] of hidden)obj.visible=v;
    hidden=null;host.syncCrowd(false);scene.background=bg;scene.fog=fog;
  }
  function arch(g,x,z,a){
    const door=Gp(g,x,0,z);door.rotation.y=a;
    for(const s of [-1,1]){
      P(door,'cyl',[.36,.55,4,7],ivory,s*2,2,0);
      P(door,'cone',[.55,2.2,6],jade,s*2,5,0);
      for(const y of [.35,3.8,4.15])P(door,'cyl',[.58,.6,.16,8],gold,s*2,y,0);
      P(door,'box',[.4,3.2,.55],ivory,s,5,0,0,0,s*.77);
      P(door,'box',[.13,3.2,.6],gold,s,4.63,0,0,0,s*.77);
    }
    if(refined){
      // Keep the centre clear for the portal, including the skull difficulty marks.
      for(const side of [-1,1]){
        P(door,'oct',[.68],0x253957,side*2,2.42,-.354).scale.set(.43,1.32,.28);
        P(door,'oct',[.431],0x72d8d0,side*2,2.42,-.488).scale.set(.39,1.41,.27);
        P(door,'oct',[.429],gold,side*1.095,5.31,0,0,0,-side*.817).scale.set(.31,1,.51);
      }
      P(door,'oct',[.364],0xb58ae2,0,5.86,-.422).scale.set(.78,1.41,.56);
    }
    P(door,'oct',[.58],gold,0,6,0).scale.y=1.8;
    P(door,'torus',[.84,.08,5,20,pi*1.6],gold,0,4.4,0,0,0,pi*.7);
  }
  // Twelve inset leaves form a compass rose, with a separate broken border of stone tiles.
  function colors(room){
    const palette={well:[0x1d3651,0x325875,0x85c1d2],tower:[0x403762,0x65577b,0xbaa3ba],
      grove:[0x23454e,0x40696a,0x90cdb1],west:[0x38395a,0x515580,0xb99bb4],east:[0x285064,0x42667b,0xa6d9d8]};
    if(refined){
      const stone={well:[0x152944,0x293f60,0x69b6ba],gate:[0x172f50,0x34546e,0x73abae],court:[0x1c3556,0x374e68,0x9ab5c5],
        hall:[0x252e54,0x445074,0xb3a4ce],stairs:[0x192b49,0x354869,0x83acc7]};
      if(stone[room])return stone[room];
    }
    return palette[room]||[0x2e405d,0x435c77,0x82a8bc];
  }
  // Paint only the batched platform. Keep actor colours, spell warnings and
  // the warm dawn sequence independent of the moonlight on the stone.
  function moonlight(mesh,R,room){
    const {position:p,color:c}=mesh.geometry.attributes;
    const smooth=T.MathUtils.smoothstep;
    const violet=room==='well'||room==='tower';
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      if(y>.1||y<-.1)continue;
      const x=p.getX(i),z=p.getZ(i),r=Math.hypot(x,z);
      if(r>R+.4)continue;
      const edge=smooth(r,.45*R,R-1);
      const beam=1-smooth(Math.abs(x+.55*z+1),.8,8);
      let shade=1-.32*edge;
      for(const col of pillars)shade*=.58+.42*smooth(Math.hypot(x-col.x,z-col.z),.8,3.5);
      const light=shade*(.86+.25*beam);
      c.setXYZ(i,c.getX(i)*light*(violet?1.12:.91),
                 c.getY(i)*light*(violet?1:1.14),
                 c.getZ(i)*light*1.32);
    }
  }
  function starDial(g,R,base,trim){
    for(let i=0;i<8;i++){
      const p=Gp(g);p.rotation.y=i*pi/4;
      for(const s of [-1,1]){
        // An open lancet running from the inner seal to the rim.
        for(const [x,z,u,v] of [[0,.92,.91,4.2],[.91,4.2,0,7.4],[0,5.7,.38,6.66],[.38,6.66,0,7.4],[0,7.4,0,12.4]]){
          if(s<0&&!x&&!u)continue;
          P(p,'box',[.053,.005,Math.hypot(u-x,v-z)],trim,s*(u+x)/2,.025,(z+v)/2,0,s*Math.atan2(u-x,v-z));
        }
        P(p,'ring',[3.14,3.19,22,s>0?0:pi-1.37,1.37],0x7592ac,-s*3.14,.032,10.2,-pi/2);
        P(p,'box',[.09,.005,1.72],trim,.48*s,.028,R-1.95,0,s*.61);
      }
      P(p,'oct',[1],gold,0,.04,6.64).scale.set(.17,.006,.43);
      P(p,'oct',[1],trim,0,.04,10.26).scale.set(.31,.006,.73);
      P(p,'oct',[1],base,0,.049,10.26).scale.set(.15,.004,.41);
      P(p,'oct',[1],gold,0,.042,12.88).scale.set(.16,.008,.56);
      P(p,'ring',[1.51,1.552,32],0x7592ac,3.18,.023,7.67,-pi/2);
    }
    for(const r of [.95,1.22,3.38,3.58,6,10.17,R-1.21,R-.7])
      P(g,'ring',[r-.057,r,72],r<1||r>R-1?gold:trim,0,.056,0,-pi/2);
  }
  function mosaic(g,R,room){
    const [base,slate,trim]=colors(room);
    P(g,'cyl',[R+.3,R-.5,1.4,64],base,0,-.7,0);
    P(g,'cyl',[R+.32,R+.29,.09,64],trim,0,-.16,0);
    P(g,'cyl',[R-.15,R-.4,.13,64],gold,0,-1.05,0);
    for(let j=0;j<4;j++)for(let i=0;i<32;i++){
      const a=(i+j*.5)*tau/32,lo=2.58+j*(R-3.6)/4;
      P(g,'ring',[lo,lo+(R-3.6)/4-.052,3,a,.192],(i*17+j*13)%5?slate:base,0,.009,0,-pi/2);
    }
    if(refined&&room==='well')return starDial(g,R,base,trim);
    for(let i=0;i<12;i++){
      const a=i*tau/12,petal=Gp(g);petal.rotation.y=a;
      const len=i%2?3.4:5.7;
      P(petal,'oct',[1],trim,0,.022,len*.55).scale.set(.56,.008,len*.45);
      P(petal,'oct',[1],base,0,.033,len*.55).scale.set(.45,.006,len*.4);
      P(petal,'oct',[1],i%2?jade:gold,0,.043,len*.71).scale.set(.13,.005,.42);
      for(const side of [-1,1]){
        P(petal,'ring',[2.55,2.61,16,side===1?0:pi-.89,.89],trim,side*-2.55,.035,6.2,-pi/2);
        P(petal,'box',[.055,.014,2.5],trim,side*.36,.024,R-2.65,0,side*.3);
      }
      if(refined && i%2===0){
        // Quiet, broken runes outside the fight. Never use the warning palette.
        const accent=room==='well'||room==='tower'||room==='west'?0xb194d3:0x64b6b1;
        for(const side of [-1,1]){
          P(petal,'box',[.081,.01,1.085],trim,side*.388,.044,R-1.78,0,side*.772);
          P(petal,'oct',[.193],accent,side*.832,.035,R-1.48).scale.set(.72,.032,1.72);
        }
        P(petal,'oct',[.269],gold,0,.037,R-2.58).scale.set(.763,.031,1.58);
        P(petal,'oct',[.187],base,0,.048,R-2.58).scale.set(.71,.028,1.64);
      }
      P(petal,'oct',[.55],trim,0,.025,R-4).scale.set(.6,.02,1.6);
    }
    for(const radius of [.95,1.08,2.3,2.6,6,6.12,R-1,R-.6,R])P(g,'ring',[radius-.056,radius,64],radius>R-1||radius<1?gold:trim,0,.05,0,-pi/2);
  }
  function atBridge(a,half){
    return current?.layout.links.some(o=>Math.cos(a-o.a)>Math.cos(half));
  }
  function outskirts(g,R,room){
    const grove=room==='grove',cold=room==='well'||room==='tower'||(refined&&room==='west');
    // Recessed garden beds and faceted hanging lanterns face inward.
    for(let i=0;i<24;i++){
      if(refined&&room==='well'&&Math.cos(i*tau/24)<-.67)continue;
      if(i%6===0||atBridge(i*tau/24,.29))continue;
      const a=i*tau/24,x=Math.sin(a)*(R+1),z=Math.cos(a)*(R+1);
      const bed=Gp(root,x,0,z);bed.rotation.y=a;
      // Keep the stone top at .33, inside the gold cap (.29–.43).
      // Coplanar tops flicker as the ending camera approaches the flag.
      P(bed,'box',[3.9,1,1.6],0x344265,0,-.17,0);
      P(bed,'box',[3.94,.14,1.68],gold,0,.36,0);
      for(let j=0;j<7;j++){
        const h=.5+Math.abs(Math.sin(j*17+i))*(grove?2:1);
        P(bed,'ico',[.56,0],j%2?(cold?0x695e9e:0x217879):0x173e55,(j-3)*.57,.5,Math.cos(j)*.38).scale.set(1,h,1);
        if(refined && j%3===1){
          const x=(j-3)*.57;
          P(bed,'oct',[.363],cold?0x76589c:0x137873,x,.774+h*.323,.092,0,0,(j-3)*.19).scale.set(.78,1.85,.83);
          P(bed,'oct',[.187],cold?0xb68be3:0x45bfa7,x,.996+h*.383,-.097).scale.set(.641,1.94,.831);
        }
        P(bed,'oct',[.19],j%3?0xe9b579:ivory,(j-3)*.58,.54+h*.5,-.31).scale.y=1.6;
      }
      if(i%2){
        P(bed,'cyl',[.34,.51,2.2,6],0x24395a,0,1,0);
        for(const y of [.53,1.9,2.2])P(bed,'cyl',[.57,.49,.13,6],gold,0,y,0);
        const gem=P(bed,'oct',[.36],bright(cold?0xdcacff:0x80fff5),0,2.99,0);gem.scale.y=1.8;crystals.push(gem);
        for(const k of [-1,1])P(bed,'cone',[.15,1.47,4],gold,k*.5,2.54,0,0,0,-k*.21);
      }
      batch(bed);perimeter.push(bed);
    }
    for(let i=0;i<36;i++){
      const a=i*tau/36,h=4+Math.sin(i*14)*6,d=current?83:36,x=Math.sin(a)*d,z=Math.cos(a)*d;
      if(atBridge(a,.4))continue;
      P(g,'cyl',[1.6,3.1,26+h,7],0x405379,x,h/2-9,z);
      P(g,'cone',[2.45,7,7],0x326883,x,7.4+h,z);
      if(!cold)P(g,'ico',[4,0],i%2?0x5ab1b3:0x799fca,x*.82,h,z*.82).scale.y=.6;
    }
    // Carved branches and split crystalline leaves around the two inner columns.
    for(const o of pillars){
      const b=Gp(root,o.x,0,o.z);
      for(let i=0;i<6;i++){
        const a=i*tau/6,x=Math.cos(a),z=Math.sin(a);
        P(b,'oct',[.23],gold,x*.71,2.2,z*.71).scale.y=4.5;
        P(b,'oct',[.32],i%2?jade:0x60c7be,x*.8,.6,z*.8,.4*x,0,.65*z).scale.y=2.2;
      }
      for(const s of [-1,1]){
        P(b,'cone',[.22,3.4,5],gold,s*.94,4.7,0,0,0,-s*.43);
        for(let j=0;j<4;j++)P(b,'oct',[.22],j%2?ivory:jade,s*(1+j*.24),5+j*.19,0,0,0,-s*1.14).scale.y=2.4;
      }
      batch(b);addOccluder(b);
    }
  }
  function bridge(g,start,end){
    const dx=end.x-start.x,dz=end.z-start.z,dy=end.y-start.y;
    const span=Math.hypot(dx,dz)-start.radius-end.radius;
    const axis=Gp(g,start.x,start.y,start.z);
    axis.rotation.y=Math.atan2(dx,dz);
    const deck=Gp(axis,0,0,start.radius);
    deck.rotation.x=-Math.atan2(dy,span);
    const length=Math.hypot(span,dy);
    P(deck,'box',[4.3,.72,length+.3],0x546388,0,-.4,length/2);
    P(deck,'box',[3.8,.12,length],refined?0x667fa1:ivory,0,-.08,length/2);
    const steps=end.id==='well'?14:detail==='low'?0:8;
    if(refined&&!steps){
      for(const u of [.25,.5,.75]){
        P(deck,'oct',[.54],0xb0d2d9,0,.005,length*u).scale.set(.64,.018,1.52);
        P(deck,'oct',[.32],0x325679,0,.021,length*u).scale.set(.56,.015,1.62);
      }
    }
    for(let i=0;i<steps;i++){
      const tread=P(deck,'box',[3.75,.22,length/steps],i%2?0x91b0c1:ivory,0,.015,length*(i+.5)/steps);
      tread.rotation.x=-deck.rotation.x;
    }
    for(const side of [-1,1]){
      P(deck,'box',[.24,.42,length],gold,side*2,.08,length/2);
      P(deck,'box',[.12,.06,length],mint,side*1.56,.15,length/2);
      for(const u of [.23,.77]){
        P(deck,'cyl',[.32,.64,4,5],jade,side*2,-1,length*u);
        P(deck,'oct',[.36],gold,side*2,1.32,length*u).scale.y=1.65;
      }
    }
  }
  // A pair of distant ruins above the void, outside the navigable platforms.
  // They share the skyline draw and fog and never cast into the play area.
  function wellHorizon(g){
    for(const s of [-1,1]){
      const rock=Gp(g,s*18,3.3,-38);
      P(rock,'cyl',[4.63,.26,5.4,8],0x263658,0,-2.8);
      P(rock,'cyl',[4.72,4.68,.23,12],0xb69161);
      P(rock,'cyl',[4.56,4.59,.21,12],0x53648a,0,.19);
      if(s<0){
        for(const x of [-1.87,1.87]){
          P(rock,'cyl',[.24,.42,3.46,6],0xaaa6b5,x,1.91);
          P(rock,'cyl',[.49,.45,.24,6],0xad8549,x,3.54);
        }
        P(rock,'cone',[3.57,2.14,4],0x217873,0,4.74,0,0,pi/4);
        P(rock,'oct',[.32],gold,0,5.98).scale.y=1.67;
        P(rock,'cyl',[.47,1.09,1.68,8],0xa47845,0,2.7);
        P(rock,'oct',[.26],gold,0,1.82);
      }else{
        for(const x of [-2.54,2.54]){
          P(rock,'cyl',[.16,.41,2.5,5],0x727897,x,1.51);
          P(rock,'ico',[1.54,0],0x3a9189,x,2.91).scale.y=.67;
        }
        for(const x of [-1.15,0,1.15]){
          const h=x?1.85:3.21;
          P(rock,'box',[.94,h,.63],0x60658a,x,.3+h/2);
          P(rock,'oct',[.29],0x92cfc9,x,h-.22,.34).scale.set(.61,1.53,.28);
        }
      }
    }
    for(let i=0;i<112;i++){
      const x=Math.sin(i*109.3)*29,y=1+16*((i*73)%113)/113;
      P(g,'oct',[i%11?.045:.102],i%4?0x87aadd:0xffefca,x,y,-42-Math.cos(i)*3).scale.y=i%11?1:1.8;
    }
  }
  // Distant platforms have no collision, actors, animation or shadow pass.
  // Bake them and all visible spans into one mesh, including on a quality change.
  function buildSkyline(){
    if(skyline){root.remove(skyline);skyline.geometry.dispose();}
    detail=host.quality;
    const g=Gp(),{sites}=current.layout;
    if(refined&&current.room==='well')wellHorizon(g);
    const visible=Object.values(sites).filter(o=>!o.d||o.linked||o.d<=(detail==='high'?90:detail==='med'?60:0));
    for(const o of visible){
      if(o.from&&visible.includes(sites[o.from]))bridge(g,sites[o.from],o);
      if(!o.d)continue;
      const land=Gp(g,o.x,o.y,o.z),R=o.radius;
      const [base,slate,trim]=colors(o.id),sides=detail==='low'?12:24;
      P(land,'cyl',[R,1,16,sides],base,0,-9.2,0);
      P(land,'cyl',[R,R,1.4,sides],slate,0,-.7,0);
      P(land,'ring',[R-.65,R,sides],gold,0,.04,0,-pi/2);
      P(land,'ring',[5.2,5.6,sides],trim,0,.04,0,-pi/2);
      const count=detail==='low'?4:detail==='med'?8:12;
      for(let i=0;i<count;i++){
        const a=(i+.5)*tau/count,x=Math.sin(a)*(R-1),z=Math.cos(a)*(R-1);
        const h=3+(i%3)*1.4;
        P(land,'cyl',[.65,1.2,h+4,5],ivory,x,h/2-2,z);
        P(land,'cone',[.88,2.8,5],jade,x,h+1.4,z);
        if(detail==='high')P(land,'oct',[.4],gold,x,h+2.9,z);
      }
      if(o.id==='tower'||o.id==='hall'){
        const h=o.id==='tower'?12:7;
        for(const s of [-1,1])P(land,'cyl',[.75,1.25,h,6],ivory,s*3.2,h/2,0);
        P(land,'cone',[5,5,8],jade,0,h+2.5,0);
        P(land,'cyl',[1.1,2.5,3.6,8],gold,0,h-2,0);
        P(land,'oct',[.72],gold,0,h-4,0);
      }else if(o.id==='well'){
        P(land,'torus',[4,.45,6,18],gold,0,10,0,pi/2);
        P(land,'cone',[3.5,8,8],mint,0,6,0,pi);
      }else if(o.id==='grove'){
        P(land,'cyl',[1,3,12,6],0x958ca3,0,5,0);
        for(let i=-1;i<=1;i++)P(land,'ico',[5,0],i?0x70d4ca:ivory,i*4,11-Math.abs(i)*2,0).scale.y=.65;
      }else if(o.id==='stairs'){
        for(let i=0;i<6;i++)P(land,'box',[6,.85,2],ivory,0,.8*i,5-i*2);
      }else{
        for(const s of [-1,1]){
          P(land,'cyl',[.15,.25,9,5],gold,s*4,4,0);
          P(land,'box',[2.4,4,.15],o.id==='west'?0xb698ee:o.id==='east'?0x66dfea:jade,s*4+1.2,6.5,0);
        }
      }
    }
    skyline=bake(g,{recursive:true,castShadow:false});
    skyline.name='ruins-vista';root.add(skyline);
  }
  function waterView(overhead){
    water.visible=!overhead;
    if(overhead)return;
    // Cull each column just like the spires, but upload only on a change of arc.
    let mask=0;
    for(let i=0;i<sheetMatrices.length;i++){
      const pos=sheetMatrices[i].elements;
      if(pos[12]*camera.position.x+pos[14]*camera.position.z<120)mask|=1<<i;
    }
    if(mask===sheetMask)return;
    sheetMask=mask;water.count=0;
    for(let i=0;i<sheetMatrices.length;i++)if(mask&(1<<i))water.setMatrixAt(water.count++,sheetMatrices[i]);
    water.instanceMatrix.needsUpdate=true;
  }
  function backdrop(){
    if(current){
      if(detail!==host.quality)buildSkyline();
      // Three.js fog uses depth along the view axis. Keep even the farthest
      // point on the playable floor clear throughout the entire zoom.
      camera.getWorldDirection(view);
      scene.fog.near=Math.max(8,current.radius*Math.hypot(view.x,view.z)-camera.position.dot(view)+1);
      scene.fog.far=scene.fog.near+(detail==='high'?78:detail==='low'?48:62);
      const overhead=camera.position.y>=18;
      $('ruinsHUD').classList.toggle('overhead',overhead);
      if(overpass)overpass.visible=!overhead;
      if(portal)portal.visible=current.room!=='gate'||camera.position.z>-current.radius;
      if(tree)tree.visible=camera.position.z>-current.radius-2&&!overhead;
      if(water)waterView(overhead);
    }
    // Outer spires between the camera and the player are cut away, including in overhead view.
    for(const o of perimeter)o.visible=!!farewell||o.position.x*camera.position.x+o.position.z*camera.position.z<120;
    for(const [i,c] of crystals.entries()){
      c.position.y=3+Math.sin(host.game.time*2+i)*.16;c.rotation.y=host.game.time;
    }
    animatePortal(host.game.time);
  }
  function preview(classes,dawn,tier=0){
    if(!actors.length)build({room:'gate',radius:14,stones:[],done:{}});
    setPortalTier(tier);
    portraitBoss(null);
    if(keeper){keeper.root.visible=false;rope.visible=false;}
    for(const rig of actors)root.remove(rig.root);actors.length=0;
    for(const [i,key] of classes.entries()){
      const rig=i?companion(key):host.makeSoloRig(key,false);actors.push(rig);root.add(rig.root);
      if(i===0){const outfit=GearStash.outfit(key,GearStash.fresh(key),rig.outfit);if(dawn)outfit.cape='dawn';rig.wear(outfit);}
      rig.root.position.set([0,-1.65,1.65][i],0,i?-.76:.49);rig.root.rotation.y=[0,.24,-.24][i];
    }
  }
  function portraitBoss(kind){
    if(!root)return;
    if(exhibit)root.remove(exhibit.rig.root);
    exhibit=null;
    for(const rig of actors)rig.root.visible=!kind;
    if(!kind)return;
    const rig=makeModel(kind);
    root.add(rig.root);rig.root.scale.setScalar(kind==='seraya'?1.3:1.17);
    if(kind==='captain')rig.root.position.x=-.32;
    exhibit={rig,style:kind==='captain'?'melee':'cast',phase:2,seed:1,atkT:0,atkDur:.32};
  }
  function portrait(){
    if(!actors.length)return false;
    if(exhibit){
      const {rig}=exhibit,dist=5.6*Math.max(1,1.64/camera.aspect);
      rig.root.rotation.y=-.25+.16*Math.sin(host.game.time*.8);
      host.poseHumanoid(rig,exhibit);
      const x=-camera.aspect*dist*Math.tan(camera.fov*pi/360)*.48;
      const height=rig.modelKey==='captain'?1.4:1.72;
      camera.position.set(x,height+.12,dist);camera.lookAt(x,height,0);backdrop();return true;
    }
    actors.forEach((rig,i)=>host.poseHumanoid(rig,{seed:i,style:host.CLASSES[rig.modelKey]?.style||'cast'}));
    const shift=camera.aspect*.156;
    camera.position.set(-shift*7,1.8,6.5);camera.lookAt(-shift*7,1.24,0);backdrop();return true;
  }
  // Two batched meshes. Branches share endpoints and taper into separate
  // crowns, leaving the space under the suspended bowl clear for Seraya.
  function wellTrees(R){
    tree=Gp(root,0,0,-R-1.8);
    foliage=Gp(root);
    const up=new T.Vector3(0,1,0);
    for(const s of [-1,1]){
      function limb(a,b,r,t,col){
        const d=new T.Vector3(s*(b[0]-a[0]),b[1]-a[1],b[2]-a[2]);
        const stem=P(tree,'cyl',[t,r,d.length()+.09,6],col,s*(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
        stem.quaternion.setFromUnitVectors(up,d.normalize());
      }
      const foot=[3.12,-.36,0],knee=[2.91,1.5,.15],fork=[3.24,3.17,0],bough=[3.05,4.56,-.16];
      for(const i of [-1,0,1])limb([3.07,.68,0],[3.18+i*1.33,-.27,i===0?1.55:.7],.51,.06,0xb3c2de);
      limb(foot,knee,.75,.41,0xabbcd6);limb(knee,fork,.43,.36,0xc5d8e7);limb(fork,bough,.39,.3,ivory);
      for(const [a,b,c] of [
        [fork,[4.69,3.94,.11],[5.22,5.12,.31]],[bough,[3.96,5.49,-.16],[4.05,6.48,-.36]],
        [bough,[2.32,5.59,-.22],[2.63,6.86,-.31]],[fork,[2.08,4.33,.02],[1.54,5.21,.1]],
        [[4.69,3.94,.11],[5.86,4.21,-.14],[6.25,4.92,-.2]]
      ]){
        limb(a,b,.28,.154,0xd7dced);limb(b,c,.176,.062,gold);
      }
      for(const [x,y,z,r,col] of [[2.71,7.07,-.5,1.54,0x61cbc1],[4.17,6.52,-.43,1.26,0x419b9b],
        [3.61,6.39,.55,1.02,0xa3f1d1],[2.03,6.59,.5,.76,0x7cdec9],[5.22,5.32,.18,1.06,0x58c7ac],
        [6.35,5.03,-.22,.83,0x469c9d],[5.86,4.92,.6,.56,0x87dec8]]){
        P(foliage,'ico',[r,0],col,s*x,y,z,0,x,s*.24).scale.set(1.17,.82,1);
      }
      for(let i=0;i<3;i++)P(tree,'oct',[.099],0x66f6d6,s*(2.95+i*.056),1.63+i*.34,.57).scale.y=2;
      for(const [x,y] of [[.93,4.12],[1.51,3.67],[1.24,3.11]])
        P(tree,'oct',[.119],0xe496fe,s*x,y,0).scale.y=1.98;
    }
    P(tree,'cone',[1.06,1.42,8],0x59eff1,0,4.86,0,pi);
    for(const x of [-.53,0,.53])
      P(tree,'oct',[.113],0xbafff6,x,5.03+Math.abs(x)*.34,.7-Math.abs(x)*.22).scale.set(.59,2.2,.63);
    P(tree,'cyl',[1.51,1.12,.26,12],gold,0,5.58,0);
    P(tree,'cyl',[1.42,1.42,.055,32],0x62e5ec,0,5.72,0);
    for(const [r,d] of [[1.54,.117],[1.17,.044]])P(tree,'torus',[r,d,5,24],gold,0,5.75,0,pi/2);
    for(let j=0;j<8;j++)P(tree,'oct',[.17],0xffd077,1.56*Math.sin(j*pi/4),5.72,1.56*Math.cos(j*pi/4)).scale.y=1.6;
    batch(tree);batch(foliage);tree.add(foliage);
  }
  // Split trunk, silver canopy and the suspended well seen through it.
  function silverTree(r,R){
    if(refined&&r.room==='well')return wellTrees(R);
    tree=Gp(root);
    foliage=Gp(root,0,0,-R-10);
    for(const s of [-1,1]){
      P(tree,'cyl',[1.4,3,19,7],0x8f809d,s*4,7,-R-10,0,0,s*.17);
      for(let j=0;j<5;j++){
        P(tree,'cyl',[.16,.88,10,6],gold,s*(4+j),11+j*.7,-R-9,0,0,-s*(.45+j*.23));
        P(foliage,'ico',[4+j*.45,1],j%2?0x8aded9:ivory,s*(j*3),16+j%2,j%3).scale.y=.57;
      }
      if(r.done.court && (s<0||r.done.tower))P(tree,'box',[.24,16,.26],bright(mint),s*4,7,-R-7,0,0,s*.17);
    }
    for(let i=0;i<26;i++){
      const x=Math.cos(i*3.7)*(5+i%9),y=7+i%7;
      P(foliage,'ico',[2+i%3,0],i%3?0x88c9ce:0xc9e5df,x,y,Math.sin(i)*5).scale.y=.53;
      P(foliage,'cone',[.15,4,4],gold,x,y-2,0,pi);
    }
    batch(foliage);
    P(tree,'torus',[3,.27,6,32],gold,0,8,-R-8,pi/2);
    P(tree,'cone',[2.9,5,12],0x63b7d8,0,5.6,-R-8,pi);
    batch(tree);tree.add(foliage);
  }
  function build(r,end=false){
    clear();
    current=r.layout?r:null;
    if(!hidden){
      hidden=arena.map(o=>[o,o.visible]);oldPillars=pillars.splice(0);oldOcc=occluders.splice(0);
    }
    for(const [o] of hidden)o.visible=false;
    scene.background=new T.Color(end?0xffd8a0:r.room==='well'?(refined?0x172047:0x342753):0x172f54);
    scene.fog=new T.Fog(scene.background,15,host.quality==='low'?56:46);
    root=Gp(scene); const g=Gp(root), R=r.radius, room=r.room;
    mosaic(g,R,room);
    for(let i=0;i<32;i++){
      const a=i*tau/32,s=Math.sin(a),c=Math.cos(a),tile=Gp(g,s*(R-.35),0,c*(R-.35));tile.rotation.y=a;
      P(tile,'box',[R*.18,.12,.65],i%2?ivory:jade,0,0,0);
      P(tile,'oct',[.17],gold,0,.02,-1).scale.set(1,.2,2.5);

      if(refined&&room==='well'&&(c<-.51||i%2))continue;
      if(i%4&&!atBridge(a,.48)){
        const height=room==='well'?14:3+(i*7%9);
        const tower=Gp(root,s*(R+4),0,c*(R+4));
        P(tower,'cyl',[1,1.7,height+6,6],0x6f789e,0,height/2-3,0);
        P(tower,'cone',[1.28,3.4,6],jade,0,height+1.7,0);
        P(tower,'oct',[.32],gold,0,height+3.4,0);
        for(const y of [height-.8,height])P(tower,'cyl',[1.15,1.13,.22,6],gold,0,y,0);
        P(tower,'oct',[.34],0x9ce3da,-s*1.15,height-2.6,-c*1.15).scale.y=3.6;
        batch(tower);perimeter.push(tower);
      }
    }
    for(const a of current?r.layout.links.map(o=>o.a):[0,pi/2,-pi/2,pi]){
      const gate=Gp(root,Math.sin(a)*(R+1),0,Math.cos(a)*(R+1));arch(gate,0,0,a);batch(gate);perimeter.push(gate);
    }
    if(room==='gate'&&!end)makePortal(R,r.difficulty||0);
    if(['gate','west','east','court','stairs'].includes(room)) for(const s of [-1,1]){
      const x=s*(R*.52),z=room==='court'?3:1.5,col=Gp(root,x,0,z);
      pillars.push({x,z,r:.88});
      P(col,'cyl',[.63,.88,3.6,8],ivory,0,1.8,0);
      for(const y of [.25,3.35])P(col,'cyl',[.92,.95,.35,8],gold,0,y,0);
      P(col,'oct',[.76],jade,0,4.24,0).scale.y=1.6;
      P(col,'torus',[.73,.09,5,16],ink,0,2,0,1.2);
      batch(col);addOccluder(col);
    }
    outskirts(g,R,room);
    if(!current||room==='well'||room==='grove')silverTree(r,R);
    if(room==='gate'||room==='court'){
      for(const s of [-1,1]){
        P(g,'cyl',[.075,.14,6,6],gold,s*4,3,-R+1);
        if(end&&s===1){flag=Gp(root,4,5.94,-R+1);continue;}
        if(refined){
          // The lowered banner in the finale keeps its own animated cloth.
          flag=Gp(root,s*4+.82,4.65,-R+1);
          P(flag,'box',[1.65,2.6,.07],room==='gate'?0x176961:0x345674);
          for(const side of [-1,1]){
            P(flag,'box',[.055,2.57,.088],gold,side*.706,0);
            P(flag,'oct',[.588],ivory,side*.305,-.082,0,0,0,-side*.605).scale.set(.22,1,.166);
          }
          P(flag,'oct',[.63],gold,0,.04,0).scale.set(.39,1,.194);
          P(flag,'oct',[.327],jade,0,.057,.103).scale.set(.41,1,.21);
          batch(flag);continue;
        }
        flag=P(root,'box',[1.65,2.6,.07],0x248577,s*4+.82,4.65,-R+1);
        P(flag,'oct',[.46],gold,0,0,.06).scale.set(.7,1.7,.15);
      }
    }
    if(room==='gate'){
      keeper=host.makeRig('skeleton',false);root.add(keeper.root);keeper.root.position.set(3.2,0,-R+2);
      keeper.root.name='ruins-keeper';
      if(current){
        questMarker=Gp(root,3.2,3.2,-R+2);questMarker.name='keeper-quest';
        const yellow=bright(0xffda32);
        const offer=Gp(questMarker),ready=Gp(questMarker);
        P(offer,'cyl',[.19,.075,.88,8],yellow,0,.16);
        P(ready,'torus',[.31,.108,8,26,pi*1.42],yellow,0,.3,0,0,0,-pi*.5);
        P(ready,'cyl',[.107,.08,.285,8],yellow,0,-.127);
        P(questMarker,'ico',[.142,1],yellow,0,-.55);
        questMarker.traverse(portalMesh);
      }
      keeper.sockets.back.visible=keeper.sockets.offHand.visible=false;
      rope=P(root,'cyl',[.018,.018,1,6],gold);rope.name='ruins-halyard';
      if(end){
        // Use the actual equippable cape, with its sun crest facing the camera.
        const rig=host.makeRig('ranger',false);
        rig.wear({...rig.outfit,cape:'dawn'});
        gift=rig.sockets.cape;root.add(gift);
      }
      for(let i=0;i<7;i++)P(g,'box',[5,.6,1.8],ivory,0,-.36,R+i*2.14);
    }
    if(room==='hall'||room==='tower'){
      const bell=Gp(root,0,room==='hall'?4:6,-R+1);
      P(bell,'cyl',[.8,1.5,2.2,12],jade);P(bell,'torus',[1.5,.18,6,16],gold,0,-1,0,pi/2);
      if(refined){
        const relief=bell;
        P(relief,'cyl',[.97,1.008,.126,12],gold,0,.65);
        for(let i=0;i<6;i++){
          const a=i*tau/6;
          P(relief,'oct',[.397],gold,Math.sin(a)*1.174,-.17,Math.cos(a)*1.174,-.285,a,0).scale.set(.43,1,.35);
        }
        P(relief,'cyl',[.48,.823,.396,8],0x235365,0,1.277);
        P(relief,'torus',[.34,.089,5,12],gold,0,1.675);
        batch(relief);
      }
      clapper=P(bell,'oct',[.52],gold,0,-1.4,0);clapper.visible=!!r.done.tower;addOccluder(bell);
    }
    if(room==='well'){
      water=instances('cyl',[.32,.08,18,5],bright(0x8adeff,.32),24);
      water.name='ruins-waterfall';
      for(let i=0;i<24;i++){
        const a=i*tau/24;
        const rear=refined&&Math.cos(a)<-.82;
        sheetMatrices.push(new T.Matrix4().makeTranslation(Math.sin(a)*(R+.7),rear?-9:10,Math.cos(a)*(R+.7)));
      }
      waterView(false);
      overpass=P(root,'box',[5,.7,36],ivory,0,20,0);overpass.name='ruins-overpass';
    }
    if(!end&&(room==='well'||room==='east'))enqueue(host.geo('circle',1,64),ensureInkWater(),false,true);
    for(const [i,p] of r.stones.entries()){
      P(g,'box',[1.6,2,.56],ink,p.x,1,p.z);
      if(refined){
        for(const s of [-1,1])P(g,'box',[.059,1.79,.066],gold,p.x+s*.706,1.03,p.z+.274);
        P(g,'box',[1.69,.147,.639],0x425e74,p.x,2,p.z);
        P(g,'oct',[.279],gold,p.x,2.104,p.z+.254).scale.set(.77,1,.431);
        P(g,'oct',[.159],jade,p.x,2.104,p.z+.339).scale.set(.69,1,.47);
      }
      P(g,'ring',[i===0?.36:0,.55,32,pi/2,i===2?tau:pi],ivory,p.x,1.3,p.z+.3);
    }
    const platform=batch(g);
    if(!end)moonlight(platform,R,room);
    if(current){buildSkyline();paintTerrain(r);}
    if(end){
      leaves=Array.from({length:28},()=>P(root,'oct',[.1],bright(0xffe6a1)));
      farewell=makeFarewell();
    }else if(current){
      drifting=instances('oct',[.1],host.toon(0xffffff),28);
      drifting.name='ruins-leaves';
      const color=new T.Color();
      for(let i=0;i<drifting.count;i++)drifting.setColorAt(i,color.setHex(i%3?ivory:gold));
      drifting.visible=false;
    }
  }
  function mark(kind,args,color,x,z,y=.07,alpha=1){
    const key=kind+args.join(',');let pool=pools.get(key);
    if(!pool){pool={items:[],used:0};pools.set(key,pool);}
    let m=pool.items[pool.used++];
    if(!m){m=P(root,kind,args,bright(color));m.castShadow=false;m.renderOrder=9;pool.items.push(m);}
    m.material=bright(color,alpha);m.visible=true;m.position.set(x,y,z);m.scale.setScalar(1);m.rotation.set(0,0,0);return m;
  }
  function ring(p,r,color,arc=tau,y=.07){
    const m=mark('ring',[.94,1,48,0,arc],color,p.x,p.z,y);m.rotation.x=-pi/2;m.scale.setScalar(r);return m;
  }
  function line(p,q,color,w=.11,y=.08,alpha=1){
    const m=mark('box',[1,1,1],color,(p.x+q.x)/2,(p.z+q.z)/2,y,alpha);
    m.rotation.y=Math.atan2(q.x-p.x,q.z-p.z);m.scale.set(w,.024,Math.hypot(q.x-p.x,q.z-p.z));return m;
  }
  function partyEffects(n,now){
    if(n.ward>0&&n.wardUntil>now){
      const shield=0x73dfff;
      mark('sph',[1,12,8],shield,n.x,n.z,1.1,.12).scale.set(1,1.32,1);
      ring(n,.97,shield,pi*1.6,.18).rotation.z=now*2;
    }
    if(n===host.player)return;
    if(n.blockUntil>now)ring(n,.96,gold,pi*.8,.26).rotation.z=n.face-pi*.9;
    const s=n.cast||n.spell;
    if(!s||s.until<=now||n.id==='knight')return;
    const q=s.target,u=1-(s.until-now)/s.dur;
    if(n.cast){
      ring(n,.85,mint,pi*1.6,.14).rotation.z=now*5;
      mark('oct',[1],0xebfff4,n.x,n.z,2.15).scale.setScalar(.08+.15*u);
    }
    if(n!==q&&(n.cast||u<.36)){
      line(n,q,s.color,.055,1.15,.65);
      const k=n.cast?u:u/.36;
      mark('oct',[1],s.color,n.x+(q.x-n.x)*k,n.z+(q.z-n.z)*k,1.15).scale.setScalar(.14);
    }
    if(!s.heal||q.dead)return;
    // The bloom follows the recipient even when they dash during a heal.
    ring(q,.65+.52*u,s.color,pi*1.65,.14).rotation.z=-now*3;
    for(let i=0;i<3;i++){
      const a=i*tau/3+u,x=q.x+Math.sin(a)*.67,z=q.z+Math.cos(a)*.67;
      const y=.42+u*1.95+i*.16,size=.32*Math.sin(pi*u);
      for(const vertical of [false,true]){
        const m=mark('box',[1,1,1],s.color,x,z,y);
        m.quaternion.copy(camera.quaternion);
        m.scale.set(vertical?size/3:size,vertical?size:size/3,.06);
      }
    }
  }
  const mapRadius=82;
  function paintTerrain(r){
    const c=terrain.getContext('2d'),k=mapRadius/r.radius;
    c.clearRect(0,0,220,220);c.save();c.translate(110,110);
    function disc(x,z,radius,fill,stroke,width=2){
      c.beginPath();c.arc(x,z,radius,0,tau);
      if(fill){c.fillStyle=fill;c.fill();}
      c.strokeStyle=stroke;c.lineWidth=width;c.stroke();
    }
    const [,slate,trim]=colors(r.room),css=n=>'#'+n.toString(16).padStart(6,'0');
    disc(0,0,mapRadius,css(slate),'#d6c397',3);
    disc(0,0,mapRadius-7,null,'#142d47');
    disc(0,0,6*k,null,css(trim));
    disc(0,0,2.6*k,'#233954',css(trim));
    for(let i=0;i<12;i++){
      c.rotate(pi/6);c.fillStyle='#bcdfe94d';
      c.fillRect(-1,2.6*k,2,mapRadius-7-2.6*k);
    }
    for(const o of r.layout.links){
      c.save();c.rotate(-o.a);
      c.fillStyle='#b4c3cc';c.fillRect(-10,76,20,33);
      c.fillStyle='#516885';c.fillRect(-7,77,14,32);
      for(const s of [-1,1])disc(11*s,80,4,'#1b2845','#dec48c');
      c.restore();
    }
    for(const o of pillars)disc(o.x*k,o.z*k,o.r*k+1,'#101c33','#e5d7b3',3);
    for(const m of r.moons)disc(m.x*k,m.z*k,3*k,'#172c4966','#a1b9d5');
    if(r.room==='stairs'){
      c.fillStyle='#d9efff';
      for(let i=0;i<4;i++)c.fillRect(-10,-78-i*5,20,2);
    }
    c.restore();
  }
  const mapLabels={gate:['门','G'],court:['庭','C'],hall:['廊','H'],east:['东','E'],west:['西','W'],
    tower:['钟','B'],grove:['碑','G'],stairs:['阶','S'],well:['井','M']};
  function mapBase(r){
    const turn=ctl.camYaw-pi;
    map.clearRect(0,0,220,220);map.save();map.translate(110,110);
    map.rotate(turn);map.drawImage(terrain,-110,-110);
    map.textAlign='center';map.textBaseline='middle';map.font='bold 20px sans-serif';
    for(const o of r.layout.links){
      const active=r.doors.some(d=>d.to===o.id);
      map.save();map.rotate(-o.a);
      if(active){map.fillStyle='#ffe09a';map.fillRect(-4,72,8,22);}
      map.translate(0,96);map.rotate(o.a-turn);
      map.beginPath();map.arc(0,0,13,0,tau);
      map.fillStyle=active?'#ffda88':'#1a2c46';map.fill();
      map.strokeStyle=active?'#fff1bb':'#859eb5';map.lineWidth=2;map.stroke();
      map.fillStyle=active?'#172037':'#c1d0df';map.fillText(host.t(...mapLabels[o.id]),0,1);
      map.restore();
    }
    if(r.entry){
      const k=mapRadius/r.radius;
      map.fillStyle='#ffd56f';map.fillRect(-6*k,r.line*k-1.5,12*k,3);
    }
  }
  // One cached texture for every pool, including low quality. The lip matches the hit radius.
  let inkWater;
  function ensureInkWater(){
    if(inkWater)return inkWater;
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=256;
    const c=sheet.getContext('2d');c.translate(128,128);
    const shade=c.createRadialGradient(0,0,0,0,0,128);
    for(const [at,color] of [[0,'#070614'],[.52,'#150d2d'],[.83,'#362054'],[.94,'#6b357e'],[.98,'#f391dd'],[1,'#77265900']])shade.addColorStop(at,color);
    c.fillStyle=shade;c.fillRect(-128,-128,256,256);
    for(let i=0;i<36;i++){
      const a=i*2.4,r=39+(i*37%78);
      c.beginPath();c.strokeStyle=['#ea9aff77','#9367d555','#070721aa'][i%3];c.lineWidth=1+i%4;
      for(let j=0;j<=24;j++){
        const b=a+j*.04,d=r+Math.sin(5*b+i)*3+j*.24;
        c.lineTo(Math.cos(b)*d,Math.sin(b)*d);
      }
      c.stroke();
    }
    // Six submerged petals repeat the amethysts in Seraya's crown.
    for(let i=0;i<6;i++){
      c.rotate(pi/3);c.beginPath();c.moveTo(0,7);c.quadraticCurveTo(26,28,0,59);c.quadraticCurveTo(-26,28,0,7);
      c.fillStyle='#29133c';c.fill();c.strokeStyle='#cc6db6';c.lineWidth=2;c.stroke();
    }
    inkWater=new T.MeshBasicMaterial({map:new T.CanvasTexture(sheet),transparent:true,depthWrite:false});
    return inkWater;
  }
  function waterSurface(o,now){
    const surface=mark('circle',[1,64],ink,o.x,o.z,.09);
    surface.material=ensureInkWater();surface.rotation.set(-pi/2,0,now*.24);surface.scale.setScalar(o.r);
    ring(o,o.r,0xff91cf,pi*.53,.12).rotation.z=-now;
    if(host.quality==='low')return;
    for(let i=0;i<6;i++){
      const a=i*2.4-now*.8,d=o.r*(.84+.09*Math.sin(now*3+i));
      const drop=mark('oct',[1],0xde88ef,o.x+d*Math.sin(a),o.z+d*Math.cos(a),.13+.37*Math.abs(Math.sin(now*2+i)),.77);
      drop.scale.set(.055,.13,.055);drop.rotation.z=.6*Math.sin(a);
    }
  }
  // Invisible materials upload buffers but skip WebGL vertex bindings. Use the
  // actual materials outside both camera frusta, including shadow and hit passes.
  // Only the proxies enter the scene. The combatants stay detached until spawn.
  let queued=new WeakMap();
  const uploadQueue=[],flashQueue=[],uploads=[];
  let batchPending=false;
  function enqueue(geometry,material,shadow=false,front=false){
    let seen=queued.get(geometry);
    if(!seen)queued.set(geometry,seen=new Set());
    if(seen.has(material))return;
    seen.add(material);
    const queue=material===host.M.flash?flashQueue:uploadQueue;
    if(front)queue.unshift({geometry,material,shadow});
    else queue.push({geometry,material,shadow});
  }
  function queueGeometry(actor){
    const collect=o=>{if(o.isMesh)enqueue(o.geometry,o.material,o.castShadow);};
    actor.root.traverse(collect);
    actor.bar?.g.traverse(collect);
    for(const mesh of actor.meshes)enqueue(mesh.geometry,host.M.flash);
    if(actor.rig.modelKey==='seraya'){
      enqueue(host.geo('ico',.36,0),host.M.pink);
      enqueue(host.geo('oct',.18),host.M.fireCore);
      enqueue(host.geo('circle',1,64),ensureInkWater(),false,true);
      enqueue(host.geo('ring',11,11.18,96),bright(gold));
      enqueue(host.geo('ring',.94,1,48,0,tau),bright(0xf889dc));
      enqueue(host.geo('ring',.94,1,48,0,pi*.53),bright(0xff91cf));
      enqueue(host.geo('oct',1),bright(gold));
      enqueue(host.geo('oct',1),bright(0xf889dc));
      if(host.quality!=='low')enqueue(host.geo('oct',1),bright(0xde88ef,.77));
    }
    if(actor.rig.modelKey==='pin'){
      enqueue(host.geo('box',1,1,1),bright(violet));
      enqueue(host.geo('box',1,1,1),bright(violet,.77));
      for(const arc of [pi*1.55,pi,tau])enqueue(host.geo('ring',.94,1,48,0,arc),bright(violet));
      enqueue(host.geo('ring',.94,1,48,0,tau),bright(red));
      enqueue(host.geo('oct',.28),bright(ivory));
      enqueue(host.geo('circle',1,48),bright(mint,.27));
    }
    if(actor.rig.modelKey==='shield'){
      enqueue(host.geo('ring',.94,1,48,0,pi),bright(gold));
    }
  }
  function uploadBatch(limit=6){
    for(let i=0;i<limit;i++){
      const job=uploadQueue.shift()||flashQueue.shift();
      if(!job){
        for(const mesh of uploads.splice(i))root.remove(mesh);
        batchPending=uploads.length>0;
        return;
      }
      // The proxy skips frustum culling. Compute the real culling bounds here too.
      if(!job.geometry.boundingSphere)job.geometry.computeBoundingSphere();
      let mesh=uploads[i];
      if(!mesh){
        mesh=new T.Mesh(job.geometry,job.material);
        mesh.frustumCulled=false;
        mesh.position.y=-10000;
        if(i===0)mesh.onAfterRender=()=>{batchPending=false;};
        root.add(mesh);uploads.push(mesh);
      }
      mesh.geometry=job.geometry;mesh.material=job.material;mesh.castShadow=job.shadow;
    }
    if(uploads.length>limit)for(const mesh of uploads.splice(limit))root.remove(mesh);
    batchPending=uploads.length>0;
  }
  function draw(r){
    const p=host.player,now=r.time;
    if(!batchPending&&(uploads.length||uploadQueue.length||flashQueue.length))uploadBatch(r.combat?6:8);
    for(const pool of pools.values())pool.used=0;
    drifting.visible=host.quality!=='low';
    if(drifting.visible){
      for(let i=0;i<drifting.count;i++){
        particle.rotation.set(i,now+i,now);
        if(r.room==='hall'&&i<10)particle.position.set(0,.35,(now+i)%11);
        else particle.position.set(Math.sin(i*3)*r.radius,10-(now+i*1.6)%10,Math.cos(i*5)*r.radius);
        particle.updateMatrix();drifting.setMatrixAt(i,particle.matrix);
      }
      drifting.instanceMatrix.needsUpdate=true;
    }
    if(keeper)keeperPose(now);
    if(questMarker){
      const ready=r.quest==='clapper'&&r.done.tower||r.quest==='priest'&&r.done.well;
      questMarker.visible=r.quest==='offer'||r.quest==='restored'||!!ready;
      questMarker.children[0].visible=!ready;questMarker.children[1].visible=!!ready;
      questMarker.position.y=3.15+.105*Math.sin(now*3);
      questMarker.quaternion.copy(camera.quaternion);
    }
    if(water)water.position.y=-5*((host.game.boss?.phase||1)-1);
    if(clapper)clapper.rotation.z=Math.max(0,2.4-r.stats.songs*.8);
    mapBase(r);
    const k=mapRadius/r.radius;
    function dot(q,color,size,outline=false){
      map.beginPath();map.arc(q.x*k,q.z*k,size,0,tau);map.lineWidth=outline?3:2;
      map.strokeStyle=outline?color:'#10192f';map.stroke();
      if(!outline){map.fillStyle=color;map.fill();}
    }
    if(r.entry)line({x:-6,z:r.line},{x:6,z:r.line},gold,.18);
    for(const door of r.doors){
      if(door.to==='keeper'){
        map.save();map.translate(door.x*k,door.z*k);map.rotate(pi-ctl.camYaw);
        map.font='900 30px sans-serif';map.lineWidth=5;map.strokeStyle='#2a1b22';map.fillStyle='#ffda32';
        const markText=questMarker.children[0].visible?'!':'?';
        map.strokeText(markText,0,0);map.fillText(markText,0,0);map.restore();continue;
      }
      if(door.to==='gate'){
        if(!portal){makePortal(r.radius);portal.name='ruins-return';portal.position.set(door.x,1.6,door.z);}
        dot(door,'#74ffe0',1.65*k,true);ring(door,1.65,mint);continue;
      }
      dot(door,'#ffe09a',1.65*k,true);ring(door,1.65,gold);
      mark('oct',[1],gold,door.x,door.z,1.5+Math.sin(now*3)*.2).scale.set(.26,.58,.26);
    }
    for(const [i,s] of r.stones.entries()){ring(s,1.95,i<r.puzzle?mint:gold);dot(s,i===r.puzzle?'#ffde75':'#9a92b8',8);}
    for(const pool of r.pools){
      waterSurface(pool,now);dot(pool,'#241231',pool.r*k);dot(pool,'#ff95da',pool.r*k,true);
    }
    const legend=r.difficulty>=3;
    for(const m of r.moons){
      const on=r.song?.safe.includes(m);
      const rune=on?(legend?0xdbeeff:mint):r.room==='hall'&&!r.done.west&&!r.done.east?0x445678:0x8296ac;
      ring(m,3,rune);ring(m,1.3,rune,pi*1.45).rotation.z=1.1;
      if(on&&!legend){
        const glow=mark('circle',[1,48],mint,m.x,m.z,.06,.27);
        glow.rotation.x=-pi/2;glow.scale.setScalar(3);
        ring(m,3*r.song.left/r.song.dur,mint,tau,.1);dot(m,'#63ffda',3*k,true);
        if(host.game.boss)line(host.game.boss,m,mint,.046,.13,.55);
      }
    }
    for(const e of host.game.enemies){
      dot(e,e.kind==='pin'?'#eba4ff':'#ff796c',e.kind==='pin'?9:e.boss?8:5);
      if(e.kind==='pin'&&r.drain){
        const d=r.drain,c=d.left<=3?red:violet;
        ring(e,1.4,c);ring(e,1.4*d.left/d.dur,c,tau,.1);
        if(host.game.boss)line(host.game.boss,e,violet,.085,1.32,.77);
      }
      if(e.solo){
        dot(e,'#ff315d',10,true);
        mark('cone',[.19,.36,4],0xff315d,e.x,e.z,e.h+.97).rotation.x=pi;
      }
      if(e.lightUntil>now)ring(e,e.r+.23,0xffef9c,pi*1.55,.11).rotation.z=now*2;
      if(e===r.focus)mark('oct',[.22],gold,e.x,e.z,e.h+.98);
      if(e.pin&&!e.pin.dead){ring(e,1,violet,pi*1.55);line(e,e.pin,violet,.13,.28);}
      if(e.kind==='shield' && !(e.open>0))ring(e,1.2,gold,pi).rotation.z=e.face-pi;
      const w=e.warn;if(!w)continue;
      if(w.kind==='heal')line(e,w.target,violet,.14,1);
      else if(w.kind==='echo')ring(w,2.6,red);
      else if(w.kind==='slash'){
        const fan=mark('ring',[0,1,32,0,2*w.half],red,e.x,e.z,.08,.5);fan.rotation.set(-pi/2,0,w.a-pi/2-w.half);fan.scale.setScalar(w.len);
      }else for(const a of w.angles){
        const q={x:e.x+Math.sin(a)*w.len,z:e.z+Math.cos(a)*w.len};
        line(e,q,red,w.width*2,.09,.46);line(e,q,red,.08,.12);
      }
    }
    if(r.flower){
      const {target,goal,rim,left,dur}=r.flower,center={x:0,z:0};
      const outside=Math.hypot(target.x,target.z)>=rim;
      const color=outside?gold:0xf889dc;
      // Draw the boundary just outside the threshold, so crossing the line is always enough.
      if(!legend){
        const boundary=mark('ring',[rim,rim+.18,96],gold,0,0,.09);
        boundary.rotation.x=-pi/2;
        dot(center,'#ffdc83',rim*k,true);
      }
      ring(target,2.8,0xf889dc);
      if(!legend)ring(target,2.8*left/dur,color,tau,.12);
      mark('oct',[1],color,target.x,target.z,3.15+.12*Math.sin(now*5)).scale.set(.24,.49,.24);
      dot(target,'#ff85df',2.8*k,true);
      if(!legend&&target===p&&!outside){
        line(p,goal,gold,.1,.14,.85);ring(goal,1.1,gold);dot(goal,'#ffdc83',6);
      }
    }
    if(!p.dead)partyEffects(p,now);
    for(const b of r.bones){ring(b,.86,violet);line(b,b.pin,violet);for(let i=0;i<4;i++)mark('oct',[.28],ivory,b.x+Math.sin(i)*.36,b.z+Math.cos(i)*.36,.22);}
    for(const n of r.party){
      const color=n.id==='knight'?gold:mint;
      dot(n,n.dead?'#968aa7':n.id==='knight'?'#ffd859':'#8af6ff',5);ring(n,.71,n.dead?gold:color);
      if(!n.dead)partyEffects(n,now);
    }
    map.translate(p.x*k,p.z*k);map.rotate(-p.face);
    map.beginPath();map.moveTo(0,11);map.lineTo(-8,-8);map.lineTo(0,-5);map.lineTo(8,-8);map.closePath();
    map.strokeStyle='#09172d';map.lineWidth=4;map.stroke();map.fillStyle='#fff';map.fill();
    map.restore();
    for(const pool of pools.values())for(let i=pool.used;i<pool.items.length;i++)pool.items[i].visible=false;
  }
  const hand=new T.Vector3(),toward=new T.Vector3(),up=new T.Vector3(0,1,0);
  function keeperPose(time){
    const sway=Math.sin(time*2.1);
    keeper.root.rotation.y=.95;
    keeper.head.rotation.set(-.13+.045*sway,0,0);
    keeper.armL.rotation.set(-.72+.024*sway,0,.12);
    keeper.foreL.rotation.x=-1.32;
    keeper.armR.rotation.set(-.14,0,-.11);keeper.foreR.rotation.x=-.29;
    keeper.handL.getWorldPosition(hand);
    tendRope();
  }
  function tendRope(){
    toward.set(3.87,5.98,flag.position.z).sub(hand);
    rope.position.copy(hand).addScaledVector(toward,.5);
    rope.scale.y=toward.length();rope.quaternion.setFromUnitVectors(up,toward.normalize());
  }
  // One cloth mesh. The crossbar constrains the top edge and the hem gathers
  // on the paving instead of disappearing through it at the end of the drop.
  function makeStandard(){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=384;
    const ctx=canvas.getContext('2d'),gold='#ffe199';
    ctx.fillStyle='#117778';ctx.fillRect(0,0,256,384);
    ctx.strokeStyle=gold;ctx.lineWidth=6;ctx.strokeRect(8,7,240,370);
    ctx.lineWidth=2;ctx.strokeRect(18,17,220,350);
    ctx.fillStyle=gold;
    ctx.beginPath();ctx.arc(128,165,74,0,tau);ctx.arc(128,140,62,0,tau,true);ctx.fill('evenodd');
    for(const [x,y,w,h] of [[128,146,25,54],[128,285,9,23],[128,334,4,9],[71,91,5,10],[185,91,5,10]]){
      ctx.beginPath();ctx.moveTo(x,y-h);ctx.lineTo(x+w,y);ctx.lineTo(x,y+h);ctx.lineTo(x-w,y);ctx.fill();
    }
    const tex=new T.CanvasTexture(canvas),geo=new T.PlaneGeometry(1,1,16,20);
    const mat=new T.MeshBasicMaterial({map:tex,vertexColors:true,side:T.DoubleSide});
    owned.push(tex,geo,mat);
    const {position,uv}=geo.attributes,colors=new T.BufferAttribute(new Float32Array(position.count*3),3);
    geo.setAttribute('color',colors);
    const cloth=new T.Mesh(geo,mat);cloth.name='ruins-standard';cloth.frustumCulled=false;
    flag.add(cloth);
    P(flag,'cyl',[.043,.043,1.86,8],0xbf8535,.87,0,0,0,0,pi/2);
    P(flag,'oct',[.094],0xffd275,1.84,0,0);
    P(root,'oct',[.14],0xffd275,4,6.1,-13).scale.y=1.65;
    const line=P(root,'cyl',[.012,.012,1,5],0xd7a053,4.11,6,-13);
    return (time,drop,pull)=>{
      flag.position.y=5.94-3.74*drop;
      line.scale.y=.06+3.74*drop;line.position.y=6-line.scale.y*.5;
      for(let i=0;i<position.count;i++){
        const u=uv.getX(i),v=1-uv.getY(i),a=11*u-3*v+time*2;
        const height=v*(2.64-.36*(1-Math.abs(2*u-1))*v**5);
        const fold=Math.max(0,height+.16-flag.position.y);
        const wind=Math.sin(time*2.9-4*v+2*u)*(.13+.15*pull);
        position.setXYZ(i,.12+1.6*u+v*v*(.075+.07*Math.sin(time*2-v)), -height+fold,
          v*(.11*Math.sin(a)+wind)+fold*.86);
        const light=.86+.13*Math.cos(a)*v-.17*fold;
        colors.setXYZ(i,light,light,light);
      }
      position.needsUpdate=colors.needsUpdate=true;
    };
  }
  // Keep shared equipment materials intact. Only this actor dissolves at dawn.
  function dawnLight(){
    const rise={value:-1},shades=new Map();
    keeper.root.traverse(o=>{
      if(!o.isMesh)return;
      if(!shades.has(o.material)){
        const mat=o.material.clone();
        mat.onBeforeCompile=shader=>{
          shader.uniforms.uRise=rise;
          shader.vertexShader='varying vec3 vStone;\n'+shader.vertexShader.replace('#include <project_vertex>',
            '#include <project_vertex>\nvStone=(modelMatrix*vec4(transformed,1.)).xyz;');
          shader.fragmentShader='varying vec3 vStone; uniform float uRise;\n'+shader.fragmentShader.replace('#include <dithering_fragment>',`
            float edge = vStone.y-uRise + .055*sin(19.*vStone.x+6.*vStone.z) + .04*sin(29.*vStone.z);
            if(edge < 0.) discard;
            gl_FragColor.rgb=mix(vec3(1.,.89,.51),gl_FragColor.rgb,smoothstep(.04,.32,edge));
          `);
        };
        shades.set(o.material,mat);owned.push(mat);
      }
      o.material=shades.get(o.material);o.castShadow=false;
    });
    const sheet=document.createElement('canvas');sheet.width=sheet.height=128;
    const ctx=sheet.getContext('2d'),grad=ctx.createRadialGradient(64,64,0,64,64,64);
    grad.addColorStop(0,'white');grad.addColorStop(.32,'rgba(255,200,111,.45)');grad.addColorStop(1,'rgba(255,146,63,0)');
    ctx.fillStyle=grad;ctx.fillRect(0,0,128,128);
    const tex=new T.CanvasTexture(sheet);owned.push(tex);
    function glow(x,y,z,w,h){
      const m=new T.SpriteMaterial({map:tex,blending:T.AdditiveBlending,transparent:true,depthWrite:false,fog:false});
      const s=new T.Sprite(m);root.add(s);owned.push(m);s.position.set(x,y,z);s.scale.set(w,h,1);return s;
    }
    const sunrise=glow(.25,2.3,-15.6,12,10),aura=glow(3.2,1,-12.54,3.4,3.4),flare=glow(3.2,0,-11.51,2.3,.69);
    const shadowMat=new T.MeshBasicMaterial({map:tex,color:0x1a1027,transparent:true,depthWrite:false});
    owned.push(shadowMat);
    const shadow=P(root,'plane',[1.85,1.04],shadowMat,3.2,.078,-12,-pi/2);
    shadow.castShadow=false;
    const dusk=new T.Color(0x748da6),day=new T.Color(0xffcf99);
    return (time,release)=>{
      const morning=T.MathUtils.smoothstep(time,0,6.85);
      scene.background.copy(dusk).lerp(day,morning);
      scene.fog.color.copy(scene.background);scene.fog.near=10.9-6.7*T.MathUtils.smoothstep(time,.12,4.64);
      scene.fog.far=scene.fog.near+12;
      shadowMat.opacity=.87-.53*release;
      sunrise.material.opacity=.12+morning*.52;
      rise.value=-.38+2.36*release;
      flare.position.y=rise.value;flare.material.opacity=Math.sin(pi*release)*.85;
      aura.material.opacity=.08+.67*release;
      for(const [i,leaf] of leaves.entries()){
        const a=i*2.4+time*1.6,life=(time*.4+i*.618)%1;
        const radius=.28+life*.75;
        leaf.position.set(3.2+Math.cos(a)*radius,.14+life*2.6,-12+Math.sin(a)*radius*.58);
        leaf.scale.set(.46,1,.46).multiplyScalar(Math.sin(pi*life)*(.09+.51*release));
        leaf.rotation.set(.1,a,.23*Math.cos(a));
      }
    };
  }
  function makeFarewell(){
    const cloth=makeStandard(),light=dawnLight(),ease=T.MathUtils.smoothstep;
    const socket=keeper.sockets.cape;
    // The item follows the actual cape socket until the keeper lets it go.
    socket.visible=false;gift.name='ruins-dawn-cape';
    const anchor=new T.Vector3(),goal=new T.Vector3(3.2,1.72,-11.97);
    const knot=new T.Vector3(3.9,.72,-12.95);
    P(root,'box',[.29,.06,.09],gold,3.95,.72,-12.94);
    for(const leaf of leaves)leaf.castShadow=false;
    return (time,named)=>{
      const turn=named?ease(time,4,4.57)*(1-ease(time,5.04,5.58)):0;
      const salute=turn*(1-ease(time,5,5.5));
      const start=named?5.08:4.37,beat=named?.69:.98;
      const first=ease(time,start,start+beat*.87),second=ease(time,start+beat,start+beat*1.96);
      const drop=.47*first+.53*second,pull=Math.sin(pi*first)+Math.sin(pi*second);
      const bow=ease(time,5.98,6.6),loose=ease(time,6.32,6.74),release=ease(time,6.38,7.46);
      const k=keeper;
      k.root.visible=release<1;k.root.rotation.y=.93-.77*turn-.38*loose;
      k.torso.rotation.set(.12*salute+.15*bow-.09*pull,.13*pull,0);
      k.head.rotation.set(-.28+.035*Math.sin(2*time)+.47*salute+.42*drop+.19*bow,-.22*turn,0);
      k.armR.rotation.set(-.14-.77*salute-.58*pull,.38*salute,-.11+.53*salute);
      k.foreR.rotation.set(-.29-1.16*salute-.54*pull,0,1.24*salute+.48*pull);
      k.armL.rotation.set(-.76+.13*turn-.72*pull+.58*loose,0,.14);
      k.foreL.rotation.x=-1.27+.29*pull+.94*loose;
      k.handL.getWorldPosition(hand);hand.lerp(knot,loose);
      tendRope();
      cloth(time,drop,pull);light(time,release);
      const lift=ease(time,6.24,7.58);
      socket.getWorldPosition(anchor);
      gift.position.copy(anchor).lerp(goal,lift);
      gift.position.x-=.42*Math.sin(pi*lift);
      gift.position.y+=.12*Math.sin(pi*lift)+.04*lift*Math.sin(time*3);
      gift.rotation.set(k.torso.rotation.x*(1-lift),k.root.rotation.y*(1-lift)+(pi+.16)*lift,-.17*Math.sin(pi*lift));
      gift.scale.setScalar(1+.64*lift);
      const close=ease(time,.12,4.64),end=ease(time,6,7.95);
      foliage.scale.y=Math.min(1,.55+time*.06);
      camera.position.set(6.55-2.42*close-.38*end,3.15-1.65*close+.12*end,-.72-6.67*close-.51*end);
      camera.lookAt(3.4+.04*close-.24*end,2.71-1.63*close+.02*end,-12);
    };
  }
  function ending(time,named){farewell(time,named);}
  return {build,draw,queueGeometry,leave,ending,backdrop,preview,portrait,portraitBoss};
};
