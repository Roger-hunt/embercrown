'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {parseArgs}=require('node:util');
const {startServer,launch,openGame,main}=require('../lib');
const {instrument,probe}=require('./campaign-probe');
const root=path.resolve(__dirname,'../..');
const classes=['knight','ranger','mage'];
const stages=['day','dusk','blood','endless','normal','heroic','epic','legendary'];
function options(args){
  const {values:v}=parseArgs({args,options:{
    seeds:{type:'string',default:'1,2'},stages:{type:'string',default:stages.join(',')},
    profiles:{type:'string',default:'stage'},classes:{type:'string',default:classes.join(',')},
    endless:{type:'string',default:'30'},boon:{type:'string',default:'auto'},
    out:{type:'string',default:'data/lab-campaign.json'},resume:{type:'boolean'}
  }});
  const list=(key,valid)=>[...new Set(v[key].split(',').map(value=>{
    if(!valid.includes(value))throw Error('Invalid '+key+': '+value);
    return value;
  }))];
  const seeds=[...new Set(v.seeds.split(',').map(Number))],endless=Number(v.endless);
  if(!seeds.every(s=>Number.isInteger(s)&&s>0&&s<=4294967295)||!Number.isInteger(endless)||endless<1||endless>999||!['auto','0','1','2'].includes(v.boon))throw Error('Invalid seed, target or boon');
  const jobs=[];
  for(const profile of list('profiles',['empty','stage','high']))
    for(const seed of seeds)for(const stage of list('stages',stages))for(const cls of list('classes',classes)){
      const index=stages.indexOf(stage),mode=index>=4?'ruins':'arena';
      jobs.push({cls,mode,stage,tier:index%4,profile,seed,until:mode==='ruins'?null:index===3?endless:15,
        boon:mode==='ruins'?null:v.boon==='auto'?(cls==='mage'?2:0):Number(v.boon)});
    }
  return {jobs,file:path.resolve(v.out),resume:v.resume};
}
function sourceHash(){
  const hash=createHash('sha256');
  for(const file of ['public/index.html','public/models/arena-boss.js','public/models/talents.js','public/models/run-gear.js','public/models/gear-stash.js',
    'public/pve/ruins.js','tests/tools/autoplay-policy.js','tests/tools/campaign-probe.js','tests/tools/campaign-batch.js']){
    hash.update(fs.readFileSync(path.join(root,file)));
  }
  return hash.digest('hex').slice(0,16);
}
async function batch(){
  const {jobs,file,resume}=options(process.argv.slice(2));
  const hash=sourceHash(),plan=createHash('sha256').update(JSON.stringify(jobs)).digest('hex').slice(0,16);
  const report=resume?JSON.parse(fs.readFileSync(file,'utf8')):{schema:1,hash,plan,stepMs:50,policy:'p2-v1',jobs};
  if(report.hash!==hash||report.plan!==plan)throw Error('Cannot resume with different source or options');
  const save=status=>{
    report.status=status;report.updated=new Date().toISOString();
    fs.mkdirSync(path.dirname(file),{recursive:true});
    const tmp=file+'.'+process.pid+'.tmp';
    fs.writeFileSync(tmp,JSON.stringify(report)+'\n');fs.renameSync(tmp,file);
  };
  const server=await startServer(3974);
  let browser;
  try {
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url,{documentTransform:instrument,
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='1';}});
    for(const [i,job] of report.jobs.entries()){
      if(job.result)continue;
      report.current=i;save('running');
      const result=await page.evaluate(probe,job);
      if(errors.length)throw Error(errors.join('\n'));
      job.result=result;
      console.log(i+1,job.stage,job.cls,job.seed,job.profile,result.stop,result.end,result.seconds,result.events);
    }
    delete report.current;save('complete');
  }catch(e){save('interrupted');throw e;}
  finally{await browser?.close();await server.stop();}
}
if(require.main===module)main(batch);
module.exports={options,sourceHash};
