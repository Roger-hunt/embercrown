'use strict';
(() => {
const $=id=>document.getElementById(id), names={knight:'铁誓骑士',ranger:'翠林游侠',mage:'余烬法师'},colors={knight:'#e9b76a',ranger:'#8cceaa',mage:'#87bfea'};
let report=null,busy=false,focus='';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const time=s=>{const n=Math.round(s||0);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
const pct=v=>(v*100).toFixed(1)+'%',median=a=>{if(!a.length)return null;const s=a.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2};
const status=s=>({pending:'待开始',running:'进行中',complete:'已完成',incomplete:'未完整结束',failed:'失败',interrupted:'已中断'}[s]||'待开始');
function outcome(j){return j.status!=='complete'?status(j.status):j.stopReason==='death'?`死亡 · W${j.wave}`:j.stopReason==='target'?'完成 50 波':'未完成'}
function base(){return report.stages.baseline.jobs}
function drawOverview(){
 const jobs=base(),done=jobs.filter(j=>j.status==='complete');
 $('batchStatus').textContent=`基线 ${done.length} / ${jobs.length||15} 局完成`;
 $('cards').innerHTML=Object.keys(names).map(cls=>{const rows=done.filter(j=>j.cls===cls),wins=rows.filter(j=>j.stopReason==='target'),deaths=rows.filter(j=>j.stopReason==='death').map(j=>'W'+j.wave),t=median(wins.map(j=>j.gameSeconds));return `<article class="class-card" style="--c:${colors[cls]}"><h3>${names[cls]}</h3><div class="metric">${wins.length}<small> / ${rows.length} 局通过 50 波</small></div><p>完成率 ${rows.length?Math.round(wins.length/rows.length*100)+'%':'—'} · 已采样 ${rows.length} / 5</p><p>死亡位置 ${deaths.length?deaths.join('、'):'暂无'}<br>通关时间中位 ${t===null?'—':time(t)} <span class="mono">GAME TIME</span></p></article>`}).join('');
 const evidence=TimelineEvidence.summarize(report);
 $('finding').innerHTML=`<div class="evidence-verdict"><span class="eyebrow">ARCHIVE / 旧版结论</span><strong>基线完成率：${esc(evidence.baselineText)}。</strong><p>${esc(evidence.candidateText)}</p></div><div class="evidence-notes"><p><b>结论边界</b>${esc(evidence.boundary)}</p><p><b>下一步</b>${esc(evidence.next)}</p></div>`;
 const stages=[['基线采样',report.stages.baseline.status,`${done.length} / ${jobs.length||15} 局`],['校准与扫描',report.model?'complete':'pending',report.model?`${report.scan.length} 个职业参数组合`:'等待基线样本'],['候选加速实跑',report.stages.validation.status,'怪物伤害 −5%'],['正常时钟复测',report.stages['realtime-validation'].status,'独立批次，不混入训练']];
 $('pipeline').innerHTML=stages.map(([name,s,n],i)=>`<div class="step ${s==='complete'?'done':s}"><b>0${i+1} ${name}</b><span>${status(s)} · ${n}</span></div>`).join('');

}
function drawSamples(){
 const filter=$('classFilter').value,jobs=base().filter(j=>(filter==='all'||j.cls===filter));
 $('legend').innerHTML=Object.keys(names).filter(c=>filter==='all'||c===filter).map(c=>`<span style="--c:${colors[c]}"><i></i>${names[c]}</span>`).join('')+'<span>● 目标完成　× 死亡</span>';
 $('sampleRows').innerHTML=jobs.map(j=>{const active=j.status==='running'&&j.live;return `<tr data-run="${esc(j.cls+'-'+j.seed)}" tabindex="0" aria-label="${names[j.cls]}种子${j.seed}，${esc(outcome(j))}"><th scope="row"><span style="color:${colors[j.cls]}">${names[j.cls]}</span> / ${j.seed}</th><td class="outcome ${j.stopReason==='death'?'death':j.stopReason==='target'?'kill':'pending'}">${esc(outcome(j))}</td><td>${j.lastCleared===undefined?'—':'W'+j.lastCleared}</td><td>${active?'W'+j.live.wave:j.wave?'W'+Math.min(50,j.wave):'—'}</td><td>${j.gameSeconds?time(j.gameSeconds):active?time(j.live.gameSeconds):'—'}</td><td>${j.kills===undefined?'—':`${j.kills} / ${j.elitesKilled}`}</td></tr>`}).join('');
 const finished=jobs.filter(j=>j.points?.length),max=Math.max(300,Math.ceil(Math.max(0,...finished.map(j=>j.gameSeconds))/300)*300),x=w=>65+w/50*930,y=s=>340-s/max*295;
 let svg='<title id="chartTitle">旧版 50 波逐局累计时间</title><desc id="chartDesc">圆点表示完成50波，叉号表示死亡；可点击下方逐局记录强调某条轨迹。</desc>';
 for(let v=0;v<=max;v+=max>1800?600:300)svg+=`<line x1="65" x2="995" y1="${y(v)}" y2="${y(v)}" stroke="#374039"/><text x="53" y="${y(v)+4}" text-anchor="end">${time(v)}</text>`;
 for(let w=0;w<=50;w+=5)svg+=`<text x="${x(w)}" y="367" text-anchor="middle">W${w}</text>`;
 for(const j of finished){const key=j.cls+'-'+j.seed,opacity=(focus&&focus!==key)?0.16:0.8,points=j.points.filter(p=>p.wave<=50),last=points[points.length-1],dashes=['','7 4','2 4','10 3 2 3','4 3'][((j.seed||1)-1)%5];
 svg+=`<polyline points="${[[0,0],...points.map(p=>[p.wave,p.cumulative])].map(([w,s])=>x(w)+','+y(s)).join(' ')}" fill="none" stroke="${colors[j.cls]}" stroke-width="${focus===key?3:1.7}" opacity="${opacity}" stroke-dasharray="${dashes}"><title>${names[j.cls]} 种子${j.seed}：${outcome(j)}，${time(j.gameSeconds)}</title></polyline>`;
 const cx=x(last.wave),cy=y(last.cumulative);svg+=j.stopReason==='death'?`<path d="M${cx-4},${cy-4}l8,8m-8,0l8,-8" stroke="${colors[j.cls]}" stroke-width="2" opacity="${opacity}"/>`:`<circle cx="${cx}" cy="${cy}" r="4" fill="${colors[j.cls]}" opacity="${opacity}"/>`;
 }
 $('chart').innerHTML=svg;
 $('sampleCaption').textContent='基线逐局记录 · 点击或按 Enter 强调轨迹，再次选择恢复全部';
}
function drawModel(){
 $('modelStatus').textContent=TimelineEvidence.summarize(report).modelStatus;
 $('modelRows').innerHTML=Object.keys(names).map(cls=>{const v=report.model?.wholeSeedValidation[cls];return `<tr><th>${names[cls]}</th><td>${v?pct(v.timeMedianAPE):'—'}</td><td>${v?v.damageRateMAE.toFixed(2)+' HP/s':'—'}</td><td>${v?v.testedWaves+' 波 / 种子 '+v.heldOutSeed:'等待数据'}</td></tr>`}).join('');
 const ranges=report.model?Object.keys(names).map(c=>{const m=report.model.models[c],v=report.model.wholeSeedValidation[c];return `${names[c]}：总体 W${m.observedWaveRange.join('–W')}；留出 ${v.testedWaves} 波`}).join('。'):'基线采样完成后生成误差报告。';
 $('modelCoverage').textContent=ranges+'。法师留出局可能提前死亡，后期误差未经该留出局验证；不向未观测区域外推。';drawScan();
}
function drawScan(){
 if(!report)return;const hp=+$('hp').value,damage=+$('damage').value,offense=+$('offense').value;
 $('scanCards').innerHTML=Object.keys(names).map(cls=>{const r=report.scan.find(r=>r.class===cls&&r.enemyHp===hp&&r.enemyDamage===damage&&r.playerDamage===offense);return `<article class="scan-card" style="--c:${colors[cls]}"><h4>${names[cls]} · 模型估计</h4><div class="metric">${r?((r.timeRatioMedian-1)*100>=0?'+':'')+((r.timeRatioMedian-1)*100).toFixed(1)+'%':'—'}<small> 耗时变化</small></div><p>条件血量余量 ${r?(r.hpMarginChangeMedian>=0?'+':'')+r.hpMarginChangeMedian.toFixed(1)+' HP':'等待模型'}</p><p>${r?r.observedEntries+' 条已观测波次':'尚无估计'} · 非实测</p></article>`}).join('');
}
function drawValidation(){
 const stages=[['validation','加速浏览器验证'],['realtime-validation','正常墙钟复测']];
 $('validation').innerHTML=stages.map(([key,label])=>{const s=report.stages[key];return `<article class="validation-stage"><h4>${label}<span class="pill">${status(s.status)}</span></h4><p class="subtle">${s.clock==='real'?'正常时钟':'虚拟时钟'} · 每职业 1 局 · 种子 1 · 目标 50 波</p><div class="stage-jobs">`+Object.keys(names).map(cls=>{const j=s.jobs.find(j=>j.cls===cls);return `<div>${names[cls]} <span>${j?j.status==='running'&&j.live?'正在 W'+j.live.wave+' · '+j.live.hp+' HP':esc(outcome(j)):'待开始'}</span></div>`}).join('')+'</div></article>'}).join('');
 const evidence=TimelineEvidence.summarize(report),comparison=document.createElement('div');comparison.className='table-scroll';
 const result=j=>!j?'待结束':j.stopReason==='target'?'通过 50 波':j.stopReason==='death'?'死亡 W'+j.wave:'未完成';
 comparison.innerHTML=`<table><caption>候选 −5% · 两种时钟分列对照（游戏时间与墙钟时间不混用）</caption><thead><tr><th>职业 / 种子</th><th>加速结果</th><th>加速游戏时间</th><th>正常结果</th><th>正常游戏时间</th><th>正常运行时间</th><th>游戏时间差</th></tr></thead><tbody>${evidence.comparisons.map(c=>`<tr><th>${names[c.cls]} / ${c.sameSeed?esc(c.virtual.seed):'分别记录'}</th><td>${esc(result(c.virtual))}</td><td>${TimelineEvidence.formatTime(c.virtual?.gameSeconds)}</td><td>${esc(result(c.real))}</td><td>${TimelineEvidence.formatTime(c.real?.gameSeconds)}</td><td>${TimelineEvidence.formatTime(c.real?.elapsedSeconds)}</td><td>${c.timeDifference===null?'—':(c.timeDifference>=0?'+':'')+pct(c.timeDifference)}</td></tr>`).join('')}</tbody></table>`;
 $('validation').appendChild(comparison);
 const p=document.createElement('p');p.className='subtle small';
 p.textContent=evidence.allCandidateDone?`${evidence.candidateText} 游戏时间差表示同种子在不同时钟下的观测差异，不是 −5% 参数相对基线的提速效果。${evidence.boundary}`:evidence.candidateText;
 $('validation').appendChild(p);
 if(evidence.knownErrorRuns){const quality=document.createElement('p');quality.className='subtle small';quality.textContent=`报告完整性：${evidence.knownErrorRuns}/${evidence.completedRuns} 局有错误统计，共 ${evidence.errorCount} 条浏览器错误；${evidence.sourceHashes.length===1?'这批已结束报告的源码标识一致：'+evidence.sourceHashes[0]:'存在多个源码标识，需按版本分组解读'}。这是采样版本标识，不表示本页展示层修改后已重跑整批。`;$('validation').appendChild(quality);}
}
function drawLive(){
 if(!report)return;
 const keys=['baseline','validation','realtime-validation'],labels={baseline:'基线采样',validation:'候选加速验证','realtime-validation':'正常时钟复测'};
 const key=keys.find(k=>report.stages[k].status==='running')||keys.slice().reverse().find(k=>report.stages[k].jobs.length)||'baseline',s=report.stages[key],now=Date.now(),age=Math.max(0,(now-Date.parse(report.generatedAt))/1000),stale=age>90||report.dataSource==='snapshot';
 $('liveTitle').textContent=labels[key]+' · '+status(s.status);
 $('liveSignal').textContent=report.dataSource==='snapshot'?'备用快照':stale?'快照已过期':s.status==='running'?'● 近实时同步':status(s.status);
 $('liveSignal').classList.toggle('stale',stale);
 const done=s.jobs.filter(j=>j.status==='complete').length;
 $('liveSummary').textContent=`本阶段 ${done} / ${s.jobs.length||3} 局结束；每 10 秒读取，测试进度约每 15 秒上报，通常延迟不超过 30 秒。`;
 $('liveJobs').innerHTML=Object.keys(names).map(cls=>{
 const jobs=s.jobs.filter(j=>j.cls===cls),j=jobs.find(j=>j.status==='running')||jobs.find(j=>j.status==='pending')||jobs[jobs.length-1];
 if(!j)return `<article class="live-job"><h3>${names[cls]}</h3><p>待开始</p></article>`;
 const live=j.live,active=j.status==='running',la=live?Math.max(0,Math.floor((now-Date.parse(j.liveUpdatedAt))/1000)):0,old=active&&(!live||la>90),wave=active?live?.wave:Math.min(50,j.wave||0),state=active?(old?'进度暂未更新':live?.phase==='fight'?'战斗中':live?.phase==='intro'||live?.phase==='bossIntro'?'入场中':'游玩中'):outcome(j);
 return `<article class="live-job ${active&&!old&&!stale?'active':''}" style="--c:${colors[cls]}"><div class="live-job-head"><h3>${names[cls]} <small>种子 ${j.seed}</small></h3><span>${esc(state)}</span></div><div class="live-wave mono">${wave?'W'+wave:'—'} <small>/ 50</small></div><progress max="50" value="${Math.max(0,Math.min(50,wave||0))}" aria-label="${names[cls]}当前波次">${wave||0}</progress><p>${active&&live?'生命 '+live.hp+' HP · 击杀 '+(live.kills??'—'):j.hp!==undefined?'结束生命 '+Math.round(j.hp)+' HP':'等待可用测试实例'}</p><p class="live-time">${active&&live?'游戏 '+time(live.gameSeconds)+' / 运行 '+time(live.wallSeconds):j.gameSeconds?'游戏用时 '+time(j.gameSeconds):'按队列自动开始'}</p><div class="live-age">${active?(live?la+' 秒前上报':'等待首个进度包'):status(j.status)}</div></article>`;
 }).join('');
 $('liveFreshness').textContent='快照生成：'+new Date(report.generatedAt).toLocaleString('zh-CN',{timeZone:'UTC',hour12:false})+' UTC'+(report.dataSource==='snapshot'?'。当前为备用快照，无法确认实时进度。':stale?'。快照已停止更新，请稍后重试；上方不是当前实时状态。':'。网站后台直接读取独立测试进程的报告，不影响正在玩的游戏。');
}
async function loadJson(path){
 const response=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(6000)});
 if(!response.ok)throw Error('HTTP '+response.status);
 return response.json();
}
async function refresh(){
 if(busy)return;
 busy=true;$('refresh').disabled=true;
 try{
   let r;
   try{r=await loadJson('./status');}
   catch{r=await loadJson('./report.json');r.dataSource='snapshot';}
   if(r.schemaVersion!==1||!r.stages?.baseline)throw Error('Invalid report');
   const backup=!r.campaign;
   if(backup)r.campaign=await loadJson('./campaign.json').catch(()=>null);
   if(!r.stages.baseline.jobs.length&&r.dataSource==='backend-files'){
     const history=await loadJson('./report.json').catch(()=>null);
     if(history?.stages?.baseline)r={...history,dataSource:'snapshot',campaign:r.campaign};
   }
   report=r;
   window.timelineLatestReport=r;
   window.dispatchEvent(new CustomEvent('timeline-report',{detail:r}));
   drawOverview();drawSamples();drawModel();drawValidation();drawLive();
   CampaignLab.update(r.campaign);
   $('content').hidden=false;$('error').hidden=true;
   const when=new Date(r.campaign?.updated||r.generatedAt).toLocaleString('zh-CN',{timeZone:'UTC',hour12:false});
   $('updated').textContent=(backup?'备用静态快照 · ':'后台直连 · ')+when+' UTC'+(r.campaign?.status==='running'?' · 每 10 秒同步':'');
 }catch(e){
   $('error').hidden=false;$('updated').textContent='读取失败，保留上次成功数据';
 }finally{busy=false;$('refresh').disabled=false;}
}
$('refresh').addEventListener('click',refresh);$('retry').addEventListener('click',refresh);
$('classFilter').addEventListener('change',()=>{focus='';if(report)drawSamples();window.dispatchEvent(new CustomEvent('timeline-class',{detail:$('classFilter').value}));});
$('sampleRows').addEventListener('click',e=>{const row=e.target.closest('[data-run]');if(row){focus=focus===row.dataset.run?'':row.dataset.run;drawSamples();}});
$('sampleRows').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.closest('[data-run]')?.click();}});
for(const id of ['hp','damage','offense'])$(id).addEventListener('change',drawScan);
fetch('./data.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(d=>{$('historyTimes').innerHTML=d.runs.map(r=>`<span>${esc(r.name)}<b>${time(r.points[r.points.length-1].seconds)}</b></span>`).join('');}).catch(()=>{$('historyTimes').textContent='历史数据暂时不可读，请打开原报告。'});
refresh();setInterval(()=>{if(!document.hidden)refresh()},10000);setInterval(()=>{if(!document.hidden)drawLive()},1000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
})();
