'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const window={},rng=Object.create(Math);
vm.runInNewContext(fs.readFileSync(require.resolve('../public/models/run-gear.js'),'utf8'),{window,Math:rng,crypto:require('node:crypto').webcrypto});
const g=window.RunGear;
// The extra temper scaling begins above campaign levels and caps at +25%.
for(const rank of [9,10,15,1000]){
  const weapon={slot:'weapon',style:'base',rank,quality:2};
  const armor={...weapon,slot:'armor'};
  const gain=g.attributes(weapon,3).atkMul-g.attributes(weapon).atkMul;
  assert(Math.abs(gain-(rank===9?6:rank===10?6.29:7.5))<.001);
  assert.equal(g.score(weapon),rank*10+3);
  assert(g.attributes(armor,3).maxHp>=g.attributes(armor).maxHp+18);
  if(rank===9)assert.equal(g.attributes(armor,3).maxHp,78);
}
const gearItem=(slot,style,source='solo:15')=>({slot,style,rank:8,source,special:'execution'});
const boss=(wave,cycle)=>g.roll('mage',wave,22,{type:'blackKnight',boss:true},null,cycle,'b'.repeat(32));
assert.deepEqual([0,1,2,3].map(c=>[5,10,15].map(w=>boss(w,c).rank)),[[4,5,6],[7,7,8],[8,8,9],[9,10,11]]);
assert.deepEqual([5,10,15].map(w=>g.setId(boss(w,1))),['jade','jade','jade']);
// First-cycle protection changes just the slot of the guaranteed W10 drop.
rng.random=()=>0;
for(const cls of ['mage','ranger','knight']){
  const pack=g.create(cls);
  const lich=(wave=10,cycle=0)=>g.roll(cls,wave,70,{type:'lich',boss:true},pack,cycle,'0'.repeat(32));
  const armor=lich();
  assert.deepEqual([armor.slot,armor.rank,armor.quality,armor.source],['armor',5,1,'solo:10']);
  assert.equal(lich(5).slot,'weapon');
  assert.equal(lich(10,1).slot,'weapon');
  assert.equal(lich(10,3).slot,'weapon');
  g.store(pack,{slot:'armor',style:'base',rank:1,curio:'goblin',variant:0});
  assert.equal(lich().slot,'armor');
  g.store(pack,armor);
  assert.equal(lich().slot,'weapon');
  g.swap(pack,'armor',pack.bag[0]);
  assert.equal(lich().slot,'weapon');
}
rng.random=Math.random;
console.log('PASS W10 chest fallback respects worn gear, the bag, curios and later cycles');
for(const style of ['goblin','deepOne','skeleton','cultist','lich','blackKnight'])
  assert.equal(g.setId(gearItem('weapon',style)),null);
