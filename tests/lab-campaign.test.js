'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {project,combine}=require('../src/telemetry/campaign');
const {createTimelineReader}=require('../src/telemetry/timeline');
const {options,sourceHash}=require('./tools/campaign-batch');
const {instrument}=require('./tools/campaign-probe');
const {curvePage,summarize}=require('./tools/arena-curve');
const {compare}=require('../scripts/export-arena-curve');
const {plan,buildsPage}=require('./tools/arena-builds');
const {project:exportBuilds}=require('../scripts/export-builds');
const {project:gearCheck}=require('../scripts/export-gear-check');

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
    assert.throws(()=>curvePage('no hooks'));
    assert.throws(()=>buildsPage('no hooks'));
    const builds=require('../public/lab/builds.json');
    const schedule=plan(builds.seeds);
    assert.equal(new Set(schedule.map(job=>JSON.stringify(job))).size,schedule.length);
    assert.equal(builds.runs.length,2);
    for(const run of builds.runs){
      assert.equal(run.rows.length,schedule.length);
      for(const [i,values] of run.rows.entries()){
        assert.equal(values.length,builds.fields.length);
        const sample=Object.fromEntries(builds.fields.map((k,j)=>[k,values[j]]));
        for(const k in schedule[i])assert.equal(sample[k],schedule[i][k]);
        assert(sample.ultimate<=sample.output&&sample.sustained<=sample.retreat&&sample.retreat<=sample.active);
        assert(sample.standing<=sample.active&&sample.damage>=0&&sample.peak>0);
        if(sample.champions)assert.equal(sample.start,30);
        if(sample.runner)assert([20,35].includes(sample.start));
        if(sample.stream)assert(sample.start%5);
      }
    }
    const freshClasses=new Set(builds.journeys.map(r=>r.cls));
    assert.equal(freshClasses.size,3);
    for(const cls of freshClasses){
      const attempts=builds.journeys.filter(r=>r.cls===cls);
      assert.equal(attempts[0].stage,'day');
      assert.deepEqual(attempts[0].ranks,[0,0]);
      for(const r of attempts.filter(r=>r.stage==='endless')){
        assert.deepEqual(r.ranks,({left:[4,1],right:[1,4],none:[0,0]})[r.branch]);
        assert(attempts.some(t=>t.stage==='epic'&&t.stop==='target'));
      }
    }
    const [control,trial]=builds.runs.map(run=>({hash:run.hash,samples:run.rows.map(values=>{
      const s=Object.fromEntries(builds.fields.map((k,i)=>[k,values[i]]));
      const count=s.profile==='empty'?0:Math.min(Math.floor((s.start-1)/5),s.cls==='knight'?5:4);
      return {...s,privateData:'excluded',loadout:Array.from({length:count},(_,slot)=>({slot,rank:12,level:s.forge}))};
    })}));
    assert.deepEqual(exportBuilds(control,trial).runs,builds.runs);
    assert.throws(()=>exportBuilds(control,{...trial,samples:trial.samples.slice(1)}));
    trial.samples[0].loadout[0].rank++;
    assert.throws(()=>exportBuilds(control,trial),/Equipment changed/);
    console.log('PASS P4 paired waves, boss events and fresh journeys',schedule.length);
    const html=curvePage(await fs.readFile(path.join(__dirname,'../public/index.html'),'utf8'));
    assert(html.includes('window.curveFlight(p);')&&html.includes('window.curveContact(p);'));
    const sample={cls:'mage',profile:'stage',stage:'endless',stop:'target',damage:0,active:100,retreat:55,
      shots:{arrow:{fired:12,hit:0,displaced:7}}};
    const summary=summarize([37,38,39,40].map(wave=>({...sample,wave})));
    assert.equal(summary['stage/mage/endless/34–37'].runs,1);
    assert.equal(summary['stage/mage/endless/38–49'].displaced,14);
    assert.equal(summary['stage/mage/endless/boss'].unhurt,1);
    const pair={kind:'independent-waves',stepMs:50,samples:[{...sample,wave:38,seed:1,boon:2,standing:10,token:'PRIVATE'}]};
    assert(!JSON.stringify(compare(pair,pair)).includes('PRIVATE'));
    assert.throws(()=>compare(pair,{...pair,samples:[{...pair.samples[0],wave:39}]}),/Different/);
    assert.throws(()=>compare(pair,{...pair,samples:pair.samples.concat(pair.samples)}),/Duplicate/);
    const fresh={cls:'mage',seed:2,stage:'day',stop:'death',end:15,token:'PRIVATE',
      waves:Array.from({length:15},(_,i)=>({wave:i+1,entryHp:93,ranks:{weapon:4},fatal:i===14?'blackKnight:charge':null}))};
    const protectedRun={...fresh,stop:'target',waves:fresh.waves.map(w=>({...w,ranks:{armor:5},fatal:null}))};
    const late={kind:'independent-waves',samples:[{...sample,seed:2,profile:'bossLoot',wave:38,seconds:47,
      loadout:[{rank:14,level:3,id:'PRIVATE'}]}]};
    const audit=gearCheck([fresh],[protectedRun],late,[fresh]);
    assert.deepEqual(audit.all.day[0],{runs:1,reached:1,chest:0,entry:93,clears:0,charge:1});
    assert.equal(audit.mage.day[1].chest,1);
    assert.deepEqual(audit.all.endless[1],{runs:1,clears:1,level:14,retreat:55,seconds:47});
    assert.equal(audit.knight.endless[1].retreat,null);
    assert.equal(audit.all.progress.w38,0);
    assert(!JSON.stringify(audit).includes('PRIVATE'));
    assert.throws(()=>gearCheck([fresh],[{...protectedRun,seed:3}],late,[fresh]),/Different/);
    assert.throws(()=>gearCheck([fresh],[protectedRun],pair,[fresh]),/Invalid endless/);
    assert.throws(()=>gearCheck([fresh],[protectedRun],late,[protectedRun,{stage:'endless',cls:'mage',seed:3}]),/Invalid continuous/);
    assert.throws(()=>gearCheck([fresh],[protectedRun],{...late,samples:[{...late.samples[0],wave:35}]},[fresh]),/Invalid endless/);
    const rangerBoss={...late.samples[0],cls:'ranger',wave:45};
    const rangerBatch={...late,samples:[rangerBoss]};
    const compareVolley=rows=>gearCheck([fresh],[protectedRun],rangerBatch,[fresh],{...late,samples:rows});
    assert.equal(compareVolley([rangerBoss]).ranger.volley[1].clears,1);
    assert.throws(()=>compareVolley([{...rangerBoss,seed:9}]),/Different Ranger/);
    assert.throws(()=>compareVolley([rangerBoss,rangerBoss]),/Different Ranger/);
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
        if(z.stop==='target')assert.equal(z.end,'gate');
      }
      if(j.profile==='empty')assert.deepEqual(z.loadout,[]);
      if(j.profile==='high')assert(z.loadout.every(item=>item.rank===9&&item.level===5));
    }
    console.log('PASS P2 grid, private fields, batch isolation, incomplete kills, current job and snapshot',snapshot.jobs.length);
  }finally{await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
