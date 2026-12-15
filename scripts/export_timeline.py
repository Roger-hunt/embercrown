#!/usr/bin/env python3
"""Publish a whitelisted, anonymous snapshot of local test results."""
import argparse,csv,json,time,os,sys,math
from datetime import datetime,timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def read(p):
 try:return json.loads(p.read_text())
 except (OSError,ValueError):return None

def export(source,dest):
 stages={}
 for stage in ('baseline','validation','realtime-validation'):
  base=source/stage;m=read(base/'manifest.json');jobs=[]
  for j in (m or {}).get('jobs',[]):
   raw=read(base/j['file']);live=read(base/j['file'].replace('.json','.live.json'))
   row={k:j.get(k) for k in ('cls','seed','status','wave','stopReason')}
   if raw and j['status'] in ('complete','incomplete'):
    row.update({k:raw.get(k) for k in ('policy','clockMode','stopReason','hp','kills','elitesKilled','elapsedSeconds')})
    row['errorCount']=len(raw.get('errors',[]));row['sourceHash']=raw.get('sourceHash','')[:12]
    row['wave']=raw['wave'];row['lastCleared']=max((w['wave'] for w in raw['waves'] if w.get('cleared')),default=0)
    until=raw['options']['until']
    reached=raw['stopReason']=='target' and until!='death'
    if reached:row['wave']=row['lastCleared']=until
    telemetry={w['n']:w for session in raw.get('telemetry',[]) for w in session.get('waves',[])}
    cumulative=0;points=[]
    for w in raw['waves']:
     if until!='death' and w['wave']>until:continue
     cumulative+=w['seconds'];point={k:w.get(k) for k in ('wave','seconds','startHp','endHp','cleared','dead')}
     sample=telemetry.get(w['wave'],{}).get('hpEnd')
     if type(sample) in (int,float) and math.isfinite(sample):point['endHp']=sample
     if reached and w['wave']==until:
      point['cleared']=True
      if type(point['endHp']) in (int,float) and math.isfinite(point['endHp']):row['hp']=point['endHp']
     points.append(point|{'cumulative':round(cumulative,2)})
    row['points']=points;row['gameSeconds']=round(cumulative,2)
   elif live and j['status']=='running':
    row['live']={k:live.get(k)for k in ('wave','phase','hp','kills','gameSeconds','wallSeconds')}
    row['liveUpdatedAt']=datetime.fromtimestamp((base/j['file'].replace('.json','.live.json')).stat().st_mtime,timezone.utc).isoformat()
   jobs.append(row)
  stages[stage]={'status':(m or {}).get('status','pending'),'clock':(m or {}).get('options',{}).get('clock','virtual' if stage!='realtime-validation' else 'real'),'jobs':jobs}
 model=read(source/'model/model.json');scan=[]
 try:
  with (source/'model/scan.csv').open() as f:
   for r in csv.DictReader(f):scan.append({k:(r[k] if k=='class' else float(r[k])) for k in r})
 except OSError:pass
 snapshot={'schemaVersion':1,'generatedAt':datetime.now(timezone.utc).isoformat(),'batch':'2026-11-21 / 三职业 × 5 个种子 / 目标 50 波','rules':{'from':15,'enrageSeconds':90,'enrageDamage':1.2,'bossWaveMobs':True},'stages':stages,'model':None if not model else {k:model[k] for k in ('sourceHash','clockMode','models','wholeSeedValidation','limitations')},'scan':scan,'validation':read(source/'validation/validation.json')}
 dest.mkdir(parents=True,exist_ok=True);tmp=dest/('report.json.'+str(os.getpid())+'.tmp');tmp.write_text(json.dumps(snapshot,ensure_ascii=False,indent=2)+'\n');tmp.replace(dest/'report.json')
 return stages

def main():
 ap=argparse.ArgumentParser();ap.add_argument('--source',type=Path,default=ROOT/'data/autoplay-calibration-20261121');ap.add_argument('--dest',type=Path,default=ROOT/'public/lab');ap.add_argument('--watch',action='store_true');ap.add_argument('--service',action='store_true');ap.add_argument('--interval',type=float,default=30);a=ap.parse_args()
 if not 2<=a.interval<=300:ap.error('interval must be 2–300 seconds')
 while True:
  try:stages=export(a.source,a.dest)
  except Exception as e:
   if not a.service:raise
   print('Snapshot update failed: '+str(e),file=sys.stderr,flush=True);time.sleep(a.interval);continue
  if not a.service and (not a.watch or any(s['status'] in ('failed','incomplete','interrupted') for s in stages.values()) or all(s['status']=='complete'for s in stages.values())):break
  time.sleep(a.interval)
if __name__=='__main__':main()
