'use strict';
(() => {
// Starshield base knight and refined models are the only runtime look.
// Geometry is shared, but every actor owns its joints, sockets and animation state.
// One additive draw per equipped blade. Frames are shared by every knight and
// indexed by simulation time, with no gameplay RNG, wall clock or particle pool.
const lightningFrames=[];
let lightningMaterial;
function lightning(frame){
  if(lightningFrames[frame])return lightningFrames[frame];
  const T=THREE,hot=frame>=12,verts=[],colors=[];
  let seed=42397+frame*1381;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const black=[0,0,0],blue=[.045,.44,.94],light=[.67,1,1];
  function vertex(x,y,z,c){verts.push(x,y,z);colors.push(...c);}
  function spark(z,r){
    for(let i=0;i<14;i++){
      vertex(0,.414,z,light);
      for(let j=i;j<i+2;j++)vertex(r*Math.sin(j*Math.PI/7),.414+r*Math.cos(j*Math.PI/7),z,black);
    }
  }
  function chain(points,z,width){
    for(let i=1;i<points.length;i++){
      const [ax,ay]=points[i-1],[bx,by]=points[i],dx=bx-ax,dy=by-ay;
      const k=width*(1-.65*i/points.length)/Math.hypot(dx,dy);
      const emit=(x,y,s,c)=>vertex(x+s*dy*k,y-s*dx*k,z,c);
      for(const s of [-1,1]){
        for(const [u,v,c,d] of [[0,s,light,blue],[s,s*4,blue,black]]){
          emit(ax,ay,u,c);emit(bx,by,u,c);emit(ax,ay,v,d);
          emit(ax,ay,v,d);emit(bx,by,u,c);emit(bx,by,v,d);
        }
      }
    }
  }
  for(const face of [-1,1]){
    const z=face*.105;
    spark(face*.142,(hot?.224:.154)+.04*random());
    for(const s of [-1,1]){
      const path=[[0,.414]],len=s===1?1.69:1.48;
      const peak=hot?len:.68+random()*.46;
      for(let i=1;i<=10;i++){
        const k=i/10,y=.414+(peak-.414)*k;
        const x=.065+.165*Math.sin(Math.PI*Math.pow(k,.52))+(random()-.5)*.145;
        path.push([s*x,y+(random()-.5)*.074]);
      }
      path.push([s*.051,peak]);
      if(hot||random()>.38||frame===0)chain(path,z,hot?.010:.006);
      const [x,y]=path[3];
      chain([path[0],[s*.172,.39+random()*.12],[x,y],[s*.31,y-.068],[s*.284,y-.098],
        [s*(.34+random()*.12),y-.136]],z,.006);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return lightningFrames[frame]=geo;
}

// Three short pendulums, solved in world space. Only the equipped staff
// owns this state. Geometry remains shared between all copies of the item.
const cordLength=.222;
function bindCord(knot){
  const T=THREE,down=new T.Vector3(0,-1,0),anchor=new T.Vector3(),last=new T.Vector3();
  const pivot=new T.Vector3(),delta=new T.Vector3(),inverse=new T.Quaternion();
  const links=knot.children.map(node=>({node,tip:new T.Vector3(),vel:new T.Vector3()}));
  let previous;
  return time=>{
    knot.updateWorldMatrix(true,false);
    anchor.setFromMatrixPosition(knot.matrixWorld);
    const dt=time-previous,scale=delta.setFromMatrixScale(knot.matrixWorld).y;
    if(!scale)return;
    const moved=anchor.distanceToSquared(last);
    const reset=!(dt>=0&&dt<=.15)||moved>2.25*scale*scale||(dt===0&&moved>1e-10);
    previous=time;
    // Interpolate fast casts across substeps. Seeking the Lab scrubber,
    // respawning and teleporting must not impart an enormous impulse.
    const steps=reset?1:Math.max(1,Math.ceil(dt*90)),h=reset?0:dt/steps;
    const length=cordLength*scale,drag=Math.exp(-5*h);
    for(let i=1;i<=steps;i++){
      pivot.lerpVectors(last,anchor,i/steps);
      for(const {tip,vel} of links){
        if(reset){
          tip.copy(pivot).addScaledVector(down,length);
          vel.set(0,0,0);
        }else if(h){
          vel.multiplyScalar(drag).addScaledVector(down,13*scale*h);
          delta.subVectors(tip,pivot).addScaledVector(vel,h);
          if(delta.lengthSq()<1e-10)delta.copy(down);
          delta.setLength(length);
          vel.copy(pivot).add(delta).sub(tip).multiplyScalar(1/h);
          tip.copy(pivot).add(delta);
        }
        pivot.copy(tip);
      }
    }
    last.copy(anchor);
    knot.getWorldQuaternion(inverse).invert();
    pivot.copy(anchor);
    for(const {node,tip} of links){
      node.position.subVectors(pivot,anchor).applyQuaternion(inverse).divideScalar(scale);
      delta.subVectors(tip,pivot).applyQuaternion(inverse).normalize();
      node.quaternion.setFromUnitVectors(down,delta);
      pivot.copy(tip);
    }
  };
}

function bindRig(g,key) {
  g.modelKey=key;
  g.sockets=Object.create(null);
  g.root.traverse(node=>{
    if(node.name.startsWith('socket.')) g.sockets[node.name.slice(7)]=node;
  });
  // Starshield mounts its blade directly. Other swords have a rotated inner mount.
  function bindBlade(item){
    g.stormFX=item?.getObjectByName('stormFX');
    if(key==='mage'){
      const knot=item?.getObjectByName('staffCord');
      g.swingCord=knot?bindCord(knot):null;
    }
    if(key==='knight'){
      g.bladeAxis=item?.getObjectByName('swordAxis')||item;
      if(g.bladeAxis)g.bladeAxis.userData.temper='blade';
    }
  }
  bindBlade(g.sockets.mainHand?.children[0]);
  g.adjustPose=(state,time=0)=>{
    animateModel(g,key,state,time);
    g.swingCord?.(time);
    if(g.stormFX){
      const hot=state.atkT>0||state.spinUltT>0||state.casting;
      g.stormFX.geometry=lightning((hot?12:0)+Math.floor(time*(hot?22:10))%12);
    }
  };
  if(key==='ranger') {
    g.fitHair=()=>{
      const hood=g.sockets.headwear;
      g.ears.visible=!(hood.visible && hood.children.length);
      g.tail.visible=g.ears.visible;
    };
    g.fitHair();
  }
  if(key==='knight') {
    g.fitHair=()=>{
      const helmet=g.sockets.headwear,h=g.sockets.hair;
      const worn=helmet.visible && helmet.children.length>0;
      h.scale.set(worn?.91:1,worn?.91:1,worn?.93:1);
      h.position.y=worn?.018:0;
    };
    g.fitHair();
  }
  if(g.bowRoot) bindBow(g);

  g.setVisible = (name,visible) => {
    g.sockets[name].visible=visible;
    if(name==='headwear' && g.fitHair) g.fitHair();
  };
  g.equip = (name,item) => {
    const socket=g.sockets[name];
    if(!socket) throw new Error('Unknown socket '+name);
    const old=socket.children[0];
    socket.clear();
    if(item) socket.add(item);
    if(name==='mainHand')bindBlade(item);
    if(name==='offHand' && (key==='ranger'||key==='skeleton')) {
      g.ravenSwap=null;
      g.ravenBlade=item?.getObjectByName('ravenBlade');
      g.bowRoot=item?.getObjectByName('bowRoot')||item||null;
      for(const part of ['nockedArrow','upperString','lowerString','bolt','latch']) g[part]=item?.getObjectByName(part);
      if(g.nockedArrow && g.upperString && g.lowerString) bindBow(g);
      else g.drawBow=null;
    }
    if(name==='headwear' && g.fitHair) g.fitHair();
    return old;
  };
  return g;
}
function bindBow(g) {
  const T=THREE,bow=g.bowRoot,arrow=g.nockedArrow,strings=[g.lowerString,g.upperString];
  const nock=new T.Vector3(), delta=new T.Vector3(), up=new T.Vector3(0,1,0);
  const forward=new T.Vector3(0,0,1),rest=new T.Vector3(0,0,-.21);
  const carry=new T.Vector3(),toBow=new T.Quaternion(),orient=new T.Quaternion();
  g.drawBow=(k,fetch=0)=>{
    if(!bow.parent) return;
    bow.updateWorldMatrix(true,false);g.handR.updateWorldMatrix(true,false);
    nock.setFromMatrixPosition(g.handR.matrixWorld);bow.worldToLocal(nock);
    const carrying=fetch>=.36&&fetch<1;
    arrow.userData.carried=carrying;
    arrow.visible=carrying||k>.025;
    arrow.position.copy(nock);
    nock.lerp(rest,1-k);
    if(!carrying)arrow.position.copy(nock);
    delta.set(-.042,.044,0).sub(arrow.position).normalize();
    if(carrying){
      // Reuse the nocked arrow in the draw hand until it reaches the string.
      // The string stays at rest while the shaft clears the quiver.
      const lift=T.MathUtils.smoothstep(fetch,.36,.68);
      carry.set(.67-.84*lift,-.74+.43*lift,-.16+.94*lift);
      bow.getWorldQuaternion(toBow).invert().multiply(g.torso.getWorldQuaternion(orient));
      carry.applyQuaternion(toBow).normalize();
      delta.lerp(carry,1-T.MathUtils.smoothstep(fetch,.66,.98)).normalize();
    }
    arrow.quaternion.setFromUnitVectors(forward,delta);
    for(const line of strings) {
      delta.subVectors(nock,line.position);line.scale.y=delta.length();line.quaternion.setFromUnitVectors(up,delta.normalize());
    }
  };
}

window.cloneUpgradedModel = function(template) {
  const root=template.root.clone(true),g={root},nodes=new Map();
  root.traverse(o=>{if(o.name) nodes.set(o.name,o);});
  for(const [name,value] of Object.entries(template)) {
    if(name!=='root' && value?.isObject3D) g[name]=nodes.get(name);
  }
  g.guard=template.guard;
  return bindRig(g,template.modelKey);
};
window.buildUpgradedModel = function (key, quality = 'high', tools = window.ModelReference, style = 'base') {
// Cloth, stone, edging and enamel. Monster details use the same construction
// functions as their originals, with the seams and grips of the selected hero.
// Spend the face budget on silhouettes. Four-sided strips and small studs
// suffice on the low tier. Preserve the exact geometry of the reference knight.
const faceted=!(key==='knight' && style==='base');
const monster={
  goblin:[0x783329,0xbde653,0xffbc50,0xa74b25],
  deepOne:[0x164451,0xff9836,0x82f2d5,0x208c91],
  skeleton:[0x493244,0xffb532,0xffebbd,0x922f4f],
  cultist:[0x37214e,0xff7cde,0xd38cff,0x663597],
  lich:[0x343861,0x73ffd1,0xffbc50,0x514585],
  blackKnight:[0x321d36,0xff4048,0xb3acb6,0x504663]
}[style];
const eclipse=style==='eclipse', dawn=style==='dawn', jade=style==='jade', ornate=eclipse||!!monster||dawn||jade||style==='frost'||style===true;
const T = THREE, TAU = Math.PI * 2;
const {P, Gp, toon, M} = tools;
// Low, planar ridges rather than smooth domes. Each face can have its own
// enamel colour. The normal of a front plate always points towards +Z.
function panel(parent,rim,peak,colors,back=false){
  const pts=rim.flat().concat(peak),faces=[],n=rim.length;
  for(let i=0;i<n;i++){
    const j=(i+1)%n,a=rim[i],b=rim[j];
    const cross=(a[0]-peak[0])*(b[1]-peak[1])-(b[0]-peak[0])*(a[1]-peak[1]);
    faces.push(...((cross>0)!==back?[i,j,n]:[j,i,n]));
  }
  const palette=Array.isArray(colors)?colors:[colors];
  for(let i=0;i<palette.length;i++){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    const ix=[];
    for(let j=i;j<n;j+=palette.length)ix.push(...faces.slice(j*3,j*3+3));
    geo.setIndex(ix);
    const flat=geo.toNonIndexed();flat.computeVertexNormals();
    parent.add(new T.Mesh(flat,toon(palette[i])));
  }
}
// Stacked elliptical sections shape a part around its local Y axis. Each row is
// [height, half-width, half-depth, centre Z, centre X]. Bake with its joint.
function form(parent, color, rows, sides = 10, open = false) {
  const n = quality === 'low' ? Math.max(5, Math.ceil(sides * .65)) : quality === 'high' ? sides + 6 : sides;
  const points = [], faces = [];
  for (const [y, w, d = w, z = 0, x = 0] of rows) {
    for (let i = 0; i < n; i++) {
      const a = TAU * i / n;
      points.push(x + w * Math.sin(a), y, z + d * Math.cos(a));
    }
  }
  const last = n * (rows.length - 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < last; k += n) faces.push(k+i, k+j, k+i+n, k+j, k+j+n, k+i+n);
    if (i > 0 && i < n - 1) {
      faces.push(0, j, i);
      if (!open) faces.push(last, last+i, last+j);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  // Flat panels retain the silhouette in the arena's overhead camera.
  const flat = geometry.toNonIndexed(); flat.computeVertexNormals();
  const mesh = new T.Mesh(flat, toon(color)); parent.add(mesh);
  return mesh;
}
function oval(parent, color, x, y, z, w, h, d) {
  const m = P(parent, 'ico', [1, quality === 'low' || (faceted && Math.max(w,h,d)<.046) ? 0 : quality === 'high' && Math.max(w,h,d)>.15 ? 2 : 1], color, x, y, z);
  m.scale.set(w, h, d); return m;
}
const gold = 0xffbc50, leather = 0x683c32, ink = 0x271d30, ivory = 0xffebbd;
// A socket survives baking and item changes. The item origin is its attachment point.
function outfit(g) {
  g.sockets = Object.create(null);
  return g;
}
function slot(g,name,parent,x=0,y=0,z=0) {
  const socket=Gp(parent,x,y,z);
  socket.name='socket.'+name;
  g.sockets[name]=socket;
  const part=Gp(socket); part.name=key+'.'+name;
  return part;
}
// A tapered ribbon of solid facets for locks, feathers, filigree and folded fabric.
function sweep(parent,color,points,sides=6) {
  if(faceted && quality==='low')sides=Math.min(4,sides);
  const path=points.map(p=>new T.Vector3(...p.slice(0,3)));
  const verts=[],indices=[],v=new T.Vector3();
  let across=new T.Vector3(0,0,1);
  for(let i=0;i<path.length;i++) {
    const tangent=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize();
    if(Math.abs(across.dot(tangent))>.98) across.set(0,1,0);
    const side=new T.Vector3().crossVectors(tangent,across).normalize();
    across.crossVectors(side,tangent).normalize();
    const [,,,w,d=w]=points[i];
    for(let j=0;j<sides;j++) {
      const a=j*TAU/sides, k=i*sides+j, next=i*sides+(j+1)%sides;
      v.copy(path[i]).addScaledVector(side,w*Math.sin(a)).addScaledVector(across,d*Math.cos(a));
      verts.push(v.x,v.y,v.z);
      if(i) indices.push(k-sides,next-sides,k,next-sides,next,k);
      if(j>0&&j<sides-1) {
        const base=(path.length-1)*sides;
        if(!i) indices.push(0,j+1,j);
        if(i===path.length-1) indices.push(base,base+j,base+j+1);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3)); geo.setIndex(indices);
  const flat=geo.toNonIndexed(); flat.computeVertexNormals();
  const mesh=new T.Mesh(flat,toon(color));parent.add(mesh);return mesh;
}
function hairstyle(g,base,light,tip) {
  const h=slot(g,'hair',g.head), ranger=key==='ranger', mage=key==='mage';
  form(h,base,[[.36,.358,.336,-.014],[.47,.359,.337,-.012],[.585,.31,.3,-.011],[.69,.18,.17],[.714,.03,.03]],14);
  // Back layers occupy only the rear half of the skull, leaving the cheeks clear.
  form(h,base,[[mage?-.03:.095,.26,.108,-.19],[.21,.349,.181,-.165],[.419,.36,.198,-.156],[.57,.27,.16,-.132]],12);
  for(const s of [-1,1]) {
    for(let i=0;i<3;i++) {
      const x=s*(.303-i*.068),z=.05-i*.133;
      sweep(h,i===1?light:base,[[x,.49,z,.066,.08],[x*1.025,.302,z,.075,.094],[x*1.1,.14,z-.042,.065,.066],[x*1.04,(mage?-.152:.019)+i*.019,z-.086,.006,.007]]);
    }
    sweep(h,light,[[s*.236,.512,.18,.078,.054],[s*.29,.365,.19,.064,.057],[s*.284,.205,.207,.041,.036],[s*.257,mage?.018:.154,.242,.003,.004]]);
  }
  const fringe=ranger?[-.27,-.185,-.091,.004,.099,.205]:[-.233,-.135,-.042,.066,.17,.245];
  fringe.forEach((x,i)=>{
    const z=.347-x*x*.99, shift=x>.09?.071:-.077;
    const y=.366+[.014,.051,.019,.085,.046,.009][i];
    sweep(h,i%2?base:light,[[x-shift,.565,z-.13,.068,.047],[x-shift*.55,.477,z-.029,.097,.04],[x,.403,z,.068,.035],[x+shift*.77,y,z+.002,.004,.003]],7);
    if(i%2===0) sweep(h,tip,[[x-shift*.46,.474,z+.012,.006],[x,.424,z+.036,.014],[x+shift*.44,y+.027,z+.019,.002]],4);
  });
  if(ranger) {
    const tail=Gp(h,0,.25,-.31);g.tail=tail;
    oval(tail,gold,0,.015,-.045,.087,.066,.096);
    sweep(tail,base,[[0,.011,-.09,.075,.062],[.03,-.093,-.179,.13,.094],[.04,-.286,-.208,.112,.074],[.144,-.427,-.155,.008,.006]],9);
    sweep(tail,light,[[.013,-.066,-.226,.03],[.058,-.194,-.278,.054],[.103,-.368,-.213,.006]]);
  }
}
// Paint onto the actual faceted surface. Clip the outline against each
// front-facing triangle in XY, then recover its exact Z on the triangle.
// The tiny layer offsets only keep the depth buffer from merging the colours.
function facePaint(surface){
  surface.updateMatrix();
  const {index,attributes:{position}}=surface.geometry;
  const triangles=[];
  for(let i=0;i<(index||position).count;i+=3){
    const pts=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(position,index?index.getX(i+k):i+k).applyMatrix4(surface.matrix));
    const [a,b,c]=pts;
    const n=new T.Vector3().crossVectors(b.clone().sub(a),c.clone().sub(a));
    if(n.z>1e-8)triangles.push({pts,n});
  }
  function stamp(color,outline,layer=1){
    const vertices=[];
    const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
    const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),t=Math.max(...ys);
    for(const {pts,n} of triangles){
      if(pts.every(v=>v.x<l)||pts.every(v=>v.x>r)||pts.every(v=>v.y<b)||pts.every(v=>v.y>t))continue;
      let poly=outline;
      for(let j=0;j<3&&poly.length;j++){
        const a=pts[j],end=pts[(j+1)%3],next=[];
        const distance=([x,y])=>(end.x-a.x)*(y-a.y)-(end.y-a.y)*(x-a.x);
        let prev=poly[poly.length-1],d=distance(prev);
        for(const cur of poly){
          const e=distance(cur);
          if((d<0)!==(e<0)){
            const u=d/(d-e);
            next.push([prev[0]+(cur[0]-prev[0])*u,prev[1]+(cur[1]-prev[1])*u]);
          }
          if(e>=0)next.push(cur);
          prev=cur;d=e;
        }
        poly=next;
      }
      const a=pts[0];
      for(let i=1;i<poly.length-1;i++)for(const [x,y] of [poly[0],poly[i],poly[i+1]]){
        vertices.push(x,y,a.z+((a.x-x)*n.x+(a.y-y)*n.y)/n.z+layer*.0012);
      }
    }
    if(!vertices.length)return;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,typeof color==='number'?toon(color):color);
    mesh.userData.faceLayer=layer;
    surface.parent.add(mesh);
  }
  function spot(color,x,y,rx,ry,layer=1,tilt=0){
    const count=quality==='low'||rx<.02?8:12;
    stamp(color,Array.from({length:count},(_,i)=>{
      const a=i*TAU/count,u=rx*Math.cos(a);
      return [x+u,y+ry*Math.sin(a)+tilt*u];
    }),layer);
  }
  return {spot,stamp};
}
function humanoid(o) {
  // Shape the face inside the existing helmet envelope. Never scale the
  // head joint, which also carries equipment, hair and camera targets.
  const portrait=['knight','ranger','mage','priest','seraya'].includes(key);
  if(ornate && ['knight','ranger','mage'].includes(key))
    o={...o,boot:fabric,cuff:enamel,shin:enamel,belt:fabric,trim:edge};
  const w = o.bulk || 1, dz = o.depth || 1, boot = o.boot || leather, cuff = o.cuff || boot;
  const root = new T.Group(); root.rotation.order = 'YXZ'; root.scale.setScalar(o.s || 1);
  const body = Gp(root, 0, .8), inner = Gp(body, 0, -.8);
  const hips = Gp(inner, 0, .48), torso = Gp(inner, 0, .48), head = Gp(torso, 0, .5, .035);
  head.scale.setScalar(o.head || 1.065);
  const g=outfit({root,body,inner,hips,torso,head});
  const belt=slot(g,'belt',torso);
  form(hips, o.bottom, [[-.115,.22*w,.15*dz],[-.065,.275*w,.19*dz],[.09,.235*w,.17*dz]]);
  form(torso, o.top, [[-.04,.26*w,.18*dz],[.16,.26*w,.19*dz],[.34,.32*w,.225*dz],[.42,.295*w,.195*dz],[.5,.145*w,.135*dz]]);
  form(belt, o.belt || leather, [[.015,.278*w,.204*dz],[.112,.273*w,.202*dz]]);
  P(belt,'box',[.135,.096,.035],o.trim || gold,0,.064,.205*dz);
  if (quality !== 'low') {
    P(belt,'box',[.078,.044,.015],leather,0,.064,.227*dz);
    oval(belt,boot,.206*w,.05,.135*dz,.085,.09,.067);
    oval(belt,o.trim || gold,.214*w,.063,.2*dz,.021,.021,.014);
  }
  const skin=form(head,o.skin,portrait?
    [[0,.154,.179,.054],[.061,.243,.253,.048],[.168,.297,.313,.011],[.39,.314,.32],[.53,.294,.279],[.625,.19,.18],[.655,.055,.055]]:
    [[0,.14,.16,.045],[.07,.265,.256,.035],[.19,.335,.31,.015],[.38,.346,.32],[.53,.305,.28],[.625,.19,.18],[.655,.055,.055]],12);
  if(portrait)form(torso,o.skin,[[.414,.116,.118],[.556,.121,.124]],8);
  const leg = sx => {
    const up = Gp(hips,sx*.146*w,0), lo = Gp(up,0,-.235);
    if(key==='knight')slot(g,sx>0?'thighL':'thighR',up);
    form(up,o.bottom,[[-.28,.097*w,.104],[-.16,.119*w,.125],[-.045,.132*w,.135]],8);
    // Keep the limb under the wearable so swapping a boot or cuff leaves no gaps.
    form(lo,o.bottom,[[-.195,.081*w,.085],[.008,.096*w,.098]],6);
    oval(lo,o.skin,0,-.2,.047,.091*w,.047,.131);
    const shoe=slot(g,sx>0?'bootL':'bootR',lo);
    if(ornate){
      // Broad heel and clipped toe. These sections clear the existing foot.
      const toe=[[0,1],[.76,.83],[1,.45],[.93,-.71],[.6,-1],[-.6,-1],[-.93,-.71],[-1,.45],[-.76,.83]];
      folded(shoe,toe,[[-.245,.129,.191,.078],[-.181,.14,.201,.079],[-.11,.129,.148,.037],[-.065,.116,.122]],[enamel,fabric,fabric,fabric,fabric,fabric,fabric,fabric,enamel]);
      folded(shoe,plateCut,[[-.092,.124,.134],[.013,.136,.145],[.044,.109,.119]],[enamel,fabric,enamel,fabric,fabric]);
      folded(shoe,toe,[[-.25,.132,.193,.078],[-.221,.139,.202,.079]],[ink]);
      panel(shoe,[[-.107,-.157,.207],[0,-.111,.191],[.107,-.157,.207],[.081,-.199,.26],[0,-.214,.288],[-.081,-.199,.26]],
        [0,-.167,.285],[enamel,enamel,fabric,edge,edge,fabric]);
      return [up,lo];
    }
    form(shoe,boot,[[-.245,.107*w,.15,.052],[-.186,.132*w,.195,.068],[-.12,.118*w,.177,.06],[-.073,.109*w,.115],[.028,.124*w,.127]],8);
    form(shoe,o.shin || cuff,[[-.072,.124*w,.131],[.01,.137*w,.14],[.045,.111*w,.117]],8);
    if (quality !== 'low') form(shoe,ink,[[-.25,.118*w,.171,.062],[-.213,.129*w,.19,.065]],8);
    return [up,lo];
  };
  const arm = sx => {
    const up = Gp(torso,sx*(.296*w+.085),.386), lo = Gp(up,0,-.226), hand = Gp(lo,0,-.212);
    form(up,o.sleeve || o.top,[[-.28,.081*w,.091*w],[-.14,.098*w,.108*w],[.02,.122*w,.132*w],[.088,.073*w,.078*w]],8);
    form(lo,o.skin,[[-.185,.064*w,.068],[-.03,.084*w,.081]],6);
    const bracer=slot(g,sx>0?'bracerL':'bracerR',lo);
    form(bracer,cuff,[[-.183,.093*w,.097*w],[-.07,.112*w,.12*w],[.025,.09*w,.095*w]],8);
    if(ornate){
      panel(bracer,[[-.105,.026,.071],[0,.063,.106],[.105,.026,.071],[.068,-.163,.087],[0,-.196,.132],[-.068,-.163,.087]],
        [0,-.052,.148],[edge,enamel,fabric,enamel,edge,fabric]);
    }
    form(bracer,o.trim || o.belt || leather,[[-.155,.104*w,.107*w],[-.116,.11*w,.115*w]],8);
    const palm=Gp(hand),glove=o.glove||o.skin;
    palm.name='palm';
    oval(palm,glove,0,0,0,.092*w,.089*w,.103*w);
    if (quality !== 'low') {
      for(let i=-1;i<=1;i++) oval(palm,glove,-sx*.033*w,-.044*w,i*.052*w,.066*w,.047*w,.036*w);
      oval(palm,glove,-sx*.075*w,.026*w,.033*w,.042*w,.044*w,.063*w).rotation.x=-.37;
      for(let i=-1;i<=1;i++) P(bracer,'oct',[.018],o.trim||gold,sx*.085*w,-.124,i*.049);
    }
    return [up,lo,hand];
  };
  const [legL,kneeL] = leg(1), [legR,kneeR] = leg(-1);
  const [armL,foreL,handL] = arm(1), [armR,foreR,handR] = arm(-1);
  const paint=facePaint(skin);
  for (const sx of [-1,1]) {
    const x = sx*(portrait?.124:.136);
    if(o.socket)paint.spot(o.socket,x,.269,o.sentry?.111:.095,portrait?.075:.092,1,sx*.16);
    if(key!=='sapper'){
      const tilt=o.sentry||o.socket?sx*.22:0;
      paint.spot(o.eye??ink,x,.264,o.sentry?.063:.038,o.sentry?.032:portrait?.063:.057,o.socket?2:1,tilt);
      if(quality!=='low'&&!o.sentry)paint.spot(0xfff7dc,x-.01,.29,.01,.012,o.socket?3:2);
    }
    if (!o.socket||key==='seraya'){
      const y=portrait?.349:.363,rise=key==='mage'||key==='priest'?.009:.027;
      const line=[[.053,y-.016],[.147,y+rise-.012],[.208,y+rise],[.141,y+rise+.014],[.053,y+.005]];
      const brow=line.map(([u,v])=>[sx*u,v]);
      paint.stamp(o.brow||leather,sx<0?brow.reverse():brow,o.socket?3:2);
    }
    if (!o.socket) {
      oval(head,o.skin,sx*(portrait?.309:.331),.216,0,.055,.08,.063);
    }
  }
  if (!o.socket && !portrait) oval(head,o.skin,0,.195,.321,.044,.037,.041);
  if(!o.socket) {
    const expression=o.smile??(key==='ranger'?.012:key==='mage'?(portrait?.013:.004):-.006);
    sweep(head,0x793e34,[[-.062,.13,.302,.004],[0,.13-expression,.315,.009],[.062,.13,.302,.004]],5);
  }
  return Object.assign(g,{armL,armR,foreL,foreR,handL,handR,legL,legR,kneeL,kneeR});
}
// Shared seams and attachment points keep the different silhouettes interchangeable.
const [fabric,gem,edge,enamel]=eclipse?[0x191735,0x84ffe9,0xffdf9d,0x5844a1]:monster || (dawn ? [0x952538,0xff9d21,0xffec98,0xd95b22] :
  jade ? [0x103e42,0x9dfacc,0xffda80,0x178878] : [0x233465,0x76e6ef,0xd9f7ff,0x345ca3]);
function crest(parent,x,y,z,size) {
  if(eclipse) {
    // An open gold crescent cradles the last star of the Moonwell.
    const arc=[];
    for(let i=0;i<=10;i++){
      const a=(.28+i*.144)*Math.PI;
      arc.push([x+Math.cos(a)*size*.77,y+Math.sin(a)*size*.77,z,size*(.018+.195*Math.sin(Math.PI*i/10)),size*.1]);
    }
    sweep(parent,edge,arc);
    P(parent,'oct',[size*.69],gem,x+size*.22,y,z).scale.set(.48,1,.39);
    P(parent,'oct',[size*.51],gem,x+size*.22,y,z).scale.set(1,.29,.31);
    return;
  }
  if(monster) {
    const badge=Gp(parent,x,y,z);badge.scale.setScalar(size);
    if(style==='skeleton') {
      const skull=facePaint(oval(badge,ivory,0,.13,0,.78,.71,.32));
      for(const side of [-1,1]) skull.spot(ink,side*.3,.16,.188,.244,4);
      for(let i=-1;i<=1;i++) P(badge,'box',[.24,.48,.32],ivory,i*.29,-.53,0);
    } else if(style==='cultist') {
      P(badge,'torus',[.76,.105,5,14],edge);
      P(badge,'oct',[.83],gem).scale.set(.49,1,.39);
    } else if(style==='deepOne') {
      for(let i=-1;i<=1;i++) P(badge,'oct',[.94],i?edge:gem,i*.38,-Math.abs(i)*.13,0,0,0,-i*.51).scale.set(.29,1,.24);
    } else if(style==='goblin') {
      P(badge,'cyl',[.76,.76,.32,8],edge,0,0,0,Math.PI/2);
      P(badge,'box',[.48,.48,.12],fabric,0,0,.16);
    } else {
      P(badge,'oct',[1],edge).scale.set(.71,1,.31);
      P(badge,'oct',[.73],gem,0,0,.19).scale.set(.62,1,.34);
      for(const side of [-1,1]) sweep(badge,edge,[[side*.42,0,0,.18],[side*.81,.36,0,.14],[side*.87,.88,0,.01]]);
    }
    return;
  }
  if(dawn) {
    for(let i=0;i<4;i++) P(parent,'oct',[size],edge,x,y,z,0,0,i*Math.PI/4).scale.set(.21,1,.17);
    oval(parent,gem,x,y,z,size*.57,size*.57,size*.35);return;
  }
  if(jade) {
    for(const side of [-1,1]) P(parent,'oct',[size],edge,x+side*size*.36,y,z,0,0,-side*.58).scale.set(.28,.88,.21);
    P(parent,'oct',[size],gem,x,y-size*.13,z).scale.set(.36,.91,.36);return;
  }
  P(parent,'oct',[size],edge,x,y,z).scale.set(.43,1,.29);
  P(parent,'oct',[size],gem,x,y,z).scale.set(.82,.32,.32);
}
// Two-sided, joined folds. The top follows the shoulder seam, while the bottom
// kicks back from the running legs. Keep both surfaces on the cape socket.
function pleats(c,w,len,colors,trim=null,cut=0){
  const n=6;
  const point=(i,top)=>{
    const u=(i-3)/3;
    return top?[u*w*.65,.028,-.057+u*u*.047]:
      [u*w,-len+Math.abs(u)*.057+cut*(i%2),-.255+u*u*.052];
  };
  for(let i=0;i<n;i++){
    const a=point(i,true),b=point(i+1,true),d=point(i,false),e=point(i+1,false);
    const peak=[(a[0]+b[0]+d[0]+e[0])*.25,-len*.44,-.231+.008*(i-2.5)**2];
    panel(c,[a,b,e,d],peak,colors,true);
    panel(c,[a,b,e,d],peak,colors[0]);
    if(trim){
      const lift=([x,y,z],v)=>[x*(1-v*.44),y+v*len,z+v*.12-.012];
      panel(c,[lift(d,0),lift(e,0),lift(e,.064),lift(d,.064)],
        [(e[0]+d[0])*.493,(e[1]+d[1])*.5+.032*len,(e[2]+d[2])*.5-.02],trim,true);
    }
  }
}
// Match the shoulder outline to the weapon. Broad lames on the knight,
// shorter ones on the bow arm, and embroidered points on a robe collar.
function shoulderDetail(part,s,width){
  const x=t=>s*width*t;
  if(style==='goblin'){
    P(part,'box',[width*.83,.154,.265],fabric,x(.79),.047,0,0,0,-s*.21);
    for(const y of [-.017,.093])P(part,'oct',[.038],edge,x(.99),y,.141);
    return;
  }
  const [reach,height,layers]={
    frost:[1.26,.235,2],dawn:[1.35,.201,3],jade:[1.47,.193,3],deepOne:[1.39,.169,2],
    skeleton:[1.35,.218,1],cultist:[1.13,.242,1],lich:[1.25,.254,3],
    blackKnight:[1.44,.234,2],eclipse:[1.32,.246,2]
  }[style];
  for(let i=0;i<layers;i++){
    const z=.044+i*.037,base=.025-i*.037;
    const tip=x(reach+i*(jade?.092:.062)),h=height-i*.089;
    const outline=[[x(.169),base,z],[x(.59),base+.091,z],[tip,h,z-.11],[x(.927),base-.035,z],[x(.48),base-.077,z]];
    const col=i===0?edge:i===1?enamel:gem;
    panel(part,outline,[x(.728),base+.045,z+.048],[fabric,col,col,edge,enamel]);
    panel(part,outline,[x(.728),base+.045,z-.114],[fabric,col,enamel,fabric,enamel],true);
  }
}
function pauldron(part,s,w,colors,rim){
  if(ornate){
    shoulderDetail(part,s,w);
    // Rear lames echo the front cut, with the ridge visible over a cape.
    const back=[[s*w*-.49,.086,-.087],[s*w*.36,.139,-.128],[s*w*1.04,.001,-.092],
      [s*w*.87,-.107,-.166],[s*w*.34,-.179,-.16],[-s*w*.32,-.102,-.154]];
    panel(part,back,[s*w*.29,-.006,-.231],[enamel,fabric,enamel,fabric,enamel,fabric],true);
    sweep(part,rim,back.slice(2).map(([x,y,z],i)=>[x,y,z-.005,i===2?.022:.009]),4);
  }
  for(let i=0;i<2;i++){
    const y=i*.092-.06,z=.193-i*.012;
    const outline=[[0,.124,.086],[.81,.05,.071],[1,-.54,.105],[.48,-.68,.182],[-.41,-.47,.162],[-.55,-.014,.096]];
    const edge=outline.map(([x,t,d])=>[s*w*x,y+t*.14,d]);
    panel(part,edge,[s*w*.28,y-.019,z+.023],colors);
    panel(part,edge,[s*w*.26,y+.05,-.096],colors[0],true);
    const line=edge.slice(2,5).map(([x,t,d])=>[x,t,d+.007,.014]);
    sweep(part,rim,line,4);
  }
}
// Sew the brim to the back as one peaked cowl. Each section runs from
// forehead to chin, with the crown and bottom shared by the two halves.
function scoutHood(h){
  // Heavy canvas pulled from the peak towards a hanging point at the nape.
  const rim=[[0,.569,.439],[.211,.513,.399],[.314,.407,.352],[.309,.14,.299],[.192,.042,.258],[0,.001,.248]];
  const tip=style==='goblin'?-.568:style==='cultist'||eclipse?-.761:-.696;
  const bands=[rim,
    [[0,.724,.309],[.239,.601,.302],[.385,.45,.225],[.381,.125,.177],[.27,-.022,.16],[0,-.053,.147]],
    [[0,.83,-.095],[.237,.69,-.071],[.393,.489,-.037],[.387,.103,-.021],[.269,-.034,-.038],[0,-.057,-.048]],
    [[0,.734,-.378],[.176,.617,-.36],[.329,.449,-.311],[.363,.158,-.255],[.241,.027,-.298],[0,-.042,-.322]],
    [[0,.461,tip],[.108,.453,-.557],[.166,.387,-.496],[.22,.231,-.427],[.099,.097,-.418],[0,.049,-.445]]];
  for(const s of [-1,1]){
    const point=([x,y,z])=>[s*x,y,z];
    const colors=ornate?[enamel,fabric,enamel,fabric,ink]:[0x63983c,0x508232,0x31632e,0x20432b,0x173a29];
    for(let j=0;j<bands.length-1;j++)for(let i=0;i<rim.length-1;i++){
      const quad=[bands[j][i],bands[j][i+1],bands[j+1][i+1],bands[j+1][i]].map(point);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(quad.flat(),3));
      geo.setIndex(s>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]);
      const flat=geo.toNonIndexed();flat.computeVertexNormals();
      h.add(new T.Mesh(flat,toon(colors[i])));
    }
    panel(h,bands[4].map(point),[s*.071,.305,tip+.019],ornate?[enamel,fabric,enamel,fabric]:[0x46772e,0x38672b,0x245329,0x204627],true);
    const welt=ornate?edge:0x96b357;
    sweep(h,ornate?fabric:0x182a1d,rim.map(v=>[...point(v),.027]),5);
    sweep(h,welt,rim.map(([x,y,z])=>[s*x,y+.012,z+.024,.012]),4);
    // A broad turned fold runs behind the ear. Wrap the lining over the back.
    const pleat=[[s*.365,.396,-.217],[s*.248,.534,-.421],[0,.472,tip-.012],
      [s*.058,.172,tip+.01],[s*.185,.235,-.513],[s*.32,.275,-.374]];
    panel(h,pleat,[s*.165,.343,-.581],[colors[1],colors[0],colors[1],colors[2],colors[2],colors[0]],true);
    sweep(h,welt,[[s*.389,.39,-.199,.004],[s*.315,.279,-.382,.014],[s*.181,.238,-.525,.018],[s*.058,.171,tip,.003]],4);
    panel(h,[[s*.284,.482,.338],[s*.381,.399,.23],[s*.422,.169,.113],[s*.329,.014,.252],[s*.306,.148,.308]],
      [s*.371,.245,.267],[colors[1],colors[2],colors[1],colors[0],colors[2]]);
  }
}
function hunterKit(g,hoodPart,strap){
  const hide=ornate?enamel:0x86462c,shadow=ornate?fabric:0x522d22,rim=ornate?edge:0xd99149;
  const tunic=ornate?fabric:0x315e34,leaf=ornate?gem:0x72a844;
  const hair=g.sockets.hair.children[0];
  // Short swept fringe and angular chin beard. Both stay when the hood is removed.
  for(const s of [-1,1]){
    panel(hair,[[0,.13,.312],[s*.089,.143,.315],[s*.164,.113,.293],[s*.246,.142,.211],
      [s*.214,.048,.226],[s*.093,-.009,.221],[0,-.036,.247]],
      [s*.075,.069,.333],[0x64321f,0x793e22,0x562817,0x542817,0x45221a,0x693421,0x7a3922]);
    panel(hair,[[0,.146,.329],[s*.075,.153,.32],[s*.128,.11,.322],[s*.077,.114,.331],[0,.132,.337]],
      [s*.062,.134,.35],[0x69351f,0x894628]);
    panel(hair,[[0,.128,.342],[s*.067,.124,.34],[s*.073,.089,.342],[0,.07,.345]],
      [s*.031,.102,.35],0xe9a26c);
    panel(hair,[[0,.116,.354],[s*.061,.115,.349],[s*.033,.102,.354],[0,.102,.355]],
      [s*.018,.11,.358],0x4a2620);
    if(ornate){
      // Layer the hip guards below the crossed straps.
      panel(strap,[[s*.083,.089,.231],[s*.303,.106,.133],[s*.368,-.121,.144],[s*.164,-.206,.246]],
        [s*.256,-.058,.239],[shadow,hide,rim,hide]);
      sweep(strap,rim,[[s*.086,.038,.245,.009],[s*.161,-.165,.256,.013],[s*.35,-.111,.165,.008]],4);
    }
    panel(strap,[[0,.355,.257],[s*.308,.31,.117],[s*.264,.071,.132],[s*.318,-.134,.169],[s*.076,-.174,.238],[0,.031,.245]],
      [s*.131,.128,.253],[tunic,shadow,tunic,0x68462b,tunic,tunic]);
    const pad=g.sockets[s>0?'shoulderL':'shoulderR'].children[0];
    pauldron(pad,s,.197,[hide,shadow,hide,0x985933,hide,shadow],rim);
    const boot=g.sockets[s>0?'bootL':'bootR'].children[0];
    panel(boot,[[-.129,.011,.129],[.129,.011,.129],[.077,-.146,.159],[0,-.172,.208],[-.077,-.146,.159]],
      [0,-.053,.176],[hide,shadow,hide,0x9f6239,hide]);
  }
  scoutHood(hoodPart);
  if(!ornate){
    // Cut feather with a raised spine, readable from both sides.
    const edge=[[-.292,.442,.214],[-.382,.741,.113],[-.428,.665,.136],[-.434,.815,.085],
      [-.656,1.014,-.031],[-.62,.794,.029],[-.537,.761,.064],[-.608,.746,.059],[-.503,.561,.15]];
    panel(hoodPart,edge,[-.482,.72,.145],[0xffedb5,0xdfb776,0xfff5ce,0xfff9e6,0xeee0b6,0xe5cc93,0xfff1c3,0xf8edcb,0xd5b87e]);
    panel(hoodPart,edge,[-.482,.72,.054],[0xeaddae,0xfff7ce,0xd6b877,0xfff9e1],true);
    sweep(hoodPart,0xba8444,[[-.28,.402,.273,.014],[-.47,.716,.147,.014],[-.655,1.013,-.027,.002]],4);
  }
  form(strap,tunic,[[-.124,.321,.224],[.078,.292,.221],[.321,.349,.249]],8);
  for(const s of [-1,1]){
    const dz=s>0?.018:0;
    sweep(strap,shadow,[[s*.303,.38,.144,.046],[s*.153,.286,.237+dz,.051],[0,.221,.272+dz,.05],[-s*.239,.132,.193+dz,.037]],5);
    sweep(strap,hide,[[s*.301,.381,.155,.036],[s*.149,.289,.263+dz,.043],[0,.224,.301+dz,.038],[-s*.237,.137,.217+dz,.028]],5);
  }
  P(strap,'box',[.121,.119,.038],rim,0,.225,.35,0,0,.785);
  P(strap,'box',[.072,.073,.02],shadow,0,.225,.376,0,0,.785);
  const belt=g.sockets.belt.children[0];
  form(belt,shadow,[[.012,.308,.252],[.123,.306,.253]],10);
  P(belt,'box',[.148,.107,.034],gold,0,.066,.26);
  P(belt,'box',[.09,.061,.02],hide,0,.066,.283);
  P(belt,'box',[.055,.014,.018],leaf,.027,.067,.297);
}
function brim(hat,cloth,light,under,accent){
  // Tilted brim, turned up on the right, closed underside.
  const ring=(i,r,y)=>{
    const a=i*TAU/16;
    if(ornate&&i%2&&r>.5)r*=.884;
    return [Math.sin(a)*r,y+r*(.119*Math.sin(a+.7)+.043*Math.sin(3*a)),Math.cos(a)*r*.936];
  };
  const tri=(a,b,c,color,flip)=>{
    const pts=(flip?[a,c,b]:[a,b,c]).flat(),geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.computeVertexNormals();
    hat.add(new T.Mesh(geo,toon(color)));
  };
  for(let i=0;i<16;i++){
    const a=ring(i,.621,.012),b=ring(i+1,.621,.012),c=ring(i,.62,-.027),d=ring(i+1,.62,-.027);
    const e=ring(i,.348,.113),f=ring(i+1,.348,.113);
    tri(a,b,e,i%3?cloth:accent);tri(b,f,e,cloth);
    tri(c,d,[0,.071,0],under,true);
    tri(a,c,b,light);tri(c,d,b,light);
  }
}
function spellHat(hat){
  const ink=0x302043,cloth=0x523673,light=0x765598;
  brim(hat,cloth,light,ink,0x664688);
  form(hat,cloth,[[.04,.362,.345],[.231,.338,.319],[.424,.252,.22,-.017,-.025],
    [.562,.163,.151,-.056,-.126],[.637,.041,.049,-.064,-.195]],10);
  sweep(hat,cloth,[[-.098,.467,-.046,.132],[-.23,.526,-.068,.138],[-.36,.444,-.072,.084],[-.5,.332,.004,.003]],6);
  panel(hat,[[-.465,.362,-.016],[-.368,.562,-.002],[-.18,.65,-.057],[-.015,.471,.173],[-.211,.394,.064]],
    [-.241,.502,.125],[0x664488,light,0x674987,cloth,ink]);
  form(hat,0x673b2a,[[.116,.403,.39],[.247,.353,.337]],12);
  form(hat,0x985c39,[[.217,.369,.352],[.247,.358,.34]],12);
  for(const z of [-1,1]){
    P(hat,'box',[.203,.163,.054],gold,.134,.19,z*.336,-z*.39,.32*z,.17);
    P(hat,'box',[.137,.092,.054],0x582c20,.142,.201,z*.364,-z*.39,.32*z,.17);
    P(hat,'box',[.072,.018,.037],0xffdf85,.11,.204,z*.392,-z*.39,.32*z,.17);
  }
}
function spellKit(g){
  const hair=g.sockets.hair.children[0],robe=g.sockets.skirt.children[0],neck=g.sockets.mantle.children[0];
  const cloth=ornate?enamel:0x573779,hem=ornate?edge:0xf4b65b,dark=ornate?fabric:0x35214e;
  const belt=g.sockets.belt.children[0];
  for(const s of [-1,1]){
    if(ornate){
      const ends=dawn||eclipse?.451:jade||style==='deepOne'?.505:.385;
      panel(robe,[[s*.173,-.013,.198],[s*.334,-.153,.176],[s*.46,-ends,.21],[s*.242,-.322,.311]],
        [s*.339,-.247,.291],[dark,cloth,hem,dark]);
      sweep(robe,hem,[[s*.302,-.135,.213,.009],[s*.363,-.295,.273,.017],[s*.46,-ends,.213,.005]],4);
      if(!monster||style==='lich'||style==='cultist'){
        sweep(neck,cloth,[[s*.228,.387,.159,.07],[s*.409,.413,.048,.089],[s*.524,.5,-.055,.003]],4);
        P(neck,'oct',[.073],gem,s*.436,.321,.155).scale.set(.5,1,.4);
      }
    }
    // Locks alternate in depth so their edges stay legible at chase-camera scale.
    sweep(hair,0x392141,[[s*.247,.473,.092,.082],[s*.33,.298,.136,.081],[s*.349,.085,.138,.075],
      [s*.416,-.035,.038,.078],[s*.348,-.14,-.036,.059],[s*.403,-.218,-.087,.004]],6);
    sweep(hair,0x633565,[[s*.281,.431,.178,.031],[s*.299,.249,.228,.037],[s*.332,.111,.207,.029],[s*.381,.042,.108,.002]],5);
    for(let i=0;i<2;i++){
      const x=s*(.085+.149*i);
      sweep(hair,i?0x48204e:0x522856,[[x,.434,-.176,.121],[x*.96,.179,-.306,.141],
        [x*1.29,.02,-.293,.129],[x*.95,-.122,-.382,.103],[x*1.436,-.29+i*.051,-.322,.003]],6);
    }
    panel(neck,[[0,.33,.347],[s*.297,.512,.14],[s*.444,.284,.101],[s*.206,.244,.29]],
      [s*.233,.384,.278],[dark,cloth,dark,cloth]);
    sweep(neck,hem,[[0,.324,.356,.015],[s*.212,.237,.295,.022],[s*.444,.283,.121,.017]],4);
    const cuff=g.sockets[s>0?'bracerL':'bracerR'].children[0];
    form(cuff,dark,[[-.187,.167],[-.057,.126],[.018,.106]],7);
    form(cuff,hem,[[-.19,.169],[-.153,.164]],7);
    panel(robe,[[0,.028,.21],[s*.263,.021,.121],[s*.411,-.314,.185],[s*.126,-.376,.337]],
      [s*.165,-.203,.289],[cloth,dark,cloth,cloth]);
    sweep(robe,hem,[[s*.111,-.377,.353,.017],[s*.329,-.35,.267,.024],[s*.404,-.321,.192,.014]],4);
    sweep(robe,hem,[[s*.075,.002,.234,.011],[s*.147,-.375,.338,.016],[0,-.446,.377,.011]],4);
    sweep(robe,hem,[[s*.236,-.366,.317,.014],[s*.272,-.279,.291,.012],[s*.317,-.341,.266,.012]],4);
  }
  panel(robe,[[-.074,.003,.242],[.074,.003,.242],[.14,-.368,.345],[0,-.437,.374],[-.14,-.368,.345]],
    [0,-.199,.331],ornate?[dark,cloth,dark,cloth,dark]:[cloth,cloth,0x8756a3,cloth,0x744898]);
  if(ornate){
    P(robe,'oct',[.098],hem,0,-.27,.354).scale.set(.63,1,.21);
    P(robe,'oct',[.071],gem,0,-.27,.368).scale.set(.57,1,.21);
  }
  P(neck,'box',[.113,.113,.032],hem,0,.346,.359,0,0,.785);
  P(neck,'oct',[.054],ornate?gem:0xff912c,0,.346,.396);
  form(belt,0x533022,[[.016,.288,.224],[.113,.291,.228]],10);
  P(belt,'box',[.141,.114,.034],hem,0,.068,.234);
  P(belt,'box',[.08,.06,.02],leather,0,.068,.259);
}
// Front and back share the same creases. Vary the cut of the hem without
// moving the mantle anchor or reaching lower than the boots.
function cutCape(c,width){
  const lengths={
    frost:[.48,.677,.734,.859],dawn:[.701,.77,.801,.806],
    goblin:[.621,.721,.721,.721],cultist:[.573,.827,.747,.607],
    lich:[.852,.659,.805,.91],blackKnight:[.874,.691,.621,.773],eclipse:[.811,.657,.738,.922]
  }[style]||[.673,.72,.82,.86];
  const hem=i=>{
    const n=i-3;
    return [n*width*.35,-lengths[3-Math.abs(n)],-.235+(i%2?.025:-.015)+n*n*.007];
  };
  const neck=i=>[(i-3)*width*.221,.031,-.068+.005*(i-3)**2];
  for(let i=0;i<6;i++){
    const a=neck(i),b=neck(i+1),d=hem(i),e=hem(i+1);
    const peak=[(a[0]+b[0]+d[0]+e[0])/4,-.374,-.187+.008*(i-2.5)**2];
    panel(c,[a,b,e,d],peak,[fabric,fabric,enamel,fabric],true);
    panel(c,[a,b,e,d],peak,fabric);
    const lift=([x,y,z])=>[x*.984,y+.031,z-.009];
    panel(c,[d,e,lift(e),lift(d)],[(d[0]+e[0])/2,(d[1]+e[1])/2+.015,(d[2]+e[2])/2-.009],edge,true);
  }
  for(const s of [-1,1]){
    const end=hem(s>0?6:0);
    sweep(c,edge,[[s*width*.65,.017,-.024,.014],[s*width*.821,-.296,-.112,.018],[...end,.017]],4);
    sweep(c,enamel,[[s*.196,.009,-.079,.026],[s*.155,-.232,-.181,.049],[s*.086,-.516,-.248,.004]],4);
    if(key==='knight'){
      sweep(c,edge,[[s*.247,-.078,-.126,.007],[s*.248,-.42,-.222,.012],[0,-.643,-.27,.006]],4);
    }else if(key==='mage'){
      P(c,'oct',[.095],gem,s*.265,-.487,-.226).scale.set(.33,1,.28);
    }
    if(eclipse)sweep(c,gem,[[s*.089,-.619,-.247,.006],[s*.215,-.381,-.207,.026],[s*.331,-.114,-.129,.004]],4);
  }
  const badge=Gp(c,0,-.381,-.219);badge.rotation.y=Math.PI;
  crest(badge,0,0,0,.18);
}
function cape(g, cloth, hem, width = .38, depth = .22) {
  const c=slot(g,'cape',g.torso,0,.4,-depth);
  if(ornate){
    // The quiver sits behind a short travelling cape. A mage's mantle
    // flares out above the skirt, the knight keeps a long heraldic back.
    if(key==='ranger')c.scale.set(.91,.83,1);
    if(key==='mage')c.scale.set(1.08,.7,1);
  }
  if(ornate&&!jade&&style!=='deepOne'&&style!=='skeleton'){
    cutCape(c,width);return;
  }
  if(eclipse) {
    form(c,fabric,[[-.92,.015,.019,-.256],[-.63,width,.048,-.177],[-.33,width*1.14,.075,-.107],[.04,width*.72,.069,-.01]]);
    for(const side of [-1,1]){
      sweep(c,enamel,[[side*.22,.01,-.04,.07],[side*width,-.26,-.135,.133],[side*width*1.12,-.6,-.212,.081],[side*width*.87,-.82,-.277,.003]]);
      sweep(c,edge,[[side*.22,.01,-.108,.008],[side*width*.78,-.29,-.207,.017],[side*width*.75,-.59,-.241,.019],[0,-.91,-.28,.005]]);
      for(let i=0;i<3;i++)P(c,'oct',[.022],gem,side*(.095+i*.046),-.69+i*.058,-.266).scale.set(.61,1.58,.44);
    }
    const badge=Gp(c,0,-.384,-.235);badge.rotation.y=Math.PI;
    crest(badge,0,0,0,.207);
    return;
  }
  if(jade || style==='deepOne' || style==='skeleton') {
    // Overlapping flight feathers with a scalloped hem.
    form(c,fabric,[[-.57,width,.045,-.16],[-.27,width,.086,-.092],[.04,width*.7,.069,-.01]]);
    for(let i=-2;i<=2;i++) {
      const x=i*width*.39, y=style==='deepOne'?-.678-Math.abs(i)*.092:
        style==='skeleton'?-.847+(i%2?.158:.008):-.87+Math.abs(i)*.077;
      panel(c,[[x*.36,-.019,-.054],[x+.079,-.374,-.204],[x*1.26,y,-.25],[x-.079,-.374,-.204]],
        [x,-.397,-.253],[fabric,edge,enamel,fabric],true);
      sweep(c,i%2?enamel:fabric,[[x*.42,.016,-.06,.054],[x,-.35,-.177,.108,.041],[x*1.08,y+.17,-.213,.098,.025],[x*1.26,y,-.25,.003]]);
      sweep(c,edge,[[x*.7,-.18,-.156,.006],[x,-.39,-.218,.013],[x*1.21,y+.044,-.266,.003]]);
    }
    const badge=Gp(c,0,-.31,-.228);badge.rotation.y=Math.PI;
    crest(badge,0,0,0,.15);return;
  }
  if(ornate) {
    form(c,fabric,[[-.81,.04,.019,-.203],[-.65,width,.053,-.167],[-.39,width*1.09,.077,-.112],[.04,width*.7,.069,-.01]]);
    for(const s of [-1,1]) {
      sweep(c,gem,[[0,-.799,-.22,.016],[s*width*.89,-.65,-.197,.024],[s*width,-.39,-.14,.018],[s*width*.6,.018,-.038,.013]]);
      sweep(c,enamel,[[0,-.675,-.222,.008],[s*.185,-.409,-.189,.042],[s*.116,-.111,-.114,.048],[0,.015,-.078,.016]]);
    }
    if(dawn||style==='cultist') P(c,'torus',[.19,.017,5,20],edge,0,-.424,-.199,.2);
    const badge=Gp(c,0,-.424,-.21);badge.rotation.y=Math.PI;
    crest(badge,0,0,0,.183);
    return;
  }
  if(key==='mage'){
    pleats(c,.356,.403,[0x37244f,0x5e427d,0x482b63,0x392155],0xe3ad60);
    return;
  }
  if(key==='ranger'){
    pleats(c,.433,.792,[0x19482e,0x467e33,0x25512a,0x38672b],null,.049);
    return;
  }
  form(c,cloth,[[-.74,width,.049,-.17],[-.61,width*1.04,.059,-.134],[-.16,width*.91,.085,-.041],[.04,width*.71,.067,-.01]]);
  form(c,hem,[[-.75,width,.059,-.17],[-.709,width*1.015,.066,-.161]]);
  for(const s of [-1,1]) {
    sweep(c,hem,[[s*width*.62,.016,-.049,.016],[s*width*.786,-.4,-.146,.018],[s*width*.85,-.74,-.197,.018]]);
    for(let i=1;i<=2;i++) sweep(c,cloth,[[s*.042*i,.012,-.066,.022],[s*.072*i,-.42,-.142,.055,.047],[s*.09*i,-.727,-.207,.069,.027]]);
  }
}
function mantle(g, cloth, trim, width = .41) {
  const neck=slot(g,'mantle',g.torso);
  if(ornate) {
    cloth=fabric;trim=edge;
    for(const s of [-1,1]) sweep(neck,enamel,[[0,.149,.262,.005],[s*.098,.302,.276,.073,.027],[s*.254,.365,.171,.046]]);
    // Enamel panels over the seam, leaving the set emblem uncovered.
    for(const side of [-1,1]){
      sweep(neck,edge,[[side*.327,.336,.142,.013],[side*.166,.274,.246,.022],[0,.196,.285,.009]]);
      P(neck,'oct',[.047],gem,side*.207,.367,.263).scale.set(.72,1,.64);
    }
    crest(neck,0,.322,.34,.082);
  }
  form(neck,trim,[[.315,width,.286],[.354,width+.012,.294],[.43,.29,.246]]);
  form(neck,cloth,[[.352,width+.012,.3],[.46,width*.81,.28],[.53,.25,.224]]);
  if(ornate){
    for(const s of [-1,1])panel(neck,[[0,.375,.303],[s*.249,.493,.18],[s*width,.343,.114],[s*.182,.262,.25]],
      [s*.193,.346,.316],[fabric,enamel,fabric,enamel]);
  }else oval(neck,trim,0,.351,.302,.078,.082,.031);
}
// Turn an annular profile towards the face, leaving the eyes and chin exposed.
function hood(g, cloth, trim) {
  const h = slot(g,'headwear',g.head);
  const cowl = form(h,cloth,[[-.46,.09,.11,.48],[-.36,.306,.34,.394],[-.18,.425,.435,.333],[.05,.452,.454,.307],[.235,.405,.399,.285],[.312,.338,.323,.27],[.315,.31,.293,.27],[.235,.303,.281,.27],[.11,.296,.243,.27]],12,true);
  cowl.rotation.x = Math.PI/2;
  // Local +Z points down after rotation, so reflect section offsets above the neck.
  cowl.position.y = .63;
  const rim = form(h,trim,[[.284,.363,.348,.265],[.32,.345,.329,.269],[.337,.318,.3,.272]],12,true);
  rim.rotation.x = Math.PI/2; rim.position.y = .63;
  for(const s of [-1,1]) {
    sweep(h,cloth,[[0,.584,.341,.008],[s*.113,.65,.315,.073,.044],[s*.249,.548,.299,.058,.042],[s*.338,.382,.268,.013,.015]]);
    P(h,'oct',[.029],gold,s*.333,.347,.289);
  }
  sweep(h,cloth,[[0,.53,-.196,.21,.137],[0,.61,-.393,.153,.114],[.039,.58,-.541,.072,.091],[.083,.459,-.615,.008,.01]],9);
  return h;
}
// Each forging has a different outline. Coordinates run down the right
// edge from the centreline, mirrored into one closed, raised shield.
function kiteShield(g){
  const side={
    frost:[[0,.438],[.32,.22],[.27,-.14],[0,-.49]],
    dawn:[[0,.418],[.163,.31],[.347,.334],[.31,.08],[.37,-.041],[.183,-.24],[0,-.438]],
    jade:[[0,.346],[.353,.417],[.306,.05],[.183,-.16],[0,-.476]],
    goblin:[[0,.278],[.244,.368],[.353,.278],[.353,-.219],[.207,-.266],[0,-.393]],
    deepOne:[[0,.443],[.133,.234],[.346,.294],[.306,-.107],[0,-.442]],
    skeleton:[[0,.33],[.228,.388],[.337,.181],[.242,-.242],[.104,-.215],[0,-.452]],
    cultist:[[0,.436],[.173,.192],[.357,.144],[.234,-.163],[0,-.511]],
    lich:[[0,.421],[.175,.246],[.337,.365],[.29,-.155],[0,-.44]],
    blackKnight:[[0,.348],[.326,.39],[.305,.043],[.247,-.227],[0,-.517]],
    eclipse:[[0,.406],[.169,.333],[.374,.371],[.315,-.053],[.174,-.288],[0,-.458]]
  }[style]||[[0,.416],[.32,.247],[.251,-.174],[0,-.478]];
  const shape=side.concat(side.slice(1,-1).reverse().map(([x,y])=>[-x,y]));
  const points=(k,z)=>shape.map(([x,y])=>[k*x,k*y,z-.069*Math.abs(x)]);
  const rim=style==='blackKnight'?0x9a849f:edge;
  // A dark, closed edge gives the shield weight from the side and rear.
  const back=points(1,.092),front=points(1,.156),verts=[];
  for(let i=0;i<front.length;i++){
    const j=(i+1)%front.length;
    verts.push(...back[i],...front[i],...front[j],...back[i],...front[j],...back[j]);
  }
  const band=new T.BufferGeometry();
  band.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  band.computeVertexNormals();
  g.add(new T.Mesh(band,toon(fabric)));
  panel(g,back,[0,0,.059],fabric,true);
  panel(g,points(1,.156),[0,0,.239],[rim,rim,enamel,rim]);
  panel(g,points(.847,.185),[0,0,.252],[enamel,fabric,enamel,fabric]);
  for(const s of [-1,1]){
    const [x,y]=side[1];
    P(g,'oct',[.028],gem,s*x*.912,y*.923,.166).scale.z=.61;
    panel(g,[[0,-.398,.185],[s*.137,-.214,.21],[0,-.277,.219]],
      [s*.042,-.287,.232],[rim,enamel,rim]);
  }
  if(style==='goblin'){
    for(const s of [-1,1]){
      panel(g,[[s*.178,.283,.187],[s*.313,.24,.151],[s*.302,-.167,.174],[s*.177,-.233,.202]],
        [s*.228,.019,.239],[rim,fabric,enamel,rim]);
      for(const y of [.191,-.109])P(g,'oct',[.036],edge,s*.249,y,.218);
    }
  }else if(style==='blackKnight'||style==='skeleton'||style==='lich'){
    for(const s of [-1,1]){
      sweep(g,rim,[[s*.212,.226,.194,.037],[s*.224,.035,.221,.052],[s*.152,-.143,.213,.031],[0,-.318,.206,.005]],4);
    }
  }
  crest(g,0,.044,.263,.197);
}
// A folded profile has fixed corners at every quality. The longitudinal seam
// follows the high point of each plate instead of subdividing into a sphere.
function folded(parent,outline,rows,colors){
  // Rotate a cross section as the cloth turns over so the tip stays solid.
  const rings=rows.map(([y,w,d,z=0,x=0,angle=0])=>{
    const dx=w*Math.cos(angle),dy=w*Math.sin(angle);
    return outline.map(([u,v])=>[x+dx*u,y+dy*u,z+d*v]);
  });
  const n=outline.length,byColor=new Map();
  function triangle(color,a,b,c){
    if(!byColor.has(color))byColor.set(color,[]);
    byColor.get(color).push(...a,...b,...c);
  }
  for(let i=0;i<n;i++){
    const j=(i+1)%n,col=colors[i%colors.length];
    for(let k=1;k<rings.length;k++){
      const a=rings[k-1],b=rings[k];
      triangle(col,a[i],a[j],b[i]);triangle(col,b[i],a[j],b[j]);
    }
    if(i>0&&i<n-1){
      const bottom=rings[0],top=rings[rings.length-1];
      triangle(colors[0],bottom[0],bottom[j],bottom[i]);
      triangle(colors[0],top[0],top[i],top[j]);
    }
  }
  for(const [col,points] of byColor){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.computeVertexNormals();
    parent.add(new T.Mesh(geo,toon(col)));
  }
}
const plateCut=[[0,1],[.76,.68],[1,.28],[.94,-.63],[.44,-.93],[0,-1],[-.44,-.93],[-.94,-.63],[-1,.28],[-.76,.68]];
function visor(h,metal,trim,shade){
  // Match Starshield in head-local coordinates. Keep the brow above the
  // eyes and taper the rear plates in towards the nape, clear of the collar.
  const forged=style==='goblin',peak=forged?.698:.721;
  const accent=style==='blackKnight'?0x968ea9:trim;
  const cap=[[0,1],[.69,.73],[1,.18],[.84,-.54],[.46,-.88],[0,-1],[-.46,-.88],[-.84,-.54],[-1,.18],[-.69,.73]];
  folded(h,cap,[[.39,.401,.396],[.51,.381,.379],[.65,forged?.266:.251,.263,-.012],
    [peak,forged?.144:.085,.109,-.024]],[metal,shade,metal,shade,metal,metal,shade,metal,shade,metal]);
  folded(h,cap,[[.122,.298,.137,-.211],[.285,.38,.211,-.178],[.407,.389,.226,-.168]],[shade,shade,metal,shade,metal,metal,shade,metal,shade,shade]);
  sweep(h,metal,[[0,.624,.33,.042],[0,peak,.065,.037],[0,peak-.006,-.123,.024],[0,.412,-.405,.008]],5);
  for(const s of [-1,1]){
    const x=u=>s*u;
    // Each vent sits on the same sloping plane as the brow, including on low.
    const face=(u,v,bias=0)=>[x(u),.412-u*.216+v,.441-u*.413-v*.208+bias];
    const width=.29;
    const brow=[face(0,0),face(width,0),face(width,.172),face(0,.23)];
    panel(h,brow,face(.134,.101),[metal,metal,metal,metal]);
    panel(h,[brow[3],brow[2],[x(.293),.576,.227],[0,peak-.005,.065]],
      [x(.127),.638,.278],[shade,metal,shade,metal]);
    panel(h,[brow[1],brow[2],[x(.293),.576,.227],[x(.391),.461,.133],[x(.389),.324,.166]],
      [x(.338),.426,.265],[metal,shade,metal,shade,metal]);
    for(const u of [.112,.204]){
      const v=.185-u*.17;
      panel(h,[face(u-.018,.038,.005),face(u+.018,.038,.005),face(u+.02,v,.005),face(u-.021,v+.014,.005)],
        face(u,.099,.006),ink);
    }
    sweep(h,accent,[[...face(0,0,.006),.017],[...face(.289,0,.006),.021],[x(.389),.324,.166,.014]],4);
    folded(h,plateCut,[[.065,.047,.11,.104,x(.332)],[.24,.074,.22,.063,x(.344)],[.408,.058,.19,.048,x(.344)]],[metal,shade,metal,shade,shade]);
    panel(h,[[x(.268),.351,.307],[x(.397),.39,.157],[x(.406),.19,.126],[x(.287),.046,.223]],
      [x(.326),.236,.293],[accent,metal,shade,metal]);
    sweep(h,accent,[[x(.269),.35,.317,.017],[x(.262),.192,.276,.018],[x(.287),.046,.226,.004]],4);
    P(h,'oct',[.065],accent,x(.412),.335,.028).scale.x=.57;
    // Overlapping rear lames read from the chase camera.
    for(let j=0;j<2;j++){
      const y=.144+.112*j,z=-.38-j*.021;
      const lip=[[0,y+.137,z],[x(.309),y+.156,z+.154],[x(.262),y+.057,z+.109],[0,y-.018,z+.004]];
      panel(h,lip,[x(.136),y+.081,z+.003],[shade,metal,shade,metal],true);
      sweep(h,j?shade:accent,[[0,y-.018,z,.013],[x(.17),y+.027,z+.039,.016],[x(.262),y+.057,z+.109,.007]],4);
    }
    sweep(h,accent,[[0,peak-.006,-.124,.014],[x(.191),.525,-.335,.018],[x(.238),.401,-.326,.017],[x(.142),.328,-.402,.013],[0,.267,-.415,.006]],4);
  }
  P(h,'oct',[.079],accent,0,.587,.409).scale.set(.49,1.33,.34);
  if(monster)monsterHead(h,'helm');
  else crest(h,0,.519,.429,.086);
}
// The curved plate, rivets and nine spikes are baked with the grip. They
// follow the left hand and do not extend the block or damage volume.
function oathbreaker(guard){
  const iron=0x332230,lip=0x926672,black=0x1d1321,steel=0x5b4054;
  P(guard,'cyl',[.037,.037,.29,6],leather);
  for(const s of [-1,1])P(guard,'box',[.075,.053,.2],steel,0,s*.116,.099);

  // Bend the steel, its raised edges and the stud seats around the same arc.
  const at=(x,y,z)=>[x+.049,y*1.058+.151-.17*y*x*x,z-.54*x*x];
  const faces=new Map();
  function face(col,a,b,c,d){
    if(!faces.has(col))faces.set(col,[]);
    const out=faces.get(col);
    out.push(...a,...b,...c);
    if(d)out.push(...a,...c,...d);
  }
  function slab(w,h,z,back,bevel,palette,trim){
    const section=x=>[
      at(x,-h,back),at(x,h,back),
      at(x,h,z-bevel),at(x*(1-bevel/w),h-bevel,z),
      at(x*(1-bevel/w),-h+bevel,z),at(x,-h,z-bevel)
    ];
    let a=section(-w);
    const colors=[iron,black,trim,0,steel,black];
    for(let i=0;i<palette.length;i++){
      const b=section(w*((i+1)*2/palette.length-1));
      for(let j=0;j<6;j++){
        const k=(j+1)%6;
        face(colors[j]||palette[i],a[j],a[k],b[k],b[j]);
      }
      a=b;
    }
    for(const s of [-1,1]){
      const edge=section(s*w);
      if(s<0)edge.reverse();
      for(let i=1;i<5;i++)face(iron,edge[0],edge[i],edge[i+1]);
    }
  }
  slab(.486,.733,.247,.157,.012,Array(10).fill(lip),0xc09297);
  slab(.469,.718,.258,.225,.01,Array(10).fill(black),iron);
  slab(.442,.657,.284,.242,.016,
    [0x392535,0x4d3145,0x59394b,0x724a5b,0x845769,0x734b5d,0x5d3a4f,0x4e3144,0x422839,0x342436],lip);
  for(const s of [-1,1])for(let k=0;k<6;k++){
    const x=(k-2.5)*.149;
    P(guard,'cyl',[.024,.036,.025,6],0x9d6975,...at(x,s*.58,.293),Math.PI/2);
    P(guard,'oct',[.022],0xd39697,...at(x,s*.58,.305)).scale.z=.53;
  }
  // Leave a recessed diamond around every spike, so the three columns
  // read separately even when one is pointing straight at the camera.
  for(const y of [-.382,0,.382])for(const x of [-.294,0,.294]){
    const ring=(r,z)=>[[r,0],[0,r],[-r,0],[0,-r]].map(([u,v])=>at(x+u,y+v,z));
    const foot=ring(.122,.266),rim=ring(.115,.308);
    const bezel=ring(.101,.32),well=ring(.09,.294),base=ring(.068,.313);
    const tip=at(x,y+.043,.606);
    tip[0]+=.38*x;
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      face(black,foot[i],foot[j],rim[j],rim[i]);
      face([steel,lip,iron,black][i],rim[i],rim[j],bezel[j],bezel[i]);
      face(black,bezel[i],bezel[j],well[j],well[i]);
      face(0x170e19,well[i],well[j],base[j],base[i]);
      face([0x3e2536,0x825467,0x2b1827,0x1e111d][i],base[i],base[j],tip);
    }
  }
  for(const [color,points] of faces){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.computeVertexNormals();
    guard.add(new T.Mesh(geo,toon(color)));
  }
}
function shield(g,dark) {
  const guard=slot(g,'offHand',g.handL), base=dark?0x42394f:0x62789d, rim=dark?0xb3acb6:0xdbe7ed;
  g.guard=true;
  if(style==='oathbreaker'){oathbreaker(guard);return;}
  if(ornate){
    P(guard,'cyl',[.03,.03,.26,6],leather);
    for(const s of [-1,1])P(guard,'box',[.06,.052,.137],edge,0,s*.105,.066);
    kiteShield(guard);return;
  }
  if(ornate && !dark) {
    P(guard,'cyl',[.03,.03,.26,8],leather);
    for(const side of [-1,1]) P(guard,'box',[.05,.044,.16],edge,0,side*.11,.074);
    if(jade || style==='deepOne' || style==='skeleton') {
      for(const [w,z,color] of [[.32,.165,edge],[.285,.192,enamel],[.242,.218,fabric]])
        form(guard,color,[[-.414,.006,.011,z],[-.093,w,.044,z],[.207,w*.85,.035,z],[.38,.008,.008,z]],8);
      crest(guard,0,.025,.27,.225);return;
    }
    const disk=Gp(guard,0,0,.155);disk.rotation.x=Math.PI/2;
    for(const [r,y,color] of [[.357,0,edge],[.32,.034,fabric],[.259,.046,enamel]]) P(disk,'cyl',[r,r,.062,12],color,0,y);
    for(let i=0;i<8;i++) P(guard,'oct',[.024],gem,.292*Math.sin(i*TAU/8),.292*Math.cos(i*TAU/8),.227);
    crest(guard,0,0,.241,.244);return;
  }
  // Shape the shield in the grip frame so it can follow the palm independently.
  P(guard,'cyl',[.029,.029,.26,8],leather);
  for(const s of [-1,1]) P(guard,'box',[.055,.046,.139],base,0,s*.11,.058);
  const face=Gp(guard,0,0,.118);
  for(const [scale,z,col] of [[1,0,base],[.96,.022,rim],[.795,.049,dark?0x8d1638:0x30599e]]) {
    const layer=Gp(face,0,0,z);layer.scale.set(scale,scale,1);
    form(layer,col,[[-.389,.014,.026,.046],[-.261,.19,.039,.026],[-.101,.273,.056],[.235,.298,.062],[.332,.167,.043,.024],[.375,.012,.023,.047]],10);
  }
  for(const s of [-1,1]) {
    for(let i=-1;i<=1;i++) oval(face,base,s*(i===-1?.172:.241),i*.182,.071,.018,.018,.017);
    sweep(face,rim,[[0,-.231,.119,.005],[s*.082,-.071,.115,.026],[s*.143,.079,.099,.022],[s*.176,.147,.093,.002]]);
  }
  P(face,'oct',[.115],dark?rim:gold,0,.067,.127).scale.set(.72,1.6,.48);
  P(face,'oct',[.061],dark?0xff4048:0xfdf1c5,0,.067,.17).scale.set(.7,1.53,.45);
}
// Section rows give height, left edge, right edge and central ridge. A shared
// grip can carry a clipped cleaver, a hooked sabre or a double-edged sword.
function forgedSword(axis){
  const [wing,tilt,blade]={
    frost:[.24,-.06,[[.19,-.072,.072],[.38,-.139,.139],[.49,-.076,.076],[1.07,-.059,.059],[1.32,0,0]]],
    dawn:[.244,.134,[[.18,-.08,.08],[.31,-.135,.135],[.46,-.098,.098],[.89,-.18,.18],[1.02,-.085,.085],[1.23,0,0]]],
    jade:[.235,.181,[[.17,-.075,.078],[.49,-.097,.068],[.82,-.051,.104,.026],[1.075,.022,.161,.097],[1.276,.22,.22]]],
    goblin:[.185,.013,[[.17,-.072,.07],[.32,-.117,.142],[.88,-.166,.204],[1.014,-.168,.18],[1.151,.18,.18]]],
    deepOne:[.22,.235,[[.17,-.081,.081],[.39,-.124,.124],[.816,-.049,.049],[.928,-.124,.124],[1.25,0,0]]],
    skeleton:[.226,-.08,[[.19,-.072,.072],[.328,-.153,.092],[.54,-.063,.08],[.615,-.162,.085],[.74,-.069,.073],[.839,-.14,.087],[1.211,.066,.066]]],
    cultist:[.205,.084,[[.19,-.086,.08],[.39,-.16,.103],[.582,-.06,.132,.024],[.76,-.143,.043,-.028],[.99,-.033,.123,.036],[1.24,-.04,-.04]]],
    lich:[.253,.159,[[.185,-.067,.067],[.429,-.173,.173],[.504,-.09,.09],[.99,-.077,.077],[1.148,-.108,.108],[1.33,0,0]]],
    blackKnight:[.272,-.11,[[.185,-.12,.12],[.371,-.162,.162],[.436,-.102,.102],[.51,-.144,.144],[1.07,-.128,.128],[1.311,0,0]]],
    eclipse:[.265,.202,[[.181,-.067,.067],[.51,-.133,.133],[.824,-.089,.089],[1.13,-.119,.119],[1.331,0,0]]]
  }[style];
  const steel=style==='blackKnight'?0xcac4d1:edge;
  const core=style==='blackKnight'?0xff483b:gem;
  // The idle wrist rolls the wide face toward the camera.
  axis.rotation.y=1.08;
  form(axis,fabric,[[-.177,.043],[.172,.044]],6);
  for(const h of [-.166,.085,.14])form(axis,steel,[[h,.057],[h+.032,.057]],6);
  P(axis,'oct',[.07],core,0,-.18).scale.y=1.24;
  for(const s of [-1,1]){
    const rim=[[0,.13,0],[s*wing*.65,.116+tilt*.47,0],[s*wing,.194+tilt,0],
      [s*wing*.51,.246+tilt*.39,0],[0,.256,0]];
    for(const f of [-1,1])panel(axis,rim,[s*wing*.46,.186+tilt*.34,f*.065],[fabric,steel,enamel,steel,fabric],f<0);
    if(style==='lich'||style==='deepOne'||eclipse)
      sweep(axis,steel,[[s*.09,.287,0,.039],[s*.184,.418,0,.042],[s*(eclipse?.116:.21),style==='deepOne'?.772:.604,0,.002]],4);
    if(style==='goblin')for(const y of [.416,.76,.918])P(axis,'oct',[.034],ink,s*.073,y,.034);
  }
  // Shared edges between rows avoid crossing faces at the serrations.
  const facets=new Map();
  for(const f of [-1,1]){
    let last;
    for(const [y,l,r,c=(l+r)/2] of blade){
      const d=f*Math.min(.056,(r-l)*.32);
      const row=[[l,y,0],[l*.71+c*.29,y,d*.58],[c,y,d],[r*.71+c*.29,y,d*.58],[r,y,0]];
      if(last)for(let j=0;j<4;j++){
        const col=[steel,style==='blackKnight'?fabric:core,enamel,steel][j];
        if(!facets.has(col))facets.set(col,[]);
        const a=last[j],b=last[j+1],u=row[j],v=row[j+1],out=facets.get(col);
        out.push(...a,...(f>0?b:u),...(f>0?u:b));
        if(l!==r)out.push(...b,...(f>0?v:u),...(f>0?u:v));
      }
      last=row;
    }
  }
  for(const [color,pts] of facets){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
    geo.computeVertexNormals();
    axis.add(new T.Mesh(geo,toon(color)));
  }
  if(style==='blackKnight'||eclipse)for(const f of [-1,1])
    sweep(axis,core,[[0,.229,f*.057,.014],[0,.412,f*.057,.031],[0,1.067,f*.052,.003]],4);
  P(axis,'oct',[.104],steel,0,.195).scale.y=1.18;
  for(const f of [-1,1])P(axis,'oct',[.061],core,0,.195,f*.092).scale.z=.6;
}
function staffCrown(axis){
  // Leave the inner side of the shaft clear of the brim throughout the cast.
  const arc=(col,path)=>sweep(axis,col,path.map(([x,y,r])=>[x,y,0,r]),5);
  const crystal=(x,y,w,h,col=gem,angle=0)=>P(axis,'oct',[h],col,x,y,0,0,0,angle).scale.set(w/h,1,w/h);
  const fork=(path,col=edge)=>{
    for(const s of [-1,1])arc(col,path.map(([x,y,r])=>[s*x,y,r]));
  };
  form(axis,enamel,[[.779,.044],[.896,.092],[.951,.053]],6);
  if(eclipse){
    arc(edge,[[.144,.993,.008],[0,.942,.048],[-.138,1.011,.07],[-.178,1.17,.056],[-.118,1.303,.037],[.04,1.384,.002]]);
    crystal(.059,1.177,.105,.166);crystal(.059,1.177,.032,.163,ivory,Math.PI/2);
  }else if(dawn){
    fork([[0,.911,.018],[.146,1.074,.036],[.117,1.219,.021],[0,1.344,.004]]);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      crystal(.185*Math.sin(a),1.123+.185*Math.cos(a),.04,.061,edge,-a);
    }
    crystal(0,1.123,.092,.169);
  }else if(jade){
    for(const s of [-1,1]){
      arc(edge,[[0,.896,.042],[s*.103,1.032,.036],[s*.185,1.349,.003]]);
      for(let i=0;i<2;i++)crystal(s*(.117+.059*i),1.21-.128*i,.051,.169-i*.041,i?enamel:gem,-s*.49);
    }
    crystal(0,1.092,.053,.14,edge);
  }else if(style==='goblin'){
    // Two forged jaws around a square-cut amber stone.
    for(const s of [-1,1]){
      arc(fabric,[[0,.911,.049],[s*.162,1.044,.051],[s*.169,1.22,.068],[s*.073,1.308,.008]]);
      arc(edge,[[s*.205,1.049,.025],[s*.215,1.229,.036],[s*.111,1.327,.006]]);
      for(const y of [1.09,1.193])P(axis,'box',[.079,.052,.122],edge,s*.16,y);
    }
    crystal(0,1.138,.118,.175);
    crystal(0,1.138,.059,.135,edge,Math.PI/2);
  }else if(style==='deepOne'){
    fork([[0,.911,.05],[.176,1.023,.042],[.203,1.307,.004]]);
    crystal(0,1.15,.072,.249,edge);
    for(const s of [-1,1])crystal(s*.191,1.233,.057,.101,gem);
  }else if(style==='skeleton'){
    fork([[0,.93,.04],[.162,1.068,.053],[.193,1.221,.041],[.103,1.365,.002]],ivory);
    crest(axis,0,1.09,0,.152);
    for(const s of [-1,1])P(axis,'oct',[.033],0xff6931,s*.046,1.112,.056);
  }else if(style==='cultist'){
    for(const s of [-1,1]){
      arc(edge,[[0,.938,.031],[s*.212,1.142,.031],[0,1.358,.031]]);
      arc(enamel,[[s*.138,1.077,.027],[s*.076,1.182,.038],[0,1.23,.027]]);
    }
    crystal(0,1.134,.067,.126);
  }else if(style==='blackKnight'){
    fork([[0,.892,.062],[.159,1.037,.054],[.19,1.232,.036],[.117,1.345,.003]],0xada6bd);
    crystal(0,1.144,.11,.201,0xf04449);
    crystal(0,.899,.099,.17,fabric);
  }else{
    fork([[0,.914,.042],[.135,1.059,.049],[.212,1.211,.004]]);
    crystal(0,1.158,.111,.236);
    for(const s of [-1,1])crystal(s*.112,1.161,.046,.139,edge,-s*.318);
  }
}
// Outline the limbs in the draw plane. The string always terminates at
// (.588, -.21), regardless of the tips or the weight of the limb.
function carvedLimb(limb){
  const [bend,outer,tip]={
    frost:[.066,.061,-.099],dawn:[.131,.166,-.249],jade:[.031,-.024,-.068],
    goblin:[.159,.154,-.297],deepOne:[.035,.099,-.143],skeleton:[.092,.021,-.346],
    cultist:[.124,.017,-.168],lich:[.04,.146,-.154],blackKnight:[.14,-.032,-.309],eclipse:[.106,.123,-.055]
  }[style];
  const line=(col,path)=>sweep(limb,col,path.map(([y,z,r])=>[0,y,z,r]),5);
  const bone=style==='skeleton',mechanical=style==='goblin';
  const body=bone?ivory:fabric;
  line(body,[[.081,0,.042],[.222,bend,.058],[.366,outer,.053],[.513,-.115,.041],[.588,-.21,.026]]);
  line(edge,[[.125,.037,.013],[.234,bend+.052,.019],[.377,outer+.036,.028],[.524,-.09,.008]]);
  line(bone?ivory:edge,[[.513,-.115,.027],[.591,-.21,.035],[mechanical?.621:.706,tip,.003]]);
  if(mechanical){
    for(const [y,z] of [[.266,.151],[.538,-.14]]){
      P(limb,'cyl',[.079,.079,.094,8],edge,0,y,z,0,0,Math.PI/2);
      P(limb,'cyl',[.047,.047,.128,6],fabric,0,y,z,0,0,Math.PI/2);
    }
    line(enamel,[[.241,.106,.018],[.528,-.144,.02]]);
    return;
  }
  if(eclipse||style==='cultist'){
    const arc=eclipse?[[.172,.048,.021],[.254,.19,.03],[.42,.238,.038],[.529,.111,.02],[.499,.009,.003]]:
      [[.176,.072,.023],[.324,.253,.032],[.433,.055,.031],[.331,.036,.008]];
    line(edge,arc);
    P(limb,'oct',[.083],gem,0,.334,.144).scale.set(.57,1,.52);
    return;
  }
  const count=jade||dawn?3:style==='deepOne'||bone?2:1;
  for(let i=0;i<count;i++){
    const y=.221+i*.068,z=bend+(outer-bend)*i*.45;
    const reach=jade?.326:dawn?.191:style==='deepOne'?.241:bone?.152:style==='blackKnight'?.387:.293;
    const spread=jade?.263-i*.056:dawn?.184-i*.04:bone?.119:style==='blackKnight'?.083:.19-i*.079;
    line(i%2?edge:bone?ivory:gem,[[y-.067,z,.031],[y+.047,z+.077,.057],[y+reach,z+spread,.002]]);
  }
  if(style==='lich'||style==='blackKnight'||style==='frost')
    line(edge,[[.174,bend,.038],[.273,bend+.09,.029],[.327,bend+.199,.003]]);
}
// The joke pieces use the same grip, bowstring endpoints and baked hand meshes.
// Rigid ornaments bake with the socket. Keep the bowstring and nock separate.
// Contiguous faceted strips. Each station defines a left edge, bevel ridge,
// and right edge. Exact shared edges keep the polished flats free of seams.
function honed(parent,rows,colors){
  for(let side of [-1,1])for(let i=1;i<rows.length;i++){
    const section=([y,l,m,r,h])=>[[l,y,0],[m,y,h*side],[r,y,0]];
    const a=section(rows[i-1]),b=section(rows[i]);
    for(let k=0;k<2;k++){
      const rim=[a[k],a[k+1],b[k+1],b[k]];
      const center=rim.reduce((sum,p)=>sum.map((v,j)=>v+p[j]/4),[0,0,0]);
      panel(parent,rim,center,colors[k],side<0);
    }
  }
}
function fanblade(axis){
  axis.userData.rigidTrim=true;axis.userData.polished=true;axis.rotation.y=1.08;
  const steel=0x54749d,shadow=0x243451,edge=0xf2fcff,arc=0x08beff,white=0xe9ffff;
  // A single dark tang runs up into the socket behind the captive spark.
  form(axis,shadow,[[-.29,.038],[-.22,.051],[-.163,.033],[.122,.032],[.153,.059],[.297,.074],[.344,.11],[.426,.103]],8);
  for(let i=0;i<8;i++){
    const y=-.171+.038*i;
    form(axis,i%2?0x46739c:steel,[[y,.038],[y+.017,.039]],8);
  }
  form(axis,steel,[[-.279,.033,.029],[-.252,.076,.053],[-.183,.061,.047],[-.158,.034,.03]],6);
  form(axis,0xfad89b,[[-.375,.001],[-.259,.038]],6);
  sweep(axis,0xe7bc81,[[.028,-.228,0,.042],[.139,-.148,0,.001]],5);
  for(const y of [.122,.183,.243,.303])form(axis,steel,[[y,.067+(y-.12)*.17],[y+.018,.071+(y-.12)*.17]],8);
  for(const y of [.178,.257])sweep(axis,0xffde9a,[[-.052,y,0,.038],[-.157,y+.016,0,.002]],5);
  // Unequal tines. The opening extends all the way from the eye to the tips.
  const lengths=[1.48,1.69];
  for(const s of [-1,1]){
    const tip=lengths[Number(s>0)];
    const rows=[[.349,.019,.105,.149,.052],[.447,.069,.139,.197,.069],
      [.566,.037,.134,.186,.056],[1.137,.031,.108,.144,.039],
      [tip-.135,.037,.073,.089,.019],[tip,.049,.05,.051,.001]];
    honed(axis,rows.map(([y,a,b,c,h])=>s<0?[y,-c,-b,-a,h]:[y,a,b,c,h]),
      s<0?[0x86abd0,edge]:[0xc5f4ff,0x416c9f]);
    // Hooked silver cheeks sweep back toward the handle.
    sweep(axis,steel,[[s*.046,.345,0,.066],[s*.142,.391,0,.067],[s*.217,.352,0,.042],[s*.264,.257,0,.001]],6);
    sweep(axis,shadow,[[s*.05,.337,0,.045],[s*.112,.293,0,.031],[s*.18,.287,0,.002]],5);
    for(const d of [-1,1]){
      sweep(axis,edge,[[s*.068,.361,d*.052,.005],[s*.149,.407,d*.06,.018],[s*.218,.361,d*.042,.011],[s*.264,.257,0,.001]],4);
      sweep(axis,0x2fb9ee,[[s*.047,.478,d*.042,.021],[s*.05,.576,d*.012,.01],[s*.039,1.097,d*.007,.004]],4);
    }
  }
  P(axis,'torus',[.103,.031,5,12],steel,0,.414);
  oval(axis,arc,0,.414,0,.105,.105,.102);
  for(const d of [-1,1]){
    oval(axis,white,0,.414,d*.073,.079,.079,.065);
    for(let j=0;j<8;j++){
      const a=j*TAU/8+.24,r=j%2?.103:.157;
      sweep(axis,white,[[0,.414,.131*d,.018],[r*Math.cos(a),.414+r*Math.sin(a),.102*d,.001]],4);
    }
  }
  lightningMaterial??=new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
  const arcs=new T.Mesh(lightning(0),lightningMaterial);
  arcs.name='stormFX';arcs.userData.noFlash=true;axis.add(arcs);
}
function roastStaff(axis){
  axis.userData.rigidTrim=true;
  const bark=0x754422,reed=0xaa713c,binding=0x633a21;
  form(axis,bark,[[-.59,.023],[-.41,.033],[.31,.028],[.56,.049],[.76,.035],[.95,.057]],7);
  form(axis,0xb3ad9c,[[-.622,.012],[-.529,.037],[-.474,.036]],7);
  for(let j=0;j<3;j++){
    const path=[];
    for(let i=0;i<13;i++){
      const a=j*TAU/3+i*.53,r=i<8?.028:.04;
      path.push([Math.cos(a)*r,-.451+i*.114,Math.sin(a)*r,.009]);
    }
    sweep(axis,reed,path,4);
  }
  const basket=[[.913,.043],[1.008,.082],[1.139,.116],[1.218,.109],[1.298,.063],[1.34,.057],[1.375,.012]];
  form(axis,reed,basket,9);
  for(let j=0;j<8;j++){
    const a=j*TAU/8;
    sweep(axis,bark,basket.map(([y,r])=>[r*Math.sin(a+y),y,r*Math.cos(a+y),.008]),4);
  }
  for(const [y,r] of [[.89,.055],[.982,.084],[1.041,.101],[1.114,.124],[1.194,.128],[1.25,.104],[1.303,.071]]){
    form(axis,binding,[[y-.009,r],[y+.013,r]],9);
  }
  for(const y of [.814,.868,1.311])form(axis,gold,[[y,.063],[y+.023,.064]],8);
  sweep(axis,0xd31f28,[[0,.86,0,.026],[-.128,.852,.013,.027]],5);
  oval(axis,gold,-.101,.853,.007,.069,.07,.064);
  for(const s of [-1,1]){
    oval(axis,0x3261b4,-.102,.853,.008+s*.051,.054,.054,.035);
    P(axis,'oct',[.022],0x9ce9ff,-.116,.871,.008+s*.081);
  }
  // Keep the moving cord outside the rigid bake. The staff's local Y
  // points along the hand's +Z after the fixed quarter-turn.
  const knot=Gp(axis.parent,-.138,-.013,.852);
  knot.name='staffCord';
  for(let i=0;i<3;i++){
    const link=Gp(knot,0,-cordLength*i);
    form(link,0xd31f28,[[-cordLength-.006,.013],[.006,i===0?.022:.015]],5);
    if(i===2){
      for(let j=0;j<3;j++)P(link,'oct',[.022],j===1?0x5489cc:gold,0,-.194-.036*j);
      P(link,'oct',[.036],0xe5bf86,0,-.319).scale.y=1.63;
    }
  }
}
function citrusLimb(limb){
  limb.userData.rigidTrim=true;
  const wing=Gp(limb);wing.rotation.y=Math.PI/2;
  const steel=0x23334b,edge=0xa4acb4,ice=0x37d8ff,brass=0xd28e39;
  const line=(c,path,z=0)=>sweep(wing,c,path.map(([x,y,w,d])=>[x,y,z,w,d]),6);
  line(steel,[[-.01,.077,.052],[-.106,.187,.076],[-.059,.316,.079],[.079,.438,.06],[.12,.516,.05],[.213,.59,.031]]);
  line(brass,[[.012,.078,.034],[-.065,.15,.026],[-.095,.249,.021],[-.048,.311,.037],[.125,.474,.014],[.186,.56,.011]],.042);
  line(steel,[[-.095,.242,.044],[-.19,.173,.058],[-.196,.117,.042],[-.139,.064,.004]]);
  line(edge,[[-.079,.264,.009],[-.222,.18,.021],[-.227,.11,.016],[-.141,.064,.001]]);
  line(steel,[[.003,.122,.042],[.082,.12,.066],[.159,.082,.043],[.226,.049,.001]]);
  line(brass,[[.011,.067,.028],[.093,.062,.02],[.187,.039,.001]]);
  line(ice,[[.034,.117,.019],[.115,.098,.013],[.215,.05,.001]],.046);
  line(steel,[[.111,.47,.037],[.201,.56,.051],[.229,.676,.033],[.286,.797,.001]]);
  line(ice,[[.163,.516,.003],[.231,.57,.03],[.25,.707,.02],[.286,.797,.001]]);
  line(0xbfffff,[[.247,.574,.005],[.262,.698,.009],[.286,.797,.001]]);
  P(wing,'torus',[.087,.024,5,12],steel,-.018,.307);
  oval(wing,ice,-.018,.307,0,.072,.072,.078);
  for(const s of [-1,1]){
    P(wing,'torus',[.078,.012,4,12],brass,-.018,.307,s*.038);
    P(wing,'oct',[.034],0xb8ffff,-.014,.308,s*.066);
    line(0x3be1ff,[[.132,.493,.003],[.207,.568,.037],[.237,.682,.022],[.286,.797,.001]],s*.036);
    line(0xc3ffff,[[.178,.581,.008],[.213,.656,.012],[.28,.78,.001]],s*.047);
    line(0x89a5c1,[[-.198,.137,.009],[-.165,.189,.021],[-.108,.209,.015],[-.052,.272,.007]],s*.056);
    line(0x4fa8de,[[.031,.145,.006],[.085,.119,.021],[.187,.064,.001]],s*.051);
    line(gold,[[-.169,.185,.014],[-.091,.185,.02],[-.061,.143,.007],[.012,.138,.002]],s*.057);
    line(edge,[[.021,.384,.021],[.111,.414,.013],[.163,.473,.004]],s*.051);
    P(wing,'oct',[.031],ice,-.116,.166,s*.072);
    for(let i=0;i<3;i++){
      const y=.194+i*.041;
      line(i%2?0xaebed6:gold,[[-.138,y,.003],[-.083,y+.038,.019],[-.059,y+.067,.002]],s*.079);
    }
    line(gold,[[-.075,.316,.011],[-.028,.394,.021],[.067,.432,.018],[.122,.502,.009]],s*.068);
  }
}
function dagger(item,side){
  const blade=Gp(item);blade.rotation.x=Math.PI/2;blade.userData.rigidTrim=true;
  blade.userData.temper='dagger';blade.userData.side=side;
  form(blade,ink,[[-.158,.036],[.115,.037]],6);
  const shape=[[.098,-.056,.009,.058,.022],[.203,-.114,.019,.097,.049],[.276,-.058,.034,.135,.045],
    [.416,-.009,.098,.161,.039],[.541,.102,.162,.181,.022],[.691,.219,.22,.221,.001]];
  honed(blade,shape.map(([y,l,m,r,z])=>side>0?[y,l,m,r,z]:[y,-r,-m,-l,z]),
    side>0?[0x563a87,0xd3ddff]:[0xd3ddff,0x563a87]);
  for(const d of [-1,1]){
    sweep(blade,0xd5aaff,[[0,.132,d*.036,.022],[side*.009,.247,d*.048,.012],[side*.074,.421,d*.036,.009],[side*.174,.571,d*.019,.001]],4);
    P(blade,'oct',[.036],0xe1b3ff,0,.126,d*.05);
  }
  for(let i=0;i<5;i++)form(blade,0x683e69,[[-.122+i*.04,.041],[-.103+i*.04,.041]],7);
  for(const s of [-1,1])sweep(blade,gold,[[0,.113,0,.03],[.119*s,.084,0,.026],[.156*s,.179,0,.001]],5);
  P(blade,'oct',[.058],0xd381ff,0,.128);P(blade,'oct',[.044],gold,0,-.15);
}
function arbalest(item){
  // The string shortens towards the line between the two limb tips. Keep
  // it and the bolt out of the rigid batch so every wearer can fire independently.
  const rail=Gp(item),latch=Gp(item,0,0,.269),bolt=Gp(item);
  for(const part of [rail,latch,bolt])part.rotation.x=Math.PI/2;
  rail.userData.temper='bolt';
  latch.name='latch';bolt.name='bolt';
  form(rail,leather,[[-.418,.076,.092],[-.276,.063,.066],[-.115,.043,.05],[.21,.065,.072],[.548,.051,.053]],7);
  for(const y of [-.386,-.119,.326,.516])form(rail,gold,[[y,.077,.087],[y+.028,.077,.087]],7);
  for(const s of [-1,1]){
    sweep(rail,0x304563,[[0,.397,0,.063],[s*.173,.42,0,.077],[s*.389,.275,0,.048],[s*.473,.273,0,.015]]);
    sweep(rail,gold,[[0,.396,-.056,.014],[s*.161,.441,-.054,.035],[s*.335,.344,-.033,.017],[s*.471,.268,0,.002]]);
    sweep(latch,ivory,[[s*.47,0,0,.007],[0,-.449,-.103,.007]],4);
    sweep(rail,0x55768e,[[s*.102,.312,-.033,.019],[s*.218,.343,-.039,.036],[s*.359,.247,-.023,.022],[s*.438,.252,0,.002]]);
    sweep(rail,0xe5a44a,[[s*.067,.011,-.053,.016],[s*.154,.164,-.053,.029],[s*.127,.37,-.044,.011]],5);
    sweep(rail,0x365465,[[s*.081,.029,-.05,.016],[s*.123,.181,-.043,.044],[s*.106,.32,-.034,.039]],5);
    P(rail,'oct',[.061],gold,s*.155,.407,-.057);
    P(rail,'oct',[.042],0x6bffd8,s*.155,.407,-.108);
    sweep(rail,0x8294aa,[[s*.046,-.165,-.087,.014],[s*.043,.539,-.065,.014]],4);
  }
  for(let i=0;i<4;i++)form(rail,0x402538,[[-.321+i*.045,.068,.075],[-.302+i*.045,.071,.074]],8);
  sweep(bolt,ivory,[[0,-.18,-.108,.014],[0,.557,-.105,.014]],5);
  P(bolt,'cone',[.049,.15,5],0x62e8cf,0,.601,-.105);
}
function greatsword(axis){
  axis.userData.rigidTrim=true;axis.rotation.y=.65;
  form(axis,ink,[[-.463,.047],[.158,.045]],8);
  for(const y of [-.444,-.369,-.289,-.206,-.12,-.04,.04,.12])form(axis,gold,[[y,.05],[y+.014,.05]],7);
  P(axis,'oct',[.083],gold,0,-.461);
  for(const s of [-1,1]){
    const rows=[[.15,.052,.095,.053],[.337,.151,.207,.082],[.442,.094,.131,.069],
      [.49,.119,.176,.069],[1.174,.084,.143,.057],[1.327,.053,.119,.042],[1.596,.001,.002,.001]];
    honed(axis,rows.map(([y,m,r,z])=>s>0?[y,0,m,r,z]:[y,-r,-m,0,z]),s>0?[0x283b56,0xe6efff]:[0xafbed8,0x506485]);
    for(const f of [-1,1]){
      sweep(axis,0xffbe60,[[0,.209,f*.128,.017],[s*.1,.341,f*.081,.027],[s*.045,.447,f*.06,.015],[s*.07,.526,f*.069,.002]],4);
      sweep(axis,0xde4431,[[0,.397,f*.058,.016],[s*.056,.517,f*.062,.024],[0,.641,f*.058,.014],[0,1.35,f*.042,.001]],4);
    }
  }
  for(const s of [-1,1])sweep(axis,gold,[[0,.192,0,.066],[s*.16,.158,0,.058],[s*.26,.225,0,.038],[s*.281,.368,0,.002]]);
  P(axis,'oct',[.122],gold,0,.22);P(axis,'oct',[.091],0xe54529,0,.22).scale.z=1.61;
}
function equip(g) {
  const item=slot(g,'mainHand',g.handR), knight=key==='knight'||key==='blackKnight';
  const dark=key==='blackKnight'||(knight && style==='blackKnight');
  const metal=dark?0xa294b5:0xe0ecff, trim=dark?0xc03c4e:gold;
  const axis=Gp(item);axis.rotation.x=Math.PI/2;
  if(key==='knight')axis.name='swordAxis';
  if(key==='mage')axis.userData.temper='staff';
  const rod=(z0,z1,r,c,r2=r)=>P(axis,'cyl',[r2,r,z1-z0,10],c,0,(z0+z1)/2);
  const jewel=(z,r,c)=>P(axis,'oct',[r],c,0,z);
  if(style==='greatblade'&&key==='knight'){
    greatsword(axis);shield(g,false);return;
  }
  if(style==='windfan'&&key==='knight'){
    fanblade(axis);shield(g,false);return;
  }
  if(style==='drumstick'&&key==='mage'){
    roastStaff(axis);return;
  }
  if(ornate&&knight){
    forgedSword(axis);shield(g,false);return;
  }
  if(ornate && knight && !dark && style!=='goblin') {
    rod(-.166,.18,.039,fabric);jewel(-.17,.067,gem);
    form(axis,edge,[[.15,.075,.025],[.3,.116,.033],[.46,.079,.028],[.966,.065,.02],[1.25,.002,.002]],6);
    form(axis,gem,[[.17,.047,.036],[.34,.067,.044],[.975,.012,.027],[1.129,.002,.008]],6);
    for(const side of [-1,1]) sweep(axis,enamel,[[0,.171,0,.064],[side*.121,.13,0,.048],[side*.231,.22,0,.038],[side*.259,.32,0,.003]]);
    for(const side of [-1,1])
      P(axis,'oct',[.062],edge,side*.228,.237,0,0,0,-side*.47).scale.set(.56,1,.7);
    if(eclipse || monster || jade || dawn) crest(axis,0,.253,.056,.128);
    jewel(.163,.086,gem);shield(g,false);
  } else if(ornate && key==='mage' && style!=='lich') {
    rod(-.563,.943,.033,fabric,.043);rod(-.1,.1,.043,leather);
    for(const y of [-.57,-.127,.105,.812,.88]) rod(y,y+.036,.053,edge);
    staffCrown(axis);return;
    for(const side of [-1,1]) sweep(axis,edge,[[0,.885,0,.048],[side*.168,1.05,0,.044],[side*.159,1.211,0,.023],[side*.092,1.316,0,.002]]);
    if(monster) {
      jewel(1.12,.125,gem);crest(axis,0,1.126,.091,.131);
    } else if(eclipse || dawn || jade) crest(axis,0,1.132,0,.191);
    else jewel(1.132,.113,gem).scale.set(.86,1.77,.86);
    if(monster) rod(.92,1.34,.024,edge);
    jewel(monster?1.341:1.39,.045,edge);
    P(axis,'torus',[.154,.012,5,16],enamel,0,1.134,0,1.12,-.43);
  } else if(knight||key==='goblin') {
    const size=dark?1.09:style==='goblin'?.82:knight?1:.62;
    rod(-.16,.165,.036,leather);jewel(-.171,.069,trim);
    for(let i=-2;i<=2;i++) rod(i*.055-.012,i*.055,.04,0xa06c42);
    const blade=Gp(axis,0,.159);blade.scale.set(size,size,size);
    form(blade,metal,[[0,.074,.019],[.125,.091,.027],[.196,.07,.024],[.919,.047,.015],[1.079,.002,.002]],6);
    form(blade,dark?0x584569:0x97afd0,[[.06,.053,.031],[.216,.037,.031],[.885,.013,.019],[.979,.002,.009]],6);
    for(const s of [-1,1]) sweep(blade,trim,[[0,.033,0,.059,.057],[s*.11,.009,0,.04,.046],[s*.191,.048,0,.033,.035],[s*.227,.098,0,.008,.009]]);
    P(blade,'oct',[.078],trim,0,.046,0);P(blade,'oct',[.044],dark?0xee223d:style==='goblin'?gem:0x3d87cf,0,.046,.06);
    if(dark){
      for(const face of [-1,1]) P(blade,'oct',[.37],0xf3324a,0,.484,face*.027).scale.set(.063,1,.028);
    }
    if(knight) shield(g,dark);
  } else if(key==='mage'||key==='lich') {
    const lich=key==='lich'||style==='lich',gem=lich?M.green:M.fire, brass=lich?0xada2d2:gold;
    if(!lich){
      sweep(axis,0x673320,[[0,-.61,0,.026],[-.018,-.32,0,.043],[0,.119,0,.043],[.029,.651,0,.043],[-.042,.793,0,.062],[.011,.944,0,.059]],7);
      rod(-.125,.13,.049,leather);rod(.112,.154,.054,gold);rod(-.146,-.112,.054,gold);
      for(const s of [-1,1]){
        sweep(axis,0x98481f,[[0,.909,0,.058],[s*.154,1.043,0,.053],[s*.187,1.164,0,.036],[s*.167,1.292,0,.004]],5);
        sweep(axis,gold,[[0,.934,.048,.022],[s*.136,1.048,.042,.029],[s*.181,1.192,.012,.003]],4);
      }
      form(axis,0xff841e,[[.982,.014],[1.114,.135],[1.215,.104],[1.363,.002,.002,0,.037]],6);
      P(axis,'oct',[.137],M.fireCore,0,1.155).scale.set(.489,1,1.17);
      return;
    }
    rod(-.56,1.027,.032,lich?0x44305d:0x753f31,.049);
    rod(-.104,.114,.048,leather);rod(-.598,-.496,.024,brass,.042);
    for(const y of [-.134,.12,.739,.799,.94]) rod(y,y+.034,.055,brass);
    jewel(1.016,.095,brass);
    for(const s of [-1,1]) {
      sweep(axis,brass,[[0,.962,0,.045],[s*.119,1.028,0,.047],[s*.18,1.183,0,.032],[s*.115,1.315,0,.012]]);
      jewel(1.151,.03,gem).position.x=s*.188;
    }
    jewel(1.166,.139,gem).scale.y=1.47;
    P(axis,'torus',[.162,.016,5,14],brass,0,1.143,0,1.22,.34);
    rod(1.33,1.42,.018,brass);jewel(1.418,.037,gem);
  } else if(key==='deepOne') {
    rod(-.244,1.032,.031,leather);rod(.872,1.073,.046,0x4cb3ae);
    for(const s of [-1,0,1]) {
      sweep(axis,0xb0dacc,[[0,.987,0,.036],[s*.11,1.067,0,.025],[s*.102,1.205,0,.022],[s*.087,1.296-s*s*.046,0,.002]]);
      jewel(1.184,.043,gold).position.x=s*.103;
    }
  } else if(key==='cultist') {
    const orb=Gp(item,0,0,.253);g.orb=orb;
    P(orb,'ico',[.121,1],M.pink);P(orb,'torus',[.164,.014,6,18],gold,0,0,0,.51,.4);
    P(orb,'torus',[.201,.009,5,18],0xa895e1,0,0,0,-.66,-.24);
    for(const s of [-1,1]) P(orb,'oct',[.038],M.pink,s*.192,0,.032);
  } else {
    const ogre=key==='ogre', steel=ogre?0x635161:0x59607c;
    rod(-.19,1.08,.047,leather,.062);jewel(-.187,.072,gold);
    form(axis,ogre?0x834e31:steel,[[.681,.087],[.835,.194],[1.136,.224],[1.241,.157],[1.297,.054]],7);
    for(let i=0;i<2;i++) {
      rod(.814+i*.274,.872+i*.274,.214+i*.024,ogre?steel:0xb1bdd1);
      for(let j=0;j<6;j++) {
        const a=j*TAU/6+i*.5,ring=Gp(axis,0,.84+i*.274);ring.rotation.y=a;
        P(ring,'cone',[.058,.14,5],ivory,0,0,.263,Math.PI/2);
      }
    }
    jewel(1.302,.095,steel);
  }
}
function makeBow(g,foe,bow=slot(g,'offHand',g.handL)) {
  foe=foe||style==='skeleton';
  const wood=foe?0x593043:0x844826;
  P(bow,'cyl',[.042,.042,.256,9],leather);
  let bridge;
  // A crown spans both limbs above the grip. Keep the arrow line and draw pivots free.
  if(style==='citrus'&&key==='ranger'){
    bridge=Gp(bow);
    for(const s of [-1,1]){
      const mask=Gp(bridge,s*.08,0,0);
      mask.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
        new T.Vector3(0,-s,0),new T.Vector3(0,0,-1),new T.Vector3(s,0,0)));
      const blue=0x27415e,brass=0xeaaa47,sky=0x76f1ff;
      panel(mask,[[0,.164,0],[-.092,.033,0],[-.135,-.105,0],[-.083,-.174,0],[0,-.217,0],[.083,-.174,0],[.135,-.105,0],[.092,.033,0]],
        [0,-.041,.035],[0x46678d,blue,0x14273f,blue]);
      for(const side of [-1,1]){
        const vein=(c,path,z)=>sweep(mask,c,path.map(([x,y,w])=>[side*x,y,z,w]),5);
        vein(brass,[[.117,-.119,.008],[.063,-.161,.018],[.024,-.119,.019],[.018,-.047,.014],[.061,.009,.011],[.109,-.037,.002]],.033);
        vein(0xacbbd0,[[0,.083,.009],[.054,.008,.013],[.093,.037,.017],[.124,.113,.002]],.021);
        vein(0x447fbd,[[.129,-.049,.004],[.076,-.069,.015],[.089,-.131,.002]],.029);
        P(mask,'oct',[.023],sky,side*.05,-.041,.045);
      }
      P(mask,'oct',[.038],gold,0,-.171,.023).scale.y=1.55;
      P(mask,'oct',[.038],sky,0,.15,.016);
      P(mask,'oct',[.025],sky,0,.058,.049);
    }
  }
  const strings=[];
  for(const side of [-1,1]) {
    const limb=Gp(bow);limb.rotation.z=side<0?Math.PI:0;
    limb.userData.temper='bow';
    if(bridge){
      citrusLimb(limb);
      if(side===1)limb.add(bridge);
    }
    else if(ornate && key==='ranger')carvedLimb(limb);
    else if(ornate && !foe) {
      sweep(limb,fabric,[[0,.078,0,.039],[0,.202,.081,.057],[0,.377,.045,.043],[0,.56,-.18,.024],[0,.59,-.21,.015]],8);
      sweep(limb,edge,[[0,.12,.045,.013],[0,.224,.134,.032],[0,.37,.095,.024],[0,.524,-.11,.002]]);
      sweep(limb,gem,[[0,.36,.052,.035],[0,.49,.069,.029],[0,.573,.035,.002]]);
      if(eclipse||monster||dawn||jade) crest(limb,0,.222,.12,.092);
      else P(limb,'oct',[.049],gem,0,.222,.12);
    } else {
      sweep(limb,wood,[[0,.082,0,.035,.044],[0,.201,.026,.045,.058],[0,.308,.017,.033,.046],[0,.47,-.074,.025,.039],[0,.567,-.203,.021,.027],[0,.644,-.216,.012,.011]],8);
      sweep(limb,foe?0xcd5368:0xb7ce73,[[0,.097,.038,.013],[0,.211,.083,.024],[0,.308,.064,.016],[0,.459,-.028,.004]]);
    }
    if(key==='ranger' && !foe && !ornate && style!=='citrus'){
      sweep(limb,0x63351d,[[0,.14,.036,.042],[0,.321,.021,.045],[0,.574,-.218,.033],[0,.707,-.196,.006]],5);
      sweep(limb,gold,[[0,.325,.062,.014],[0,.476,-.04,.014],[0,.569,-.171,.009]],4);
    }
    P(limb,'cyl',[.055,.052,.051,8],gold,0,.131,.015);
    P(limb,'oct',[.048],gold,0,.573,-.205).scale.y=1.38;
    const line=Gp(bow,0,side*.588,-.21);
    P(line,'cyl',[.006,.006,1,5],ivory,0,.5);strings.push(line);
  }
  const arrow=Gp(bow);P(arrow,'cyl',[.014,.014,.931,6],ivory,0,0,.465,Math.PI/2);
  P(arrow,'cone',[.049,.149,5],foe?0xd8dad9:0xb2e887,0,0,.991,Math.PI/2);
  P(arrow,'box',[.082,.013,.112],foe?0xf24f5c:0x569e4d,0,0,.086);

  g.bowRoot=bow;g.nockedArrow=arrow;
  [g.lowerString,g.upperString]=strings;
  arrow.visible=false;
}
// These details sit on a helmet, hood or hat band, never on the creature's ears or hair.
function lichCrown(crown) {
    form(crown,gold,[[.41,.368,.357],[.535,.357,.348]]);
    for(let i=0;i<8;i++) P(crown,'cone',[.089,i%2?.214:.334,5],gold,.312*Math.sin(i*TAU/8),i%2?.62:.67,.312*Math.cos(i*TAU/8));
    {
      for(const s of [-1,1])sweep(crown,0xe7cb89,[[s*.25,.46,.195,.05],[s*.423,.686,.061,.049],[s*.44,.901,-.086,.002]]);
      P(crown,'oct',[.137],ink,0,.54,.358).scale.set(.74,1,.35);
    }
    P(crown,'oct',[.082],M.green,0,.519,.362);
}
function dorsalFin(crest) {
    for(let j=0;j<4;j++) form(crest,j%2?0xffb44a:0xe77636,[[.55-j*.053,.053,.126,-j*.082],[.921-j*.113,.008,.009,-.082-j*.102]],6);
}
function monsterHead(h,kind) {
  const hat=kind==='hat', hood=kind==='hood', helm=kind==='helm';
  const y=hat?.155:hood?.608:.495, z=hat?.388:hood?.45:.425;
  if(style==='skeleton'){
    for(const s of [-1,1])
      sweep(h,ivory,[[s*.297,y-.032,.131,.044],[s*(helm?.379:.392),y+.103,.07,.072],[s*(helm?.443:.445),y+.274,-.112,.003]],5);
  }
  if(style==='lich') {
    const band=Gp(h,0,hat?-.325:hood?.095:.044);
    if(helm)band.scale.set(.96,.94,1.04);
    else band.scale.set(hat?1.09:1.1,1,1.06);
    lichCrown(band);
  } else if(style==='deepOne') {
    const fin=Gp(h,0,hat?-.31:hood?.05:.025,hat?.12:.035);
    fin.scale.set(1,helm?.97:1.1,.87);dorsalFin(fin);
  } else if(style==='blackKnight'||style==='cultist') {
    for(const side of [-1,1]) {
      const horn=Gp(h,0,hat?-.34:hood?.11:.04,0);
      if(helm)horn.scale.set(.884,.93,1);
      if(style==='blackKnight') knightHorn(horn,side);
      else sweep(horn,ink,[[side*.291,.436,.108,.087],[side*.414,.619,.042,.071],[side*.356,.831,-.053,.005]]);
    }
  } else if(style==='goblin') {
    for(const side of [-1,1]) {
      const x=side*(hood?.271:.3), depth=hood?.235:.22;
      P(h,'box',[.139,.124,.103],fabric,x,y,depth,0,0,side*.17);
      P(h,'oct',[.073],edge,x,y,depth+.063).scale.z=.62;
      P(h,'torus',[.068,.016,6,12],edge,x,y-.048,depth+.035);
    }
  }
  if(style!=='lich') crest(h,0,y,z,style==='skeleton'?.125:.088);
}
function knightHorn(parent,side) {
  form(parent,ivory,[[.41,.086,.1,0,side*.31],[.66,.074,.077,0,side*.435],[.825,.044,.043,0,side*.447],[.929,.005,.005,0,side*.408]],7);
}
function moonWing(parent,side) {
  for(let i=0;i<3;i++){
    const x=side*(.465+i*.047);
    sweep(parent,i===0?edge:gem,[[side*.276,.46,.157,.028],[side*.387,.53,.119,.054],[x,.695-i*.064,.067,.036],[x-side*.032,.873-i*.097,-.032,.002]]);
  }
}
function crown(parent,side) {
  if(dawn) {
    for(let i=0;i<3;i++) {
      const x=side*(.067+i*.108),z=.362-i*i*.034;
      sweep(parent,edge,[[x,.453,z,.046],[x*1.23,.612,z-.05,.07],[x*1.48,.874-i*.058,z-.143,.003]]);
    }
  } else {
    for(let i=0;i<3;i++) sweep(parent,i===1?edge:gem,[[side*.306,.394,.138,.039],
      [side*(.397+i*.032),.565-i*.041,.074,.061],[side*(.46+i*.074),.858-i*.106,-.089,.003]]);
  }
}
function plate(g, dark) {
  const steel = ornate?enamel:dark ? 0x504663 : 0x97abc7, rim = ornate?edge:dark ? 0x95879c : 0xe1edf5;
  const cloth = ornate?fabric:dark ? 0x861b37 : 0xc8303f;
  const helm=slot(g,'headwear',g.head);
  if(!dark) hairstyle(g,0x633227,0x8a4530,0xab6037);
  cape(g,cloth,dark ? 0xc33b45 : gold,dark ? .46 : .38,.26);
  const chest=slot(g,'chest',g.torso);
  form(chest,steel,[[.12,.294,.215],[.29,.375,.26],[.41,.33,.218]]);
  form(chest,rim,[[.11,.295,.218],[.143,.31,.23]]);
  for (const side of [-1,1]) {
    const a=slot(g,side>0?'shoulderL':'shoulderR',side>0?g.armL:g.armR);
    if(ornate){
      folded(a,plateCut,[[-.117,.161,.174],[.017,.208,.181],[.127,.098,.093,0,side*.053]],[cloth,steel,cloth,steel,cloth]);
      pauldron(a,side,.251,[rim,steel,cloth,steel,cloth,steel],rim);
      panel(a,[[side*-.111,.049,.167],[0,.154,.101],[side*.163,.114,.156],[side*.241,-.013,.137],[side*.077,-.055,.213]],
        [side*.083,.052,.233],[steel,rim,steel,cloth,steel]);
    }else{
      form(a,steel,[[-.096,.179,.181],[.035,.185,.189],[.116,.129,.152],[.149,.068,.072]]);
      form(a,rim,[[-.101,.185,.19],[-.062,.19,.198]]);
    }
    if(dark||ornate){
      const border=dark?0xbd304c:rim;
      panel(chest,[[0,.38,.267],[side*.305,.36,.146],[side*.253,.154,.158],[0,.107,.244]],
        [side*.136,.253,.302],[rim,steel,cloth,steel]);
      panel(a,[[-.106,.091,.154],[.106,.091,.154],[.186,-.084,.087],[0,-.158,.186],[-.186,-.084,.087]],
        [0,-.042,.231],[steel,rim,steel,border,steel]);
      const boot=g.sockets[side>0?'bootL':'bootR'].children[0];
      P(boot,'oct',[.118],steel,0,-.033,.121).scale.set(.93,1.07,.52);
      P(boot,'oct',[.051],border,0,-.041,.17).scale.z=.46;
      if(!dark){
        // Floating waist plates share the baked belt draw on both sides.
        const belt=g.sockets.belt.children[0];
        panel(belt,[[side*.061,.014,.223],[side*.292,.042,.102],[side*.325,-.105,.175],[side*.107,-.137,.249]],
          [side*.188,-.043,.249],[steel,cloth,rim,steel]);
      }
    }
    if(ornate) {
      crest(a,0,.051,.218,.066);
      if(monster) {
        if(style==='blackKnight'||style==='skeleton') P(a,'cone',[.075,.2,6],edge,side*.062,.173,0,0,0,-side*.4); }
      else if(eclipse) {
        for(let i=0;i<3;i++)sweep(helm,i===0?edge:gem,[[side*.292,.435,.15,.026],
          [side*.361,.525,.1,.042],[side*(.367+i*.027),.659-i*.045,.041,.031],[side*(.318+i*.061),.816-i*.079,-.053,.002]]);
      }else if(jade){
        for(let i=0;i<3;i++)sweep(helm,i===1?edge:gem,[[side*.322,.403,.139,.034],
          [side*(.344+i*.026),.539-i*.03,.066,.053],[side*(.312+i*.066),.835-i*.09,-.093,.003]]);
      }else if(dawn) crown(helm,side);
      else sweep(helm,edge,[[side*.328,.35,.13,.05],[side*.381,.492,.094,.064],[side*.414,.647,-.013,.034],[side*.391,.787,-.085,.003]]);
      continue;
    }
    oval(helm,steel,side*.316,.261,-.018,.086,.219,.288);
    oval(helm,gold,side*.365,.274,.174,.038,.048,.04);
    if (dark) {
      knightHorn(helm,side);
      P(a,'cone',[.087,.27,6],rim,side*.078,.217,0,0,0,-side*.4);
    }
  }
  if(ornate){
    visor(helm,steel,rim,cloth);
    mantle(g,cloth,rim);equip(g);return;
  }
  form(helm,steel,[[.395,.403,.409],[.5,.387,.396],[.642,.284,.288],[.707,.132,.131],[.717,.045,.04]],14);
  form(helm,rim,[[.384,.418,.426],[.421,.418,.428],[.453,.403,.405]],14);
  // Cover the back of the helm while keeping the face opening clear.
  oval(helm,steel,0,.288,-.172,.371,.308,.236);
  if (!dark) {
    for (let i=-2;i<=2;i++) oval(helm,0x475369,i*.089,.512,.386-i*i*.012,.023,.068,.019).rotation.x=-.42;
    if(monster) monsterHead(helm,'helm');
    else if(ornate) crest(helm,0,.537,.395,.103);
    else {
      form(helm,cloth,[[.701,.049,.09],[.809,.072,.176,-.071],[.87,.055,.172,-.158],[.898,.02,.09,-.171]],8);
      oval(helm,cloth,0,.748,-.315,.063,.14,.074).rotation.x=.38;
    }
  }
  if(!monster) P(helm,'oct',[.077],dark?0xdd4549:gold,0,.433,.434).scale.set(.81,1.12,.43);
  for(const side of [-1,1]) {
    sweep(helm,rim,[[0,.423,.428,.02],[side*.14,.487,.398,.026],[side*.277,.564,.269,.017],[side*.28,.601,.139,.004]]);
    for(let j=0;j<3;j++) P(helm,'oct',[.019],gold,side*(.116+j*.093),.417,.421-j*j*.03);
  }
  mantle(g,cloth,dark ? 0xe45756 : gold);
  if(!ornate) P(g.sockets.mantle.children[0],'oct',[.055],dark ? 0xff3b4e : 0xb61c37,0,.35,.335);
  equip(g);
}
function quiver(g, foe) {
  const q=slot(g,'back',g.torso,-.274,.249,-.383); q.rotation.z=.55;
  if(key==='ranger'){
    const hand=slot(g,'mainHand',g.handR);
    q.rotation.set(.38,0,.743);
    q.position.set(.167,.023,-.085);
    const tube=ornate?fabric:0x864228,band=ornate?edge:0xd88945;
    if(ornate){
      folded(q,plateCut,[[-.397,.074,.079],[-.28,.125,.115],[.253,.141,.126],[.308,.133,.125]],[tube,enamel,tube,enamel,tube]);
      panel(q,[[0,.271,-.14],[.108,.161,-.089],[0,-.229,-.119],[-.108,.161,-.089]],
        [0,.108,-.159],[edge,enamel,tube,edge],true);
    }else form(q,tube,[[-.397,.095],[-.317,.118],[.253,.14],[.303,.132]],8);
    for(const y of [-.356,.196,.283])form(q,band,[[y,y<0?.118:.145],[y+.034,y<0?.124:.144]],8);
    for(let i=-1;i<=1;i++){
      const x=i*.071;
      sweep(q,0x794325,[[x,.301,0,.014],[x*1.62,.57,0,.014]],4);
      for(const s of [-1,1])panel(q,[[x,.386,0],[x*1.48-.029,.533,0],[x*1.74,.622,0],[x*1.48+.029,.533,0]],
        [x*1.33,.51,s*.027],[ivory,0xf9e1ab,0xc8b995,ivory],s<0);
    }
    if(style==='twinfang'){
      // Both grips share the existing weapon slot. No mesh allocation on attack.
      const off=slot(g,'offHand',g.handL),bow=Gp(off);
      g.ravenBlade=Gp(off);g.ravenBlade.name='ravenBlade';
      dagger(hand,-1);dagger(g.ravenBlade,1);
      makeBow(g,foe,bow);bow.visible=false;
    }else if(style==='sunbow')arbalest(slot(g,'offHand',g.handL));
    else makeBow(g,foe);
    return;
  }
  form(q,leather,[[-.249,.077],[.184,.106]],8);
  form(q,gold,[[.142,.11],[.185,.11]],8);
  for(let i=-1;i<=1;i++) {
    const shaft=Gp(q,i*.054,.17,0); shaft.rotation.z=-i*.12;
    P(shaft,'cyl',[.012,.012,.31,5],ivory,0,.15);
    P(shaft,'box',[.053,.114,.024],foe ? 0xc64554 : 0xffc959,0,.295);
  }
  makeBow(g,foe);
}
function robe(g, color, trim, long = false) {
  const skirt=slot(g,'skirt',g.hips);
  const hem=long ? -.49 : -.343, w=long ? .47 : .368;
  form(skirt,color,[[hem,w,w*.79],[hem+.084,w-.015,w*.77],[.025,.254,.19]],12);
  form(skirt,trim,[[hem,w+.004,w*.79+.004],[hem+.034,w,w*.79]],12);
  if(key==='priest'||key==='lich'){
    // Tabard follows the moving skirt, below the waist attachment.
    const cloth=key==='priest'?0x147e80:key==='lich'?0x222546:ornate?enamel:0x362051;
    const d=w*.79;
    sweep(skirt,cloth,[[0,.001,.194,.086,.019],[0,hem*.73,d*.96,.109,.024],[0,hem-.046,d+.032,.007]]);
    for(const side of [-1,1])sweep(skirt,trim,[[side*.08,.002,.195,.009],[side*.109,hem*.72,d*.96,.011],[0,hem-.048,d+.042,.009]],4);
    P(skirt,'oct',[.061],trim,0,hem*.69,d+.024).scale.set(.64,1,.38);
  }
  for (const side of [-1,1]) {
    const a=g.sockets[side>0?'bracerL':'bracerR'].children[0];
    form(a,color,[[-.18,.148],[-.015,.095]],8);
    form(a,trim,[[-.196,.153],[-.16,.15]],8);
  }
}
function hero() {
  if(style==='base')return window.buildKnightSample({humanoid,slot,form,hairstyle,sweep,P,panel});
  const g=humanoid({skin:0xffc08d,top:0x6f819d,bottom:0x394660,boot:0x424d64,shin:0x99b0c5,cuff:0x9caec6,glove:0x596980,trim:gold});
  plate(g,false);
  return g;
}
function archer(foe) {
  const cloth=ornate?fabric:foe ? 0x922f4f : 0x166247, trim=ornate?gem:foe ? 0xd26864 : 0xf3bf63;
  const g=humanoid({skin:foe?ivory:0xf6b580,top:foe?0x493244:0xf2d59e,bottom:0x604437,boot:0x59352c,cuff:0x955332,trim:gold,socket:foe?ink:0,eye:foe?0xffb532:ink});
  cape(g,cloth,trim); const hoodPart=!foe?slot(g,'headwear',g.head):hood(g,cloth,trim); mantle(g,cloth,trim);
  if(!foe) hairstyle(g,0x482717,0x784329,0x9d5530);
  const strap=slot(g,'harness',g.torso);
  for(const side of [-1,1]) {
    const pad=slot(g,side>0?'shoulderL':'shoulderR',side>0?g.armL:g.armR);
    form(pad,ornate?enamel:foe?0x573948:0x975331,[[-.112,.145,.15],[.01,.161,.159],[.076,.121,.13],[.098,.064,.078]]);
    form(pad,trim,[[-.109,.15,.154],[-.079,.157,.158]]);
    P(pad,'oct',[.031],gold,0,-.033,.158);
  }
  if(ornate) form(strap,monster?enamel:fabric,[[.112,.289,.22],[.248,.341,.239],[.369,.31,.225]]);
  if(!foe)hunterKit(g,hoodPart,strap);
  else P(strap,'box',[.072,.395,.034],leather,0,.234,.226,0,0,-.78);
  if(foe) {
    for(const s of [-1,1])panel(strap,
      [[0,.316,.265],[s*.221,.386,.176],[s*.264,.14,.156],[s*.126,.063,.223]],
      [s*.118,.241,.251],[0xd3ae7f,leather,0x813841,leather]);
    for(let i=-2;i<=2;i++) P(g.head,'box',[.045,.069,.05],ivory,i*.052,.071,.285);
    P(g.head,'cone',[.038,.078,3],ink,0,.17,.33);
  } else {
    g.ears=Gp(g.head);
    for(const side of [-1,1]) {
      sweep(g.ears,0xffbf89,[[side*.307,.276,.066,.044],[side*.397,.297,.09,.056],[side*.507,.39,.106,.002]]);
    }
    if(ornate) {
      if(monster) monsterHead(hoodPart,'hood');
      else if(eclipse) for(const side of [-1,1]) moonWing(hoodPart,side);
      else if(dawn || jade) for(const side of [-1,1]) crown(hoodPart,side);
      else for(const side of [-1,1]) sweep(hoodPart,enamel,[[side*.238,.52,.124,.105],[side*.316,.678,.07,.094],[side*.393,.815,-.028,.004]]);
      if(!monster) crest(hoodPart,0,.595,.458,.078);
    }
    P(hoodPart,'oct',[.046],gold,-.354,.515,.187);
  }
  quiver(g,foe); return g;
}
function wizard() {
  const blue=ornate?fabric:0x563592;
  const g=humanoid({skin:0xffbd89,top:blue,bottom:blue,boot:leather,cuff:blue,trim:gold});
  cape(g,0x432573,gold); robe(g,blue,ornate?gem:gold); mantle(g,0x674da8,gold);
  hairstyle(g,0x301e35,0x512b4a,0x844969);
  spellKit(g);
  if(monster) form(g.sockets.mantle.children[0],enamel,[[.107,.285,.214],[.252,.313,.246],[.37,.338,.248]]);
  const hat=slot(g,'headwear',g.head,0,.486,0); hat.rotation.z=-.085;
  const pouch=slot(g,'charm',g.torso,.253,.062,.201);
  form(pouch,ornate?gem:0x41aeb4,[[-.093,.042],[-.021,.071],[.062,.064],[.073,.035],[.097,.034]],7);
  form(pouch,gold,[[.076,.043],[.113,.043]],7);
  if(ornate) {
    brim(hat,fabric,edge,ink,enamel);
    const [height,lean,kink]={
      frost:[.768,.123,.012],dawn:[.521,-.055,.09],jade:[.617,-.109,.051],
      goblin:[.539,.153,.163],deepOne:[.536,-.075,.141],skeleton:[.645,-.191,.132],
      cultist:[.782,-.157,.029],lich:[.553,.041,.052],blackKnight:[.605,.102,.041],eclipse:[.48,0,.015]
    }[style===true?"frost":style];
    const dir=Math.sign(lean),bend=kink>.075;
    const angle=bend?-dir*1.14:-dir*.52;
    const tipX=lean+dir*(bend?.223:.088);
    folded(hat,plateCut,[[.057,.395,.372],[.221,.313,.296,-.017],[height*.68,.19,.175,-.072,lean*.47],
      [height,.093,.087,-.139,lean,angle],
      [height+(bend?-kink:.089),.003,.004,-.193,tipX,angle]],
      [enamel,fabric,enamel,fabric,enamel,enamel,fabric,enamel,fabric,enamel]);
    for(const side of [-1,1]){
      const fold=[[0,.149,-.383],[side*.276,.142,-.279],[lean*.49+side*.182,height*.65,-.177],[lean,height,-.226]];
      panel(hat,fold,[side*.105+lean*.37,height*.48,-.348],[fabric,enamel,fabric,enamel],true);
    }
    if(monster)monsterHead(hat,'hat');
    else if(eclipse){
      crest(hat,0,.51,0,.225);
      for(const side of [-1,1])sweep(hat,edge,[[side*.236,.116,.031,.039],[side*.36,.262,-.019,.051],[side*.35,.461,-.104,.002]]);
    }else if(jade){
      for(const side of [-1,1])for(let i=0;i<3;i++)sweep(hat,i===1?edge:gem,[[side*.266,.12,.14,.048],
        [side*.37,.274,.067,.06],[side*(.385+i*.07),.61-i*.11,-.148,.003]]);
    }else if(dawn){
      // A radiant, stepped diadem instead of a flat disc above the hat.
      for(const side of [-1,1])for(let j=0;j<3;j++){
        const x=side*(.072+j*.095);
        panel(hat,[[x*.29,.237,.275],[x,.336,.212],[x*1.35,.675-j*.103,.032],[x*1.08,.205,.191]],
          [x*.91,.378,.208],[edge,gem,edge,fabric]);
      }
      crest(hat,0,.459,.114,.135);
    }
    for(const s of [-1,1]){
      panel(hat,[[0,.118,.395],[s*.212,.106,.34],[s*.309,.152,.213],[s*.13,.32,.194]],
        [s*.144,.188,.362],[edge,fabric,enamel,fabric]);
      sweep(hat,edge,[[s*.09,.361,-.134,.008],[s*.231,.199,-.248,.019],[s*.274,.089,-.319,.024],[s*.289,-.062,-.484,.004]],4);
    }
    folded(hat,plateCut,[[.079,.428,.4],[.161,.389,.365]],[edge]);
    if(!monster) crest(hat,0,.155,.365,.132);
    if(!monster) for(const side of [-1,1]) crest(hat,side*.458,-.092,.232,.076);
    equip(g);return g;
  }
  spellHat(hat);equip(g);return g;
}
function scout(fish) {
  const skin = fish ? 0x379d99 : 0x87bd4b;
  const g = humanoid({skin,top:fish?0x224f5b:0x9a5432,sleeve:skin,bottom:0x45353a,boot:leather,
    head:1.1,s:fish?.88:.74,eye:ink,brow:fish?0x164451:0x415e29});
  const crest=slot(g,fish?'crest':'headwear',g.head);
  mantle(g,fish?0x1b606c:0x75392e,fish?0x78ddca:gold,.36);
  for(const side of [-1,1]) {
    {
      const c=g.sockets.mantle.children[0];
      panel(c,[[0,.332,.272],[side*.312,.416,.158],[side*.427,.299,.122],[side*.149,.149,.246]],
        [side*.221,.306,.283],fish?[0x4fbaad,0x164451,0x397780,0x68d1c6]:[0xb6542b,leather,0x884125,0xcc6531]);
      if(fish)sweep(c,0xfba545,[[side*.267,.322,.267,.024],[side*.408,.347,.129,.047],[side*.507,.407,.021,.002]],4);
      else P(c,'oct',[.046],gold,side*.209,.316,.286);
    }
    const ear=Gp(g.head,side*.275,.258,-.035); ear.rotation.z=-side*1.12;
    form(ear,fish?0xf59b42:skin,[[0,.14,.063],[.167,.092,.05],[.401,.003,.004]],6);
    oval(ear,fish?0xffd889:0x568439,0,.134,.049,.062,.123,.014);
    if(fish) for(let j=0;j<3;j++) oval(g.head,0x184451,side*.296,.169+j*.055,.153,.031,.014,.048);
    P(g.head,'cone',[.03,.105,5],ivory,side*.102,.115,.31);
  }
  if(fish) {
    dorsalFin(crest);
    for(const side of [-1,1]) for(let j=0;j<3;j++) {
      sweep(g.head,j===1?0xffd064:0xe48139,[[side*.294,.282,.012,.048],[side*.421,.21+.049*j,-.039,.055],[side*.592,.133+.092*j,-.076,.002]]);
      oval(g.head,0x84e3c8,side*(.079+j*.067),.485-j*.029,.297-j*.024,.021,.023,.014);
    }
    oval(g.head,0x7bd7bd,0,.117,.264,.198,.084,.075);
  } else {
    form(crest,0x9d342c,[[.414,.349,.339],[.515,.326,.311],[.553,.293,.285]],12);
    const hair=slot(g,'hair',g.head);
    for(const side of [-1,1]) {
      P(crest,'torus',[.055,.013,6,12],gold,side*.457,.271,.019);
      for(let j=side<0?0:1;j<3;j++) sweep(hair,j===0?0x3b472e:0x4c5e35,[[side*j*.067,.556,-.132,.064],[side*j*.076,.692-j*.019,-.087,.074],[side*j*.091,.787-j*.035,-.178,.007]]);
    }
    oval(g.head,0x7aaf43,0,.206,.358,.089,.063,.102);
  }
  equip(g); return g;
}
function brute(ogre) {
  const skin=ogre?0xd89965:0x76a749, metal=0x514858;
  const g=humanoid({skin,top:skin,bottom:leather,boot:ogre?skin:leather,sleeve:skin,cuff:metal,trim:gold,
    bulk:ogre?1.65:1.39,depth:1.38,s:ogre?2.3:1.32,head:1.1,brow:ink});
  oval(g.torso,ogre?0xeab07d:0x90b856,0,.212,.136,ogre?.421:.345,.239,.236);
  oval(g.head,ogre?0xbf7954:0x5b863b,0,.108,.232,.271,.127,.143);
  oval(g.head,ink,0,.154,.367,.133,.015,.01);
  form(g.hips,ogre?0xa33339:0x754130,[[-.246,.23,.034,.294],[.043,.305,.068,.269]],7);
  for(const side of [-1,1]) {
    form(g.head,ivory,[[.08,.045,.052,.323,side*.153],[.16,.045,.046,.37,side*.17],[.288,.004,.005,.359,side*.19]],7);
    if(ogre) form(g.head,ivory,[[.491,.104,.11,0,side*.218],[.657,.081,.081,0,side*.346],[.833,.006,.006,0,side*.334]],8);
    if(!ogre || side<0) {
      const arm=slot(g,side>0?'shoulderL':'shoulderR',side>0?g.armL:g.armR);
      form(arm,metal,[[-.083,.225,.24],[.067,.216,.237],[.163,.124,.143]]);
      form(arm,0xb4ac9b,[[-.085,.23,.25],[-.045,.233,.25]]);
      for(let i=-1;i<=1;i++) P(arm,'cone',[.056,.214,5],ivory,side*.049,.206-i*i*.044,i*.137,.68*i,0,-side*.35);
    }
  }
  const mane=slot(g,'hair',g.head);
  if(!ogre) {
    for(let i=-2;i<=2;i++) sweep(mane,i%2?0x274460:0x1e6682,[[0,.545-i*i*.034,i*.115,.081,.099],[0,.748-i*i*.03,i*.117-.061,.091,.087],[.012,.873-i*i*.042,i*.117-.168,.006]]);
    P(g.head,'torus',[.059,.019,6,12],gold,-.343,.161,.021);
  } else {
    for(let i=-3;i<=3;i++) {
      const x=i*.076;
      sweep(mane,i%2?0xb5a89e:0xe4d3bd,[[x,.176,.292-x*x,.06],[x,.032,.328-x*x,.068],[x*1.03,-.113+Math.abs(i)*.023,.314-x*x,.006]]);
      sweep(mane,ivory,[[x,.536,.142,.066],[x,.667-x*x,.11,.076],[x,.731-x*x,-.069,.014]]);
    }
  }
  const strap=slot(g,'harness',g.torso);
  if(ornate) form(strap,monster?enamel:fabric,[[.112,.289,.22],[.248,.341,.239],[.369,.31,.225]]);
  P(strap,'box',[.12,.79,.052],leather,0,.241,.354,0,0,.91);
  for(const s of [-1,1]){
    const k=ogre?1.16:1;
    panel(strap,[[0,.114,.343],[s*.279*k,.098,.241],[s*.269*k,-.164,.277],[s*.109,-.224,.354],[0,-.167,.366]],
      [s*.171,.004,.377],[metal,leather,ogre?0xae3440:metal,0x795044,metal]);
    P(strap,'oct',[.045],gold,s*.157,.027,.389).scale.z=.54;
  }
  if(ogre){
    for(const s of [-1,1]){
      P(strap,'oct',[.145],metal,s*.138,.234-s*.109,.368,.12,0,.91).scale.set(.72,1,.44);
      P(strap,'oct',[.078],0xd4be92,s*.138,.234-s*.109,.404,.12,0,.91).scale.set(.72,1,.43);
    }
    P(strap,'oct',[.135],gold,0,.234,.411).scale.z=.5;
    P(strap,'oct',[.081],0x962b32,0,.234,.451).scale.z=.5;
  }else oval(strap,gold,0,.234,.398,.079,.076,.023);
  equip(g); return g;
}
function mystic(lich) {
  const cloth=lich?0x343861:0x663597, trim=lich?0x73e5c0:0xd38cff;
  const g=humanoid({skin:lich?ivory:0x201633,top:cloth,bottom:cloth,cuff:cloth,boot:ink,
    socket:ink,eye:lich?M.green:M.pink,s:lich?1.75:1,trim});
  robe(g,cloth,trim,true); cape(g,cloth,trim); mantle(g,lich?0x383355:0x402352,trim);
  if(lich) {
    const crown=slot(g,'headwear',g.head);
    lichCrown(crown);
    for(let i=-2;i<=2;i++) P(g.head,'box',[.041,.084,.049],ivory,i*.049,.058,.277);
    equip(g);
  } else {
    hood(g,cloth,0x9859cc);
    equip(g);
  }
  const collar=slot(g,'charm',g.torso);
  for(const side of [-1,1]) {
    sweep(collar,trim,[[0,.107,.237,.012],[side*.129,.22,.209,.018],[side*.209,.346,.246,.016]]);
    P(collar,'oct',[.054],gold,side*.184,.337,.282);
    panel(collar,[[0,.345,.292],[side*.254,.469,.184],[side*.46,.341,.145],[side*.302,.202,.194],[side*.171,.266,.275]],
      [side*.247,.339,.292],[trim,lich?0x43597b:0x9251a9,0x201636,trim,0x302248]);
    if(!lich) sweep(g.sockets.headwear.children[0],ink,[[side*.272,.528,.023,.084],[side*.401,.689,.026,.06],[side*.366,.86,-.041,.005]]);
  }
  P(collar,'oct',[.062],lich?M.green:M.pink,0,.124,.248);
  return g;
}
function slime() {
  const root=new T.Group(), blob=Gp(root);
  const skin=form(blob,0x34bda9,[[0,.52],[.084,.68],[.27,.764],[.61,.722],[.849,.587],[1.01,.338],[1.055,.12]],14);
  const paint=facePaint(skin);
  for(const side of [-1,1]) {
    paint.spot(ink,side*.224,.565,.076,.124);
    paint.spot(0xf1ffff,side*.224-.019,.624,.023,.026,2);
    oval(blob,0x98e9c5,side*.388,.403,.642,.084,.046,.031);
  }
  oval(blob,0x90f3d6,-.24,.978,.272,.124,.073,.091);
  oval(blob,0x65dec4,.095,1.047,-.11,.127,.158,.144);
  const g=outfit({root,blob});
  sweep(blob,0x15555b,[[-.078,.425,.741,.008],[0,.39,.754,.014],[.078,.425,.741,.008]]);
  for(const side of [-1,1]) for(let i=0;i<3;i++) oval(blob,0x75daca,side*(.431+i*.084),.642-i*.084,.578-i*.088,.046-i*.007,.035,.039);
  const bud=slot(g,'crest',blob,0,1.049,-.115);
  for(const s of [-1,1]) sweep(bud,s>0?0x94d94d:0xc6e858,[[0,.02,0,.026],[s*.094,.142,0,.062,.037],[s*.214,.17,.028,.005]]);
  return g;
}
function chicken() {
  const root = new T.Group(), cream = 0xfff3d6, red = 0xe33838;
  const g=outfit({root}),head=Gp(root,0,.446,.119);g.head=head;
  oval(root,cream,0,.322,-.035,.264,.217,.296);
  const paint=facePaint(oval(head,cream,0,.114,.03,.218,.214,.207));
  for(const s of [-1,1]) {
    const wing=Gp(root,s*.224,.365,-.054),foot=Gp(root,s*.095,.205,0);
    g[s>0?'wingL':'wingR']=wing;g[s>0?'legL':'legR']=foot;
    for(let i=0;i<3;i++) {
      oval(wing,i===1?0xffdea2:0xf6cb8e,0,-i*.037,-.056+i*.059,.069,.077,.156-i*.026).rotation.x=.34;
      oval(foot,gold,(i-1)*.031,-.178,.05,.025,.026,.088).rotation.y=(i-1)*.39;
    }
    paint.spot(ink,s*.105,.132,.025,.037);
    paint.spot(ivory,s*.105-.007,.144,.008,.01,2);
    P(foot,'cyl',[.026,.021,.198,7],gold,0,-.088,0);
    oval(root,cream,s*.061,.46,-.289,.077,.167,.064).rotation.x=-.66;
  }
  const comb=slot(g,'crest',head);
  for(let i=-1;i<=1;i++) oval(comb,red,0,.333-i*i*.025,.014+i*.08,.048,.094,.069);
  P(head,'cone',[.064,.137,5],gold,0,.084,.27,Math.PI/2);
  oval(head,red,0,.011,.202,.044,.064,.037);
  root.scale.setScalar(.7);
  return g;
}
function buildSapper() {
  const g = scout(false);
  const keg = Gp(g.torso, 0, 0.36, -0.32);
  P(keg, 'cyl', [0.22, 0.22, 0.44, 8], 0x8b4a26, 0, 0, 0);
  P(keg, 'torus', [0.225, 0.025, 5, 10], 0x3b3340, 0, 0.14, 0, Math.PI / 2);
  P(keg, 'torus', [0.225, 0.025, 5, 10], 0x3b3340, 0, -0.14, 0, Math.PI / 2);
  P(keg, 'oct', [0.11], new T.MeshBasicMaterial({color:0xff6a24}), 0, 0.3, 0).userData.noFlash = true;
  {
    for(const s of [-1,1]){
      P(g.head,'cyl',[.114,.12,.054,8],0xb6662a,s*.131,.278,.305,Math.PI/2);
      P(g.head,'cyl',[.089,.089,.01,8],0x283842,s*.131,.278,.333,Math.PI/2);
      P(g.head,'oct',[.042],0xa9ebf6,s*.13-.02,.311,.339).scale.z=.06;
    }
    P(g.head,'box',[.092,.043,.042],gold,0,.28,.313);
  }
  return g;
}
function buildBannerOrc() {
  const g = brute(false);
  const pole = Gp(g.torso, 0.28, 0.65, -0.36);
  P(pole, 'cyl', [0.045, 0.055, 2.2, 6], 0x4a3426, 0, 0.55, 0);
  P(pole, 'box', [0.68, 0.92, 0.05], new T.MeshBasicMaterial({color:0xd93838}), 0.36, 1.15, 0).userData.noFlash = true;
  {
    for(const y of [.74,1.564])P(pole,'box',[.684,.046,.064],gold,.36,y);
    for(const s of [-1,1])P(pole,'oct',[.211],ivory,.36+s*.137,1.177,0,0,0,-s*.62).scale.set(.28,1,.28);
    P(pole,'oct',[.238],gold,.36,1.094).scale.set(.35,1,.29);
  }
  P(pole, 'oct', [0.16], 0xffd266, 0, 1.72, 0).userData.noFlash = true;
  return g;
}
const variants = {sapper:buildSapper, bannerOrc:buildBannerOrc, chicken, knight:hero, ranger:()=>archer(false), mage:wizard, skeleton:()=>archer(true),
  goblin:()=>scout(false), deepOne:()=>scout(true), slime, orc:()=>brute(false), ogre:()=>brute(true),
  cultist:()=>mystic(false), lich:()=>mystic(true), blackKnight:()=>{
    const g=humanoid({skin:0x29233d,socket:ink,eye:0xff414f,top:0x393449,bottom:ink,boot:ink,cuff:0x534d65,trim:0xbd3646,bulk:1.22,s:1.85});
    plate(g,true); return g;
  }};
// Custom silhouettes can share the standard joints, mesh baking and cloning.
const rig=tools.buildVariant ? tools.buildVariant(key,{humanoid,slot,form,sweep,oval,cape,mantle,hood,quiver,robe,panel,pleats,pauldron}) : variants[key]();
for(const [name,node] of Object.entries(rig)) if(node?.isObject3D) node.name=name;
return bindRig(rig,key);
};
})();
