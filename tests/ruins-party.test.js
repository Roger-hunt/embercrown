'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,PASS,frames,main}=require('./lib');
main(async()=>{
  const browser=await launch(),server=await startServer(3967);
  try{
    for(const partner of ['mage','ranger']){
      const {ctx,page,errors}=await openGame(browser,server.url+'pve/?class=knight&partner='+partner,{
        gate:false,documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
          'window.partyStep=()=>ruins.tick(.05);window.__arenaCtl = ctl;'),
        init:()=>{localStorage['embercrown-best-cleared']??='1';
          localStorage.setItem('ec_quality','low');localStorage.setItem('ec_autoatk','0');
          // Force opposite preview rolls across reloads, leaving the run seed untouched.
          const random=crypto.getRandomValues.bind(crypto);
          crypto.getRandomValues=a=>{
            if(a instanceof Uint8Array&&a.length===1){
              const mage=new URLSearchParams(location.search).get('partner')==='mage';
              a[0]=Number(mage!==!!localStorage.ec_ruins_v1);return a;
            }
            return random(a);
          };
        }});
      await page.fill('#inPass',PASS);await page.click('#btnGate');await page.click('#ruinsStart');
      const ids=()=>page.evaluate(()=>__arena.game.ruins.party.map(n=>n.id));
      assert.deepEqual(await ids(),[partner,'priest']);
      assert.deepEqual(await page.locator('#ruinsParty .ally-portrait').evaluateAll(list=>
        list.map(face=>[face.classList[1],face.offsetWidth>0&&getComputedStyle(face).backgroundImage.includes('party.webp')])),[[partner,true],['priest',true]]);
      await page.reload();await page.click('#ruinsContinue');assert.deepEqual(await ids(),[partner,'priest']);
      await page.evaluate(()=>{const p=__arena.player;p.z=2;p.hp=p.maxHp*.53;});
      await page.waitForFunction(()=>__arena.game.ruins.party[1].healCD>0);
      assert.ok(await page.evaluate(()=>__arena.player.hp>.65*__arena.player.maxHp));
      await page.keyboard.down('Digit3');await page.waitForFunction(()=>__arena.player.wallT>0);await page.keyboard.up('Digit3');
      assert.ok(await page.evaluate(()=>__arena.game.enemies.some(e=>e.forced===__arena.player&&e.taunt>__arena.game.ruins.time)));
      await page.evaluate(()=>{const p=__arena.player;p.hp=p.maxHp*.35;});await frames(page,3);
      assert.ok(await page.evaluate(()=>__arena.game.ruins.party.every(n=>n.ward>0)&&__arena.player.ward>0));
      await page.waitForFunction(()=>__arena.game.enemies.some(e=>e.lightUntil>__arena.game.ruins.time));
      await page.evaluate(()=>{const {game:g,player:p}=__arena;g.ruins.rescued=true;p.hp=0;p.dead=true;});
      await page.click('#ruinsRetry');assert.deepEqual(await ids(),[partner,'priest']);
      const report=await page.evaluate(()=>{
        const {game:g,player:p,hurtEnemy}=__arena,r=g.ruins,n=r.party[0];
        const check=(v,msg)=>{if(!v)throw Error(n.id+' '+msg);};
        const step=(count=1)=>{for(let i=0;i<count;i++)partyStep();};
        p.z=2;step();n.res=0;step(2);
        check(!n.cast,'insufficient resource');
        n.res=100;step();
        check(n.cast&&n.frame.skill.textContent===n.cast.label&&n.cast.target.x===0,'cluster and HUD');
        const label=n.cast.label;
        // Lose the whole pack during wind-up. Reacquire the new pin with no wasted cost.
        for(const e of g.enemies.slice())hurtEnemy(e,1e6);
        step();check(!n.cast&&n.res===100&&n.ultCD<=0,'cancel');
        for(let i=0;i<16&&!n.cast;i++)step();
        check(n.cast?.target.kind==='pin','approach before spending the burst on escorts');
        const pin=n.cast.target;
        p.dead=true;p.hp=0;r.down=12;r.helper=n;r.progress=.1;step();
        check(!n.cast&&n.res===100&&n.ultCD<=0,'rescue overrides burst');
        p.dead=false;p.hp=p.maxHp;r.progress=0;r.helper=null;step();
        check(n.cast?.target===pin,'reacquired');
        const before=pin.hp;
        for(let i=0;i<25&&!r.stats.ultimates;i++)step();
        const {casts,hits,damage}=r.stats.ultimates;
        check(casts===1&&hits===3&&damage>before-pin.hp&&pin.hp>0&&pin.hp<before,'multi-hit pin');
        check(n.ultCD===14&&n.res===80&&n.frame.skill.textContent===label,'release, cooldown and cost');
        step(36);check(r.stats.ultimates.casts===1,'no repeated burst');
        // Move to the actual captain and isolate the stagger multiplier from priest attacks.
        r.victory=true;step();
        p.x=r.doors[0].x;p.z=r.doors[0].z;step();document.getElementById('questAction').click();
        p.x=0;p.z=0;step();p.z=r.doors[0].z;step();p.z=7;step();
        const boss=g.boss;
        for(const e of g.enemies.slice())if(e!==boss)hurtEnemy(e,1e6);
        n.z=5;n.ultCD=n.cd=0;n.res=100;r.party[1].cd=10;
        step();check(!n.cast,'save for mechanic');
        boss.stagger=3;n.cd=0;
        for(let i=0;i<25&&r.stats.ultimates.casts===1;i++)step();
        check(r.stats.ultimates.damage-damage===Math.round((n.id==='mage'?112:126)*1.25),'stagger');
        return {label,...r.stats.ultimates};
      });
      console.log('PASS companion burst',report);
      assert.deepEqual(errors,[]);await ctx.close();
      console.log('PASS knight + '+partner+' + priest, reload, taunt, heal, ward, mark and retry');
    }
    const {page,errors}=await openGame(browser,server.url+'pve/?class=mage',{
      gate:false,init:()=>{localStorage['embercrown-best-cleared']??='1';localStorage.ec_quality='low';localStorage.ec_autoatk='0';localStorage.ec_lang='zh';},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',`
        window.advance=()=>{game.time+=.05;updatePlayer(.05);updateEnemies(.05);
          updateProjectiles(.05);updateZones(.05);ruins.tick(.05);updateFx(.05);updateParticles(.05);};
        window.__arenaCtl = ctl;`)});
    await page.fill('#inPass',PASS);await page.click('#btnGate');await page.click('#ruinsStart');
    const result=await page.evaluate(()=>{
      const {game:g,player:p}=__arena,r=g.ruins,[tank,priest]=r.party;
      if(tank.root.userData.appearance!=='starshield')throw Error('companion knight not using default kit');
      p.z=7;advance();r.victory=true;advance();
      p.x=r.doors[0].x;p.z=r.doors[0].z;advance();document.getElementById('questAction').click();
      p.x=0;p.z=0;advance();p.z=r.doors[0].z;advance();p.z=7;advance();
      const b=g.boss,swings=[];
      let prev,blocked=false;
      // Maintain ranged damage and order a switch during the banner phase.
      for(let i=0;i<200;i++){
        if(i===120)b.hp=5400;
        if(i===121){r.focus=g.enemies.find(e=>e.kind==='pin');r.focusUntil=r.time+5;}
        if(i%10===0)__arena.hurtEnemy(b,45);
        advance();
        if(tank.blockUntil>r.time)blocked=true;
        const w=b.warn;
        if(w&&w!==prev){
          const outside=m=>Math.cos(Math.atan2(m.x-b.x,m.z-b.z)-w.a)<Math.cos(w.half);
          swings.push({len:w.len,safe:w.target===tank&&outside(p)&&outside(priest)});
        }
        prev=w;
      }
      // Isolate the priest's cast from damage and force a change of patient.
      for(const e of g.enemies){e.stun=4;e.warn=null;}
      g.projectiles.length=0;
      Object.assign(priest,{res:100,healCD:0,wardCD:0});
      p.hp=p.maxHp*.6;advance();
      const cast=priest.cast?.target===p&&priest.frame.skill.textContent.includes('你');
      tank.hp=tank.maxHp*.35;advance();
      return {swings,blocked,cast,hp:tank.hp/tank.maxHp,ward:p.ward/p.maxHp,mana:priest.res,
        label:priest.frame.skill.textContent,bar:priest.frame.resource.style.width,
        height:document.getElementById('ruinsParty').offsetHeight};
    });
    assert.ok(result.swings.some(s=>s.len===5)&&result.swings.every(s=>s.safe),JSON.stringify(result.swings));
    assert.ok(result.blocked&&result.cast);
    assert.ok(Math.abs(result.hp-.58)<.001&&Math.abs(result.ward-.15)<.001);
    assert.equal(result.mana,58);assert.equal(result.bar,'58%');assert.match(result.label,/洛铎/);
    assert.ok(result.height>0&&result.height<=85);
    assert.deepEqual(errors,[]);
    console.log('PASS tank facing, banner focus, block, emergency retarget, shield, mana and compact HUD');
  }finally{await browser.close();await server.stop();}
});
