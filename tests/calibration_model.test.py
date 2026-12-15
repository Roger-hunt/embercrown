#!/usr/bin/env python3
import json,subprocess,sys,tempfile,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class ModelTest(unittest.TestCase):
 def fixture(self,root):
  for cls in ('knight','ranger','mage'):
   for seed in (1,2,3):
    waves=[];tp=[]
    for n in range(1,21):
     t=10+n+(n%5==0)*5;damage=n*2
     waves.append(dict(wave=n,seconds=t,startHp=200,endHp=200-damage,cleared=True,startStats=dict(maxHp=200,dmgMul=1+n*.05,atkMul=1+n*.03,crit=.15,cdr=.88,mastery=2,armor=.8)))
     tp.append(dict(n=n,dmg=damage))
    r=dict(schemaVersion=2,sourceHash='fixture-source',clockMode='virtual',rules='fixture-rules',options=dict(seed=seed,**{'class':cls},until=50,hp=1,damage=1,offense=1),errors=[],stopReason='death',waves=waves,telemetry=[dict(waves=tp)])
    (root/f'{cls}-seed{seed}.json').write_text(json.dumps(r))
 def test_group_split_and_scan(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);self.fixture(p)
   r=subprocess.run([sys.executable,str(ROOT/'scripts/calibrate_autoplay.py'),d],capture_output=True,text=True)
   self.assertEqual(r.returncode,0,r.stderr)
   out=json.loads((p/'model/model.json').read_text());self.assertEqual(out['wholeSeedValidation']['mage']['heldOutSeed'],3)
   self.assertEqual(out['models']['mage']['observedWaveRange'],[1,20]);self.assertLess(out['wholeSeedValidation']['mage']['timeMedianAPE'],.3)
   import csv
   with (p/'model/scan.csv').open() as f:rows=list(csv.DictReader(f))
   self.assertEqual(len(rows),81)
   baseline=[r for r in rows if r['enemyHp']==r['enemyDamage']==r['playerDamage']=='1'];self.assertEqual(len(baseline),3)
   self.assertTrue(all(float(r['hpMarginChangeMedian'])==0 for r in baseline))
 def test_mixed_sources_fail_closed(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);self.fixture(p);f=p/'mage-seed3.json';r=json.loads(f.read_text());r['sourceHash']='other';f.write_text(json.dumps(r))
   r=subprocess.run([sys.executable,str(ROOT/'scripts/calibrate_autoplay.py'),d],capture_output=True,text=True)
   self.assertNotEqual(r.returncode,0);self.assertIn('Mixed source',r.stderr)
 def test_wave_end_uses_clear_time_telemetry(self):
  import importlib.util
  spec=importlib.util.spec_from_file_location('calibrate_autoplay',ROOT/'scripts/calibrate_autoplay.py')
  calibrate=importlib.util.module_from_spec(spec);spec.loader.exec_module(calibrate)
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);self.fixture(p);f=p/'knight-seed1.json';r=json.loads(f.read_text())
   r['waves'][0]['endHp']=254;r['telemetry'][0]['waves'][0]['hpEnd']=100
   r['telemetry'][0]['waves'][1]['hpEnd']=False
   r['telemetry'][0]['waves'][2]['hpEnd']=0
   f.write_text(json.dumps(r))
   run=next(x for x in calibrate.load(p) if x['_file']==f.name)
   self.assertEqual(run['_waves'][0]['endHp'],100)
   self.assertEqual(run['_waves'][0]['recovery'],0)
   self.assertEqual(run['_waves'][1]['endHp'],196)
   self.assertEqual(run['_waves'][2]['endHp'],0)
   r['options']['until']='death';f.write_text(json.dumps(r))
   self.assertNotIn(f.name,[x['_file'] for x in calibrate.load(p)])
 def test_timeline_export_uses_target_wave(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);base=root/'baseline';base.mkdir()
   job=dict(cls='knight',seed=1,file='knight-seed1.json',status='complete')
   (base/'manifest.json').write_text(json.dumps(dict(status='complete',jobs=[job])))
   raw=dict(wave=51,stopReason='target',hp=200,options=dict(until=50),
            waves=[dict(wave=49,seconds=9,endHp=77,cleared=True),dict(wave=50,seconds=10,endHp=195),dict(wave=51,seconds=.7,endHp=200)],
            telemetry=[dict(waves=[dict(n=49,hpEnd=False),dict(n=50,hpEnd=87)])])
   (base/job['file']).write_text(json.dumps(raw))
   subprocess.run([sys.executable,str(ROOT/'scripts/export_timeline.py'),'--source',d,'--dest',d],check=True)
   row=json.loads((root/'report.json').read_text())['stages']['baseline']['jobs'][0]
   self.assertEqual((row['wave'],row['lastCleared'],row['hp'],row['gameSeconds']),(50,50,87,19))
   self.assertEqual([w['endHp'] for w in row['points']],[77,87])
   self.assertTrue(row['points'][-1]['cleared'])
 def test_insufficient_runs_fail(self):
  with tempfile.TemporaryDirectory() as d:
   p=Path(d);self.fixture(p)
   for f in p.glob('*seed[23].json'):f.unlink()
   r=subprocess.run([sys.executable,str(ROOT/'scripts/calibrate_autoplay.py'),d],capture_output=True,text=True)
   self.assertNotEqual(r.returncode,0);self.assertIn('need >=3',r.stderr)
if __name__=='__main__':unittest.main()
