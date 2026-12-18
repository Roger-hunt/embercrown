'use strict';
// Isolated gameplay probe. Reports bot performance, not human balance or FPS.
const fs = require('fs');
const path = require('path');
const { startServer, launch, openGame, pickClass, sleep } = require('../lib');
const { reconcileWaveEndHp } = require('../../src/telemetry/wave-report');
const { captureWaveEnds, autoplaySourceHash } = require('./wave-report');
const opts = { class: 'mage', wave: 1, seconds: 120, seed: 1, until: '50', port: 3988, out: '/tmp/wow-autoplay.json', clock: 'real', hp: 1, damage: 1, offense: 1, label: 'baseline' };
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('node tests/tools/autoplay.js [--class knight|ranger|mage] [--wave 1] [--seconds 120] [--seed 1] [--until 50|death] [--port 3988] [--out /tmp/wow-autoplay.json] [--clock real|virtual] [--hp 1] [--damage 1] [--offense 1] [--label baseline]');
  process.exit(0);
}
for (let i = 0; i < args.length; i += 2) {
  const k = args[i].replace(/^--/, '');
  if (!args[i].startsWith('--') || !(k in opts) || args[i + 1] === undefined) throw new Error('Unknown or incomplete option: ' + args[i]);
  opts[k] = typeof opts[k] === 'number' ? Number(args[i + 1]) : args[i + 1];
}
if (!['real','virtual'].includes(opts.clock) || ![opts.hp,opts.damage,opts.offense].every(n=>Number.isFinite(n)&&n>=0.5&&n<=1.5)) throw new Error('Invalid clock or parameter multiplier');
if (opts.until !== 'death') opts.until = Number(opts.until);
if (!['knight', 'ranger', 'mage'].includes(opts.class) || !Number.isInteger(opts.wave) || opts.wave < 1 || opts.wave > 999 ||
    (opts.until !== 'death' && (!Number.isInteger(opts.until) || opts.until < opts.wave || opts.until > 999)) || !Number.isFinite(opts.seconds) || opts.seconds < 1 || opts.seconds > 86400 || !Number.isInteger(opts.seed) ||
    !Number.isInteger(opts.port) || opts.port < 1024 || opts.port > 65535 || opts.port === 3000) throw new Error('Invalid options; see --help');
