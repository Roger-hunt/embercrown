'use strict';
(() => {
// Geometry is shared, but every actor owns its joints, sockets and animation state.
function bindRig(g,key) {
  g.modelKey=key;
  g.sockets=Object.create(null);
  g.root.traverse(node=>{
    if(node.name.startsWith('socket.')) g.sockets[node.name.slice(7)]=node;
  });
  g.adjustPose=(state,time=0)=>animateModel(g,key,state,time);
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
    if(name==='offHand' && (key==='ranger'||key==='skeleton')) {
      g.bowRoot=item || null;
      for(const part of ['nockedArrow','upperString','lowerString']) g[part]=item?.getObjectByName(part);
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
  g.drawBow=k=>{
    if(!bow.parent) return;
    bow.updateWorldMatrix(true,false);g.handR.updateWorldMatrix(true,false);
    nock.setFromMatrixPosition(g.handR.matrixWorld);bow.worldToLocal(nock);
    nock.lerp(rest,1-k);
    arrow.visible=k>.025;arrow.position.copy(nock);
    delta.set(-.042,.044,0).sub(nock);
    arrow.quaternion.setFromUnitVectors(forward,delta.normalize());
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
  const m = P(parent, 'ico', [1, quality === 'low' ? 0 : quality === 'high' && Math.max(w,h,d)>.15 ? 2 : 1], color, x, y, z);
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
    const y=(ranger?.315:mage?.336:.35)+[.014,.051,.019,.085,.046,.009][i];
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
function humanoid(o) {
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
  form(head,o.skin,[[0,.14,.16,.045],[.07,.265,.256,.035],[.19,.335,.31,.015],[.38,.346,.32],[.53,.305,.28],[.625,.19,.18],[.655,.055,.055]],12);
  const leg = sx => {
    const up = Gp(hips,sx*.146*w,0), lo = Gp(up,0,-.235);
    form(up,o.bottom,[[-.28,.097*w,.104],[-.16,.119*w,.125],[-.045,.132*w,.135]],8);
    // Keep the limb under the wearable so swapping a boot or cuff leaves no gaps.
    form(lo,o.bottom,[[-.195,.081*w,.085],[.008,.096*w,.098]],6);
    oval(lo,o.skin,0,-.2,.047,.091*w,.047,.131);
    const shoe=slot(g,sx>0?'bootL':'bootR',lo);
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
  for (const sx of [-1,1]) {
    const x = sx*.136;
    if (o.socket) oval(head,o.socket,x,.27,.288,.105,.11,.045);
    oval(head,o.eye || ink,x,.265,o.socket ? .327 : .302,.043,.064,.025);
    if (quality !== 'low') oval(head,0xfff7dc,x-.009,.292,o.socket ? .35 : .325,.012,.015,.009);
    if (!o.socket) {
      oval(head,o.brow || leather,x,.362,.297,.079,.023,.018).rotation.z = sx*.26;
      oval(head,o.skin,sx*.331,.216,0,.055,.08,.063);
    }
  }
  if (!o.socket) oval(head,o.skin,0,.195,.321,.044,.037,.041);
  if(!o.socket) {
    const expression=key==='ranger'?.012:key==='mage'?.004:-.006;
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
      oval(badge,ivory,0,.13,0,.78,.71,.32);
      for(const side of [-1,1]) oval(badge,ink,side*.3,.16,.264,.188,.244,.09);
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
function cape(g, cloth, hem, width = .38, depth = .22) {
  const c=slot(g,'cape',g.torso,0,.4,-depth);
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
      const x=i*width*.39, y=-.87+Math.abs(i)*.077;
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
    crest(neck,0,.322,.34,.082);
  }
  form(neck,trim,[[.315,width,.286],[.354,width+.012,.294],[.43,.29,.246]]);
  form(neck,cloth,[[.352,width+.012,.3],[.46,width*.81,.28],[.53,.25,.224]]);
  oval(neck,trim,0,.351,.302,.078,.082,.031);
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
function shield(g,dark) {
  const guard=slot(g,'offHand',g.handL), base=dark?0x42394f:0x62789d, rim=dark?0xb3acb6:0xdbe7ed;
  g.guard=true;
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
function equip(g) {
  const item=slot(g,'mainHand',g.handR), knight=key==='knight'||key==='blackKnight';
  const dark=key==='blackKnight'||(knight && style==='blackKnight');
  const metal=dark?0xa294b5:0xe0ecff, trim=dark?0xc03c4e:gold;
  const axis=Gp(item);axis.rotation.x=Math.PI/2;
  const rod=(z0,z1,r,c,r2=r)=>P(axis,'cyl',[r2,r,z1-z0,10],c,0,(z0+z1)/2);
  const jewel=(z,r,c)=>P(axis,'oct',[r],c,0,z);
  if(ornate && knight && !dark && style!=='goblin') {
    rod(-.166,.18,.039,fabric);jewel(-.17,.067,gem);
    form(axis,edge,[[.15,.075,.025],[.3,.116,.033],[.46,.079,.028],[.966,.065,.02],[1.25,.002,.002]],6);
    form(axis,gem,[[.17,.047,.036],[.34,.067,.044],[.975,.012,.027],[1.129,.002,.008]],6);
    for(const side of [-1,1]) sweep(axis,enamel,[[0,.171,0,.064],[side*.121,.13,0,.048],[side*.231,.22,0,.038],[side*.259,.32,0,.003]]);
    if(eclipse || monster || jade || dawn) crest(axis,0,.253,.056,.128);
    jewel(.163,.086,gem);shield(g,false);
  } else if(ornate && key==='mage' && style!=='lich') {
    rod(-.563,.943,.033,fabric,.043);rod(-.1,.1,.043,leather);
    for(const y of [-.57,-.127,.105,.812,.88]) rod(y,y+.036,.053,edge);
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
    if(knight) shield(g,dark);
  } else if(key==='mage'||key==='lich') {
    const lich=key==='lich'||style==='lich',gem=lich?M.green:M.fire, brass=lich?0xada2d2:gold;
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
function makeBow(g,foe) {
  foe=foe||style==='skeleton';
  const bow=slot(g,'offHand',g.handL), wood=foe?0x593043:0x844826;
  P(bow,'cyl',[.042,.042,.256,9],leather);
  const strings=[];
  for(const side of [-1,1]) {
    const limb=Gp(bow);limb.rotation.z=side<0?Math.PI:0;
    if(ornate && !foe) {
      sweep(limb,fabric,[[0,.078,0,.039],[0,.202,.081,.057],[0,.377,.045,.043],[0,.56,-.18,.024],[0,.59,-.21,.015]],8);
      sweep(limb,edge,[[0,.12,.045,.013],[0,.224,.134,.032],[0,.37,.095,.024],[0,.524,-.11,.002]]);
      sweep(limb,gem,[[0,.36,.052,.035],[0,.49,.069,.029],[0,.573,.035,.002]]);
      if(eclipse||monster||dawn||jade) crest(limb,0,.222,.12,.092);
      else P(limb,'oct',[.049],gem,0,.222,.12);
    } else {
      sweep(limb,wood,[[0,.082,0,.035,.044],[0,.201,.026,.045,.058],[0,.308,.017,.033,.046],[0,.47,-.074,.025,.039],[0,.567,-.203,.021,.027],[0,.644,-.216,.012,.011]],8);
      sweep(limb,foe?0xcd5368:0xb7ce73,[[0,.097,.038,.013],[0,.211,.083,.024],[0,.308,.064,.016],[0,.459,-.028,.004]]);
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
    P(crown,'oct',[.082],M.green,0,.519,.362);
}
function dorsalFin(crest) {
    for(let j=0;j<4;j++) form(crest,j%2?0xffb44a:0xe77636,[[.55-j*.053,.053,.126,-j*.082],[.921-j*.113,.008,.009,-.082-j*.102]],6);
}
function monsterHead(h,kind) {
  const hat=kind==='hat', hood=kind==='hood';
  const y=hat?.155:hood?.608:.495, z=hat?.388:hood?.351:.407;
  if(style==='lich') {
    const band=Gp(h,0,hat?-.325:hood?.095:.044);
    band.scale.set(hat?1.09:1.1,1,hat||hood?1.06:1.1);
    lichCrown(band);
  } else if(style==='deepOne') {
    const fin=Gp(h,0,hat?-.31:hood?.05:.025,hat?.12:.035);
    fin.scale.set(1,1.1,.87);dorsalFin(fin);
  } else if(style==='blackKnight'||style==='cultist') {
    for(const side of [-1,1]) {
      const horn=Gp(h,0,hat?-.34:hood?.11:.04,0);
      if(style==='blackKnight') knightHorn(horn,side);
      else sweep(horn,ink,[[side*.291,.436,.108,.087],[side*.414,.619,.042,.071],[side*.356,.831,-.053,.005]]);
    }
  } else if(style==='goblin') {
    for(const side of [-1,1]) {
      const x=side*(hood?.271:.3), depth=hood?.235:.22;
      oval(h,edge,x,y,depth,.056,.052,.047);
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
    form(a,steel,[[-.096,.179,.181],[.035,.185,.189],[.116,.129,.152],[.149,.068,.072]]);
    form(a,rim,[[-.101,.185,.19],[-.062,.19,.198]]);
    if(ornate) {
      form(a,fabric,[[.025,.19,.194],[.091,.182,.171],[.17,.088,.126]],8);
      crest(a,0,.051,.191,.066);
      if(monster) {
        if(style==='blackKnight'||style==='skeleton') P(a,'cone',[.075,.2,6],edge,side*.062,.173,0,0,0,-side*.4); }
      else if(eclipse) moonWing(helm,side);
      else if(dawn || jade) crown(helm,side);
      else sweep(helm,edge,[[side*.328,.35,.13,.05],[side*.431,.492,.094,.076],[side*.513,.687,-.013,.038],[side*.502,.816,-.085,.003]]);
    }
    oval(helm,steel,side*.316,.261,-.018,.086,.219,.288);
    oval(helm,gold,side*.365,.274,.174,.038,.048,.04);
    if (dark) {
      knightHorn(helm,side);
      P(a,'cone',[.087,.27,6],rim,side*.078,.217,0,0,0,-side*.4);
    }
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
  for (const side of [-1,1]) {
    const a=g.sockets[side>0?'bracerL':'bracerR'].children[0];
    form(a,color,[[-.18,.148],[-.015,.095]],8);
    form(a,trim,[[-.196,.153],[-.16,.15]],8);
  }
}
function hero() {
  const g=humanoid({skin:0xffc08d,top:0x6f819d,bottom:0x394660,boot:0x424d64,shin:0x99b0c5,cuff:0x9caec6,glove:0x596980,trim:gold});
  plate(g,false);
  return g;
}
function archer(foe) {
  const cloth=ornate?fabric:foe ? 0x922f4f : 0x237750, trim=ornate?gem:foe ? 0xd26864 : 0x73bb63;
  const g=humanoid({skin:foe?ivory:0xf6b580,top:foe?0x493244:0xf2d59e,bottom:0x604437,boot:0x59352c,cuff:0x955332,trim:gold,socket:foe?ink:0,eye:foe?0xffb532:ink});
  cape(g,cloth,trim); const hoodPart=hood(g,cloth,trim); mantle(g,cloth,trim);
  if(!foe) hairstyle(g,0x7b3522,0xb45226,0xf49941);
  const strap=slot(g,'harness',g.torso);
  for(const side of [-1,1]) {
    const pad=slot(g,side>0?'shoulderL':'shoulderR',side>0?g.armL:g.armR);
    form(pad,ornate?enamel:foe?0x573948:0x975331,[[-.112,.145,.15],[.01,.161,.159],[.076,.121,.13],[.098,.064,.078]]);
    form(pad,trim,[[-.109,.15,.154],[-.079,.157,.158]]);
    P(pad,'oct',[.031],gold,0,-.033,.158);
  }
  if(ornate) form(strap,monster?enamel:fabric,[[.112,.289,.22],[.248,.341,.239],[.369,.31,.225]]);
  P(strap,'box',[.072,.395,.034],leather,0,.234,.226,0,0,-.78);
  if(foe) {
    for(let i=-2;i<=2;i++) P(g.head,'box',[.045,.069,.05],ivory,i*.052,.071,.285);
    P(g.head,'cone',[.038,.078,3],ink,0,.17,.33);
  } else {
    g.ears=Gp(g.head);
    for(const side of [-1,1]) {
      oval(g.head,0xec8f70,side*.189,.196,.282,.048,.017,.012);
      sweep(g.ears,0xffbf89,[[side*.307,.276,.066,.044],[side*.397,.297,.09,.056],[side*.507,.39,.106,.002]]);
    }
    if(ornate) {
      if(monster) monsterHead(hoodPart,'hood');
      else if(eclipse) for(const side of [-1,1]) moonWing(hoodPart,side);
      else if(dawn || jade) for(const side of [-1,1]) crown(hoodPart,side);
      else for(const side of [-1,1]) sweep(hoodPart,enamel,[[side*.238,.52,.124,.105],[side*.316,.678,.07,.094],[side*.393,.815,-.028,.004]]);
      if(!monster) crest(hoodPart,0,.595,.356,.078);
    } else for(let i=0;i<2;i++) sweep(hoodPart,i?ivory:gold,[[-.317,.485,.171,.021],[-.39,.577,.119,.046],[-.464,.71+i*.05,.035,.064],[-.513,.781+i*.09,-.084,.003]]);
    P(hoodPart,'oct',[.046],gold,-.354,.515,.187);
  }
  quiver(g,foe); return g;
}
function wizard() {
  const blue=ornate?fabric:0x43428e;
  const g=humanoid({skin:0xffbd89,top:blue,bottom:blue,boot:leather,cuff:blue,trim:gold});
  cape(g,0xa52e54,gold); robe(g,blue,ornate?gem:gold); mantle(g,0x674da8,gold);
  hairstyle(g,0x301e35,0x512b4a,0x844969);
  if(monster) form(g.sockets.mantle.children[0],enamel,[[.107,.285,.214],[.252,.313,.246],[.37,.338,.248]]);
  const hat=slot(g,'headwear',g.head,0,.486,0); hat.rotation.z=-.085;
  const pouch=slot(g,'charm',g.torso,.253,.062,.201);
  form(pouch,0x41aeb4,[[-.093,.042],[-.021,.071],[.062,.064],[.073,.035],[.097,.034]],7);
  form(pouch,gold,[[.076,.043],[.113,.043]],7);
  if(ornate) {
    form(hat,fabric,[[-.054,.541,.506],[-.018,.578,.548],[.039,.54,.512],[.101,.401,.372]],16);
    if(monster) {
      form(hat,enamel,[[.062,.4,.37],[.227,.328,.308],[.34,.23,.22],[.415,.054,.052]],14);
      monsterHead(hat,'hat');
    } else if(eclipse) {
      form(hat,enamel,[[.062,.4,.37],[.24,.304,.283],[.356,.151,.145],[.401,.011,.012]],14);
      crest(hat,0,.51,0,.225);
      for(const side of [-1,1])sweep(hat,edge,[[side*.236,.116,.031,.039],[side*.36,.262,-.019,.051],[side*.35,.461,-.104,.002]]);
    } else if(jade) {
      form(hat,enamel,[[.062,.4,.37],[.236,.326,.316],[.378,.208,.205],[.458,.012,.014]],14);
      for(const side of [-1,1]) for(let i=0;i<3;i++) sweep(hat,i===1?edge:gem,[[side*.266,.12,.14,.048],
        [side*.37,.274,.067,.06],[side*(.385+i*.07),.61-i*.11,-.148,.003]]);
    } else if(dawn) {
      form(hat,enamel,[[.062,.4,.37],[.232,.319,.31],[.374,.18,.18],[.4,.01,.01]],14);
      P(hat,'torus',[.216,.024,6,22],edge,0,.48,-.05);
      crest(hat,0,.496,-.048,.164);
    } else form(hat,enamel,[[.062,.4,.37],[.284,.282,.274],[.488,.117,.119,.006,.035],[.65,.006,.006,-.012,.112]],14);
    form(hat,edge,[[.076,.417,.385],[.151,.375,.354]],14);
    if(!monster) crest(hat,0,.155,.365,.132);
    if(!monster) for(const side of [-1,1]) crest(hat,side*.458,-.092,.232,.076);
    equip(g);return g;
  }
  form(hat,blue,[[-.045,.583,.544],[-.012,.634,.59],[.04,.608,.56],[.102,.392,.375]],16);
  form(hat,0x6255ac,[[.061,.399,.374],[.24,.313,.283,0,-.017],[.424,.205,.19,-.016,-.04],[.534,.134,.123,-.051,-.116],[.577,.06,.065,-.084,-.254],[.589,.005,.005,-.096,-.332]],14);
  form(hat,0xb5522c,[[.091,.394,.368],[.191,.35,.324,0,-.012]],14);
  P(hat,'box',[.148,.113,.033],gold,0,.14,.348,-.38);
  P(hat,'oct',[.042],0xff7543,0,.137,.38);
  for(let i=0;i<2;i++) oval(g.torso,gold,0,.172+i*.071,.22,.02,.02,.02);
  equip(g);
  for(let i=0;i<6;i++) {
    const a=TAU*i/6;
    P(hat,'oct',[.027],gold,.367*Math.sin(a),.143,.352*Math.cos(a));
  }
  sweep(hat,0x8476d3,[[-.32,.337,.041,.015],[-.237,.446,.09,.027],[-.117,.526,.072,.021],[-.045,.538,.034,.004]]);
  return g;
}
function scout(fish) {
  const skin = fish ? 0x379d99 : 0x87bd4b;
  const g = humanoid({skin,top:fish?0x224f5b:0x9a5432,sleeve:skin,bottom:0x45353a,boot:leather,
    head:1.1,s:fish?.88:.74,eye:ink,brow:fish?0x164451:0x415e29});
  const crest=slot(g,fish?'crest':'headwear',g.head);
  mantle(g,fish?0x1b606c:0x75392e,fish?0x78ddca:gold,.36);
  for(const side of [-1,1]) {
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
  oval(strap,gold,0,.234,.398,.079,.076,.023);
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
    if(!lich) sweep(g.sockets.headwear.children[0],ink,[[side*.272,.528,.023,.084],[side*.401,.689,.026,.06],[side*.366,.86,-.041,.005]]);
  }
  P(collar,'oct',[.062],lich?M.green:M.pink,0,.124,.248);
  return g;
}
function slime() {
  const root=new T.Group(), blob=Gp(root);
  form(blob,0x34bda9,[[0,.52],[.084,.68],[.27,.764],[.61,.722],[.849,.587],[1.01,.338],[1.055,.12]],14);
  for(const side of [-1,1]) {
    oval(blob,ink,side*.224,.565,.678,.078,.132,.035);
    oval(blob,0xf1ffff,side*.224-.019,.624,.713,.027,.032,.01);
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
  oval(head,cream,0,.114,.03,.218,.214,.207);
  for(const s of [-1,1]) {
    const wing=Gp(root,s*.224,.365,-.054),foot=Gp(root,s*.095,.205,0);
    g[s>0?'wingL':'wingR']=wing;g[s>0?'legL':'legR']=foot;
    for(let i=0;i<3;i++) {
      oval(wing,i===1?0xffdea2:0xf6cb8e,0,-i*.037,-.056+i*.059,.069,.077,.156-i*.026).rotation.x=.34;
      oval(foot,gold,(i-1)*.031,-.178,.05,.025,.026,.088).rotation.y=(i-1)*.39;
    }
    oval(head,ink,s*.105,.132,.204,.027,.038,.022);
    oval(head,ivory,s*.105-.007,.144,.224,.009,.012,.006);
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
  P(g.head, 'box', [0.5, 0.24, 0.5], 0x2c2433, 0, 0.32, -0.02);
  return g;
}
function buildBannerOrc() {
  const g = brute(false);
  const pole = Gp(g.torso, 0.28, 0.65, -0.36);
  P(pole, 'cyl', [0.045, 0.055, 2.2, 6], 0x4a3426, 0, 0.55, 0);
  P(pole, 'box', [0.68, 0.92, 0.05], new T.MeshBasicMaterial({color:0xd93838}), 0.36, 1.15, 0).userData.noFlash = true;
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
const rig=tools.buildVariant ? tools.buildVariant(key,{humanoid,slot,form,sweep,oval,cape,mantle,hood,quiver,robe}) : variants[key]();
for(const [name,node] of Object.entries(rig)) if(node?.isObject3D) node.name=name;
return bindRig(rig,key);
};
})();
