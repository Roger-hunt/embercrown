'use strict';
// Test-only camera for exact A/B shots. Calls the game's real room builder and draws in WebGL.
const {main,startServer,launch,openGame,PASS}=require('./lib');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
main(async()=>{
  const server=await startServer(3953),browser=await launch(),out=process.env.EC_ART_DIR;
  const scenes=['gate','court','hall','west','east','grove','tower','stairs','well'];
  const results={};
  try{
    for(const dungeon of [false,true])for(const refined of [false,true]){
      const url=server.url+(dungeon?'pve/?class=mage&':'?')+'art='+(refined?'refined':'classic');
      const {page,ctx,errors}=await openGame(browser,url,{
        render:true,gate:!dungeon,context:{viewport:{width:960,height:540}},
        init:()=>{
          localStorage['embercrown-best-cleared']='1';localStorage.ec_quality='low';localStorage.ec_autoatk='0';
        },
        documentTransform:html=>html
          .replace('requestAnimationFrame(frame);\n  flashesThisFrame','requestAnimationFrame(frame);if(window.manual)return;\n  flashesThisFrame')
          .replace('renderer.render(scene, camera);','')
          .replace('window.__arenaCtl = ctl;',`
            window.artLineup=()=>{
              // Promotional blocking for inspection only. No gameplay actors or saves are created.
              const moon=MoonModels({T,P,Gp,bake,toon,M,quality:'med',game});
              player.root.visible=false;
              for(const n of game.ruins.party)n.root.visible=false;
              for(const [id,x,z,k] of [['knight',-2.72,2.1,1],['mage',-.91,2.35,1],
                  ['ranger',.91,2.35,1],['priest',2.72,2.1,1],['pin',1.65,-3,1],['seraya',0,-10,1.54]]){
                const g=HeroGear.heroes.includes(id)?createRig(id,'med'):moon(id);
                const state={style:g.bowRoot?'bow':id==='knight'?'melee':'cast',seed:1,atkT:0,atkDur:.36,phase:2,walk:0};
                if(g.body)poseHumanoid(g,state);else g.adjustPose(state,0);
                scene.add(g.root);g.root.position.set(x,0,z);g.root.rotation.y=z>0?Math.PI+x*.066:0;
                g.root.scale.multiplyScalar(k);
              }
              camera.fov=48;camera.aspect=1;camera.updateProjectionMatrix();
              camera.position.set(0,4.45,11.7);camera.lookAt(0,2.05,-4);
              renderer.setSize(960,960,false);ruins.backdrop();renderer.render(scene,camera);
              if(renderer.getContext().getError())throw Error('lineup WebGL');
              return renderer.domElement.toDataURL().split(',')[1];
            };
            window.artShot=(room)=>{
              const arena=room==='arena';
              if(arena){
                const k=game.props.find(p=>p.kind==='keg');
                if(!k||!k.body.children.length)throw Error('missing keg');
                // Position only the test mesh. Live barrel spawns are intentionally random.
                for(const other of game.props)if(other!==k&&other.kind==='keg')other.g.visible=false;
                for(const c of game.critters)c.root.visible=false;
                k.g.position.set(6,0,-5);
                camera.position.set(5,2.3,-.75);
                camera.lookAt(6,.77,-5);
              }else{
                const r=game.ruins;
                if(room!==r.room){
                  r.doors=[{to:room,x:player.x,z:player.z}];
                  r.entry=false;r.combat=false;r.done[r.room]=true;
                  ruins.tick(.02);
                }
                if(r.room!==room)throw Error(room+' not loaded, still '+r.room);
                const R=r.radius;
                camera.position.set(4,6,-R+13);camera.lookAt(0,2.19,-R+1.4);
              }
              renderer.setSize(640,360,false);
              renderer.render(scene,camera);
              const {calls,triangles}=renderer.info.render;
              if(renderer.getContext().getError()||!triangles)throw Error(room+' WebGL');
              return {calls,triangles,layout:pillars.map(({x,z,r})=>[x,z,r]),image:renderer.domElement.toDataURL()};
            };
            window.__arenaCtl = ctl;`)
      });
      if(dungeon){
        await page.fill('#inPass',PASS);await page.click('#btnGate');await page.waitForSelector('#ruinsStart');
        await page.evaluate(()=>window.manual=true);await page.click('#ruinsStart');
      }else{
        await page.click('#btnStart');await page.click('#boon-0');await page.evaluate(()=>window.manual=true);
      }
      assert.equal(await page.evaluate(()=>window.emberRefined),refined);
      for(const id of dungeon?scenes:['arena']){
        const snap=await page.evaluate(id=>artShot(id),id);
        const pair=results[id]??=[];
        pair.push(snap);
        if(refined){
          assert.deepEqual(snap.layout,pair[0].layout,id+' columns');
          assert.ok(snap.calls<=pair[0].calls+3,id+' draw budget');
          assert.ok(snap.triangles<=pair[0].triangles*1.12+512,id+' face budget');
          console.log(id,...pair.map(x=>[x.calls,x.triangles]));
        }
      }
      if(out&&dungeon&&refined){
        fs.mkdirSync(out,{recursive:true});
        fs.writeFileSync(path.join(out,'lineup.png'),Buffer.from(await page.evaluate(()=>artLineup()),'base64'));
      }
      assert.deepEqual(errors,[]);await ctx.close();
    }
    if(out){
      fs.mkdirSync(out,{recursive:true});
      const page=await browser.newPage();
      const data=await page.evaluate(async results=>{
        const rows=Object.entries(results),canvas=document.createElement('canvas');
        canvas.width=1280;canvas.height=rows.length*396;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#102034';ctx.fillRect(0,0,1280,canvas.height);
        for(const [i,[name,pair]] of rows.entries())for(const [k,shot] of pair.entries()){
          const img=new Image();img.src=shot.image;await img.decode();
          ctx.drawImage(img,k*640,i*396+36);
          ctx.fillStyle=k?'#7aecd3':'#ffe2a9';ctx.font='bold 17px sans-serif';
          ctx.fillText((k?'NEW':'BASE')+'    /    '+name,k*640+14,i*396+24);
        }
        return canvas.toDataURL('image/jpeg',.92).split(',')[1];
      },results);
      fs.writeFileSync(path.join(out,'scenes.jpg'),Buffer.from(data,'base64'));
    }
    console.log('PASS arena and nine Moonfall platforms, classic and refined');
  }finally{await browser.close();await server.stop()}
});
