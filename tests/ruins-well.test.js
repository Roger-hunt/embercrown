'use strict';
// Real WebGL, including the first draw. Count uploads instead of asserting wall
// times, which vary drastically between SwiftShader and hardware rendering.
const assert=require('node:assert/strict');
const {main,startServer,launch,openGame,PASS}=require('./lib');
main(async()=>{
  const server=await startServer(3984),browser=await launch();
  let release;
  const delayed=new Promise(resolve=>{release=resolve;});
  try{
    const {page,errors}=await openGame(browser,server.url+'pve/?class=mage',{
      render:true,gate:false,context:{locale:'zh-CN',viewport:{width:812,height:375},isMobile:true,hasTouch:true},
      init:()=>{
        localStorage['embercrown-best-cleared']='1';localStorage.ec_autoatk='0';localStorage.ec_quality='low';
        window.played=[];
      },
      documentTransform:html=>html
        .replace('function playVoice(src, vol = 1.9) {','function playVoice(src, vol = 1.9) { played.push(src);')
        .replace('requestAnimationFrame(frame);\n  flashesThisFrame','requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
        .replace('renderer.render(scene, camera);','')
        .replace('window.__arenaCtl = ctl;',`
          window.__arenaCtl=ctl;
          const gl=renderer.getContext(),upload=gl.bufferData.bind(gl);
          let uploads=0;
          gl.bufferData=(...args)=>{uploads++;return upload(...args);};
          window.readyVoice=id=>!!voiceBuf[MoonStory.voice(id)];
          window.runFrame=async()=>{
            await new Promise(requestAnimationFrame);
            uploads=0;
            game.time+=.02;
            updateEnemies(.02);ruins.tick(.02);updateHUD();updateCamera(.02);updateSayBubbles(.02);
            renderer.render(scene,camera);
            if(!renderer.info.render.triangles||gl.getError())throw Error('WebGL draw failed');
            return uploads;
          };
        `)
    });
    let requests=0;
    await page.route(url=>url.pathname.endsWith('/voice/en/well.mp3'),async route=>{requests++;await delayed;await route.continue();});
    await page.fill('#inPass',PASS);await page.click('#btnGate');await page.click('#ruinsStart');
    const uploads=await page.evaluate(async()=>{
      window.manual=true;
      __renderer.setSize(300,140,false);
      const {player:p,game:g,hurtEnemy}=__arena,r=g.ruins;
      p.hp=p.maxHp=5000;
      r.entry=false;r.doors=[{to:'well',x:p.x,z:p.z}];
      await runFrame();
      for(let i=0;i<24;i++)await runFrame();
      const queen=r.wellAdds.seraya[0];
      if(!queen||queen.root.parent||g.enemies.length)throw Error('Boss must wait offstage');
      p.z=7;
      const well=await runFrame(),boss=g.boss;
      if(boss!==queen)throw Error('Boss rebuilt on pull');
      await runFrame();await runFrame();
      const bubble=document.querySelector('.ruins-speech');
      if(!bubble?.style.transform||bubble.style.visibility==='hidden')throw Error('Missing positioned speech bubble');
      boss.age=7.99;const pin=await runFrame();
      if(r.drain?.dur!==10)throw Error('Missing first pin');
      await runFrame();await runFrame();
      hurtEnemy(boss,1e7);await runFrame();boss.transition=0;
      const twins=await runFrame();
      if(r.drain?.dur!==14)throw Error('Missing twin pins');
      return {well,pin,twins};
    });
    release();
    await page.waitForFunction(()=>readyVoice('well'));
    assert.equal(requests,1,'no second media request while decoding');
    assert.equal(await page.evaluate(()=>played.includes(MoonStory.voice('well'))),false,'late line cannot interrupt twins');
    assert.deepEqual(errors,[]);
    // Small shared UI / FX primitives can still appear, never a full rig.
    for(const [event,n] of Object.entries(uploads))assert.ok(n<=18,event+' uploaded '+n+' buffers');
    console.log('PASS deferred audio, speech placement and WebGL upload counts',uploads);
  }finally{release();await browser.close();await server.stop();}
});
