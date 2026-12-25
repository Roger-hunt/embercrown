'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const storage=new Map();
let fail;
const localStorage={
  getItem:k=>storage.get(k),
  setItem(k,v){
    if(k===fail)throw Error('quota');
    storage.set(k,v);
  }
};
const ctx=vm.createContext({window:{},crypto:require('node:crypto').webcrypto,localStorage});
for(const file of ['run-gear','gear-stash']){
  vm.runInContext(fs.readFileSync(require.resolve('../public/models/'+file+'.js'),'utf8'),ctx);
  Object.assign(ctx,ctx.window);
}
const {RunGear:g,GearStash:s}=ctx;
const cls='mage',gear=g.create(cls),slot='weapon';
const {item}=g.receive(gear,{slot,rank:5,style:'dawn'});
g.swap(gear,slot,item);
const solo={cls,gear,runId:'arena',wave:5,cycle:2};
assert.equal(s.embers(cls),0);
assert.ok(!s.temper(cls,item,0));
fail='ec_solo_save_v1';
assert.throws(()=>s.save('solo',solo,[item]),/quota/);
fail=null;
s.save('solo',solo,[item]);
assert.equal(s.embers(cls),6);
fail='ec_gear_stash_v1';
assert.throws(()=>s.temper(cls,item,0),/quota/);
fail=null;
assert.equal(s.embers(cls),6);
assert.ok(s.temper(cls,item,0));
assert.equal(s.embers(cls),2);
assert.ok(!s.temper(cls,item,1));
assert.deepEqual([0,1,2,3,4].map(l=>g.cost('shield',l)),[2,4,6,9,13]);
assert.equal(g.level(s.fresh('knight'),slot),0);
assert.equal(g.level(s.restore(cls,gear),slot),1);
assert.equal(g.level(s.restore('ranger',{temper:{weapon:5}}),slot),0);
for(let difficulty=0;difficulty<4;difficulty++){
  const runId='ruins'+difficulty,report={last:{cls,runId,difficulty}},amount=s.embers(cls);
  for(const room of ['gate','court','tower']){
    const data={cls,gear,runId,difficulty,room};
    s.save('ruins',data,[]);s.save('ruins',data,[]);
  }
  s.finishRuins(report,true);s.finishRuins(report,true);
  assert.equal(report.last.embers,8+4*difficulty);
  assert.equal(s.embers(cls),amount+(4+2*difficulty)*4);
}
s.finishRuins({last:{cls,runId:'legacy'}});
assert.equal(s.embers(cls),114);
assert.ok(!s.temper(cls,item,0));
assert.ok(!s.temper(cls,{...item,id:'unbanked'},1));
for(let i=1;i<5;i++)assert.ok(s.temper(cls,item,i));
assert.ok(!s.temper(cls,item,5));
assert.equal(s.embers(cls),50);
const latest=s.restore(cls,gear);
const changed=g.receive(latest,{slot,style:'base',rank:6}).item;
g.swap(latest,slot,changed);
assert.equal(g.level(latest,slot),5);
assert.equal(g.totals(latest).atkMul,g.attributes(changed).atkMul+10);
assert.equal(g.level(g.create(cls,{temper:{weapon:100}}),slot),0);
console.log('PASS forge receipts, interrupted writes, class slots, swaps, cap and checkpoint restoration');
// A complete route, without any equipment drops, should fund the advertised upgrades.
storage.clear();
for(let cycle=0;cycle<3;cycle++){
  const start=s.embers(cls),runId='cycle'+cycle;
  for(let wave=1;wave<=15;wave++){
    const data={cls,gear,runId,cycle,wave};
    s.save('solo',data,[]);
    s.save('solo',data,[]); // Opening the blessing choice saves the cleared wave again.
  }
  assert.equal(s.embers(cls)-start,6*(1+cycle));
  const dungeon={cls,gear,difficulty:cycle,runId:'dungeon'+cycle};
  for(const room of ['court','tower'])s.save('ruins',{...dungeon,room},[]);
  s.finishRuins({last:dungeon},true);
  assert.equal(s.embers(cls)-start,[22,36,50][cycle]);
}
assert.equal(s.embers(cls),108);
assert.equal(g.costs.reduce((a,b)=>a+b,0),68);
console.log('PASS 45 campaign waves and 9 boss receipts grant 108 embers');
// Permanent looks survive old stash migration, report replacement and interrupted writes.
storage.clear();
const legacy=g.create('ranger');
g.store(legacy,{slot:'headwear',rank:7,style:'jade'});
localStorage.setItem('ec_gear_stash_v1',JSON.stringify({v:1,classes:{ranger:legacy},claims:{},imported:{}}));
s.migrateStyles([{},{},{knight:111},{ranger:123}]);
assert.ok(s.wardrobe('ranger').eclipse);
assert.ok(!s.wardrobe('knight').eclipse);
assert.ok(!s.saveStyle('ranger',{shield:'eclipse'}));
assert.ok(!s.saveStyle('ranger',{armor:'jade'}));
assert.ok(!s.saveStyle('ranger',{weapon:'none'}));
assert.ok(s.saveStyle('ranger',{weapon:'eclipse',headwear:'jade',cape:'none'}));
const first={last:{cls:'mage',difficulty:3,runId:'moon'}};
fail='ec_ruins_collection_v1';
assert.throws(()=>s.finishRuins(first,true),/quota/);
fail=null;
assert.equal(s.wardrobe('mage').eclipse,true);
assert.equal(JSON.parse(localStorage.getItem('ec_ruins_collection_v1')).last.eclipseFirst,true);
s.finishRuins(first,true);
assert.equal(s.embers(cls),20);
const repeat={last:{cls:'mage',difficulty:3,runId:'moon2'}};
s.finishRuins(repeat,true);
assert.equal(repeat.last.eclipseFirst,false);
assert.equal(s.embers(cls),41);
assert.equal(s.materials(cls).dust,6);
assert.ok(s.saveStyle('mage',{cape:'eclipse'}));
fail='ec_gear_stash_v1';
assert.throws(()=>s.saveStyle('mage',{}),/quota/);
fail=null;
assert.equal(s.wardrobe('mage').worn.cape,'eclipse');
assert.equal(s.wardrobe('ranger').worn.cape,'none');
console.log('PASS legacy styles, reward recovery, repeat clear, invalid slots and storage rollback');

