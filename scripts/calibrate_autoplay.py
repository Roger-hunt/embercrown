#!/usr/bin/env python3
"""Fit a local empirical surrogate; split validation by whole seed, not wave.
No predicted completion rate: conditional pressure margins are not survival probabilities.
"""
import argparse,csv,json,math,statistics,itertools
from pathlib import Path

def med(v):return statistics.median(v) if v else None
def features(w):
 s=w['stats'];n=w['wave'];boss=(n//5-1)%3 if n%5==0 else -1
 return [1,math.log1p(n),n/50,*[int(boss==i) for i in range(3)],math.log(max(.01,s['dmgMul'])),math.log(max(.01,s['atkMul'])),s['crit'],s['mastery']/4,math.log(max(.01,s['armor']))]
def solve(a,b):
 a=[list(row)+[v] for row,v in zip(a,b)];n=len(b)
 for j in range(n):
  pivot=max(range(j,n),key=lambda i:abs(a[i][j]));a[j],a[pivot]=a[pivot],a[j]
  if abs(a[j][j])<1e-10:raise ValueError('Singular model')
  z=a[j][j];a[j]=[v/z for v in a[j]]
  for i in range(n):
   if i!=j:
    z=a[i][j];a[i]=[x-z*y for x,y in zip(a[i],a[j])]
 return [a[i][-1] for i in range(n)]
def fit(rows,key):
 pairs=[(features(w),math.log(max(.1,w['seconds'])) if key=='seconds' else math.log1p(w['damage']/max(.1,w['seconds']))) for w in rows if key!='seconds' or w['cleared']]
 if len(pairs)<12:raise ValueError('Insufficient uncensored wave samples')
 k=len(pairs[0][0]);a=[[sum(x[i]*x[j] for x,y in pairs)+(0.5 if i==j and i else 0) for j in range(k)] for i in range(k)];b=[sum(x[i]*y for x,y in pairs) for i in range(k)]
 return solve(a,b)
def pred(beta,w,rate=False):
 v=math.exp(max(-10,min(12,sum(a*b for a,b in zip(beta,features(w))))));return max(0,v-1) if rate else v

def load(directory):
 runs=[]
 for p in Path(directory).glob('*-seed*.json'):
  r=json.loads(p.read_text())
  if r.get('schemaVersion')!=2 or r.get('errors') or r.get('stopReason') not in ('death','target'):continue
  # Open-ended runs have no comparable target completion rate.
  if r['options'].get('until')=='death':continue
  if any(r['options'].get(k,1)!=1 for k in ('hp','damage','offense')):continue
  waves=[];tp={w['n']:w for t in r.get('telemetry',[]) for w in t.get('waves',[])}
  for w in r['waves']:
   if w['wave']>r['options']['until'] or 'startStats' not in w or w['wave'] not in tp or w['seconds']<.2:continue
   t=tp[w['wave']];damage=t.get('dmg',0);end=t.get('hpEnd');start=w['startHp']
   if type(end) not in (int,float) or not math.isfinite(end):end=w['endHp']
   waves.append(dict(wave=w['wave'],seconds=w['seconds'],damage=damage,startHp=start,endHp=end,stats=w['startStats'],cleared=w['cleared'],recovery=max(0,end-start+damage)))
  if waves:r['_waves']=waves;r['_file']=p.name;runs.append(r)
 return runs

def main():
 ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('directory');ap.add_argument('--out',default=None);a=ap.parse_args();out=Path(a.out or str(Path(a.directory)/'model'));out.mkdir(parents=True,exist_ok=True)
 runs=load(a.directory)
 if not runs:raise SystemExit('No compatible completed schemaVersion=2 reports')
 groups={(r['sourceHash'],r['clockMode'],r['rules']) for r in runs}
 if len(groups)!=1:raise SystemExit('Mixed source/clock/rules: calibrate separate cohorts')
 models={};validation={};scan=[]
 for cls in ('knight','ranger','mage'):
  cohort=[r for r in runs if r['options']['class']==cls];seeds=sorted({r['options']['seed'] for r in cohort})
  if len(seeds)<3:raise SystemExit(f'{cls}: need >=3 independent seeds; have {len(seeds)}')
  held=seeds[-1];train=[w for r in cohort if r['options']['seed']!=held for w in r['_waves']];test=[w for r in cohort if r['options']['seed']==held for w in r['_waves']]
  btime=fit(train,'seconds');brate=fit(train,'rate');clear=[w for w in test if w['cleared']]
  validation[cls]={'heldOutSeed':held,'trainRuns':len(cohort)-1,'testRuns':1,'timeMedianAPE':med([abs(pred(btime,w)-w['seconds'])/w['seconds'] for w in clear]),'damageRateMAE':med([abs(pred(brate,w,True)-w['damage']/w['seconds']) for w in test]),'testedWaves':len(test),'trainWaveRange':[min(w['wave'] for w in train),max(w['wave'] for w in train)],'heldOutOutsideTrainRange':sum(w['wave']>max(x['wave'] for x in train) for w in test)}
  allrows=[w for r in cohort for w in r['_waves']];bt=fit(allrows,'seconds');br=fit(allrows,'rate')
  models[cls]={'timeCoefficients':bt,'damageRateCoefficients':br,'runs':len(cohort),'observedWaveRange':[min(w['wave'] for w in allrows),max(w['wave'] for w in allrows)],'observedCompletionRate':sum(r['stopReason']=='target' for r in cohort)/len(cohort)}
  # Local counterfactual on observed entries; do not extrapolate unobserved growth/AI.
  for hp,dmg,off in itertools.product([.95,1,1.05],repeat=3):
   times=[];deltas=[];negative=0
   for w in allrows:
    base=pred(bt,w);floor=1.5+(10 if w['wave']%15==0 else 0);ratio=hp/off
    seconds=min(base,max(min(base,floor),base*ratio)) if ratio<1 else max(base,base*ratio)
    rate=pred(br,w,True);adjustedDamage=rate*seconds*dmg
    baseDamage=rate*base;deltas.append(baseDamage-adjustedDamage);times.append(seconds/base)
    negative+=w['startHp']+w['recovery']-adjustedDamage<0
   scan.append({'class':cls,'enemyHp':hp,'enemyDamage':dmg,'playerDamage':off,'timeRatioMedian':round(med(times),4),'hpMarginChangeMedian':round(med(deltas),2),'negativeConditionalMargins':negative,'observedEntries':len(allrows)})
 report={'schemaVersion':1,'sourceHash':runs[0]['sourceHash'],'clockMode':runs[0]['clockMode'],'rules':runs[0]['rules'],'models':models,'wholeSeedValidation':validation,'featureNames':['intercept','log1p(wave)','wave/50','ogre','lich','blackKnight','log(dmgMul)','log(atkMul)','crit','mastery/4','log(armor)'], 'limitations':['Empirical ridge surrogate for this bot and rules only; no human balance claim.','Cleared-wave end HP prefers telemetry captured at the exact wave-clear transition, avoiding healing collected during the intermission.','Death waves excluded from time fit but retained as partial exposure for damage rate.','Parameter scan assumes local HP/offense time elasticity and damage proportionality, not identified from baseline observations.','Conditional HP margins hold observed entry HP and recovery fixed; not completion/death probabilities.','Frames/AI/randomness and enrage threshold crossings may invalidate small parameter sensitivities.','Do not extrapolate beyond observed wave ranges; validate candidates in browser.']}
 (out/'model.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
 with (out/'scan.csv').open('w',newline='') as f:
  wr=csv.DictWriter(f,fieldnames=list(scan[0]));wr.writeheader();wr.writerows(scan)
 lines=['# 自动实玩校准模型','',f'样本 {len(runs)} 局；同源码、同规则、同 {runs[0]["clockMode"]} 时钟。','', '|职业|样本|实测完成率|已观测波次|留出种子|耗时误差中位|伤害速率绝对误差中位|','|---|---:|---:|---|---:|---:|---:|']
 for cls,m in models.items():
  v=validation[cls];err=v['timeMedianAPE'];lines.append(f"|{cls}|{m['runs']}|{m['observedCompletionRate']:.0%}|{m['observedWaveRange']}|{v['heldOutSeed']}|{err:.1%}|{v['damageRateMAE']:.2f} HP/s|")
 lines+=['','候选参数扫描见 scan.csv：只做观测轨迹附近的条件压力估计，不预测通关率。','误差高、未观测后期或跨狂暴阈值的候选必须增加采样；不自动修改生产参数。']
 (out/'report.md').write_text('\n'.join(lines)+'\n');print('\n'.join(lines))
if __name__=='__main__':main()
