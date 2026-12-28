'use strict';
// EC_ART_DIR=... writes comparison sheets rendered directly from the checked rigs.
const {launch,main}=require('./lib');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
main(async()=>{
  const browser=await launch(),out=process.env.EC_ART_DIR;
  try{
    const page=await browser.newPage();
    for(const file of ['vendor/three.min.js','lab/model-reference.js','models/model-motion.js','models/knight-sample.js',
      'models/model-upgrade.js','models/equipment.js','models/run-gear.js','pve/ruins-models.js']){
      await page.addScriptTag({path:path.resolve(__dirname,'../public',file)});
    }
    const result=await page.evaluate(render=>{
      const T=THREE,ref=ModelReference,stats={},sheets={};
      const arena='knight ranger mage sapper bannerOrc chicken skeleton goblin deepOne slime orc ogre cultist lich blackKnight'.split(' ');
      const moon='priest pin guard archer shield binder ghost hunter stalker captain singer seraya'.split(' ');
      const styles=[...Object.keys(RunGear.appearances),'eclipse'];
      const check=(ok,label)=>{if(!ok)throw Error(label)};
      // Inspect before the toon meshes are merged. Every eye triangle
      // must sit on a real skin facet, apart from its small depth bias.
      const painted=new Set();
      function verifyFace(group,opt){
        if(group.name==='head'||group.name==='blob'){
          const skin=group.children.find(o=>o.isMesh);
          const marks=group.children.filter(o=>o.userData.faceLayer);
          if(marks.length){
            const xy=new T.Vector3(),tri=new T.Triangle(),triangles=[];
            skin.updateMatrix();
            const a=skin.geometry.attributes.position;
            for(let i=0;i<a.count;i+=3){
              tri.a.fromBufferAttribute(a,i);tri.b.fromBufferAttribute(a,i+1);tri.c.fromBufferAttribute(a,i+2);
              for(const v of [tri.a,tri.b,tri.c])v.applyMatrix4(skin.matrix);
              if(tri.getNormal(xy).z>0)triangles.push(tri.clone());
            }
            for(const mark of marks){
              const pos=mark.geometry.attributes.position,bias=mark.userData.faceLayer*.0012;
              check(bias<=.0037&&pos.count>0,'eye depth');
              for(let i=0;i<pos.count;i++){
                const v=new T.Vector3().fromBufferAttribute(pos,i);
                v.z-=bias;
                check(triangles.some(t=>t.closestPointToPoint(v,xy).distanceToSquared(v)<1e-11),'floating face paint');
              }
            }
            painted.add(group.name);
          }
        }
        return ref.bake(group,opt);
      }
      function rigPair(q){
        return [false,true].map(refined=>{
          const make=HeroGear.factory({...ref,refined,bake:verifyFace,knightSample:null}); // Compare identical joint layouts. Starshield has its own pose regression.
          const dungeon=MoonModels({...ref,T,bake:verifyFace,quality:q,refined,game:{ruins:{stats:{songs:0}}}});
          return key=>moon.includes(key)?dungeon(key):make(key,q);
        });
      }
      function pose(g,t){
        const key=g.modelKey;
        const style=/^(mage|lich|cultist|priest|singer|seraya|ghost|binder)$/.test(key)?'cast':g.bowRoot?'bow':key==='ogre'?'smash':'melee';
        const state={style,walk:t*8,seed:0,moving:t>0,windK:t===1?.7:0,atkT:t===2?.21:0,atkDur:.46,phase:2};
        if(g.body)ref.pose(g,state,t);else g.adjustPose(state,t);
        g.root.updateMatrixWorld(true);
      }
      function measure(g){
        let calls=0,tris=0;
        g.root.traverseVisible(n=>{
          check(n.matrixWorld.elements.every(Number.isFinite),g.modelKey+' transform '+n.name);
          if(!n.isMesh)return;
          const b=n.geometry;
          if(!b.boundingSphere)b.computeBoundingSphere();
          check(Number.isFinite(b.boundingSphere.radius),g.modelKey+' geometry');
          tris+=(b.index||b.attributes.position).count/3;calls++;
        });
        check(calls>0&&tris>0,g.modelKey+' empty');
        return {calls,tris};
      }
      const knight=HeroGear.factory({...ref,refined:true,bake:verifyFace});
      const mix={weapon:'jade',shield:'dawn',armor:'frost',cape:'eclipse',headwear:'none'};
      function fit(g){
        const key=g.modelKey,parts=HeroGear.parts(key),base=measure(g);
        const change=(slot,style)=>{
          const before=Object.entries(g.sockets).map(([name,node])=>[name,node.children[0]]);
          g.wear({...g.outfit,[slot]:style});
          for(const [name,old] of before){
            const next=g.sockets[name].children[0];
            if(parts[slot].includes(name)){
              check(next!==old&&!old?.parent,key+' stale '+name);
              check(!!next===(style!=='none'),key+' missing '+name);
            }else check(old===next,key+' changed unrelated '+name);
          }
          pose(g,2);
          if(key==='ranger'){
            g.drawBow(.85);
            check(g.nockedArrow.visible&&g.bowRoot===g.sockets.offHand.children[0]&&
              g.bowRoot.getObjectByName('nockedArrow')===g.nockedArrow,'detached bow');
            check(g.ears.visible===(g.outfit.headwear==='none'),'ears');
          }
          measure(g);
        };
        for(const slot of Object.keys(parts))change(slot,mix[slot]);
        change('cape','none');
        for(const slot of Object.keys(parts).reverse())change(slot,'base');
        pose(g,0);
        if(g.drawBow)g.drawBow(0);
        const end=measure(g);
        check(base.calls===end.calls&&base.tris===end.tris,key+' failed to restore');
      }
      for(const q of ['low','med','high']){
        const pair=rigPair(q),lines=stats[q]={};
        for(const key of HeroGear.heroes)fit(pair[1](key));
        const hero=knight('knight',q);
        check(hero.root.userData.appearance==='starshield','default knight');
        fit(hero);
        const hand=hero.handL,oldShield=hero.sockets.offHand.children[0],blade=hero.sockets.mainHand.children[0];
        const calls=measure(hero).calls;
        hero.wear({shield:'oathbreaker'});
        for(const t of [0,1,2]){
          pose(hero,t);
          check(hero.sockets.offHand.parent===hand&&!oldShield.parent&&hero.sockets.mainHand.children[0]===blade,'single shield swap');
          check(measure(hero).calls<=calls,'shield draw budget');
        }
        let slots=0;
        for(const key of [...arena,...moon]){
          const rigs=pair.map(make=>make(key));
          const loadouts=HeroGear.heroes.includes(key)?[...styles,'none']:[null];
          for(const style of loadouts){
            if(style){
              const parts=HeroGear.parts(key);
              const outfit=Object.fromEntries(Object.keys(parts).map(slot=>[slot,style]));
              if(style!=='none')slots+=Object.keys(parts).length;
              for(const g of rigs){
                g.wear(outfit);
                for(const [slot,names] of Object.entries(parts)){
                  const removed=style==='none'&&['headwear','cape'].includes(slot);
                  for(const name of names)check(g.sockets[name].children.length===Number(!removed),[q,key,slot,style]);
                  if(!removed&&style!=='none')check(g.outfit[slot]===style,[key,slot,style]);
                }
                if(key==='ranger')check(g.nockedArrow&&g.upperString&&g.lowerString,'missing bow');
              }
            }
            const label=style?key+'/'+style:key;
            for(const t of [0,1,2]){
              for(const g of rigs)pose(g,t);
              const [old,next]=rigs.map(measure);
              check(next.calls<=old.calls,label+' draw budget');
              check(next.tris<old.tris*1.15+64,label+' face budget');
              if(!t)lines[label]={old,next};
              for(const [name,node] of Object.entries(rigs[0].sockets)){
                check(node.matrixWorld.equals(rigs[1].sockets[name].matrixWorld),label+' moved '+name);
              }
            }
          }
        }
        check(painted.has('head')&&painted.has('blob'),'missing face paint');painted.clear();
        check(slots===143,'style inventory changed '+slots);
      }
      if(render){
        const pair=rigPair('med'),scene=new T.Scene(),web=new T.WebGLRenderer({antialias:true});
        const sun=new T.DirectionalLight(0xfff0d0,.56);sun.position.set(-3,5,4);
        scene.add(sun,new T.HemisphereLight(0xfff4e0,0x9a84c0,.48));
        const sheet=(id,rows,cols,size)=>{
          const c=document.createElement('canvas'),ctx=c.getContext('2d');
          c.width=cols*size*2;c.height=Math.ceil(rows.length/cols)*(size+39);
          ctx.fillStyle='#0e1b2b';ctx.fillRect(0,0,c.width,c.height);
          web.setSize(size,size);
          rows.forEach((entry,i)=>{
            const [key,yaw=.24,style]=entry;
            const x=i%cols*size*2,y=Math.floor(i/cols)*(size+39);
            const fitting=id==='fitting'||id==='oathbreaker',portrait=id==='faces'||id==='eyes';
            const rigs=pair.map(make=>fitting?(key==='knight'?knight(key,'med'):pair[1](key)):make(key));
            if(id==='eyes'||id==='loadouts')rigs[0]=key==='knight'?knight(key,'med'):pair[1](key);
            if(id==='loadouts'&&key==='knight')rigs[1]=knight(key,'med');
            if(id==='oathbreaker')rigs[1].wear({shield:'oathbreaker'});
            else if(fitting)rigs[1].wear(mix);
            if((portrait||id==='gear')&&key==='knight')rigs[1]=knight(key,'med');
            const bounds=new T.Box3();
            for(const g of rigs){
              if(portrait){
                if(g.wear)g.wear({headwear:'none'});
                // Clear the portrait crop without changing the tested attack or idle pose.
                for(const hand of ['mainHand','offHand','back'])if(g.sockets[hand])g.setVisible(hand,false);
              }
              if(style)g.wear(Object.fromEntries(Object.keys(g.outfit).map(k=>[k,style])));
              const turn=g===rigs[1]&&(id==='eyes'||id==='loadouts');
              g.root.rotation.y=turn?(portrait?1.25:Math.PI-.58):yaw;pose(g,0);
              g.root.traverseVisible(o=>{
                if(!o.isMesh)return;
                if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
                bounds.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
              });
            }
            const mid=bounds.getCenter(new T.Vector3()),v=bounds.getSize(new T.Vector3());
            if(portrait)mid.copy(rigs[1].head.localToWorld(new T.Vector3(0,.332,0)));
            const r=portrait?.59:.53*Math.max(v.x,v.y+v.z*.09);
            const cam=new T.OrthographicCamera(-r,r,r,-r,.01,80);
            cam.position.copy(mid).add(new T.Vector3(0,2.4,20));cam.lookAt(mid);
            rigs.forEach((g,k)=>{
              scene.background=new T.Color(0x1c3046);scene.add(g.root);web.render(scene,cam);
              ctx.drawImage(web.domElement,x+k*size,y);scene.remove(g.root);
              ctx.font='bold 13px sans-serif';ctx.fillStyle=k?'#82e9d4':'#b6c1d1';
              if(id!=='eyes'&&id!=='loadouts')ctx.fillText(k?(id==='oathbreaker'?'OATHBREAKER':fitting?'MIX':'NEW'):'BASE',x+k*size+9,y+19);
            });
            ctx.font='bold 17px sans-serif';ctx.fillStyle='#ffe1a2';ctx.textAlign='center';
            ctx.fillText(id==='oathbreaker'?'Starshield    /    Oathbreaker’s Shield':key+(style?' / '+style:yaw>2?' / back':yaw>1?' / side':portrait&&yaw?' / turn':''),x+size,y+size+24);ctx.textAlign='left';
          });
          sheets[id]=c.toDataURL().split(',')[1];
        };
        sheet('oathbreaker',[['knight',-.085],['knight',-1.52]],1,412);
        sheet('eyes',['knight','ranger','mage','priest','seraya','goblin','guard','ogre'].map(k=>[k,0]),2,230);
        sheet('loadouts',[['knight',-.43,'blackKnight'],['ranger',.51,'jade'],['mage',.26,'dawn'],
          ['knight',-.43,'goblin'],['ranger',.51,'skeleton'],['mage',.26,'deepOne']],2,292);
        sheet('faces',HeroGear.heroes.flatMap(k=>[[k,0],[k,.91]]),2,228);
        sheet('fitting',HeroGear.heroes.flatMap(k=>[[k,0],[k,1.36]]),2,270);
        sheet('heroes',['ranger','mage','priest'].flatMap(k=>[[k],[k,Math.PI-.22]]),2,288);
        sheet('arena',arena.filter(k=>!HeroGear.heroes.includes(k)).map(k=>[k]),3,207);
        sheet('moon',moon.map(k=>[k]),3,207);
        sheet('gear',styles.flatMap(s=>HeroGear.heroes.map(k=>[k,.31,s])),3,184);
        web.dispose();
      }
      return {stats,sheets};
    },!!out);
    for(const [q,lines] of Object.entries(result.stats)){
      assert.equal(Object.keys(lines).length,60);
      console.log('PASS',q,'27 rigs, 143 slots, 3 poses, mixed outfits, removals and budgets');
    }
    if(out){
      fs.mkdirSync(out,{recursive:true});
      for(const [name,data] of Object.entries(result.sheets))fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(data,'base64'));
      fs.writeFileSync(path.join(out,'model-counts.json'),JSON.stringify(result.stats,null,2));
    }
  }finally{await browser.close()}
});
