'use strict';
// Only publish aggregate counters from matching independent arena runs.
const fs=require('node:fs');
const path=require('node:path');
const {summarize}=require('../tests/tools/arena-curve');
function compare(before,after){
  const project=data=>{
    if(data?.kind!=='independent-waves'||data.stepMs!==50||!data.samples?.length)throw Error('Expected independent waves');
    const ids=new Set();
    for(const r of data.samples){
      if(!['knight','ranger','mage'].includes(r.cls)||!['stage','high','empty'].includes(r.profile)||
        !['day','dusk','blood','endless'].includes(r.stage)||!['target','death','timeout'].includes(r.stop)||
        ![r.wave,r.boon,r.seed,r.active,r.retreat,r.standing].every(n=>Number.isSafeInteger(n)&&n>=0)||
        !r.active||r.retreat+r.standing>r.active)throw Error('Invalid arena sample');
      const id=[r.cls,r.profile,r.seed,r.boon,r.stage,r.wave].join('/');
      if(ids.has(id))throw Error('Duplicate arena sample');
      ids.add(id);
    }
    const groups=summarize(data.samples);
    for(const counters of Object.values(groups))if(!Object.values(counters).every(n=>Number.isSafeInteger(n)&&n>=0))
      throw Error('Invalid arena counters');
    return {ids,groups};
  };
  const a=project(before),b=project(after);
  if(a.ids.size!==b.ids.size||[...a.ids].some(id=>!b.ids.has(id)))throw Error('Different arena grids');
  return {count:a.ids.size,before:a.groups,after:b.groups};
}
if(require.main===module){
  const [before,after]=process.argv.slice(2).map(file=>JSON.parse(fs.readFileSync(file,'utf8')));
  const out=path.resolve(__dirname,'../public/lab/arena-curve.json');
  fs.writeFileSync(out+'.tmp',JSON.stringify(compare(before,after))+'\n');
  fs.renameSync(out+'.tmp',out);
}
module.exports={compare};
