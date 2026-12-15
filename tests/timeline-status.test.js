'use strict';
const assert=require('assert/strict'),fs=require('fs/promises'),os=require('os'),path=require('path');
const {createTimelineReader}=require('../src/telemetry/timeline');
(async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'wow-timeline-status-'));try{
 const write=async(file,data)=>{const p=path.join(dir,file);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,JSON.stringify(data));};
 const get=createTimelineReader(dir,{cacheMs:0});let r=await get();assert.equal(r.stages.baseline.status,'pending');
 await write('baseline/manifest.json',{status:'running',jobs:[{cls:'mage',seed:1,file:'mage-seed1.json',status:'running'},{cls:'mage',seed:2,file:'../../secret.json',status:'complete'}]});
 await write('baseline/mage-seed1.live.json',{wave:12,hp:123,kills:77,phase:'fight',gameSeconds:120,wallSeconds:180,ip:'PRIVATE-IP',token:'PRIVATE-TOKEN'});
 r=await get();assert.equal(r.dataSource,'backend-files');assert.equal(r.stages.baseline.jobs.length,1);assert.equal(r.stages.baseline.jobs[0].live.wave,12);assert(!JSON.stringify(r).includes('PRIVATE'));
 await write('baseline/mage-seed1.live.json',{wave:13,hp:101});r=await get();assert.equal(r.stages.baseline.jobs[0].live.wave,13,'new simulator writes become visible without exporter');
 await write('baseline/manifest.json',{status:'complete',jobs:[{cls:'mage',seed:1,file:'mage-seed1.json',status:'complete'}]});
 await write('baseline/mage-seed1.json',{wave:50,stopReason:'death',hp:0,kills:100,errors:['PRIVATE-STACK'],ip:'PRIVATE-IP',options:{until:50},telemetry:[{waves:[{n:49,hpEnd:42}]}],waves:[{wave:49,seconds:10,endHp:99,cleared:true},{wave:50,seconds:5,cleared:false}]});
 r=await get();assert.equal(r.stages.baseline.jobs[0].lastCleared,49);assert.equal(r.stages.baseline.jobs[0].gameSeconds,15);assert.equal(r.stages.baseline.jobs[0].points[0].endHp,42,'prefer HP sampled when the wave cleared');assert(!JSON.stringify(r).includes('PRIVATE'));
 await write('baseline/mage-seed1.json',{wave:51,stopReason:'target',hp:200,options:{until:50},telemetry:[{waves:[{n:50,hpEnd:87}]}],waves:[{wave:50,seconds:10,endHp:195,cleared:false},{wave:51,seconds:0.7,endHp:200}]});
 const target=(await get()).stages.baseline.jobs[0];
 assert.deepEqual([target.wave,target.lastCleared,target.hp,target.gameSeconds,target.points.length,target.points[0].cleared],[50,50,87,10,1,true]);
 await fs.writeFile(path.join(dir,'baseline/manifest.json'),'{');await assert.rejects(get,SyntaxError,'malformed manifest must not fabricate fresh data');
 console.log('PASS timeline backend: live writes, pending/completed stages, death semantics, privacy whitelist, path containment and malformed-data failure');
}finally{await fs.rm(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
