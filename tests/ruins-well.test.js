'use strict';
// Real WebGL, including the first draw. Count uploads and vertex bindings instead of asserting wall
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
          window.selectPin=()=>{
            ctl.target=game.ruins.manual=game.enemies.find(e=>e.kind==='pin');
            ctlTarget(player);
          };
          const gl=renderer.getContext(),upload=gl.bufferData.bind(gl),link=gl.linkProgram.bind(gl);
          const vao=gl.createVertexArray?gl:gl.getExtension('OES_vertex_array_object');
          const key=vao===gl?'createVertexArray':'createVertexArrayOES',create=vao[key].bind(vao);
          let uploads=0,bindings=0,links=0;
          vao[key]=()=>{bindings++;return create();};
          gl.bufferData=(...args)=>{uploads++;return upload(...args);};
          gl.linkProgram=(...args)=>{links++;return link(...args);};
          window.readyVoice=id=>!!voiceBuf[MoonStory.voice(id)];
          window.runFrame=async()=>{
            await new Promise(requestAnimationFrame);
            uploads=bindings=links=0;
            game.time+=.02;
            updateEnemies(.02);ruins.tick(.02);updateHUD();updateCamera(.02);updateSayBubbles(.02);
            renderer.render(scene,camera);
            if(!renderer.info.render.triangles||gl.getError())throw Error('WebGL draw failed');
            return {uploads,bindings,links};
          };
        `)
    });
    let requests=0;
    await page.route(url=>url.pathname.endsWith('/voice/en/well.mp3'),async route=>{requests++;await delayed;await route.continue();});
    await page.fill('#inPass',PASS);await page.click('#btnGate');
    await page.waitForSelector('#ruinsStart');
    await page.evaluate(()=>{window.manual=true;});
    await page.click('#ruinsStart');
    const draws=await page.evaluate(async()=>{
      __renderer.setSize(300,140,false);
      const {player:p,game:g,hurtEnemy}=__arena,r=g.ruins;
      p.hp=p.maxHp=5000;
      // Start cold, without earlier rooms having drawn the summons.
      r.done.gate=true;r.gateAdds=null;r.entry=false;r.doors=[{to:'well',x:p.x,z:p.z}];
      await runFrame();
      for(let i=0;i<32;i++){
        const {bindings}=await runFrame();
        if(bindings>10)throw Error('Unbounded warmup: '+bindings+' vertex arrays');
      }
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
      hurtEnemy(boss,1e7);const shift=await runFrame();boss.transition=0;
      const twins=await runFrame();
      if(r.drain?.dur!==14)throw Error('Missing twin pins');
      if(r.drain)r.drain.left=2.99;
      const drainRed=await runFrame();
      boss.age=11.99;const bloomMark=await runFrame();
      if(r.flower)r.flower.left=.01;
      const bloomPool=await runFrame();
      return {well,pin,shift,twins,drainRed,bloomMark,bloomPool,after:await runFrame()};
    });
    await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();selectPin();});
    for(const [width,height] of [[812,375],[640,320]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(w=>window.innerWidth===w,width);
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.ok(await page.evaluate(()=>{
        const rect=sel=>document.querySelector(sel).getBoundingClientRect();
        const hero=rect('.hero-plate'),target=rect('#tFrame'),boss=rect('#bossBar');
        return target.left>hero.right&&target.top===hero.top&&rect('#ruinsParty').top>hero.bottom&&
          boss.top>=rect('#ruinsMap').bottom&&rect('#ruinsDetails').bottom<rect('.slot[data-k=u]').top&&
          document.querySelector('#tName').textContent.includes('魂钉')&&document.querySelector('#bossPercent').textContent.endsWith('%');
      }), 'Pin selection keeps boss information below the map and above skills at '+width);
      assert.ok(await page.evaluate(()=>{
        const rect=sel=>document.querySelector(sel).getBoundingClientRect();
        const anchors=()=>['#ruinsMap','#bossBar','#dangerClock','#ruinsGoal'].map(sel=>{
          const {x,y}=rect(sel);
          return [x,y];
        }).join();
        const bar=document.querySelector('#buffBar'),original=[...bar.children],hidden=bar.hidden;
        bar.replaceChildren();
        bar.hidden=true;
        const empty=anchors();
        for(let i=0;i<20;i++)bar.append(Object.assign(document.createElement('button'),{className:'buff-btn'}));
        bar.hidden=false;
        const map=rect('#ruinsMap'),key=rect('#ruinsMapMenu .map-key');
        const stable=anchors()===empty&&map.top===rect('#hud').top&&rect('#buffBar').right<=map.left&&
          bar.scrollWidth>bar.clientWidth&&!rect('.hud-tools').width&&[map,key].every(r=>
            document.querySelector('#ruinsMapMenu').contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
        bar.replaceChildren(...original);
        bar.hidden=hidden;
        return stable&&anchors()===empty;
      }), 'Buff overflow keeps minimap, boss and warnings fixed and menu reachable at '+width);
    }
    release();
    await page.waitForFunction(()=>readyVoice('well'));
    assert.equal(requests,1,'no second media request while decoding');
    assert.equal(await page.evaluate(()=>played.includes(MoonStory.voice('well'))),false,'late line cannot interrupt twins');
    assert.deepEqual(errors,[]);
    // Small shared UI / FX primitives can still appear, never a full rig or new shader program.
    for(const [event,{uploads,bindings,links}] of Object.entries(draws)){
      assert.equal(links,0,event+' linked '+links+' shader programs');
      assert.ok(uploads<=18,event+' uploaded '+uploads+' buffers');
      assert.ok(bindings<=3,event+' created '+bindings+' vertex arrays');
    }

    // Repeat the cold Moonwell combat sequence on medium quality (shadow maps enabled).
    const med=await openGame(browser,server.url+'pve/?class=mage',{
      render:true,gate:false,context:{locale:'zh-CN',viewport:{width:812,height:375},isMobile:true,hasTouch:true},
      init:()=>{
        localStorage['embercrown-best-cleared']='1';localStorage.ec_autoatk='0';localStorage.ec_quality='med';
      },
      documentTransform:html=>html
        .replace('requestAnimationFrame(frame);\n  flashesThisFrame','requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
        .replace('renderer.render(scene, camera);','')
        .replace('window.__arenaCtl = ctl;',`
          window.__arenaCtl=ctl;
          const gl=renderer.getContext(),upload=gl.bufferData.bind(gl),link=gl.linkProgram.bind(gl);
          const vao=gl.createVertexArray?gl:gl.getExtension('OES_vertex_array_object');
          const key=vao===gl?'createVertexArray':'createVertexArrayOES',create=vao[key].bind(vao);
          let uploads=0,bindings=0,links=0;
          vao[key]=()=>{bindings++;return create();};
          gl.bufferData=(...args)=>{uploads++;return upload(...args);};
          gl.linkProgram=(...args)=>{links++;return link(...args);};
          window.runFrame=async()=>{
            await new Promise(requestAnimationFrame);
            uploads=bindings=links=0;
            game.time+=.02;
            updateEnemies(.02);ruins.tick(.02);updateHUD();updateCamera(.02);updateSayBubbles(.02);
            renderer.render(scene,camera);
            if(!renderer.info.render.triangles||gl.getError())throw Error('WebGL draw failed');
            return {uploads,bindings,links};
          };
        `)
    });
    await med.page.fill('#inPass',PASS);await med.page.click('#btnGate');
    await med.page.waitForSelector('#ruinsStart');
    await med.page.evaluate(()=>{window.manual=true;});
    await med.page.click('#ruinsStart');
    const medDraws=await med.page.evaluate(async()=>{
      __renderer.setSize(300,140,false);
      const {player:p,game:g,hurtEnemy}=__arena,r=g.ruins;
      p.hp=p.maxHp=5000;
      r.done.gate=true;r.gateAdds=null;r.entry=false;r.doors=[{to:'well',x:p.x,z:p.z}];
      await runFrame();
      for(let i=0;i<32;i++){
        const {bindings}=await runFrame();
        if(bindings>18)throw Error('Unbounded med warmup: '+bindings+' vertex arrays');
      }
      p.z=7;
      const well=await runFrame(),boss=g.boss;
      boss.age=7.99;const pin=await runFrame();
      hurtEnemy(boss,1e7);const shift=await runFrame();boss.transition=0;
      const twins=await runFrame();
      if(r.drain)r.drain.left=2.99;
      const drainRed=await runFrame();
      boss.age=11.99;const bloomMark=await runFrame();
      if(r.flower)r.flower.left=.01;
      const bloomPool=await runFrame();
      return {well,pin,shift,twins,drainRed,bloomMark,bloomPool,after:await runFrame()};
    });
    assert.deepEqual(med.errors,[]);
    for(const [event,{uploads,bindings,links}] of Object.entries(medDraws)){
      assert.equal(links,0,'med '+event+' linked '+links+' shader programs');
      assert.ok(uploads<=18,'med '+event+' uploaded '+uploads+' buffers');
      assert.ok(bindings<=3,'med '+event+' created '+bindings+' vertex arrays');
    }
    console.log('PASS deferred audio, speech placement and WebGL draw setup',{low:draws,med:medDraws});
  }finally{release();await browser.close();await server.stop();}
});
