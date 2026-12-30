'use strict';
// A display adapter only. Never call the solo quest, save or reward handlers.
window.MoonOnline=function(h,stage,makeModel){
  const {$,game,show,t}=h,{world,lines,voice}=window.MoonStory;
  const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
  const title=room=>t(...world.rooms[room]);
  let visit=0,lastCue=0,film=false,layout;
  function model(kind){
    const rig=makeModel(kind);
    if(['captain','singer','seraya'].includes(kind))rig.root.scale.setScalar(1.7);
    return rig;
  }
  function leave(){
    if(!visit)return;
    stage.leave();visit=lastCue=0;film=false;layout=null;game.onlineMoon=null;h.stopDialogue();
    show('ruinsHUD',false);show('moonSubtitle',false);
    $('hud').classList.remove('moon-party');$('hud').appendChild($('coopBoss'));
    for(const id of ['ruinsArea','ruinsGoal','ruinsCue','ruinsQuestTrack'])text(id,'');
  }
  function hint(m,net){
    const leader=net.coop.host===net.id;
    if(m.song)return t('站进亮起的月纹','Stand in a lit glyph')+' · '+m.song.left.toFixed(1);
    if(m.flower){
      const who=m.flower.target;
      return (who===net.id?t('葬花 · 跑出金线','Bloom · Run past the rim'):
        t('葬花 · 远离 ','Bloom · Avoid ')+net.names.get(who))+' · '+m.flower.left.toFixed(1);
    }
    if(m.drain)return t('击碎魂钉 · 汲取 ','Break pins · Drain ')+m.drain.left.toFixed(1);
    if(m.combat){
      if(m.actors.some(e=>net.ents.get(e.id)?.mob==='stalker'))return t('优先击杀索命影','Focus the Deathstalker');
      if(m.actors.some(e=>e.warn))return t('避开红色预警','Dodge the red markers');
      return t('击败守军','Defeat the defenders');
    }
    if(m.room==='grove'&&!m.done.grove)return t('依次站上亮碑 ','Stand by lit stones ')+m.puzzle+'/3';
    if(!leader)return t('跟随队长 · 全队同行','Follow your leader');
    if(m.entry)return t('队长越过金线开战','Cross the gold line');
    if(m.room==='hall'){
      if(!m.done.west||!m.done.east)return t('前往东西庭院','Visit both courts');
      return m.done.lesson?t('北上钟楼 · 南侧碑林可选','North to belfry · Optional grove south'):t('走入中央金圈试钟','Test the bell at center');
    }
    const dest=m.doors[0]?.to;
    return dest==='keeper'?t('靠近守旗人','Approach the keeper'):
      dest=== 'gate'?t('传送回城门交任务','Portal to keeper'):dest?t('前往','Go to ')+title(dest):'';
  }
  function sync(net,c){
    const m=c.world;
    if(!m||!net.me)return;
    const change=visit!==m.visit;
    if(change){
      net.motion.resetWalk();
      h.clearInputs(!!visit&&c.stage==='fight');
      visit=m.visit;layout=world.layout(m.room);h.stopDialogue();
      for(const e of net.ents.values())e.buf.splice(0,e.buf.length-1);
      Object.assign(net.lp,{x:net.sx,z:net.sz,dashT:0,dashKind:null,hold:0,aimT:0,air:false,y:0,vy:0});
      h.ctl.target=null;
      stage.build({...m,layout,difficulty:c.tier});
      $('hud').classList.add('moon-party');$('ruinsDetails').prepend($('coopBoss'));
      show('ruinsHUD',true);show('coopHUD',false);
    }
    if(c.stage==='film'&&!film){
      film=true;show('hud',false);show('moonSubtitle',true);
      stage.build({room:'gate',radius:14,stones:[],done:m.done},true);
    }
    if(m.cue&&m.cueId!==lastCue){
      lastCue=m.cueId;
      if(lines[m.cue]&&m.cue!=='broken')h.playDialogue(voice(m.cue==='lessonSong'?'song':m.cue));
    }
    const cue=m.cue&&lines[m.cue]?t(...lines[m.cue]):'';
    if(film){text('moonSubtitle',cue);show('moonSubtitle',c.stage==='film');return;}
    const enemies=[];
    for(const a of m.actors){
      const e=net.ents.get(a.id);if(!e)continue;
      e.phase=a.phase||1;e.open=a.open||0;e.immune=!!a.immune;e.stagger=a.stagger||0;
      e.warn=a.warn?{...a.warn,target:net.ents.get(a.warn.target)}:null;
      if(e.warn?.kind==='heal'&&!e.warn.target)e.warn=null;
      e.windK=e.warn?1-e.warn.left/e.warn.dur:0;
      e.pin=net.ents.get(a.pin);
      enemies.push(e);
    }
    const boss=enemies.find(e=>e.boss);
    const song=m.song&&{...m.song,safe:m.song.safe.map(i=>m.moons[i]),notes:Math.ceil(3*(1-m.song.left/m.song.dur))};
    const target=m.flower&&net.ents.get(m.flower.target);
    game.onlineMoon={...m,difficulty:c.tier,layout,boss,enemies,player:net.me,song,
      flower:target?{...m.flower,target}:null,stats:{songs:m.done.lesson?1:0},
      bones:m.bones.map(b=>({...b,pin:net.ents.get(b.pin)})).filter(b=>b.pin),
      party:[...net.ents.values()].filter(e=>e.ally&&!e.mine)};
    text('ruinsArea',title(m.room)+' · '+t(...world.tiers[c.tier].title));
    text('ruinsGoal',c.stage==='rest'?t('集结 ','Regroup ')+c.left:hint(m,net));
    text('ruinsCue',cue);
    const pieces=['east','west','tower'].filter(k=>m.done[k]).length;
    text('ruinsQuestTrack',m.quest==='clapper'?t('钟舌残片 ','Clapper shards ')+pieces+'/3':m.quest==='priest'?t('最后一班岗','The Last Watch'):'');
    show('coopBoss',!!boss);
    if(boss){
      const hp=Math.ceil(100*boss.hp/boss.maxHp);
      text('coopBossName',net.names.get(boss.id)+' · '+hp+'%');
      $('coopHp').style.width=hp+'%';
      text('coopWarn',boss.immune?t('转阶段','Transition'):boss.phase>1?t('阶段 ','Phase ')+boss.phase:'');
    }
  }
  function draw(net){
    if(!visit)return false;
    if(film){
      for(const e of net.ents.values()){e.root.visible=false;e.tag.hidden=true;}
      const m=net.coop.world;
      const elapsed=m.film??12.5;
      stage.ending(elapsed<8.5?4*elapsed/8.5:4+elapsed-8.5,!!m.done.grove);
      return true;
    }
    if(game.onlineMoon){game.onlineMoon.time=game.time;stage.draw(game.onlineMoon);}
    return false;
  }
  return {model,sync,draw,leave,queueGeometry:stage.queueGeometry};
};
