'use strict';
const assert=require('node:assert/strict');
const {startServer,launch,openGame,main,reloadToMenu}=require('./lib');

main(async()=>{
  const server=await startServer(3987),browser=await launch();
  try{
    const {page,errors}=await openGame(browser,server.url,{
      context:{locale:'zh-CN',viewport:{width:812,height:375}},
      init:()=>{localStorage.ec_quality='low';localStorage['embercrown-best-cleared']='15';},
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;', 'window.loseArena=killPlayer;window.__arenaCtl = ctl;')
    });
    const click=id=>page.click('#'+id);
    const quit=async()=>{await page.keyboard.press('Escape');await click('btnQuit');};
    const classes=['knight','ranger','mage'];
    const ids=()=>page.evaluate(list=>list.map(id=>['solo','ruins'].map(mode=>{
      const save=GearStash.checkpoint(mode,id);
      if(save&&(save.otherClasses||save.cls!==id))throw Error('invalid slot');
      return save?.runId??null;
    })),classes);
    await page.evaluate(()=>{
      const db=GearStash.load();db.journey.keys=[3,0,0];
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
    });
    for(const [i,id] of classes.entries()){
      await click('hero-'+id);
      assert.ok(await page.locator('#btnContinue').isHidden());
      await click('btnStart');await click('boon-0');
      await page.evaluate(wave=>__arena.startWave(wave),i+3);
      await quit();await click('btnRuins');
      assert.equal(await page.locator('#ruins-'+id).getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#ruinsContinue').count(),0);
      await click('ruinsStart');await quit();
    }
    const expected=await ids();
    assert.ok(expected.flat().every(Boolean));assert.equal(new Set(expected.flat()).size,6);
    await reloadToMenu(page);
    assert.deepEqual(await ids(),expected);
    await page.evaluate(()=>{
      const db=GearStash.load();
      db.pending={mode:'solo',data:{...GearStash.checkpoint('solo','ranger'),cleared:true}};
      localStorage.ec_gear_stash_v1=JSON.stringify(db);
      GearStash.load();
    });
    await click('hero-ranger');
    assert.match(await page.innerText('#hero-ranger .slot-wave'),/5 波/);
    assert.match(await page.innerText('#btnContinue'),/5 波/);
    await click('btnContinue');
    assert.deepEqual(await page.evaluate(()=>[__arena.game.soloId,__arena.game.wave]),[expected[1][0],5]);
    await page.evaluate(()=>loseArena());
    expected[1][0]=null;
    assert.deepEqual(await ids(),expected);
    await reloadToMenu(page);await click('hero-knight');await click('btnRuins');await click('ruinsContinue');
    assert.equal(await page.evaluate(()=>__arena.game.ruins.runId),expected[0][1]);
    await page.evaluate(()=>{const r=__arena.game.ruins;r.retries=0;r.rescued=true;__arena.player.dead=true;});
    await page.waitForFunction(()=>__arena.game.state==='ruinsFailed');
    expected[0][1]=null;
    assert.deepEqual(await ids(),expected);
    assert.deepEqual(await page.evaluate(()=>GearStash.journey().keys),[0,0,0]);
    assert.deepEqual(errors,[]);
    console.log('PASS six independent saves, reload, interrupted write, wave labels, defeat and final wipe');
  }finally{await browser.close();await server.stop();}
});
