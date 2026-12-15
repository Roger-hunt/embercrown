'use strict';
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TimelineEvidence=factory();})(typeof globalThis!=='undefined'?globalThis:this,()=>{
  const classes=['knight','ranger','mage'],names={knight:'铁誓骑士',ranger:'翠林游侠',mage:'余烬法师'};
  const median=values=>{const a=values.filter(Number.isFinite).sort((a,b)=>a-b),i=Math.floor(a.length/2);return !a.length?null:a.length%2?a[i]:(a[i-1]+a[i])/2;};
  const formatTime=seconds=>{if(!Number.isFinite(seconds))return '—';const n=Math.round(seconds);return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`;};
  function summarize(report){
    const stages=report?.stages||{},base=stages.baseline?.jobs||[],virtual=stages.validation?.jobs||[],real=stages['realtime-validation']?.jobs||[];
    const done=jobs=>jobs.filter(j=>j.status==='complete'),passed=jobs=>done(jobs).filter(j=>j.stopReason==='target');
    const stats=classes.map(cls=>{const jobs=done(base).filter(j=>j.cls===cls),wins=passed(jobs);return {cls,name:names[cls],samples:jobs.length,wins:wins.length,deaths:jobs.filter(j=>j.stopReason==='death').map(j=>j.wave),medianGameSeconds:median(wins.map(j=>j.gameSeconds))};});
    const completeStage=jobs=>classes.every(cls=>done(jobs).some(j=>j.cls===cls));
    const candidateDone=completeStage(virtual),realDone=completeStage(real),allCandidateDone=candidateDone&&realDone;
    const comparisons=classes.map(cls=>{
      const v=done(virtual).find(j=>j.cls===cls),r=done(real).find(j=>j.cls===cls);
      const sameSeed=v&&r&&v.seed===r.seed;
      const timeDifference=sameSeed&&v.stopReason==='target'&&r.stopReason==='target'&&v.gameSeconds>0&&Number.isFinite(r.gameSeconds)?r.gameSeconds/v.gameSeconds-1:null;
      return {cls,name:names[cls],virtual:v||null,real:r||null,sameSeed:!!sameSeed,timeDifference};
    });
    const all=done([...base,...virtual,...real]),knownErrors=all.filter(j=>Number.isFinite(j.errorCount));
    const sourceHashes=[...new Set(all.map(j=>j.sourceHash).filter(Boolean))];
    const baselineText=stats.map(s=>`${s.name} ${s.wins}/${s.samples}`).join('、');
    const virtualWins=passed(virtual).length,realWins=passed(real).length;
    const candidateText=allCandidateDone
      ?`候选“怪物伤害 −5%”已完成两阶段复测：加速时钟 ${virtualWins}/${virtual.length}、正常时钟 ${realWins}/${real.length} 局通过 50 波。`
      :candidateDone?`候选加速验证已结束，${virtualWins}/${virtual.length} 局通过；正常时钟复测 ${done(real).length}/${real.length||3} 局结束，不能提前计为全部通过。`
      :`候选加速验证 ${done(virtual).length}/${virtual.length||3} 局结束；正常时钟 ${done(real).length}/${real.length||3} 局结束，仍需等待完整结果。`;
    const perClassSeeds=classes.map(cls=>new Set(done([...virtual,...real]).filter(j=>j.cls===cls).map(j=>j.seed)).size);
    const boundary=allCandidateDone&&perClassSeeds.every(n=>n===1)
      ?'候选每职业只覆盖 1 个独立种子；两种时钟的 6 局不是 6 个独立种子。正常时钟缺少同条件基线，尚不能证明降伤的因果效果或稳定通关率。'
      :'完成率来自小样本自动策略；候选、基线与不同时钟分开统计，不能据此推断人类职业排名或直接决定正式参数。';
    const next=allCandidateDone
      ?'下一步先补正常时钟基线，再对骑士和法师扩展种子 2–5 的成对验证；检查死亡波、同种子时间及承伤分布，再决定是否采用 −5%。'
      :'等待候选阶段结束，再补相同时钟与同种子的成对验证；保留死亡样本，避免只比较通关局。';
    return {stats,comparisons,baselineCompleted:done(base).length,baselineTotal:base.length,baselineText,candidateText,boundary,next,
      candidateDone,realDone,allCandidateDone,virtualWins,realWins,virtualTotal:virtual.length,realTotal:real.length,
      completedRuns:all.length,knownErrorRuns:knownErrors.length,errorCount:knownErrors.reduce((n,j)=>n+j.errorCount,0),sourceHashes,
      modelStatus:!report?.model?'等待校准':allCandidateDone?'候选复测完成 · 待扩样对照':candidateDone?'加速验证完成 · 等待正常时钟':'已校准 · 候选验证进行中'};
  }
  return {summarize,formatTime};
});