// Banked cleanup, conversion, spending and undo each have one storage commit.
storage.clear();
assert.equal(s.materials('knight').dust,0);
const loot=g.create('knight');
const drops=[1,3,5,7,9,9,9].map((rank,i)=>g.receive(loot,{
  slot:'weapon',style:['base','jade','frost','dawn','lich','skeleton','blackKnight'][i],rank
}).item);
const stashKey='ec_gear_stash_v1';
s.save('solo',{gear:loot,cls:'knight',runId:'start',cycle:0,wave:1},drops);
assert.deepEqual(drops.map(item=>s.dustValue([item])),[1,3,6,10,16,16,16]);
const wallet=(id='knight')=>[s.materials(id).dust,s.embers(id)];
const ids=()=>Array.from(s.fresh('knight').bag,x=>x.id).sort();
const all=ids();
assert.deepEqual(wallet(),[0,0]);
const a=s.clean('knight',drops.slice(0,3));
assert.deepEqual(wallet(),[0,1]);
assert.equal(s.clean('knight',drops.slice(0,3)),null);
const next=drops.slice(3);
fail=stashKey;
assert.throws(()=>s.clean('knight',next),/quota/);
assert.equal(ids().length,4);
assert.deepEqual(wallet(),[0,1]);
fail=null;
const b=s.clean('knight',next);
assert.deepEqual([b.amount,b.made],[58,5]);
assert.deepEqual(wallet(),[8,6]);
assert.equal(s.undo('knight',a),false);
assert.equal(s.undo('mage',b),false);
fail=stashKey;
assert.throws(()=>s.undo('knight',b),/quota/);
assert.deepEqual(ids(),[]);
assert.deepEqual(wallet(),[8,6]);
fail=null;
assert.ok(s.undo('knight',b));
assert.deepEqual(wallet(),[0,1]);
assert.equal(s.undo('knight',b),false);
assert.deepEqual(ids(),all.filter(id=>next.some(x=>x.id===id)));
assert.ok(s.wardrobe('knight').unlocked.weapon.includes('frost'));

