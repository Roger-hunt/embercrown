'use strict';
// All movement, doors, quest receipts, boss clocks and results are room-local.
// Only IDs and scalar snapshots cross the wire. Only server-normalized room presets affect combat.
const {world:W}=require('../../public/pve/ruins-story');
const {angle,dist,offset,threatened,tiers}=W;
const kit=require('./coop-build');
const bosses=['captain','singer','seraya'];
const team=r=>r.players.filter(p=>!p.mob);
const foes=r=>r.players.filter(p=>p.mob&&!p.dead);
const pins=r=>foes(r).filter(p=>p.mob==='pin');
const nearest=(p,list)=>list.reduce((q,t)=>!q||dist(p,t)<dist(p,q)?t:q,null);
const health=p=>p.hp/p.maxHp;
const origin={x:0,z:0};
// The solo practice glyph can be repeated. In a party it would pull everyone
// into another countdown when the leader crosses it on the way to the tower.
const doors=(w,layout=W.layout(w.room))=>W.exits({...w,layout}).filter(d=>d.to!=='lesson'||!w.done.lesson);
const point=p=>({x:p.x,z:p.z});
function createMoon({DT,CLS,makePlayer,respawn,updatePlayer,confine,separate,damage,updateZones,updateProj}){
  function say(r,id){
    r.moon.cue=id;r.moon.cueLeft=5;r.moon.cueId++;
  }
  function begin(r){
    const h=makePlayer(r,'泠纱','mage',null);
    h.healer=true;
    r.moon={done:{},quest:'offer',puzzle:0,retries:3,visit:0,cueId:0,difficulty:r.coop.tier};
    enter(r,'gate');
  }
  function enter(r,room,regroup=true){
    const w=r.moon,c=r.coop;
    const layout=W.layout(room),radius=layout.sites[room].radius;
    const hub=room==='hall'||room==='grove';
    Object.assign(w,{room,radius,line:radius-5,entry:!hub&&!w.done[room],combat:false,
      age:0,second:false,orbs:[],pools:[],song:null,flower:null,drain:null,bones:[],grace:0,heals:0,rescue:0,
      moons:['tower','hall','well'].includes(room)?[0,1,2].map(i=>offset(origin,i*2*Math.PI/3,7)):[],
      stones:room==='grove'?[{x:-6,z:0},{x:6,z:0},{x:0,z:-7}]:[],progress:0,blocked:false,cue:null});
    w.visit++;w.doors=doors(w,layout);
    // Opening and retry keep the countdown. Walking through a door hands
    // control straight back to the party on the new platform.
    c.stage=regroup?'rest':'fight';c.left=regroup?2:0;c.wave=c.cleared+1;
    r.players=team(r);r.rosterDirty=true;r.proj=[];r.zones=[];
    const columns=W.columns(room,radius);
    r.players.forEach((p,i)=>{
      respawn(r,p);
      Object.assign(p,{x:(i-1.5)*1.65,z:room==='gate'&&w.done.gate?-5:hub?4:radius-2.6,
        a:Math.PI,face:Math.PI,mx:0,mz:0,pend:0,prot:0,wallT:0,spinUltT:0,
        maxHp:p.maxHp||CLS[p.cls].hp,bound:radius,columns});
    });
    if(room==='gate'&&!w.done.gate||room==='hall'||room==='stairs')say(r,room);
  }
  function spawn(r,kind,x,z,pin){
    const [name,,,hp,speed,hit]=W.roster[kind],tier=tiers[r.coop.tier];
    const m=makePlayer(r,name,'knight',null),boss=bosses.includes(kind);
    // Use a separate group budget for private co-op.
    const maxHp=Math.round(hp*tier.hp*(boss?.42:.52));
    Object.assign(m,{mob:kind,boss,stationary:boss||kind==='pin',pin:pin?.id,x,z,age:0,
      maxHp,hp:maxHp,speed,hit:Math.round(hit*tier.damage),face:0,prot:0,ai:null,phase:1,
      columns:r.players[0].columns,bound:r.moon.radius,radius:boss?1:.56,threat:new Map(),
      cool:1,swipeAt:7,stagger:0,open:0,threshold:0,songAt:8,waveAt:2.5,pinAt:8,flowerAt:12,spikeAt:9});
    return m;
  }
  function reinforce(r,xs,kinds){
    for(const x of xs){
      const pin=spawn(r,'pin',x,-6);
      kinds.forEach((k,i)=>spawn(r,k,x-1+2*i,-4,pin));
    }
    const dur=xs.length===2?14:10;
    r.moon.drain={dur,left:dur,percent:25};say(r,xs.length===2?'twins':'pin');
  }
  function modify(r,t,by,v){
    if(!t.mob)return v;
    if(t.transition||t.mob==='stalker'&&by.bot)return 0;
    if(t.mob==='shield'&&t.open<=0&&Math.cos(angle(t,by)-t.face)>0)v*=.3;
    if(t.mob==='captain'&&pins(r).length)v*=.25;
    if(t.mob==='seraya'&&t.phase===2)v*=1-.4*pins(r).length;
    v=Math.max(1,Math.round(v*(t.stagger>0?1.25:1)));
    if(t.mob==='seraya'&&t.phase<3){
      const limit=Math.round(t.maxHp*(t.phase===1?.7:.35));
      if(t.hp-v<=limit){v=t.hp-limit;t.transition=1.5;t.warn=null;}
    }
    t.threat.set(by.id,(t.threat.get(by.id)||0)+v*(by.cls==='knight'?by.bot?10:1.5:1));
    return v;
  }
  function killed(r,t){
    const w=r.moon;
    if(t.mob==='pin'){
      w.bones=w.bones.filter(b=>b.pin!==t.id);
      if(!pins(r).length){
        w.drain=null;say(r,'broken');
        const boss=foes(r).find(m=>m.boss);
        if(boss&&(boss.mob==='captain'||boss.phase===2)){boss.stagger=boss.phase===2?5:4;boss.warn=null;}
      }
    }else if(t.pin&&pins(r).some(m=>m.id===t.pin)){
      w.bones.push({...point(t),kind:t.mob,pin:t.pin,left:4});
    }
  }
  function clean(r){
    r.proj=[];r.zones=[];
    Object.assign(r.moon,{orbs:[],bones:[],flower:null,song:null,drain:null,pools:[]});
  }
  function clear(r){
    const w=r.moon;
    if(['court','tower','well'].includes(w.room))kit.reward(r,w.room);
    clean(r);w.done[w.room]=true;w.combat=false;r.coop.cleared++;
    r.players=team(r);r.rosterDirty=true;
    for(const p of r.players){
      const {x,z,face}=p;
      respawn(r,p);Object.assign(p,{x,z,face,prot:0,wallT:0,spinUltT:0});
    }
    separate(r);
    w.doors=doors(w);
    if(['court','tower'].includes(w.room))say(r,w.room+'Clear');
  }
  function sing(r,dur,lesson=false){
    const w=r.moon;
    const lead=team(r).find(p=>p.id===r.coop.host&&!p.dead)||team(r).find(p=>!p.dead);
    if(!lead)return;
    const safe=[0,1,2].sort((i,j)=>dist(lead,w.moons[i])-dist(lead,w.moons[j])).slice(0,2);
    w.song={safe,left:dur,dur,lesson};w.pools=[];w.orbs=[];w.flower=null;
    for(const m of foes(r))m.warn=null;
    say(r,lesson?'lessonSong':'song');
  }
  function explore(r){
    const w=r.moon,host=team(r).find(p=>p.id===r.coop.host);
    if(!host||w.song)return;
    if(w.entry&&host.z<w.line){
      w.entry=false;w.combat=true;w.age=0;
      W.encounters(w.room,(...args)=>spawn(r,...args));
      if(['west','east','stairs'].includes(w.room))spawn(r,'stalker',w.room==='east'?-6:6,3);
      if(['court','tower','well'].includes(w.room))say(r,w.room);
      return;
    }
    if(w.room==='grove'&&!w.done.grove){
      w.progress=team(r).some(p=>!p.bot&&dist(p,w.stones[w.puzzle])<=1.95)?w.progress+DT:0;
      if(w.progress>=1){
        w.progress=0;
        if(++w.puzzle===3){w.done.grove=true;say(r,'iwen');}
      }
    }
    const d=w.doors.find(d=>dist(d,host)<1.65);
    if(!d){w.blocked=false;return;}
    if(w.blocked)return;
    if(d.to==='lesson'){w.blocked=true;sing(r,4,true);}
    else if(d.to==='keeper'){r.coop.stage='quest';w.blocked=true;}
    else enter(r,d.to,false);
  }
  function action(r,p,visit,stage){
    const w=r.moon,c=r.coop;
    if(!w||p.id!==c.host||visit!==w.visit||stage!==c.stage)return;
    if(stage==='retry'&&w.retries){
      w.retries--;enter(r,w.room);
    }else if(stage==='quest'){
      if(w.done.well){c.stage='film';c.left=12.5;say(r,'farewell');return;}
      w.quest=w.done.tower?'priest':'clapper';
      w.blocked=false;if(w.done.tower)say(r,'whole');
      w.doors=doors(w);c.stage='fight';
    }
  }
  function hazard(r,players){
    const w=r.moon,s=w.song,d=w.drain,f=w.flower;
    const hit=(p,pct)=>damage(r,p,Math.ceil(p.maxHp*pct),{mob:'hazard',id:0},{exact:true});
    w.orbs=w.orbs.filter(o=>{
      const t=players.find(n=>n.id===o.target),src=r.players.find(m=>m.id===o.source);
      if(!t||!src||(o.life-=DT)<=0)return false;
      if(dist(o,t)<.65){damage(r,t,o.hit,src);return false;}
      Object.assign(o,offset(o,angle(o,t),11*DT));return true;
    });
    if(s&&(s.left-=DT)<=0){
      let sheltered=false;
      for(const p of players){
        if(s.safe.some(i=>dist(p,w.moons[i])<=3)){if(!p.bot)sheltered=true;if(!s.lesson)p.handled=(p.handled||0)+1;}
        else hit(p,s.lesson?.1*health(p):.65+.05*w.difficulty);
      }
      w.song=null;w.grace=2;
      if(s.lesson){
        w.done.lesson=true;w.doors=doors(w);
      }else if(sheltered){
        const boss=foes(r).find(m=>m.boss);if(boss)boss.stagger=3;
      }
    }
    if(f){
      const p=players.find(p=>p.id===f.target);
      if(!p)w.flower=null;
      else if((f.left-=DT)<=0){
        if(dist(origin,p)<f.rim)players.forEach(n=>hit(n,.45));
        else p.handled=(p.handled||0)+1;
        w.pools.push({...point(p),kind:'flower',r:2.8,left:6,tick:1});w.flower=null;
      }
    }
    if(d&&!s&&w.grace<=0){
      d.left-=DT;
      if(f&&f.left<=2)d.left=Math.max(d.left,f.left+2);
      if(d.left<=0){players.forEach(n=>hit(n,d.percent/100));d.percent=Math.min(45,d.percent+10);d.left=d.dur=8;}
    }
    for(const o of w.pools){
      o.left-=DT;
      if((o.tick-=DT)>0)continue;
      o.tick+=1;
      for(const p of players)if(dist(o,p)<=o.r)hit(p,o.kind==='flower'?.18:.07);
    }
    w.pools=w.pools.filter(o=>o.left>0);
  }
  function warn(m,q,kind,dur,len=0,width=.6){
    const a=angle(m,q);m.face=a;
    m.warn={...point(q),kind,target:q.id,a,left:dur,dur,len,width,half:m.boss?Math.PI*5/18:.94,
      angles:kind==='spikes'?[a-.5,a,a+.5]:[a]};
  }
  function release(r,m,players){
    const w=m.warn;
    m.warn=null;m.cool=m.boss?1.15:2;
    r.ev.push({e:'atk',id:m.id,k:'strike'});
    if(w.kind==='echo'){
      r.moon.pools.push({...point(w),kind:'echo',r:2.6,left:4,tick:0});m.cool=5;
    }else if(w.kind==='heal'){
      const q=foes(r).find(p=>p.id===w.target);
      if(q)q.hp=Math.min(q.maxHp,q.hp+Math.round(q.maxHp*.2));
      m.cool=5;
    }else{
      for(const p of players)if(threatened(m,p,0,w))damage(r,p,m.hit,m);
      if(w.kind==='rush'){Object.assign(m,offset(m,w.a,w.len));confine(m);m.cool=4;}
      if(m.mob==='shield')m.open=2;
    }
  }
  function phase(r,m){
    if(m.transition===1.5){
      clean(r);r.players=r.players.filter(p=>!p.mob||p===m);r.rosterDirty=true;
    }
    if((m.transition-=DT)>0)return;
    m.transition=0;m.phase++;m.age=0;m.cool=2;m.stagger=0;
    if(m.phase===2)reinforce(r,[-6,6],['shield']);
    else{m.songAt=5;m.pinAt=12;m.flowerAt=18;say(r,'last');}
  }
  function bossSkills(r,m,q,players){
    const w=r.moon;
    if(m.mob==='captain'){
      if(m.age>=m.swipeAt&&dist(m,q)<=4.65){warn(m,q,'slash',1.2,5);m.swipeAt=m.age+7;}
      if(!pins(r).length&&health(m)<=[.7,.35][m.threshold])reinforce(r,[m.threshold++?6:-6],['shield','archer']);
      return;
    }
    if(m.mob==='singer'){
      if(!m.second&&health(m)<=.6){
        m.second=true;for(const x of [-6,6])spawn(r,'ghost',x,-4);
        m.songAt=Math.max(m.songAt,m.age+6);
      }
      if(m.age>=m.songAt){sing(r,4);m.songAt+=18;m.waveAt=m.age+9;}
      else if(m.age>=m.waveAt){warn(m,q,'wave',1.4,30,1.25);m.waveAt+=5;}
      return;
    }
    if(m.phase!==2&&m.age>=m.pinAt){
      if(!pins(r).length)reinforce(r,[-5],['guard','guard']);
      m.pinAt=m.phase===1?Infinity:m.pinAt+24;
    }
    if(m.phase===3&&m.age>=m.songAt){sing(r,3.5);m.songAt=m.songAt===5?24:m.songAt+24;return;}
    if(m.phase>=2&&m.age>=m.flowerAt){
      const options=players.filter(p=>p.id!==w.lastMarked);
      const t=options[Math.floor(Math.random()*options.length)]||players[0];
      w.lastMarked=t.id;
      w.flower={target:t.id,goal:offset(origin,angle(origin,t),w.radius-1.6),rim:w.radius-4,left:4,dur:4};
      m.flowerAt+=m.phase===2?12:24;
    }
    if(m.phase===1&&m.age>=m.spikeAt){warn(m,q,'spikes',1.3,28,.72);m.spikeAt+=9;}
  }
  function enemy(r,m,team){
    const w=r.moon;
    m.moving=false;
    if(m.transition){phase(r,m);return;}
    const players=team.filter(p=>!p.dead);
    if(!players.length||m.mob==='pin')return;
    for(const k of ['stun','freeze','slow','stunDR','stagger','cool','open'])m[k]=Math.max(0,m[k]-DT);
    if(!m.boss){
      m.x+=m.kx*DT;m.z+=m.kz*DT;m.kx*=.8;m.kz*=.8;confine(m);
      if(m.stun||m.freeze){m.warn=null;return;}
    }
    m.age+=DT;
    if(m.stagger||w.grace>0||w.song)return;
    if(m.warn){if((m.warn.left-=DT)<=0)release(r,m,players);return;}
    const score=p=>(m.threat.get(p.id)||0)+(p.cls==='knight'?80:0)-dist(m,p);
    const q=m.mob==='stalker'?nearest(m,players.filter(p=>!p.bot)):players.sort((a,b)=>score(b)-score(a))[0];
    if(!q)return;
    m.face=angle(m,q);
    if(m.boss)bossSkills(r,m,q,players);
    if(w.song||m.warn)return;
    const d=dist(m,q),ranged=['binder','archer','ghost','seraya','singer'].includes(m.mob);
    if(m.mob==='binder'&&!m.cool){
      const weak=foes(r).find(o=>o!==m&&!o.boss&&o.mob!=='pin'&&health(o)<.8);
      if(weak){warn(m,weak,'heal',3);return;}
    }
    if(m.mob==='hunter'&&!m.cool){warn(m,q,'rush',1.2,Math.min(d+2,18),1.15);return;}
    if(d>(ranged?12:2.15)){
      Object.assign(m,offset(m,m.face,m.speed*DT*(m.slow?.55:1)));m.moving=true;confine(m);
    }else if(!m.cool){
      if(m.mob==='ghost')warn(m,q,'echo',1.5);
      else if(m.boss&&ranged){
        w.orbs.push({...point(m),target:q.id,source:m.id,hit:Math.round(m.hit*(m.mob==='singer'?.45:.7)),life:3.6});
        r.ev.push({e:'atk',id:m.id,k:'cast'});m.cool=2.6;
      }else if(ranged)warn(m,q,'arrow',1,24,.35);
      else warn(m,q,'slash',.7,3.1);
    }
  }
  function steer(p,q,stop){
    p.mx=p.mz=0;
    if(!q||dist(p,q)<=stop)return;
    const a=angle(p,q);p.mx=Math.sin(a);p.mz=Math.cos(a);
    // Slide past a column instead of running into its center indefinitely.
    for(const col of p.columns){
      const delta=angle(p,col)-a;
      if(dist(p,col)<2.6&&Math.cos(delta)>.45&&Math.abs(Math.sin(delta))*dist(p,col)<1.42){
        const side=a+(Math.sin(delta)>0?-1:1)*1.2;p.mx=Math.sin(side);p.mz=Math.cos(side);break;
      }
    }
  }
  function companion(r,p){
    const w=r.moon,all=team(r),live=all.filter(n=>!n.dead);
    const lead=live.find(n=>n.id===r.coop.host)||live.find(n=>!n.bot)||live[0];
    const melee=p.cls==='knight',enemies=foes(r);
    const q=nearest(p,pins(r))||nearest(p,enemies.filter(n=>n.mob!=='stalker'&&!n.transition));
    const pool=w.pools.find(o=>dist(o,p)<o.r+.7);
    const dodge=w.song?nearest(p,w.song.safe.map(i=>w.moons[i])):w.flower?.target===p.id?w.flower.goal:
      pool?offset(p,angle(pool,p),4):null;
    p.pend=0;
    if(dodge)steer(p,dodge,.55);
    else if(!q||p.healer)steer(p,lead,p.healer?5:3);
    else if(melee&&q.boss){
      const back=live.find(n=>n!==p&&n.cls!=='knight');
      steer(p,back?offset(q,angle(back,q),1.9):q,.55);
    }else steer(p,q,melee?1.8:8);
    if(p.healer){
      const weak=live.slice().sort((a,b)=>health(a)-health(b))[0];
      p.face=angle(p,weak);
      p.moving=!!(p.mx||p.mz);
      p.x+=p.mx*6*DT;p.z+=p.mz*6*DT;confine(p);
      if((w.heals-=DT)<=0&&health(weak)<.96){
        const amount=Math.min(weak.maxHp-weak.hp,Math.ceil(weak.maxHp*.22));
        weak.hp+=amount;p.healing=(p.healing||0)+amount;w.heals=[1.7,1.7,1.95,2.2][w.difficulty];
        r.ev.push({e:'heal',id:weak.id,v:amount,priest:p.id});
      }
      const down=all.find(n=>n.dead&&!n.bot)||all.find(n=>n.dead);
      w.rescue=Math.max(0,w.rescue-DT);
      if(down&&live.length>1&&!w.rescue){
        const {x,z}=down;respawn(r,down);
        Object.assign(down,{x,z,hp:Math.ceil(down.maxHp*.45),prot:1});
        w.rescue=24;p.saves=(p.saves||0)+1;
      }
      return;
    }
    if(!q){p.a=angle(p,lead);return;}
    p.a=angle(p,q);p.ax=q.x;p.az=q.z;p.ux=q.x;p.uz=q.z;
    if(dist(p,q)<(melee?3.5:16))p.pend=7|(!dodge&&q.boss?32:0);
  }
  function tick(r,finish){
    const c=r.coop,w=r.moon;
    if(c.stage!=='fight'){
      for(const p of team(r))p.pend=0;
      if(c.stage==='rest'&&(c.left-=DT)<=0)c.stage='fight';
      if(c.stage==='film'){
        c.left-=DT;
        if(c.left<=5.5&&w.cue==='farewell')say(r,w.done.grove?'named':'unnamed');
        if(c.left<=0)finish(r,'win');
      }
      return;
    }
    if(w.cueLeft>0&&(w.cueLeft-=DT)<=0)w.cue=null;
    w.grace=Math.max(0,w.grace-DT);
    const players=team(r);
    for(const p of players)if(!p.dead){
      if(p.bot)companion(r,p);
      if(!p.healer)updatePlayer(r,p);
    }
    updateProj(r);updateZones(r);
    if(!w.combat){
      separate(r);
      hazard(r,players);
      explore(r);return;
    }
    w.age+=DT;
    const boss=r.players.find(p=>p.boss);
    if(boss?.dead){clear(r);return;}
    for(const m of foes(r))if(r.players.includes(m))enemy(r,m,players);
    separate(r);hazard(r,players.filter(p=>!p.dead));
    const stranded=foes(r).some(m=>m.mob==='stalker')&&!players.some(p=>!p.dead&&(!p.bot||p.healer));
    if(stranded||!players.some(p=>!p.dead&&!p.healer)){
      if(!w.retries){finish(r,'wipe');return;}
      c.stage='retry';clean(r);return;
    }
    w.bones=w.bones.filter(b=>{
      if((b.left-=DT)>0)return true;
      const m=spawn(r,b.kind,b.x,b.z);m.hp=Math.ceil(m.hp/2);return false;
    });
    if(w.room==='stairs'&&!w.second){
      if(w.age<5)return;
      w.second=true;spawn(r,'hunter',4,-5);
    }
    if(foes(r).length||w.bones.length)return;
    if(w.room==='gate'&&!w.second){
      w.second=true;reinforce(r,[0],['guard','guard']);for(const x of [-5,5])spawn(r,'archer',x,-7);
    }else clear(r);
  }
  function snapshot(r){
    const w=r.moon;
    if(!w)return;
    const actors=foes(r).map(m=>({id:m.id,phase:m.phase>1?m.phase:undefined,immune:m.transition?true:undefined,
      stagger:m.stagger||undefined,pin:m.pin,warn:m.warn||undefined,open:m.open||undefined}));
    const {room,radius,done,visit,entry,line,combat,doors,quest,puzzle,retries,cue,cueId,stones,moons,pools,song,drain,flower,bones}=w;
    return {room,radius,done,visit,entry,line,combat,doors,quest,puzzle,retries,cue,cueId,stones,moons,
      pools,song,drain,flower,bones,actors,orbs:w.orbs,film:r.coop.stage==='film'?12.5-r.coop.left:undefined};
  }
  return {begin,tick,action,snapshot,modify,killed};
}
module.exports={createMoon};
