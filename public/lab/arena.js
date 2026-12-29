'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const stage = $('arenaStage'), canvas = $('arenaCanvas'), status = $('arenaStatus');
  const toggle = $('motionToggle'), demo = $('skillDemo'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = true, disposed = false, dirty = true, selected = 'all', elapsed = 0, demoIndex = 0, autoSkills = true;
  let logMode = 'demo', follow = true, logDirty = true, ready = 0, updateView = () => {}, skillLogsOnly = false, unread = 0, logSerial = 0;
  const logs = {demo: [], live: []}, colors = {knight:'#e9b76a',ranger:'#8cceaa',mage:'#87bfea'};
  const shortNames = {knight:'骑士',ranger:'游侠',mage:'法师'};
  const stamp = seconds => `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
  function syncMotion() {toggle.textContent = paused ? '继续演示' : '暂停演示';toggle.setAttribute('aria-pressed',String(paused));}
  const matchesLog = entry => (selected==='all'||!entry.cls||entry.cls===selected) && (logMode!=='demo'||!skillLogsOnly||entry.label!=='普攻');
  function syncFollow() {
    $('logFollow').setAttribute('aria-pressed',String(follow));
    $('logFollow').textContent=follow?'跟随最新 ↓':unread?`新事件 +${unread} ↓`:'继续跟随 ↓';
  }
  function addLog(mode, entry) {
    entry.serial=++logSerial;entry.count=1;
    // Compact only repeated, actually triggered basic attacks. Active skills end a streak.
    const previous=entry.label==='普攻'?logs[mode].slice().reverse().find(e=>e.cls===entry.cls):null;
    if(previous?.label==='普攻'&&entry.at>=previous.at&&entry.at-previous.at<=3&&entry.at-(previous.lastAt??previous.at)<=1.5) {
      previous.count++;previous.lastAt=entry.at;previous.until=entry.time;
    } else {logs[mode].push(entry);if(logs[mode].length>(mode==='demo'?120:500))logs[mode].shift();}
    if(mode===logMode){logDirty=true;if(!follow&&matchesLog(entry))unread++;syncFollow();}
  }
  function drawLog(force=false) {
    if ((!logDirty&&!force)||(!follow&&!force)) return; logDirty=false;unread=0;syncFollow();
    const list=$('arenaLog'), scroll=$('logScroll'), top=scroll.scrollTop;
    const entries=logs[logMode].filter(matchesLog);
    const nodes=entries.map(e=>{
      const li=document.createElement('li'), time=document.createElement('time'), body=document.createElement('div');
      li.dataset.logId=String(e.serial);time.textContent=e.time;const label=document.createElement('span');label.className='log-tag';label.textContent=e.label;
      if(e.cls)label.style.color=colors[e.cls];const text=document.createElement('span');text.textContent=e.message;
      body.append(label,text);if(e.count>1){const count=document.createElement('b');count.className='log-repeat';count.textContent=`×${e.count}`;count.title=`${e.time}–${e.until}，实际释放 ${e.count} 次`;body.appendChild(count);}
      if(e.detail){const small=document.createElement('small');small.textContent=e.detail;body.appendChild(small);}
      li.append(time,body);return li;
    });
    if(!nodes.length){const li=document.createElement('li');li.className='log-empty';li.textContent=logMode==='demo'?'等待角色就绪，点击技能开始演示。':'等待可确认的测试进度；后台不包含逐次施法记录。';nodes.push(li);}
    list.replaceChildren(...nodes);$('logCount').textContent=String(entries.length).padStart(2,'0');
    scroll.scrollTop=follow?scroll.scrollHeight:top;
  }
  function setLogMode(mode) {
    logMode=mode;logDirty=true;
    $('demoLogTab').setAttribute('aria-pressed',String(mode==='demo'));$('liveLogTab').setAttribute('aria-pressed',String(mode==='live'));
    $('logContext').textContent=mode==='demo'?'与上方动作同步；展示释放与技能效果，不计算伤害或胜负。':'来自测试后台的状态、波次与结果。首次读取为当前快照；仅记录之后观测到的变化。';
    $('logSource').textContent=mode==='demo'?'SOURCE / 游戏技能演示':'SOURCE / 测试报告';$('logOptions').hidden=mode!=='demo';drawLog(true);
  }
  $('demoLogTab').addEventListener('click',()=>setLogMode('demo'));
  $('liveLogTab').addEventListener('click',()=>setLogMode('live'));
  function setFollow(value){follow=value;syncFollow();if(value){logDirty=true;drawLog();}}
  $('logFollow').addEventListener('click',()=>setFollow(!follow));
  $('logScroll').addEventListener('scroll',()=>{const el=$('logScroll');if(follow&&el.scrollHeight-el.clientHeight-el.scrollTop>30)setFollow(false);},{passive:true});
  $('logSkillsOnly').addEventListener('click',()=>{skillLogsOnly=!skillLogsOnly;$('logSkillsOnly').setAttribute('aria-pressed',String(skillLogsOnly));$('logSkillsOnly').textContent=skillLogsOnly?'仅技能':'全部事件';drawLog(true);});
  function select(cls) {
    selected=cls;dirty=true;logDirty=true;
    if(ready===3&&cls!=='all')fitControls(cls);
    document.querySelectorAll('[data-hero]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.hero===cls)));
    document.querySelectorAll('[data-member]').forEach(el=>el.classList.toggle('is-muted',cls!=='all'&&el.dataset.member!==cls));
    const member=document.querySelector(`[data-member="${cls}"]`),roster=$('partyRoster');
    if(member&&roster.scrollWidth>roster.clientWidth)roster.scrollLeft=member.getBoundingClientRect().left-roster.getBoundingClientRect().left+roster.scrollLeft-10;
    updateView();drawLog(true);
  }
  function activate(cls) {const filter=$('classFilter');filter.value=cls;filter.dispatchEvent(new Event('change'));}
  document.querySelectorAll('[data-hero]').forEach(b=>b.addEventListener('click',()=>activate(b.dataset.hero)));
  window.addEventListener('timeline-class',e=>select(e.detail));
  // Only observed report fields enter the real feed. No inference of casts, hits, bosses or rewards.
  const observed = new Map();
  window.addEventListener('timeline-report',e=>receiveReport(e.detail));
  function receiveReport(report) {
    if(!report?.stages)return;
    if(report.campaign?.jobs?.length){
      const batch=report.campaign;
      for(const [i,j] of batch.jobs.entries()){
        const r=j.result,id=[batch.hash,j.profile,j.stage,j.cls,j.seed].join('/');
        const state=r?.stop||(i===batch.current?batch.status:'pending');
        const signature=[state,r?.end,r?.hp,r?.seconds].join('/');
        if(state==='pending'||observed.get(id)===signature)continue;
        const result=({target:'通过',death:'阵亡',timeout:'超时',running:'采样中',interrupted:'中断'})[state];
        const stage=CampaignLab.titles[j.stage],profile=({empty:'空装',stage:'阶段配装',high:'高阶配装'})[j.profile];
        const message=[shortNames[j.cls],stage,result,r&&CampaignLab.location(r.end)].filter(Boolean).join(' · ');
        const detail=[profile,'种子 '+j.seed,r&&stamp(r.seconds)].filter(Boolean).join(' · ');
        const time=new Date(batch.updated).toLocaleTimeString('zh-CN',{timeZone:'UTC',hour12:false});
        addLog('live',{cls:j.cls,time,label:observed.has(id)?'进度':'快照',message,detail:detail+' · 批次更新时间 UTC'});
        observed.set(id,signature);
      }
      drawLog();
      return;
    }
    const states={pending:'待开始',running:'进行中',complete:'已结束',failed:'失败',interrupted:'已中断',incomplete:'未完整结束'};
    for(const [key,stage] of Object.entries(report.stages))for(const j of stage.jobs||[]){
      const id=`${key}/${j.cls}/${j.seed}`,old=observed.get(id),active=j.status==='running',live=active?j.live:null;
      const current={status:j.status,wave:live?.wave??j.wave,hp:live?.hp??j.hp,kills:live?.kills??j.kills,stop:j.stopReason,updated:j.liveUpdatedAt};
      const changed=old&&['status','wave','kills','hp','stop'].some(k=>current[k]!==old[k]);
      if(!old||changed){
        const phase={baseline:'基线',validation:'候选验证','realtime-validation':'正常时钟'}[key]||'实验';
        const result=j.stopReason==='death'?'死亡':j.stopReason==='target'?'完成目标':states[j.status]||j.status;
        const wave=current.wave?`W${current.wave}`:'未入场';
        const message=`${shortNames[j.cls]||j.cls} · ${wave} · ${result}`;
        const parts=[`${phase} / 种子 ${j.seed}`,current.hp!==undefined?`生命 ${Math.round(current.hp)} HP`:'',current.kills!==undefined?`击杀 ${current.kills}`:'',report.dataSource==='snapshot'?'备用快照':!old?'首次读取快照':'观测更新'].filter(Boolean);
        // This is observation time, not a fabricated timestamp for the underlying battle event.
        const time=new Date(report.generatedAt).toLocaleTimeString('zh-CN',{timeZone:'UTC',hour12:false});
        addLog('live',{cls:j.cls,time,label:!old?'快照':'进度',message,detail:parts.join(' · ')+' · UTC观测时间'});
      }
      observed.set(id,current);
    }
    drawLog();
  }
  if(window.timelineLatestReport)receiveReport(window.timelineLatestReport);
  $('autoSkills').addEventListener('click',()=>{autoSkills=!autoSkills;$('autoSkills').setAttribute('aria-pressed',String(autoSkills));$('autoSkills').textContent=autoSkills?'自动技能 · 开':'自动技能 · 关';});
  syncMotion();drawLog();
  let renderer;
  try {
    if(!window.THREE||!window.buildUpgradedModel||!window.cloneUpgradedModel||!window.animateModel||!window.HeroGear||!window.ArenaGameAnimation)throw Error('3D dependencies unavailable');
    renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  } catch(e) {
    stage.classList.add('failed');status.textContent='3D 展示暂不可用，实测日志与数据报告仍可使用。';toggle.hidden=true;demo.hidden=true;return;
  }
  const T=THREE, scene=new T.Scene(), camera=new T.PerspectiveCamera(32,1,.1,120);
  const actors=[], resources=new Set();const own=x=>(resources.add(x),x);
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputEncoding=T.LinearEncoding;
  renderer.toneMapping=T.NoToneMapping;renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene.add(new T.HemisphereLight(0xfff7ea,0xb4b7dc,.49));
  const key=new T.DirectionalLight(0xfff3df,.5);key.position.set(-4,8,6);key.castShadow=true;
  key.shadow.mapSize.set(768,768);Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8});key.shadow.normalBias=.035;scene.add(key);
  const rim=new T.DirectionalLight(0xffffff,.16);rim.position.set(3,4,-4);scene.add(rim);
  const ground=new T.Mesh(own(new T.PlaneGeometry(60,60)),own(new T.MeshStandardMaterial({color:0x17251b,roughness:.94,metalness:.05})));
  ground.rotation.x=-Math.PI/2;ground.position.y=-.03;ground.receiveShadow=true;scene.add(ground);
  const grid=new T.GridHelper(50,50,0x32473c,0x24362f);grid.position.y=-.02;grid.material.transparent=true;grid.material.opacity=.45;scene.add(grid);own(grid.geometry);own(grid.material);
  scene.fog=new T.FogExp2(0x131c1b,.045);
  const configs=[{cls:'knight',x:-3.35,color:0xe9b76a},{cls:'ranger',x:0,color:0x8cceaa},{cls:'mage',x:3.35,color:0x87bfea}];
  function render(){
    if(disposed)return;
    for(const a of actors)a.fx(a.group.visible?a.player.rig:null,elapsed,false);
    renderer.render(scene,camera);
  }
  function equipPreview(actor){
    const p=actor.player,style=p.rig.outfit.weapon;
    p.gear={worn:{weapon:{style}}};
    p.ravenBow=false;
    p.talents=style==='twinfang'?[0,4]:[0,0];
    actor.hud.dataset.weapon=style;
    actor.hud.dataset.temper=p.rig.temperLevel;
    dirty=true;
  }
  function fitControls(cls){
    const actor=actors.find(a=>a.cls===cls);
    if(!actor)return;
    const rig=actor.player.rig;
    $('fitHero').value=cls;
    $('fitMore').href='./models.html#'+cls;
    $('fitShield').parentElement.hidden=cls!=='knight';
    for(const slot of ['weapon','shield']){
      if(slot==='shield'&&cls!=='knight')continue;
      const input=$(slot==='weapon'?'fitWeapon':'fitShield');
      input.replaceChildren(...HeroGear.labOptions(cls,slot).map(id=>new Option(HeroGear.labName(id)[0],id)));
      input.value=rig.outfit[slot];
      input.onchange=()=>{
        HeroGear.labWear(rig,{...rig.outfit,[slot]:input.value},rig.temperLevel);
        equipPreview(actor);fitControls(cls);
      };
    }
    $('fitShield').disabled=rig.outfit.weapon==='greatblade';
    $('fitLevel').value=rig.temperLevel;
    $('fitLevel').onchange=()=>{
      HeroGear.labWear(rig,rig.outfit,Number($('fitLevel').value));equipPreview(actor);
    };
  }
  function onAction(a,event) {
    const slot=event.slot,def=a.player.def;
    if(event.phase==='castDone') {
      if(!event.channel) a.actionUntil=elapsed+def.atkDur;
      addLog('demo',{cls:a.cls,time:stamp(elapsed),at:elapsed,label:'施法',message:`${shortNames[a.cls]} · ${event.name} · ${event.channel?'引导结束':'读条完成'}`});return;}
    // Keep an existing game animation legible before the next automatic action.
    // This only schedules the preview; skill duration and game cooldowns are unchanged.
    a.actionUntil=elapsed+def.atkDur;
    a.lastSlot=slot;a.lastName=event.name;a.casts++;stage.dataset.lastSkill=a.cls;stage.dataset.skillCount=String(actors.reduce((n,x)=>n+x.casts,0));
    const desc=slot==='atk'?def.atkDesc:slot==='u'?def.ult.desc:def.skills[slot==='q'?0:1].desc;
    addLog('demo',{cls:a.cls,time:stamp(elapsed),at:elapsed,label:slot==='atk'?'普攻':'技能',message:`${shortNames[a.cls]}释放「${event.name}」`,detail:desc});
    status.textContent=`${def.name} / ${event.name}`;dirty=true;
  }
  try {
    for(const [i,c] of configs.entries()){
      const group=new T.Group();group.position.x=c.x;// Face attacks across the viewport, so real projectiles do not fly into the camera.
      group.rotation.y=c.cls==='mage'?.45:.78;scene.add(group);
      const actor={...c,group,casts:0,lastSlot:null,lastName:'待机',buttons:[],engine:null,player:null};
      const engine=ArenaGameAnimation.create(group,event=>onAction(actor,event));
      actor.engine=engine;actor.player=engine.makeActor(c.cls);
      // Scale the whole game rig including hand slots and props; never normalize the raw mesh alone.
      group.scale.setScalar(1.5);
      const ring=new T.Mesh(new T.RingGeometry(.72,.74,64),new T.MeshBasicMaterial({color:c.color,transparent:true,opacity:.4,side:T.DoubleSide}));
      ring.rotation.x=-Math.PI/2;ring.position.y=.005;group.add(ring);actor.ring=ring;
      const root=document.querySelector(`[data-member="${c.cls}"]`),slots=root.querySelector('.skill-slots'),def=actor.player.def;
      actor.hud=root;actor.state=root.querySelector('.member-state');actor.meter=root.querySelector('.member-meter i');
      actor.mode=root.querySelector('.member-mode');actor.clock=root.querySelector('.member-clock');actor.progress=root.querySelector('.member-meter');
      actor.progress.setAttribute('role','progressbar');actor.progress.setAttribute('aria-valuemin','0');actor.progress.setAttribute('aria-valuemax','100');
      ['atk','q','e','u'].forEach((slot,index)=>{
        const data=slot==='atk'?{name:def.atkName,desc:def.atkDesc,cd:def.atkCd}:slot==='u'?def.ult:def.skills[slot==='q'?0:1];
        const button=document.createElement('button');button.type='button';button.dataset.slot=slot;button.title=`${data.name} · ${data.desc} · 冷却 ${data.cd} 秒`;
        const hotkey=document.createElement('small');hotkey.textContent=index+1;const text=document.createElement('span');text.textContent=data.name;const cd=document.createElement('b');cd.textContent='就绪';button.append(hotkey,text,cd);
        button.addEventListener('click',()=>{activate(c.cls);paused=false;syncMotion();engine.trigger(actor.player,slot);});slots.appendChild(button);actor.buttons.push({slot,button,cd,max:data.cd});
      });
      actor.fx=HeroGear.weaponEffects(scene);
      HeroGear.labRestore(actor.player.rig);equipPreview(actor);
      actor.next=.7+i*.15;actor.nextSkill=3+i*1.6;actor.skillIndex=0;actor.actionUntil=0;actors.push(actor);
    }
    for(let level=0;level<=RunGear.costs.length;level++)$('fitLevel').add(new Option('+'+level,level));
    $('fitHero').onchange=()=>{fitControls($('fitHero').value);activate($('fitHero').value);};
    fitControls('knight');$('labFit').hidden=false;
    window.addEventListener('pageshow',e=>{
      if(!e.persisted)return;
      for(const a of actors){HeroGear.labRestore(a.player.rig);equipPreview(a);}
      fitControls($('fitHero').value);
    });
    ready=3;stage.dataset.ready='3';addLog('demo',{time:'00:00',label:'系统',message:'三职业已就绪',detail:'复用游戏技能与骨骼；本区无限资源展示，不产出实测伤害。'});status.textContent='游戏原速普攻 · 点击技能释放';dirty=true;
  } catch(error) {
    console.error(error);stage.dataset.failed='true';status.textContent='模型加载失败，实测进度仍可查看。';
    toggle.hidden=true;demo.hidden=true;
  }
  function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;
    const mobile=w<450,focus=mobile&&selected!=='all'?actors.find(a=>a.cls===selected):null;for(const a of actors)a.group.visible=!focus||a===focus;camera.position.set((focus?.x||0)+.7,mobile?5:4.6,focus?8.9:Math.max(mobile?17.2:11.5,17/camera.aspect));camera.lookAt(focus?.x||0,focus?1.29:1.1,.4);camera.updateProjectionMatrix();dirty=true;render();}
  updateView=resize;const ro=new ResizeObserver(resize);ro.observe(stage);
  const io=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;dirty=true;});io.observe(stage);
  const ray=new T.Raycaster(),pointer=new T.Vector2();
  canvas.addEventListener('click',event=>{const r=canvas.getBoundingClientRect();pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);ray.setFromCamera(pointer,camera);
    const pickable=[];for(const a of actors)if(a.group.visible)a.player.root.traverseVisible(o=>{if(o.isMesh&&o!==a.player.shield)pickable.push(o);});const hit=ray.intersectObjects(pickable,false)[0];if(hit)for(let node=hit.object;node;node=node.parent){const a=actors.find(a=>a.group===node);if(a){activate(a.cls);break;}}});
  toggle.addEventListener('click',()=>{paused=!paused;dirty=true;syncMotion();});
  demo.addEventListener('click',()=>{const a=selected==='all'?actors[demoIndex++%Math.max(1,actors.length)]:actors.find(a=>a.cls===selected);if(!a)return;paused=false;syncMotion();a.engine.trigger(a.player,'q');});
  reduced.addEventListener('change',e=>{paused=e.matches;dirty=true;syncMotion();});
  let last=performance.now(),renderedAt=0,hudAt=0,accumulated=0;
  function frame(now){
    if(disposed)return;requestAnimationFrame(frame);const dt=Math.min(.1,(now-last)/1000);last=now;
    drawLog();if(!visible||document.hidden||(paused&&!dirty))return;
    if(!paused)accumulated+=dt;if(!dirty&&now-renderedAt<1000/30)return;const step=paused?0:Math.min(.15,accumulated);accumulated=0;if(!paused)elapsed+=step;renderedAt=now;const forceHUD=dirty;dirty=false;
    for(const a of actors){const p=a.player,enabled=selected==='all'||selected===a.cls;
      if(!paused&&autoSkills&&enabled&&elapsed>=a.nextSkill&&elapsed>=a.actionUntil){const order=['q','e','u'];for(let n=0;n<3;n++){const index=(a.skillIndex+n)%3;if(a.engine.trigger(p,order[index])){a.skillIndex=(index+1)%3;a.nextSkill=elapsed+3;break;}}}
      if(!paused&&ready===3&&elapsed>=a.next&&enabled&&elapsed>=a.actionUntil){if(a.engine.trigger(p,'atk'))a.next=elapsed+p.def.atkCd;}
      a.engine.update(p,step,elapsed);a.ring.material.opacity=enabled?.5:.1;
      if(forceHUD||now-hudAt>90){
        a.state.textContent=paused?'已暂停':!enabled?'待机':p.casting?(p.cast.chan?'引导中':'读条中'):p.spinUltT>0?'旋风斩':p.wallT>0?'盾墙中':p.atkT>0?a.lastName:'准备出手';
        let mode='普攻冷却',left=p.cds.atk,progress=1-left/p.def.atkCd;
        if(p.casting){mode=p.def.ult.name+(p.cast.chan?' · 引导':' · 读条');left=Math.max(0,p.cast.dur-p.cast.t);progress=p.cast.t/p.cast.dur;}
        else if(p.spinUltT>0){mode=p.def.ult.name+' · 持续';left=p.spinUltT;progress=left/p.def.ult.dur;}
        else if(p.wallT>0){mode=p.def.skills[1].name+' · 护盾';left=p.wallT;progress=left/3;}
        a.mode.textContent=mode;a.clock.textContent=left>.05?left.toFixed(1)+'s':'就绪';
        progress=Math.max(0,Math.min(1,progress));a.meter.style.transform=`scaleX(${progress})`;
        a.progress.setAttribute('aria-label',p.def.name+' '+mode);a.progress.setAttribute('aria-valuenow',String(Math.round(progress*100)));
        for(const b of a.buttons){const left=p.cds[b.slot];b.cd.textContent=left>.05?left.toFixed(1)+'s':'就绪';b.button.disabled=left>.05||!!p.cast||p.spinUltT>0;b.button.style.setProperty('--cooldown',`${Math.min(100,left/b.max*100)}%`);}
      }
    }
    if(now-hudAt>90)hudAt=now;render();
  }
  requestAnimationFrame(frame);resize();
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;syncMotion();status.textContent='3D 渲染已暂停，实测日志继续同步。';});
  window.addEventListener('pagehide',event=>{if(event.persisted)return;disposed=true;ro.disconnect();io.disconnect();for(const a of actors)a.engine.dispose();for(const r of resources)r.dispose();renderer.dispose();},{once:true});
})();
