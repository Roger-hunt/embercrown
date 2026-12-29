'use strict';
(() => {
  const T = THREE, ref = ModelReference, $ = id => document.getElementById(id);
  const entries = [
    ['knight','铁誓骑士','melee'],['ranger','翠林游侠','bow'],['mage','余烬法师','cast'],
    ['goblin','哥布林','melee'],['deepOne','深潜者斥候','melee'],['slime','史莱姆','blob'],
    ['skeleton','骷髅弓手','bow'],['orc','兽人蛮兵','smash'],['cultist','暗影术士','cast'],
    ['ogre','碎岩食人魔','smash'],['lich','枯冠巫妖','cast'],['blackKnight','黑暗骑士','melee'],
    ['chicken','小鸡','critter']
  ];
  const canvas = document.querySelector('canvas'), picker = $('actor');
  entries.forEach(([key, name]) => picker.add(new Option(name, key)));
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,.1,50);
  let renderer;
  try { renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true}); }
  catch { $('status').textContent = '无法启动 WebGL，请检查浏览器图形加速设置'; return; }
  renderer.setPixelRatio(Math.min(2,devicePixelRatio));
  scene.add(new T.HemisphereLight(0xfff7ea,0xb4b7dc,.49));
  const sun = new T.DirectionalLight(0xfff3df,.5); sun.position.set(-4,7,5); scene.add(sun);
  const rim = new T.DirectionalLight(0xc4eaff,.16); rim.position.set(3,4,-5); scene.add(rim);
  const slots = [0,1,2].map(i => {
    const group = new T.Group(); scene.add(group);
    const base = new T.Mesh(new T.CylinderGeometry(.84,.88,.07,64), new T.MeshBasicMaterial({color:0x16201f}));
    base.position.y=-.04; group.add(base);
    const ring = new T.Mesh(new T.RingGeometry(.81,.824,64),new T.MeshBasicMaterial({color:i===1?0xe7b66e:0x657770}));
    ring.rotation.x=-Math.PI/2; group.add(ring);
    const pivot=new T.Group(); group.add(pivot);
    return {group,pivot};
  });
  const createRig = HeroGear.factory(ref),weaponFX=HeroGear.weaponEffects(scene);
  const cache = new Map(), requests = new Map();
  function load(file) {
    if (!requests.has(file)) requests.set(file,GLTFLite.load('/assets/models/'+file+'.glb')
      .then(model=>ref.hqCache.set(file,model)).catch(e=>{requests.delete(file);throw e;}));
    return requests.get(file);
  }
  function make(key, version, style) {
    const id = key + version;
    if (cache.has(id)) return cache.get(id);
    const rig = version===2 ? ref.glb(key) : version===1 ? createRig(key,'high') : ref.builders[key]();
    if(version===0) {
      const groups=[];
      rig.root.traverse(o=>{if(o.isGroup) groups.push(o);});
      groups.forEach(group=>ref.bake(group));
    }
    if(rig.body) ref.pose(rig,{style,floaty:key==='lich'},0);
    // Normalize once from the visible, posed vertices. Static GLB bounds include the bind pose.
    rig.root.updateMatrixWorld(true);
    const point = new T.Vector3(), bounds = new T.Box3();
    rig.root.traverseVisible(o=>{
      if(!o.isMesh) return;
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        point.fromBufferAttribute(p,i);
        if(o.isSkinnedMesh) o.boneTransform(i,point);
        bounds.expandByPoint(point.applyMatrix4(o.matrixWorld));
      }
    });
    const height = style==='blob' ? 1.18 : style==='critter' ? 1.55 : 2;
    const scale = height/(bounds.max.y-bounds.min.y);
    rig.root.scale.multiplyScalar(scale); rig.root.position.y=-bounds.min.y*scale;
    cache.set(id,rig); return rig;
  }
  let index=0, view=innerWidth<=760?'1':'all', action='idle', spin=false;
  let paused=matchMedia('(prefers-reduced-motion: reduce)').matches, time=0, last=0;
  let yaw=.32, pitch=.21, zoom=1, dirty=true, serial=0;
  const labels={headwear:'头饰',hair:'头发',mainHand:'右手',offHand:'左手',back:'箭袋',cape:'披风',
    mantle:'披肩',harness:'背带',belt:'腰带',charm:'挂饰',crest:'头冠',chest:'胸甲',skirt:'袍摆',
    shoulderL:'左肩',shoulderR:'右肩',bracerL:'左护腕',bracerR:'右护腕',bootL:'左靴',bootR:'右靴'};
  const counters=$('captions').querySelectorAll('small');
  let recount=true;
  function countFaces() {
    slots.forEach(({rig},i)=>{
      let count=0;
      rig?.root.traverseVisible(o=>{
        if(o.isMesh) count+=(o.geometry.index||o.geometry.attributes.position).count/3;
      });
      counters[i].textContent=rig?count.toLocaleString('en-US')+' 三角面':'';
    });
    $('partsCount').textContent=counters[1].textContent;
    recount=false;
  }
  function stowed(rig,name) {
    return name==='offHand' && rig.outfit?.weapon==='greatblade';
  }
  function restoreParts(rig) {
    for(const name of Object.keys(rig.sockets))rig.setVisible(name,!stowed(rig,name));
    parts(rig);recount=dirty=true;
  }
  function parts(rig) {
    $('parts').replaceChildren();
    for(const [name,label] of Object.entries(labels)) {
      const socket=rig.sockets[name];
      if(!socket || !socket.children.length || stowed(rig,name)) continue;
      const button=document.createElement('button');
      button.textContent=label;button.dataset.slot=name;
      button.setAttribute('aria-pressed',String(socket.visible));
      button.onclick=()=>{
        rig.setVisible(name,!socket.visible);
        button.setAttribute('aria-pressed',String(socket.visible));
        recount=dirty=true;
      };
      $('parts').append(button);
    }
  }
  function setButtons(group,field,value) {
    for(const b of $(group).children) b.setAttribute('aria-pressed',String(b.dataset[field]===value));
  }
  function layout() {
    const w=canvas.clientWidth, h=canvas.clientHeight, count=view==='all'?3:1;
    if(!w||!h) return;
    renderer.setSize(w,h,false);
    const active=action==='cast'||action==='attack';
    const span=count===3?(active?3.9:3.15):(active?3.4:2.7);
    const unit=Math.min(h/(active?3.95:3.22),w/(count*span))*zoom;
    const x=w/(2*unit), y=h/(2*unit);
    Object.assign(camera,{left:-x,right:x,top:y,bottom:-y}); camera.updateProjectionMatrix();
    slots.forEach(({group},i)=>{
      group.visible=count===3||String(i)===view;
      group.position.x=count===3?(i-1)*x*2/3:0;
    });
    $('captions').hidden=count!==3; setButtons('modes','view',view); dirty=true;
    $('gear').hidden=view!=='all' && view!=='1';
    $('wardrobe').hidden=$('gear').hidden || index>=3;
  }
  function attach(i,rig) {
    const slot=slots[i]; slot.pivot.clear(); slot.rig=rig;
    if(rig) slot.pivot.add(rig.root);
    recount=dirty=true;
  }
  async function select(n) {
    const ticket=++serial;
    index=(n+entries.length)%entries.length;
    const [key,name,style]=entries[index], cfg=ref.config[key];
    picker.value=key; $('name').textContent=name;
    const critter = style==='critter';
    $('category').textContent=(critter?'小动物':index<3?'英雄':index<9?'怪物':'首领')+'   /   '+String(index+1).padStart(2,'0')+' · '+entries.length;
    for(const b of $('poses').children) b.hidden=critter && ['attack','cast'].includes(b.dataset.pose);
    if(critter && action!=='run') {
      action='idle'; setButtons('poses','pose',action); layout();
    }
    history.replaceState(null,'','#'+key);
    $('stage').dataset.ready='loading'; $('status').textContent='';
    attach(0,make(key,0,style)); attach(1,make(key,1,style)); attach(2,null);
    const rig=slots[1].rig;
    $('wardrobe').hidden=$('gear').hidden || !rig.wear;
    if(rig.wear) {
      HeroGear.labRestore(rig);
      HeroGear.editor($('outfitEditor'),rig,zh=>zh,slot=>{
        restoreParts(rig);
        spin=false;yaw=slot==='cape'?Math.PI:.32;sync();
      });
    }
    parts(rig);
    try {
      const files=[cfg.model,cfg.handL?.m,cfg.handR?.m,cfg.greenHood?'Skeleton_Rogue':null].filter(Boolean);
      await Promise.all(files.map(load));
      if(ticket!==serial) return;
      attach(2,make(key,2,style)); $('stage').dataset.ready=key;
    } catch(e) {
      if(ticket!==serial) return;
      $('stage').dataset.ready='error'; $('status').textContent='GLB 加载失败，仍可查看两版程序化模型'; console.error(e);
    }
  }
  function draw() {
    const [key,,style]=entries[index],run=action==='run',attack=action==='attack',casting=action==='cast';
    const current=slots[1].rig;
    const quiver=key==='ranger'&&attack&&current?.drawBow&&current.outfit.weapon!=='twinfang';
    const wind=quiver?1.52:.6,period=wind+1,phase=time%period;
    const cycle=key==='knight'&&attack&&current?.outfit.weapon!=='greatblade'?period*3:period;
    const max=Math.round(cycle*1000)-1;
    if(Number($('scrub').max)!==max)$('scrub').max=max;
    const state={style,floaty:key==='lich',moving:run,walk:time*8,casting:casting&&index<3,
      windK:casting&&index>=3 ? .85+.15*Math.sin(time*3):attack&&phase<wind?phase/wind:0,
      swordCut:Math.floor((time%cycle)/period),
      quiverT:quiver&&phase<wind?phase/wind:null,
      atkDur:.68,atkT:attack&&phase>=wind?Math.max(0,wind+.68-phase):0};
    for(const {group,pivot,rig} of slots) {
      if(!group.visible||!rig) continue;
      pivot.rotation.set(0,yaw,0,'YXZ');
      pivot.position.y=0; pivot.scale.setScalar(1);
      if(style==='critter') {
        const stride = Math.sin(time*9.9);
        const peck = run ? 0 : Math.max(0,Math.sin(time*6)) ** 4;
        rig.adjustPose?.({...state,peck},time);
        pivot.rotation.z=run ? stride*.08 : 0;
        pivot.rotation.x=peck*(rig.isKayKit ? .12 : .24);
        pivot.position.y=run ? Math.abs(stride)*.15 : peck*(rig.isKayKit ? .105 : .025);
      } else if(rig.blob) {
        rig.adjustPose?.(state,time);
        const hop=run||attack?Math.max(0,Math.sin(time*(run?7:4))):0;
        const squash=casting ? .69+.04*Math.sin(time*9):1+.04*Math.sin(time*3)+hop*.13;
        pivot.position.y=hop*.5; pivot.scale.set(1/Math.sqrt(squash),squash,1/Math.sqrt(squash));
      } else {
        ref.pose(rig,state,time);
      }
    }
    const target=style==='blob' ? .57 : style==='critter' ? .77 : (attack||casting) ? 1.26 : .94;
    camera.position.set(0,target+10*Math.sin(pitch),10*Math.cos(pitch)); camera.lookAt(0,target,0);
    $('scrub').value=Math.round((time%cycle)*1000);
    if(recount || style==='bow') countFaces();
    weaponFX(slots[1].group.visible?slots[1].rig:null,time,false);
    renderer.render(scene,camera);
  }
  function frame(now) {
    const dt=Math.min(.1,(now-last)/1000); last=now;
    if(!paused) {time+=dt; if(spin)yaw+=dt*.64;dirty=true;}
    if(dirty) {draw();dirty=false;}
    requestAnimationFrame(frame);
  }
  function sync(){ $('pause').textContent=paused?'播放':'暂停'; $('spin').setAttribute('aria-pressed',String(spin)); dirty=true; }
  function reset(){
    yaw=.32; pitch=.21;zoom=1;spin=false;
    const rig=slots[1].rig;
    restoreParts(rig);layout();sync();
  }
  $('scrub').oninput=()=>{paused=true;spin=false;time=Number($('scrub').value)/1000;sync();};
  $('pause').onclick=()=>{paused=!paused;sync();};
  $('spin').onclick=()=>{spin=!spin;if(spin)paused=false;sync();};
  $('reset').onclick=canvas.ondblclick=reset;
  $('prev').onclick=()=>select(index-1); $('next').onclick=()=>select(index+1);
  picker.onchange=()=>select(picker.selectedIndex);
  window.addEventListener('hashchange',()=>{
    const n=entries.findIndex(([key])=>key===location.hash.slice(1));
    if(n!==-1 && n!==index) select(n);
  });
  $('modes').onclick=e=>{if(e.target.dataset.view){view=e.target.dataset.view;zoom=1;layout();}};
  $('poses').onclick=e=>{
    if(!e.target.dataset.pose)return;
    action=e.target.dataset.pose; time=paused ? .78 : 0;setButtons('poses','pose',action);layout();
  };
  let drag;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e;spin=false;sync();};
  canvas.onlostpointercapture=()=>{drag=null;};
  function rotate(dx,dy){yaw+=dx;pitch=T.MathUtils.clamp(pitch+dy,.04,Math.PI/2-.001);dirty=true;}
  canvas.onpointermove=e=>{
    if(drag?.pointerId!==e.pointerId)return;
    rotate((e.clientX-drag.clientX)*.012,(e.clientY-drag.clientY)*.009);drag=e;
  };
  canvas.onwheel=e=>{e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.6,2.3);layout();};
  canvas.onkeydown=e=>{
    const step={ArrowLeft:[-.17,0],ArrowRight:[.17,0],ArrowUp:[0,.1],ArrowDown:[0,-.1]}[e.key];
    if(step){e.preventDefault();rotate(...step);}
  };
  new ResizeObserver(layout).observe(canvas);
  layout();sync();select(Math.max(0,entries.findIndex(([key])=>key===location.hash.slice(1))));requestAnimationFrame(frame);
})();