// A fresh drop salvaged mid-wave has no permanent value until its wave clears.
const mage=g.create('mage'),staff=g.receive(mage,{slot:'weapon',style:'frost',rank:5}).item;
const fresh=g.receive(g.create('mage'),{slot:'armor',style:'jade',rank:7}).item;
const wave={cls:'mage',runId:'new',gear:mage,wave:5,cycle:1};
s.save('solo',{...wave,pendingSalvage:[fresh]},null);
assert.deepEqual(wallet(),[0,1]);
fail='ec_solo_save_v1';
assert.throws(()=>s.save('solo',wave,[staff],[fresh,fresh,staff]),/quota/);
fail=null;
assert.deepEqual(wallet(),[0,1]);
assert.deepEqual(wallet('mage'),[0,5]);
s.save('solo',wave,[staff],[fresh]);
assert.deepEqual(wallet(),[0,1]);
assert.deepEqual(wallet('mage'),[0,5]);
assert.ok(s.wardrobe('mage').unlocked.armor.includes('jade'));
assert.equal(s.fresh('mage').bag.length,1);
const last=s.clean('knight',next.slice(-2));
assert.deepEqual(wallet(),[2,4]);
assert.equal(s.temper('mage',staff,0),true);
assert.equal(s.temper('mage',staff,1),false);
assert.deepEqual(wallet('mage'),[0,1]);
assert.ok(s.undo('knight',last));
assert.deepEqual(wallet(),[0,1]);
assert.equal(ids().length,4);
console.log('PASS salvage rarity, auto-crafting, atomic undo, spending, deferred settlement, deduplication and recovery');


storage.clear();
const arena={gear,cls,cycle:0,wave:15,runId:'one'};
const gate={gear,cls,difficulty:0,runId:'gate1',room:'gate',retries:3};
s.save('solo',arena,[]);s.save('solo',arena,[]);
assert.deepEqual([...s.journey(cls).keys],[1,0,0,0]);
s.save('solo',{...arena,runId:'two'},[]);
assert.deepEqual([...s.journey(cls).keys],[2,0,0,0]);
assert.equal(s.beginRuins({...gate,difficulty:1}),false);
fail=stashKey;
assert.throws(()=>s.beginRuins(gate),/quota/);
fail=null;
assert.equal(s.journey(cls).keys[0],2);
fail='ec_ruins_v1';
assert.throws(()=>s.beginRuins(gate),/quota/);
fail=null;
assert.equal(s.journey(cls).keys[0],1);
assert.equal(JSON.parse(localStorage.getItem('ec_ruins_v1')).runId,gate.runId);
s.save('ruins',gate);
assert.equal(s.journey(cls).keys[0],1);
assert.ok(s.beginRuins({...gate,runId:'gate2'}));
assert.equal(s.beginRuins({...gate,runId:'gate3'}),false);
s.save('solo',arena,[]);
assert.equal(s.journey(cls).keys[0],0);
s.save('solo',{...arena,runId:'infinite',cycle:3},[]);
assert.deepEqual([...s.journey(cls).keys],[0,0,0,0]);
const oldStash=s.load();delete oldStash.profiles[cls].journey.keys;
localStorage.setItem(stashKey,JSON.stringify(oldStash));
assert.ok(s.beginRuins({...gate,runId:'legacy'}));
assert.equal(s.journey(cls).keys[0],0);
console.log('PASS repeat keys, one-time legacy pass, checkpoint recovery, no endless keys');

// A partial legacy snapshot can identify the last expedition but not who
// earned individual keys or materials. Do not clone that wallet on reload.
storage.clear();
const seed=(key,data)=>localStorage.setItem(key,JSON.stringify(data));
seed('ec_solo_save_v1',{cls:'knight',cycle:0,wave:8,runId:'old-arena'});
seed('ec_ruins_v1',{cls:'mage',room:'court',runId:'old-dungeon'});
seed('ec_ruins_collection_v1',{v:1,best:{ranger:200},records:[{ranger:200}]});
seed(stashKey,{v:1,classes:{},claims:{'old-arena':7,'old-dungeon':['gate']},imported:{},
  journey:{waves:[15,12,0],keys:[2,0,0],legacyTier:-1,endless:{knight:37,ranger:53}},dust:7,embers:9});
const split=s.load();
assert.equal(split.profiles.mage.journey.legacyCycle,1);
assert.equal(s.journey('knight').waves[0],7);
assert.equal(s.journey('ranger').endless.ranger,53);
assert.equal(s.journey('knight').endless.knight,37);
assert.equal(s.journey('mage').endless.knight,undefined);
assert.deepEqual(wallet('mage'),[7,9]);
for(const id of ['knight','ranger']){
  assert.deepEqual(wallet(id),[0,0]);
  assert.equal(s.beginRuins({...gate,cls:id}),false);
}
assert.equal(s.beginRuins(gate),true);
assert.equal(s.journey('mage').keys[0],1);
assert.equal(s.journey('knight').keys[0],0);
s.save('solo',{...arena,cls:'knight',gear:g.create('knight')},[]);
s.save('solo',arena,[]);
assert.equal(s.journey('mage').keys[0],2);
assert.equal(s.journey('knight').keys[0],1);
assert.deepEqual(wallet('mage'),[7,11]);
assert.deepEqual(wallet('knight'),[0,2]);
console.log('PASS one-time legacy split, separate keys, records, materials and matching run IDs');

