'use strict';
// Independent full-health single waves. Never publish these as continuous runs.
const {startServer,launch,openGame,main}=require('../lib');
const {instrument,probe}=require('./campaign-probe');
const {options}=require('./campaign-batch');
const fs=require('node:fs');
const path=require('node:path');

// Only installed in the isolated lab browser. No changes to attack or input rules.
function observer(){
  const step=window.labStep,begin=window.labBegin;
  const spawn=spawnProj,remove=killProj,hurt=tpHurt;
  let stats,shots,still;
  window.__curveHold=true;
  window.labBegin=(...args)=>{
    // Keep THREE resource allocation and audio out of the combat RNG stream.
    let seed=window.labSeed;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    begin(...args);
    still=0;
    stats=window.curve={damage:0,damageBy:{},peak:0,active:0,standing:0,retreat:0,kills:0,shots:{},hero:{fired:0,direct:0}};
    shots=new Map();
  };
  tpHurt=v=>{
    const source=window.curveSource||'other';
    stats.damage+=v;
    stats.damageBy[source]=(stats.damageBy[source]||0)+v;
    if(player.hp<=v)stats.fatal={source,hit:v,hp:player.hp,enemies:game.enemies.length};
    hurt(v);
  };
  spawnProj=o=>{
    const p=spawn(o);
    if(p.team===1){
      const source=p.kind==='earrow'?'arrow':p.extra?'extra':p.homing||p.sourceKind==='cultist'?'bolt':'boss';
      const row=stats.shots[source]??={fired:0,hit:0,displaced:0,immune:0,other:0};
      row.fired++;
      shots.set(p,{source,row,x:player.x,z:player.z});
    }else if(!p.sk&&(p.kind==='arrow'||p.kind==='fire')){
      stats.hero.fired++;
      p.labBasic=true;
    }
    return p;
  };
  window.curveContact=p=>{
    if(p.labBasic){stats.hero.direct++;p.labBasic=false;}
  };
  window.curveFlight=p=>{
    const shot=shots.get(p);
    if(!shot)return;
    window.curveSource=shot.source+(p.lock?':locked':':free');
    const reach=p.r+player.r;
    // For straight shots only: did the actual path cross the original target
    // position? A projectile stopped by a pillar before that point cannot count.
    if(!p.lock&&!p.homing&&Math.hypot(p.x-shot.x,p.z-shot.z)<reach)shot.crossed=true;
    if(!player.dead&&Math.hypot(p.x-player.x,p.z-player.z)<reach){
      if(player.inv>0)shot.immune=true;
      else shot.hit=true;
    }
  };
  killProj=(p,i)=>{
    const shot=shots.get(p);
    if(shot){
      const outcome=shot.hit?'hit':shot.immune?'immune':shot.crossed?'displaced':'other';
      shot.row[outcome]++;
      shots.delete(p);
    }
    remove(p,i);
  };
  window.labStep=dt=>{
    const foes=game.enemies.filter(e=>!e.dead&&!e.cine);
    if(foes.length&&game.phase==='fight'){
      stats.peak=Math.max(stats.peak,foes.length);
      stats.active++;
      // Measure directional input, excluding enemy knockback and camera motion.
      const target=foes.includes(ctl.target)?ctl.target:foes[0];
      const dx=player.x-target.x,dz=player.z-target.z;
      step(dt);
      // Count stationary firing opportunities lasting at least one second.
      still=ctl.ml<=.15&&!player.air&&player.dashT<=0&&Math.hypot(dx,dz)<(player.def.id==='knight'?3.3+target.r:22)?still+1:0;
      if(still>=20)stats.standing+=still===20?20:1;
      if(ctl.ml>.15&&ctl.mx*dx+ctl.mz*dz>.35*ctl.ml*Math.hypot(dx,dz))stats.retreat++;
    }else {still=0;step(dt);}
    stats.kills=game.kills;
  };
}
function curvePage(html){
  const anchor='if (p.team === 0) {\n      if (!game.ruins && game.props.length)';
  const contact='hurtEnemy(e, p.dmg, { kb: 3.5',extra="kind: isOrb ? 'orb' : 'earrow'";
  const enemy='if (e.boss && !game.ruins) updateBossEnrage(e, dt);',zone='const z = zs[i]; z.t += dt;';
  if(![anchor,contact,extra,enemy,zone].every(h=>html.includes(h)))throw Error('Missing projectile collision hook');
  return instrument(html).replace('const T = THREE;', 'const Math=Object.create(window.Math);const T = THREE;').replace(anchor,'window.curveFlight(p); '+anchor)
    .replace(enemy,enemy+" window.curveSource=e.type+':'+(e.special?.id||e.state);")
    .replace(zone,zone+" window.curveSource='zone:'+z.kind;")
    .replace(contact,'window.curveContact(p); '+contact)
    .replace(extra,'extra:true, '+extra)
    .replace('window.__arenaCtl = ctl;',`(${observer.toString()})();window.__arenaCtl = ctl;`);
}
// Keep bosses separate and split the ordinary waves around the reported transition.
function summarize(samples){
  const groups=new Map();
  for(const s of samples){
    const band=s.wave%5===0?'boss':s.stage!=='endless'?'packs':s.wave<34?'14/24':s.wave<38?'34–37':'38–49';
    const key=[s.profile,s.cls,s.stage,band].join('/');
    if(!groups.has(key))groups.set(key,{runs:0,clears:0,unhurt:0,active:0,standing:0,retreat:0,arrows:0,hits:0,displaced:0});
    const row=groups.get(key),arrow=s.shots.arrow;
    row.runs++;
    if(s.stop==='target'){
      row.clears++;
      if(!s.damage)row.unhurt++;
    }
    row.active+=s.active;
    row.retreat+=s.retreat;
    row.standing+=s.standing||0;
    if(arrow){
      row.arrows+=arrow.fired;
      row.hits+=arrow.hit;
      row.displaced+=arrow.displaced;
    }
  }
  return Object.fromEntries(groups);
}
async function run(){
  const stages=['day','dusk','blood','endless'];
  const args=process.argv.slice(2);
  const bosses=args.includes('--bosses'),loot=args.includes('--boss-loot');
  const output=loot?'data/arena-boss-loot.json':bosses?'data/arena-boss-curve.json':'data/arena-curve.json';
  const {jobs,file}=options(['--profiles',loot?'stage':'stage,high','--stages',loot?'endless':stages.join(','),
    '--out',output,...args.filter(v=>!['--bosses','--boss-loot'].includes(v))]);
  if(loot){
    if(jobs.some(j=>j.stage!=='endless'||j.profile!=='stage'))throw Error('Boss loot uses only its own endless loadout');
    for(const job of jobs)job.profile='bossLoot';
  }
  if(jobs.some(j=>j.mode!=='arena'))throw Error('Only arena stages supported');
  const srv=await startServer(3976);
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,srv.url,{documentTransform:curvePage,
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='1';}});
    const samples=[];
    for(const job of jobs){
      const waves=job.stage==='endless'?[14,24,34,36,37,38,39,40,41,44,45,49]:[4,9,14,15];
      for(const wave of waves){
        if((bosses&&wave%5)||(loot&&wave<34))continue;
        const result=await page.evaluate(probe,{...job,start:wave,until:wave});
        const metrics=await page.evaluate(()=>window.curve);
        if(metrics.damage!==Object.values(metrics.damageBy).reduce((a,b)=>a+b,0)||!!metrics.fatal!==(result.stop==='death'))
          throw Error('Damage accounting mismatch');
        if(errors.length||result.end!==wave||result.points.length!==1||result.points[0].wave!==wave||!metrics.active)
          throw Error(errors.join('\n')||'Bad independent wave '+wave);
        samples.push({stage:job.stage,cls:job.cls,seed:job.seed,profile:job.profile,boon:job.boon,wave,
          stop:result.stop,seconds:result.seconds,maxHp:result.maxHp,...(loot?{loadout:result.loadout}:{}),...metrics});
      }
      console.log(job.stage,job.cls,job.profile,job.seed,samples.length);
    }
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,JSON.stringify({kind:'independent-waves',stepMs:50,summary:summarize(samples),samples},null,2)+'\n');
  }finally{await browser?.close();await srv.stop();}
}
if(require.main===module)main(run);
module.exports={curvePage,summarize};
