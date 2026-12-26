'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main}=require('./lib');

main(async()=>{
  const server=await startServer(3942);
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,server.url,{
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.propTest={updateEnemies,updateZones,updateArenaProps,updateWave,pollGamepad,createRig};window.__arenaCtl = ctl;')
    });
    await page.click('#btnStart');await page.click('#boon-0');
    const checks=await page.evaluate(()=>{
      const {game:g,player:p,startWave,spawnEnemy}=__arena;
      const {updateEnemies,updateZones,updateArenaProps,updateWave,pollGamepad,createRig}=propTest;
      const ok={};
      for(const type of ['sapper','bannerOrc']){
        for(const quality of ['low','medium','high']){
          const a=createRig(type,quality),b=createRig(type,quality);
          ok[type+quality]=a.modelKey===type&&a.torso!==b.torso&&a.head!==b.head;
        }
      }
      startWave(3);
      g.spawnQ=[];g.phase='fight';
      updateArenaProps(.01);
      const keg=g.props.find(k=>k.kind==='keg');
      let disposed=0;
      for(const m of keg.materials)m.addEventListener('dispose',()=>disposed++);
      const victims=['sapper','bannerOrc','goblin'].map(t=>spawnEnemy(t,keg.x,keg.z));
      for(const e of victims)e.hp=1;
      victims[2].kx=9;
      p.cds.u=11;
      updateEnemies(.01);
      ok.multi=victims.every(e=>e.dead)&&!g.enemies.length&&!g.props.includes(keg)&&p.cds.u===11&&disposed===2;
      ok.fuse=g.zones.some(z=>z.kind==='sapperblast');
      updateWave(.01);
      const bar=document.getElementById('arenaModBar');
      ok.choice=g.phase==='cleared'&&g.phaseT===6&&!bar.hidden&&bar.children.length===3;
      p.x=keg.x;p.z=keg.z;p.inv=0;
      const hp=p.hp;
      updateZones(.9);
      ok.safe=p.hp===hp;
      window.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit2'}));
      bar.firstChild.click();
      ok.keyboard=bar.hidden&&g.arenaMods.join()==='pillarSlam';
      startWave(6);g.spawnQ=[];g.phase='fight';updateWave(.01);
      const gp={index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
      navigator.getGamepads=()=>[gp];
      pollGamepad(.02);gp.buttons[1].pressed=true;pollGamepad(.02);
      ok.pad=bar.hidden&&g.arenaMods.join()==='pillarSlam,chainWave'&&bar.querySelectorAll('kbd svg').length===3;
      return ok;
    });
    for(const [k,v] of Object.entries(checks))assert(v,k+' '+JSON.stringify(checks));
    assert.deepEqual(errors,[]);
    console.log('PASS variant rigs, simultaneous keg kills, safe clear, keyboard and gamepad modifiers');
  }finally{await browser?.close();await server.stop();}
});
