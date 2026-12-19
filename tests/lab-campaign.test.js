'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {project,combine}=require('../src/telemetry/campaign');
const {createTimelineReader}=require('../src/telemetry/timeline');
const {options,sourceHash}=require('./tools/campaign-batch');
const {instrument}=require('./tools/campaign-probe');

(async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wow-lab-test-'));
  try{
    const campaignFile=path.join(dir,'campaign.json'),comparisonFile=path.join(dir,'gear.json');
    const get=createTimelineReader(dir,{cacheMs:0,campaignFile,comparisonFile});
    assert.equal((await get()).campaign,null);
    const {jobs}=options([]);
    assert.equal(jobs.length,48);
    assert.equal(options(['--profiles','stage,high,empty']).jobs.length,144);
    assert.equal(options(['--boon','1','--seeds','7','--stages','dusk']).jobs[0].boon,1);
    assert.throws(()=>options(['--stages','../private']));
    assert.throws(()=>options(['--seeds','0']));
    assert.throws(()=>options(['--endless','1000']));
    assert.throws(()=>instrument('no hooks'));
    const raw={schema:1,hash:sourceHash(),stepMs:50,policy:'p2-v1',updated:new Date().toISOString(),jobs,status:'running',current:1,token:'PRIVATE'};
    jobs[0].result={stop:'death',end:15,ip:'PRIVATE',boons:['疾风之手','PRIVATE'],hp:0,
      events:{gaze:2,unknown:'PRIVATE'},points:[{wave:15,seconds:23,cleared:false,log:'PRIVATE'}],
      loadout:[{slot:'weapon',set:'frost',level:2,id:'PRIVATE',affix:'PRIVATE'}],
      bosses:[{id:'blackKnight',location:15,enraged:true,stack:'PRIVATE'}]};
    await fs.writeFile(campaignFile,JSON.stringify(raw));
    const r=(await get()).campaign;
    assert(!JSON.stringify(r).includes('PRIVATE'));
    const row=r.jobs[0].result;
    assert.equal(row.stop,'death');
    assert.equal(row.points[0].cleared,false);
    assert.equal(row.loadout[0].level,2);
    assert.equal(row.bosses[0].kill,undefined);
    assert.deepEqual(row.events,{gaze:2});
    assert.deepEqual(row.boons,['疾风之手']);
    const other=project({...raw,jobs:options(['--profiles','empty,high']).jobs});
    assert.equal(combine(r,other).jobs.length,144);
    assert.equal(combine(r,{...other,hash:'0123456789abcdef'}),r);
    assert.equal(combine(r,{...other,jobs:other.jobs.slice(1)}),r);
    assert.equal(combine(r,r),r);
    await fs.writeFile(campaignFile,JSON.stringify({...raw,status:'complete'}));
    await fs.writeFile(comparisonFile,JSON.stringify(other));
    const merged=(await get()).campaign;
    assert.equal(merged.current,49);
    assert.equal(merged.status,'running');
    const snapshot=require('../public/lab/campaign.json');
    assert(snapshot.jobs.length>=48);
    assert.equal(snapshot.status,'complete');
    for(const j of snapshot.jobs){
      const z=j.result;
      assert(z&&z.seconds>0 && z.points.length);
      assert.equal(z.points.at(-1).cleared,z.stop==='target');
      if(j.mode==='arena'){
        assert.equal(z.boons.length,1);
        assert.equal(z.points.at(-1).wave,z.end);
        if(z.stop==='target')assert.equal(z.end,j.until);
        if(j.tier===0||j.tier===3)assert.deepEqual(z.events,{});
      }else{
        assert(z.share>=0&&z.share<=1);
        assert(z.boons.length<=2);
        if(z.stop==='target')assert.equal(z.end,'well');
      }
      if(j.profile==='empty')assert.deepEqual(z.loadout,[]);
      if(j.profile==='high')assert(z.loadout.every(item=>item.rank===9&&item.level===5));
    }
    console.log('PASS P2 grid, private fields, batch isolation, incomplete kills, current job and snapshot',snapshot.jobs.length);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
