'use strict';
const assert = require('assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const { startServer, launch, openGame, pickClass, main } = require('./lib');

// Exercise the actual authoritative functions without opening a production room.
function serverChecks() {
  const source = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const section = (a, b) => source.slice(source.indexOf(a), source.indexOf(b, source.indexOf(a)));
  const context = vm.createContext({ ...require('../src/sim/combat'), Math, Map, Set,
    DT: 1 / 30, PR: .5, R: 25, PILLARS: [], CRITTER_R: .3,
    r2: n => +n.toFixed(2), damage: (room, t, n) => { t.hp -= n; },
    hitCrittersInRadius() {}, killCritter() {} });
  vm.runInContext(section('function finishCast(', 'function damage(') +
    section('function shoot(', 'function aimPoint(') + section('function addZone(', 'function foes(') +
    section('function updateProj(', 'function triggerGrip('), context);
  vm.runInContext(`
    var owner={id:'r',cls:'ranger',x:0,z:0,face:0,cast:1,castX:0,castZ:8,cd:{u:0},res:100};
    var target={id:'t',x:0,z:3,hp:10000,dead:false,inv:0};
    var room={nextObj:1,players:[owner,target],proj:[],zones:[],ev:[]};
    finishCast(room,owner);
  `, context);
  assert.equal(context.room.proj.length, 5);
  assert.equal(context.owner.res, 55);
  assert.equal(context.owner.cd.u, 21);
  vm.runInContext('for(var i=0;i<4;i++)updateProj(room);', context);
  assert(context.room.zones.some(z => z.follow === context.target), 'server attaches hit arrow');
  const attached = context.room.zones.find(z => z.follow === context.target);
  context.target.x = 3;
  vm.runInContext('updateZones(room);', context);
  assert.equal(attached.x, 3);
  assert.equal(context.room.ev.find(e => e.e === 'z' && e.f).f, 't');
  vm.runInContext(`
    room.proj=[];room.zones=[];target.x=0;target.z=0;target.hp=10000;
    var group=new Map();
    for(var i=0;i<5;i++)blast(room,{k:'blastarrow',o:owner,x:0,z:0,r:2.6,dmg:44,blastHits:group});
  `, context);
  assert.equal(10000 - context.target.hp, 66, 'server caps overlapping blasts at 1.5x');
  vm.runInContext(`
    room.players=[owner,...Array.from({length:16},(_,i)=>({id:'e'+i,x:0,z:0,hp:10000}))];
    blast(room,{k:'blastarrow',o:owner,x:0,z:0,r:2.6,dmg:44,blastHits:new Map()});
  `, context);
  assert.equal(context.room.players.slice(1).reduce((n, t) => n + 10000 - t.hp, 0), 8 * 44);
}
main(async () => {
  serverChecks();
  const server = await startServer(3991, {BOT_FILL:'0'}); let browser;
  try {
    browser = await launch();
    const { page, errors } = await openGame(browser, server.url, {
      documentTransform: s => s.replace('window.__arenaCtl = ctl;',
        'window.__volley={updatePlayer,ultPress,castDone,ultCast,castStop,updateProjectiles,updateZones,blastZone,armBlastArrow,mpEvent,makeUltMark};window.__arenaCtl = ctl;')
    });
    await pickClass(page, 'ranger'); await page.click('#btnStart'); await page.click('#boon-0');
    const result = await page.evaluate(() => {
      const random = Math.random; Math.random = () => .5;
      const api=__volley,p=__arena.player,g=__arena.game;
      g.projectiles.length=0;g.enemies.length=0;g.critters.length=0;
      p.x=0;p.z=0;p.cast=null;p.cds.u=0;p.res=100;p.crit=0;p.dmgMul=1;
      api.ultCast(0,8);const cast=p.cast.dur;
      api.castStop(p);const canceled={projectiles:g.projectiles.length,res:p.res};
      p.cds.u=0;api.ultCast(0,8);api.castDone(p);
      const count=g.projectiles.length,resource=p.res,cooldown=p.cds.u;
      const enemy=__arena.spawnEnemy('orc',0,3);enemy.hp=enemy.maxHp=10000;
      for(let i=0;i<16;i++)api.updateProjectiles(.01);
      const attached=g.zones.find(z=>z.follow===enemy),direct=10000-enemy.hp;
      enemy.x=3;api.updateZones(.1);const followed=attached.x===3;
      api.updateZones(.69);const before=10000-enemy.hp;
      api.updateZones(.02);const after=10000-enemy.hp;
      // A dead carrier leaves the charge at its last observed position.
      const bolt={x:0,z:0,blastR:2.6,fuse:.8,blast:70,blastHits:new Map()};
      const frozen=api.armBlastArrow(bolt,enemy);api.updateZones(.01);const x=frozen.x;
      enemy.dead=true;enemy.x=20;api.updateZones(.01);const deathFreeze=frozen.x===x;
      g.projectiles.length=0;
      p.cast={x:0,z:8};api.castDone(p);for(let i=0;i<80;i++)api.updateProjectiles(.01);
      const missed=g.zones.filter(z=>z.kind==='blastarrow'&&!z.follow).length;
      g.enemies.length=0;
      const victim=__arena.spawnEnemy('orc',0,0);victim.hp=10000;
      const shared=new Map();for(let i=0;i<5;i++)api.blastZone({kind:'blastarrow',x:0,z:0,r:2.6,dmg:70,blastHits:shared});
      const capped=10000-victim.hp;
      g.enemies.length=0;
      const crowd=Array.from({length:16},()=>{const e=__arena.spawnEnemy('orc',0,0);e.hp=10000;return e;});
      api.blastZone({kind:'blastarrow',x:0,z:0,r:2.6,dmg:70,blastHits:new Map()});
      const crowdDamage=crowd.reduce((s,e)=>s+10000-e.hp,0);
      // Remote charge events must follow the rendered entity and never apply local damage.
      const remote={id:'carrier',x:4,z:4,dead:false};__arena.net.ents.set(remote.id,remote);
      api.mpEvent({e:'z',k:'blastarrow',o:'remote',f:remote.id,x:0,z:0,r:2.6,d:.8,n:1,iv:0});
      const visual=g.zones[g.zones.length-1];api.updateZones(.1);const mpFollow=visual.x===4;
      const hp=crowd.map(e=>e.hp);api.blastZone(visual);const visualOnly=crowd.every((e,i)=>e.hp===hp[i]);
      Math.random = random;
      return {cast,canceled,count,resource,cooldown,direct,before,after,followed,deathFreeze,missed,capped,crowdDamage,mpFollow,visualOnly};
    });
    assert.equal(result.cast, 0.32);
    assert.deepEqual(result.canceled, {projectiles:0,res:100});
    assert.equal(result.count, 5); assert.equal(result.resource, 55); assert.equal(result.cooldown, 21);
    assert(result.direct > 0 && result.direct === result.before && result.after > result.before, 'fuse delays damage');
    assert(result.followed && result.deathFreeze && result.missed >= 5);
    assert.equal(result.capped, 105);assert.equal(result.crowdDamage, 560);
    assert(result.mpFollow && result.visualOnly);assert.deepEqual(errors, []);
    const moving=await page.evaluate(()=>{
      const {player:p,game:g,keys}=__arena,v=__volley;
      g.state='playing';g.phase='fight';g.enemies.length=0;g.projectiles.length=0;
      p.x=p.z=p.kx=p.kz=p.dashT=p.cds.u=p.cds.dodge=0;p.air=false;p.res=100;
      __arenaCtl.yaw=0;keys.KeyD=true;
      v.ultPress();v.updatePlayer(.02);
      const aims=__arenaCtl.aiming;
      v.ultCast(p.x,12);
      const mark=p.cast.mark;
      for(let i=0;i<7;i++)v.updatePlayer(.04);
      const draws=p.x<-1&&p.cast&&Math.abs(mark.position.x-p.x)<.001&&mark.userData.sweep.visible;
      v.updatePlayer(.041);
      const arrows=g.projectiles.filter(q=>q.kind==='blastarrow');
      const fires=arrows.length===5&&arrows[2].vx===0&&!mark.parent&&!p.cast;
      p.res=100;p.cds.u=0;
      v.ultCast(p.x,12);v.updatePlayer(.05);keys.ShiftLeft=true;v.updatePlayer(.05);
      keys.ShiftLeft=keys.KeyD=false;
      const cancels=p.rolling&&p.dashT>0&&!p.cast&&p.res===100&&p.cds.u<=1&&g.projectiles.filter(q=>q.kind==='blastarrow').length===5;
      return {aims,draws,fires,cancels};
    });
    assert.deepEqual(moving,{aims:true,draws:true,fires:true,cancels:true});
    const online = await openGame(browser, server.url);
    const mp = online.page;
    await pickClass(mp, 'ranger');
    await mp.click('#btnOnline');await mp.click('#btnOpenCreate');
    await mp.evaluate(() => {document.getElementById('inBots').value='0';});
    await mp.click('#btnCreateGo');await mp.click('#btnDiffGo');
    await mp.waitForFunction(() => __arena.game.state==='mp' && __arena.net.me);
    await mp.evaluate(() => {
      window.__volleyEvents=[];
      const ws=__arena.net.ws, handle=ws.onmessage;
      ws.onmessage=event=>{const message=JSON.parse(event.data);if(message.t==='s')__volleyEvents.push(...(message.w.ev||[]));handle(event);};
    });
    await mp.keyboard.press('Digit4');
    await mp.waitForFunction(() => __arenaCtl.aiming);
    await mp.keyboard.press('Digit4');
    await mp.waitForFunction(() => __volleyEvents.filter(e=>e.e==='z'&&e.k==='blastarrow').length===5, null, {timeout:15000});
    const remote=await mp.evaluate(() => ({
      cast:__volleyEvents.find(e=>e.e==='cs'&&e.id===__arena.net.id)?.d,
      arrows:__volleyEvents.filter(e=>e.e==='p+'&&e.k==='blastarrow').length,
      zones:__volleyEvents.filter(e=>e.e==='z'&&e.k==='blastarrow').length,
      cooldown:__arena.net.cd[3], aiming:__arenaCtl.aiming
    }));
    assert.equal(remote.cast,1.05);
    assert.equal(remote.arrows,5);assert.equal(remote.zones,5);
    assert(remote.cooldown>15&&!remote.aiming);assert.deepEqual(online.errors,[]);
    console.log('PASS explosive volley: SP/server fan, cast cancellation, resource/CD, delayed following charge, death/miss, overlap/crowd budgets and remote visuals');
    return 0;
  } finally {if(browser)await browser.close();await server.stop();}
});
