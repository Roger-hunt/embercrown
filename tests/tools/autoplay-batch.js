'use strict';
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const opts={runs:5,concurrency:2,out:'/tmp/wow-calibration-20261121',clock:'virtual',until:50,seconds:7200,hp:1,damage:1,offense:1,label:'baseline',classes:'knight,ranger,mage'};
if(process.argv.includes('--help')){console.log('node tests/tools/autoplay-batch.js [--runs 5] [--concurrency 2] [--out /tmp/wow-calibration-20261121] [--clock virtual|real] [--until 50] [--classes knight,ranger,mage] [--hp 1] [--damage 1] [--offense 1] [--label baseline]');process.exit(0);}
for(let i=2;i<process.argv.length;i+=2){const k=process.argv[i].replace(/^--/,'');if(!(k in opts)||process.argv[i+1]===undefined)throw Error('Invalid option');opts[k]=typeof opts[k]==='number'?Number(process.argv[i+1]):process.argv[i+1];}
if(!Number.isInteger(opts.runs)||opts.runs<1||opts.runs>50||![1,2,3].includes(opts.concurrency)||!['real','virtual'].includes(opts.clock)||!opts.classes.split(',').every(c=>['knight','ranger','mage'].includes(c))||!Number.isInteger(opts.until)||opts.until<1||opts.until>100||!Number.isFinite(opts.seconds)||opts.seconds<1||opts.seconds>86400||![opts.hp,opts.damage,opts.offense].every(x=>Number.isFinite(x)&&x>=.5&&x<=1.5))throw Error('Invalid batch configuration');
fs.mkdirSync(opts.out,{recursive:true});
const manifestPath=path.join(opts.out,'manifest.json');
const sourceHash=require('./wave-report').autoplaySourceHash();
if(fs.existsSync(manifestPath)) {
 const prior=JSON.parse(fs.readFileSync(manifestPath));
 if(prior.sourceHash!==sourceHash)throw Error('Source changed since existing batch; choose a new output directory');
 if(JSON.stringify(prior.options)!==JSON.stringify(opts))throw Error('Output belongs to a different configuration; choose another directory');
}
const manifest={sourceHash,schemaVersion:1,options:opts,startedAt:new Date().toISOString(),status:'running',jobs:[]};
const save=()=>{const t=manifestPath+'.tmp';fs.writeFileSync(t,JSON.stringify(manifest,null,2)+'\n');fs.renameSync(t,manifestPath);};
for(let seed=1;seed<=opts.runs;seed++)for(const cls of opts.classes.split(','))manifest.jobs.push({cls,seed,status:'pending',file:`${cls}-seed${seed}.json`});
function summarize(job, report) {
 const done = ['death', 'target'].includes(report.stopReason);
 const gameSeconds = report.waves.filter(w => w.wave <= opts.until).reduce((t,w) => t + w.seconds, 0);
 Object.assign(job, {status: report.errors.length ? 'failed' : done ? 'complete' : 'incomplete',
   wave: report.stopReason === 'target' ? opts.until : report.wave, stopReason: report.stopReason,
   gameSeconds: Math.round(gameSeconds * 100) / 100});
}
// Check every existing report before replacing the manifest or starting a browser.
for (const job of manifest.jobs) {
 const file = path.join(opts.out, job.file);
 if (!fs.existsSync(file)) continue;
 const r = JSON.parse(fs.readFileSync(file));
 if (r.sourceHash !== sourceHash || r.options.seed !== job.seed || r.options.class !== job.cls ||
     r.options.wave !== 1 || r.clockMode !== opts.clock || ['until','hp','damage','offense'].some(k => r.options[k] !== opts[k])) {
   throw Error('Incompatible report ' + job.file + '; choose another directory');
 }
 if (!r.errors.length && ['death','target'].includes(r.stopReason)) {
   summarize(job, r);
   job.resumed = true;
 }
}
const children=new Set();let stopping=false,index=0;
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{stopping=true;for(const p of children)p.kill('SIGINT');});
async function worker(slot){while(!stopping&&index<manifest.jobs.length){const job=manifest.jobs[index++],file=path.join(opts.out,job.file);
 if(job.resumed)continue;
 job.status='running';job.startedAt=new Date().toISOString();save();console.log('START',job.cls,job.seed);
 const log=fs.openSync(file.replace(/\.json$/,'.log'),'w');
 const args=[path.join(__dirname,'autoplay.js'),'--class',job.cls,'--seed',String(job.seed),'--until',String(opts.until),'--seconds',String(opts.seconds),'--port',String(4000+slot),'--clock',opts.clock,'--out',file];
 for(const k of ['hp','damage','offense','label'])args.push('--'+k,String(opts[k]));
 const code=await new Promise(resolve=>{const p=spawn(process.execPath,args,{stdio:['ignore',log,log]});children.add(p);p.once('error',()=>resolve(-1));p.once('exit',c=>{children.delete(p);resolve(c);});});fs.closeSync(log);
 job.exitCode=code;job.finishedAt=new Date().toISOString();job.status='failed';
 if(code===0&&fs.existsSync(file))summarize(job,JSON.parse(fs.readFileSync(file)));
 console.log('DONE',job.cls,job.seed,job.status,job.wave,job.stopReason);save();
}}
(async()=>{save();await Promise.all(Array.from({length:opts.concurrency},(_,i)=>worker(i)));manifest.status=stopping?'interrupted':manifest.jobs.every(j=>j.status==='complete')?'complete':'incomplete';manifest.finishedAt=new Date().toISOString();save();console.log('BATCH',manifest.status);if(manifest.status!=='complete')process.exitCode=1;})().catch(e=>{console.error(e);process.exitCode=1;});
