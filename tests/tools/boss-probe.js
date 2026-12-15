'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { startServer, launch, openGame, enter, sleep } = require('../lib');
const policy = require('./autoplay-policy');
const profiles = require('../fixtures/boss-loadouts.json');
const opts = { class: 'mage', wave: 25, scenario: 'normal', loadout: '', seed: 1, port: 3992, matrix: '', out: '/tmp/wow-boss-probe', seconds: 0 };
if (process.argv.includes('--help')) {
  console.log('node tests/tools/boss-probe.js [--class mage|knight|ranger] [--wave 15|20|25|40|45|50] [--scenario normal|enraged] [--loadout mage-seed1] [--seed 1] [--matrix mid|all] [--port 3992] [--out /tmp/wow-boss-probe] [--seconds 0]');
  process.exit(0);
}
for (let i = 2; i < process.argv.length; i += 2) {
  const key = process.argv[i].replace(/^--/, '');
  if (!(key in opts) || process.argv[i + 1] === undefined) throw Error('Unknown or incomplete option');
  opts[key] = typeof opts[key] === 'number' ? Number(process.argv[i + 1]) : process.argv[i + 1];
}
assert(['mage', 'knight', 'ranger'].includes(opts.class));
assert(['normal', 'enraged'].includes(opts.scenario));
assert(['', 'mid', 'all'].includes(opts.matrix));
assert([15, 20, 25, 40, 45, 50].includes(opts.wave));
assert(Number.isInteger(opts.seed) && Number.isInteger(opts.port) && opts.port > 1024 && opts.port <= 65535 && opts.port !== 3000);
assert(Number.isFinite(opts.seconds) && opts.seconds >= 0 && opts.seconds <= 180);
const jobs = [];
if (opts.matrix) {
  for (const cls of ['knight', 'ranger', 'mage']) for (const wave of (opts.matrix === 'mid' ? [15, 20, 25] : [15, 20, 25, 40, 45, 50])) {
    for (const seed of (opts.matrix === 'mid' ? [1] : [1, 2])) for (const scenario of ['normal', 'enraged']) {
      jobs.push({ cls, wave, seed, scenario, loadout: `${cls}-seed${cls === 'mage' ? seed : 1}` });
    }
  }
} else jobs.push({ cls: opts.class, wave: opts.wave, seed: opts.seed, scenario: opts.scenario, loadout: opts.loadout || `${opts.class}-seed1` });
for (const j of jobs) assert(profiles[j.loadout] && profiles[j.loadout].class === j.cls, 'Invalid loadout');
const adapter = `window.__bossAdapter = { BOONS, BAL, buildSkillBar, renderBuffs, updateBossEnrage, updateEnemies, updateHUD };`;
// Test-only bindings are injected into the served HTML, never into production source.
async function setup(page, j) {
  return page.evaluate(({ j, profile }) => {
    const a = window.__arena, h = window.__bossAdapter, g = a.game;
    window.__bossMode = true;
    a.startGame({ cls: j.cls, wave: j.wave, boons: [], res: j.cls === 'knight' ? 20 : 100 });
    const p = a.player, choices = profile.choices.slice(0, j.wave - 1);
    if (choices.length !== j.wave - 1) throw Error('Missing growth history');
    for (const name of choices) {
      const boon = h.BOONS.find(b => b.name === name);
      if (!boon) throw Error('Unknown boon: ' + name);
      if (boon.instant) continue; // spent choice, no permanent buff
      if (boon.cond && !boon.cond(p)) throw Error('Illegal boon: ' + name);
      boon.apply(p);
      const hit = p.boons.find(x => x.boon === boon);
      if (hit) hit.count++; else p.boons.push({ boon, count: 1 });
    }
    p.hp = p.maxHp; p.res = j.cls === 'knight' ? 20 : 100;
    for (const k in p.cds) p.cds[k] = 0;
    h.buildSkillBar(); h.renderBuffs();
    for (const e of g.critters) e.root.parent.remove(e.root);
    g.critters.length = g.critterTimers.length = 0;
    g.spawnQ = g.spawnQ.filter(entry => { const type = typeof entry === 'string' ? entry : entry.type; return !['ogre', 'lich', 'blackKnight'].includes(type); });
    g.phase = 'fight'; g.phaseT = 0;
    const type = { 15: 'blackKnight', 20: 'ogre', 25: 'lich', 40: 'lich', 45: 'blackKnight', 50: 'ogre' }[j.wave];
    p.x = 0; p.z = -6; p.root.position.set(0, 0, -6);
    const boss = a.spawnEnemy(type, 0, 6);
    boss.spawnT = 0; boss.root.scale.setScalar(boss.baseS);
    if (j.scenario === 'enraged') boss.enrageLeft = 0;
    g.state = 'paused'; // setup and assertions must not advance combat
    window.__bossProbe = { boss, start: g.time, events: [{ event: 'combatStart', seconds: 0 }], minHp: p.hp, hits: 0, attacks: [], damage: 0, previousHp: p.hp, summons: new Set(), previousState: boss.state };
    return { type, choices, boons: p.boons.map(x => ({ name: x.boon.name, count: x.count })),
      stats: Object.fromEntries(['maxHp', 'speed', 'dmgMul', 'atkMul', 'crit', 'cdr', 'armor', 'mastery', 'dodgeMul', 'res'].map(k => [k, p[k]])),
      boss: { hp: boss.hp, damage: boss.dmg, enrageLeft: boss.enrageLeft },
      queueLength: g.spawnQ.length, enemies: g.enemies.length, critters: g.critters.length };
  }, { j, profile: profiles[j.loadout] });
}
async function assertions(page) {
  return page.evaluate(() => {
    const a = window.__arena, h = window.__bossAdapter, q = window.__bossProbe, e = q.boss, g = a.game;
    const check = (v, name) => { if (!v) throw Error('ASSERT ' + name); };
    const old = { left: e.enrageLeft, x: e.x, z: e.z, speed: e.speed, damage: e.dmg, phase: g.phase, state: g.state };
    e.enrageLeft = 10.1; e.enrageWarned = false;
    h.updateBossEnrage(e, 1); check(e.enrageLeft === 10.1, 'pause freezes');
    g.state = 'playing'; g.phase = 'intro'; h.updateBossEnrage(e, 1); check(e.enrageLeft === 10.1, 'intro freezes');
    g.phase = 'fight'; e.cine = true; h.updateBossEnrage(e, 1); check(e.enrageLeft === 10.1, 'cine freezes');e.cine = false;
    a.player.dead = true; h.updateBossEnrage(e, 1);check(e.enrageLeft === 10.1,'death freezes');a.player.dead = false;
    h.updateBossEnrage(e, .2); check(e.enrageWarned && e.enrageLeft < 10, '10 second warning');
    const warning = document.getElementById('errs').textContent;check(warning.length > 0,'visible warning');
    e.enrageLeft = 0;h.updateBossEnrage(e, .01);check(e.enraged,'enrage triggers');check(Math.abs(e.dmg-old.damage*1.2)<1e-8,'damage increases 20 percent');
    const damage = e.dmg;h.updateBossEnrage(e, .01);check(e.dmg===damage && e.speed===old.speed,'no repeated mutation');
    // Same health/state: isolate cooldown acceleration from low-HP phase two.
    e.hp = e.maxHp;e.state='chase';e.cd=100;e.enraged=false;e.d.ai(e,.01,a.player);const normal=100-e.cd;
    e.x=old.x;e.z=old.z;e.state='chase';e.cd=100;e.enraged=true;e.d.ai(e,.01,a.player);const ratio=(100-e.cd)/normal;
    const expected=e.type==='ogre'?1/h.BAL.enrage.ogreCd:e.type==='lich'?1/h.BAL.enrage.lichCd:1/h.BAL.enrage.knightCd;
    check(Math.abs(ratio-expected)<1e-6,'cooldown ratio');
    Object.assign(e,{ x:old.x,z:old.z,state:'chase',cd:1,enraged:false,enrageWarned:false,enrageLeft:old.left,dmg:old.damage });
    g.phase=old.phase;g.state=old.state;
    return { pause:true,intro:true,cine:true,death:true,warning:true,trigger:true,damageMultiplier:1.2,cooldownRatio:ratio };
  });
}
async function runCase(browser, srv, j) {
  const { page, ctx, errors } = await openGame(browser, srv.url, {
    gate: false,
    documentTransform(body) {
      const anchor = 'window.__arenaCtl = ctl;';
      assert(body.includes(anchor));
      return body.replace(anchor, adapter + '\n' + anchor);
    },
    init: '(() => { let n=' + (j.seed >>> 0) + '; Math.random=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;}; })();',
  });
  try {
    await enter(page, undefined, 60000);
    const initial = await setup(page,j);
    assert(initial.queueLength>0);assert.equal(initial.enemies,1);assert.equal(initial.boss.enrageLeft,j.scenario==='normal'?90:0);assert.equal(initial.critters,0);
    const checks = await assertions(page);
    await page.evaluate(policy);
    await page.evaluate(() => {
      const a=window.__arena,q=window.__bossProbe,g=a.game;
      q.start=g.time;q.previousHp=a.player.hp;
      q.timer=setInterval(()=>{
        const p=a.player,e=q.boss,now=+(g.time-q.start).toFixed(3);
        q.damage+=Math.max(0,q.previousHp-p.hp);q.previousHp=p.hp;q.minHp=Math.min(q.minHp,p.hp);
        if(e.enrageWarned&&!q.events.some(x=>x.event==='warning'))q.events.push({event:'warning',seconds:now});
        if(e.enraged&&!q.events.some(x=>x.event==='enrage'))q.events.push({event:'enrage',seconds:now});
        if(e.state!==q.previousState){if(['cast','cleave','wave','cwind','smash'].includes(e.state))q.attacks.push({seconds:now,state:e.state});q.previousState=e.state;}
        for(const mob of g.enemies)if(!mob.boss)q.summons.add(mob);
      },50);
      g.state='playing';
    });
    const wall=Date.now(), limit=opts.seconds || (j.scenario==='normal'?180:90);let status;
    while(Date.now()-wall<600000){
      await sleep(200);
      status=await page.evaluate(()=>{const a=window.__arena,q=window.__bossProbe;return {time:a.game.time-q.start,dead:a.player.dead,killed:q.boss.dead};});
      if(status.dead||status.killed||status.time>=limit||errors.length)break;
    }
    const result=await page.evaluate(()=>{
      const a=window.__arena,q=window.__bossProbe,e=q.boss;clearInterval(q.timer);clearInterval(window.__botTimer);
      for(const key in a.keys)a.keys[key]=false;
      const time=+(a.game.time-q.start).toFixed(3),outcome=a.player.dead?'dead':e.dead?'kill':'timeout';
      q.events.push({event:outcome,seconds:time});
      return {outcome,gameSeconds:time,hp:Math.max(0,a.player.hp),minHp:Math.max(0,q.minHp),observedDamage:q.damage,
        bossHp:Math.max(0,e.hp),bossMaxHp:e.maxHp,events:q.events,attacks:q.attacks,summons:q.summons.size,
        ordinaryWaveQueue:a.game.spawnQ.length,critters:a.game.critters.length};
    });
    return {...j,profilePolicy:profiles[j.loadout].policy,initial,checks,...result,wallSeconds:+((Date.now()-wall)/1000).toFixed(1),errors,
      limitations:'Sampled net HP loss may undercount damage when healed between samples; attacks are sampled state transitions; no damage source attribution. Full-health start, boss-wave mobs and summons retained; neutral critters disabled.'};
  } finally {await ctx.close();}
}
(async()=>{
  fs.mkdirSync(opts.out,{recursive:true});
  const net=require('net');await new Promise((res,rej)=>{const p=net.createServer();p.once('error',rej);p.listen(opts.port,'127.0.0.1',()=>p.close(res));});
  const srv=await startServer(opts.port);let browser;const results=[];
  try {
    browser=await launch();let index=0;
    const worker=async()=>{while(index<jobs.length){const j=jobs[index++],name=`${j.cls}-w${j.wave}-${j.scenario}-s${j.seed}`;
      console.log('START',name);let result;
      try{result=await runCase(browser,srv,j);}catch(e){result={...j,outcome:'error',errors:[e.stack||String(e)]};}
      results.push(result);fs.writeFileSync(path.join(opts.out,name+'.json'),JSON.stringify(result,null,2)+'\n');
      fs.writeFileSync(path.join(opts.out,'summary.json'),JSON.stringify(results,null,2)+'\n');
      console.log('DONE',name,result.outcome,result.gameSeconds??'',result.errors.length?'ERROR':'');
    }};
    await Promise.all([worker(),worker()]);
    const columns=['cls','wave','scenario','seed','outcome','gameSeconds','hp','minHp','bossHp','summons','wallSeconds'];
    fs.writeFileSync(path.join(opts.out,'summary.csv'),columns.join(',')+'\n'+results.map(r=>columns.map(k=>r[k]??'').join(',')).join('\n')+'\n');
    const md = '# Boss probe results\n\nTimes are game seconds. Full-health loadouts; boss-wave spawns and summons retained; neutral critters disabled.\n\n| Class | Wave | Scenario | Result | Seconds | HP left | Boss HP left |\n| --- | --- | --- | --- | ---: | ---: | ---: |\n' + results.map(r => `| ${r.cls} | ${r.wave} | ${r.scenario} | ${r.outcome} | ${r.gameSeconds ?? '-'} | ${Math.round(r.hp ?? 0)} | ${r.bossHp ?? '-'} |`).join('\n') + '\n';
    fs.writeFileSync(path.join(opts.out,'summary.md'),md);
    console.table(results.map(r=>Object.fromEntries(columns.map(k=>[k,r[k]]))));
    if(results.some(r=>r.errors.length||r.critters))process.exitCode=1;
  }finally{if(browser)await browser.close();await srv.stop();}
})().catch(e=>{console.error(e);process.exitCode=1;});
