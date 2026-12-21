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
assert.equal(s.embers(),0);
assert.ok(!s.temper(cls,item,0));
fail='ec_solo_save_v1';
assert.throws(()=>s.save('solo',solo,[item]),/quota/);
fail=null;
s.save('solo',solo,[item]);
assert.equal(s.embers(),6);
fail='ec_gear_stash_v1';
assert.throws(()=>s.temper(cls,item,0),/quota/);
fail=null;
assert.equal(s.embers(),6);
assert.ok(s.temper(cls,item,0));
assert.equal(s.embers(),0);
assert.ok(!s.temper(cls,item,1));
assert.equal(g.level(s.fresh('knight'),slot),0);
assert.equal(g.level(s.restore(cls,gear),slot),1);
assert.equal(g.level(s.restore('ranger',{temper:{weapon:5}}),slot),0);
for(let difficulty=0;difficulty<4;difficulty++){
  const runId='ruins'+difficulty,report={last:{cls,runId,difficulty}},amount=s.embers();
  for(const room of ['gate','court','tower']){
    const data={cls,gear,runId,difficulty,room};
    s.save('ruins',data,[]);s.save('ruins',data,[]);
  }
  s.finishRuins(report,true);s.finishRuins(report,true);
  assert.equal(report.last.embers,8+4*difficulty);
  assert.equal(s.embers(),amount+(4+2*difficulty)*4);
}
s.finishRuins({last:{cls,runId:'legacy'}});
assert.equal(s.embers(),112);
assert.ok(!s.temper(cls,item,0));
assert.ok(!s.temper(cls,{...item,id:'unbanked'},1));
for(let i=1;i<5;i++)assert.ok(s.temper(cls,item,i));
assert.ok(!s.temper(cls,item,5));
assert.equal(s.embers(),8);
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
  const start=s.embers(),runId='cycle'+cycle;
  for(let wave=1;wave<=15;wave++){
    const data={cls,gear,runId,cycle,wave};
    s.save('solo',data,[]);
    s.save('solo',data,[]); // Opening the blessing choice saves the cleared wave again.
  }
  assert.equal(s.embers()-start,6*(1+cycle));
  const dungeon={cls,gear,difficulty:cycle,runId:'dungeon'+cycle};
  for(const room of ['court','tower'])s.save('ruins',{...dungeon,room},[]);
  s.finishRuins({last:dungeon},true);
  assert.equal(s.embers()-start,[22,36,50][cycle]);
}
assert.equal(s.embers(),108);
assert.equal(g.costs.reduce((a,b)=>a+b,0),110);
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
assert.equal(s.embers(),20);
const repeat={last:{cls:'mage',difficulty:3,runId:'moon2'}};
s.finishRuins(repeat,true);
assert.equal(repeat.last.eclipseFirst,false);
assert.equal(s.embers(),40);
assert.ok(s.saveStyle('mage',{cape:'eclipse'}));
fail='ec_gear_stash_v1';
assert.throws(()=>s.saveStyle('mage',{}),/quota/);
fail=null;
assert.equal(s.wardrobe('mage').worn.cape,'eclipse');
assert.equal(s.wardrobe('ranger').worn.cape,'none');
console.log('PASS legacy styles, reward recovery, repeat clear, invalid slots and storage rollback');

