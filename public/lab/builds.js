'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const specs={knight:['圣骑士','狂战士'],ranger:['神射手','刺客'],mage:['白袍法师','术士']};
  const boons=['疾风之手','奥术沙漏','铁石之躯'];
  const sum=(rows,k)=>rows.reduce((n,r)=>n+r[k],0);
  const duration=n=>Number.isFinite(n)?n.toFixed(1)+' 秒':'—';
  const wins=rows=>rows.filter(r=>r.stop==='target');
  function table(id,head,rows){
    const el=$(id);
    el.replaceChildren();
    const header=el.createTHead().insertRow(),body=el.createTBody();
    for(const h of head){
      const th=document.createElement('th');th.scope='col';th.textContent=h;header.append(th);
    }
    for(const row of rows){
      const tr=body.insertRow(),th=document.createElement('th');
      th.scope='row';th.textContent=row[0];tr.append(th);
      for(const v of row.slice(1))tr.insertCell().textContent=v;
    }
  }
  function render(data){
    const runs=data.runs.map(run=>run.rows.map(values=>Object.fromEntries(data.fields.map((k,i)=>[k,values[i]]))));
    $('buildBadge').textContent='调整前后各 '+runs[0].length+' 场 · '+data.seeds.length+' 组种子';
    let savedMode='standard';
    function draw(){
      const cls=$('buildClass').value,gear=$('buildGear').value,band=$('buildWave').value;
      const boss=band==='boss',mode=$('buildMode');
      if(!mode.disabled)savedMode=mode.value;
      mode.disabled=boss;
      mode.value=boss?'standard':savedMode;
      const stream=mode.value==='stream';
      const boon=cls==='mage'?2:0;
      const selected=r=>r.cls===cls&&r.profile===gear&&r.boon===boon&&r.forge===(gear==='empty'?0:3);
      const matches=r=>selected(r)&&r.stream===stream&&(boss?r.start%5===0:r.start%5!==0&&(r.start>=38)===(band==='late'));
      const paired=(label,filter,values)=>runs.map((run,i)=>[label,i?'调整后':'调整前',...values(run.filter(filter))]);
      const summary=rows=>{
        const ok=wins(rows);
        return [ok.length+'/'+rows.length,duration(sum(ok,'seconds')/ok.length),Math.round(sum(rows,'damage')/rows.length)];
      };
      $('buildStatus').textContent='种子 '+data.seeds.join(' / ')+' · 每版 '+runs[0].filter(matches).length+' 场 · '+boons[boon]+
        (boss?' · 第 20 / 25 / 30 / 35 / 40 / 45 波，首领固定标准模式':' · 两种进阶均为主系 8 点、副系 1 点');
      const names=['零天赋',...specs[cls]];
      const base=['方案','版本','通关','清波均时','场均承伤'];
      table('buildMetrics',[...base,'大招占比','后撤','长撤','站定',boss?'转阶段次数':'场均峰值敌数'],
        ['none','left','right'].flatMap((branch,i)=>paired(names[i],r=>matches(r)&&r.branch===branch,rows=>{
          const share=(k,d='active')=>(100*sum(rows,k)/sum(rows,d)).toFixed(1)+'%';
          return [...summary(rows),share('ultimate','output'),share('retreat'),share('sustained'),share('standing'),boss?sum(rows,'phases'):(sum(rows,'peak')/rows.length).toFixed(1)];
        })));
      table('buildEvents',['波次','版本','通关','转阶段','拦截成功 / 出现','拦截均时','复生次数','复生均时','击败 / 接战','接战均时'],
        [20,25,30,35,40,45].flatMap(w=>paired('W'+w,r=>selected(r)&&r.start===w,rows=>{
          const mean=(ticks,completed)=>{
            const ok=rows.filter(r=>r[completed]);
            return duration(sum(ok,ticks)*data.stepMs/1000/ok.length);
          };
          return [summary(rows)[0],sum(rows,'phases'),sum(rows,'intercepts')+'/'+rows.filter(r=>r.runner).length,
            mean('runner','intercepts'),sum(rows,'revivals'),mean('revive','revivals'),
            sum(rows,'championKills')+'/'+sum(rows,'champions'),mean('champion','championKills')];
        })));
      table('buildBoons',base,boons.flatMap((name,i)=>[0,3].flatMap(forge=>paired(name+' +'+forge,
        r=>r.cls===cls&&r.branch==='none'&&r.profile==='bossLoot'&&!r.stream&&[38,41].includes(r.start)&&r.boon===i&&r.forge===forge,summary))));
      const route=data.journeys?.filter(r=>r.cls===cls);
      if(route?.length){
        const stages={day:'一周目',normal:'普通副本',dusk:'二周目',heroic:'英雄副本',blood:'三周目',epic:'史诗副本',endless:'无尽'};
        table('buildJourney',['阶段','尝试','种子','刷怪','入场天赋','末波 GS','结果','后段普通波后撤'],
          route.map(r=>{
            const active=sum(r.late,'active');
            return [stages[r.stage],r.attempt+1,r.seed,r.stage==='endless'&&r.stream?'持续增援':'标准',r.ranks.join(' / '),r.gs??'—',
              (r.wave?'W'+r.wave+' · ':'')+({target:'达标',death:'阵亡',timeout:'超时'})[r.stop],
              active?(100*sum(r.late,'retreat')/active).toFixed(1)+'%':'—'];
          }));
        $('freshBuild').hidden=false;
      }
      $('buildReport').hidden=false;
    }
    $('builds').addEventListener('change',draw);
    $('buildWave').addEventListener('change',()=>{$('buildBoss').open=$('buildWave').value==='boss';});
    window.addEventListener('timeline-class',({detail})=>{if(specs[detail]){$('buildClass').value=detail;draw();}});
    draw();
  }
  fetch('./builds.json',{cache:'no-cache'}).then(r=>r.json()).then(render).catch(()=>{
    $('buildBadge').textContent='样本未载入';
    $('buildStatus').textContent='天赋对照数据暂不可用，请刷新重试。';
  });
})();
