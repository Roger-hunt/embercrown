'use strict';
// The loadout stores style IDs only. All joint references stay on the actor.
window.HeroGear = (() => {
  const slots = {
    weapon:['武器','Weapon'], shield:['盾牌','Shield'], headwear:['头饰','Head'],
    armor:['护甲','Armor'], cape:['披风','Cape']
  };
  const styles = {
    base:['赤誓','Ember'],frost:['星霜','Frost'],dawn:['曜阳','Sun'],jade:['翠羽','Jade'],
    goblin:['哥布林','Goblin'],deepOne:['深潜','Tide'],
    skeleton:['骸骨','Bone'],cultist:['教团','Cult'],
    lich:['巫妖','Lich'],blackKnight:['黑骑士','Dread'],none:['卸下','Off']
  };
  const outfits=Object.keys(styles).filter(k=>k!=='none');
  // A single inventory slot may span multiple moving joints. The joints stay
  // on the wearer, only their local geometry is swapped.
  const clothing=['belt','bracerL','bracerR','bootL','bootR'];
  const armor = {
    knight:[...clothing,'thighL','thighR','chest','shoulderL','shoulderR','mantle'],
    ranger:[...clothing,'harness','shoulderL','shoulderR','mantle'],
    mage:[...clothing,'skirt','mantle','charm']
  };
  const heroes = Object.keys(armor);
  function parts(cls) {
    if (!heroes.includes(cls)) return {};
    return {weapon:cls==='ranger'?['offHand','back','mainHand']:['mainHand'], ...(cls==='knight'?{shield:['offHand']}:{}),
      headwear:['headwear'],armor:armor[cls],cape:['cape']};
  }
  const options=(slot,cls)=>{
    if(slot==='headwear'||slot==='cape')return [...outfits,'none'];
    if(slot==='weapon'||slot==='shield')return outfits.concat(window.RunGear?.singles(cls,slot)||[]);
    return outfits;
  };
  function normalize(cls, value) {
    const result={};
    for(const slot of Object.keys(parts(cls))) result[slot]=options(slot,cls).includes(value?.[slot])?value[slot]:'base';
    return result;
  }
  const session = new Map(), storageKey = cls => 'ec_gear_v1_'+cls;
  function read(cls) {
    if(session.has(cls)) return {...session.get(cls)};
    try { return normalize(cls,JSON.parse(localStorage.getItem(storageKey(cls)))); }
    catch { return normalize(cls); }
  }
  function save(cls,value) {
    const data=normalize(cls,value);
    try { localStorage.setItem(storageKey(cls),JSON.stringify(data));session.delete(cls);return true; }
    catch { session.set(cls,data);return false; }
  }
  // Use the baked weapon surfaces for the moving highlight. Neither the shared
  // outfit template nor its material may change when one hero visits the forge.
  const clock={value:0},finishes=new WeakMap();
  const tints={blade:0x64bcff,staff:0xff8342,bow:0x39e7b1,bolt:0x38d9ed,dagger:0xb174ff};
  function finish(base,kind,level){
    let cache=finishes.get(base);
    if(!cache)finishes.set(base,cache=new Map());
    const id=kind+level;
    if(cache.has(id))return cache.get(id);
    const mat=base.clone(),tint=new THREE.Color(tints[kind]);
    mat.name='temper.'+id;
    mat.customProgramCacheKey=()=>'temper-v1';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.forgeTime=clock;
      shader.uniforms.forgeTint={value:tint};
      // Coordinate along the blade or limb. Exclude the hilt and shaft.
      shader.uniforms.forgeMask={value:new THREE.Vector4(kind==='bolt'?1:0,
        kind==='staff'?.77:kind==='blade'?.21:.1,
        kind==='blade'?1:kind==='bolt'?.36:.52,level/5)};
      shader.vertexShader='varying vec3 forgedPos; varying float forgeRim;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nforgedPos = position; forgeRim = 1.0-abs(normalize(normalMatrix*normal).z);');
      shader.fragmentShader='varying vec3 forgedPos; varying float forgeRim; uniform vec3 forgeTint; uniform vec4 forgeMask; uniform float forgeTime;\n'+
        shader.fragmentShader.replace('#include <tonemapping_fragment>',`
          float power = forgeMask.w;
          float u = (mix(forgedPos.y, abs(forgedPos.x), forgeMask.x)-forgeMask.y)/forgeMask.z;
          float sweep = 1.0 - smoothstep(0.01, 0.17, abs(u - fract(forgeTime * 0.48)*2.1 + 0.28));
          float gleam = power * smoothstep(0.0, 0.22, u);
          gl_FragColor.rgb += gleam * (forgeTint*(0.28 + 0.48*forgeRim + 0.15*sin(3.0*forgeTime + 5.0*u))
            + mix(forgeTint, vec3(1.0,0.79,0.34),power*power) * sweep * (0.35+power));
          #include <tonemapping_fragment>`);
    };
    cache.set(id,mat);
    return mat;
  }
  function temperWeapon(rig,level){
    rig.temperLevel=level;
    rig.tips=[];
    if(!level)return;
    const T=THREE;
    for(const slot of ['mainHand','offHand']){
      if(slot==='offHand'&&rig.modelKey!=='ranger')continue;
      rig.sockets[slot].traverse(axis=>{
        const kind=axis.userData.temper;
        if(!kind)return;
        const mesh=axis.children.find(o=>o.isMesh&&!o.userData.noFlash&&o.material.vertexColors);
        if(!mesh)return;
        mesh.material=finish(mesh.material,kind,level);
        const geo=mesh.geometry;
        if(!geo.boundingBox)geo.computeBoundingBox();
        const tip=geo.boundingBox.max;
        function add(x,y,z){
          rig.tips.push({axis,kind,local:new T.Vector3(x,y,z),last:new T.Vector3(),now:new T.Vector3()});
        }
        if(kind==='bolt')for(const side of [-1,1])add(side*.46,.27,0);
        else if(kind==='bow')add(0,.575,-.19);
        else if(kind==='dagger')add(axis.userData.side*.155,.58,0);
        else if(kind==='staff')add(0,tip.y-.14,0);
        else add(rig.stormFX ? .09 : 0,tip.y*.86,0);
      });
    }
  }

  // A world-space ring buffer for the local hero. The particles never borrow
  // combat sparks or gameplay RNG. Both blades (or bow tips) share one draw.
  function weaponEffects(scene){
    const T=THREE,limit=80,geo=new T.BufferGeometry();
    const pos=new T.BufferAttribute(new Float32Array(limit*3),3).setUsage(T.DynamicDrawUsage);
    const info=new T.BufferAttribute(new Float32Array(limit*4),4).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',pos);geo.setAttribute('mote',info);
    const uniforms={age:clock,tint:{value:new T.Color()},pixels:{value:1}};
    const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,premultipliedAlpha:true,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec4 mote;
        uniform float age, pixels;
        varying float fade, star;
        void main(){
          float t=clamp((age-mote.x)/max(mote.y,0.001),0.0,1.0);
          fade=(1.0-t)*(1.0-t);
          star=step(0.78,mote.w);
          float a=mote.w*31.4;
          vec3 drift=vec3(cos(a)*.1,.12+.28*mote.w,sin(a)*.1)*t;
          vec4 p=projectionMatrix*viewMatrix*vec4(position+drift,1.0);
          gl_Position=p;
          gl_PointSize=clamp(pixels*projectionMatrix[1][1]*mote.z*(1.0-.54*t)/max(.1,p.w),1.0,96.0);
        }`,
      fragmentShader:`
        uniform vec3 tint;
        varying float fade,star;
        void main(){
          vec2 d=abs(gl_PointCoord*2.0-1.0);
          float glow=max(0.0,1.0-length(d));
          float core=1.0-smoothstep(.06,.32,d.x+d.y);
          float rays=max(0.0,1.0-min(d.x,d.y)*13.0)*glow*star;
          // The Lab canvas is transparent. Give the halo itself coverage,
          // otherwise each additive point leaves a black square on the page.
          vec3 light=tint*(glow*glow*.82+rays)+vec3(core);
          gl_FragColor=vec4(light,min(1.0,max(max(light.r,light.g),light.b)))*fade;
        }`});
    const points=new T.Points(geo,mat),size=new T.Vector2(),origin=new T.Vector3(),prev=new T.Vector3();
    points.name='weaponTrail';points.frustumCulled=false;points.visible=false;
    points.onBeforeRender=renderer=>{uniforms.pixels.value=renderer.getDrawingBufferSize(size).y*.5;};
    scene.add(points);
    let source,lastTime=0,cursor=0,count=0,carry=0,serial=0;
    return (rig,time,low)=>{
      clock.value=time;
      const level=rig?.temperLevel||0;
      const tips=level>=2&&rig.root.visible?rig.tips:null;
      const kind=tips&&(rig.ravenBlade&&!rig.ravenBlade.visible?'bow':tips[0]?.kind);
      const dt=time-lastTime;
      lastTime=time;
      if(kind)rig.root.getWorldPosition(origin);
      const reset=source!==tips||!kind||kind!==points.userData.kind||dt<0||dt>.15||prev.distanceToSquared(origin)>4;
      source=tips;points.userData.kind=kind;prev.copy(origin);
      if(reset){
        cursor=count=carry=0;points.visible=false;geo.setDrawRange(0,0);
        if(!kind)return;
        uniforms.tint.value.setHex(tints[kind]);
      }
      if(!dt&&!reset)return;
      const capacity=low?32:limit;
      const rate=[0,0,6,15,23,32][level]*(low?.55:1);
      carry+=reset?1:dt*rate;
      const idle=Math.floor(carry);carry-=idle;
      for(const tip of tips){
        if(tip.kind!==kind)continue;
        const {axis,local,last,now}=tip;
        let visible=true;
        for(let node=axis;node;node=node.parent)if(!node.visible){visible=false;break;}
        if(!visible){tip.hidden=true;continue;}
        axis.updateWorldMatrix(true,false);
        axis.localToWorld(now.copy(local));
        if(reset||tip.hidden)last.copy(now);
        tip.hidden=false;
        const distance=last.distanceTo(now);
        const n=Math.max(idle,level<3?0:Math.min(low?3:8,Math.floor(distance*(level-1)*(low?1.1:2.2))));
        for(let i=1;i<=n;i++){
          const k=i/n,r=(++serial*.618033989)%1;
          pos.setXYZ(cursor,last.x+(now.x-last.x)*k,last.y+(now.y-last.y)*k,last.z+(now.z-last.z)*k);
          info.setXYZW(cursor,time-(reset?0:dt*(1-k)),.095+.047*level+.08*r,(.075+.035*level)*(.65+r),r);
          cursor=(cursor+1)%capacity;count=Math.min(count+1,capacity);
        }
        last.copy(now);
        if(n)pos.needsUpdate=info.needsUpdate=true;
      }
      geo.setDrawRange(0,count);points.visible=count>0;
    };
  }

  // Build each style lazily, once per hero and quality. Mixed outfits share geometry
  // and materials, while animated transforms belong to each individual wearer.
  function factory(tools) {
    const templates=new Map();
    let polished;
    function template(key,quality,style='base') {
      const id=quality+':'+key+':'+style;
      if(!templates.has(id)) {
        const rig=buildUpgradedModel(key,quality,tools,style);
        const groups=[];
        rig.root.traverse(o=>{if(o.isGroup) groups.push(o);});
        for(const group of groups){
          // Only the ornament assemblies are rigid. Bowstrings and the arrow
          // stay outside these groups, as do every moving joint and socket.
          if(group.userData.rigidTrim){
            // Shared vertex colors keep the lightning channel and both bevels
            // in one draw. Specular highlights follow the swing and the camera.
            if(group.userData.polished)polished??=new THREE.MeshPhongMaterial({
              vertexColors:true,specular:0xd6edff,shininess:24,emissive:0x131c29,
              color:new THREE.Color().setRGB(1.68,1.72,1.76)
            });
            tools.bake(group,{recursive:true,mat:group.userData.polished?polished:undefined});
            group.remove(...group.children.filter(child=>child.isGroup));
          }else tools.bake(group);
        }
        templates.set(id,rig);
      }
      return templates.get(id);
    }
    return (key,quality,value) => {
      const rig=cloneUpgradedModel(template(key,quality));
      if(!heroes.includes(key)) return rig;
      rig.outfit=normalize(key);
      rig.temperLevel=0;
      rig.wear = (next,gear) => {
        // Cosmetic previews retain the slot level. An empty slot has no effect.
        const level=gear?(gear.worn.weapon?RunGear.level(gear,'weapon'):0):rig.temperLevel;
        const data=normalize(key,next);
        if(window.RunGear?.specialist(next?.weapon)?.cls===key)data.weapon=next.weapon;
        // Reward-only style. Keep it outside the Lab presets and stored base outfit.
        for(const slot of Object.keys(data))if(next?.[slot]==='eclipse')data[slot]='eclipse';
        const refresh=level!==rig.temperLevel||data.weapon!==rig.outfit.weapon;
        for(const [slot,names] of Object.entries(parts(key))) {
          const style=data[slot];
          if(style===rig.outfit[slot]&&!(slot==='weapon'&&refresh)) continue;
          // Build each look on the wearer's rig. A shared hand socket alone does
          // not imply a compatible grip, silhouette or animation hierarchy.
          const source=style==='none'?null:template(key,quality,style);
          for(const name of names) rig.equip(name,source?.sockets[name].children[0].clone(true));
        }
        if(key==='knight')rig.sockets.offHand.visible=data.weapon!=='greatblade';
        rig.outfit=data;
        if(refresh)temperWeapon(rig,level);
      };
      rig.wear(value);
      return rig;
    };
  }
  // Lab drafts include preview-only drops. They never enter the save or roster.
  const labKey=cls=>'ec_lab_fit_v1_'+cls;
  const labStyles={...styles,eclipse:['蚀月守誓','Eclipse Oath']};
  function labOptions(cls,slot){
    const list=options(slot,cls).concat('eclipse');
    if(slot==='weapon')for(const [id,item] of Object.entries(RunGear.advanced))if(item.cls===cls)list.push(id);
    return list;
  }
  const labName=id=>labStyles[id]||RunGear.unique[id].title;
  function labRead(cls){
    let data;
    try{data=JSON.parse(localStorage.getItem(labKey(cls)));}catch{}
    const outfit=read(cls);
    for(const slot of Object.keys(outfit)){
      const style=data?.outfit?.[slot];
      if(labOptions(cls,slot).includes(style))outfit[slot]=style;
    }
    return {outfit,level:RunGear.level({temper:{weapon:data?.level}},'weapon')};
  }
  function labWear(rig,outfit,level,remember=true){
    rig.wear(outfit,{worn:{weapon:true},temper:{weapon:level}});
    if(remember)try{
      localStorage.setItem(labKey(rig.modelKey),JSON.stringify({outfit:rig.outfit,level:rig.temperLevel}));
    }catch{return false;}
    return true;
  }
  function labRestore(rig){
    const {outfit,level}=labRead(rig.modelKey);
    labWear(rig,outfit,level,false);
  }
  function editor(root,rig,t,onPreview) {
    const key=rig.modelKey;
    root.replaceChildren();
    const buttons=[];
    const add=(parent,tag,label)=>{
      const node=document.createElement(tag);node.textContent=label;parent.append(node);return node;
    };
    function button(parent,label,action) {
      const b=add(parent,'button',label);b.type='button';b.onclick=action;return b;
    }
    function sync() {
      for(const b of presets.querySelectorAll('button')) b.setAttribute('aria-pressed',String(Object.values(rig.outfit).every(s=>s===b.dataset.preset)));
      for(const b of levels.children)if(b.dataset.level)b.setAttribute('aria-pressed',String(rig.temperLevel===Number(b.dataset.level)));
      saveButton.disabled=Object.keys(rig.outfit).some(slot=>!options(slot,key).includes(rig.outfit[slot])||RunGear.standalone[rig.outfit[slot]]);
      for(const b of buttons) b.setAttribute('aria-pressed',String(rig.outfit[b.dataset.part]===b.dataset.style));
    }
    function preview(next,slot,level=rig.temperLevel) {
      const stored=labWear(rig,next,level);
      sync();
      message.textContent=stored?t('已记住试穿 · 强化与特殊装备仅供预览','Preview remembered · Special items and tempering are preview only'):t('存储不可用 · 仅本页生效','Session only');
      onPreview(slot);
    }
    const levels=add(root,'div','');levels.className='gear-row gear-presets';
    add(levels,'span',t('武器强化','Tempering'));
    for(let i=0;i<=RunGear.costs.length;i++){
      const b=button(levels,'+'+i,()=>preview(rig.outfit,'weapon',i));b.dataset.level=i;
    }
    const presets=add(root,'div','');presets.className='gear-row gear-presets';
    add(presets,'span',t('全身','All'));
    for(const style of outfits) {
      const b=button(presets,t(...styles[style]),()=>preview(Object.fromEntries(Object.keys(parts(key)).map(k=>[k,style]))));
      b.dataset.preset=style;
    }
    for(const slot of Object.keys(parts(key))) {
      const row=add(root,'div','');row.className='gear-row';row.setAttribute('role','group');
      const title=t(...slots[slot]);row.setAttribute('aria-label',title);add(row,'span',title);
      for(const style of labOptions(key,slot)) {
        const b=button(row,t(...labName(style)),()=>preview({...rig.outfit,[slot]:style},slot));
        b.dataset.part=slot;b.dataset.style=style;buttons.push(b);
      }
    }
    const actions=add(root,'div','');actions.className='gear-actions';
    button(actions,t('撤销试穿','Revert'),()=>preview(read(key),null,0));
    const saveButton=button(actions,t('保存基础外观','Save base look'),()=>{
      const ok=save(key,rig.outfit);
      message.textContent=ok?t('已保存 · 仅本机可见','Saved on this device'):t('存储不可用 · 仅本页生效','Storage unavailable · This page only');
    });
    saveButton.className='gear-save';
    const message=add(root,'div',t('试穿自动记忆 · 特殊装备仅供预览','Preview remembered locally'));
    message.className='gear-note';message.setAttribute('role','status');sync();
  }
  // Stable order for the optional roster field, independent of inventory data.
  const codes=['','base','frost','dawn','jade','goblin','deepOne','skeleton','cultist','lich','blackKnight','none','eclipse'];
  function encode(worn){
    // Neither hand can be hidden. Each has one class-specific look at 'b'.
    // Older clients safely ignore 'b' on a weapon.
    const value=Object.keys(slots).map(k=>{
      if(Object.hasOwn(window.RunGear?.standalone||{},worn[k])&&RunGear.standalone[worn[k]].slot===k)return 'b';
      if(worn[k]==='none'&&k!=='headwear'&&k!=='cape')return '0';
      return Math.max(0,codes.indexOf(worn[k])).toString(16);
    }).join('');
    return value==='00000'?undefined:value;
  }
  function decode(cls,value){
    const out={},allowed=parts(cls);
    if(typeof value==='string'&&/^[0-9a-c]{5}$/.test(value))Object.keys(slots).forEach((slot,i)=>{
      const single=value[i]==='b'&&(slot==='shield'||slot==='weapon');
      const style=single?window.RunGear?.singles(cls,slot)[0]:codes[parseInt(value[i],16)];
      if(style&&allowed[slot]&&(style==='eclipse'||options(slot,cls).includes(style)))out[slot]=style;
    });
    return out;
  }
  return {factory,weaponEffects,labRestore,labWear,labOptions,labName,editor,read,normalize,heroes,parts,encode,decode};
})();
