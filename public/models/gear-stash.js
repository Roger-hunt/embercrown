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
  function profile(db,cls){
    if(!Object.hasOwn(RunGear.proficiency,cls))throw Error('Invalid class');
    return db.profiles[cls]??={};
  }
  // V1 stored one wallet and journey, but inventory and endless scores already
  // carried class IDs. Assign unlabelled assets once, never on each class switch.
  function splitLegacy(db){
    const solo=slots('solo'),ruins=slots('ruins');
    let collection;
    try{collection=JSON.parse(localStorage.getItem(keys.collection));}catch{}
    const report=collection?.last,classes=Object.keys(RunGear.proficiency);
    // V1 dungeon saves had no timestamp. Use the latest identifiable run
    // receipt, falling back to the active save slots when none survived.
    const owners=new Map();
    for(const cls of classes){
      for(const run of [solo[cls],ruins[cls],report?.cls===cls?report:null]){
        if(run?.runId)owners.set(run.runId,cls);
      }
    }
    const last=Object.keys(db.claims).reverse().find(id=>owners.has(id));
    const owner=[owners.get(last),Object.keys(solo)[0],Object.keys(ruins)[0],report?.cls,...Object.keys(db.classes),'knight']
      .find(cls=>Object.hasOwn(RunGear.proficiency,cls));
    db.profiles={};
    const target=profile(db,owner);
    for(const key of ['journey','embers','dust']){
      if(db[key]!=null)target[key]=db[key];
      delete db[key];
    }
    delete db.lastSalvage;
    const endless=target.journey?.endless||{};
    if(target.journey){
      target.journey.endless={};
      const records=collection?.records||[collection?.best];
      for(const i of [0,1,2,3]){
        if(classes.some(cls=>Number.isFinite(records[i]?.[cls])&&records[i][cls]>0))
          target.journey.legacyCycle=Math.min(3,i+1);
      }
    }
    for(const cls of classes){
      if(endless[cls]>0)progress(profile(db,cls)).endless[cls]=endless[cls];
      const run=solo[cls];
      if(!target.journey||!run||![0,1,2].includes(run.cycle))continue;
      // A checkpoint proves cleared waves, never an unspent key.
      const wave=Math.max(0,Math.min(15,run.wave-(run.cleared?0:1)));
      if(wave>0){
        const j=progress(profile(db,cls));
        j.waves[run.cycle]=Math.max(j.waves[run.cycle],wave);
      }
    }
    const claims=db.claims;db.claims={};
    for(const [id,value] of Object.entries(claims)){
      const cls=owners.get(id)||owner;
      db.claims[cls+':'+id]=value;
      if(Number.isSafeInteger(value)){
        const account=profile(db,cls);
        account.best=Math.max(account.best||0,value);
      }
    }
    put(KEY,db);
  }
  function load(){
    const raw=localStorage.getItem(KEY);
    if(!raw)return {v:1,classes:{},claims:{},imported:{},profiles:{}};
    const db=JSON.parse(raw);
    if(db?.v!==1||!db.classes||!db.claims||!db.imported)throw Error('Invalid stash');
    // A single localStorage write commits ownership, receipt and recovery data.
    // Finish an interrupted checkpoint before accepting any subsequent change.
    if(db.pending){
      const {mode,data}=db.pending;
      if(!Object.hasOwn(keys,mode))throw Error('Invalid checkpoint');
      writeCheckpoint(mode,data);delete db.pending;put(KEY,db);
    }
    if(!db.profiles)splitLegacy(db);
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
       !RunGear.validStyle(item.slot,item.style,item.armorType)||item.style==='base')return false;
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
  function canWear(book,slot,style,cls=book.cls){
    if(style==='none')return slot==='headwear'||slot==='cape';
    if(style==='eclipse')return book.eclipse===true;
    return style==='base'||(RunGear.validStyle(slot,style,RunGear.proficiency[cls])&&book.unlocked[slot]?.includes(style));
  }
  function wardrobe(cls){
    let book;
    try{book=album(load(),cls);}catch{book={unlocked:{},worn:{}};}
    const worn={};
    for(const slot of RunGear.slots(cls)){
      const style=book.worn[slot];
      if(style&&canWear(book,slot,style,cls))worn[slot]=style;
    }
    return {...book,cls,worn};
  }
  function saveStyle(cls,worn){
    if(!Object.hasOwn(RunGear.proficiency,cls))return false;
    const db=load(),book=album(db,cls),slots=RunGear.slots(cls);
    if(!Object.entries(worn).every(([slot,style])=>slots.includes(slot)&&canWear(book,slot,style,cls)))return false;
    book.worn={...worn};
    put(KEY,db);
    return true;
  }
  function outfit(cls,gear,baseOutfit){
    const look={...RunGear.look({gear,baseOutfit}),...wardrobe(cls).worn};
    const weapon=gear.worn.weapon?.style;
    if(RunGear.specialist(weapon))look.weapon=weapon;
    return look;
  }
  function fresh(cls){
    try{return RunGear.create(cls,load().classes[cls]);}catch{return RunGear.create(cls);}
  }
  function migrate(mode,data){
    if(!data||data.runId)return;
    const db=load(),gear=RunGear.create(data.cls,data.gear,true);
    const key=mode+':'+data.cls;
    if(!db.imported[key]){
      for(const item of items(gear)){
        const cls=Object.keys(RunGear.proficiency).find(k=>RunGear.proficiency[k]===item.armorType);
        const stock=db.classes[cls]??=RunGear.create(cls);
        if(items(stock).some(x=>x.id===item.id))continue;
        if(RunGear.store(stock,item)&&gear.worn[item.slot]===item&&!stock.worn[item.slot])
          RunGear.swap(stock,item.slot,stock.bag[0]);
      }
      db.imported[key]=RunGear.newId();
    }
    commit(db,mode,{...data,gear:RunGear.create(data.cls,gear),runId:db.imported[key]});
  }
  function restore(cls,saved,pending=[],includeRuins=false){
    const gear=RunGear.create(cls,saved);
    // A combat snapshot can predate a permanent upgrade in the other mode.
    delete gear.temper;
    // Keep the exact combat loadout. Stale backpack copies cannot revive discarded items.
    try{
      const db=load();
      if(db.classes[cls]?.temper)gear.temper={...db.classes[cls].temper};
      const owned=new Set(db.classes[cls]?items(db.classes[cls]).map(x=>x.id):[]);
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
    if(RunGear.swap(stock,slot,target,db.profiles[cls]?.talents))put(KEY,db);
  }
  const dustPerEmber=10;
  const dust=db=>Number.isInteger(db.dust)&&db.dust>=0&&db.dust<dustPerEmber?db.dust:0;
  function materials(cls){
    try{const db=profile(load(),cls);return {embers:balance(db),dust:dust(db)};}
    catch{return {embers:0,dust:0};}
  }
  const dustValues=[1,3,6,10,16];
  function dustValue(list){
    return list.reduce((n,item)=>n+dustValues[RunGear.tier(item)],0);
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
    const db=load(),stock=db.classes[cls],account=profile(db,cls);
    if(!stock)return null;
    const removed=stock.bag.filter(x=>ids.has(x.id)&&x.armorType===RunGear.proficiency[cls]);
    if(removed.length!==ids.size)return null;
    const amount=dustValue(removed),before=dust(account);
    stock.bag=stock.bag.filter(x=>!ids.has(x.id));
    const made=addDust(account,amount),id=RunGear.newId();
    account.lastSalvage=id;
    put(KEY,db);
    return {id,cls,removed,amount,made,before};
  }
  function undo(cls,receipt){
    if(!receipt?.amount)return true;
    const db=load(),stock=db.classes[cls],account=profile(db,cls);
    if(!stock||receipt.cls!==cls||!receipt.id||account.lastSalvage!==receipt.id||balance(account)<receipt.made)return false;
    for(const item of receipt.removed.slice().reverse())if(!RunGear.store(stock,item))return false;
    account.dust=receipt.before;
    account.embers=balance(account)-receipt.made;
    delete account.lastSalvage;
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
    j.keys[3]??=0;
    return j;
  }
  function journey(cls){
    try{return progress(profile(load(),cls));}catch{return progress({});}
  }
  function migrateJourney(cls,best,legacyTier){
    const db=load(),account=profile(db,cls);
    if(account.journey||legacyTier<0)return;
    account.best=best;
    account.journey={waves:[Math.min(15,best),0,0],endless:{},legacyTier};
    progress(account);
    put(KEY,db);
  }
  const keyTier=difficulty=>difficulty??0;
  function beginRuins(data){
    const db=load(),j=progress(profile(db,data.cls)),tier=keyTier(data.difficulty);
    if(!(j.keys[tier]>0))return false;
    j.keys[tier]--;
    // The first playable checkpoint and its payment share the recovery journal.
    commit(db,'ruins',data);
    return true;
  }
  const balance=db=>Number.isSafeInteger(db.embers)&&db.embers>0?db.embers:0;
  function embers(cls){return materials(cls).embers;}
  function temper(cls,item,expected){
    const db=load(),stock=db.classes[cls],account=profile(db,cls);
    if(!stock||!item||!RunGear.slots(cls).includes(item.slot)||!items(stock).some(x=>x.id===item.id&&x.slot===item.slot))return false;
    const level=RunGear.level(stock,item.slot),price=RunGear.cost(item.slot,level);
    if(!price||level!==expected||balance(account)<price)return false;
    (stock.temper??={})[item.slot]=level+1;
    account.embers=balance(account)-price;
    delete account.lastSalvage;
    put(KEY,db);
    return true;
  }
  function credit(db,n){
    db.embers=balance(db)+n;
    return n;
  }
  function bossReward(difficulty=0){return 4+2*difficulty;}
  const clapperReward=difficulty=>2*bossReward(difficulty);
  function save(mode,data,rewards,salvage=[]){
    const db=load();
    if(mode==='ruins'&&data.quest==='restored'&&data.room==='gate'&&data.done?.west&&data.done.east&&data.done.tower){
      const id=data.cls+':'+data.runId,claims=db.claims[id]??=[];
      if(!claims.includes('clapper')&&!claims.includes('well')){
        claims.push('clapper');
        credit(profile(db,data.cls),clapperReward(data.difficulty));
        return commit(db,mode,data);
      }
    }
    if(!rewards)return writeCheckpoint(mode,data);
    const {cls,gear,runId,room,wave}=data,account=profile(db,cls);
    const key=cls+':'+runId,receipt=db.claims[key];
    if(mode==='solo'?receipt>=wave:receipt?.includes(room))return writeCheckpoint(mode,data);
    db.claims[key]=mode==='solo'?wave:[...(receipt||[]),room];
    if(mode==='solo'){
      const j=progress(account);
      account.best=Math.max(account.best||0,wave);
      if(data.cycle===3)j.endless[cls]=Math.max(j.endless[cls]||0,wave);
      else if([0,1,2].includes(data.cycle)){
        j.waves[data.cycle]=Math.max(j.waves[data.cycle],Math.min(15,wave));
        if(wave===15)j.keys[data.cycle]++;
      }
    }
    let payout=mode==='solo'?Math.min(3,1+(data.cycle??0))*(wave%5===0?2:0):
      room==='court'||room==='tower'?bossReward(data.difficulty):0;
    if(payout)credit(account,payout);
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
      if(consumed.length)payout+=addDust(account,dustValue(consumed));
    }
    const known=new Set(items(stock).map(item=>item.id));
    for(const raw of rewards){
      if(!raw?.id||known.has(raw.id)||raw.armorType!==stock.armorType)continue;
      const drop=RunGear.receive(stock,raw);
      if(!drop)continue;
      const {item,stored}=drop;
      known.add(item.id);
      learn(db,cls,item);
      if(!stored)payout+=addDust(account,dustValue([item]));
      else if(gear.worn[item.slot]?.id===item.id)RunGear.swap(stock,item.slot,item,account.talents);
    }
    commit(db,mode,data);
    return payout;
  }
  function dawnReward(cls,difficulty){
    return {slot:'cape',style:'dawn',armorType:RunGear.proficiency[cls],rank:7+difficulty,
      quality:difficulty>=2?4:3,special:'stride',source:'ruins:well'};
  }
  // Commit the cape and its report together. A recovered report is also the migration receipt.
  function finishRuins(collection,award=false){
    const db=load(),report=collection.last,{cls,difficulty=0}=report;
    const stock=db.classes[cls]??=RunGear.create(cls);
    // Pre-cycle reports can backfill the cape, never the new currency.
    if(award&&report.runId){
      const key=cls+':'+report.runId,receipt=db.claims[key]||[];
      if(receipt.includes('well'))return;
      db.claims[key]=[...receipt,'well'];
      const account=profile(db,cls);
      // Older saves that reached the well without a turn-in still get their currency once.
      report.embers=clapperReward(difficulty);
      if(!receipt.includes('clapper'))credit(account,report.embers);
      if(difficulty===2){
        progress(account).keys[3]++;
        report.legendaryKey=true;
      }
    }
    report.reward=RunGear.receive(stock,dawnReward(cls,difficulty),true);
    if(award&&report.runId&&!report.reward.stored){
      report.reward.dust=dustValue([report.reward.item]);
      addDust(profile(db,cls),report.reward.dust);
    }
    learn(db,cls,report.reward.item);
    if(award&&report.runId&&difficulty===3){
      const book=album(db,cls);
      report.eclipseFirst=!book.eclipse;
      book.eclipse=true;
    }
    commit(db,'collection',collection);
  }
  function recordBoss(cls,cycle,wave){
    if(![0,1,2].includes(cycle)||!Talents.waves.includes(wave))return false;
    const db=load(),account=profile(db,cls),id=cycle+'-'+wave;
    if(account.journey?.waves?.[cycle]>=wave||account.bossWins?.[id])return false;
    (account.bossWins??={})[id]=true;
    put(KEY,db);
    return true;
  }
  function writeTalents(db,account,ranks){
    if(!account.talentVersion&&Array.isArray(account.talents)&&account.talents.includes(4))account.earlyAdvancement=true;
    account.talentVersion=2;
    account.talents=ranks;
    put(KEY,db);
  }
  function saveTalents(cls,ranks){
    const db=load(),account=profile(db,cls),state=Talents.read(cls,db);
    if(!Talents.valid(ranks,state.earned)||ranks.some((depth,i)=>depth<state.ranks[i]))
      throw Error('Invalid talent build or refund without reset');
    writeTalents(db,account,ranks);
  }
  const talentResetCost=5;
  function talentResetQuote(cls,db=load()){
    const account=profile(db,cls),{ranks}=Talents.read(cls,db);
    const have=dust(account),embers=balance(account);
    const split=Math.max(0,Math.ceil((talentResetCost-have)/dustPerEmber));
    return {cls,ranks,have,embers,split,after:have+split*dustPerEmber-talentResetCost,
      points:Talents.spent(ranks),affordable:embers>=split};
  }
  function resetTalents(cls,quote){
    // Recheck the displayed cost and ranks. The wallet and build share one write.
    const db=load(),bill=talentResetQuote(cls,db);
    if(!bill.points||!bill.affordable||quote?.cls!==cls||quote.have!==bill.have||
       quote.embers!==bill.embers||quote.ranks.join()!==bill.ranks.join())return false;
    const account=profile(db,cls);
    account.dust=bill.after;
    account.embers=bill.embers-bill.split;
    delete account.lastSalvage;
    RunGear.reconcile(db.classes[cls],[0,0]);
    writeTalents(db,account,[0,0]);
    return true;
  }
  return {recordBoss,saveTalents,talentResetCost,talentResetQuote,resetTalents,load,checkpoint,clearCheckpoint,migrateStyles,canWear,wardrobe,saveStyle,outfit,embers,materials,dustPerEmber,dustValue,temper,migrate,journey,migrateJourney,clapperReward,keyTier,beginRuins,fresh,restore,equip,clean,undo,save,dawnReward,finishRuins};
})();
