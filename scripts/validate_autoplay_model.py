#!/usr/bin/env python3
"""Report a real-browser intervention check without asserting a causal balance win."""
import argparse,json,statistics
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('baseline');p.add_argument('candidate');a=p.parse_args();baseline=Path(a.baseline);candidate=Path(a.candidate)
report={'candidate':'enemy damage x0.95 (test response only)','classes':{},'warning':'Single matched seed per class; AI/random trajectories and builds may diverge. Not a causal estimate or production recommendation.'}
for cls in ('knight','ranger','mage'):
 b=json.loads((baseline/f'{cls}-seed1.json').read_text());c=json.loads((candidate/f'{cls}-seed1.json').read_text())
 if b['sourceHash']!=c['sourceHash'] or b['clockMode']!=c['clockMode']:raise SystemExit('Incompatible cohorts')
 def observations(r):
  d={w['n']:w for t in r['telemetry'] for w in t['waves']}
  return {w['wave']:(w['seconds'],d[w['wave']]['dmg']) for w in r['waves'] if w['cleared'] and w['wave'] in d and w['seconds']>0}
 x,y=observations(b),observations(c);common=sorted(set(x)&set(y));errors=[];ratios=[]
 for n in common:
  rb=x[n][1]/x[n][0];rc=y[n][1]/y[n][0];errors.append(abs(rc-.95*rb))
  if rb>0:ratios.append(rc/rb)
 report['classes'][cls]={'baselineEndWave':b['wave'],'baselineStop':b['stopReason'],'candidateEndWave':c['wave'],'candidateStop':c['stopReason'],'commonClearedWaves':len(common),'damageRateMedianRatio':statistics.median(ratios) if ratios else None,'localSensitivityDamageRateMAE':statistics.median(errors) if errors else None,'errors':c['errors']}
(candidate/'validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n');print(json.dumps(report,ensure_ascii=False,indent=2))
