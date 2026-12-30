// Arena and Moonfall. Casts use combat time and lock their geometry before the warning appears.
(typeof window==='undefined'?module.exports:window).ArenaBoss = (() => {
  const spells = {
    ogre: [
      { id:'quake', duration:2, inner:4.8, radius:11.5, name:['裂地震波','Fault Ring'], hint:['贴近或远离','Move in or out'] },
      { id:'slam', duration:1.8, inner:0, radius:5.4, name:['碎岩重锤','Crush'], hint:['离开内圈','Move out'] },
    ],
    lich: [
      { id:'gaze', duration:2.5, gaze:true, name:['蚀目凝视','Death Gaze'], hint:['背对巫妖','Turn away'] },
      { id:'echo', duration:2.2, gaze:true, name:['移形追闪','Afterflash'], hint:['再次背对','Turn away again'] },
    ],
    blackKnight: [
      { id:'cut', duration:1.9, width:4, name:['断门斩','Gate Cleaver'], hint:['侧移出线','Sidestep'] },
      { id:'cross', duration:1.7, width:4, name:['十字返刃','Crosscut'], hint:['躲开横斩','Dodge across'] },
    ],
  };
  function ready(e,cycle,dt) {
    if ((cycle !== 1 && cycle !== 2) || !spells[e.type]) return false;
    e.specialCD = Math.max(0,(e.specialCD || 0)-dt);
    e.summonLock = Math.max(0,(e.summonLock || 0)-dt);
    return !e.specialCD && !e.summonLock && e.spawnT <= 0 && e.state === 'chase' && e.hp <= e.maxHp * .7;
  }
  function lock(e,p,previous) {
    const spell = spells[e.type][previous ? 1 : 0];
    const center = spell.width ? previous || p : e;
    const angle = previous ? previous.angle + Math.PI/2 : Math.atan2(p.x-e.x,p.z-e.z);
    return {...spell, follow:!!previous, x:center.x, z:center.z, angle, left:spell.duration};
  }
  function danger(mark,p) {
    const dx = mark.x-p.x, dz = mark.z-p.z;
    if (mark.gaze) return Math.sin(p.face)*dx + Math.cos(p.face)*dz > .5*Math.hypot(dx,dz);
    if (mark.width) return Math.abs(Math.cos(mark.angle)*dx-Math.sin(mark.angle)*dz) <= mark.width/2;
    const r = Math.hypot(dx,dz);
    return r >= mark.inner && r <= mark.radius;
  }
  // Prefer the far side of the player. Near a wall, find a clear flank instead.
  function blink(e,p,confine) {
    const heading = Math.atan2(p.x-e.x,p.z-e.z);
    for (const offset of [0, .8, -.8, 1.5, -1.5, 2, -2]) {
      const a = heading+offset;
      const spot = {x:p.x+Math.sin(a)*7,z:p.z+Math.cos(a)*7,r:e.r};
      confine(spot);
      if (Math.hypot(spot.x-p.x,spot.z-p.z) >= 4 && Math.hypot(spot.x-e.x,spot.z-e.z) >= 4) return spot;
    }
    return e;
  }

  // All meshes here use cached geometry and private, disposable materials.
  function warning(mark,T,geo,fxMat,arenaRadius) {
    const root = new T.Group();
    root.position.set(mark.x,.085,mark.z);
    const mesh = (shape,color,opacity) => {
      const m = new T.Mesh(shape,fxMat(color,opacity));
      m.rotation.x = -Math.PI/2;
      root.add(m);
      return m;
    };
    let animate;
    if (mark.gaze) {
      const halo = mesh(geo('ring',.94,1,64),0x50ffbd,.9);
      const eye = new T.Group();
      root.add(eye); eye.position.y = 4.3;
      const shadow = new T.Mesh(geo('circle',.96,48),fxMat(0x122834,.91));
      shadow.scale.y = .54;
      const rim = new T.Mesh(geo('ring',.83,1,48),fxMat(0x6affbf,.96));
      rim.scale.y = .54;
      const iris = new T.Mesh(geo('circle',.37,32),fxMat(0xeaffbd,1));
      iris.scale.x = .48;
      shadow.renderOrder = 1;
      rim.renderOrder = iris.renderOrder = 2;
      eye.add(shadow,rim,iris);
      animate = (k,camera) => {
        eye.quaternion.copy(camera.quaternion);
        eye.scale.setScalar(.72+.56*k);
        halo.scale.setScalar(3.6-2.25*k);
      };
    } else if (mark.width) {
      root.rotation.y = mark.angle;
      const {sin,cos} = Math, a = mark.angle;
      const along = mark.x*sin(a)+mark.z*cos(a), across = mark.x*cos(a)-mark.z*sin(a);
      const length = 2*Math.sqrt(Math.max(0,arenaRadius**2-across**2));
      const rail = (w,color,alpha,x) => {
        const m = mesh(geo('plane',1,1),color,alpha);
        m.scale.set(w,length,1); m.position.set(x,0,-along);
        return m;
      };
      const bed = rail(mark.width,0x991134,.46,0);
      const rails = [-1,1].map(side => {
        rail(.13,0xffb291,.98,side*mark.width/2);
        return rail(.08,0xff6677,.95,side*mark.width/2);
      });
      animate = k => {
        bed.material.opacity = .32+.36*k;
        rails[1].position.x = mark.width*(1-k)/2;
        rails[0].position.x = -rails[1].position.x;
      };
    } else {
      const {inner,radius} = mark;
      const bed = mesh(geo('ring',inner,radius,80),0xc0440c,.38);
      for (const r of [inner,radius]) if (r) mesh(geo('ring',r-.075,r+.075,80),0xffdc83,.98);
      const wave = mesh(geo('ring',.98,1,80),0xffad54,.92);
      animate = k => {
        bed.material.opacity = .28+.34*k;
        wave.scale.setScalar(inner + k*(radius-inner));
      };
    }
    return {root,animate};
  }
  // Read remaining combat time directly, never schedule a separate wall-clock timer.
  const names={
    song:['月之挽歌','Elegy'],flower:['葬花','Bloom'],drain:['魂钉吸魂','Soul drain'],
    spikes:['骨刺','Bone spikes'],slash:['顺劈','Cleave'],wave:['冲击波','Shockwave'],
    cwind:['冲锋 · 侧移','Charge · Sidestep'],cleave:['顺劈 · 绕后','Cleave · Get behind'],
    smash:['重砸','Smash'],rock:['落石','Rockfall'],flurry:['三连斩','Triple slash'],
    ring:['环形暗弹','Orb ring'],blast:['咒爆','Hex'],summon:['召唤','Summon'],blink:['移形','Blink']
  };
  function timeline(b,r){
    if(r){
      const casts=[['song',r.song],['flower',r.flower],['drain',r.drain],[b.warn?.kind,b.warn]];
      let next=null;
      for(const [key,cast] of casts)if(cast&&names[key]&&(!next||cast.left<next[1]))next=[names[key],cast.left,cast.dur];
      return next;
    }
    if(b.runner){
      const m=b.runner;
      return [['拦截使者','Intercept'],Math.hypot(m.x-b.x,m.z-b.z)/m.speed,4];
    }
    if(b.reviveT>0)return [['复生','Revival'],b.reviveT,10];
    if(b.duel)return [b.duel.executed?['卫冕冠军参战','Champion joins']:['冠军处决','Execution'],b.duel.executed?b.duel.left:b.duel.left-1.2,b.duel.executed?1.2:3];
    if(b.invT>0)return [['第二阶段 · 免疫','Phase II · Immune'],b.invT,1.2];
    if(b.special)return [b.special.name,b.special.left,b.special.duration];
    const key=b.state==='cast'?b.spell:b.state==='smash'&&b.noSlam?'rock':b.state;
    if(names[key]&&b.t>0)return [names[key],b.t,b.t0||.8];
    if(!b.stage2&&!b.champion&&b.hp<=.55*b.maxHp)return [['即将进入第二阶段','Phase II soon'],0,0];
    if(b.enrageLeft>0&&b.enrageLeft<=10)return [['即将狂暴','Enrage'],b.enrageLeft,10];
    return null;
  }
  return {timeline,ready,lock,danger,blink,warning};
})();
