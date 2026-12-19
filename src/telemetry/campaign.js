'use strict';
// Only this projection is used by the public feed and the static snapshot.
const stages=['day','dusk','blood','endless','normal','heroic','epic','legendary'];
const classes=['knight','ranger','mage'];
const rooms=['gate','court','hall','west','east','grove','tower','stairs','well'];
const boons=['巨人之力','疾风之手','铁石之躯','迅捷之靴','嗜血獠牙','致命直觉','奥术沙漏','武艺精通','守护符文','生命泉水','轻羽披风'];
const events=['quake','slam','gaze','echo','cut','cross','pin','song','flower'];
const number=n=>Number.isFinite(n)?n:undefined;
const one=(v,allowed)=>allowed.includes(v)?v:undefined;
const list=(v,limit)=>Array.isArray(v)?v.slice(0,limit).filter(x=>x&&typeof x==='object'):[];
function loadout(item){
  return {
    slot:one(item.slot,['weapon','shield','armor','headwear','cape']),
    rank:number(item.rank),level:number(item.level),
    style:one(item.style,['base','frost','dawn','jade','goblin','deepOne','skeleton','cultist','lich','blackKnight']),
    set:one(item.set,['base','frost','dawn','jade','plate','leather','cloth']),
    affix:one(item.affix,['fierce','swift','keen','agile','warded','lucid','storm','vital','fortitude','arcane','execution','precision','stride'])
  };
}
function project(raw){
  if(raw?.schema!==1||!Array.isArray(raw.jobs)||!Number.isFinite(Date.parse(raw.updated)))return null;
  const jobs=[];
  for(const j of list(raw.jobs,500)){
    const i=stages.indexOf(j.stage);
    if(i<0||!classes.includes(j.cls)||!Number.isSafeInteger(j.seed)||!['empty','stage','high'].includes(j.profile))continue;
    const ruins=i>=4;
    const job={cls:j.cls,stage:j.stage,tier:i%4,mode:ruins?'ruins':'arena',profile:j.profile,seed:j.seed,
      until:ruins?null:number(j.until),boon:ruins?null:one(j.boon,[0,1,2])};
    jobs.push(job);
    const r=j.result;
    if(!r||!['target','death','timeout'].includes(r.stop))continue;
    const location=x=>ruins?one(x,rooms):number(x);
    job.result={
      stop:r.stop,end:location(r.end),hp:number(r.hp),maxHp:number(r.maxHp),seconds:number(r.seconds),
      share:number(r.share),rescues:number(r.rescues),pinsBroken:number(r.pinsBroken),songsAvoided:number(r.songsAvoided),
      loadout:list(r.loadout,5).map(loadout),
      party:Array.isArray(r.party)?r.party.slice(0,2).filter(v=>classes.includes(v)||v==='priest'):undefined,
      boons:Array.isArray(r.boons)?r.boons.slice(0,2).filter(v=>boons.includes(v)):[],
      events:Object.fromEntries(events.filter(k=>Number.isInteger(r.events?.[k])).map(k=>[k,r.events[k]])),
      points:list(r.points,999).map(p=>({wave:number(p.wave),room:one(p.room,rooms),seconds:number(p.seconds),hp:number(p.hp),cleared:p.cleared===true})),
      bosses:list(r.bosses,200).map(b=>({id:one(b.id,['ogre','lich','blackKnight','captain','singer','seraya']),
        location:location(b.location),kill:number(b.kill),enraged:b.enraged===true}))
    };
  }
  return {schema:1,updated:new Date(raw.updated).toISOString(),stepMs:number(raw.stepMs),
    policy:one(raw.policy,['p2-v1']),hash:typeof raw.hash==='string'&&/^[a-f0-9]{16}$/.test(raw.hash)?raw.hash:undefined,
    status:one(raw.status,['running','complete','interrupted']),current:number(raw.current),jobs};
}
// Attach a disjoint gear comparison only when the simulation and seed grid match.
function combine(base,extra){
  if(!base||!extra||!base.hash||base.hash!==extra.hash||base.stepMs!==extra.stepMs||base.policy!==extra.policy)return base;
  const key=j=>[j.cls,j.stage,j.seed,j.until,j.boon].join('/');
  const expected=new Set(base.jobs.map(key));
  const profiles=new Set(base.jobs.map(j=>j.profile));
  const seen=new Set();
  for(const j of extra.jobs){
    const id=j.profile+'/'+key(j);
    if(profiles.has(j.profile)||!expected.has(key(j))||seen.has(id))return base;
    seen.add(id);
  }
  if(!seen.size||seen.size!==new Set(extra.jobs.map(j=>j.profile)).size*expected.size)return base;
  const active=base.status==='complete'?extra:base;
  return {...base,status:active.status,updated:base.updated>extra.updated?base.updated:extra.updated,
    current:active.current===undefined?undefined:active.current+(active===base?0:base.jobs.length),
    jobs:base.jobs.concat(extra.jobs)};
}
module.exports={project,combine};
