'use strict';
const fs=require('fs');
const os=require('os');
const path=require('path');
const {spawn}=require('child_process');
const assert=require('assert/strict');
const profiles=require('./fixtures/boss-loadouts.json');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wow-boss-regression-'));
const proc=spawn(process.execPath,[path.join(__dirname,'tools/boss-probe.js'),'--matrix','mid','--seconds','0.2','--port','3993','--out',dir],{stdio:['ignore','pipe','pipe']});
let logs='';proc.stdout.on('data',d=>logs+=d);proc.stderr.on('data',d=>logs+=d);
proc.on('error',e=>{console.error(e);fs.rmSync(dir,{recursive:true,force:true});process.exitCode=1;});
proc.on('exit',code=>{
 try{
  assert.equal(code,0,logs);
  const rows=JSON.parse(fs.readFileSync(path.join(dir,'summary.json')));
  assert.equal(rows.length,18);
  for(const r of rows){
   assert.deepEqual(r.errors,[]);assert.equal(r.initial.enemies,1);assert(r.initial.queueLength>0);assert.equal(r.initial.critters,0);
   assert.equal(r.initial.choices.length,r.wave-1);
   const base={knight:[215,.74],ranger:[140,.90],mage:[136,.90]}[r.cls];
   const expected={maxHp:base[0],dmgMul:1,atkMul:1,crit:.05,cdr:1,armor:base[1],mastery:0};
   const count={};
   for(const name of profiles[r.loadout].choices.slice(0,r.wave-1)){
    count[name]=(count[name]||0)+1;
    if(name==='铁石之躯')expected.maxHp+=count[name]<=8?Math.max(24,Math.round(expected.maxHp*.18)):24;
    if(name==='巨人之力')expected.dmgMul*=count[name]>4?1.09:1.18;
    if(name==='疾风之手')expected.atkMul*=count[name]>4?1.07:1.14;
    if(name==='致命直觉')expected.crit+=.1;
    if(name==='奥术沙漏')expected.cdr*=.88;
    if(name==='守护符文')expected.armor*=.9;
    if(name==='武艺精通')expected.mastery++;
   }
   for(const [k,v]of Object.entries(expected))assert(Math.abs(r.initial.stats[k]-v)<1e-8,`${r.cls} ${k}`);
   assert(r.checks.warning&&r.checks.pause&&r.checks.cine&&r.checks.death&&r.checks.trigger);
   assert(r.ordinaryWaveQueue>=0);assert.equal(r.checks.damageMultiplier,1.2);assert.equal(r.critters,0);
   if(r.scenario==='enraged')assert(r.events.some(e=>e.event==='enrage'));
  }
  console.log('PASS boss probes: 18 isolated cases, actual loadout stats, warning, freeze, cooldown ratios, enrage and clean reset');
 }catch(e){console.error(e);process.exitCode=1;}
 finally{fs.rmSync(dir,{recursive:true,force:true});}
});
