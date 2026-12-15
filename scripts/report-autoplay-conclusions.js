#!/usr/bin/env node
'use strict';
const fs=require('fs/promises'),path=require('path');
const {createTimelineReader}=require('../src/telemetry/timeline');
const {summarize,formatTime}=require('../public/lab/evidence');
(async()=>{
  const root=path.resolve(__dirname,'..'),source=path.join(root,'data/autoplay-calibration-20261121');
  const report=await createTimelineReader(source)(),e=summarize(report);
  const lines=['# 三职业 50 波采样：本轮结论','',`报告生成：${report.generatedAt}。数据来自独立测试报告，不包含演示场景事件。`,'','## 历史批次：源码107fba815086','',`基线完成 ${e.baselineCompleted}/${e.baselineTotal} 局。${e.candidateText}`,'','| 职业 | 基线通过 | 基线通关时间中位 | 死亡位置 |','|---|---:|---:|---|'];
  for(const s of e.stats)lines.push(`| ${s.name} | ${s.wins}/${s.samples} | ${formatTime(s.medianGameSeconds)} | ${s.deaths.length?s.deaths.map(w=>'W'+w).join('、'):'无'} |`);
  lines.push('','基线是加速浏览器时钟；中位数只统计通过50波的局，不把死亡时间当成通关耗时。','','## 候选：怪物伤害 −5%','', '| 职业 | 加速游戏时间 | 正常游戏时间 | 正常墙钟运行 | 游戏时间差 |', '|---|---:|---:|---:|---:|');
  for(const c of e.comparisons)lines.push(`| ${c.name} | ${formatTime(c.virtual?.gameSeconds)} | ${formatTime(c.real?.gameSeconds)} | ${formatTime(c.real?.elapsedSeconds)} | ${c.timeDifference===null?'—':(c.timeDifference>=0?'+':'')+(c.timeDifference*100).toFixed(1)+'%'} |`);
  lines.push('','两种时钟独立记录；时间差只表示候选在不同时钟下的观测差异，不是相对基线的提速效果。', '', '## 历史批次的结论边界', '',e.boundary.replace('正常时钟缺少同条件基线','该旧源码批次缺少正常时钟的同条件基线'),'','这批自动策略样本中游侠完成率最高，法师死亡位置分散；策略与祝福路线不同，不能据此给人类职业作强度排名。', '', '## 模型适用范围', '', '| 职业 | 整局留出耗时误差中位 | 留出验证波数 |','|---|---:|---:|');
  for(const s of e.stats){const v=report.model?.wholeSeedValidation?.[s.cls];lines.push(`| ${s.name} | ${v?(v.timeMedianAPE*100).toFixed(1)+'%':'—'} | ${v?.testedWaves??'—'} |`);}
  lines.push('','模型用于观测轨迹附近的耗时和压力预筛，不预测通关概率；死亡波不作为正常清波TTK。法师留出局提前结束，不能声称其后期已经留出验证。','','## 决策与下一步','','正常时钟成对基线已经补齐。继续用同一冻结源码对骑士和法师扩展种子2–5，保留死亡样本，检查共同波耗时、逐波承伤、开场血量和祝福差异，再决定是否采用 −5%。','','怪物伤害降低 5% 仍是候选方案，现有样本不足以支持修改正式平衡参数。','','## 报告完整性与版本','',`已结束 ${e.completedRuns} 局；${e.knownErrorRuns} 局提供浏览器错误统计，共 ${e.errorCount} 条。源码标识：${e.sourceHashes.join('、')||'未提供'}。`,'','这些标识属于历史21局的采样版本，不包含新成对批次。本轮模型材质/色彩修复单独做像素与界面回归，没有把渲染演示当成新通关样本，也没有声称已对修改后的完整源码重跑21局。','');
  lines.splice(lines.indexOf('## 决策与下一步'),0,'',
    '2026-12-14 报告审计发现，部分旧报告把清波后拾取药水或选择祝福恢复的生命算进了本波结束血量。基线组 705 条历史清波记录中，427 条与清波时遥测相差超过 1 点，109 条旧值超过该波生命上限。模型、配对报告与实验室时间轴现已优先使用清波遥测血量，并重算参数扫描。81 组参数中，13 组的负余量波次数发生变化。17 局通关样本中有 8 局的汇总血量也已修正。历史通关、死亡、耗时与承伤记录未变。','');
  const {readExperiment}=require('./report-realtime-paired');
   const paired=await readExperiment(path.join(root,'data/autoplay-realtime-paired-20261121'));
   const result=j=>!j||j.status!=='complete'?'未结束':j.stopReason==='target'?'通过50波':'死于W'+j.wave;
   const pairLines=['## 正常时钟成对批次：源码'+(paired.sourceHash||'等待采样').slice(0,12),'',
     '2026-11-21批次两组各3局已结束；单独统计，不与历史21局合并。详细共同波耗时、承伤和祝福对照见[成对实验报告](AUTOPLAY-PAIRED-20261121.md)。','',
     '| 职业 / 种子 | 原参数 | 怪物伤害 −5% |','|---|---|---|',
     ...paired.pairs.map(p=>'| '+p.cls+' / '+p.seed+' | '+result(p.baseline)+' | '+result(p.damage095)+' |'),''];
   lines.splice(lines.indexOf('## 决策与下一步'),0,...pairLines);
   try {
     await fs.access(path.join(root,'docs/AUTOPLAY-PAIRED-20261201.md'));
     const expanded=await readExperiment(path.join(root,'data/autoplay-followup-20261201'));
     const decision=lines.findIndex(line=>line.startsWith('正常时钟成对基线已经补齐。'));
     if(expanded.complete&&decision>=0)lines[decision]='骑士、法师种子2–5扩样已结束；种子1复用且不重复计为新增样本。正式平衡参数保持不变，结合扩样报告中的通关、死亡及共同波观测作后续判断。';
     lines.push('## 2026-12-01扩样','',
       '原参数已结束'+expanded.arms.baseline.completed+'/'+expanded.arms.baseline.total+'局，降伤组已结束'+expanded.arms.damage095.completed+'/'+expanded.arms.damage095.total+'局。'+
       '骑士、法师种子2–5的独立扩样进度与结果见[扩样报告](AUTOPLAY-PAIRED-20261201.md)。复用的种子1不算新增样本。','');
   } catch(e) {if(e.code!=='ENOENT')throw e;}
   const target=path.join(root,'docs/AUTOPLAY-CONCLUSIONS-20261121.md');await fs.writeFile(target,lines.join('\n'));console.log('Updated '+path.relative(root,target));
})().catch(e=>{console.error(e.message);process.exitCode=1;});