let interrupted = false;
process.on('SIGINT', () => { interrupted = true; });
process.on('SIGTERM', () => { interrupted = true; });
(async () => {
  // Fail before starting if another instance owns this port.
  const net = require('net');
  await new Promise((resolve, reject) => {
    const probe = net.createServer(); probe.once('error', reject);
    probe.listen(opts.port, '127.0.0.1', () => probe.close(resolve));
  });
  const srv = await startServer(opts.port);
  let browser;
  try {
    browser = await launch();
    const { page, ctx, errors } = await openGame(browser, srv.url, { documentTransform: html => {
      const anchor = 'window.__arenaCtl = ctl;';
      if (!html.includes(anchor)) throw Error('Missing instrumentation anchor');
      return captureWaveEnds(html).replace(anchor, `
        const baselineHp = BAL.hp, bossHp = BAL.bossHp, baselineDmg = BAL.dmg;
        BAL.hp = n => baselineHp(n) * ${opts.hp};
        BAL.bossHp = n => bossHp(n) * ${opts.hp};
        BAL.dmg = n => baselineDmg(n) * ${opts.damage};
        const baseMakePlayer = makePlayer;
        makePlayer = cls => {const p=baseMakePlayer(cls);p.dmgMul *= ${opts.offense};RunGear.capture(p);return p;};
        window.__testRules = JSON.parse(JSON.stringify(BAL));
        window.__botUntil = ${JSON.stringify(opts.until)};
      ` + anchor);
    }, init: `(() => {
      let seed = ${opts.seed >>> 0};
      Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    })();` });
    await pickClass(page, opts.class);
    // Long-running probes use Endless, since campaign runs end at wave 15.
    await page.evaluate(({ wave, cls, cycle }) => {
      window.__arena.startGame({ wave, cls, cycle, boons: [], kills: 0, res: cls === 'knight' ? 20 : 100 });
    }, { wave: opts.wave, cls: opts.class, cycle: opts.until === 'death' || opts.until > 15 ? 3 : 0 });
    if (opts.clock === 'virtual') { if (!page.clock) throw Error('Playwright clock unavailable'); await page.clock.install(); }
    await page.evaluate(require('./autoplay-policy'));
    const sourceHash = autoplaySourceHash();
    const rulesSnapshot = await page.evaluate(() => window.__testRules);
    const start = Date.now(); let status, lastProgress = 0, saved100 = false;
    const livePath = opts.out.replace(/\.json$/, '') + '.live.json';
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    while (!interrupted && Date.now() - start < opts.seconds * 1000) {
      if (opts.clock === 'virtual') await page.clock.runFor(1000); else await sleep(500);
      status = await page.evaluate(() => ({ state: window.__arena.game.state, wave: window.__arena.game.wave, phase: window.__arena.game.phase, hp: Math.round(window.__arena.player.hp), gameSeconds: window.__arena.game.time, kills: window.__arena.game.kills }));
      if (Date.now() - lastProgress >= 15000) { console.log('autoplay', JSON.stringify(status)); fs.writeFileSync(livePath,JSON.stringify({options:opts,...status,wallSeconds:(Date.now()-start)/1000},null,2)); lastProgress = Date.now(); }
      if (!saved100 && opts.wave <= 100 && (status.wave > 100 || (status.wave === 100 && status.phase === 'cleared'))) {
        const { checkpoint, samples } = await page.evaluate(() => {
          const r = window.__botReport;
          return { checkpoint: { wave: 100, completed: true, waves: r.waves.filter(w => w.wave <= 100),
            elitesKilled: r.elitesKilled, choices: r.choices.slice(0, 99), hp: window.__arena.player.hp }, samples: window.__waveEnds || [] };
        });
        reconcileWaveEndHp(checkpoint.waves, samples);
        const last = checkpoint.waves.find(w => w.wave === 100);
        if (!last || !samples.some(s => s.n === 100 && Number.isFinite(s.hpEnd))) throw Error('Missing W100 checkpoint data');
        last.cleared = true;
        checkpoint.hp = last.endHp;
        fs.writeFileSync(opts.out.replace(/\.json$/, '') + '.w100.json', JSON.stringify({options:opts,...checkpoint},null,2));
        console.log('CHECKPOINT W100 completed'); saved100 = true;
      }
      if (status.state === 'over' || (opts.until !== 'death' && (status.wave > opts.until || (status.wave === opts.until && status.phase === 'cleared')))) break;
      if (errors.length) throw new Error(errors.join('\n'));
    }
    const { result, samples } = await page.evaluate(() => {
      clearInterval(window.__botTimer);
      const a = window.__arena, r = window.__botReport;
      r.state = a.game.state; r.phase = a.game.phase; r.wave = a.game.wave; r.kills = a.game.kills; r.hp = Math.max(0, Math.round(a.player.hp));
      r.waves.forEach(w => {if(w.wave===r.wave){w.endHp=r.hp;w.dead=a.player.dead;}});
      r.bosses = r.bosses.map(({ entity, ...b }) => b);
      // Flush the existing telemetry collector locally; test routing blocks all uploads.
      document.getElementById('btnQuit').click();
      r.telemetry = JSON.parse(localStorage.getItem('ec_solo_log_v1') || '[]');
      if (r.phase === 'cleared') {
        const last = r.waves[r.waves.length - 1]; if (last && last.wave === r.wave) last.cleared = true;
      }
      return { result: r, samples: window.__waveEnds || [] };
    });
    reconcileWaveEndHp(result.waves, samples);
    const finalWave = result.waves.find(w => w.wave === opts.until);
    if (finalWave?.cleared) result.hp = finalWave.endHp;
    const output = { schemaVersion: 2, sourceHash, rulesSnapshot, clockMode:opts.clock, policy: opts.class === 'mage' ? 'mage-kite-v3' : 'predictive-dodge-v2', options: opts, elapsedSeconds: +((Date.now() - start) / 1000).toFixed(1), interrupted, ...result, errors, stopReason: interrupted ? 'interrupted' : result.state === 'over' ? 'death' : (opts.until !== 'death' && (result.wave > opts.until || (result.wave === opts.until && result.phase === 'cleared'))) ? 'target' : 'wall_timeout', rules: 'enrage-90s-damage-1.2-boss-wave-mobs',
      limitations: 'Bot policy, fresh character at selected wave; skips waits; rendering disabled; no human difficulty or FPS conclusions. Seed does not fix frame timing.' };
    fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
    fs.writeFileSync(opts.out, JSON.stringify(output, null, 2) + '\n');
    console.table(result.telemetry.flatMap(r => r.waves || []).map(w => ({ wave: w.n, seconds: w.dur, damage: w.dmg, hpPct: w.hpPct })));
    console.log(JSON.stringify({ state: result.state, wave: result.wave, kills: result.kills, elitesKilled: result.elitesKilled, bosses: result.bosses, report: path.resolve(opts.out) }, null, 2));
    await ctx.close();
    if (errors.length) process.exitCode = 1;
  } finally { if (browser) await browser.close(); await srv.stop(); }
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
