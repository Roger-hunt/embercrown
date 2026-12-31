'use strict';
const assert=require('node:assert/strict');
const {CoopRecords:R}=require('../public/models/coop-records');
const data=new Map(),db={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
const win={stage:'end',result:'win',durationMs:152381,humans:2};
const save=(c,cls='mage')=>R.settle(db,cls,{...win,...c});
for(const c of [{stage:'fight'},{result:'wipe'},{result:'timeout'},{durationMs:0},{durationMs:NaN},{humans:0}])
  assert.equal(save(c),null);
assert.equal(data.size,0);
assert.deepEqual(save({}),{best:152381,improved:true});
assert.deepEqual(save({}),{best:152381,improved:false});
assert.equal(save({durationMs:162000}).best,152381);
assert.equal(save({durationMs:120000}).best,120000);
assert.equal(data.size,1);
for(const c of [{humans:1},{humans:3},{usedSub:true},{dungeon:true,tier:0},{dungeon:true,tier:1},
  {dungeon:true,tier:0,world:{done:{grove:true}}}])assert(save(c).improved);
assert(save({},'knight').improved);
assert.equal(data.size,8);
assert.equal(R.read(db,'mage',win),120000);
console.log('PASS local best is idempotent, win-only, separated by class, party, tier, route and takeover');