const rates={gear:0,curio:0,empty:0,windfall:0};
for(let n=0;n<10000;n++){
  rng.random=()=>n/10000;
  const drop=g.roll('mage',14,100,{type:'slime'},null,2);
  if(!drop)rates.empty++;
  else if(drop.curio)rates.curio++;
  else {rates.gear++;if(drop.rank===8)rates.windfall++;}
}
assert.deepEqual(rates,{gear:15,curio:10,empty:9975,windfall:1});
assert.equal(g.roll('mage',1,1,{type:'slime',tier:1},null),null);
assert.equal(g.roll('mage',1,1,{type:'goblin'},g.create('mage')).rank,1);
assert.equal(g.roll('mage',1,1,{type:'goblin'},{worn:{weapon:{}},bag:[]}),null);
let eliteDrops=0;
for(let n=0;n<10000;n++){
  rng.random=()=>n/10000;
  if(g.roll('mage',38,10,{type:'orc',elite:true},null,3))eliteDrops++;
}
assert.equal(eliteDrops,500);
rng.random=()=>.0014;
assert.equal(g.roll('mage',80,10,{type:'orc'},null,3),null);
rng.random=Math.random;
console.log('PASS ordinary drops, rare windfall, white curios and starter weapon');
const base={maxHp:200,hp:120,crit:0,atkMul:1,armor:1,dmgMul:1,cdr:1,speed:6};
for(const cls of ['knight','mage','ranger']){
  const pieces=[gearItem('weapon','frost','ruins:tower'),gearItem('armor','jade','ruins:court'),
    gearItem('headwear','dawn','ruins:west'),gearItem('cape','dawn','ruins:well')];
  const worn=Object.fromEntries(pieces.map(item=>[item.slot,item]));
  const p={...base,gear:g.create(cls,{worn}),res:15};
  g.capture(p);g.apply(p);const damage=p.dmgMul;
  assert.equal(p.classSet,g.proficiency[cls]);
  const a={},b={};
  assert.equal(g.skillMultiplier(p,a,true,1),1);
  assert.equal(g.skillMultiplier(p,a,true,1.1),cls==='ranger'?1.12:1);
  assert.equal(g.skillMultiplier(p,b,true,1.2),1);
  g.skillMultiplier(p,a,true,1.3);
  assert.equal(p.res,cls==='mage'?21:15);
  const copy=g.create(cls,JSON.parse(JSON.stringify(p.gear)));
  assert.deepEqual(g.totals(copy),g.totals(p.gear));
  for(let i=0;i<3;i++){
    g.swap(p.gear,'armor');g.apply(p);assert.equal(p.classSet,null);
    g.swap(p.gear,'armor',p.gear.bag[0]);g.apply(p);assert.equal(p.dmgMul,damage);
  }
}
for(const key of ['base','frost','dawn','jade']){
  const worn={};
  for(const slot of g.slots('mage'))worn[slot]=gearItem(slot,key);
  const gear=g.create('mage',{worn});
  const plain={};
  for(const item of Object.values(gear.worn))for(const [k,v] of Object.entries(g.attributes(item)))plain[k]=(plain[k]||0)+v;
  for(const amount of [g.sets[key].two,g.sets[key].four])
    for(const [k,v] of Object.entries(amount))plain[k]=(plain[k]||0)+v;
  for(const k of ['armor','cdr']){
    const values=[...Object.values(gear.worn).map(item=>g.attributes(item)),g.sets[key].two,g.sets[key].four];
    const mult=values.reduce((v,item)=>v*(1-(item[k]||0)/100),1);
    if(plain[k])plain[k]=Math.round((1-mult)*10000)/100;
  }
  assert.deepEqual({...g.totals(gear)},plain);
}
const mixed=g.create('ranger',{bag:[gearItem('weapon','frost'),gearItem('weapon','frost','ruins:tower'),{...gearItem('weapon','jade'),rank:9}]});
assert.equal(mixed.bag.length,3);
assert.equal(g.cleanupCandidates(mixed,mixed.bag).size,0);
console.log('PASS loot curve, set bonuses, class effects, reload, swapping and cleanup');

// Rarity is independent of level, including the starter and the old level cap.
for(const [roll,quality,points] of [[0,1,1],[.28,2,3],[.7,3,6],[.999,4,9]]){
  rng.random=()=>roll;
  const weapon=g.roll('mage',1,1,{type:'slime'},g.create('mage'));
  assert.equal(weapon.rank,1);
  assert.ok(weapon.quality>=1&&weapon.quality<=4);
  for(const wave of [5,10,35,40,50,100,500]){
    const drop=boss(wave,3);
    assert.equal(drop.rank,8+wave/5);
    assert.equal(drop.quality,quality);
    assert.equal(g.score(drop),10*drop.rank+points);
    const copy=g.create('mage',{bag:[JSON.parse(JSON.stringify(drop))]}).bag[0];
    assert.deepEqual(copy,drop);
    assert.ok(g.value(copy)>g.value({...copy,rank:copy.rank-1}));
    assert.equal(g.score(copy),g.score({...copy,temper:5}));
    for(const k of ['armor','cdr'])assert.ok((g.attributes(copy,5)[k]||0)<100);
  }
}
rng.random=()=>.001;
assert.equal(g.roll('mage',38,10,{type:'goblin'},null,3).rank,14);
assert.equal(g.roll('mage',38,10,{type:'orc',elite:true},null,3).rank,15);
assert.deepEqual([5,10,15,20].map(w=>boss(w,3).slot),['armor','weapon','headwear','cape']);
assert.equal(g.roll('knight',20,10,{type:'lich',boss:true},null,3).slot,'shield');
rng.random=Math.random;
console.log('PASS independent grade, GS, uncapped endless loot levels, slot rotation and save round-trips');
