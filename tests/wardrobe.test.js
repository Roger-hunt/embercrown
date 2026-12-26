'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');

main(async()=>{
  const server=await startServer(3975),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      context:{locale:'zh-CN',viewport:{width:812,height:375}},
      init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='0';},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',
        'window.lookTest={get rig(){return preview.rig},mpEnt,mpRoster,CLS_IDS,demo:()=>demoToken};window.__arenaCtl = ctl;')
    });
    page.setDefaultTimeout(45000);
    const click=id=>page.click('#'+id);
    const model=()=>page.evaluate(()=>lookTest.rig.outfit);
    const profile=()=>page.evaluate(()=>GearStash.wardrobe('knight'));
    const wear=look=>page.click('#styleGrid [data-look="'+look+'"]');
    await click('styleButton');
    const looks=page.locator('#styleGrid .look-art');
    assert.equal(await looks.count(),11);
    const atlas=await looks.first().evaluate(async art=>{
      const img=new Image();
      img.src=getComputedStyle(art).backgroundImage.split('"')[1];
      await img.decode();
      return [img.naturalWidth,img.naturalHeight];
    });
    assert.deepEqual(atlas,[13*64,11*64]);
    const cells=new Set();
    for(const slot of ['weapon','shield','headwear','armor','cape']){
      await page.click('#styleSlots [data-slot='+slot+']');
      for(const pos of await looks.evaluateAll(arts=>arts.map(el=>el.style.backgroundPosition)))cells.add(pos);
    }
    assert.equal(cells.size,55,'each Knight look has its own preview');
    await page.click('#styleSlots [data-slot=weapon]');
    await click('styleSet');
    assert.ok(await page.isDisabled('#styleSave'));
    assert.equal((await model()).shield,'eclipse');
    await page.keyboard.press('Escape');
    assert.equal((await model()).shield,'base');
    assert.ok(!await page.evaluate(()=>GearStash.saveStyle('knight',{weapon:'eclipse'})));
    await page.evaluate(()=>{
      const cls='knight',gear=RunGear.create(cls);
      const {item}=RunGear.receive(gear,{slot:'weapon',rank:4,style:'frost',source:'solo:5'});
      GearStash.save('solo',{gear,cls,runId:'test',cycle:0,wave:5},null);
      if(GearStash.canWear(GearStash.wardrobe(cls),'weapon','frost'))throw Error('premature unlock');
      GearStash.save('solo',{gear,cls,runId:'test',cycle:0,wave:5},[item]);
      GearStash.clean(cls,[item]);
      GearStash.save('solo',{gear,cls,runId:'epic',cycle:2,wave:15},[]);
      GearStash.finishRuins({v:1,best:{},records:[{},{},{knight:150}],last:{cls,runId:'epic-clear',difficulty:2,stats:{},time:150}},true);
    });
    await click('styleButton');await wear('frost');
    assert.ok(await page.isEnabled('#styleSave'));await click('styleSave');
    assert.deepEqual((await profile()).worn,{weapon:'frost'});
    await reloadToMenu(page);
    assert.equal((await model()).weapon,'frost');
    await click('btnRuins');await click('ruinsDifficulty');
    assert.match(await page.textContent('#ruinsTier3'),/蚀月守誓/);
    await click('ruinsTier3');await click('ruinsStart');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.ruins.difficulty,__arena.player.rig.outfit.weapon]),[3,'frost']);
    await page.evaluate(()=>{__arena.player.z=2;});
    await page.waitForFunction(()=>__arena.game.ruins.combat);
    await require('./keeper-helper')(page);
    await page.waitForSelector('#ruinsPanel.film');await click('ruinsBack');
    await page.waitForSelector('#ruinsPanel.report');
    assert.match(await page.textContent('.eclipse-reward'),/首通解锁/);
    assert.equal((await profile()).eclipse,true);
    assert.equal(await page.evaluate(()=>!!GearStash.wardrobe('mage').eclipse),false);
    const bank=()=>page.evaluate(()=>{const {classes,claims}=GearStash.load();return {classes,claims,embers:GearStash.embers('knight')};});
    const before=await bank();assert.equal(before.embers,44);
    await click('ruinsStyle');await click('styleSave');
    const full=await model();
    assert.deepEqual(Object.values(full),Array(5).fill('eclipse'));
    assert.deepEqual(await bank(),before);
    await click('btnStart');await click('boon-0');
    assert.deepEqual(await page.evaluate(()=>{
      const p=__arena.player;
      return [p.rig.outfit,p.maxHp,p.armor,p.dmgMul,Object.keys(p.gear.worn).length,p.classSet];
    }),[full,215,.74,1,0,null]);
    await reloadToMenu(page);assert.deepEqual(await model(),full);
    await click('styleButton');await click('styleReset');await click('styleSave');
    assert.deepEqual((await profile()).worn,{});
    await click('btnContinue');assert.equal(await page.evaluate(()=>__arena.player.rig.outfit.cape),'base');
    console.log('PASS banked looks, salvage, preview, cancel, Legendary first clear, mixed slots, reset, resume and stat isolation');
    const network=await page.evaluate(async()=>{
      const {mpEnt,mpRoster,CLS_IDS,demo}=lookTest,n=__arena.net;
      const ws=new WebSocket('ws://'+location.host+'/ws');
      const code=HeroGear.encode({weapon:'eclipse',cape:'none'});
      const row=await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('roster timed out')),10000);
        ws.onopen=()=>ws.send(JSON.stringify({t:'join',cls:'mage',token:demo(),look:code,bots:0,ver:'v2.0.0',create:true}));
        ws.onmessage=e=>{
          const m=JSON.parse(e.data);
          if(m.t==='roster'){clearTimeout(timer);resolve(m.list[0]);}
        };
      });
      ws.close();
      n.cfg={cls:{mage:{hp:123,speed:4}}};n.id=-1;
      const other=mpEnt(row.id,CLS_IDS.indexOf('mage'));
      mpRoster([row]);
      const actual=[other.rig.outfit.weapon,other.rig.outfit.cape,other.maxHp,other.speed];
      mpRoster([{...row,look:'badcode'}]);
      return [...actual,other.rig.outfit.weapon];
    });
    assert.deepEqual(network,['eclipse','none',123,4,'base']);
    console.log('PASS room roster cosmetic sync, invalid look fallback and server combat stats');
    assert.deepEqual(errors,[]);
  }finally{await browser.close();await server.stop();}
});
