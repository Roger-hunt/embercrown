'use strict';
// Only injected in an isolated browser. Drive the game's actual combat loop at
// 20 Hz. No console commands, time acceleration or state overrides in the game.
const policy = require('./autoplay-policy');
function instrument(html) {
  const start=html.indexOf('  const st = game.state;',html.indexOf('function frame(now)'));
  const end=html.indexOf("  } else if (st === 'mp')",start);
  const anchor='window.__arenaCtl = ctl;';
  if(start<0 || end<0 || !html.includes(anchor)) throw Error('Missing campaign frame hooks');
  // The map, HUD and floating text are presentation only. Preserve the
  // original dungeon build (including collisions) and the actual AI.
  const frame=html.slice(start,end).replace('    updateHUD();','');
  return html.replace('const ruins = window.MoonRuins(',`
    const makeStage=window.MoonStage;
    window.MoonStage=(...args)=>({...makeStage(...args),draw(){}});
    const roll=crypto.getRandomValues;
    crypto.getRandomValues=array=>array instanceof Uint8Array&&array.length===1?array.fill(0):roll.call(crypto,array);
    const ruins = window.MoonRuins(`).replace('\nbuildLoginStage();','\ncrypto.getRandomValues=roll;buildLoginStage();')
  .replace(anchor,`
    floatText=()=>{};
    poseHumanoid=()=>{};
    window.labStep = real => {
      flashesThisFrame=0;
      ${frame}
      }
    };
    window.labPolicy = ${policy.toString()};
    window.labBegin = (cls,mode,tier,gear,start,stream) => {
      clearWorld(); clearInputs(); selCls=cls;
      game.state='menu'; game.time=0; game.cycle=0;
      if (mode==='ruins') {
        $('btnRuins').click();
        $('ruinsStart').click();
      } else if(!gear){
        if(ruins.path(cls).highest<tier)throw Error('Arena still locked');
        if(tier===3&&stream!==ruins.stream(cls)){
          $('cycleButton').click();$('streamMode').click();$('cycle-3').click();
        }
        startGame(null,tier);
      } else startGame({wave:start,cycle:tier,stream,cls,gear,boons:[],res:RES[CLASSES[cls].res].start});
    };
    ${anchor}`);
}

