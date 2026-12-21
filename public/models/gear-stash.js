'use strict';
// The stash owns items. A checkpoint owns combat state and never replaces the stash.
window.GearStash = (() => {
  const KEY='ec_gear_stash_v1', keys={solo:'ec_solo_save_v1',ruins:'ec_ruins_v1',collection:'ec_ruins_collection_v1'};
  const items=gear=>[...Object.values(gear.worn),...gear.bag];
  const put=(key,data)=>localStorage.setItem(key,JSON.stringify(data));
  // Keep the current v1 record at the top level so existing saves need no
  // destructive migration. A single write also commits the other two slots.
  function slots(mode){
    const raw=localStorage.getItem(keys[mode]);
    if(!raw)return {};
    let data;
    try{data=JSON.parse(raw);}catch{return {};}
    if(!data||!Object.hasOwn(RunGear.proficiency,data.cls))return {};
    const {otherClasses,...active}=data;
    const all={[active.cls]:active};
    for(const id of Object.keys(RunGear.proficiency)){
      const slot=otherClasses?.[id];
      if(id!==active.cls&&slot?.cls===id)all[id]=slot;
    }
    return all;
  }
  function checkpoint(mode,cls){
    try{
      const all=slots(mode);
      return (cls==null?Object.values(all)[0]:all[cls])||null;
    }catch{return null;}
  }
  function storeSlots(mode,all,cls){
    if(!cls)return localStorage.removeItem(keys[mode]);
    const active=all[cls];delete all[cls];
    put(keys[mode],Object.keys(all).length?{...active,otherClasses:all}:active);
  }
  function writeCheckpoint(mode,data){
    if(mode==='collection')return put(keys.collection,data);
    const all=slots(mode);all[data.cls]=data;
    storeSlots(mode,all,data.cls);
  }
  function clearCheckpoint(mode,cls){
    const all=slots(mode);
    if(!all[cls])return;
    delete all[cls];storeSlots(mode,all,Object.keys(all)[0]);
  }
  function load(){
    const raw=localStorage.getItem(KEY);
    if(!raw)return {v:1,classes:{},claims:{},imported:{}};
    const db=JSON.parse(raw);
    if(db?.v!==1||!db.classes||!db.claims||!db.imported)throw Error('Invalid stash');
    // A single localStorage write commits ownership, receipt and recovery data.
    // Finish an interrupted checkpoint before accepting any subsequent change.
    if(db.pending){
      const {mode,data}=db.pending;
      if(!Object.hasOwn(keys,mode))throw Error('Invalid checkpoint');
      writeCheckpoint(mode,data);delete db.pending;put(KEY,db);
    }
    return db;
  }
  function commit(db,mode,data){
    db.pending={mode,data};put(KEY,db);
    writeCheckpoint(mode,data);delete db.pending;put(KEY,db);
  }
  // The collection is independent of inventory, checkpoint gear and salvage.
  function album(db,cls){
    db.styles??={};
    return db.styles[cls]??={unlocked:{},worn:{}};
  }
  function learn(db,cls,item){
    if(!item||item.armorType!==RunGear.proficiency[cls]||!RunGear.slots(cls).includes(item.slot)||
       !Object.hasOwn(RunGear.appearances,item.style)||item.style==='base')return false;
    const list=album(db,cls).unlocked[item.slot]??=[];
    if(list.includes(item.style))return false;
    list.push(item.style);
    return true;
  }
  function migrateStyles(records){
    const db=load();
    let dirty=false;
    for(const cls of Object.keys(RunGear.proficiency)){
      const stock=db.classes[cls];
      if(stock)for(const item of items(stock))if(learn(db,cls,item))dirty=true;
      const best=records?.[3]?.[cls];
      if(Number.isFinite(best)&&best>0&&!album(db,cls).eclipse){
        album(db,cls).eclipse=true;dirty=true;
      }
    }
    if(dirty)put(KEY,db);
  }
  function canWear(book,slot,style){
    if(style==='none')return slot==='headwear'||slot==='cape';
    if(style==='eclipse')return book.eclipse===true;
    return style==='base'||(Object.hasOwn(RunGear.appearances,style)&&book.unlocked[slot]?.includes(style));
  }
  function wardrobe(cls){
    let book;
    try{book=album(load(),cls);}catch{book={unlocked:{},worn:{}};}
    const worn={};
    for(const slot of RunGear.slots(cls)){
      const style=book.worn[slot];
      if(style&&canWear(book,slot,style))worn[slot]=style;
    }
    return {...book,worn};
  }
  function saveStyle(cls,worn){
    if(!Object.hasOwn(RunGear.proficiency,cls))return false;
    const db=load(),book=album(db,cls),slots=RunGear.slots(cls);
    if(!Object.entries(worn).every(([slot,style])=>slots.includes(slot)&&canWear(book,slot,style)))return false;
    book.worn={...worn};
    put(KEY,db);
    return true;
  }
  function outfit(cls,gear,baseOutfit){
    return {...RunGear.look({gear,baseOutfit}),...wardrobe(cls).worn};
  }
  function fresh(cls){
    try{return RunGear.create(cls,load().classes[cls]);}catch{return RunGear.create(cls);}
  }
  function migrate(mode,data){
    if(!data||data.runId)return;
    const db=load(),gear=RunGear.create(data.cls,data.gear);
    if(!db.imported[mode]){
      for(const item of items(gear)){
        const cls=Object.keys(RunGear.proficiency).find(k=>RunGear.proficiency[k]===item.armorType);
        const stock=db.classes[cls]??=RunGear.create(cls);
        if(items(stock).some(x=>x.id===item.id))continue;
        if(RunGear.store(stock,item)&&gear.worn[item.slot]===item&&!stock.worn[item.slot])
          RunGear.swap(stock,item.slot,stock.bag[0]);
      }
      db.imported[mode]=RunGear.newId();
    }
    commit(db,mode,{...data,gear,runId:db.imported[mode]});
  }
  function restore(cls,saved,pending=[],includeRuins=false){
    const gear=RunGear.create(cls,saved);
    // A combat snapshot can predate a permanent upgrade in the other mode.
    delete gear.temper;
    // Keep the exact combat loadout. Stale backpack copies cannot revive discarded items.
    try{
      const db=load();
      if(db.classes[cls]?.temper)gear.temper={...db.classes[cls].temper};
      const owned=new Set(Object.values(db.classes).flatMap(items).map(x=>x.id));
      gear.bag=gear.bag.filter(x=>owned.has(x.id)||pending.includes(x.id));
      gear.unread=Math.min(gear.unread,gear.bag.length);
      // A continued solo run keeps its loadout, even if a dungeon drop is now worn in the stash.
      if(includeRuins&&db.classes[cls]){
        const known=new Set(items(gear).map(x=>x.id));
        for(const item of items(db.classes[cls]).reverse()){
          if(item.source?.startsWith('ruins:')&&!known.has(item.id))RunGear.store(gear,item,true);
        }
      }
    }catch{} // Storage disabled: the in-memory retry still works.
    return gear;
  }
  function equip(cls,slot,item,previous){
    const db=load(),stock=db.classes[cls];
    if(!stock)return;
    const target=item&&stock.bag.find(x=>x.id===item.id);
    if(item?!target:stock.worn[slot]?.id!==previous?.id)return;
    if(RunGear.swap(stock,slot,target))put(KEY,db);
  }
  const dustPerEmber=10;
  const dust=db=>Number.isInteger(db.dust)&&db.dust>=0&&db.dust<dustPerEmber?db.dust:0;
  function materials(){
    try{const db=load();return {embers:balance(db),dust:dust(db)};}
    catch{return {embers:0,dust:0};}
  }
  function dustValue(list){
    return list.reduce((n,item)=>n+1+RunGear.tier(item),0);
  }
  function addDust(db,amount){
    const total=dust(db)+amount;
    db.dust=total%dustPerEmber;
    delete db.lastSalvage;
    return credit(db,Math.floor(total/dustPerEmber));
  }
  // Only the stash can value and consume banked items. A stale view cannot
  // pay twice, or recycle an item that is now worn in another checkpoint.
  function clean(cls,discard){
    const ids=new Set([...discard].map(x=>x.id));
    if(!ids.size)return {amount:0,made:0};
    const db=load(),stock=db.classes[cls];
    if(!stock)return null;
    const removed=stock.bag.filter(x=>ids.has(x.id)&&x.armorType===RunGear.proficiency[cls]);
    if(removed.length!==ids.size)return null;
    const amount=dustValue(removed),before=dust(db);
    stock.bag=stock.bag.filter(x=>!ids.has(x.id));
    const made=addDust(db,amount),id=RunGear.newId();
    db.lastSalvage=id;
    put(KEY,db);
    return {id,cls,removed,amount,made,before};
  }
  function undo(cls,receipt){
    if(!receipt?.amount)return true;
    const db=load(),stock=db.classes[cls];
    if(!stock||receipt.cls!==cls||!receipt.id||db.lastSalvage!==receipt.id||balance(db)<receipt.made)return false;
    for(const item of receipt.removed.slice().reverse())if(!RunGear.store(stock,item))return false;
    db.dust=receipt.before;
    db.embers=balance(db)-receipt.made;
    delete db.lastSalvage;
    put(KEY,db);
    return true;
  }
  // Each arena run owns a local wave counter. Its record is committed together
  // with the loot receipt, so an interrupted checkpoint cannot lose the unlock.
  function progress(db){
    const j=db.journey??={waves:[0,0,0],endless:{},legacyTier:-1};
    // Before keys were consumable, a completed cycle was a permanent pass.
    // An explicit zero must survive future loads and further clears.
    j.keys??=j.waves.map((wave,i)=>Number(wave>=15||i<=j.legacyTier));
    return j;
  }
  function journey(){
    try{return progress(load());}catch{return progress({});}
  }
  function migrateJourney(best,legacyTier){
    const db=load();
    if(db.journey||legacyTier<0)return;
    db.journey={waves:[Math.min(15,best),0,0],endless:{},legacyTier};
    progress(db);
    put(KEY,db);
  }
  // Legendary is an optional use of a Cycle III key.
  const keyTier=difficulty=>Math.min(2,difficulty);
  function beginRuins(data){
    const db=load(),j=progress(db),tier=keyTier(data.difficulty);
    if(!(j.keys[tier]>0))return false;
    j.keys[tier]--;
    // The first playable checkpoint and its payment share the recovery journal.
    commit(db,'ruins',data);
    return true;
  }
  const balance=db=>Number.isSafeInteger(db.embers)&&db.embers>0?db.embers:0;
  function embers(){
    try{return balance(load());}catch{return 0;}
  }
  function temper(cls,item,expected){
    const db=load(),stock=db.classes[cls];
    if(!stock||!item||!RunGear.slots(cls).includes(item.slot)||!items(stock).some(x=>x.id===item.id&&x.slot===item.slot))return false;
    const level=RunGear.level(stock,item.slot),price=RunGear.costs[level];
    if(!price||level!==expected||balance(db)<price)return false;
    (stock.temper??={})[item.slot]=level+1;
    db.embers=balance(db)-price;
    delete db.lastSalvage;
    put(KEY,db);
    return true;
  }
  function credit(db,n){
    db.embers=balance(db)+n;
    return n;
  }
  function bossReward(difficulty=0){return 4+2*difficulty;}
  function save(mode,data,rewards,salvage=[]){
    const db=load();
    if(!rewards)return writeCheckpoint(mode,data);
    const {cls,gear,runId,room,wave}=data,receipt=db.claims[runId];
    if(mode==='solo'?receipt>=wave:receipt?.includes(room))return writeCheckpoint(mode,data);
    db.claims[runId]=mode==='solo'?wave:[...(receipt||[]),room];
    if(mode==='solo'){
      const j=progress(db);
      if(data.cycle===3)j.endless[cls]=Math.max(j.endless[cls]||0,wave);
      else if([0,1,2].includes(data.cycle)){
        j.waves[data.cycle]=Math.max(j.waves[data.cycle],Math.min(15,wave));
        if(wave===15)j.keys[data.cycle]++;
      }
    }
    let payout=mode==='solo'?Math.min(3,1+(data.cycle??0))*(wave%5===0?2:0):
      room==='court'||room==='tower'?bossReward(data.difficulty):0;
    if(payout)credit(db,payout);
    const stock=db.classes[cls]??=RunGear.create(cls);
    // Pending arena drops share the wave receipt with normal loot. Record
    // their looks even when the player salvaged them before the clear.
    if(mode==='solo'&&salvage.length){
      const seen=new Set([...items(stock),...items(gear),...rewards].map(x=>x.id));
      const consumed=[];
      for(const raw of salvage){
        if(!raw?.id||seen.has(raw.id))continue;
        const item=RunGear.receive(RunGear.create(cls),raw)?.item;
        if(!item||item.id!==raw.id||item.armorType!==stock.armorType)continue;
        seen.add(item.id);consumed.push(item);learn(db,cls,item);
      }
      if(consumed.length)payout+=addDust(db,dustValue(consumed));
    }
    for(const item of rewards){
      learn(db,cls,item);
      if(RunGear.store(stock,item)&&gear.worn[item.slot]?.id===item.id)
        RunGear.swap(stock,item.slot,stock.bag[0]);
    }
    commit(db,mode,data);
    return payout;
  }
  // Commit the cape and its report together. A recovered report is also the migration receipt.
  function finishRuins(collection,award=false){
    const db=load(),report=collection.last,{cls,difficulty=0}=report;
    const stock=db.classes[cls]??=RunGear.create(cls);
    // Pre-cycle reports can backfill the cape, never the new currency.
    if(award&&report.runId){
      const receipt=db.claims[report.runId]||[];
      if(receipt.includes('well'))return;
      db.claims[report.runId]=[...receipt,'well'];
      report.embers=credit(db,2*bossReward(difficulty));
    }
    report.reward=RunGear.receive(stock,{slot:'cape',style:'dawn',rank:Math.min(9,7+difficulty),
      special:'stride',source:'ruins:well'},true);
    learn(db,cls,report.reward.item);
    if(award&&report.runId&&difficulty===3){
      const book=album(db,cls);
      report.eclipseFirst=!book.eclipse;
      book.eclipse=true;
    }
    commit(db,'collection',collection);
  }
  return {load,checkpoint,clearCheckpoint,migrateStyles,canWear,wardrobe,saveStyle,outfit,embers,materials,dustPerEmber,dustValue,temper,migrate,journey,migrateJourney,keyTier,beginRuins,fresh,restore,equip,clean,undo,save,finishRuins};
})();
