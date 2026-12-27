'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,pickClass,main}=require('./lib');
main(async()=>{
  const server=await startServer(3952);
  let browser;
  try{
    browser=await launch();
    for(const cls of ['mage','ranger']){
      const {page,ctx,errors}=await openGame(browser,server.url,{documentTransform:html=>
        html.replace('window.__arenaCtl = ctl;', 'window.fireTest={aiRanged,updatePlayer,updateProjectiles,spawnProj,pillars,ctl,keys,BAL,reserveLock,chargeRadius};window.__arenaCtl = ctl;')});
      await pickClass(page,cls);await page.click('#btnStart');await page.click('#boon-0');
      const result=await page.evaluate(()=>{
        const {game:g,player:p,spawnEnemy,hurtEnemy,startWave}=__arena;
        const {aiRanged,updatePlayer,updateProjectiles,spawnProj,pillars,ctl,keys}=fireTest;
        const checks={};
        const advance=(steps=26)=>{for(let i=0;i<steps;i++)updateProjectiles(.05);};
        p.x=0;p.z=0;p.crit=0;p.inv=0;
        const front=spawnEnemy('orc',0,3),far=spawnEnemy('orc',0,13);
        ctl.target=far;keys.Digit1=true;updatePlayer(.016);keys.Digit1=false;
        checks.main=g.projectiles.some(q=>q.lock===far);
        far.x=5;advance();
        checks.chase=far.hp<far.maxHp&&front.hp===front.maxHp;
        advance();
        const bow=spawnEnemy('skeleton',0,10),caster=spawnEnemy('cultist',0,11);
        const aim=e=>{e.cd=0;aiRanged(e,.01,p);};
        p.nextLockAt=0;aim(bow);aim(caster);
        checks.shared=bow.lockedShot&&!caster.lockedShot;
        hurtEnemy(caster,1,{freeze:1});
        checks.interrupt=caster.state==='chase'&&caster.cd>0;
        aiRanged(bow,1,p);
        const arrow=g.projectiles.find(q=>q.lock===p);
        checks.low=!!arrow&&arrow.dmg<bow.dmg;
        const hp=p.hp;p.x=4;advance();checks.hit=p.hp<hp;
        const saved=p.hp;p.x=0;p.inv=0;
        const shot=lock=>spawnProj({team:1,kind:'orb',x:0,z:10,a:Math.PI,speed:14,dmg:20,lock});
        shot(null);p.x=5;advance();checks.skill=p.hp===saved;
        p.x=0;p.inv=1;shot(p);advance();p.inv=0;advance();
        checks.immune=p.hp===saved&&!g.projectiles.length;
        pillars.push({x:0,z:5,r:1});shot(p);advance();pillars.pop();
        checks.cover=p.hp===saved&&!g.projectiles.length;
        g.cycle=3;startWave(38);
        const {BAL}=fireTest;
        checks.growth=g.packDmg<g.waveDmg&&Math.abs(g.bossHp-(.85+.08*(19+18*.64))*1.48)<.001;
        checks.pack= Math.abs(g.waveHp-BAL.hp(20+18*.34)*1.30)<.001;
        checks.cap=BAL.endlessCap(20,false)===20&&BAL.endlessCap(38,false)===12&&BAL.endlessCap(45,true)===9;
        checks.ramp=[15,20,21,37,38,39,49,100].every(n=>
          BAL.packWave(n)>BAL.packWave(n-1)&&BAL.bossWave(n)>BAL.bossWave(n-1)&&
          (n>20||BAL.packWave(n)===n&&BAL.bossWave(n)===n));
        p.nextLockAt=0;
        checks.packLock=fireTest.reserveLock(p)&&Math.abs(p.nextLockAt-g.time-3.1)<1e-5;
        checks.escort=BAL.escortBudget(20)===BAL.budget(20)&&BAL.escortBudget(40)===BAL.budget(20)+5;
        const oldBoss=g.boss;
        g.wave=45;
        g.boss={type:'blackKnight',state:'cwind',r:.97};
        p.nextLockAt=0;
        checks.charge=!fireTest.reserveLock(p)&&fireTest.chargeRadius(g.boss,p)===g.boss.r+p.r+.55;
        g.boss.state='cleave';checks.cleave=!fireTest.reserveLock(p);
        g.boss.state='rec';checks.recovery=fireTest.reserveLock(p)&&Math.abs(p.nextLockAt-g.time-4.2)<1e-5;
        g.boss=oldBoss;
        return checks;
      });
      for(const [key,ok] of Object.entries(result))assert(ok,cls+' '+key+' '+JSON.stringify(result));
      assert.deepEqual(errors,[]);await ctx.close();
      console.log('PASS '+cls+' lock, interception, cover, control, invulnerability, spread and endless scaling');
    }
  }finally{await browser?.close();await server.stop();}
});
