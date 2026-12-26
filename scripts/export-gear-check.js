'use strict';
// Keep fresh saves and independent endless waves separate. Publish only aggregate counters.
const fs=require('node:fs');
const path=require('node:path');
const classes=['knight','ranger','mage'];
const groups=['all',...classes];
const filterClass=(rows,cls)=>cls==='all'?rows:rows.filter(row=>row.cls===cls);
const mean=values=>values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length*10)/10:null;
function fresh(rows){
  const result=new Map();
  for(const r of rows){
    if(r.stage!=='day')continue;
    const id=r.cls+'/'+r.seed;
    if(!classes.includes(r.cls)||!Number.isInteger(r.seed)||result.has(id)||!['death','target'].includes(r.stop)||
      !r.waves?.length||r.waves.length!==r.end||r.end>15||(r.stop==='target'&&r.end!==15)||
      r.waves.some((w,i)=>w.wave!==i+1||!Number.isFinite(w.entryHp)||!w.ranks))throw Error('Invalid fresh save '+id);
    result.set(id,r);
  }
  return result;
}
function day(rows){
  const last=rows.flatMap(r=>r.waves.filter(w=>w.wave===15));
  return {runs:rows.length,reached:last.length,chest:last.filter(w=>w.ranks.armor).length,
    entry:mean(last.map(w=>w.entryHp)),clears:rows.filter(r=>r.stop==='target').length,
    charge:last.filter(w=>w.fatal==='blackKnight:charge').length};
}
function late(rows){
  const sum=k=>rows.reduce((n,r)=>n+r[k],0);
  return {runs:rows.length,clears:rows.filter(r=>r.stop==='target').length,
    level:mean(rows.map(r=>mean(r.loadout.map(i=>i.rank)))),
    retreat:sum('active')?Math.round(100*sum('retreat')/sum('active')):null,
    seconds:mean(rows.filter(r=>r.stop==='target').map(r=>r.seconds))};
}
function progress(rows){
  const starts=fresh(rows),attempts=starts.size;
  const stages=new Set(rows.filter(r=>r.stage==='endless').map(r=>r.cls+'/'+r.seed));
  const waves=rows.filter(r=>r.stage==='endless');
  if(stages.size!==waves.length||[...stages].some(id=>starts.get(id)?.stop!=='target'))throw Error('Invalid continuous runs');
  const reached=n=>waves.filter(r=>r.end>=n).length;
  return {attempts,endless:waves.length,w38:reached(38),w45:reached(45)};
}
function project(before,after,endless,journeys,volley){
  const old=fresh(before),next=fresh(after);
  if(!old.size||old.size!==next.size||[...old.keys()].some(k=>!next.has(k)))throw Error('Different fresh save grids');
  const ids=new Set();
  if(endless.kind!=='independent-waves'||!endless.samples?.length)throw Error('Missing endless samples');
  for(const r of endless.samples){
    const id=[r.cls,r.seed,r.wave].join('/');
    if(ids.has(id)||r.profile!=='bossLoot'||r.stage!=='endless'||!classes.includes(r.cls)||
      !Number.isInteger(r.seed)||![34,36,37,38,39,40,41,44,45,49].includes(r.wave)||
      !['death','timeout','target'].includes(r.stop)||!Number.isFinite(r.seconds)||
      !Number.isInteger(r.active)||r.active<=0||!Number.isInteger(r.retreat)||r.retreat<0||r.retreat>r.active||
      !r.loadout?.length||r.loadout.some(i=>!Number.isInteger(i.rank)||i.level!==3))throw Error('Invalid endless sample '+id);
    ids.add(id);
  }
  const out=Object.fromEntries(groups.map(cls=>{
    const rows=filterClass(endless.samples,cls);
    return [cls,{progress:progress(filterClass(journeys,cls)),day:[old,next].map(grid=>day(filterClass([...grid.values()],cls))),
      endless:[r=>r.wave<38,r=>r.wave>=38&&r.wave%5,r=>r.wave===40,r=>r.wave===45]
        .map(test=>late(rows.filter(test)))}];
  }));
  if(volley){
    const base=endless.samples.filter(r=>r.cls==='ranger'&&[40,45].includes(r.wave));
    const key=r=>JSON.stringify([r.cls,r.wave,r.seed,r.boon,r.loadout]);
    const expected=new Set(base.map(key));
    if(volley.stepMs!==endless.stepMs||!base.length||!volley.samples?.every(r=>expected.delete(key(r)))||expected.size)
      throw Error('Different Ranger retest grids');
    const retest=project(before,after,volley,journeys);
    out.ranger.volley=retest.ranger.endless.slice(2);
  }
  return out;
}
if(require.main===module){
  const {positionals,values}=require('node:util').parseArgs({allowPositionals:true,options:{volley:{type:'string'}}});
  const [before,after,endless,journeys,bosses]=positionals;
  const lines=file=>fs.readFileSync(file,'utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s));
  const raw=file=>JSON.parse(fs.readFileSync(file,'utf8'));
  const waves=raw(endless);
  if(bosses){
    const extra=raw(bosses);
    if(extra.kind!==waves.kind||extra.stepMs!==waves.stepMs||extra.samples.some(s=>s.wave%5))throw Error('Invalid boss retest');
    waves.samples=waves.samples.filter(s=>s.wave%5).concat(extra.samples);
  }
  const data=project(lines(before),lines(after),waves,lines(journeys),values.volley&&raw(values.volley));
  const out=path.resolve(__dirname,'../public/lab/gear-check.json');
  fs.writeFileSync(out+'.tmp',JSON.stringify(data)+'\n');
  fs.renameSync(out+'.tmp',out);
}
module.exports={project};
