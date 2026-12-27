'use strict';
// Isolated browser regression. Production game code is never transformed on disk.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { startServer, launch, main } = require('./lib');
const ROOT = path.resolve(__dirname, '..');

main(async () => {
  execFileSync('python3', [path.join(ROOT, 'scripts/sync-timeline-animation.py'), '--check'], {stdio:'inherit'});
  const srv = await startServer(3996);
  let browser;
  try {
    browser = await launch();
    const ctx = await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'});
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/lab/report.json'), 'utf8'));
    await page.route('**/lab/status', route => route.fulfill({json:report}));
    // Logic checks do not need expensive software-rendered frames.
    await page.route('**/vendor/three.min.js', async route => {
      const r=await route.fetch();
      await route.fulfill({response:r,body:(await r.text())+';THREE.WebGLRenderer.prototype.render=function(){};'});
    });
    await page.route('**/lab/arena.js', async route => {
      const r=await route.fetch(), source=await r.text(), anchor='requestAnimationFrame(frame);resize();';
      assert(source.includes(anchor));
      const testApi=`window.__arenaTest={actors,receiveReport,logs,drawLog,
        burstAttacks(){const a=actors[0];a.player.cast=null;a.player.spinUltT=0;for(let i=0;i<5;i++){elapsed=100+i*.5;a.player.cds.atk=0;a.engine.trigger(a.player,'atk');}drawLog();},
        queueSkills(){for(const a of actors){a.player.cds.q=0;a.player.cast=null;a.player.spinUltT=0;a.nextSkill=0;a.skillIndex=0;}}};`;
      await route.fulfill({response:r,body:source.replace(anchor,testApi+anchor)});
    });
    for (const [oldPath, newPath] of [['timeline','lab/'],['timeline/?v=1','lab/?v=1'],['timeline/status','lab/status'],['timeline/archive/index.html','lab/archive/index.html']]) {
      const redirect=await ctx.request.get(srv.url+oldPath,{maxRedirects:0});
      assert.equal(redirect.status(),308);
      assert.equal(redirect.headers().location,'/'+newPath);
    }
    const entry=await page.goto(srv.url+'lab');
    assert.equal(entry.status(),200);
    assert.equal(new URL(page.url()).pathname,'/lab/');
    await page.waitForSelector('#content:not([hidden])');
    assert((await page.textContent('#finding')).includes('正常时钟 3/3'));
    assert((await page.textContent('#updated')).includes('备用静态快照'));
    await page.waitForSelector('#buildReport:not([hidden])');
    assert.equal(await page.locator('#buildMetrics tbody tr').count(),6);
    assert.match(await page.textContent('#buildMetrics'),/狂战士/);
    await page.selectOption('#buildClass','ranger');
    await page.selectOption('#buildGear','empty');
    await page.selectOption('#buildMode','stream');
    assert.match(await page.textContent('#buildMetrics'),/刺客/);
    assert.match(await page.textContent('#buildJourney'),/一周目/);
    assert.match(await page.textContent('#buildBadge'),/调整前后各/);
    assert.match(await page.textContent('#buildMetrics'),/峰值敌数/);
    await page.selectOption('#buildWave','boss');
    assert(await page.isDisabled('#buildMode'));
    assert.equal(await page.inputValue('#buildMode'),'standard');
    assert.equal(await page.locator('#buildEvents tbody tr').count(),12);
    assert.equal(await page.locator('#buildBoons tbody tr').count(),12);
    assert.match(await page.textContent('#buildMetrics'),/转阶段次数/);
    await page.selectOption('#buildWave','early');
    assert.equal(await page.inputValue('#buildMode'),'stream');
    assert.doesNotMatch(await page.textContent('#buildMetrics'),/NaN|undefined/);
    assert.equal(await page.locator('#stageGrid button').count(),8);
    await page.click('[data-stage="blood"]');
    assert.equal(await page.locator('#bossMetrics tbody tr').count(),9);
    assert((await page.textContent('#runMetrics')).includes('追闪'));
    await page.click('#segments button');
    assert((await page.textContent('#routeValue')).includes('W1'));
    await page.click('[data-stage="epic"]');
    assert((await page.textContent('#runMetrics')).includes('玩家伤害占比'));
    assert((await page.textContent('#runMetrics')).includes('破钉'));
    assert.equal(await page.locator('#gearCompare button').count(),3);
    await page.click('#gearCompare [data-profile="empty"]');
    assert.equal(await page.inputValue('#loadoutFilter'),'empty');
    assert((await page.textContent('#loadoutText')).includes('空装'));
    await page.selectOption('#loadoutFilter','high');
    assert((await page.textContent('#loadoutText')).includes('9阶 +5'));
    await page.selectOption('#loadoutFilter','stage');
    assert((await page.textContent('#routeTitle')).includes('房间'));
    assert((await page.textContent('#loadoutText')).includes('星霜'));
    await page.click('[data-stage="endless"]');
    assert((await page.textContent('#stageGrid')).includes('30 波'));
    await page.click('[data-stage="dusk"]');
    assert((await page.textContent('#modelStatus')).includes('候选复测完成'));
    assert((await page.textContent('#validation')).includes('正常运行时间'));
    assert((await page.textContent('#validation')).includes('16.3%'));
    await page.waitForFunction(()=>document.getElementById('arenaStage').dataset.ready==='3');
    assert(await page.evaluate(()=>__arenaTest.actors.every(({cls,player:{rig}})=>
      rig.modelKey===cls && (cls==='ranger' ? rig.sockets.offHand.parent===rig.handL : rig.sockets.mainHand.parent===rig.handR))),
      'observer uses the game rigs and the correct equipment sockets');
    assert.deepEqual(await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.includes('.glb')).map(r=>r.name)),[]);
    assert.equal(await page.getAttribute('#motionToggle','aria-pressed'),'true');
    assert.equal(await page.locator('.skill-slots button').count(),12);
    const skills = await page.evaluate(() => {
      const output=[];
      for(const a of __arenaTest.actors)for(const slot of ['atk','q','e','u']) {
        const p=a.player;Object.keys(p.cds).forEach(k=>p.cds[k]=0);p.cast=null;p.spinUltT=0;
        const ok=a.engine.trigger(p,slot), initial=p.cast?.dur;
        const samples=[];
        for(let i=0;i<100;i++) {
          a.engine.update(p,.05,i*.05);
          if(initial) samples.push({draw:p.rig.nockedArrow?.visible, pitch:p.rig.armR.rotation.x});
        }
        output.push({cls:a.cls,slot,ok,initial,samples,finite:p.rig.armR.quaternion.toArray().every(Number.isFinite)});
      }
      return output;
    });
    assert(skills.every(s=>s.ok&&s.finite));
    assert.equal(skills.find(s=>s.cls==='ranger'&&s.slot==='u').initial,0.32);
    assert.equal(skills.find(s=>s.cls==='mage'&&s.slot==='u').initial,undefined);
    const volley=skills.find(s=>s.cls==='ranger'&&s.slot==='u').samples;
    assert(volley.slice(3,6).every(s=>s.draw) && volley.slice(7).every(s=>!s.draw),
      'one draw, hold until the end of the cast, release without drawing twice');
    assert(await page.evaluate(()=>__arenaTest.logs.demo.some(e=>e.cls==='ranger'&&e.message.includes('读条完成'))));
    assert(await page.evaluate(()=>__arenaTest.logs.demo.some(e=>e.cls==='mage'&&e.message.includes('炼狱火海'))));
    const previous=await page.evaluate(()=>__arenaTest.logs.demo.filter(e=>e.label==='技能').length);
    await page.evaluate(()=>__arenaTest.queueSkills());
    await page.click('#motionToggle');
    await page.waitForFunction(n=>__arenaTest.logs.demo.filter(e=>e.label==='技能').length>=n+3,previous);
    await page.click('#motionToggle');
    await page.click('#autoSkills');assert.equal(await page.getAttribute('#autoSkills','aria-pressed'),'false');
    await page.click('#autoSkills');assert.equal(await page.getAttribute('#autoSkills','aria-pressed'),'true');
    await page.click('#liveLogTab');
    assert((await page.textContent('#arenaLog')).includes('快照'));
    assert(!(await page.textContent('#arenaLog')).includes('释放「'));
    const change = await page.evaluate(() => {
      const report=structuredClone(window.timelineLatestReport);
      const count=__arenaTest.logs.live.length;__arenaTest.receiveReport(report);
      const same=__arenaTest.logs.live.length;
      const job=report.campaign.jobs[0].result;job.hp=(job.hp||0)+1;
      __arenaTest.receiveReport(report);
      return {count,same,changed:__arenaTest.logs.live.length};
    });
    assert.equal(change.same,change.count,'unchanged reports must not spam the live log');
    assert.equal(change.changed,change.count+1,'an observed field change produces one entry');
    await page.click('[data-hero="mage"]');
    assert.equal(await page.inputValue('#classFilter'),'mage');
    assert.equal(await page.locator('#bossMetrics tbody tr').count(),3);
    assert.equal(await page.locator('#runMetrics tbody tr').count(),2);
    await page.selectOption('#classFilter','ranger');
    assert.equal(await page.getAttribute('[data-hero="ranger"]','aria-pressed'),'true');
    await page.click('#demoLogTab');
    assert((await page.textContent('#arenaLog')).includes('扇形齐射'));
    assert(!(await page.textContent('#arenaLog')).includes('法师释放'));
    await page.selectOption('#classFilter','all');
    await page.click('#logFollow');assert.equal(await page.getAttribute('#logFollow','aria-pressed'),'false');
    const frozen=await page.innerHTML('#arenaLog');
    await page.evaluate(()=>__arenaTest.burstAttacks());
    assert.equal(await page.innerHTML('#arenaLog'),frozen,'new events must not redraw a journal being read');
    assert((await page.textContent('#logFollow')).includes('5'),'pending count reflects triggered events, including compacted attacks');
    await page.click('#logFollow');assert.equal(await page.getAttribute('#logFollow','aria-pressed'),'true');
    assert((await page.textContent('#arenaLog')).includes('×5'));
    assert.equal(await page.locator('#arenaLog .log-repeat').filter({hasText:/^×5$/}).count(),1);
    await page.click('#logSkillsOnly');
    assert.equal(await page.locator('#arenaLog .log-repeat').count(),0);
    assert(!(await page.textContent('#arenaLog')).includes('普攻'));
    await page.click('#logSkillsOnly');
    assert.equal(await page.locator('#arenaLog .log-repeat').filter({hasText:/^×5$/}).count(),1);
    await page.setViewportSize({width:390,height:1000});
    await page.selectOption('#classFilter','mage');
    assert.match(await page.textContent('#buildMetrics'),/白袍法师/);
    assert(await page.evaluate(()=>__arenaTest.actors.every(a=>a.group.visible===(a.cls==='mage'))));
    assert(await page.evaluate(()=>{const roster=document.getElementById('partyRoster'),member=document.querySelector('[data-member="mage"]');const r=roster.getBoundingClientRect(),m=member.getBoundingClientRect();return m.left>=r.left-1&&m.right<=r.right+1;}),'report filter scrolls the selected mobile skill card into view');
    await page.selectOption('#classFilter','all');
    for(const width of [1440,1024,760,390,320]) {
      await page.setViewportSize({width,height:1000});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`no horizontal page overflow at ${width}px`);
    }
    await page.selectOption('#hp','1.05');
    assert((await page.textContent('#scanCards')).length>20);
    assert.deepEqual(errors,[]);
    await ctx.close();
    // WebGL unavailable: real logs and filters still work.
    const fallback=await browser.newContext(), f=await fallback.newPage();
    await f.route('**/lab/status',route=>route.fulfill({status:503,body:'{}'}));
    await f.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null;});
    await f.goto(srv.url+'lab/');
    await f.waitForSelector('#content:not([hidden])');await f.click('#liveLogTab');
    assert((await f.textContent('#arenaStatus')).includes('暂不可用'));
    assert((await f.textContent('#arenaLog')).includes('快照'));
    assert((await f.textContent('#updated')).includes('备用静态快照'));
    assert.equal(await f.locator('#stageGrid button').count(),8);
    await fallback.close();
    console.log('PASS timeline: 12 original skills, cast timings/labels, P4 build filters, auto rotation, compact attack counts, frozen journal/unread count, skill filter, mobile class focus, 5 widths, reduced motion and WebGL fallback');
    return 0;
  } finally { if(browser)await browser.close();await srv.stop(); }
});
