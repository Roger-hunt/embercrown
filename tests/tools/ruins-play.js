'use strict';
// Accelerated move + basic attack test. No invulnerability, teleports, damage overrides or item grants.
const {startServer,openGame,launch,PASS,main}=require('../lib');
main(async()=>{
  const server=await startServer(3964),browser=await launch();
  try{
    for(const cls of ['knight','ranger','mage']){
      const {ctx,page,errors}=await openGame(browser,server.url+'pve/?class='+cls,{gate:false,
        init:()=>{localStorage['embercrown-best-cleared']??='1';localStorage.setItem('ec_quality','low');localStorage.setItem('ec_autoatk','1');},
        documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
          'window.advance = () => {game.time+=.05;updatePlayer(.05);updateEnemies(.05);updateProjectiles(.05);updateZones(.05);ruins.tick(.05);updateFx(.05);updateParticles(.05);};window.__arenaCtl = ctl;')});
      await page.fill('#inPass',PASS);await page.click('#btnGate');await page.click('#ruinsStart');
      const result=await page.evaluate(()=>{
        const {game:g,player:p,keys}=__arena,r=g.ruins;
        const distance=n=>Math.hypot(p.x-n.x,p.z-n.z),nearest=arr=>arr.slice().sort((a,b)=>distance(a)-distance(b))[0];
        let attempts=0;
        for(let i=0;i<36000;i++){
          if(g.state==='upgrade')document.getElementById('boon-0').click();
          if(g.state==='ruinsChoice')document.getElementById('ruinsSkip').click();
          for(let step=0;step<2&&g.state==='ruinsQuest';step++)document.getElementById('questAction').click();
          if(g.state!=='playing')break;
          let goal;
          if(r.entry)goal={x:0,z:0};
          else if(r.song)goal=nearest(r.song.safe);
          else if(r.combat){
            goal=nearest(g.enemies.filter(e=>e.kind==='pin'))||nearest(g.enemies);
            if(goal&&distance(goal)<(r.cls==='knight'?2.4:5))goal=null;
            const swing=g.enemies.find(e=>e.warn?.kind==='slash'&&distance(e)<e.warn.len+.2);
            if(swing){
              const a=swing.warn.a+Math.PI/2;
              goal={x:swing.x+Math.sin(a)*4,z:swing.z+Math.cos(a)*4};
            }
            if(r.flower?.target===p)goal=r.flower.goal;
            const pool=r.pools.find(o=>distance(o)<o.r+.3);
            if(pool)goal={x:0,z:-2};
          }else if(r.blocked)goal={x:0,z:0};
          else goal=r.doors.find(d=>d.to!== 'grove'&&(d.to!=='lesson'||!r.done.lesson));
          if(goal&&distance(goal)>.65){
            __arenaCtl.yaw=Math.atan2(goal.x-p.x,goal.z-p.z);keys.KeyW=true;
          }else keys.KeyW=false;
          advance();attempts++;
        }
        return {cls:r.cls,state:g.state,room:r.room,seconds:Math.round(r.time),cause:r.cause,damage:Math.round(100*r.stats.player/(r.stats.npc+r.stats.player)),hp:p.hp,
          rescues:r.stats.rescues,songs:r.stats.songs,pins:r.stats.pins,fights:r.stats.fights.map(f=>[f.room,Math.round(f.seconds)]),attempts};
      });
      console.log(JSON.stringify(result));if(errors.length)throw Error(errors.join(' '));
      await ctx.close();
    }
  }finally{await browser.close();await server.stop();}
});
