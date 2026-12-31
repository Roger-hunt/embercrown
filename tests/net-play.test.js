'use strict';
// Real keyboard and WebSocket, no bot driver or state injection.
const assert=require('node:assert/strict');
const {launch,openGame,startServer,main,sleep}=require('./lib');
const jitter=require('./net-jitter');
main(async()=>{
  const srv=await startServer(13978),browser=await launch();
  try{
    for(const mode of ['btnCoop','btnMoon']){
      const {ctx,page,errors}=await openGame(browser,srv.url+'?perf=1',{init:jitter});
      await page.click('#btnOnline');
      await page.click('#'+mode);
      await page.click('#coopGo');
      await page.waitForFunction(()=>__arena.net.warm?.rigs.length>0,null,{timeout:6000});
      await page.waitForFunction(()=>__arena.net.coop.stage==='fight');
      const pos=()=>page.evaluate(()=>{
        const {lp,sx,sz,ping,perf}=__arena.net;
        return {x:lp.x,z:lp.z,error:Math.hypot(lp.x-sx,lp.z-sz),ping:Math.round(ping),...perf};
      });
      const start=await pos();
      await page.keyboard.down('a');
      await sleep(420);
      await page.keyboard.up('a');
      const stop=await pos();
      await sleep(610);
      const end=await pos();
      const moved=Math.hypot(stop.x-start.x,stop.z-start.z);
      console.log(mode,{moved,end});
      assert(moved>.45&&end.error<.45);
      assert.match(await page.innerText('#netStats'),/FPS.+Hz/);
      assert(await page.isVisible('#netStats'));
      const download=page.waitForEvent('download',{timeout:5000});
      await page.click('#netExport');
      const file=await (await download).path();
      const data=JSON.parse(require('node:fs').readFileSync(file));
      assert(data.current.recent.some(row=>row.ackCount>0&&row.ackMs>=40));
      assert(!/ticket|token|password|name/i.test(JSON.stringify(data)));
      assert.deepEqual(errors,[]);
      await ctx.close();
    }
    console.log('PASS keyboard movement, regroup preload, authoritative stop and diagnostics');
  }finally{await browser.close();await srv.stop();}
});