function probe({cls,mode,tier,seed,profile,until,boon,start=1,branch,stream=false,forge=3}) {
  const a=__arena,g=a.game,ctl=__arenaCtl,keys=a.keys;
  const dungeon=mode==='ruins';
  const round=n=>Math.round(n*100)/100;
  const random=start=>()=>((start=(Math.imul(start,1664525)+1013904223)>>>0)/4294967296);
  const ids=random(profile==='natural'?seed^Math.imul(1+tier+(dungeon?4:0),0x9e3779b1):seed);
  // Keep ID generation separate from combat rolls. Only this isolated page
  // sees the replacement, and only while the synchronous probe runs.
  const rng=Math.random,cryptoRng=crypto.getRandomValues,originalRoll=RunGear.roll;
  // THREE uses the global RNG for UUIDs. Keep loot independent of asset cache hits.
  if(profile==='natural'){
    const loot=random(seed^Math.imul(tier+1,0x85ebca6b));
    RunGear.roll=(...args)=>{
      const previous=Math.random;
      Math.random=loot;
      try{return originalRoll(...args);}finally{Math.random=previous;}
    };
  }
  Math.random=random(seed);
  crypto.getRandomValues=array=>{for(let i=0;i<array.length;i++)array[i]=Math.floor(ids()*4294967296);return array;};
  try {
    const natural=profile==='natural';
    if(!natural)localStorage.clear();
    const rank=natural||profile==='empty'?0:profile==='high'?9:(dungeon?[5,7,8,9]:[0,6,7,8])[tier];
    const temper=profile==='high'?5:rank?tier:0;
    const gear=RunGear.create(cls);
    if(profile==='bossLoot'){
      // Independent late waves: only prior guaranteed boss drops, with the same
      // family throughout one run. Each slot gets the observed +3 temper level.
      if(tier!==3||dungeon||start<16)throw Error('Boss loot requires late endless waves');
      const runId=RunGear.newId();
      gear.temper={};
      for(let wave=5;wave<start;wave+=5){
        const item=RunGear.roll(cls,wave,100,{boss:true},gear,3,runId);
        gear.worn[item.slot]=item;
        gear.temper[item.slot]=forge;
      }
    }else if(rank){
      gear.temper={};
      for(const slot of RunGear.slots(cls)){
        gear.worn[slot]={slot,rank,style:'frost',armorType:gear.armorType,id:RunGear.newId(),prefix:'keen',special:'execution'};
        gear.temper[slot]=temper;
      }
    }
    if(!natural)localStorage.ec_gear_stash_v1=JSON.stringify({v:1,classes:{[cls]:gear},claims:{},imported:{},profiles:{[cls]:{journey:{legacyTier:tier,waves:[0,0,0],keys:[1,1,1,1],endless:{}}}}});
    if(branch){
      if(!natural){
        const stash=JSON.parse(localStorage.ec_gear_stash_v1);
        stash.profiles[cls].journey.waves=[15,15,15];
        localStorage.ec_gear_stash_v1=JSON.stringify(stash);
        localStorage.ec_ruins_collection_v1=JSON.stringify({records:[1,2,3].map(()=>({[cls]:1}))});
      }
      const earned=Talents.read(cls).earned;
      const ranks=[0,0],side=branch==='right'?1:0;
      if(branch!=='none'){
        while(ranks[side]<4&&Talents.spent(ranks)+Talents.costs[ranks[side]]<=earned)ranks[side]++;
        if(earned===9)ranks[1-side]=1;
      }
      GearStash.saveTalents(cls,ranks);
    }
    window.labSeed=seed;
    labBegin(cls,mode,tier,natural?null:gear,start,stream);
    const p=a.player,r=g.ruins;
    if(p.def.id!==cls || (dungeon?r?.difficulty:g.cycle)!==tier)throw Error('Unexpected stage');
    if(branch&&(!natural&&Talents.read(cls).earned!==9||p.talents.join()!==Talents.read(cls).ranks.join()))throw Error('Talent mismatch');
    if(!dungeon&&tier===3&&g.stream!==stream)throw Error('Spawn mode mismatch');
    const bot=labPolicy(true);
    const choices=[];
    const choose=index=>{
      choices.push(g.boonPicks[index].name);
      document.getElementById('boon-'+index).click();
    };
    if(!dungeon)choose(boon);
    if(natural)window.labEquip();
    const loadout=Object.values(p.gear.worn).map(item=>({
      slot:item.slot,rank:item.rank,style:item.style,affix:item.special||item.prefix,
      level:RunGear.level(p.gear,item.slot),set:RunGear.setId(item)
    }));
    const result={loadout,talents:p.talents,party:r?.party.map(n=>n.id),maxHp:p.maxHp,points:[],bosses:[],events:{}};
    const distance=n=>Math.hypot(p.x-n.x,p.z-n.z);
    const nearest=list=>list.slice().sort((x,y)=>distance(x)-distance(y))[0];
    function dungeonMove() {
      let goal;
      if(r.entry)goal={x:0,z:0};
      else if(r.song)goal=nearest(r.song.safe);
      else if(r.combat){
        goal=nearest(g.enemies.filter(e=>e.kind==='pin'||e.solo))||nearest(g.enemies);
        if(goal&&distance(goal)<(cls==='knight'?2.4:5))goal=null;
        const swing=g.enemies.find(e=>e.warn?.kind==='slash'&&distance(e)<e.warn.len+.2);
        if(swing)goal={x:swing.x+Math.sin(swing.warn.a+Math.PI/2)*4,z:swing.z+Math.cos(swing.warn.a+Math.PI/2)*4};
        if(r.pools.some(o=>distance(o)<o.r+.3))goal={x:0,z:-2};
        if(r.flower?.target===p)goal=r.flower.goal;
      }else if(r.blocked)goal={x:0,z:0};
      else goal=r.doors.find(d=>d.to!=='grove'&&(d.to!=='lesson'||!r.done.lesson));
      keys.KeyW=!!goal&&distance(goal)>.65;
      if(keys.KeyW)ctl.yaw=Math.atan2(goal.x-p.x,goal.z-p.z);
      keys.Digit2=keys.Digit3=!!r.combat&&!r.song&&!r.flower&&!p.dead;
    }
    const observed=new WeakSet();
    function event(obj,id) {
      if(!obj||observed.has(obj))return;
      observed.add(obj);result.events[id]=(result.events[id]||0)+1;
    }
    let elapsed=0,since=0,boss,fight,wave=start,lessonHits=0;
    // Capture gear before combat. The wave clear collects loot before the next equipment window.
    const snapshot=()=>natural&&!r?{
      entryHp:Math.ceil(p.hp),maxHp:p.maxHp,
      ranks:Object.fromEntries(Object.entries(p.gear.worn).map(([slot,item])=>[slot,item.rank])),
      gs:Object.values(p.gear.worn).reduce((sum,item)=>sum+RunGear.score(item),0),
      damage:window.curve.damage,active:window.curve.active,retreat:window.curve.retreat
    }:null;
    let entry=snapshot();
    const point=cleared=>{
      const row={wave,seconds:round(elapsed-since),hp:Math.ceil(p.hp),cleared};
      if(entry){
        Object.assign(row,entry);
        for(const key of ['damage','active','retreat'])row[key]=window.curve[key]-entry[key];
        if(p.dead)row.fatal=window.curve.fatal?.source;
      }
      result.points.push(row);
    };
    for(let tick=0; tick<(natural?72000:36000); tick++){
      if(g.state==='upgrade')choose(0);
      if(g.state==='ruinsChoice')document.getElementById('ruinsSkip').click();
      if(g.state!=='playing')throw Error('Unexpected state '+g.state);
      if(tick%2===0){if(r)dungeonMove();else bot();}
      const lesson=r?.song?.lesson, hits=r?.stats.songs;
      labStep(.05);
      if(lesson)lessonHits+=r.stats.songs-hits;
      elapsed=(tick+1)*.05;
      if(elapsed-since>180 && !r)break;
      if(!boss && g.boss && !g.boss.cine){
        boss=g.boss;
        fight={id:boss.kind||boss.type,location:r?r.room:wave,start:elapsed,enraged:false};
        result.bosses.push(fight);
      }
      if(boss){
        fight.enraged ||= boss.enraged;
        if(boss.special)event(boss.special,boss.special.id);
        if(boss.dead){fight.kill=round(elapsed-fight.start);boss=null;}
      }
      for(let step=0;step<2&&g.state==='ruinsQuest';step++)document.getElementById('questAction').click();
      if(r){
        if(!r.song?.lesson)event(r.song,'song');
        event(r.flower,'flower');
        for(const e of g.enemies)if(e.kind==='pin')event(e,'pin');
        if(g.state==='ruinsFilm'){result.stop='target';break;}
        if(g.state==='ruinsFailed'){result.stop='death';break;}
      } else {
        if(p.dead){result.stop='death';break;}
        if(g.phase==='cleared'||g.wave!==wave||g.state==='cycleClear'){
          point(true);
          if(wave===until){result.stop='target';break;}
          if(g.wave===wave){
            if(natural)window.labEquip();
            document.getElementById('btnSkipWait').click();
          }
          since=elapsed;wave=g.wave;entry=snapshot();
        }
      }
    }
    result.stop??='timeout';
    if(!r && result.stop!=='target')point(false);
    if(r) {
      result.points=r.stats.fights.map(f=>({room:f.room,seconds:round(f.seconds),cleared:true}));
      if(r.combat && result.stop!=='target')result.points.push({room:r.room,seconds:round(r.time-r.started),cleared:false});
      result.share=round(r.stats.player/Math.max(1,r.stats.player+r.stats.npc));
      result.rescues=r.stats.rescues;
      result.pinsBroken=r.stats.pins;
      result.songsAvoided=r.stats.songs-lessonHits;
    }
    for(const b of result.bosses)delete b.start;
    result.boons=choices;
    if(!r&&result.boons.length!==1)throw Error('Opening boon missing');
    return {...result,seconds:round(elapsed),hp:Math.ceil(p.hp),end:r?r.room:wave};
  }finally{
    RunGear.roll=originalRoll;Math.random=rng;crypto.getRandomValues=cryptoRng;
    g.state='paused';
  }
}
module.exports={instrument,probe};
