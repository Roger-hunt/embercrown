'use strict';
// One actual WebGL scene per encounter, drawn with and without instancing.
const assert=require('node:assert/strict');
const {launch,openGame,main,startServer}=require('./lib');
main(async()=>{
  const server=await startServer(13980),browser=await launch();
  try{
    for(const quality of ['low','med','high'])for(const mode of ['btnCoop','btnMoon']){
      const {ctx,page,errors}=await openGame(browser,server.url,{
        render:true,context:{viewport:{width:844,height:390}},
        init:"localStorage.ec_quality='"+quality+"';",
        documentTransform:html=>html.replace('renderer.render(scene, camera);','camera.updateMatrixWorld();')
          .replace('window.__arenaCtl = ctl;', 'window.renderTest={scene,renderer,camera,setFlash}; window.__arenaCtl = ctl;')
      });
      try{
        await page.click('#btnOnline');await page.click('#'+mode);await page.click('#coopGo');
        await page.waitForFunction(()=>__arena.net.coop.stage==='fight');
        if(mode==='btnMoon')await page.keyboard.down('w');
        await page.waitForFunction(()=>[...__arena.net.ents.values()].filter(e=>e.mob&&!e.dead).length>=3);
        await page.keyboard.up('w');
        const result=await page.evaluate(()=>{
          const {scene,renderer,camera,setFlash}=renderTest,hook=scene.onBeforeRender;
          renderer.setSize(422,195,false);
          const gl=renderer.getContext();
          const original=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4),test=new Uint8Array(original.length);
          const mobs=[...__arena.net.ents.values()].filter(e=>e.mob);
          function draw(batch){
            scene.onBeforeRender=batch?hook:()=>{};
            renderer.render(scene,camera);
            gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,batch?test:original);
            if(gl.getError())throw Error('WebGL error');
            const {calls,triangles}=renderer.info.render;
            return {calls,triangles};
          }
          const rows=[];
          let normal;
          for(const hit of [false,true,false]){
            for(const e of mobs)setFlash(e,hit);
            const row={hit,original:draw(false),batched:draw(true),changed:0};
            if(!normal)normal=test.slice();
            row.flashPixels=0;
            for(let i=0;i<test.length;i+=4){
              for(let j=i;j<i+3;j++)if(Math.abs(test[j]-normal[j])>4){row.flashPixels++;break;}
              for(let j=i;j<i+3;j++)if(Math.abs(test[j]-original[j])>4){row.changed++;break;}
            }
            rows.push(row);
          }
          return {rows,shadows:renderer.shadowMap.enabled,pixels:original.length/4};
        });
        console.log(quality,mode,JSON.stringify(result));
        assert.deepEqual(errors,[]);
        assert.equal(result.shadows,quality!=='low');
        for(const row of result.rows){
          assert.equal(row.flashPixels>0,row.hit,'hit must change the image and clear afterwards');
          assert(row.changed/result.pixels<0.001,'visual difference exceeds 0.1%');
          assert.equal(row.original.triangles,row.batched.triangles);
          assert(row.batched.calls<row.original.calls);
        }
        assert.deepEqual(result.rows[0],result.rows[2]);
      }finally{await ctx.close();}
    }
  }finally{await browser.close();await server.stop();}
});
