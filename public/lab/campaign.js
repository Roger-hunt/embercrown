'use strict';
window.CampaignLab=(()=>{
  const $=id=>document.getElementById(id);
  const titles={day:'一周目',dusk:'二周目',blood:'三周目',endless:'无尽',normal:'普通',heroic:'英雄',epic:'史诗',legendary:'传说'};
  const cls={knight:'骑士',ranger:'游侠',mage:'法师'};
  const rooms={gate:'入口',court:'庭院',hall:'回廊',east:'东庭',west:'西庭',tower:'钟楼',stairs:'长阶',well:'月井'};
  const moves={quake:'震波',slam:'重锤',gaze:'凝视',echo:'追闪',cut:'断门斩',cross:'返刃',pin:'魂钉',song:'挽歌',flower:'点名'};
  const sets={base:'赤誓',dawn:'曜阳',frost:'星霜',jade:'翠羽',plate:'白枝卫队',leather:'逐月猎手',cloth:'沉星祭司'};
  const slots={weapon:'武器',headwear:'头饰',shield:'盾牌',armor:'护甲',cape:'披风'};
  const affixes={keen:'锐利',fierce:'凶猛',execution:'处决'};
  const names={ogre:'食人魔',lich:'巫妖',blackKnight:'黑骑士',captain:'卫队长',singer:'咏者',seraya:'瑟芮娅'};
  const location=x=>rooms[x]||'W'+x;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const settled=jobs=>jobs.filter(j=>j.result&&j.result.stop!=='timeout');
  const wins=jobs=>jobs.filter(j=>j.result?.stop==='target').length;
  const seconds=n=>Number.isFinite(n)?n.toFixed(1)+'s':'—';
  function middle(values){
    const s=values.filter(Number.isFinite).sort((a,b)=>a-b),i=Math.floor(s.length/2);
    return s.length%2?s[i]:(s[i]+s[i-1])/2;
  }
  const median=values=>seconds(middle(values));
  function compare(filter){
    const rows=report.jobs.filter(j=>j.stage===selected&&(filter==='all'||j.cls===filter));
    const view=$('gearCompare');
    view.replaceChildren();
    for(const opt of profile.options){
      const group=rows.filter(j=>j.profile===opt.value);
      if(!group.length)continue;
      const pass=group.filter(j=>j.result?.stop==='target');
      const duration=middle(pass.map(j=>j.result.seconds));
      const at=Number.isFinite(duration)?Math.round(duration):null;
      const button=document.createElement('button');
      button.type='button';
      button.dataset.profile=opt.value;
      button.setAttribute('aria-pressed',String(profile.value===opt.value));
      const title=document.createElement('strong');
      title.textContent=opt.textContent+' · '+pass.length+'/'+settled(group).length;
      button.append(title,document.createTextNode('通关中位 '+(at===null?'—':Math.floor(at/60)+'分'+String(at%60).padStart(2,'0')+'秒')));
      button.onclick=()=>{
        profile.value=opt.value;
        render();
        view.querySelector('[aria-pressed=true]').focus({preventScroll:true});
      };
      view.appendChild(button);
    }
    view.hidden=view.children.length<2;
  }
  function table(id,title,headers,rows){
    $(id).innerHTML='<caption>'+esc(title)+'</caption><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+
      '</tr></thead><tbody>'+(rows.join('')||'<tr><td colspan="'+headers.length+'">等待样本</td></tr>')+'</tbody>';
  }
  let report,selected='day',url;
  const grid=$('stageGrid'),profile=$('loadoutFilter');
  const segments=$('segments');
  function showPoint(el){
    if(!el?.dataset.value)return;
    segments.querySelector('.current')?.classList.remove('current');
    el.classList.add('current');
    $('routeValue').textContent=el.dataset.value;
  }
  for(const type of ['focusin','pointerover','click']){
    segments.addEventListener(type,e=>showPoint(e.target.closest('button')));
  }
  function chart(done,dungeon){
    $('routeChart').hidden=!done.some(j=>j.result.points.length);
    if($('routeChart').hidden)return;
    const points=done.flatMap(j=>j.result.points);
    const max=Math.max(1,...points.map(p=>p.seconds));
    const length=dungeon?7:done[0].until;
    const cols=dungeon?['gate','court','west','east','tower','stairs','well']:Array.from({length},(_,i)=>i+1);
    const key=segments.querySelector('.current')?.dataset.key;
    const focused=segments.contains(document.activeElement);
    const header=cols.map(loc=>'<small>'+esc(location(loc))+'</small>').join('');
    segments.style.setProperty('--n',cols.length);
    segments.style.minWidth=(100+cols.length*(dungeon?54:29))+'px';
    let peak=0,best;
    const rows=done.map(j=>{
      const label=cls[j.cls]+' · '+j.seed;
      const cells=cols.map(loc=>{
        const point=j.result.points.find(p=>(p.wave??p.room)===loc);
        if(!point)return '<span></span>';
        const id=[j.profile,j.stage,j.cls,j.seed,loc].join('-');
        const detail=[label,location(loc),seconds(point.seconds),point.cleared?'通过':j.result.stop==='timeout'?'超时':'阵亡'];
        if(!dungeon)detail.push('生命 '+point.hp);
        const value=esc(detail.join('　'));
        if(point.seconds>peak){peak=point.seconds;best=id;}
        const state=point.cleared?'':j.result.stop;
        return `<button type="button" class="${esc(state)}" data-key="${esc(id)}" aria-label="${value}" data-value="${value}">
          <i style="height:${Math.max(4,Math.round(point.seconds/max*100))}%"></i></button>`;
      }).join('');
      return `<div style="--c:var(--${j.cls})"><b>${esc(label)}</b>${cells}</div>`;
    });
    segments.innerHTML='<div><small>职业 · 种子</small>'+header+'</div>'+rows.join('');
    const buttons=Array.from(segments.querySelectorAll('button'));
    const current=buttons.find(b=>b.dataset.key===key)||buttons.find(b=>b.dataset.key===best)||buttons[0];
    showPoint(current);
    if(focused)current.focus({preventScroll:true});
    $('routeTitle').textContent=dungeon?'逐房间战斗耗时':'逐波耗时';
    $('routeNote').textContent='选择柱条查看单段耗时。橙色为阵亡前耗时，空白为未到达。'+(dungeon?'总时长另含探索与试钟。':'单波含开场和首领登场，生命取该波结束时的读数。');
  }
  function render(){
    if(!report)return;
    const filter=$('classFilter').value;
    const jobs=report.jobs.filter(j=>j.profile===profile.value&&(filter==='all'||j.cls===filter));
    const stages=Object.keys(titles).filter(stage=>jobs.some(j=>j.stage===stage));
    if(!stages.includes(selected))selected=stages[0];
    const active=document.activeElement?.dataset.stage;
    grid.innerHTML=stages.map(stage=>{
      const group=jobs.filter(j=>j.stage===stage),n=settled(group).length;
      const mode=group[0].mode==='arena'?group[0].until+' 波':'眠月遗迹';
      const dots=group.map(j=>'<i class="'+esc(j.result?.stop)+'"></i>').join('');
      return `<button type="button" data-stage="${stage}" aria-pressed="${stage===selected}">
        <span>${titles[stage]}</span><b>${wins(group)}/${n}</b><small>${esc(mode)} · ${group.filter(j=>j.result).length}/${group.length} 已跑</small>
        <span class="dots" aria-hidden="true">${dots}</span></button>`;
    }).join('');
    if(active)Array.from(grid.children).find(b=>b.dataset.stage===active)?.focus({preventScroll:true});
    const stage=jobs.filter(j=>j.stage===selected),done=stage.filter(j=>j.result),count=settled(stage).length;
    const dungeon=stage[0]?.mode==='ruins';
    compare(filter);
    chart(done,dungeon);
    $('stageNote').textContent='每格显示通过局数 / 有效局数。绿色通过，橙色阵亡，紫色超时，灰色待测。超时不计入通过率。';
    $('stageTitle').textContent=titles[selected]+(dungeon?' · 眠月遗迹':' · 竞技场');
    $('stageResult').textContent='通过 '+wins(done)+' / '+count+(count?'（'+Math.round(wins(done)*100/count)+'%）':'')+'　超时 '+(done.length-count);
    const byClass=Object.keys(cls).filter(k=>stage.some(j=>j.cls===k));
    const locations=dungeon?['court','tower','well']:Array.from({length:Math.floor((stage[0]?.until||0)/5)},(_,i)=>(i+1)*5);
    const metrics=[];
    for(const k of byClass){
      const runs=done.filter(j=>j.cls===k).map(j=>j.result);
      for(const loc of locations){
        const points=runs.flatMap(r=>r.points.filter(p=>(p.wave??p.room)===loc&&p.cleared));
        const bosses=runs.flatMap(r=>r.bosses.filter(b=>b.location===loc));
        const kills=bosses.filter(b=>Number.isFinite(b.kill));
        const enraged=bosses.filter(b=>b.enraged).length;
        const rage=!dungeon&&loc>=15&&bosses.length?Math.round(enraged*100/bosses.length)+'%':'—';
        metrics.push(`<tr><th style="--c:var(--${k})" scope="row">${cls[k]}</th><td>${location(loc)}　${names[bosses[0]?.id]||''}</td>
          <td>${points.length}</td><td>${median(points.map(p=>p.seconds))}</td><td>${kills.length} / ${bosses.length}</td>
          <td>${median(kills.map(b=>b.kill))}</td><td>${rage}</td></tr>`);
      }
    }
    table('bossMetrics','首领战 · 耗时中位数',['职业','位置','通过次数','清场','击杀 / 遭遇','击杀耗时','狂暴率'],metrics);
    $('bossNote').textContent='清场只计通过的'+(dungeon?'房间。':'波次，含登场演出。')+'击杀耗时从首领可攻击起算。缺少数据或不适用的指标显示为 —。';
    const rows=done.map(({cls:k,seed,result:r})=>{
      const end=({death:'阵亡',target:'通过',timeout:'超时'})[r.stop];
      const events=Object.entries(r.events).map(([id,n])=>{
        if(id==='pin')return '破钉 '+esc(r.pinsBroken)+'/'+esc(n);
        if(id==='song')return '避开挽歌 '+esc(r.songsAvoided)+'/'+esc(n);
        return esc(moves[id])+' ×'+esc(n);
      }).join(' · ');
      return `<tr><th style="--c:var(--${k})" scope="row">${cls[k]} · ${esc(seed)}</th>
        <td class="${esc(r.stop)}">${end} · ${esc(location(r.end))}</td><td>${seconds(r.seconds)}</td>
        <td>${esc(r.boons.join(' / '))||'—'}</td><td>${events||'—'}</td>${dungeon?'<td>'+Math.round(r.share*100)+'%</td><td>'+esc(r.rescues)+'</td>':''}</tr>`;
    });
    table('runMetrics','逐局结果',['职业 / 种子','终点','总时长','祝福','机制触发',...dungeon?['玩家伤害占比','救援']:[]],rows);
    $('methodText').textContent='每局独立起步，按 50 毫秒步长运行浏览器战斗逻辑。通关中位耗时仅统计成功局。每 100 毫秒决策一次，跳过波间等待，不自动换装。竞技场以 180 秒为单波采样上限，单局最多 30 分钟。副本跳过可选支线，祝福选第一项。固定配装用于比较，结果仅代表此机器人策略。';
    $('loadoutText').replaceChildren();
    for(const k of byClass){
      const first=done.find(j=>j.cls===k)?.result;
      if(!first)continue;
      const counts={},pieces=first.loadout.map(item=>{
        if(item.set)counts[item.set]=(counts[item.set]||0)+1;
        return slots[item.slot]+' '+item.rank+'阶 +'+item.level+' '+(affixes[item.affix]||item.affix);
      });
      const bonus=Object.entries(counts).filter(([,n])=>n>=2).map(([s,n])=>sets[s]+' '+n+' 件');
      const line=document.createElement('p');
      line.textContent=[cls[k],pieces.join('，')||'空装',...bonus].join(' · ');
      $('loadoutText').appendChild(line);
    }
  }
  function update(data){
    if(!data?.jobs?.length){
      report=null;
      $('campaignStatus').textContent='暂无 P2 样本，历史对照仍可查看。';
      $('arenaBadge').textContent='P2 待采样';
      $('campaignData').hidden=true;
      return;
    }
    $('campaignData').hidden=false;
    const n=data.jobs.filter(j=>j.result).length,total=data.jobs.length;
    const current=data.jobs[data.current],stale=Date.now()-Date.parse(data.updated)>90000;
    const status=data.status==='complete'?'已完成':data.status==='interrupted'?'已中断':stale?'进度未更新':'正在采样';
    const badge=status+' · '+n+' / '+total+' 局';
    $('arenaBadge').textContent=badge;
    $('campaignStatus').innerHTML='<strong>'+badge+'</strong><span>'+esc(current?titles[current.stage]+' · '+cls[current.cls]+' · 种子 '+current.seed:'固定步长 · '+data.stepMs+' ms')+'</span>';
    $('runProgress').firstElementChild.style.width=n*100/total+'%';
    if(report?.updated===data.updated&&report.hash===data.hash)return;
    report=data;
    const profiles=new Set(report.jobs.map(j=>j.profile));
    for(const o of profile.options)o.disabled=!profiles.has(o.value);
    if(!profiles.has(profile.value))profile.value=report.jobs[0].profile;
    if(url)URL.revokeObjectURL(url);
    url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
    $('campaignDownload').href=url;
    render();
  }
  grid.addEventListener('click',e=>{const stage=e.target.closest('button')?.dataset.stage;if(stage){selected=stage;render();}});
  profile.addEventListener('change',render);
  window.addEventListener('timeline-class',render);
  return {update,titles,location};
})();
