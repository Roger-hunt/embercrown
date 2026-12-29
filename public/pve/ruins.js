'use strict';
window.MoonRuins = function (h) {
  const {game:g,ctl,$,t,BOONS,CLASSES,scene,show,tone}=h;
  const {lines,journal,voice,voiceSeconds}=window.MoonStory;
  const line=id=>t(...lines[id]);
  const makeModel=window.MoonModels(h);
  const companion=id=>id==='priest'?makeModel(id):h.makeRig(id,false);
  const panel=$('ruinsPanel'),card=panel.firstElementChild;
  const COLLECTION='ec_ruins_collection_v1';
  const tiers=[
    {title:['普通','Normal'],hp:1,damage:1},
    {title:['英雄','Heroic'],hp:1.35,damage:1.25},
    {title:['史诗','Epic'],hp:1.75,damage:1.55},
    {title:['传说','Legendary'],hp:2.25,damage:1.85}
  ];
  const cycles=[['一周目','Cycle I'],['二周目','Cycle II'],['三周目','Cycle III'],['无尽竞技场','Endless']];
  const cycleName=i=>t(...cycles[i]);
  const tierName=i=>t(...tiers[i??0].title);
  const RETRIES=3;
  const keyName=i=>tierName(GearStash.keyTier(i))+t('钥匙',' key');
  const keyCount=(j,i)=>j.keys[GearStash.keyTier(i)];
  const keySource=i=>i===3?t('通关史诗副本获得传说钥匙','Clear Epic for a Legendary key'):
    t(cycleName(i)+'清完 15 波获得'+keyName(i),'Clear '+cycleName(i)+' · 15 waves for a '+keyName(i));
  const retryText=n=>t('剩余重试 '+n+' 次',n+' retries left');
  let difficulty=0;
  const selectedCycles={},streams={};
  const stream=cls=>!!streams[cls];
  const passed=(c,i,cls)=>Number.isFinite(c.records[i]?.[cls])&&c.records[i][cls]>0;
  // The party picker can preview a different class from the main menu.
  function path(cls=h.cls,c=collection(cls)){
    const j=GearStash.journey(cls);
    const completed=passed(c,2,cls)||passed(c,3,cls)?3:passed(c,1,cls)?2:passed(c,0,cls)?1:0;
    const highest=Math.max(completed,j.legacyCycle||0);
    const open=i=>i<=j.legacyTier||i<highest||(i===highest&&(i===3||j.waves[i]>=15));
    return {...j,highest,open,cycle:Math.min(selectedCycles[cls]??highest,highest)};
  }
  function objective(i,j,cls){
    if(i===3)return t('个人最佳 · ','Best · ')+(j.endless[cls]||0)+t(' 波',' waves');
    if(j.open(i))return (j.waves[i]===15?'15/15  ':'')+tierName(i)+t('副本钥匙',' dungeon key')+' ×'+keyCount(j,i);
    return j.waves[i]+'/15  →  '+tierName(i)+t('副本钥匙',' dungeon key');
  }
  function bestOpenTier(j){
    for(let i=tiers.length-1;i>=0;i--)if(j.open(i))return i;
    return -1;
  }
  function pendingDungeon(j){
    return j.highest<3&&j.waves[j.highest]>=15?j.highest:null;
  }
  function syncPath(){
    const j=path();
    $('cycleButton').textContent=cycleName(j.cycle)+'   ·   '+objective(j.cycle,j,h.cls)+'   ›';
    const resume=h.loadSoloState();
    $('btnStart').textContent=resume?t('新开局','New run'):j.cycle===3?t('无尽挑战','Endless'):t('开始闯关','Start run');
    const next=pendingDungeon(j),entry=$('btnRuins'),save=GearStash.checkpoint('ruins',h.cls);
    entry.innerHTML=h.icon('moon');
    add(entry,'span',next===null?t('PvE 副本','PvE Dungeon'):tierName(next)+t('副本',' Dungeon'));
    entry.dataset.detail=valid(save)?t('续关 · ','Resume · ')+name(save.room):t('眠月遗迹 · 三人小队','Moonfall · Party of three');

  }
  function chooseCycle(){
    const j=path();
    $('menu').inert=true;
    dialog(t('竞技场征途','Arena journey'),t('清完 15 波获得 1 把钥匙。开本消耗 1 把，整趟可重试 3 次。通关对应副本后开启下一程。','Clear 15 waves to earn a key. Each expedition costs one key and includes 3 retries. Clear its dungeon to advance.'));
    card.querySelector('small').textContent='◆  E M B E R C R O W N  ◆';
    const list=add(card,'div','');list.className='ruinsTiers';
    function close(){show('ruinsPanel',false);$('menu').inert=false;syncPath();$('cycleButton').focus();}
    cycles.forEach((_,i)=>{
      const btn=button('cycle-'+i,'',()=>{selectedCycles[h.cls]=i;close();},list);
      btn.classList.add('ruins-tier');btn.disabled=i>j.highest;btn.setAttribute('aria-pressed',i===j.cycle);
      add(btn,'b',cycleName(i));
      add(btn,'span',btn.disabled?t('通关','Beat ')+tierName(i-1)+t('副本',' Moonfall'):objective(i,j,h.cls));
      add(btn,'em',t(...[
        ['白昼 · 基础装备','Daylight · Starter gear'],['黄昏 · 紫色套装','Dusk · Epic sets'],
        ['血月 · 传说装备','Blood moon · Legendary gear'],['仅竞技场 · 挑战个人纪录','Arena only · Set a record']
      ][i]));
    });
    if(j.highest===3){
      const toggle=button('streamMode','',()=>{streams[h.cls]=!stream(h.cls);refresh();});
      function refresh(){
        toggle.setAttribute('aria-pressed',stream(h.cls));
        toggle.textContent=t('无尽新开局 · 第 16 波起持续增援（实验）','New Endless run · Continuous packs from W16 (test)')+(stream(h.cls)?t(' · 开',' · On'):t(' · 关',' · Off'));
      }
      refresh();
    }
    button('ruinsBack',t('返回','Back'),close);
    $('cycle-'+j.cycle).focus();
  }
  $('cycleButton').onclick=chooseCycle;
  function waveNotice(wave){
    if(g.cycle===3||g.cycle==null)return '';
    return wave===10?t('再清 5 波获得','5 more waves for the ')+tierName(g.cycle)+t('副本钥匙',' dungeon key'):'';
  }
  const rooms={gate:['落叶城门','Fallen Gate'],court:['白枝庭院','Whitebough Court'],hall:['沉星回廊','Starfall Hall'],
    west:['西庭','West Court'],east:['东庭','East Court'],grove:['无名碑林','Nameless Grove'],tower:['无声钟楼','Silent Belfry'],
    stairs:['树心阶梯','Heartwood Steps'],well:['倒悬月井','Inverted Moonwell']};
  const next={gate:'court',court:'hall',east:'hall',west:'hall',tower:'stairs',stairs:'well'};
  const jobs={knight:['洛铎 · 守卫','Lodor · Guard'],ranger:['弥叶 · 游侠','Miya · Ranger'],
    mage:['星澜 · 法师','Stella · Mage'],priest:['泠纱 · 医者','Lingsha · Healer']};
  // Roll once for the preview. Class changes and wardrobe toggles must not reroll it.
  const rollPartner=()=>crypto.getRandomValues(new Uint8Array(1))[0]&1?'mage':'ranger';
  let partner=rollPartner();
  const team=(cls,damageDealer)=>[cls==='knight'&&damageDealer==='mage'?'mage':cls==='knight'?'ranger':'knight','priest'];
  const name=id=>t(...rooms[id]),label=cls=>h.clsText(CLASSES[cls]).tag;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  // Fixed world positions. Rotate the scenery into each encounter's local
  // coordinates so combat, spawn points and the gold entry line stay aligned.
  const platforms={
    gate:{x:-58,z:58,y:0},court:{x:-29,z:29,y:1,from:'gate',radius:13},
    hall:{x:0,z:0,y:2,from:'court'},west:{x:-41,z:0,y:3,from:'hall'},
    east:{x:41,z:0,y:3,from:'hall'},grove:{x:0,z:41,y:1,from:'hall'},
    tower:{x:0,z:-41,y:4,from:'hall'},stairs:{x:0,z:-82,y:5,from:'tower'},
    well:{x:0,z:-123,y:9,from:'stairs',radius:15}
  };
  function layout(room){
    const center=platforms[room];
    const yaw=room==='hall'?0:room==='gate'?angle(platforms.court,center):angle(center,platforms[center.from]);
    const sites={};
    for(const [id,o] of Object.entries(platforms)){
      const a=angle(center,o)-yaw,d=dist(center,o);
      sites[id]={id,a,d,x:d*Math.sin(a),z:d*Math.cos(a),y:o.y-center.y,radius:o.radius||14,from:o.from,
        linked:o.from===room||center.from===id};
    }
    return {yaw,sites,links:Object.values(sites).filter(o=>o.linked)};
  }
  const stage=window.MoonStage(h,companion,makeModel);
  const closest=(a,list)=>list.reduce((best,b)=>!best||dist(a,b)<dist(a,best)?b:best,null);
  const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
  const pins=()=>g.enemies.filter(e=>e.kind==='pin');
  const living=()=>[p,...r.party].filter(n=>!n.dead);
  let r,p,checkpoint,film,selection,dawn=false,storageWarning=false;
  function read(key){
    try{return JSON.parse(localStorage.getItem(key));}catch{return {broken:true};}
  }
  function collection(cls=h.cls){
    let c=read(COLLECTION);
    if(c?.v!==1||!c.best||typeof c.best!=='object')c={v:1,best:{}};
    if(!Array.isArray(c.records))c.records=[c.best];
    // Keep the most recent report at the v1 location, and retain the other
    // classes' replays when writing a new clear.
    const reports=c.reports||{};
    if(c.last&&Object.hasOwn(CLASSES,c.last.cls))reports[c.last.cls]=c.last;
    const last=reports[cls];c.last=last;
    delete reports[cls];c.reports=reports;
    if(last&&(last.cls!==cls||!last.stats||!Number.isFinite(last.time)||!validTier(last.difficulty)))delete c.last;
    return c;
  }
  function validTier(i){return i===undefined||Number.isInteger(i)&&i>=0&&i<tiers.length;}
  function migrate(){
    const db=GearStash.load();
    const active=h.loadSoloState(null)?.cls||GearStash.checkpoint('ruins')?.cls;
    const query=new URLSearchParams(location.search).get('class');
    const owner=Object.keys(db.profiles)[0]||active||read(COLLECTION)?.last?.cls||(standalone&&Object.hasOwn(CLASSES,query)?query:h.cls);
    // Only pre-journey saves used the global clear counter. Never turn it
    // into keys again after a player has spent them or switched classes.
    const oldBest=read('embercrown-best-cleared');
    const legacy=!Object.values(db.profiles).some(p=>p.journey);
    for(const cls of Object.keys(CLASSES)){
      const solo=h.loadSoloState(cls),old=GearStash.checkpoint('ruins',cls);
      GearStash.migrate('solo',solo);
      if(valid(old))GearStash.migrate('ruins',old);
      const c=collection(cls);
      if(legacy){
        let best=db.profiles[cls]?.best||0;
        if(cls===owner&&Number.isSafeInteger(oldBest))best=Math.max(best,oldBest);
        if(solo?.cleared&&Number.isSafeInteger(solo.wave))best=Math.max(best,solo.wave);
        if(best>0||valid(old)||(solo&&solo.cycle==null)||c.last||c.best[cls]){
          const tier=best>=30&&passed(c,2,cls)?3:best>=20&&passed(c,1,cls)?2:best>=10?1:0;
          GearStash.migrateJourney(cls,best,Math.max(tier,valid(old)?old.difficulty||0:0));
        }
      }
      if(c.last&&!c.last.reward)GearStash.finishRuins(c);
    }
    GearStash.migrateStyles(collection().records);
  }
  function valid(d){
    return d?.v===1&&(d.retries===undefined||Number.isInteger(d.retries)&&d.retries>=0&&d.retries<=RETRIES)&&validTier(d.difficulty)&&Object.hasOwn(CLASSES,d.cls)&&Object.hasOwn(rooms,d.room)&&d.done&&typeof d.done==='object'&&
      Number.isFinite(d.time)&&Number.isInteger(d.seed)&&Number.isInteger(d.puzzle)&&d.puzzle>=0&&d.puzzle<=3&&Array.isArray(d.boons)&&d.boons.length<=2&&d.boons.every(i=>Number.isInteger(i)&&BOONS[i]&&!BOONS[i].instant)&&
      (!d.pending||Array.isArray(d.pending)&&d.pending.length===3&&d.pending.every(i=>Number.isInteger(i)&&BOONS[i]))&&
      Array.isArray(d.party)&&d.party.length===2&&d.party.every(n=>Number.isFinite(n?.hp))&&d.stats&&Array.isArray(d.stats.fights)&&
      Number.isFinite(d.hp)&&d.hp>0&&Number.isFinite(d.res)&&d.cds&&d.cdMax&&['atk','q','e','u','dodge'].every(k=>Number.isFinite(d.cds[k])&&Number.isFinite(d.cdMax[k]))&&d.gear&&Array.isArray(d.gear.bag);
  }
  // The retry snapshot contains only serializable pre-fight state.
  function save(firstEntry=false){
    if(!r||r.combat||r.finished||r.song||!p||p.dead)return;
    const {cls,seed,room,done,time,stats,pending,dawn,puzzle}=r;
    const {hp,res,cds,cdMax,gear,calm}=p;
    const data={v:1,quest:r.quest,clearTime:r.clearTime,runId:r.runId,difficulty:r.difficulty,retries:r.retries,cls,seed,room,done,time,stats,pending,dawn,puzzle,hp,res,cds,cdMax,gear,calm,
      boons:p.boons.flatMap(b=>Array(b.count).fill(BOONS.indexOf(b.boon))),
      partner:r.party[0].id,party:r.party.map(({hp,res,healCD,wardCD,tauntCD,lightCD,ultCD})=>({hp,res,healCD,wardCD,tauntCD,lightCD,ultCD}))};
    checkpoint=JSON.stringify(data);
    try{
      if(firstEntry)return GearStash.beginRuins(data);
      const payout=GearStash.save('ruins',data,r.rewards);r.rewards=null;return payout;
    }
    catch{storageWarning=true;h.showErr(t('无法写入本地存档','Local save unavailable'));return false;}
  }
  function add(parent,tag,text){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;}
  function dialog(title,desc){
    card.replaceChildren();show('ruinsPanel',true);panel.classList.remove('film','roster','report','journal','quest');card.scrollTop=0;
    add(card,'small','☽   ·   P V E   /   '+t('眠月遗迹','MOONFALL RUINS')).className='ruins-eyebrow';
    add(card,'h2',title).id='ruinsTitle';$('ruinsTitle').classList.add('ruins-title');
    add(card,'p',desc).className='ruins-intro';
  }
  function button(id,title,click,parent=card,primary=false){
    const el=add(parent,'button',title);el.id=id;el.className=primary?'go mint primary':'go alt';el.onclick=click;
    if(primary)el.focus({preventScroll:true});return el;
  }
  function back(){if(standalone){location.href='index.html';return;}if(r)leave();else{film=null;stage.leave();}h.restoreMenu();show('ruinsPanel',false);show('menu',true);$('menu').inert=false;$('btnRuins').focus();}
  function chooseTier(){
    const c=collection(selection),j=path(selection,c);
    dialog(t('选择难度','Difficulty'),cycleName(j.highest)+'  /  '+label(selection));
    const list=add(card,'div','');list.className='ruinsTiers';
    tiers.forEach(({hp,damage},i)=>{
      const btn=button('ruinsTier'+i,'',()=>{difficulty=i;lobby();$('ruinsDifficulty').focus();},list);
      btn.classList.add('ruins-tier');
      btn.disabled=!j.open(i);btn.setAttribute('aria-pressed',difficulty===i);
      add(btn,'b',tierName(i));
      const best=c.records[i]?.[selection];
      const status=btn.disabled?t('未解锁','Locked'):best?t('最快 ','Best ')+clock(best):t('已解锁','Open');
      add(btn,'span',status);
      const goal=keySource(i);
      add(btn,'em',btn.disabled?goal:keyName(i)+' ×'+keyCount(j,i));
      if(i===2)add(btn,'em',t('通关 · 传说钥匙 ×1','Clear · Legendary key ×1'));
      if(i===3)add(btn,'em',best?t('✓ 蚀月守誓已收藏','✓ Eclipse Oath collected'):t('职业首通 · 蚀月守誓全套幻化','First class clear · Eclipse Oath outfit')).className='eclipse-reward';
      if(i)add(btn,'em',t('敌人生命 ','Enemy HP ')+Math.round(hp*100)+'%  ·  '+t('攻击 ','Attack ')+Math.round(damage*100)+'%  ·  '+t('基础掉落 +','Base loot +')+i);
    });
    button('ruinsBack',t('返回选队','Party selection'),lobby);
    $('ruinsTier'+difficulty).focus();
  }
  function openJournal(){
    dialog(t('遗迹手册','Field journal'),'');
    panel.classList.add('journal');
    const title=$('ruinsTitle'),lore=card.querySelector('.ruins-intro');
    const nav=add(card,'nav','');nav.setAttribute('aria-label',t('手册章节','Chapters'));
    card.insertBefore(nav,title);
    const epithet=add(card,'div','');epithet.className='journal-epithet';card.insertBefore(epithet,lore);
    const clues=add(card,'dl','');
    const tabs=new Map();
    function page(id){
      const entry=journal[id];
      for(const [key,tab] of tabs)tab.setAttribute('aria-pressed',key===id);
      title.textContent=t(...entry.title);epithet.textContent=t(...entry.epithet);
      lore.textContent=t(...entry.lore);clues.replaceChildren();
      for(const [name,desc] of entry.clues){
        add(clues,'dt',t(...name));add(clues,'dd',t(...desc));
      }
      stage.portraitBoss(id==='gate'?null:id);
      card.scrollTop=0;
    }
    for(const [id,zh,en] of [['gate','王城','City'],['captain','卫队长','Captain'],['singer','咏者','Cantor'],['seraya','瑟芮娅','Seraya']]){
      tabs.set(id,button('journal-'+id,t(zh,en),()=>page(id),nav));
    }
    button('ruinsBack',t('返回选队','Back to party'),()=>{lobby();$('ruinsJournal').focus();});
    page('gate');tabs.get('gate').focus({preventScroll:true});
  }
  function lobby(){
    const old=GearStash.checkpoint('ruins',selection),c=collection(selection),resume=valid(old)&&old.seed!==c.last?.seed;
    warm('gate');
    if(resume){
      if(old.room==='well'||old.room==='stairs')warmWell();
      if(old.pending)warm(old.room==='court'?'courtClear':'towerClear');
      else if(old.room==='hall')warm('hall');
      else if(intros.includes(old.room))warm(old.room);
    }
    if(c.last)warm('farewell',c.last.named?'named':'unnamed');
    $('menu').inert=true;show('menu',false);
    dialog(t('眠月遗迹','Moonfall Ruins'),line('intro'));
    const squad=team(selection,partner);
    panel.classList.add('roster');
    const top=card.querySelector('.ruins-eyebrow');
    button('ruinsJournal',t('遗迹手册','Field journal'),openJournal,top);
    const row=add(card,'div','');row.className='ruinsClasses';
    for(const cls of Object.keys(CLASSES)){
      const btn=button('ruins-'+cls,label(cls),()=>{selectParty(cls);lobby();$('ruins-'+cls).focus();},row);
      btn.classList.add('hero-row','ruins-class');
      btn.insertAdjacentHTML('afterbegin',h.savedPortrait(cls));
      if(valid(GearStash.checkpoint('ruins',cls))){
        btn.classList.add('has-save');btn.title=t('有副本进度','Saved dungeon');
      }
      btn.setAttribute('aria-pressed',selection===cls);
    }
    const roster=add(card,'p','');roster.className='ruins-team';
    for(const id of squad){
      const member=add(roster,'span','');
      allyPortrait(member,id);
      member.append(t(...jobs[id]));
    }
    add(card,'p',selection==='knight'?
      t('你负责拉怪。破釜沉舟同时嘲讽 7 米内的敌人。','You are the tank. Last Stand also taunts enemies within 7 m.'):
      t('等洛铎拉稳首领，和泠纱站在首领背后，避开攻击。','Let Lodor turn the boss away. Stand with Lingsha behind it to avoid attacks.')).className='ruins-tactics';
    const j=path(selection,c);
    const picker=button('ruinsDifficulty',t('难度 · ','Difficulty · ')+tierName(difficulty)+'  ›',chooseTier);
    picker.classList.add('ruins-difficulty');
    const count=keyCount(j,difficulty),unlocked=j.open(difficulty);
    const need=keySource(difficulty);
    add(picker,'span',unlocked&&count?keyName(difficulty)+' ×'+count+t(' · 可重试 3 次',' · 3 retries'):need);
    if(difficulty===3)add(picker,'span',c.records[3]?.[selection]?t('✓ 蚀月守誓','✓ Eclipse Oath'):t('首通 · 蚀月守誓','First clear · Eclipse Oath')).className='eclipse-reward';
    if(resume)button('ruinsContinue',t('继续 · ','Continue · ')+name(old.room)+' · '+tierName(old.difficulty)+' · '+retryText(old.retries??RETRIES),()=>start(old),card,true).classList.add('ruins-continue');
    else if(old&&!valid(old))add(card,'p',t('副本进度损坏，请重新开始。','Damaged checkpoint. Start a new expedition.'));
    const launch=button('ruinsStart',!unlocked?t('尚未解锁 · 查看条件','Locked · Requirements'):
      count?t('开始新副本 · 消耗 1 把','Start · Spend 1 ')+keyName(difficulty):t('缺少钥匙 · 查看难度','No key · View tiers'),()=>{
      if(!unlocked||!count)return chooseTier();
      if(!resume)return start();
      dialog(t('覆盖副本进度？','Replace checkpoint?'),label(old.cls)+' · '+name(old.room)+t('。旧钥匙不退还，开新副本将再消耗 1 把'+keyName(difficulty)+'。','. The old key is spent. Starting over costs 1 '+keyName(difficulty)+'.'));
      button('ruinsBack',t('保留进度','Keep checkpoint'),lobby,card,true);
      button('ruinsReplace',t('覆盖并开始','Replace and start'),()=>start());
    },card,!resume);launch.classList.add('ruins-start');
    const tools=add(card,'footer','');
    button('ruinsBack',t('‹ 返回','‹ Back'),back,tools).classList.add('ruins-back');
    if(c.last){
      const look=button('ruinsDawn',t('初晓外观','Dawn look'),()=>{dawn=!dawn;lobby();$('ruinsDawn').focus();},tools);
      look.setAttribute('aria-pressed',dawn);
      button('ruinsReplay',t('回看结局','Replay'),()=>playFilm(c.last,true),tools);
    }
    // The expedition controls must remain usable even if a preview asset fails.
    try{
      stage.preview([selection,...squad],dawn,resume?old.difficulty:difficulty);
    }catch(error){
      console.warn('Moonfall party preview unavailable',error);
      stage.leave();
      card.querySelector('.ruins-intro').setAttribute('role','alert');
      card.querySelector('.ruins-intro').textContent=t('队伍预览暂不可用，仍可选择职业并开始副本。','Party preview unavailable. Select your class to start the dungeon.');
    }
  }
  const standalone=document.documentElement.classList.contains('pve');
  function selectParty(cls,preferred){
    selection=cls;dawn=false;
    const j=path(cls);
    difficulty=preferred??pendingDungeon(j)??Math.max(0,bestOpenTier(j));
  }
  function openLobby(preferred){
    selectParty(h.cls,preferred);h.openDungeon();lobby();
  }
  $('btnRuins').onclick=()=>openLobby();
  function ready(){
    if(!standalone||!h.ready||g.state!=='login')return;
    document.title=t('眠月遗迹 · 烬冠竞技场','Moonfall Ruins · Embercrown');
    const cls=new URLSearchParams(location.search).get('class');
    selectParty(Object.hasOwn(CLASSES,cls)?cls:GearStash.checkpoint('ruins')?.cls||h.cls);
    h.openDungeon();lobby();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&r&&g.state==='playing')h.togglePause();});
  function start(data){
    h.enter();$('menu').inert=false;
    if(!data){
      const j=path(selection);
      if(!j.open(difficulty)||!keyCount(j,difficulty))return lobby();
    }
    const run=data||{cls:selection,dawn,difficulty,runId:RunGear.newId(),seed:crypto.getRandomValues(new Uint32Array(1))[0],room:'gate',time:0,boons:[],done:{},puzzle:0,
      stats:{player:0,npc:0,songs:0,pins:0,rescues:0,fights:[]}};
    run.difficulty??=0;
    // Checkpoints predating the keeper have already left the gate.
    if(!['offer','clapper','restored','priest'].includes(run.quest))
      run.quest=run.room==='gate'?'offer':'clapper';
    run.retries??=RETRIES;
    const savedParty=run.party;
    h.mount(run);r=run;p=h.player;r.collide=collide;r.taunt=taunt;
    if(data)Object.assign(p,{hp:Math.min(p.maxHp,data.hp),res:data.res,calm:data.calm,cds:data.cds,cdMax:data.cdMax});
    r.party=team(r.cls,data?data.partner:partner).map((id,i)=>{
      const rig=companion(id),maxHp=id==='knight'?325:170;
      const resource=CLASSES[id]?.res||'mana',saved=savedParty?.[i];
      const res=Number.isFinite(saved?.res)?Math.min(100,Math.max(0,saved.res)):h.RES[resource].start;
      scene.add(rig.root);
      return {maxHp,hp:maxHp,ultCD:0,healCD:0,wardCD:0,tauntCD:0,lightCD:0,inv:0,cd:0,...saved,resource,res,
        id,rig,root:rig.root,r:.44,style:id==='priest'?'cast':CLASSES[id].style,seed:i,atkDur:.32,walk:0,atkT:0,windK:0};
    });
    $('ruinsDetails').prepend($('bossBar'));
    $('ruinsParty').replaceChildren();show('ruinsParty',true);
    for(const n of r.party)n.frame=partyFrame(n);
    if(!enter(run.room,!data)){
      g.state='ruinsFailed';h.clearInputs();h.stopDialogue();h.clearSpeech();
      dialog(t('未能开始副本','Could not start'),t('请检查钥匙和存储空间，返回后优先选择「继续副本」。','Check your keys and storage. Use Continue if a checkpoint was saved.'));
      button('ruinsBack',t('返回主菜单','Main menu'),h.toMenu,card,true);
      return;
    }
    if(run.pending)h.openUpgrade(run.pending);
    if(!data){h.noise(1.9,.11,600,1,'bandpass',200,.4);tone(340,.19,'triangle',.09);}
  }
  function leave(){
    h.stopDialogue();h.clearSpeech();
    for(const n of r.party)scene.remove(n.root);
    $('hud').querySelector('.hud-mid').before($('bossBar'));
    stage.leave();show('ruinsHUD',false);show('ruinsParty',false);show('ruinsPanel',false);$('menu').inert=false;
    g.ruins=r=p=film=null;
  }
  // Stable script IDs select the English recording independently of subtitle language.
  const intros=['gate','court','tower','stairs','well'];
  function warm(...ids){
    for(const id of ids)h.prepareVoice(voice(id));
  }
  function warmWell(){
    warm('well','twins','last');
    // Resolve the Chinese font subsets before the first speech bubble is painted.
    h.prepareSpeech(['well','twins','last'].map(line).join(' ')+t(...journal.seraya.title)+t(...journal.seraya.epithet));
  }
  function cue(text){
    if(r.recent[text]>r.time)return;
    r.recent[text]=r.time+5;r.message=text;r.until=r.time+4;
  }
  // Bind to actors by script ID, independently of the displayed language.
  const bossLines={court:'captain',rise:'captain',well:'seraya',twins:'seraya'};
  function speak(id,voiceId=id){
    if(r.recent[id]>r.time)return;
    r.recent[id]=r.time+5;
    const kind=bossLines[id];
    const speaker=kind?g.enemies.find(e=>e.kind===kind):r.party.find(n=>n.id==='priest');
    const match=line(id).match(/^([^：:]+?)\s*[：:]\s*([\s\S]*)$/);
    const [name,quote]=match?[match[1],match[2]]:['',line(id)];
    h.characterYell(speaker,name,quote,voice(voiceId),!kind,Math.max(4.8,voiceSeconds[voiceId]||0));
  }
  const fragments=['west','east','tower'];
  const fragmentCount=()=>fragments.filter(id=>r.done[id]).length;
  const fragmentText=()=>t('钟舌残片 ','Clapper fragments ')+fragmentCount()+' / 3';
  function keeperQuest(){
    r.blocked=true;
    g.state='ruinsQuest';h.toggleChar(false);h.clearInputs();h.stopDialogue();h.clearSpeech();
    const first=r.quest==='offer'||r.quest==='clapper',turnIn=r.quest==='clapper'||r.quest==='priest';
    const amount=GearStash.clapperReward(r.difficulty);
    const title=first?t('破碎的钟舌','The Broken Clapper'):t('最后一班岗','The Last Watch');
    const text=first?turnIn?
      t('三片都在。你听，断口合上的声音……我已经忘了，钟声原来这样清亮。','All three. Listen as the edges meet… I had forgotten how clear the bell could sound.'):
      t('我奉命守到晨钟响起。可钟舌碎了，两片落在东西两庭，最后一片还挂在无声咏者胸前。替我把它们带回来，好吗？','My orders were to stand watch until the Dawn Bell rang. Its clapper shattered. A piece fell in each court. The Silent Cantor wears the last over his heart. Will you bring them back?'):
      turnIn?t('晨钟响了。我的手终于能松开这根绳了。披上这件披风吧，替我去看看城外的天亮。','The bell has rung. At last I can let go of this rope. Take my cape and see the sunrise beyond these walls for me.'):
      t('钟舌已经修好，大祭司瑟芮娅却仍在月井召回死者。沿树心阶梯上去，终止她的仪式。回来时，我会亲手降下这面旗。','The bell is mended, but High Priestess Seraya still calls back the dead. Ascend the Heartwood Steps and end her ritual. When you return, I will lower this flag.');
    dialog(title,text);panel.classList.add('quest');
    const head=card.querySelector('small');
    head.textContent=(r.done.grove?t('守旗人 · 伊温','Iwen, the Bannerman'):t('守旗人','The Bannerman'))+'   /   '+(first?'I':'II');
    const seal=add(head,'i',turnIn?'?':'!');
    seal.setAttribute('aria-hidden','true');
    const paper=add(card,'div','');paper.className='quest-paper';
    paper.append($('ruinsTitle'),card.querySelector('p'));
    const objectives=add(paper,'div','');objectives.className='quest-objectives';
    add(objectives,'b',t('任务目标','Objectives'));
    add(objectives,'strong',first?fragmentText():t('击败大祭司瑟芮娅 ','Defeat High Priestess Seraya ')+(r.done.well?'1':'0')+' / 1');
    if(first)for(const id of fragments)
      add(objectives,'span',(r.done[id]?'✓ ':'◇ ')+(id==='tower'?t(...journal.singer.title):name(id)));
    const loot=add(paper,'div','');loot.className='quest-loot';
    add(loot,'b',t('任务奖励','Rewards'));
    function prize(ico,label){
      const row=add(loot,'span',label),badge=document.createElement('i');
      badge.innerHTML=h.icon(ico);row.prepend(badge);
    }
    if(first)prize('fire',t('余烬碎片 ×','Embers ×')+amount);
    else{
      const cape=GearStash.dawnReward(r.cls,r.difficulty);
      add(loot,'span',RunGear.name(r.cls,cape,t)).prepend(h.gearIcon(r.cls,cape.slot,cape));
      if(r.difficulty===2)prize('moon',t('传说副本钥匙 ×1','Legendary key ×1'));
    }
    const actions=add(card,'footer','');
    function close(){
      show('ruinsPanel',false);g.state='playing';h.clearInputs();h.syncStickVis();
      hud();stage.draw(r);
    }
    button('questAction',turnIn?t('完成任务','Complete quest'):t('接受任务','Accept quest'),()=>{
      if(g.state!=='ruinsQuest')return;
      if(turnIn&&!first){if(r.done.well)win();return;}
      if(turnIn&&fragmentCount()!==3)return;
      const old=r.quest;
      r.quest=first?(turnIn?'restored':'clapper'):'priest';
      if(save()===false){r.quest=old;return;}
      doors();
      if(turnIn){
        tone(988,.5,'sine');keeperQuest();
        add(card.querySelector('small'),'span',t('余烬碎片 +','Embers +')+amount);
      }else if(r.done.well)keeperQuest();
      else{
        close();
        r.blocked=false; // The adjacent exit is a different interaction from the keeper.
        if(!first)speak('whole');
      }
    },actions,true);
    button('ruinsBack',t('稍后再说','Not now'),close,actions);
    h.refreshInputHints();
  }
  function doors(){
    const d=r.done,R=r.radius-2;r.doors=[];
    const door=to=>r.doors.push({to,...offset({x:0,z:0},r.layout.sites[to].a,R)});
    if(r.room==='gate'&&d.gate){
      if(r.quest==='offer'||r.quest==='restored'||d.well||r.quest==='clapper'&&d.tower)
        r.doors.push({to:'keeper',x:3.2,z:-R});
      else if(r.quest==='priest')r.doors.push({to:'stairs',x:0,z:-R});
      else door('court');
    }else if((r.room==='well'&&d.well)||(r.room==='tower'&&d.tower)){
      r.doors.push({to:'gate',x:0,z:-R+2});
    }else if(r.room==='hall'){
      if(!d.west)door('west');
      if(!d.east)door('east');
      if(!d.grove)door('grove');
      if(d.west&&d.east){r.doors.push({to:'lesson',x:0,z:-3});if(d.lesson)door('tower');}
    }else if(r.room==='grove')door('hall');
    else if(d[r.room]&&next[r.room])door(next[r.room]);
  }
  function enter(room,firstEntry=false){
    h.stopDialogue();h.clearSpeech();
    h.resetFight();h.clearInputs();
    for(const c of g.corpses)scene.remove(c.e.root);
    g.corpses.length=0;
    const previous=r.room,plan=layout(room),radius=plan.sites[room].radius;
    const hub=room==='hall'||room==='grove';
    Object.assign(r,{room,layout:plan,radius,line:radius-5,entry:!hub&&!r.done[room],combat:false,elapsed:0,recent:{},until:0,
      bones:[],pools:[],song:null,drain:null,flower:null,lastMarked:null,manual:null,focus:null,second:false,grace:0,down:0,reviving:null,rescued:false,progress:0,
      moons:['hall','tower','well'].includes(room)?[0,1,2].map(i=>({x:7*Math.sin(i*2*Math.PI/3),z:7*Math.cos(i*2*Math.PI/3)})):[],
      stones:room==='grove'?[{x:-6,z:0},{x:6,z:0},{x:0,z:-7}]:[]});
    doors();stage.build(r);
    const arrival=room==='hall'?(plan.links.find(o=>o.id===previous)||plan.sites.court).a:0;
    const spawn=offset({x:0,z:0},arrival,room==='hall'?8:room==='grove'?5:radius-2.7);
    if(room==='gate'&&r.done.gate)spawn.z=-5;
    const face=room==='hall'&&arrival===plan.sites.court.a?Math.PI:arrival+Math.PI;
    Object.assign(p,{...spawn,y:0,air:false,kx:0,kz:0,vy:0,face});
    p.root.position.set(p.x,0,p.z);h.position();r.autoPitch=ctl.pitch;
    r.party.forEach((n,i)=>{
      const pos=offset(offset(p,arrival,1),arrival+Math.PI/2,i?-1.7:1.7);
      Object.assign(n,{...pos,raised:false,ward:0,face:p.face,evade:null,spell:null,cast:null,windK:0,blockUntil:0});
      n.root.position.set(n.x,0,n.z);
    });
    // Warm the next cues while exploring, without loading the dungeon in arena matches.
    r.gateAdds=null;
    if(room==='gate'){
      if(r.done.tower&&!r.done.well)warm('whole');
      if(r.done.well)warm('farewell',r.done.grove?'named':'unnamed');
      warm('pin','court');
      if(!r.done.gate){
        r.gateAdds={pin:[],archer:[],guard:[]};
        h.prepareSpeech(line('pin'));
      }
    }
    if(room==='court')warm('rise','courtClear','hall');
    if(room==='hall')warm('iwen','song','tower');
    if(room==='tower')warm('towerClear','stairs');
    if(room==='stairs'||room==='well'){
      warmWell();
      if(room==='well')warm('farewell',r.done.grove?'named':'unnamed');
      // Keep the detached actors prepared on the stairs through the room change.
      if(!r.wellAdds||r.wellAdds.quality!==h.quality)r.wellAdds=wellStock();
    }else r.wellAdds=null;
    // Captain and Seraya first appear when the party crosses the gold line.
    if(!r.pending&&!r.done[room]&&intros.includes(room)&&!bossLines[room])speak(room);
    if(room==='hall'&&!r.done.lesson){
      const pieces=Number(!!r.done.west)+Number(!!r.done.east);
      if(pieces)cue(fragmentText());else speak('hall');
    }
    const saved=save(firstEntry);
    if(firstEntry&&!saved)return false;
    hud();stage.draw(r);return true;
  }
  function reward(id){
    const heroic=r.difficulty>=1,epic=r.difficulty>=2;
    const item={
      gate:['weapon',3,'frost'],court:['armor',heroic?6:5,'jade'],
      west:epic?['headwear',7,'dawn']:['headwear',3+r.seed%3,'skeleton'],
      east:['weapon',4+r.seed%2,'dawn'],grove:['cape',5,'jade'],tower:['weapon',7,heroic?'frost':'lich']
    }[id];
    if(!item)return;
    const [slot,rank,style]=item;
    const result=RunGear.receive(p.gear,{slot,rank:rank+r.difficulty,quality:RunGear.rollQuality(id==='court'||id==='tower',true),style:slot==='weapon'?RunGear.weaponDrop(r.cls,p.talents,style):style,special:'execution',source:'ruins:'+id},true);
    if(!result)return;
    r.rewards=[result.item];
    if(result.stored){h.syncBagBadge();tone(988,.6,'sine');}
    const label=result.stored?t('已收取 · ','Looted · '):t('重复分解 · 粉尘 +','Duplicate · Dust +')+GearStash.dustValue([result.item])+' · ';
    const message=label+RunGear.name(r.cls,result.item,t)+' · Lv '+result.item.rank+' · GS '+RunGear.score(result.item);
    cue(message);
    return message;
  }
  function upgrade(){
    const id=r.room==='court'?'courtClear':'towerClear';
    const guidance=r.room==='tower'?fragmentText()+t(' · 穿过传送门交还守旗人',' · Return to the bannerman through the portal'):line(id);
    $('upSub').textContent=guidance+(r.clearInfo||'');
    // A resumed checkpoint opens directly on the saved choices.
    if(r.clearInfo==null){
      if(r.room==='tower')warmWell();
      h.playDialogue(voice(id));
    }
    delete r.clearInfo;
  }
  function chosen(){r.pending=null;h.clearInputs();save();}
  function explore(dt){
    if(r.pending){
      if(r.time>=r.chooseAt||r.doors.some(d=>!r.blocked&&dist(p,d)<1.65)){
        r.until=0;h.openUpgrade(r.pending);
      }
      return;
    }
    if(r.song)return;
    if(r.entry&&p.z<r.line){
      save();r.entry=false;r.combat=true;r.started=r.time;r.before={...r.stats};
      encounter();return;
    }
    if(r.room==='grove'&&!r.done.grove){
      const i=r.stones.findIndex(s=>dist(p,s)<=1.95);
      if(i!==r.standing){r.standing=i;r.progress=0;}
      if(i>=0&&(r.progress+=dt)>=1){
        if(i===r.puzzle){
          tone(440+r.puzzle*110,.6,'sine');r.puzzle++;
          if(r.puzzle===3){
            r.done.grove=true;
            reward('grove');
            speak('iwen');
          }
          save();
        }else if(i>r.puzzle)cue(line('stones'));
      }
    }
    const door=r.doors.find(d=>dist(p,d)<1.65);
    if(!door){r.blocked=false;return;}
    if(r.blocked)return;
    if(door.to==='keeper'){keeperQuest();return;}
    if(door.to==='lesson'){r.blocked=true;sing(4,true);return;}
    if(door.to==='tower'&&!r.done.grove){
      g.state='ruinsChoice';h.clearInputs();r.blocked=true;
      dialog(t('尚有一块无名碑','A name remains lost'),line('skip'));
      function resume(){show('ruinsPanel',false);g.state='playing';h.clearInputs();}
      button('ruinsBack',t('返回回廊','Stay in the hall'),resume,card,true);
      button('ruinsSkip',t('进入钟楼','Enter belfry'),()=>{resume();enter('tower');});return;
    }
    r.blocked=false;enter(door.to);
  }
  // Display names, rig, health, speed, damage. Boss clocks never use the wave system.
  const roster={
    guard:['骷髅卫兵','Bone guard','skeleton',430,3.25,10],archer:['骷髅弓手','Bone archer','skeleton',345,3,10],
    shield:['骷髅盾卫','Bone bulwark','skeleton',580,2.75,16],binder:['亡灵缚魂师','Soul binder','cultist',710,3,8],
    ghost:['哀鸣幽魂','Wailing shade','cultist',520,3.6,11],hunter:['亡灵逐月者','Moon hunter','skeleton',950,4,17],
    stalker:['索命影','Deathstalker','skeleton',185,4.85,12],
    pin:['紫晶魂钉','Crystal soul pin','skeleton',405,0,0],captain:[...journal.captain.title,'skeleton',8200,3.45,15],
    singer:[...journal.singer.title,'cultist',10500,2.35,19],seraya:[...journal.seraya.title,'cultist',14400,2.65,17]
  };
  function prepareActor(stock,kind){
    const actor=h.prepareEnemy(roster[kind][2],{rig:makeModel(kind)});
    stock[kind].push(actor);
    stage.queueGeometry(actor);
  }
  function prepareGateActors(stock){
    if(!stock.pin.length)prepareActor(stock,'pin');
    else if(stock.archer.length<2)prepareActor(stock,'archer');
    else if(stock.guard.length<2)prepareActor(stock,'guard');
  }
  function wellStock(){
    return {quality:h.quality,seraya:[],pin:[],guard:[],shield:[]};
  }
  // One actor per frame, starting a room early. A direct resume or a quality
  // change can skip the stairs. Prioritise the boss, then the first pulse.
  function prepareWellActors(){
    if(r.wellAdds.quality!==h.quality)r.wellAdds=wellStock();
    const stock=r.wellAdds,phase=g.boss?.phase||1;
    const kind=!g.boss&&!stock.seraya.length?'seraya':
      stock.pin.length<(phase===1?2:1)?'pin':
      stock.guard.length<2?'guard':phase===1&&stock.shield.length<2?'shield':null;
    if(kind)prepareActor(stock,kind);
  }
  function spawn(kind,x,z,pin=null,summon=false){
    const [zh,en,model,baseHp,speed,baseDmg]=roster[kind],boss=['captain','singer','seraya'].includes(kind);
    const tier=tiers[r.difficulty],hp=Math.round(baseHp*tier.hp),dmg=Math.round(baseDmg*tier.damage);
    if(!boss&&kind!=='pin'&&g.enemies.filter(e=>!e.boss&&e.kind!=='pin').length+r.bones.length>=8)return;
    const stock=r.room==='well'?r.wellAdds:r.second?r.gateAdds:null;
    const prepared=stock?.[kind]?.pop();
    const e=h.spawnEnemy(model,x,z,prepared?{prepared}:{rig:makeModel(kind)});
    Object.assign(e,{kind,pin,summon,boss,hp,maxHp:hp,speed,dmg,cd:1,age:0,phase:1,threshold:0,threat:new Map(),
      mass:boss||kind==='pin'?1e6:3,baseS:boss?1.7:1,h:boss?3.9:2.25,r:boss?1:.56,
      solo:kind==='stalker',d:{...e.d,name:t(zh,en),ai:enemyAI},style:['guard','shield','hunter','stalker','captain'].includes(kind)?'melee':e.style,
      songAt:8,swipeAt:7,fireAt:3,spikeAt:9,pinAt:8,flowerAt:12,stagger:0,
      waveAt:2.5,waves:kind==='singer'?1:0});
    if(boss){
      g.boss=e;scene.remove(e.bar.g);e.bar=null;show('bossBar',true);
      $('bossName').textContent=e.d.name;
      add($('bossName'),'small',t(...journal[kind].epithet));
    }
    return e;
  }
  function encounter(){
    switch(r.room){
      case 'gate':for(const x of [-3,0,3])spawn('guard',x,-2);break;
      case 'court':spawn('captain',0,-4);for(const x of [-3,3])spawn('guard',x,-2);break;
      case 'west':for(const x of [-2,2])spawn('shield',x,-1);spawn('binder',0,-7);break;
      case 'east':for(const x of [-4,4]){spawn('archer',x,-5);spawn('ghost',x,-1);}break;
      case 'tower':spawn('singer',0,-2);break;
      case 'stairs':spawn('hunter',-4,-5);break;
      case 'well':spawn('seraya',0,-2);break;
    }
    if(bossLines[r.room])speak(r.room);
    if(['west','east','stairs'].includes(r.room)){
      spawn('stalker',r.room==='east'?-6:6,3);
      if(!r.done.west&&!r.done.east)cue(line('stalker'));
    }
  }
  function reinforce(positions,kinds,summon=true){
    for(const x of positions){
      const pin=spawn('pin',x,-6);
      kinds.forEach((k,i)=>spawn(k,x-1+i*2,-4,pin,summon));
    }
    // A pair of crystals shares one pulse. Breaking both cancels it, even on the last frame.
    const dur=pins().length>1?14:10;
    r.drain={left:dur,dur,percent:25};
    if(r.room==='well'&&g.boss?.phase===2)speak('twins');
    else if(!r.done.gate)speak('pin');
    tone(185,.7,'triangle',.11,640);
  }
  function priority(actor){
    const reach=actor.def.id==='knight'?3.2:22;
    const inRange=e=>dist(actor,e)<reach+(reach<5?e.r:0);
    return g.enemies.find(e=>e.solo&&inRange(e))||closest(actor,pins().filter(inRange));
  }
  function damage(e,v,o){
    const src=o.ally||p;
    if(e.solo&&o.ally)return 0;
    if(o.ally)v=o.amount;
    if(e.kind==='shield'&&!(e.open>0)&&Math.cos(angle(e,src)-e.face)>0)v*=.3;
    if(e.kind==='captain'&&pins().length)v*=.25;
    if(e.kind==='seraya'&&e.phase===2)v*=1-.4*pins().length;
    if(e.stagger>0)v*=1.25;
    if(e.lightUntil>r.time)v*=1.08;
    v=Math.max(1,Math.round(v));
    if(e.kind==='seraya'&&e.phase<3){
      const limit=e.maxHp*(e.phase===1?.7:.35);
      if(e.hp-v<=limit){v=e.hp-limit;e.immune=true;e.transition=1.5;e.warn=null;e.windK=0;}
    }
    v=Math.min(e.hp,v);
    r.stats[src===p?'player':'npc']+=v;
    if(!e.solo){
      const multiplier=src===p?(r.cls==='knight'?1.5:1):src.id==='knight'?10:1;
      e.threat.set(src,(e.threat.get(src)||0)+v*multiplier);
      if(src===p&&r.manual===e&&ctl.target===e){r.focus=e;r.focusUntil=r.time+5;}
    }
    if(!e.boss&&(o.freeze||o.stun)){e.warn=null;e.windK=0;}
    return v;
  }
  function killed(e,ally){
    if(e.boss){r.victory=true;return;}
    if(e.kind==='pin'){
      r.stats.pins++;r.bones=r.bones.filter(b=>b.pin!==e);
      for(const foe of g.enemies)if(foe.pin===e)foe.pin=null;
      tone(640,.22,'triangle',.13,140);
      const boss=g.boss;
      if(!pins().length){
        r.drain=null;
        if(!r.done.gate)cue(line('broken'));
      }
      if(boss&&!pins().length&&(boss.kind==='captain'||boss.phase===2)){
        boss.stagger=boss.phase===2?5:4;boss.warn=null;boss.windK=0;
      }
    }else{
      if(e.pin&&!e.pin.dead&&!e.revived)r.bones.push({kind:e.kind,pin:e.pin,x:e.x,z:e.z,left:4});
      if(!ally&&!e.summon&&!e.revived&&p.killHeal)h.healKill(p.killHeal);
    }
  }
  function hit(n,amount,src,exact=false){
    if(n.dead||r.victory||(!exact&&(r.grace>0||n.inv>0)))return;
    if(!exact&&n.ward>0){const used=Math.min(n.ward,amount);amount-=used;n.ward-=used;if(!amount)return;}
    if(n===p&&!exact){h.hurtPlayer(amount,src.x,src.z,2);}
    else{
      const armor=n.id!=='knight'?1:n.blockUntil>r.time?.2:n.hp<n.maxHp*.4?.42:.72;
      const value=exact?amount:Math.round(amount*armor);
      n.hp=Math.max(0,n.hp-value);n.inv=.42;
      h.floatText(n.x,2,n.z,'−'+Math.ceil(value),'hurt');
      if(!n.hp){if(n===p)h.killPlayer();else n.dead=true;}
    }
    if(n.dead){
      for(const e of g.enemies){
        e.threat.delete(n);
        if(e.forced===n){e.forced=null;e.taunt=0;}
        if(n===p&&e.solo){e.warn=null;e.windK=0;}
      }
      n.ward=0;n.inv=0;n.progress=0;
      if(n!==p){n.cast=n.spell=null;n.windK=n.blockUntil=n.atkT=0;}
      if(n===p){r.cause=src.sourceKind||src.kind;r.down=8;r.progress=0;}
    }
  }
  function collide(shot){
    if(dist(shot,{x:0,z:0})>r.radius)return true;
    for(const n of living())if((!shot.lock||shot.lock===n)&&dist(n,shot)<n.r+shot.r){hit(n,shot.dmg,shot);return true;}
    return false;
  }
  // Each room has at most two isolated pillars. Select a tangent on the nearer obstruction.
  function move(n,q,speed,dt,stop=0){
    const distance=dist(n,q);if(distance<=stop+.01)return;
    let a=angle(n,q),near=Infinity;
    const avoid=n.id&&!r.song?[...h.pillars,...r.pools]:h.pillars;
    for(const o of avoid){
      const delta=angle(n,o)-angle(n,q),d=dist(n,o),along=d*Math.cos(delta),rad=o.r+n.r+.16;
      if(along<=0||along>=distance||d>=near||Math.abs(d*Math.sin(delta))>=rad)continue;
      near=d;a=angle(n,o)+(Math.sin(delta)>0?-1:1)*Math.asin(Math.min(1,rad/d));
    }
    const step=Math.min(speed*dt,distance-stop);
    n.x+=Math.sin(a)*step;n.z+=Math.cos(a)*step;n.face=a;n.moving=true;n.walk+=step*2.3;h.confine(n);
  }
  function away(n,q,d=5){const a=angle(q,n);return {x:n.x+Math.sin(a)*d,z:n.z+Math.cos(a)*d};}
  // Catch up to the current leader instead of stacking a permanent lead on every cast.
  // Existing telegraphs and scripted boss mechanics retain their locked targets.
  function taunt(tank){
    let count=0;
    for(const e of g.enemies){
      if(e.solo||e.immune||e.kind==='pin'||dist(e,tank)>7)continue;
      const lead=Math.max(0,...living().filter(m=>m!==tank).map(m=>e.threat.get(m)||0));
      e.threat.set(tank,Math.max(e.threat.get(tank)||0,lead+(e.boss?260:90)));
      if(!e.boss){e.forced=tank;e.taunt=r.time+3;}
      h.floatText(e.x,e.h+.32,e.z,e.boss?t('仇恨提升','Threat up'):t('嘲讽','Taunted'),'note');
      count++;
    }
    if(count)h.burst(tank.x,1,tank.z,0xffd859,8);
    return count;
  }
  function target(e){
    if(e.solo)return p.dead?null:p;
    const list=living();
    if(e.taunt>r.time&&!e.forced.dead)return e.forced;
    const score=n=>(e.threat.get(n)||0)-dist(n,e)*4+(e.kind==='hunter'&&n.id==='priest'?65:0);
    return list.sort((a,b)=>score(b)-score(a))[0];
  }
  function warn(e,kind,q,left,len=0,width=.6){
    const a=angle(e,q);e.face=a;
    e.warn={kind,left,dur:left,len,width,a,x:q.x,z:q.z,target:q,half:e.boss?Math.PI*5/18:.94,
      angles:kind==='spikes'?[a-.5,a,a+.5]:[a]};
  }
  // A dodge and a hit use the same locked shape. Only the dodge adds clearance.
  function threatened(e,n,pad=0,w=e.warn){
    if(!w||w.kind==='heal')return false;
    if(w.kind==='echo')return dist(n,w)<=2.6+pad;
    const d=dist(e,n),a=angle(e,n);
    if(w.kind==='slash')return d<=w.len+pad&&Math.cos(a-w.a)>=Math.cos(w.half+pad/Math.max(1,d));
    return w.angles.some(b=>{
      const along=d*Math.cos(a-b);
      return along>=-pad&&along<=w.len+pad&&Math.abs(d*Math.sin(a-b))<=w.width+pad;
    });
  }
  // Pick a firing lane before telegraphing it. Keep aggro on ties, and vary the second wave.
  function aimWave(e,q){
    const team=living();
    const score=n=>{
      const a=angle(e,n);
      return team.filter(m=>{
        const b=angle(e,m)-a;
        return Math.cos(b)>0&&Math.abs(dist(e,m)*Math.sin(b))<1.25;
      }).length+(n===q?.25:0)-(n===e.lastWave?.5:0);
    };
    const pick=team.sort((a,b)=>score(b)-score(a))[0];
    e.lastWave=pick;warn(e,'wave',pick,1.4,30,1.25);
  }
  function offset(q,a,d){return {x:q.x+Math.sin(a)*d,z:q.z+Math.cos(a)*d};}
  // Move in short bouts between casts. Bound retreats so melee players can catch up.
  function bossFootwork(e,q,speed,dt){
    if(e.atkT>0)return;
    const d=dist(e,q),captain=e.kind==='captain';
    if(captain&&d>2.1){move(e,q,speed,dt,1.85);return;}
    if(captain&&e.cd<=0)return;
    if(!e.step||e.age>=e.step.until){
      const pin=e.phase===2&&closest(q,pins());
      const a=angle(e,q),side=e.strafe;
      let goal;
      if(pin)goal=offset(pin,angle(pin,q)+side*.65,2.8);
      else if(captain)goal=offset(q,a+Math.PI+side*.79,1.85);
      else if(d>9)goal=offset(q,a+Math.PI+side*.4,6.7);
      else goal=offset(e,a+side*(d<3.5?2.21:1.47),3.35);
      if(Math.hypot(goal.x,goal.z)>r.radius-2)goal=offset(e,Math.atan2(-e.x,-e.z)+side*.46,3.4);
      e.step={goal,until:e.age+(captain?1.25:2.6),stop:e.age+(captain?.64:1.26)};
      e.strafe=-side;
    }
    if(e.age<e.step.stop){
      move(e,e.step.goal,speed*(captain?.76:1),dt,.2);
      e.face=angle(e,q);
    }
  }
  function pool(q,dur,kind){
    if(r.song)return;
    r.pools.push({x:q.x,z:q.z,r:kind==='flower'?2.8:2.6,left:dur,tick:kind==='flower'?1:0,kind});
  }
  function release(e,w){
    e.warn=null;e.windK=0;e.atkT=e.atkDur;e.cd=e.kind==='captain'?1.15:2;
    if(w.kind==='heal'){
      if(!w.target.dead)w.target.hp=Math.min(w.target.maxHp,w.target.hp+.2*w.target.maxHp);e.cd=5;
    }else if(w.kind==='echo'){pool(w,4,'echo');e.cd=5;}
    else if(w.kind==='arrow'){
      const bolt=e.kind==='binder';
      const shot=h.spawnProj({team:1,sourceKind:e.kind,kind:bolt?'orb':'earrow',x:e.x,z:e.z,a:w.a,r:.27,speed:15,dmg:e.dmg});
      if(bolt)shot.mesh.scale.setScalar(.75);
    }
    else{
      for(const n of living())if((!e.solo||n===p)&&threatened(e,n,0,w))hit(n,e.dmg,e);
      if(w.kind==='rush'){e.x+=Math.sin(w.a)*w.len;e.z+=Math.cos(w.a)*w.len;h.confine(e);e.rest=1.5;e.cd=4;}
      if(e.kind==='shield'){e.open=2;e.rest=2;}
    }
  }
  function enemyAI(e,dt){
    if(e.kind==='pin'||e.immune||r.victory)return;
    if(e.solo&&p.dead){e.warn=null;e.windK=0;return;}
    e.age+=dt;e.cd-=dt;e.open=(e.open||0)-dt;e.rest=(e.rest||0)-dt;
    if(e.stagger>0||e.rest>0||r.grace>0||r.song){e.windK=0;return;}
    if(e.warn){
      const w=e.warn;w.left-=dt;e.windK=1-w.left/w.dur;
      if(w.left<=0)release(e,w);return;
    }
    const q=target(e);if(!q)return;
    const d=dist(e,q),speed=e.speed*(e.slow>0?.55:1);e.face=angle(e,q);
    if(e.boss){
      if(e.kind==='captain'){
        if(e.age>=e.swipeAt&&d<=4.65){warn(e,'slash',q,1.2,5);e.swipeAt=e.age+7;return;}
        if(e.cd<=0&&d<=2.1){warn(e,'slash',q,.7,3.1);return;}
      }
      bossFootwork(e,q,speed,dt);return;
    }
    if(e.kind==='binder'&&e.cd<=0){
      const weak=g.enemies.filter(m=>m!==e&&!m.solo&&m.kind!=='pin'&&!m.boss&&m.hp<m.maxHp).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
      if(weak){warn(e,'heal',weak,3);return;}
    }
    if(['archer','binder','ghost'].includes(e.kind)){
      if(d>13)move(e,q,speed,dt);else if(e.cd<=0){
        if(e.kind==='ghost')warn(e,'echo',q,1.5);else warn(e,'arrow',q,1,24,.3);
      }else if(d<5)move(e,away(e,q),speed,dt);
    }else if(e.kind==='hunter'&&e.cd<=0)warn(e,'rush',q,1.2,Math.min(d+2,18),1.15);
    else if(d>2.1)move(e,q,speed,dt);
    else if(e.cd<=0)warn(e,'slash',q,.7,3.1);
  }
  function raise(n,ratio){
    n.dead=false;n.hp=n.maxHp*ratio;n.inv=2;n.root.rotation.x=0;n.root.visible=true;
    r.stats.rescues++;h.burst(n.x,1,n.z,0x62ffdf,15);tone(740,.5,'sine');
  }
  // Restrict blocking to the short, tank-targeted swing. Long cleaves and
  // scripted attacks still use the same escape logic as the rest of the party.
  function blockable(e,n){
    return e.warn?.kind==='slash'&&e.warn.len<=3.1&&e.warn.target===n;
  }
  function danger(q,pad,actor=q){
    const mark=r.flower;
    let cost=mark&&actor!==mark.target&&(dist(q,mark.target)<3.3+pad||dist(q,mark.goal)<3.3+pad)?3:0;
    for(const o of r.pools)if(dist(q,o)<o.r+pad)cost+=4;
    for(const e of g.enemies){
      if(actor.blockUntil>r.time&&blockable(e,actor))continue;
      if((!e.solo||q===p)&&threatened(e,q,pad))cost+=e.warn.left<.5?3:2;
    }
    for(const shot of g.projectiles){
      if(shot.team!==1||shot.life<=0||shot.lock)continue;
      const dx=q.x-shot.x,dz=q.z-shot.z;
      const t=(dx*shot.vx+dz*shot.vz)/(shot.speed*shot.speed);
      if(t>=0&&t<.45&&Math.hypot(dx-t*shot.vx,dz-t*shot.vz)<shot.r+.44+pad)cost+=3;
    }
    return cost;
  }
  // Compare exits from overlapping hazards, including the path and room boundary.
  // Commit briefly to the chosen side so tiny changes do not reverse a dodge.
  function escapePoint(n){
    if(n.evade?.until>r.time&&dist(n,n.evade)>.24&&!danger(n.evade,.32,n))return n.evade;
    let best,score=Infinity;
    const other=r.party.find(m=>n!==m&&!m.dead);
    const boss=n.id==='knight'&&!p.dead&&!g.boss?.immune&&g.boss;
    const back=boss&&backLine(n,boss);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      for(const d of [1.65,3.6,5]){
        const q=offset(n,a,d);
        if(Math.hypot(q.x,q.z)>r.radius-.66||h.pillars.some(o=>dist(o,q)<o.r+.6))continue;
        const mid=offset(n,a,d*.5);
        // Prefer a sidestep on the tank's side. Never trade a safe exit for facing.
        const flank=boss?4*frontRisk(back,angle(boss,q))+Math.abs(dist(boss,q)-1.85)+(dist(boss,mid)<1.2?5:0):0;
        const cost=d+danger(q,.52,n)*30+danger(mid,.18,n)*3+flank+
          (other&&dist(q,other)<1.4?1:0)+dist(q,p)*(p.dead?.64:.1);
        if(cost<score){best=q;score=cost;}
      }
    }
    n.evade={...(best||{x:0,z:0}),until:r.time+.35};return n.evade;
  }
  function action(n,q,label,color,dur=.82,heal=false){
    n.spell={label,color,target:q,until:r.time+dur,dur,heal};
  }
  function priestCast(n,q,label,color,heal=false){
    n.atkT=n.atkDur;n.cd=Math.max(n.cd,.82);
    action(n,q,label,color,.82,heal);
    if(n!==q)n.face=angle(n,q);
    h.burst(q.x,1,q.z,color,7);
  }
  function guard(n){
    const boss=g.boss;
    // Save the opening taunt for the boss, even when its escorts arrive first.
    if(n.tauntCD<=0&&(!boss||boss.immune||dist(boss,n)<=7)&&taunt(n)){
      n.tauntCD=12;n.res=Math.min(100,n.res+20);
      action(n,n,t('群体嘲讽','Taunt'),0xffd859);
    }
    if(n.res>=20&&!(n.blockUntil>r.time)&&g.enemies.some(e=>blockable(e,n)&&threatened(e,n))){
      n.res-=20;n.blockUntil=r.time+.85;
      action(n,n,t('盾牌格挡','Block'),0xffd859,.85);
    }
  }
  // Share the party cast bar and particle pool. Never route companion hits
  // through player spells (talents, crits and player-only targets).
  const finishers={
    mage:{label:['星火陨落','Starfall'],color:0xffa259,radius:4,hit:112,splash:64,dur:.82},
    ranger:{label:['穿云齐射','Sky Volley'],color:0x77ffb8,radius:3.6,hit:126,splash:55,dur:.62}
  };
  function burstTarget(n,spell){
    const foes=g.enemies.filter(e=>!e.dead&&!e.solo&&!e.immune&&!(e.invT>0)&&dist(e,n)<=16);
    // Wait until the crystal is in reach instead of spending the cooldown
    // on its closer escorts as the party approaches.
    if(r.drain){
      const pin=closest(p,foes.filter(e=>e.kind==='pin'));
      return r.focus?.kind==='pin'&&foes.includes(r.focus)?r.focus:pin;
    }
    if(g.boss?.stagger>0&&foes.includes(g.boss))return g.boss;
    // Hold for the first mechanic if the boss is alone.
    let best,count=1;
    for(const e of foes){
      const hits=foes.filter(m=>dist(m,e)<=spell.radius).length;
      if(hits>count){best=e;count=hits;}
    }
    if(best)return best;
    if(r.elapsed>=10)return foes.includes(g.boss)?g.boss:closest(n,foes);
  }
  function companionBurst(n,spell){
    if(n.ultCD>0||n.res<20)return;
    const c=n.cast;
    if(!c&&n.cd>.95)return;
    if(c&&(!g.enemies.includes(c.target)||c.target.dead||c.target.immune||dist(n,c.target)>17)){
      n.cast=null;return;
    }
    if(!c){
      const target=burstTarget(n,spell);
      if(!target)return;
      n.cast={...spell,label:t(...spell.label),until:r.time+spell.dur,target};
      h.burst(n.x,1.5,n.z,spell.color,6,2,.14,.4);
      return;
    }
    const q=c.target,left=c.until-r.time;
    if(left>0){
      if(left<.32&&!c.fired){
        c.fired=true;
        const mage=n.id==='mage',x=mage?q.x:n.x,z=mage?q.z:n.z,y=mage?6:1.5;
        for(let i=-3;i<=3;i++){
          const a=i*2.4;
          h.spark(x,y,z,(q.x-x+Math.sin(a)*.55)/left,(.9-y)/left,(q.z-z+Math.cos(a)*.55)/left,
            i%2?spell.color:0xfff4ca,mage?.28:.17,left,0);
        }
      }
      return;
    }
    n.cast=null;n.ultCD=14;n.res-=20;n.cd=1.24;n.atkT=n.atkDur;
    action(n,q,c.label,c.color,1.1);
    const record=r.stats.ultimates??={casts:0,hits:0,damage:0};
    record.casts++;
    for(const e of g.enemies.slice()){
      if(e.dead||e.solo||e.immune||dist(e,q)>spell.radius)continue;
      const before=e.hp;
      h.hurtEnemy(e,1,{ally:n,amount:e===q?spell.hit:spell.splash,fx:n.x,fz:n.z});
      if(e.hp<before){
        record.hits++;record.damage+=before-e.hp;
        h.burst(e.x,1,e.z,c.color,e===q?14:5);
      }
    }
  }
  function support(n){
    if(finishers[n.id]){
      if(r.song||r.flower?.target===n)n.cast=null;
      else companionBurst(n,finishers[n.id]);
      return;
    }
    if(n.id==='knight')return guard(n);
    if(n.id!=='priest')return;
    const team=living(),weak=team.sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
    const urgent=weak.hp<weak.maxHp*.46;
    if(n.wardCD<=0&&n.res>=24&&(urgent||team.some(m=>danger(m,.05)>=3))){
      n.wardCD=18;n.res-=24;
      priestCast(n,n,t('圣佑屏障','Sanctuary'),0x73dfff);
      for(const m of team){m.ward=m.maxHp*.15;m.wardUntil=r.time+5;h.burst(m.x,1,m.z,0x73dfff,5);}
      tone(523,.45,'sine',.08);
    }
    // Re-evaluate the lowest health on release. A death or a rescue during
    // the wind-up must never spend mana on a corpse.
    if(weak.hp>=weak.maxHp*.8||n.healCD>0||n.res<18){n.cast=null;return;}
    const label=t('月泉愈合','Moonwell Heal'),color=0x60ffab;
    if(!n.cast)n.cast={label,color,dur:.65,until:r.time+.65};
    n.cast.target=weak;
    if(!urgent&&n.cast.until>r.time)return;
    n.cast=null;n.healCD=5;n.res-=18;
    const amount=Math.min(weak.maxHp-weak.hp,weak.maxHp*.23);
    weak.hp+=amount;
    h.floatText(weak.x,2.35,weak.z,'+'+Math.round(amount),'heal');
    priestCast(n,weak,label,color,true);
    tone(660,.28,'sine',.08);tone(988,.42,'sine',.06,0,.11);
  }
  // Score possible fronts against both allies. A split party needs a side
  // angle, while a stacked party wants the boss facing directly away.
  function backLine(n,boss){return living().filter(m=>m!==n).map(m=>angle(boss,m));}
  function frontRisk(back,a){return Math.max(-1,...back.map(v=>Math.cos(a-v)));}
  function tankPosition(n,boss,dt){
    const a=angle(boss,n),d=dist(n,boss);
    const back=backLine(n,boss);
    let best=a,score=Infinity;
    for(let i=0;i<16;i++){
      const b=a+i*Math.PI/8,q=offset(boss,b,1.85);
      if(Math.hypot(q.x,q.z)>r.radius-.5||h.pillars.some(o=>dist(o,q)<o.r+.55))continue;
      const cost=frontRisk(back,b)+danger(q,.28,n)*4+(i?.05:0)+.06*(1-Math.cos(b-a));
      if(cost<score){score=cost;best=b;}
    }
    // Take a short arc instead of crossing the boss or dragging it out of melee.
    const turn=Math.atan2(Math.sin(best-a),Math.cos(best-a));
    const next=a+Math.max(-.84,Math.min(.84,turn));
    // Flank on approach before the captain can lock his first close-range swing.
    const wide=d>2.1&&frontRisk(back,a)>.1&&Math.abs(turn)>.84;
    const goal=offset(boss,next,wide?3.35:1.85);
    if(d>3.6||!danger(goal,.25,n))move(n,goal,7.6,dt,.12);
  }
  function engage(n,dt){
    const tank=n.id==='knight',range=tank?2.3:13;
    const foes=g.enemies.filter(e=>!e.immune&&!e.solo&&e.kind!=='pin');
    const melee=closest(n,foes.filter(e=>e.style==='melee'));
    const boss=tank&&foes.find(e=>e.boss);
    const loose=tank&&!boss&&closest(n,foes.filter(e=>target(e)!==n&&dist(e,n)<10));
    const q=boss||r.focus||loose||closest(p,pins())||foes.find(e=>e.kind==='binder')||closest(n,foes);
    if(!q)return;
    const d=dist(n,q);
    if(boss)tankPosition(n,boss,dt);
    else if(!tank&&melee&&dist(n,melee)<4.6){
      // Backpedal if there is room, otherwise slip along the wall.
      const a=angle(melee,n),side=n.id==='priest'?1:-1;
      const goal=[.45,1.35,-1.35,2.2,-2.2].map(turn=>offset(n,a+side*turn,2.4))
        .find(o=>Math.hypot(o.x,o.z)<r.radius-.6&&!danger(o,.45));
      if(goal)move(n,goal,4.7,dt);
    }else if(d>range)move(n,q,6.5,dt,range-.4);
    else if(q.kind==='shield'&&!(q.open>0)&&Math.cos(angle(q,n)-q.face)>-.15){
      const side=Math.sin(angle(q,n)-q.face)>0?1:-1;
      move(n,offset(q,angle(q,n)+side*.83,Math.min(4,tank?2:d)),5,dt,.25);
    }else if(!tank){
      const other=r.party.find(m=>m!==n&&!m.dead&&dist(m,n)<1.75);
      if(other||dist(n,p)<1.45){
        const goal=offset(n,angle(n,q)+(n.id==='priest'?1:-1)*Math.PI/2,2);
        if(!danger(goal,.42))move(n,goal,4,dt);
      }else if(dist(n,p)>10&&d>6)move(n,p,4,dt,8);
    }
    if(n.cast||n.id==='priest'&&n.atkT>0)return;
    n.face=angle(n,q);
    if(dist(n,q)<=range&&n.cd<=0){
      const strike=(enemy,amount)=>h.hurtEnemy(enemy,1,{ally:n,amount,fx:n.x,fz:n.z});
      const cost={knight:0,mage:11,ranger:12,priest:4}[n.id];
      // Keep enough mana for an emergency shield and heal together.
      const reserve=n.id==='priest'?42:finishers[n.id]&&n.ultCD<=3?20:0;
      if(n.res<cost+reserve)return;
      n.res-=cost;
      n.cd=1.24;n.atkT=n.atkDur;
      if(n.id==='priest'){
        if(n.lightCD<=0){
          n.lightCD=8;q.lightUntil=r.time+3;
          priestCast(n,q,t('圣光印记','Light Seal'),0xffef9c);
        }else priestCast(n,q,t('圣光弹','Light Bolt'),0xfff6df);
        strike(q,10);
      }else if(n.id==='mage'){
        action(n,q,t('火球术','Fireball'),0xff934f);
        n.cd=1.55;h.burst(q.x,1,q.z,0xff934f,6);
        strike(q,31);
        for(const m of foes)if(m!==q&&!m.dead&&dist(m,q)<2.4)strike(m,10);
      }else if(tank){
        n.res=Math.min(100,n.res+14);
        if(!(n.spell?.until>r.time))action(n,q,t('重斩','Slash'),0xffd859,.6);
        strike(q,21);
      }else{
        action(n,q,t('射击','Shot'),0xffe98a);
        strike(q,26);
      }
    }
  }
  function allies(dt){
    if(r.focus?.dead||r.focus?.immune||r.time>=r.focusUntil)r.focus=null;
    const marked=r.flower?.target;
    const helping=r.progress>0&&r.helper&&!r.helper.dead&&r.helper!==marked;
    const helper=p.dead&&!r.rescued?(helping?r.helper:closest(p,living().filter(n=>n!==marked))):null;
    if(helper!==r.helper){r.helper=helper;r.progress=0;}
    const down=r.party.find(n=>n.dead&&!n.raised&&dist(n,p)<=2);
    r.reviving=!p.dead&&!p.cast&&p.dashT<=0&&p.spinUltT<=0&&!['q','e','atk','u','dodge'].some(h.held)&&down;
    for(const [i,n] of r.party.entries()){
      if(n.dead){
        n.root.rotation.x=-1.48;n.progress=r.reviving===n?n.progress+dt:0;
        if(n.progress>=2){n.raised=true;raise(n,.35);r.reviving=null;}continue;
      }
      for(const cd of ['inv','healCD','wardCD','tauntCD','lightCD','ultCD','cd','atkT'])n[cd]-=dt;
      if(n.resource!=='rage')n.res=Math.min(100,n.res+dt*(r.combat?h.RES[n.resource].regen:18));
      else if(!r.combat)n.res=Math.max(0,n.res-dt*h.RES.rage.decay);
      if(r.time>=n.wardUntil)n.ward=0;
      n.moving=false;n.windK=0;
      if(r.combat&&n!==helper)support(n);
      else n.cast=null;
      // A healthy rescuer can withstand ordinary hits. Leave a rescue only for
      // persistent damage, a major telegraph, or a hit that could down the helper.
      const commit=n===helper&&n.hp>n.maxHp*.3&&!r.pools.some(o=>dist(o,n)<o.r+.4)&&
        !g.enemies.some(e=>(e.boss||e.warn?.kind==='rush'||e.warn?.kind==='echo')&&threatened(e,n,.37));
      if(commit)n.evade=null;
      if(n===marked){
        n.evade=null;
        move(n,r.flower.goal,6.7,dt,.2);
      }else if(r.song||!commit&&(danger(n,.37)>0||n.evade?.until>r.time&&dist(n,n.evade)>.24)){
        if(n===helper)r.progress=0;
        const goal=r.song?closest(n,r.song.safe):escapePoint(n);
        move(n,goal,6.7,dt,r.song?1.1:0);
      }else if(n===helper){
        if(dist(n,p)>2){r.progress=0;move(n,p,6.5,dt,1.5);}
        else if((r.progress+=dt)>=2){r.rescued=true;raise(p,.4);r.down=0;}
      }else if(!r.combat){
        const side=i?1:-1,a=ctl.yaw;
        const q={x:p.x-2*Math.sin(a)+1.5*side*Math.cos(a),z:p.z-2*Math.cos(a)-1.5*side*Math.sin(a)};
        if(dist(p,n)>12){Object.assign(n,q);h.confine(n);}else move(n,q,7.8,dt,.45);
        if(r.stones[r.puzzle])n.face=angle(n,r.stones[r.puzzle]);
      }else engage(n,dt);
      if(n.cast){
        n.windK=1-(n.cast.until-r.time)/n.cast.dur;
        if(n.cast.target!==n)n.face=angle(n,n.cast.target);
      }
      n.root.position.set(n.x,0,n.z);n.root.rotation.y=n.face;h.poseHumanoid(n.rig,n);
    }
    if(p.wardUntil<=r.time)p.ward=0;
  }
  // The three rooms with moon glyphs are obstacle-free. Clear the path before timing a straight walk.
  function sing(duration,lesson=false){
    const safe=r.moons.slice().sort((a,b)=>dist(p,a)-dist(p,b)).slice(0,2);
    const dur=Math.max(duration,.8+Math.max(0,dist(p,safe[0])-2.9)/(p.speed*.82));
    r.pools=[];r.flower=null;r.song={kind:'song',safe,dur,left:dur,lesson,notes:0,percent:65+5*r.difficulty};
    for(const e of g.enemies){e.warn=null;e.windK=0;}
    for(const shot of g.projectiles)if(shot.team===1)shot.life=0;
    if(lesson)speak('lessonSong','song');
    return dur-duration;
  }
  function songTick(dt){
    const s=r.song;s.left-=dt;
    if(s.notes<3&&s.dur-s.left>=s.notes*s.dur/3){tone([523,659,784][s.notes++],.4,'sine',.17);}
    if(s.left>0)return;
    tone(1046,1.8,'sine',.21);tone(523,1.6,'triangle',.1);r.song=null;
    let success=false;
    for(const n of living()){
      if(s.safe.some(m=>dist(n,m)<=3)){if(n===p)success=true;}
      else hit(n,s.lesson?n.hp*.1:n.maxHp*s.percent/100,s,true);
    }
    if(success)r.stats.songs++;
    r.grace=2;
    if(s.lesson){r.done.lesson=true;doors();save();}
    else if(success&&g.boss&&(g.boss.kind==='singer'||s.first||!pins().length)){
      g.boss.stagger=s.first||g.boss.kind==='singer'?3:5;
    }
    if(s.lesson)cue(success?t('试钟成功 · 战斗时也要站进亮纹','Bell tested · Use lit glyphs in battle'):t('试钟 · 长钟响前走入亮纹，可在中央重试','Practice · Enter a lit glyph before the toll. Retry at center.'));
    else cue(success?t('月纹庇护 · 躲过挽歌','Glyph shelter · Elegy avoided'):t('挽歌命中 · 下次提前站进亮纹','Elegy hit · Enter a lit glyph earlier'));

  }
  function purge(keep){
    for(const e of g.enemies.slice())if(e!==keep){e.dead=true;scene.remove(e.root);if(e.bar)scene.remove(e.bar.g);g.enemies.splice(g.enemies.indexOf(e),1);}
    r.bones=[];r.pools=[];r.drain=r.flower=r.focus=r.manual=r.song=null;r.grace=0;
    h.resetFight();
  }
  function bossTick(e,dt){
    if(e.dead)return;
    if(e.immune){
      if(!e.cleaned){purge(e);e.cleaned=true;e.stagger=0;}
      if((e.transition-=dt)>0)return;
      e.phase++;e.age=0;e.immune=e.cleaned=false;e.fireAt=3;e.warn=null;e.step=null;
      if(e.phase===2)reinforce([-6,6],['shield']);
      else{
        e.songAt=5;e.pinAt=12;e.flowerAt=18;
        speak('last');
      }
      return;
    }
    e.stagger-=dt;
    if(e.kind==='captain'){
      if(e.stagger<=0&&!pins().length&&e.hp<=e.maxHp*[.7,.35][e.threshold]){
        reinforce([e.threshold++?6:-6],['shield','archer']);
      }return;
    }
    const q=target(e);if(!q)return;
    const age=e.age;
    if(e.kind==='singer'){
      if(r.song||e.stagger>0||r.grace>0)return;
      if(!e.summoned&&e.hp<=.6*e.maxHp){
        for(const x of [-6,6])spawn('ghost',x,-4,null,true);e.summoned=true;e.songAt=Math.max(e.songAt,age+6);
      }
      if(age>=e.songAt){e.songAt=age+18+sing(4);e.waveAt=e.songAt-9;e.waves=2;}
      else if(e.waves&&age>=e.waveAt&&!e.warn){aimWave(e,q);e.waveAt=age+3;e.waves--;}
      else if(!e.warn&&age>=e.fireAt){
        e.fireAt=age+2.6;e.atkT=.28;
        h.spawnProj({team:1,sourceKind:e.kind,kind:'orb',x:e.x,z:e.z,a:angle(e,q),speed:11,r:.36,lock:q,dmg:Math.round(e.dmg*.45),life:3.2});
      }
      return;
    }
    if(e.phase!==2&&age>=e.pinAt){
      if(!pins().length)reinforce([-5],['guard','guard']);e.pinAt=e.phase===1?Infinity:e.pinAt+24;
    }
    if(e.phase===3&&age>=e.songAt){
      const first=e.songAt===5,delay=sing(3.5);r.song.first=first;
      e.songAt=(first?24:e.songAt+24)+delay;e.pinAt+=delay;e.flowerAt+=delay;
    }
    if(r.song||e.stagger>0||r.grace>0)return;
    if(e.phase>=2&&age>=e.flowerAt&&!p.dead){markBloom();e.flowerAt+=e.phase===2?12:24;}
    if(e.phase===1&&age>=e.spikeAt){e.spikeAt+=9;warn(e,'spikes',q,1.3,28,.72);}
    if(!e.warn&&age>=e.fireAt){
      e.fireAt=age+2.6;e.atkT=.28;
      h.spawnProj({team:1,sourceKind:e.kind,kind:'orb',x:e.x,z:e.z,a:angle(e,q),speed:11,r:.42,lock:q,dmg:Math.round(e.dmg*.7),life:3.6});
    }
  }
  function clearRoom(){
    const id=r.room;
    if(!r.combat||r.done[id]){r.victory=false;return;}
    r.stats.fights.push({room:id,seconds:r.time-r.started,player:r.stats.player-r.before.player,npc:r.stats.npc-r.before.npc,rescues:r.stats.rescues-r.before.rescues});
    h.stopDialogue();h.clearSpeech();purge(null);g.boss=null;show('bossBar',false);r.victory=false;r.done[id]=true;
    if(id==='well')r.clearTime=r.time;
    r.combat=false;r.reviving=null;
    for(const n of [p,...r.party]){
      n.hp=['court','tower','stairs'].includes(id)?n.maxHp:Math.min(n.maxHp,n.hp+n.maxHp*.3);
      n.dead=false;n.root.rotation.x=0;n.root.visible=true;n.ward=0;n.inv=0;
      if(n!==p){
        n.cast=n.spell=null;n.blockUntil=n.windK=n.atkT=0;
        if(n.resource!=='rage')n.res=Math.min(100,n.res+30);
      }
    }
    const loot=reward(id);doors();
    if(['west','east','tower'].includes(id))cue(fragmentText()+(loot?'  ·  '+loot:''));
    if(id==='well'||id==='tower')r.blocked=dist(p,r.doors[0])<1.65;
    if(id==='court'||id==='tower'){
      const choices=BOONS.map((b,i)=>i).filter(i=>!BOONS[i].instant&&h.canOfferBoon(p,BOONS[i]));
      let seed=r.seed^(id==='court'?17:31);
      r.pending=Array.from({length:3},()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return choices.splice(seed%choices.length,1)[0];});
      const payout=save(),speech=id==='court'?'courtClear':'towerClear';
      r.clearInfo=(payout?t(' · 余烬碎片 +',' · Embers +')+payout:'')+(loot?' · '+loot:'');
      if(id==='tower')warmWell();
      r.message=line(speech);r.until=r.time+5;
      h.playDialogue(voice(speech));
      // Keep moving while the boss falls. Approaching the exit opens the choice early.
      r.chooseAt=r.time+2.6;
    }else save();
  }
  function fail(){
    h.stopDialogue();h.clearSpeech();
    g.state='ruinsFailed';h.clearInputs();
    const cause={
      song:['挽歌 · 长钟前站进亮纹','Elegy · Reach a lit glyph before the toll'],
      pin:['魂钉汲取 · 优先击碎紫晶魂钉','Vitality drain · Break the violet crystals first'],
      bloom:['葬花 · 被点名后到外圈放黑水','Bloom · Take the mark to the rim'],
      flower:['黑水 · 落地后立即离开水面','Black water · Step out as soon as it forms'],
      echo:['残响 · 离开脚下的黑水','Echo · Leave the black water']
    }[r.cause]||roster[r.cause];
    const reason=name(r.room)+'  ·  '+clock(r.elapsed)+'  ·  '+(cause?t(...cause):t('挽歌或残响','Elegy or echo'));
    // Reserve the next attempt on a wipe, before showing Retry. Reload and
    // returning to the menu must both see the same remaining budget.
    const retry=JSON.parse(checkpoint);
    retry.retries=r.retries-1;
    function recordWipe(){
      try{
        if(retry.retries<0)GearStash.clearCheckpoint('ruins',r.cls);
        else GearStash.save('ruins',retry);
      }catch{
        dialog(t('未能保存本次失败','Could not save defeat'),t('请检查浏览器存储空间。','Check browser storage.'));
        button('retrySaveWipe',t('重试保存','Retry save'),recordWipe,card,true);
        return;
      }
      h.reportRuins?.(r, retry.retries < 0 ? 'wipe' : 'dead', { cause: String(r.cause || ''), retriesLeft: retry.retries, room: r.room });
      dialog(t('钟声未尽','The bell still rings'),reason);
      if(retry.retries<0){
        const tier=GearStash.keyTier(r.difficulty);
        add(card,'p',t('3 次重试已用完，本次副本结束。已入库奖励保留。','No retries left. Expedition ended. Banked loot is safe.'));
        add(card,'p',keyName(tier)+' ×'+keyCount(path(),tier)+' · '+keySource(tier));
      }else{
        add(card,'p',t('本次副本第 '+(RETRIES-retry.retries)+' / '+RETRIES+' 次重试，续关不消耗钥匙。','Expedition retry '+(RETRIES-retry.retries)+' / '+RETRIES+'. No extra key required.'));
        button('ruinsRetry',t('重试本场','Retry encounter'),()=>start(retry),card,true);
      }
      button('ruinsBack',t('返回主菜单','Main menu'),h.toMenu,card,retry.retries<0);
    }
    recordWipe();
  }
  function win(){
    const {cls,stats,seed}=r,time=r.clearTime??r.time,c=collection(cls);
    c.last={cls,time,stats,seed,runId:r.runId,difficulty:r.difficulty,named:!!r.done.grove};
    const records=c.records[r.difficulty]??={};
    c.last.talent=r.difficulty<3&&!passed(c,r.difficulty,cls);
    records[cls]=Math.min(records[cls]??Infinity,time);
    c.best=c.records[0];
    try{
      GearStash.load();
      const previous=collection(cls).last;
      if(previous?.runId&&previous.runId===r.runId)c.last=previous;
      else GearStash.finishRuins(c,true);
      GearStash.clearCheckpoint('ruins',r.cls);storageWarning=false;
    }catch{storageWarning=true;h.showErr(t('存档失败，请重试交付','Save failed. Retry the turn-in.'));return;}
    r.finished=true;
    h.reportRuins?.(r, 'clear', { named: !!r.done.grove, retriesLeft: r.retries | 0, room: 'well' });
    playFilm(c.last,false);
  }
  function playFilm(report,replay){
    film={report,replay,time:0};g.state='ruinsFilm';h.clearInputs();show('hud',false);
    if(p){p.root.visible=false;for(const n of r.party)n.root.visible=false;}
    stage.build({room:'gate',radius:14,stones:[],done:{court:true,tower:true}},true);
    dialog(t('最后一声月钟','The last toll'),line('farewell'));
    h.playDialogue(voice('farewell'));film.cueStart=performance.now();
    panel.classList.add('film');button('ruinsBack',t('跳过','Skip'),results,card,true);
    [392,523,659,784,988,1046].forEach((note,i)=>tone(note,1.4,'sine',.1,0,i*.33));
  }
  function ending(now=performance.now()){
    if(!film)return stage.portrait();
    if(g.state==='ruinsFilm'){
      // The audio clock keeps running even when combat steps are capped at 50 ms.
      const goodbye=film.report.named?'named':'unnamed';
      const duration=voiceSeconds[film.lowered?goodbye:'farewell'];
      const elapsed=Math.min(duration,(now-film.cueStart)/1000);
      // Keep the original four-second flag sequence. Lingsha now says
      // “The morning bell has tolled” before addressing the keeper.
      const flagStart=voiceSeconds.farewell+voiceSeconds[goodbye]-4;
      const time=(film.lowered?voiceSeconds.farewell:0)+elapsed;
      film.time=time<flagStart ? 4*time/flagStart : 4+(time-flagStart);
      if(elapsed>=duration){
        if(film.lowered)results();
        else{
          film.lowered=true;film.cueStart=now;
          card.querySelector('p').textContent=line(goodbye);h.playDialogue(voice(goodbye));
        }
      }
    }
    stage.ending(film.time,film.report.named);return true;
  }
  function results(){
    h.stopDialogue();
    g.state='ruinsReport';const {report,replay}=film,{stats,cls,time}=report;
    dialog(t('王城破晓','Dawn over the city'),line(report.named?'endingNamed':'ending'));
    panel.classList.add('report');
    const loot=add(card,'div','');loot.className='ruins-loot';
    const item=RunGear.create(cls,{bag:[report.reward?.item]}).bag[0];
    if(storageWarning||item?.source!=='ruins:well'||item.slot!=='cape'){
      add(loot,'b',t('存储异常，未能确认奖励入库','Storage error · Reward save unconfirmed'));
    }else{
      if(report.difficulty===3){
        const first=report.eclipseFirst&&!replay;
        add(loot,'b',(first?t('首通解锁','First clear'):t('已收藏','Collected'))+' · '+label(cls)+t('「蚀月守誓」',' · Eclipse Oath')).className='eclipse-reward';
        add(loot,'p',t('月钟为你而鸣。全套幻化已加入主菜单「幻化」，可按部位混搭，属性不变。','The bell tolls for you. Mix the full outfit in Wardrobe. Cosmetic only.'));
        if(!standalone)button('ruinsStyle',t('试穿蚀月守誓','Try Eclipse Oath'),()=>{back();h.openStyles(cls,true);},loot);
      }
      const {stored}=report.reward;
      const title=add(loot,'b',RunGear.name(cls,item,t)+'  ·  Lv '+item.rank+'  ·  '+t(...RunGear.rarity[RunGear.tier(item)])+'  ·  GS '+RunGear.score(item));
      title.prepend(h.gearIcon(cls,item.slot,item));
      title.style.color=RunGear.colors[RunGear.tier(item)];
      add(loot,'p',Object.entries(RunGear.attributes(item)).map(([k,v])=>RunGear.bonus(k,v,t)).join('   /   '));
      add(loot,'p',(replay?t('通关记录 · ','Past clear · '):'')+(stored?t('已存入','Banked for '):t('已保留同级或更强装备 · ','Equal or better kept · '))+label(cls)+t('仓库',''));
      add(loot,'em',RunGear.flavor(item,t)).className='gear-lore';
      if(report.reward.dust)add(loot,'p',t('重复分解 · 余烬粉尘 +','Duplicate · Ember dust +')+report.reward.dust);
      if(report.embers)add(loot,'p',t('已领取 · 余烬碎片 ×','Claimed · Embers ×')+report.embers);
      if(report.talent)add(loot,'b',t('职业首通 · 天赋点 +1','First class clear · +1 talent point'));
      if(report.legendaryKey)add(loot,'b',t('已领取 · 传说副本钥匙 ×1','Claimed · Legendary dungeon key ×1'));
      add(loot,'p',RunGear.setText(GearStash.fresh(cls),item,t)).className='gear-set';
      add(loot,'p',t('单人闯关 → ','Solo Waves → ')+label(cls)+t('新局或续关 → 背包中穿戴',' run (new or resumed) → Equip in Bag'));
    }
    add(card,'p',tierName(report.difficulty)+' · '+label(cls)+' · '+clock(time)+' · '+t('伤害占比 ','Damage ')+Math.round(100*stats.player/Math.max(1,stats.player+stats.npc))+'%');
    add(card,'p',t('破钉 ','Pins ')+stats.pins+t('   ·   避险 ','   ·   Glyphs ')+stats.songs+t('   ·   救援 ','   ·   Rescues ')+stats.rescues);
    let next=null;
    if(!replay&&!storageWarning){
      delete selectedCycles[cls];
      const j=path();
      add(loot,'p',t('下一程 · ','Next · ')+cycleName(j.highest));
      // A separate arena checkpoint may exist when replaying a dungeon.
      if(!standalone&&j.highest===report.difficulty+1&&!h.loadSoloState(report.cls))next=j.highest;
    }
    button('ruinsReplay',t('重看结局','Replay ending'),()=>playFilm(report,true));
    button('ruinsAgain',t('返回选队','Party selection'),()=>{
      if(r)leave();else{film=null;stage.leave();}
      g.state='menu';selectParty(cls);partner=rollPartner();lobby();
    });
    button('ruinsBack',t('返回主菜单','Main menu'),back,card,next===null);
    if(next!==null)button('ruinsNext',t('进入','Enter ')+cycleName(next),()=>h.playCycle(cls,next),card,true);
  }
  const atRim=m=>Math.hypot(m.target.x,m.target.z)>=m.rim;
  function markBloom(){
    const team=living(),choices=team.filter(n=>n!==r.lastMarked);
    const target=choices.length?choices[Math.floor(Math.random()*choices.length)]:team[0];
    // Choose an unoccupied stretch of the rim, close enough to reach without a dash.
    const origin={x:0,z:0},a=angle(origin,target);
    const score=q=>dist(q,target)+team.filter(n=>n!==target&&dist(n,q)<4).length*6;
    const goal=Array.from({length:16},(_,i)=>offset(origin,a+i*Math.PI/8,r.radius-1.6))
      .sort((a,b)=>score(a)-score(b))[0];
    const who=target===p?t('你','You'):t(...jobs[target.id]).split(' · ')[0];
    r.lastMarked=target;
    r.flower={target,who,goal,rim:r.radius-4,left:4,dur:4};
    if(r.difficulty<2)cue(target===p?line('bloom'):line('allyBloom').replace('{name}',who));
    tone(330,.6,'triangle',.14,110);
  }
  function hazards(dt){
    const m=r.flower;
    if(m&&m.target.dead)r.flower=null;
    else if(m&&(m.left-=dt)<=0){
      r.flower=null;
      pool(m.target,6,'flower');
      if(atRim(m))cue(t('黑水已引至外圈 · 离开水面','Water placed at the rim · Step out'));
      else{
        for(const n of living())hit(n,n.maxHp*.45,{kind:'bloom'},true);
        cue(t('葬花在内圈炸开 · 全队失血 45%','Bloom burst inside · Party lost 45% HP'));
      }
      tone(130,.55,'triangle',.16,52);
    }
    // Never stack a pulse with a long toll, rescue window after it, or a bloom detonation.
    const d=r.drain;
    if(d&&!r.song&&r.grace<=0){
      d.left-=dt;
      if(m&&m.left<=2)d.left=Math.max(d.left,m.left+2);
      if(d.left<=0){
        for(const n of living())hit(n,n.maxHp*d.percent/100,{kind:'pin'},true);
        cue(t('魂钉汲取 · 全队失血 ','Vitality drain · Party lost ')+d.percent+'%');
        tone(186,.75,'triangle',.14,54);
        d.percent=Math.min(45,d.percent+10);d.dur=d.left=8;
      }
    }
    for(const o of r.pools){
      o.left-=dt;
      if((o.tick-=dt)>0)continue;
      o.tick+=1;
      for(const n of living())if(dist(n,o)<=o.r){
        if(o.kind==='flower')hit(n,n.maxHp*.18,o,true);
        else hit(n,11,o);
      }
    }
    r.pools=r.pools.filter(o=>o.left>0);
  }
  function battle(dt){
    r.elapsed+=dt;
    if(g.boss)bossTick(g.boss,dt);
    if(r.song)songTick(dt);
    hazards(dt);
    // Player projectiles, zones and allies have all resolved. A pin broken this frame cancels its piles.
    const waiting=r.bones;r.bones=[];
    for(const b of waiting){
      if(b.pin.dead)continue;
      if((b.left-=dt)>0){r.bones.push(b);continue;}
      const foe=spawn(b.kind,b.x,b.z,null,true);
      if(foe){foe.revived=true;foe.hp=foe.maxHp*.5;}
      if(r.room==='court'&&!r.recent.rise)speak('rise');
    }
    if(r.room==='gate'&&!r.second&&!g.enemies.length){
      r.second=true;reinforce([0],['guard','guard'],false);for(const x of [-5,5])spawn('archer',x,-7);
    }
    if(r.room==='stairs'&&!r.second){if(r.elapsed<5)return;r.second=true;spawn('hunter',4,-5);}
    if(!g.enemies.length&&!r.bones.length&&!p.dead)clearRoom();
  }
  function goal(inPool){
    const d=r.done,b=g.boss;
    if(r.pending)return t('胜利 · 选择祝福','Victory · Choose a blessing');
    if(p.dead)return t('等待救援 ','Rescue ')+r.down.toFixed(1)+'s · '+Math.floor(r.progress*50)+'%';
    if(r.song){
      const s=r.song,inside=s.safe.some(q=>dist(p,q)<=3);
      if(r.difficulty>=2)return t('挽歌 ','Elegy ')+s.left.toFixed(1)+'s';
      return (inside?t('留在亮纹内 ','Stay in glyph '):t('进入亮纹 ','Enter lit glyph '))+s.left.toFixed(1)+'s'+
        (s.lesson?t(' · 试钟',' · Practice'):t(' · 圈外 −',' · Outside −')+s.percent+'%');
    }
    if(r.flower){
      const m=r.flower;
      const timer=m.left.toFixed(1)+'s';
      if(r.difficulty>=2)return (m.target===p?t('葬花 ','Bloom '):m.who+t(' · 葬花 ',' · Bloom '))+timer;
      if(m.target!==p)return m.who+t('被点名 · 远离紫圈 ',' marked · Stay clear ')+timer;
      return atRim(m)?t('留在外圈 ','Hold rim ')+timer:
        t('跑出金线 ','Move past gold ring ')+timer+t(' · 内圈全队 −45%',' · Inside −45% party');
    }
    if(inPool)return r.difficulty>=2?t('黑水','Black water'):t('离开黑水 · 每秒失血 18%','Leave black water · −18% HP/s');
    if(r.drain)return r.difficulty>=2?t('紫晶魂钉 ×','Pins ×')+pins().length+' · '+r.drain.left.toFixed(1)+'s':t('击碎紫晶魂钉 ×','Break pins ×')+pins().length+' · '+r.drain.left.toFixed(1)+t('s 后全队失血 ','s party −')+r.drain.percent+'%';
    if(r.reviving)return t('扶起队友 ','Reviving ')+Math.floor(r.reviving.progress*50)+'%';
    if(b?.immune)return t('仪式转换','Ritual shift');
    if(b?.stagger>0)return t('失衡 · 集火 ','Staggered ')+b.stagger.toFixed(1)+'s';
    if(g.enemies.some(e=>e.solo))return t('独自击败索命影','Defeat the stalker solo');
    if(r.entry)return t('跨过金线开战','Cross the gold line');
    if(r.combat)return b?.kind==='seraya'?t('仪式 ','Ritual ')+b.phase+' / 3':t('肃清亡灵 ','Defeat undead ')+g.enemies.length;
    if(r.room==='grove'&&!d.grove)return t('弯月 → 半月 → 满月 · 停留 1 秒 ','Crescent → Half → Full · Hold 1s ')+r.puzzle+'/3';
    if(r.room==='hall'){
      if(!d.west||!d.east)return [!d.west&&t('西庭','West'),!d.east&&t('东庭','East'),!d.grove&&t('南 · 碑林','S · Grove')].filter(Boolean).join('  /  ');
      if(!d.lesson)return t('靠近中央月钟，练习挽歌','Approach the center bell to practice');
      return t('北 · 钟楼  /  中 · 重听','N · Belfry  /  Center · Replay')+(d.grove?'':t('  /  南 · 碑林','  /  S · Grove'));
    }
    const dest=r.doors[0]?.to;
    if(dest==='keeper')return r.quest==='offer'||r.quest==='restored'?t('靠近守旗人 · 接受任务','Approach the bannerman · Accept quest'):t('靠近守旗人 · 交付任务','Approach the bannerman · Turn in quest');
    if(dest==='gate')return t('穿过传送门 · 返回守旗人身边','Take the portal to the bannerman');
    return dest?t('前往金色信标 · ','Gold beacon · ')+name(dest):'';
  }
  const shortName=id=>t(...jobs[id]).split(' · ')[0];
  function allyPortrait(parent,id){
    const face=add(parent,'i','');
    face.className='ally-portrait '+id;
    face.setAttribute('aria-hidden','true');
  }
  function partyFrame(n){
    const el=add($('ruinsParty'),'div','');el.className='ally '+n.id;
    allyPortrait(el,n.id);
    const head=add(el,'div','');head.className='ally-head';
    const title=add(head,'b',''),skill=add(head,'span','');
    skill.className='ally-skill';
    const hp=add(el,'div','');hp.className='bar ally-hp';
    const fill=add(hp,'i',''),value=add(hp,'span','');
    const res=add(el,'div','');res.className='bar res '+n.resource;
    res.setAttribute('role','meter');res.setAttribute('aria-label',h.resName(n.resource));
    return {el,title,skill,hp,fill,value,res,resource:add(res,'i','')};
  }
  function setText(el,value){if(el.textContent!==value)el.textContent=value;}
  function partyHUD(n){
    const {el,title,skill,hp,fill,value,res,resource}=n.frame;
    setText(title,shortName(n.id));
    el.classList.toggle('down',!!n.dead);
    hp.classList.toggle('low',n.hp<n.maxHp*.35);
    hp.classList.toggle('warded',n.ward>0);
    fill.style.width=100*n.hp/n.maxHp+'%';
    setText(value,Math.ceil(100*n.hp/n.maxHp)+'%'+(n.ward>0?'  +'+Math.ceil(n.ward):''));
    const points=n.dead?0:Math.floor(n.res);
    resource.style.width=points+'%';
    if(res.ariaValueNow!==String(points))res.ariaValueNow=String(points);
    let text='',progress=0,color=0xffd859;
    if(n.dead){
      progress=(n.progress||0)/2;
      text=n.raised?t('倒地','Down'):t('扶起 ','Revive ')+Math.floor(progress*100)+'%';
    }else if(p.dead&&r.helper===n){
      progress=r.progress/2;text=t('救援 ','Rescue ')+Math.floor(progress*100)+'%';
    }else if(n.cast||n.spell?.until>r.time){
      const s=n.cast||n.spell,left=s.until-r.time;
      color=s.color;progress=n.cast?1-left/s.dur:left/s.dur;
      text=s.label;
      if(s.target===p||r.party.includes(s.target)&&s.target!==n)
        text=t('愈合','Heal')+' → '+(s.target===p?t('你','You'):shortName(s.target.id));
    }else if(n.id==='knight'&&r.combat){
      const held=g.enemies.filter(e=>!e.solo&&!e.immune&&e.kind!=='pin'&&target(e)===n).length;
      if(held)text=t('拉住 ','Holding ')+held;
    }
    setText(skill,text);
    skill.style.color='#'+color.toString(16).padStart(6,'0');
    skill.style.setProperty('--progress',Math.round(progress*100)+'%');
  }
  function hud(){
    const inPool=r.pools.some(o=>o.kind==='flower'&&dist(p,o)<=o.r);
    r.goalCast=r.song||r.flower||(!inPool&&r.drain);
    const alert=r.goalCast||inPool||p.dead;
    setText($('ruinsQuestTrack'),r.combat||r.entry||r.room==='gate'?'':r.quest==='clapper'?fragmentText():
      r.quest==='priest'?(r.done.well?t('大祭司已击败','High Priestess defeated'):t('击败大祭司','Defeat the High Priestess')):'');
    $('ruinsGoal').classList.toggle('hazard',!!alert);
    setText($('ruinsArea'),g.boss||alert?'':name(r.room));
    setText($('ruinsGoal'),goal(inPool)+(r.entry?' · '+retryText(r.retries):''));
    setText($('ruinsCue'),r.until>r.time&&r.message!==$('ruinsQuestTrack').textContent?r.message:'');
    for(const n of r.party)partyHUD(n);
  }
  function tick(dt){
    r.time+=dt;r.grace-=dt;
    if(r.gateAdds&&!r.second)prepareGateActors(r.gateAdds);
    if(r.wellAdds&&!r.done.well&&(r.room==='well'||!r.combat))prepareWellActors();
    // Lift the camera for combat until the player chooses their own pitch.
    if(ctl.pitch===r.autoPitch){
      const pitch=r.combat||r.song ? .55 : .29;
      ctl.pitch=r.autoPitch=ctl.pitch+(pitch-ctl.pitch)*(1-Math.exp(-5*dt));
    }else r.autoPitch=null;
    allies(dt);
    if(r.victory)clearRoom();
    else if(r.combat)battle(dt);
    else if(r.song)songTick(dt);
    else explore(dt);
    if(r.finished||g.state!=='playing')return;
    if(p.dead&&(r.rescued||!living().length||(r.down-=dt)<=0))return fail();
    hud();stage.draw(r);
  }
  return {get previewRig(){return stage.previewRig;},stream,backdrop:stage.backdrop,standalone,ready,migrate,path,cycleName,syncPath,openLobby,tierName,roomName:name,waveNotice,tick,leave,save,damage,killed,priority,upgrade,chosen,ending};
};
