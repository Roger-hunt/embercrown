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
      rig.wear = next => {
        const data=normalize(key,next);
        if(window.RunGear?.specialist(next?.weapon)?.cls===key)data.weapon=next.weapon;
        // Reward-only style. Keep it outside the Lab presets and stored base outfit.
        for(const slot of Object.keys(data))if(next?.[slot]==='eclipse')data[slot]='eclipse';
        for(const [slot,names] of Object.entries(parts(key))) {
          const style=data[slot];
          if(style===rig.outfit[slot]) continue;
          // Build each look on the wearer's rig. A shared hand socket alone does
          // not imply a compatible grip, silhouette or animation hierarchy.
          const source=style==='none'?null:template(key,quality,style);
          for(const name of names) rig.equip(name,source?.sockets[name].children[0].clone(true));
        }
        if(key==='knight')rig.sockets.offHand.visible=data.weapon!=='greatblade';
        rig.outfit=data;
      };
      rig.wear(value);
      return rig;
    };
  }
  // The Lab previews changes immediately and saves the base outfit on request.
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
      for(const b of buttons) b.setAttribute('aria-pressed',String(rig.outfit[b.dataset.part]===b.dataset.style));
    }
    function preview(next,slot) {
      rig.wear(next);sync();message.textContent=t('试穿中 · 仅改变外观','Preview · Cosmetic only');onPreview(slot);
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
      for(const style of options(slot,key)) {
        const b=button(row,t(...(styles[style]||RunGear.standalone[style].title)),()=>preview({...rig.outfit,[slot]:style},slot));
        b.dataset.part=slot;b.dataset.style=style;buttons.push(b);
      }
    }
    const actions=add(root,'div','');actions.className='gear-actions';
    button(actions,t('撤销试穿','Revert'),()=>preview(read(key)));
    const saveButton=button(actions,t('保存搭配','Save'),()=>{
      const ok=save(key,rig.outfit);
      message.textContent=ok?t('已保存 · 仅本机可见','Saved on this device'):t('存储不可用 · 仅本页生效','Storage unavailable · This page only');
    });
    saveButton.className='gear-save';
    const message=add(root,'div',t('仅改变外观 · 保存在本机','Cosmetic only · Saved locally'));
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
  return {factory,editor,read,normalize,heroes,parts,encode,decode};
})();
