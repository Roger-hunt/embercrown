'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,sleep}=require('./lib');
const drive=require('./moon-driver');
function record(){
  const Native=WebSocket;
  window.WebSocket=class extends Native{
    constructor(...args){
      super(...args);
      this.addEventListener('message',e=>{
        const msg=JSON.parse(e.data);
        if(msg.t==='welcome')this.id=msg.id;
        if(msg.t==='roster')this.list=msg.list;
        if(msg.t!=='s')return;
        this.world=msg.w;
        const c=msg.w.coop;
        if(c?.world?.room==='court'){
          const p=msg.w.p.find(p=>p[0]===this.id),now=performance.now();
          window.portalProbe??={arrival:now,z:p[2],stage:c.stage};
          if(c.stage==='fight')portalProbe.ready??=now-portalProbe.arrival;
          if(Math.abs(p[2]-portalProbe.z)>.1)portalProbe.moved??=now-portalProbe.arrival;
        }
      });
    }
    send(data){
      const m=JSON.parse(data);
      if(m.t==='in'&&this.world?.coop?.world?.room==='gate'&&this.list)
        Object.assign(m,window.drive(this.world,this.list,this.id));
      super.send(JSON.stringify(m));
    }
  };
}
main(async()=>{
  const touch=process.argv.includes('--touch');
  const srv=await startServer(13987),browser=await launch();
  try{
    const {page,ctx,errors}=await openGame(browser,srv.url,{
      context:{hasTouch:touch,viewport:{width:844,height:390}},
      init:'window.drive='+drive.toString()+';('+record.toString()+')();',
      documentTransform:html=>html.replace('const ruins = window.MoonRuins(',`
        window.builds=[];
        const online=window.MoonOnline;
        window.MoonOnline=(h,stage,model)=>{
          const build=stage.build;
          stage.build=(...args)=>{
            const start=performance.now();build(...args);
            window.builds.push([args[0].room,performance.now()-start]);
          };
          return online(h,stage,model);
        };
        const ruins = window.MoonRuins(`)
    });
    if(touch)await page.tap('#btnOnline');else await page.click('#btnOnline');
    await page.click('#btnMoon');await page.click('#coopGo');
    await page.waitForFunction(()=>__arena.net.coop.stage==='quest',null,{timeout:65000});
    await page.click('#coopGo');
    await page.waitForFunction(()=>__arena.net.coop.stage==='fight');
    let release;
    if(touch){
      const cdp=await ctx.newCDPSession(page);
      const press=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await page.waitForSelector('#stick');
      const r=await page.locator('#stick').boundingBox();
      const center={x:r.x+r.width/2,y:r.y+r.height/2,id:1};
      await press('touchStart',[center]);
      await press('touchMove',[{...center,y:r.y+2}]);
      release=()=>press('touchEnd',[]);
    }else{
      await page.keyboard.down('w');
      release=()=>page.keyboard.up('w');
    }
    await page.waitForFunction(()=>window.portalProbe?.ready!==undefined,null,{timeout:15000});
    await sleep(400);await release();await sleep(400);
    const out=await page.evaluate(()=>({gate:portalProbe,builds,travel:portalProbe.z-__arena.net.sz}));
    console.log(touch?'touch':'keyboard',out);
    assert.deepEqual(errors,[]);
    assert.equal(out.gate.stage,'fight');
    assert(out.gate.moved<500&&out.travel>1,'held input must continue across the portal');
  }finally{await browser.close();await srv.stop();}
});
