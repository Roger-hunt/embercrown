'use strict';
const {launch,openGame,main,sleep,startServer}=require('./lib');
const assert=require('node:assert/strict');
function record(){
  localStorage.ec_quality='low';
  const Native=WebSocket;
  window.delay={};
  addEventListener('keydown',e=>{
    if(e.code==='Digit5'&&!e.repeat)delay.key=performance.now();
  });
  window.WebSocket=class extends Native{
    send(data){
      const m=JSON.parse(data);
      if(m.t==='in'&&(m.b&8)&&!delay.sent)delay.sent=performance.now();
      super.send(data);
    }
    constructor(...args){
      super(...args);
      this.addEventListener('message',e=>{
        if(e.isTrusted){
          e.stopImmediatePropagation();
          const rawAt=performance.now();
          setTimeout(()=>{
            const delayed=new MessageEvent('message',{data:e.data});
            delayed.rawAt=rawAt;
            if(this.readyState===1)this.dispatchEvent(delayed);
          },44);
          return;
        }
        const m=JSON.parse(e.data);
        if(m.t!=='s')return;
        const net=__arena.net;
        for(const v of m.w.ev){
          if(v.id===net.id&&v.e==='atk')window.events.push([v.k,performance.now(),v.dur,e.rawAt]);
          if(v.id===net.id&&v.e==='hit')window.hits++;
        }
      });
    }
  };
  window.events=[];window.points=[];window.hits=0;
  function sample(){
    const n=window.__arena?.net;
    if(n?.me)window.points.push([performance.now(),n.lp.x,n.lp.z,n.sx,n.sz,n.lp.dashT,n.me.flags]);
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}
main(async()=>{
  // Optionally sample a saved index.html with exactly the same server and inputs.
  const baseline=process.argv[2]==='--compare'?require('node:fs').readFileSync(process.argv[3],'utf8'):null;
  const pvp=process.argv.includes('--pvp');
  const server=await startServer(pvp?13981:13979),browser=await launch();
  try{
    for(const old of baseline?[true,false]:[false])
    for(const mode of pvp?['btnOpenCreate']:['btnCoop','btnMoon'])
    for(const skill of ['charge','roll','blink']){
      const {ctx,page,errors}=await openGame(browser,server.url,{init:record,documentTransform:old?()=>baseline:null});
      try{
        await page.click('#btnOnline');
        if(skill!=='charge')await page.click(skill==='roll'?'#pvp-ranger':'#pvp-mage');
        await page.click('#'+mode);
        if(pvp){
          await page.evaluate(()=>{document.getElementById('inBots').value='0';});
          await page.click('#btnCreateGo');await page.click('#btnDiffGo');
          await page.waitForFunction(()=>__arena.game.state==='mp'&&__arena.net.me&&!__arena.net.coop);
        }else{
          await page.click('#coopGo');
          await page.waitForFunction(()=>__arena.net.coop.stage==='fight');
        }
        if(skill==='charge'&&!pvp){
          // Cross the gate and close the gap even if an ally draws the guards.
          if(mode==='btnMoon')await page.keyboard.down('w');
          await page.waitForFunction(()=>{
            const {ents,lp}=__arena.net;
            return [...ents.values()].some(e=>e.mob&&!e.dead&&Math.hypot(e.x-lp.x,e.z-lp.z)<2.4);
          },null,{timeout:9000});
          if(mode==='btnMoon')await page.keyboard.up('w');
        }
        await page.keyboard.down('Digit5');
        await page.waitForFunction(k=>events.some(e=>e[0]===k),skill,{timeout:2500});
        await page.keyboard.up('Digit5');
        await sleep(350);
        await page.keyboard.down('Digit2');await sleep(110);await page.keyboard.up('Digit2');
        await sleep(1050);
        const out=await page.evaluate(k=>{
          const [,start,duration,raw]=events.find(e=>e[0]===k);
          const error=([,x,z,sx,sz])=>Math.hypot(x-sx,z-sz);
          const stopped=points.filter(p=>p[0]>start&&p[0]<start+450&&!(p[6]&12));
          let worstFrame=0;
          for(let i=1;i<points.length;i++){
            if(points[i][0]>=delay.key&&points[i-1][0]<=start)
              worstFrame=Math.max(worstFrame,points[i][0]-points[i-1][0]);
          }
          return {duration,hits,keyToSend:Math.round(delay.sent-delay.key),sendToRaw:Math.round(raw-delay.sent),
            delivery:Math.round(start-raw),keyToConfirm:Math.round(start-delay.key),worstFrame:Math.round(worstFrame),
            actions:events.map(e=>e[0]),ping:Math.round(__arena.net.ping),
            extraFrames:stopped.filter(p=>p[5]>0).length,peak:Math.max(...stopped.map(error)),samples:stopped.length,
            residual:error(points.find(p=>p[0]>start+340))};
        },skill);
        console.log(old?'before':'current',mode,skill,out);
        assert(out.samples>0&&Number.isFinite(out.keyToSend));
        assert.deepEqual(errors,[]);
        if(skill==='charge'&&!pvp)assert.equal(out.duration,0.6,'charge did not lock on');
        if(!old){
          assert.equal(out.extraFrames,0);
          assert(out.peak<1.2,'continued past server stop');
          assert(out.residual<0.4,'did not settle after dash');
        }
      }finally{await ctx.close();}
    }
  }finally{await browser.close();await server.stop();}
});
