'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {plan}=require('../tests/tools/arena-builds');
const fields=['seconds','peak','damage','active','standing','retreat','sustained','ultimate','output','phases',
  'runner','intercepts','revive','revivals','champion','champions','championKills'];

function project(before,after){
  const seeds=[...new Set(before.samples.map(s=>s.seed))];
  assert(seeds.length&&before.hash!==after.hash,'Expected two different complete runs');
  const jobs=plan(seeds),gear=new Map();
  const runs=[before,after].map(({samples,hash})=>{
    assert.equal(samples.length,jobs.length);
    const rows=jobs.map((job,i)=>{
      const row=samples[i];
      for(const key in job)assert.equal(row[key],job[key],key+' mismatch at '+i);
      assert(['death','timeout','target'].includes(row.stop));
      assert(row.active>0&&row.output>0&&row.ultimate<=row.output&&row.sustained<=row.retreat&&row.retreat<=row.active);
      assert.equal(row.loadout.length,job.profile==='empty'?0:Math.min(Math.floor((job.start-1)/5),job.cls==='knight'?5:4));
      for(const item of row.loadout)assert.equal(item.level,job.forge);
      const id=[job.cls,job.seed,job.start,job.profile].join('/');
      const items=row.loadout.map(({level,...item})=>item);
      if(gear.has(id))assert.deepEqual(items,gear.get(id),'Equipment changed in '+id);
      gear.set(id,items);
      return [...Object.values(job),row.stop,...fields.map(k=>{
        assert(Number.isFinite(row[k])&&row[k]>=0,k);
        return row[k];
      })];
    });
    return {hash,rows};
  });
  return {seeds,stepMs:50,fields:[...Object.keys(jobs[0]),'stop',...fields],runs};
}
// Keep fresh runs separate from full-health samples. Whitelist only the public fields.
function journeys(log){
  const stages=['day','normal','dusk','heroic','blood','epic','endless'];
  const rows=log.trim().split('\n').map(line=>JSON.parse(line));
  const output=[];
  for(const cls of ['knight','ranger','mage']){
    let next=0,retry=0;
    const group=rows.filter(r=>r.cls===cls);
    assert(group.length,'Missing fresh class '+cls);
    for(const r of group){
      assert.equal(r.stage,stages[next]);
      assert.equal(r.attempt,retry);
      assert(['target','death','timeout'].includes(r.stop));
      assert(['left','right','none'].includes(r.branch));
      assert(r.talents.length===2&&r.talents.every(x=>Number.isInteger(x)&&x>=0&&x<=4));
      const waves=r.waves||[],last=waves.at(-1);
      if(last){
        assert.equal(last.wave,r.end);
        assert(waves.every((w,i)=>w.wave===i+1&&Number.isFinite(w.damage)&&Number.isFinite(w.gs)));
      }
      output.push({cls,stage:r.stage,seed:r.rollSeed,branch:r.branch,stream:r.stream,ranks:r.talents,
        attempt:r.attempt,stop:r.stop,wave:last?.wave,gs:last?.gs,
        // Late ordinary waves use the same band as the matched samples, if reached.
        late:waves.filter(w=>r.stage==='endless'&&[38,41,49].includes(w.wave))
          .map(({wave,seconds,damage,active,retreat,cleared})=>({wave,seconds,damage,active,retreat,cleared}))});
      if(r.stop==='target'){next++;retry=0;}else retry++;
    }
    assert(next===stages.length||retry,'Incomplete fresh class '+cls);
  }
  return output;
}
if(require.main===module){
  const [a,b,log,out='public/lab/builds.json']=process.argv.slice(2);
  const report=project(...[a,b].map(f=>JSON.parse(fs.readFileSync(f))));
  if(log)report.journeys=journeys(fs.readFileSync(log,'utf8'));
  fs.writeFileSync(out,JSON.stringify(report)+'\n');
  console.log(report.runs.map(r=>r.rows.length),'paired, exported to',out);
}
module.exports={project,journeys};