// Banked cleanup, conversion, spending and undo each have one storage commit.
storage.clear();
assert.equal(s.materials().dust,0);
const loot=g.create('knight');
const drops=[1,3,5,7,9,9,9].map((rank,i)=>g.receive(loot,{
  slot:'weapon',style:['base','jade','frost','dawn','lich','skeleton','blackKnight'][i],rank
}).item);
const stashKey='ec_gear_stash_v1';
s.save('solo',{gear:loot,cls:'knight',runId:'start',cycle:0,wave:1},drops);
assert.deepEqual(drops.map(item=>s.dustValue([item])),[1,2,3,4,5,5,5]);
const wallet=()=>[s.materials().dust,s.embers()];
const ids=()=>Array.from(s.fresh('knight').bag,x=>x.id).sort();
const all=ids();
assert.deepEqual(wallet(),[0,0]);
const a=s.clean('knight',drops.slice(0,3));
assert.deepEqual(wallet(),[6,0]);
assert.equal(s.clean('knight',drops.slice(0,3)),null);
const next=drops.slice(3);
fail=stashKey;
assert.throws(()=>s.clean('knight',next),/quota/);
assert.equal(ids().length,4);
assert.deepEqual(wallet(),[6,0]);
fail=null;
const b=s.clean('knight',next);
assert.deepEqual([b.amount,b.made],[19,2]);
assert.deepEqual(wallet(),[5,2]);
assert.equal(s.undo('knight',a),false);
assert.equal(s.undo('mage',b),false);
fail=stashKey;
assert.throws(()=>s.undo('knight',b),/quota/);
assert.deepEqual(ids(),[]);
assert.deepEqual(wallet(),[5,2]);
fail=null;
assert.ok(s.undo('knight',b));
assert.deepEqual(wallet(),[6,0]);
assert.equal(s.undo('knight',b),false);
assert.deepEqual(ids(),all.filter(id=>next.some(x=>x.id===id)));
assert.ok(s.wardrobe('knight').unlocked.weapon.includes('frost'));

// A fresh drop salvaged mid-wave has no permanent value until its wave clears.
const mage=g.create('mage'),staff=g.receive(mage,{slot:'weapon',style:'frost',rank:5}).item;
const fresh=g.receive(g.create('mage'),{slot:'armor',style:'jade',rank:7}).item;
const wave={cls:'mage',runId:'new',gear:mage,wave:5,cycle:1};
s.save('solo',{...wave,pendingSalvage:[fresh]},null);
assert.deepEqual(wallet(),[6,0]);
fail='ec_solo_save_v1';
assert.throws(()=>s.save('solo',wave,[staff],[fresh,fresh,staff]),/quota/);
fail=null;
assert.deepEqual(wallet(),[0,5]);
s.save('solo',wave,[staff],[fresh]);
assert.deepEqual(wallet(),[0,5]);
assert.ok(s.wardrobe('mage').unlocked.armor.includes('jade'));
assert.equal(s.fresh('mage').bag.length,1);
const last=s.clean('knight',next.slice(-2));
assert.deepEqual(wallet(),[0,6]);
assert.ok(s.temper('mage',staff,0));
assert.deepEqual(wallet(),[0,0]);
assert.equal(s.undo('knight',last),false);
assert.equal(ids().length,2);
console.log('PASS salvage rarity, auto-crafting, atomic undo, spending, deferred settlement, deduplication and recovery');


storage.clear();
const arena={gear,cls,cycle:0,wave:15,runId:'one'};
const gate={gear,cls,difficulty:0,runId:'gate1',room:'gate',retries:3};
s.save('solo',arena,[]);s.save('solo',arena,[]);
assert.deepEqual([...s.journey().keys],[1,0,0]);
s.save('solo',{...arena,runId:'two'},[]);
assert.deepEqual([...s.journey().keys],[2,0,0]);
assert.equal(s.beginRuins({...gate,difficulty:1}),false);
fail=stashKey;
assert.throws(()=>s.beginRuins(gate),/quota/);
fail=null;
assert.equal(s.journey().keys[0],2);
fail='ec_ruins_v1';
assert.throws(()=>s.beginRuins(gate),/quota/);
fail=null;
assert.equal(s.journey().keys[0],1);
assert.equal(JSON.parse(localStorage.getItem('ec_ruins_v1')).runId,gate.runId);
s.save('ruins',gate);
assert.equal(s.journey().keys[0],1);
assert.ok(s.beginRuins({...gate,runId:'gate2'}));
assert.equal(s.beginRuins({...gate,runId:'gate3'}),false);
s.save('solo',arena,[]);
assert.equal(s.journey().keys[0],0);
s.save('solo',{...arena,runId:'infinite',cycle:3},[]);
assert.deepEqual([...s.journey().keys],[0,0,0]);
const oldStash=s.load();delete oldStash.journey.keys;
localStorage.setItem(stashKey,JSON.stringify(oldStash));
assert.ok(s.beginRuins({...gate,runId:'legacy'}));
assert.equal(s.journey().keys[0],0);
console.log('PASS repeat keys, one-time legacy pass, checkpoint recovery, no endless keys');