storage.clear();
const joke={slot:'weapon',rank:1,style:'base',curio:'goblin',variant:1,source:'solo:2'};
const pack=g.create(cls),curios=[0,1].map(()=>g.receive(pack,joke,true).item);
assert.equal(pack.unread,2);
assert.equal(g.name(cls,curios[0],(zh,en)=>en),'Photocopied IOU');
assert.ok(g.swap(pack,'weapon',curios[0]));
s.save('solo',{cls,gear:pack,runId:'curios',cycle:0,wave:2},curios);
const stored=s.fresh(cls);
assert.equal(stored.worn.weapon.id,curios[0].id);
assert.equal(stored.bag[0].id,curios[1].id);
assert.equal(stored.bag[0].curio,'goblin');
const discarded=g.cleanupCandidates(stored,stored.bag);
assert.equal(discarded.size,1);
const receipt=s.clean(cls,discarded);
assert.deepEqual(wallet(cls),[1,0]);
assert.equal(s.fresh(cls).worn.weapon.id,curios[0].id);
assert.ok(s.undo(cls,receipt));
assert.equal(s.fresh(cls).bag[0].id,curios[1].id);
console.log('PASS duplicate curio drops, equip, bank, clean and undo');

storage.clear();
for(const difficulty of [0,1,2,3]){
  const runId='keeper-'+difficulty,done={gate:true,west:true,east:true,tower:true};
  const turn={runId,room:'gate',quest:'restored',cls,difficulty,done};
  const before=s.embers(cls),reward=[8,12,16,20][difficulty];
  if(difficulty===2){
    fail='ec_ruins_v1';assert.throws(()=>s.save('ruins',turn),/quota/);fail=null;
  }
  s.save('ruins',turn);s.save('ruins',turn);
  assert.equal(s.embers(cls),before+reward);
  const report={last:{runId,cls,difficulty}};
  s.finishRuins(report,true);s.finishRuins(report,true);
  assert.equal(s.embers(cls),before+reward);
  assert.equal(s.journey(cls).keys[3],difficulty>=2?1:0);
  assert.equal(!!report.last.legendaryKey,difficulty===2);
}
assert.equal(s.beginRuins({cls,runId:'legendary',difficulty:3}),true);
assert.equal(s.beginRuins({cls,runId:'legendary-again',difficulty:3}),false);
assert.equal(s.journey(cls).keys[3],0);
console.log('PASS keeper rewards, interrupted turn-in and independent Legendary key');

storage.clear();
const grades=g.create(cls);
const template={slot:'weapon',style:'frost',rank:15,quality:2,prefix:'swift'};
const uncommon=g.receive(grades,{...template,quality:1}).item;
const rare=g.receive(grades,template).item;
assert.equal(grades.bag.length,2);
g.swap(grades,rare.slot,rare);
assert.equal(g.receive(grades,template).stored,false);
const freshDuplicate=g.receive(g.create(cls),template).item;
const endWave={cls,runId:'endless',cycle:3,wave:38,gear:grades};
s.save('solo',endWave,[uncommon,rare],[freshDuplicate,freshDuplicate,rare]);
s.save('solo',endWave,[uncommon,rare],[freshDuplicate]);
assert.deepEqual(wallet(cls),[6,0]);
const bank=s.fresh(cls);
assert.equal(bank.worn.weapon.rank,15);
assert.equal(bank.bag[0].quality,1);
const paid=s.clean(cls,[bank.bag[0]]);
assert.deepEqual(wallet(cls),[9,0]);
assert.ok(s.undo(cls,paid));
assert.deepEqual(wallet(cls),[6,0]);
const chamber={cls,runId:'tower',room:'east',gear:grades};
const copy=g.receive(g.create(cls),{...template,source:'ruins:east'}).item;
s.save('ruins',chamber,[copy,copy,rare]);
s.save('ruins',chamber,[copy]);
assert.deepEqual(wallet(cls),[2,1]);
for(const runId of ['a','b']){
  const report={last:{cls,runId,difficulty:3}};
  s.finishRuins(report,true);
  s.finishRuins(report,true);
  assert.equal(report.last.reward.dust,runId==='b'?16:undefined);
}
assert.deepEqual(wallet(cls),[8,42]);
console.log('PASS distinct grades, banked manual salvage, duplicate wave, room and cape payouts exactly once');
