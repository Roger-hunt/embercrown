'use strict';
// Isolated, full-health combat samples. No build selection or measurement hooks ship in the game.
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {startServer,launch,openGame,main}=require('../lib');
const {probe}=require('./campaign-probe');
const {curvePage}=require('./arena-curve');
const {sourceHash}=require('./campaign-batch');

function track(){
  const step=window.labStep;
  let streak=0,last;
  window.labStep=dt=>{
    const c=window.curve,b=game.boss,runner=b?.runner,reviving=b?.reviveT>0;
    if(last!==c){
      last=c;streak=0;
      Object.assign(c,{sustained:0,longest:0,phases:0,runner:0,intercepts:0,revive:0,revivals:0,champion:0,
        champions:0,championKills:0,output:0,ultimate:0});
    }
    const retreat=c.retreat,phase=b?.stage2;
    step(dt);
    streak=c.retreat>retreat?streak+1:0;
    if(streak>=40)c.sustained+=streak===40?40:1;
    c.longest=Math.max(c.longest,streak);
    if(!phase&&b?.stage2&&!b.revived)c.phases++;
    if(runner){c.runner++;if(runner.dead&&!b.reviveT)c.intercepts++;}
    if(reviving){c.revive++;if(b.revived)c.revivals++;}
    if(!b?.champion&&game.boss?.champion)c.champions++;
    if(b?.champion){c.champion++;if(b.dead)c.championKills++;}
  };
}
function buildsPage(html){
  const damage='e.hp -= v; e.flash',spin='hurtEnemy(e, p.def.ult.dmg, {',arrow='hurtEnemy(e, z.dmg * crowd * (n ? .5 : 1), {';
  if(![damage,spin,arrow].every(h=>html.includes(h)))throw Error('Missing damage hook');
  return curvePage(html).replace(spin,spin+'ultimate:true,').replace(arrow,arrow+'ultimate:true,')
    .replace(damage,`if(!o.env&&!o.ally&&!e.isCritter){
      const removed=Math.min(v,e.hp);
      window.curve.output+=removed;
      if(o.ultimate||o.kind==='inferno'||o.kind==='blastarrow')window.curve.ultimate+=removed;
    } `+damage)
    .replace('window.__arenaCtl = ctl;',`(${track.toString()})();window.__arenaCtl = ctl;`);
}
function plan(seeds){
  const jobs=[];
  for(const seed of seeds)for(const cls of ['knight','ranger','mage']){
    const choice=cls==='mage'?2:0;
    for(const branch of ['none','left','right']){
      for(const start of [36,37,38,41,49,20,25,30,35,40,45]){
        for(const profile of ['bossLoot','empty'])for(const stream of start%5?[false,true]:[false])
          jobs.push({seed,cls,branch,start,profile,stream,boon:choice,forge:profile==='empty'?0:3});
      }
    }
    for(const start of [38,41])for(const boon of [0,1,2])for(const forge of [0,3]){
      if(boon===choice&&forge===3)continue;
      jobs.push({seed,cls,branch:'none',start,profile:'bossLoot',stream:false,boon,forge});
    }
  }
  return jobs;
}
async function run(){
  const [file,seeds='1,42']=process.argv.slice(2);
  if(!file||!/^\d+(,\d+)*$/.test(seeds))throw Error('Expected output filename and optional seed list');
  const jobs=plan(seeds.split(',').map(Number));
  const hash=createHash('sha256').update(sourceHash()).update(fs.readFileSync(__filename))
    .update(fs.readFileSync(require.resolve('./arena-curve'))).update(JSON.stringify(jobs)).digest('hex').slice(0,16);
  const data=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):{hash,samples:[]};
  if(data.hash!==hash)throw Error('Different source or plan, use another output path');
  const srv=await startServer(Number(process.env.EC_PORT||3978));
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,srv.url,{documentTransform:buildsPage,
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='1';}});
    for(const job of jobs.slice(data.samples.length)){
      const result=await page.evaluate(probe,{...job,tier:3,mode:'arena',until:job.start});
      const c=await page.evaluate(()=>window.curve);
      if(errors.length||result.points.length!==1||result.end!==job.start||!c.active||!c.output||
        result.talents.join()!==({none:'0,0',left:'4,1',right:'1,4'})[job.branch])throw Error(errors.join('\n')||JSON.stringify(job));
      data.samples.push({...job,stop:result.stop,seconds:result.seconds,loadout:result.loadout,blessing:result.boons[0],maxHp:result.maxHp,...c});
      const n=data.samples.length;
      if(!(n%5)||n===jobs.length){
        fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
        if(!(n%30))console.log(n,'/',jobs.length);
      }
    }
  }finally{await browser?.close();await srv.stop();}
}
if(require.main===module)main(run);
module.exports={plan,buildsPage};
