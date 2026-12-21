'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const window={},rng=Object.create(Math);
vm.runInNewContext(fs.readFileSync(require.resolve('../public/models/run-gear.js'),'utf8'),{window,Math:rng,crypto:require('node:crypto').webcrypto});
const g=window.RunGear;
const gearItem=(slot,style,source='solo:15')=>({slot,style,rank:8,source,special:'execution'});
const boss=(wave,cycle)=>g.roll('mage',wave,22,{type:'blackKnight',boss:true},null,cycle,'b'.repeat(32));
assert.deepEqual([0,1,2,3].map(c=>[5,10,15].map(w=>boss(w,c).rank)),[[4,5,6],[7,7,8],[8,8,9],[9,9,9]]);
assert.deepEqual([5,10,15].map(w=>g.setId(boss(w,1))),['jade','jade','jade']);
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
assert.deepEqual(rates,{gear:150,curio:150,empty:9700,windfall:25});
assert.equal(g.roll('mage',1,1,{type:'slime',tier:1},null),null);
assert.equal(g.roll('mage',1,1,{type:'goblin'},g.create('mage')).rank,1);
assert.equal(g.roll('mage',1,1,{type:'goblin'},{worn:{weapon:{}},bag:[]}),null);
assert.ok(g.roll('mage',5,3,{type:'orc',elite:true},null));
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
