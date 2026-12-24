'use strict';
const assert = require('assert/strict');
const { startServer, launch, openGame, frames, main } = require('./lib');
main(async () => {
  const srv = await startServer(3987);
  let browser;
  try {
    browser = await launch();
    const { ctx, page, errors } = await openGame(browser, srv.url);
    await page.click('#btnStart'); await page.click('#boon-0');
    // Sample the actual spawn queue. Per-kill rates alone miss guaranteed elites.
    const lootRates=await page.evaluate(()=>{
      const {game,buildWave}=__arena,cycle=game.cycle,rng=Math.random;
      let seed=20261224;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      try{
        game.cycle=3;
        const runs=10000;
        return [38,98].map(wave=>{
          let enemies=0,elites=0,gear=0,any=0,multiple=0;
          for(let i=0;i<runs;i++){
            let items=0,curios=0;
            for(const entry of buildWave(wave)){
              const enemy=typeof entry==='string'?{type:entry}:entry;
              enemies++;if(enemy.elite)elites++;
              const drop=RunGear.roll('mage',wave,100,enemy,null,3);
              if(drop?.curio)curios++;
              else if(drop)items++;
            }
            if(items)gear++;
            if(items+curios)any++;
            if(items>1)multiple++;
          }
          return {wave,runs,enemies:enemies/runs,elites:elites/runs,gear,any,multiple};
        });
      }finally{Math.random=rng;game.cycle=cycle;}
    });
    for(const sample of lootRates){
      assert.equal(sample.elites,3);
      assert(sample.gear>sample.runs*.15&&sample.gear<sample.runs*.24);
      assert(sample.any<sample.runs*.28&&sample.multiple<sample.runs*.03);
      console.log('PASS endless wave loot',JSON.stringify(sample));
    }
    const result = await page.evaluate(() => {
      const a = window.__arena, g = a.game;
      a.player.hp = a.player.maxHp = 1e8;
      const counts = [14, 15, 19, 20, 25, 40].map(n => {
        for (let k = 0; k < 30; k++) {
          const q = a.buildWave(n), elites = q.filter(x => x.elite);
          const want = n < 15 ? 0 : Math.min(3, 1 + Math.floor((n - 15) / 5));
          if (elites.length !== want || elites.some(x => ['ogre', 'lich', 'blackKnight', 'goblin', 'deepOne'].includes(x.type))) return false;
        }
        return true;
      });
      a.startWave(15); g.phase = 'fight';
      const normal = a.spawnEnemy('orc', -15, 0), elite = a.spawnEnemy('orc', 15, 0, { elite: true });
      const scale = elite.baseS / normal.baseS;
      a.player.crit = 0; a.player.dmgMul = 1;
      const random = Math.random;
      Math.random = () => 0.5;
      a.hurtEnemy(normal, 100); a.hurtEnemy(elite, 100, { stun: 2, freeze: 2, slow: 3 });
      const damage = [normal.maxHp - normal.hp, elite.maxHp - elite.hp];
      const cc = [elite.stun, elite.freeze, elite.slow];
      const drops = g.pickups.length;
      a.hurtEnemy(elite, 1e8);
      Math.random = random;
      const drop = g.pickups.length - drops;
      const slime = a.spawnEnemy('slime', 12, 0, { elite: true });
      a.hurtEnemy(slime, 1e8);
      const children = g.enemies.filter(e => e.type === 'slime' && e.tier);
      a.startWave(10);
      const early = a.spawnEnemy('lich', 0, 20);
      a.startWave(15); g.phase = 'fight';
      const boss = a.spawnEnemy('ogre', 0, -20);
      boss.enrageLeft = 10.01; g.spawnQ.length = 0;
      return { counts, scale, hp: [normal.maxHp, elite.maxHp], damage, cc, drop,
        children: children.map(e => e.elite), early: early.enrageLeft, initial: boss.enraged };
    });
    assert(result.counts.every(Boolean), 'elite counts and eligible types');
    assert(Math.abs(result.scale - 1.18) < 1e-6);
    assert(Math.abs(result.hp[1] / result.hp[0] - 1.6) < 0.01);
    assert.deepEqual(result.damage, [100, 85]);
    assert.deepEqual(result.cc, [0, 0, 3]);
    assert.equal(result.drop, 1);
    assert.deepEqual(result.children, [false, false]);
    assert.equal(result.early, null);
    assert.equal(result.initial, false);
    const rates = await page.evaluate(() => {
      const a = window.__arena, out = [];
      for (const type of ['ogre', 'lich', 'blackKnight']) {
        const e = a.spawnEnemy(type, 0, -20);
        e.hp = e.maxHp; e.state = 'chase'; e.cd = 100;
        e.d.ai(e, 0.01, a.player);
        const normal = 100 - e.cd;
        e.enraged = true; e.cd = 100;
        e.d.ai(e, 0.01, a.player);
        out.push((100 - e.cd) / normal);
        e.dead = true;
      }
      const boss = a.spawnEnemy('ogre', 0, -20); boss.enrageLeft = 10.01;
      return out;
    });
    [1.25, 1 / 0.7, 1.3].forEach((want, i) => assert(Math.abs(rates[i] - want) < 1e-6, 'boss cooldown acceleration'));
    await frames(page, 5);
    assert(await page.evaluate(() => window.__arena.game.boss.enrageWarned), '10s warning');
    await page.evaluate(() => { const a = window.__arena; a.game.state = 'paused'; a.game.boss.enrageLeft = 0.1; });
    await frames(page, 5);
    assert.equal(await page.evaluate(() => window.__arena.game.boss.enrageLeft), 0.1, 'pause freezes timer');
    await page.evaluate(() => { const g = window.__arena.game; g.state = 'playing'; g.phase = 'intro'; g.phaseT = 100; });
    await frames(page, 5);
    assert.equal(await page.evaluate(() => window.__arena.game.boss.enrageLeft), 0.1, 'intro freezes timer');
    await page.evaluate(() => { window.__arena.game.phase = 'fight'; });
    await frames(page, 20);
    assert(await page.evaluate(() => window.__arena.game.boss.enraged), 'enrage triggers');
    assert.match(await page.textContent('#bossEnrage'), /Enraged|狂暴中/);
    const before = await page.evaluate(() => {
      const g = window.__arena.game;
      g.spawnQ = [{ type: 'orc', elite: true }]; g.spawnT = 0;
      return g.enemies.filter(e => e.elite).length;
    });
    await frames(page, 3);
    assert.equal(await page.evaluate(() => window.__arena.game.enemies.filter(e => e.elite).length), before + 1, 'wave queue spawns elite');
    assert.deepEqual(errors, []);
    await ctx.close();
    console.log('PASS elites: wave boundaries, stats, CC, potion, split; bosses: warning, pause, intro, enrage');
    return 0;
  } finally { if (browser) await browser.close(); await srv.stop(); }
});
