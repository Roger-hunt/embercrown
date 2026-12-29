'use strict';
// Reuse the menu rig for the fitting room. Preview never touches the player's gear.
window.StyleGallery = function({$,t,icon,clsText,close,turnDelta}){
  const panel=$('stylePanel'),stage=$('styleStage');
  const {looks,columns}=StyleGallery.atlas;
  const singles=slot=>RunGear.singles(cls,slot);
  function thumbnail(id){
    const art=document.createElement('i');
    art.setAttribute('aria-hidden','true');
    if(!id||id==='none'){
      art.textContent=id?'∅':'↺';
    }else if(Object.hasOwn(RunGear.standalone,id)){
      art.className='look-art';
      art.style.background='center / contain no-repeat url(assets/icons/'+id+'.webp?v=2)';
    }else{
      art.className='look-art';
      const x=columns.indexOf(cls+'/'+slot),y=looks.indexOf(id);
      art.style.backgroundImage='url('+StyleGallery.atlas.src+')';
      art.style.backgroundSize=columns.length*100+'% '+looks.length*100+'%';
      art.style.backgroundPosition=x*100/(columns.length-1)+'% '+y*100/(looks.length-1)+'%';
    }
    return art;
  }
  let cls,rig,book,draft,base,slot,angle=0,drag=null;
  const all=()=>RunGear.slots(cls);
  function button(parent,text,fn){
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;
  }
  function describe(text){$('styleNote').textContent=text;}
  // Drafts can include locked items. Only GearStash.saveStyle writes a live look.
  const memory=new Map(),draftKey=()=> 'ec_fitting_v1_'+cls;
  function restore(){
    let stored=memory.get(cls);
    try{stored=JSON.parse(localStorage.getItem(draftKey()))??stored;}catch{}
    if(!stored||typeof stored!=='object'||Array.isArray(stored))return {...book.worn};
    const valid={};
    for(const k of all()){
      const id=stored[k];
      if(looks.includes(id)||singles(k).includes(id)||(id==='none'&&(k==='headwear'||k==='cape')))valid[k]=id;
    }
    return valid;
  }
  function remember(){
    memory.set(cls,{...draft});
    try{localStorage.setItem(draftKey(),JSON.stringify(draft));}catch{}
    preview();
  }
  function forget(){
    memory.delete(cls);
    try{localStorage.removeItem(draftKey());}catch{}
  }
  function preview(){
    const outfit={...base,...draft};
    if(slot==='shield'&&draft.shield!=='eclipse')angle=outfit.shield==='oathbreaker'?-.085:.4;
    rig.wear(outfit);
    const locked=all().filter(k=>draft[k]&&!GearStash.canWear(book,k,draft[k]));
    $('styleSave').disabled=locked.length>0;
    const label=locked.map(k=>t(...RunGear.catalog[k].title)).join(' · ');
    const id=draft[locked.includes(slot)?slot:locked[0]];
    if(!locked.length)describe(t('试穿自动记忆，保存后应用到角色。','Preview remembered. Save to apply this look.'));
    else if(Object.hasOwn(RunGear.standalone,id))describe(label+t('未收藏 · 三周目第 15 波黑骑士掉落（20%）。',' locked · Cycle III, Wave 15 · Black Knight (20%).'));
    else if(id==='eclipse')describe(requirement());
    else describe(label+t('未收藏 · 同款装备入库后可保存。',' locked · Bank matching gear to save.'));
    for(const b of $('styleGrid').children)b.setAttribute('aria-pressed',String(b.dataset.look===(draft[slot]||'')));
    $('styleSet').setAttribute('aria-pressed',String(all().every(k=>draft[k]==='eclipse')));
  }
  function select(next){
    slot=next;
    angle=slot==='cape'?Math.PI:slot==='weapon'?-.38:0;
    for(const b of $('styleSlots').children)b.setAttribute('aria-pressed',String(b.dataset.slot===slot));
    const grid=$('styleGrid');grid.replaceChildren();
    function tile(id,name){
      const unlocked=!id||GearStash.canWear(book,slot,id);
      const b=button(grid,'',()=>{
        if(id)draft[slot]=id;else delete draft[slot];
        remember();
      });
      b.dataset.look=id;b.classList.toggle('uncollected',!unlocked);
      b.append(thumbnail(id),document.createTextNode(name));
      if(!unlocked){
        const lock=document.createElement('small');lock.setAttribute('aria-hidden','true');b.append(lock);
        b.setAttribute('aria-label',name+t('，未收藏，试穿',' · Locked, preview'));
      }
    }
    tile('',t('随装备','Use gear'));
    if(slot==='headwear'||slot==='cape')tile('none',t('隐藏','Hide'));
    for(const [id,label] of Object.entries(RunGear.appearances))tile(id,t(...label));
    tile('eclipse',t('蚀月守誓','Eclipse Oath'));
    for(const id of singles(slot))tile(id,t(...RunGear.standalone[id].title));
    preview();
  }
  function requirement(){return t('试穿中 · 用当前职业通关传说眠月遗迹，永久解锁全套。','Preview · Clear Legendary Moonfall with this class for the full outfit.');}
  $('styleSet').onclick=()=>{
    const full=Object.fromEntries(all().map(k=>[k,'eclipse']));
    angle=-.28;
    draft=full;remember();
  };
  $('styleReset').onclick=()=>{draft={};remember();};
  $('styleRevert').onclick=()=>{forget();draft={...book.worn};preview();};
  $('styleClose').onclick=()=>{drag=null;panel.hidden=true;close();};
  $('styleSave').onclick=()=>{
    try{
      if(!GearStash.saveStyle(cls,draft)){
        describe(t('外观未解锁，请重新打开幻化。','Appearance locked. Reopen Wardrobe.'));return;
      }
    }catch{describe(t('保存失败，原外观未改动。','Save failed. Your previous look is unchanged.'));return;}
    forget();$('styleClose').click();
  };
  $('styleLeft').onclick=()=>{angle-=Math.PI/4;};
  $('styleRight').onclick=()=>{angle+=Math.PI/4;};
  stage.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    stage.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  stage.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    angle+=turnDelta(e.clientX-drag.x,e.clientY-drag.y)*.014;drag.x=e.clientX;drag.y=e.clientY;
  };
  stage.onlostpointercapture=()=>{drag=null;};
  function open(id,model,actual,full){
    cls=id;rig=model;base=actual;book=GearStash.wardrobe(cls);draft=restore();
    panel.hidden=false;
    let count=0,total=0;
    for(const k of all()){
      const pool=looks.concat(singles(k));
      total+=pool.length;
      count+=pool.filter(s=>GearStash.canWear(book,k,s)).length;
    }
    $('styleName').textContent=clsText(cls).name;
    $('styleCount').textContent=t('收藏 ','Collection ')+count+' / '+total;
    $('styleTitle').textContent=t('幻化','Wardrobe');
    $('styleLeft').ariaLabel=t('向左转','Turn left');$('styleRight').ariaLabel=t('向右转','Turn right');
    $('styleSpin').textContent=t('拖动旋转','Drag to rotate');
    $('styleClose').ariaLabel=t('关闭试穿','Close preview');
    $('styleSave').textContent=t('保存幻化','Save look');
    $('styleRevert').textContent=t('还原已保存','Revert');
    $('styleReset').textContent=t('全部随装备','Use all gear');
    $('styleSetName').textContent=t('蚀月守誓','Eclipse Oath');
    $('styleSetGoal').textContent=book.eclipse?t('已收藏 · 试穿全套','Collected · Full outfit'):t('传说首通 · 试穿全套','Legendary clear · Preview');
    const tabs=$('styleSlots');tabs.replaceChildren();
    for(const k of all()){
      const spec=RunGear.catalog[k],b=button(tabs,'',()=>select(k));
      b.dataset.slot=k;b.innerHTML=icon(spec.icon);b.append(document.createTextNode(t(...spec.title)));
    }
    select('weapon');
    if(full)$('styleSet').click();
    $('styleScroll').scrollTop=0;tabs.firstChild.focus({preventScroll:true});
  }
  return {open,get angle(){return angle;},get active(){return !panel.hidden;}};
};

// The bag, forge and fitting room crop the same cells. Keep the order
// aligned with scripts/render-wardrobe.js, including the reward-only row.
StyleGallery.atlas={
  looks:[...Object.keys(RunGear.appearances),'eclipse'],
  columns:HeroGear.heroes.flatMap(hero=>RunGear.slots(hero).map(part=>hero+'/'+part)),
  src:'assets/icons/wardrobe-refined.webp?v=6'
};
