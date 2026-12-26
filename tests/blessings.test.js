'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');

main(async()=>{
  const server=await startServer(3974),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      context:{locale:'zh-CN'},
      init:()=>{localStorage.ec_autoatk='0';localStorage.ec_quality='low';},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.blessTest={BOONS,heroAttack,useSkill,ultCast,updatePlayer,updateWave,healKill,grantBoon};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(45000);
    const reload=async()=>{await reloadToMenu(page);await page.click('#btnContinue');};
    const read=()=>page.evaluate(()=>{
      const {player:p,game:g}=__arena;
      return [g.wave,g.phase,p.boons.map(x=>[blessTest.BOONS.indexOf(x.boon),x.count]),p.atkMul,p.maxHp,p.cdr];
    });
    await page.click('#hero-knight');await page.click('#btnStart');
    assert.equal(await page.textContent('#hpTxt'),'215 / 215');
    const choices=await page.locator('.boon').allTextContents();
    assert.equal(choices.length,3);assert.doesNotMatch(choices.join(''),/层|\d\/\d/);
    await reload();
    assert.deepEqual(await page.locator('.boon').allTextContents(),choices);
    assert.deepEqual(await read(),[1,'opening',[],1,215,1]);
    await page.keyboard.press('1');
    const result=await page.evaluate(()=>{
      const a=__arena,p=a.player,g=a.game;
      document.querySelector('#boon-1').click();
      a.openUpgrade();
      const attack=p.atkMul;
      const item=RunGear.receive(p.gear,{slot:'weapon',rank:5,style:'base',prefix:'fierce'}).item;
      RunGear.swap(p.gear,'weapon',item);p.gear.temper={weapon:5};RunGear.apply(p);
      const withWeapon=p.atkMul;
      RunGear.swap(p.gear,'weapon');RunGear.apply(p);
      a.startWave(14);
      const count=g.spawnQ.filter(x=>x==='goblin'||x==='deepOne').length;
      g.phase='fight';g.spawnQ.length=0;p.crit=0;p.res=40;p.cds.e=8;p.cds.u=12;
      const mob=Array.from({length:5},(_,i)=>a.spawnEnemy('goblin',(i-2)*.7,2));
      blessTest.useSkill(p,0,0);
      const left=mob.map(e=>e.hp);
      mob[2].hp=20;
      blessTest.heroAttack(p,0);
      const finished=g.kills;
      for(const e of mob)if(!e.dead)a.hurtEnemy(e,1000);
      const stats=[mob[0].maxHp,g.kills,p.res,p.cds.q,p.cds.e,p.cds.u];
      p.hp=100;blessTest.updateWave(.01);
      const cleared=[g.state,g.phase,g.phaseT,p.hp];
      blessTest.updateWave(2.01);g.phaseT=500;
      return {attack,withWeapon,count,left,finished,stats,cleared};
    });
    assert.equal(result.attack,1.09);assert.equal(result.withWeapon,1.31);
    assert.ok(result.count>=4);
    const [hp,kills,res,q,e,u]=result.stats;
    assert.ok(result.left[0]>=92&&result.left[0]<=100);assert.ok(result.left[4]>=92&&result.left[4]<=100);
    assert.ok(result.left[2]>=72&&result.left[2]<=84);
    for(const i of [1,3])assert.ok(result.left[i]>=92&&result.left[i]<=100);
    assert.equal(result.finished,1,'one basic hit finishes one wounded target');
    assert.deepEqual([hp,kills,res],[130,5,45]);
    assert.ok(Math.abs(q-.85)<1e-6);assert.ok(Math.abs(e-6.95)<1e-6);assert.ok(Math.abs(u-10.25)<1e-6);
    assert.deepEqual(result.cleared,['playing','cleared',2,112.9]);
    assert.deepEqual(await read(),[15,'intro',[[1,1]],1.09,215,1]);
    await reload();
    assert.deepEqual(await read(),[15,'intro',[[1,1]],1.09,215,1]);
    console.log('PASS one opening choice, additive weapon/forge, 5-target cleave, capped hit/kill CDR and auto-advance');
    await page.evaluate(()=>{
      const boons=blessTest.BOONS.flatMap((b,i)=>b.instant?[]:[{i,c:8}]);
      __arena.startGame({cls:'ranger',cycle:3,wave:100,cleared:true,boons,pending:[1,7,0],hp:99});
    });
    assert.deepEqual(await read(),[101,'opening',[],1,140,1]);
    await reload();
    assert.deepEqual(await read(),[101,'opening',[],1,140,1]);
    await page.click('#boon-2');
    assert.deepEqual(await read(),[101,'intro',[[2,1]],1,153,1]);
    await reload();assert.equal(await page.evaluate(()=>__arena.player.hp),112);
    const state=await page.evaluate(()=>{
      const a=__arena;
      a.startGame({cls:'mage',wave:1,res:98,boons:[]});
      document.querySelector('#boon-1').click();
      const p=a.player;
      p.cds.q=3;p.cds.e=5;p.cds.dodge=2;
      a.hurtEnemy(a.spawnEnemy('slime',10,10),1e4);
      for(const child of a.game.enemies.slice())a.hurtEnemy(child,1e4);
      return [p.cdr,p.res,p.cds.q,p.cds.e,p.cds.dodge];
    });
    assert.deepEqual(state,[.94,100,2.55,4.55,2]);
    const nova=await page.evaluate(()=>{
      const a=__arena,p=a.player;
      // A goblin has a 0.45 collision radius. Probe both sides of the new edge.
      const targets=[6.64,6.66].map(x=>a.spawnEnemy('goblin',p.x+x,p.z));
      p.cds.q=0;p.crit=0;p.cdr=1;
      blessTest.useSkill(p,0,0);
      return [p.cds.q,...targets.map(e=>[e.freeze,e.hp<e.maxHp])];
    });
    assert.deepEqual(nova,[7.5,[2.4,true],[0,false]]);
    console.log('PASS Frost Nova radius, freeze duration and cooldown');
    const damage=await page.evaluate(()=>{
      const a=__arena;
      a.startGame({cls:'knight',wave:14,res:100});
      document.querySelector('#boon-0').click();
      const p=a.player;p.crit=0;
      const weapon=RunGear.receive(p.gear,{slot:'weapon',rank:9,style:'frost',special:'storm'}).item;
      RunGear.swap(p.gear,'weapon',weapon);
      const random=Math.random;
      try{
        Math.random=()=>.5;
        const enemies=Array.from({length:5},(_,i)=>a.spawnEnemy('goblin',(i-2)*.7,2));
        const rear=a.spawnEnemy('goblin',0,-1);
        const flank=a.spawnEnemy('goblin',-4,0);
        a.game.wave=15;
        const elite=a.spawnEnemy('orc',0,-2,{elite:true});
        __arenaCtl.target=enemies[0];
        const hit=level=>{
          p.gear.temper={weapon:level};RunGear.apply(p);p.cds.q=0;
          for(const e of enemies)e.hp=e.maxHp;
          blessTest.useSkill(p,0,0);
          return [...enemies,rear,flank].map(e=>e.maxHp-e.hp);
        };
        const base=hit(0),forged=hit(5);
        p.hp=100;blessTest.ultCast(0,0);
        for(let i=0;i<48;i++)blessTest.updatePlayer(.05);
        return {base,forged,kills:a.game.kills,heal:p.hp-100,elite:elite.maxHp-elite.hp};
      }finally{Math.random=random;}
    });
    assert.deepEqual(damage.base,[62,41,41,41,41,0,0]);
    assert.deepEqual(damage.forged,[68,44,44,44,44,0,0]);
    assert.deepEqual([damage.kills,damage.heal,damage.elite],[7,16,8*21]);
    console.log('PASS main target, four weaker secondary hits, no rear cleave, 360 Whirlwind, elite and leech');
    console.log('PASS legacy clear migration, no replayed stacks, single HP grant and no split refunds');
    // Keep the dungeon catalog and its mastery/kill-heal caps covered independently.
    const old=await page.evaluate(()=>{
      const a=__arena;
      a.startGame({cls:'ranger',wave:1});
      const p=a.player;
      for(const i of [7,4])blessTest.grantBoon(p,blessTest.BOONS[i],8);
      blessTest.heroAttack(p,0);p.hp=10;
      for(let i=0;i<10;i++)blessTest.healKill(p.killHeal);
      return [p.mastery,p.killHeal,p.hp,a.game.projectiles.map(b=>[b.a,b.dmg])];
    });
    assert.deepEqual(old,[2,2,11.4,[[0,16],[-.11,8],[.11,8]]]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await server.stop();}
});
