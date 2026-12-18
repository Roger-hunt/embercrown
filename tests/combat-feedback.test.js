'use strict';
const assert = require('node:assert/strict');
const { startServer, launch, openGame, pickClass, main } = require('./lib');
const audioInit = require('./audio-init');

// Observe the real cues and the output mix without exposing hooks in the game.
const options = {
  init: audioInit,
  documentTransform: html => html.replace('window.__arenaCtl = ctl;', `
    window.__arenaCtl = ctl;
    window.feedback = { cues: [], sfx, strikeSound, mpEvent, updateFx, hitStar, critStar, spinRibbon };
    for (const key of ['horn', 'spinStart', 'spinSweep']) {
      const play = sfx[key];
      sfx[key] = () => { window.feedback.cues.push(key); play(); };
    }
  `),
};

main(async () => {
  const srv = await startServer(3947, { BOT_FILL: '0' });
  let browser;
  try {
    browser = await launch();
    const { page, ctx, errors } = await openGame(browser, srv.url, options);
    await pickClass(page, 'knight');
    await page.click('#btnStart'); await page.click('#boon-0');
    await page.waitForFunction(() => __arena.game.state === 'playing');
    await page.evaluate(() => { __arena.player.res = 100; __arena.game.phaseT = 500; });
    await page.keyboard.press('Digit4');
    await page.waitForFunction(() => feedback.cues.filter(k => k === 'spinSweep').length >= 2);
    await page.keyboard.press('Escape');
    const cues = await page.evaluate(() => feedback.cues);
    assert.deepEqual(cues.slice(0, 4), ['horn', 'spinStart', 'spinSweep', 'spinSweep']);
    assert.ok(cues.slice(4).every(k => k === 'spinSweep'));
    console.log('PASS single-player opening horn, separate cast and repeated sweeps');

    // Let the opening audio decay before measuring a simultaneous group hit.
    await page.waitForTimeout(1500);
    const result = await page.evaluate(async () => {
      const { player: p, game, hurtEnemy, spawnEnemy } = __arena;
      const e = spawnEnemy('orc', p.x + 1, p.z - 1);
      e.hp = 10000;
      const mix = __measure(420);
      feedback.sfx.spinStart(); feedback.sfx.spinSweep();
      __audio.starts.length = 0;
      p.crit = 0; hurtEnemy(e, 3);
      const normal = __audio.starts.length;
      p.crit = 1; hurtEnemy(e, 3, { sk: 1 });
      const accented = __audio.starts.length;
      for (let i = 0; i < 20; i++) feedback.strikeSound('knight', true, true);
      const total = __audio.starts.length;
      const stars = game.fx.filter(f => [feedback.hitStar, feedback.critStar].includes(f.mesh.geometry));
      const kinds = stars.map(f => f.mesh.geometry === feedback.critStar ? 'crit' : 'normal');
      feedback.updateFx(1);
      return { normal, accented, total, kinds, removed: stars.every(f => !f.mesh.parent), mix: await mix };
    });
    assert.ok(result.normal > 0 && result.accented > result.normal);
    assert.equal(result.total, result.accented);
    assert.deepEqual(result.kinds, ['normal', 'crit']);
    assert.ok(result.removed);
    assert.ok(result.mix.peak > 0 && result.mix.peak < 1, JSON.stringify(result.mix));
    console.log('PASS group hit limiting, crit accent, flash cleanup and output peak', result.mix);
    await page.click('#btnSettings'); await page.click('#btnSound');
    assert.equal(await page.evaluate(() => {
      __audio.starts.length = 0;
      feedback.sfx.spinStart(); feedback.sfx.spinSweep(); feedback.strikeSound('knight', true, true);
      return __audio.starts.length;
    }), 0);
    assert.deepEqual(errors, []);
    console.log('PASS muted cast, sweeps and impacts');
    await ctx.close();

    const mp = await openGame(browser, srv.url, options);
    await pickClass(mp.page, 'knight');
    await mp.page.click('#btnOnline'); await mp.page.click('#btnOpenCreate');
    await mp.page.evaluate(() => { document.getElementById('inBots').value = '0'; });
    await mp.page.click('#btnCreateGo'); await mp.page.click('#btnDiffGo');
    await mp.page.waitForFunction(() => __arena.game.state === 'mp' && __arena.net.me);
    // Replay server events without waiting for other players to build up rage.
    const events = await mp.page.evaluate(() => {
      const { net, game } = __arena;
      for (const k of ['ult', 'spin']) feedback.mpEvent({ e: 'atk', k, id: net.id, a: 0 });
      const swirl = game.fx.find(f => f.mesh.children.some(m => m.geometry === feedback.spinRibbon));
      net.lp.x += 1;
      feedback.updateFx(.05);
      return { cues: feedback.cues, follows: swirl.mesh.position.x === net.lp.x };
    });
    assert.deepEqual(events.cues, ['horn', 'spinStart', 'spinSweep']);
    assert.ok(events.follows);
    assert.deepEqual(mp.errors, []);
    console.log('PASS multiplayer opening horn, whirlwind cues and tracking');
  } finally {
    await browser?.close(); await srv.stop();
  }
});
