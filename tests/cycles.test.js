'use strict';
const assert = require('node:assert/strict');
const {startServer,launch,openGame,main,frames} = require('./lib');
const window = {};
require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../public/models/arena-boss.js'),'utf8'),{window});
const B = window.ArenaBoss;
const point = (x,z,face=0) => ({x,z,face});
const from = type => ({type,x:0,z:0});
const boss = {...from('lich'),hp:71,maxHp:100,state:'chase',spawnT:0};
assert.equal(B.ready(boss,1,.1),false);
boss.hp=70;
boss.summonLock=3;
assert.equal(B.ready(boss,1,2.9),false);
assert.equal(B.ready(boss,1,.2),true);
boss.state='cast';
assert.equal(B.ready(boss,1,.1),false);
boss.state='chase';
boss.specialCD=14;
assert.equal(B.ready(boss,1,13.9),false);
assert.equal(B.ready(boss,1,.2),true);
const quake = B.lock(from('ogre'),point(0,6));
const slam = B.lock(from('ogre'),point(0,6),quake);
assert.deepEqual([3,4.8,7,11.5,12].map(z=>B.danger(quake,point(0,z))),[false,true,true,true,false]);
assert.deepEqual([3,5.4,7].map(z=>B.danger(slam,point(0,z))),[true,true,false]);
const lane = B.lock(from('blackKnight'),point(5,5));
const cross = B.lock(from('blackKnight'),point(2,8),lane);
for(const [mark,expected] of [[lane,[true,false,true]],[cross,[false,true,true]]]) {
  assert.deepEqual([point(0,0),point(2,8),point(5,5)].map(p=>B.danger(mark,p)),expected);
}
const gaze = B.lock(from('lich'),point(0,5));
assert.deepEqual([0,59,61,90,180,360].map(deg=>B.danger(gaze,point(0,5,Math.PI+deg*Math.PI/180))),[true,true,false,false,false,true]);

main(async()=>{
  const srv = await startServer(3976);
  let browser;
  try {
    browser = await launch();
    const {page,errors} = await openGame(browser,srv.url,{
      context:{locale:'zh-CN'},
      init:()=>{ localStorage.ec_quality='low';localStorage.ec_camfollow='1';localStorage.ec_autoatk='1'; },
      documentTransform:html=>html.replace('window.__arenaCtl = ctl;',`
        window.probe = {updateSayBubbles,updatePlayer,updateEnemies,updateCamera,updateHUD,clearWorld,scene,pad,stick,
          mode(touch,controller) {touchMode=touch;padMode=controller;}, settings:()=>[camFollow,autoAtk]};
        window.__arenaCtl = ctl;`)
    });
    await page.evaluate(()=>{
      const a = __arena, g = a.game;
      probe.setup = (cycle,type='lich',cls='knight')=>{
        a.startGame({cls,cycle,wave:{ogre:5,lich:10,blackKnight:15}[type],opening:true,boons:[{i:1,c:1}]});
        g.spawnQ=[]; g.phase='fight';
        const e=a.spawnEnemy(type,0,0), p=a.player;
        e.spawnT=0; e.cd=20; e.hp=e.maxHp*.69;
        p.x=0; p.z=6; p.face=Math.PI; p.inv=0;
        __arenaCtl.target=e;
        probe.updateEnemies(.01); probe.updateHUD();
        return {e,p};
      };
      probe.impact = e=>{probe.updateEnemies(e.special.left);probe.updateHUD();};
      probe.setup(1);
      g.state='paused';
    });
    await frames(page,4);
    assert.deepEqual(await page.evaluate(()=>[__arena.game.boss.special.left,document.querySelector('#bossCast').hidden]),[2.5,false]);
    const outcomes = await page.evaluate(()=>{
      const a=__arena,g=a.game,ctl=__arenaCtl,box=document.querySelector('#bossCast');
      const check=(condition,msg)=>{if(!condition) throw Error(msg);};
      const safe=()=>box.classList.contains('safe');
      for(const cycle of [0,3]) for(const type of ['lich','ogre','blackKnight']) {
        const {e}=probe.setup(cycle,type);
        check(!e.special && box.hidden,'unexpected special outside campaign');
      }
      for(const input of ['keyboard','touch','pad']) {
        const {e,p}=probe.setup(1,'lich','mage');
        probe.mode(input==='touch',input==='pad');
        check(!safe(),'initial gaze');
        a.keys.KeyS=input==='keyboard';
        probe.stick.dz=input==='touch'?1:0;
        probe.pad.ly=input==='pad'?1:0;
        for(let i=0;i<7;i++) probe.updatePlayer(.05);
        a.keys.KeyS=false;probe.stick.dz=probe.pad.ly=0;
        ctl.camYaw=2.1;
        for(let i=0;i<10;i++){probe.updatePlayer(.05);probe.updateCamera(.05);}
        probe.updateHUD();
        check(safe() && Math.cos(p.face)>.98 && !p.cds.atk && ctl.camYaw===2.1,'turn/hold with auto enabled '+input);
        probe.impact(e);
        check(box.hidden && p.hp===p.maxHp && e.specialCD>=10 && e.summonLock===3,'safe resolution');
        probe.updatePlayer(.05);probe.updateCamera(.05);
        check(p.cds.atk>0 && ctl.camYaw!==2.1 && probe.settings().every(Boolean),'restore auto attack and camera');
        probe.mode(false,false);
      }
      const losses=[];
      for(const cls of ['knight','ranger','mage']){
        const {e,p}=probe.setup(2,'lich',cls);
        probe.impact(e);
        check(p.maxHp-p.hp===Math.round(p.maxHp*.30*p.armor),'first gaze damage');
        check(e.special.id==='echo' && e.z>p.z && safe(),'gaze relocates');
        p.inv=0; p.face=0;
        probe.impact(e);
        check(!e.special && p.maxHp-p.hp===Math.round(p.maxHp*.30*p.armor)+Math.round(p.maxHp*.20*p.armor),'echo damage');
        losses.push([cls,p.maxHp-p.hp,p.maxHp]);
      }
      {
        const {e,p}=probe.setup(2);
        p.face=0;probe.impact(e);
        check(!safe() && p.hp===p.maxHp,'echo needs a fresh turn');
        p.face=Math.PI;probe.impact(e);
        check(box.hidden && p.hp===p.maxHp,'both dodged');
      }
      {
        const {e,p}=probe.setup(1);
        a.keys.KeyS=true;
        for(let i=0;i<7;i++) probe.updatePlayer(.05);
        probe.impact(e);
        const z=p.z;
        probe.updatePlayer(.05);
        check(p.z>z,'holding S must not reverse movement after gaze');
        a.keys.KeyS=false;
      }
      for(const guard of ['wallT','inv']){
        const {e,p}=probe.setup(1);
        p[guard]=1;probe.impact(e);
        check(p.maxHp-p.hp===(guard==='inv'?0:Math.round(p.maxHp*.3*p.armor*.2)),guard);
      }
      for(const type of ['ogre','blackKnight']){
        const {e,p}=probe.setup(2,type);
        probe.updateSayBubbles(.01);
        check(!document.querySelector('.say-bub'),'speech must not cover cast warning');
        check(!safe(),'danger at lock');
        if(type==='ogre')p.z=3;else p.x=4;
        probe.impact(e);
        check(p.hp===p.maxHp && !safe() && e.special.follow,'moved out of first strike');
        if(type==='ogre')p.z=7;else p.z=2;
        probe.impact(e);
        check(!e.special && box.hidden && p.hp===p.maxHp,'moved out of followup');
        const next=probe.setup(1,type);
        probe.impact(next.e);
        check(next.p.hp<next.p.maxHp && box.hidden,'first hit');
      }
      const {e}=probe.setup(2), root=e.warning.root;
      check(!document.querySelector('.say-bub'),'restart clears boss speech');
      a.hurtEnemy(e,1e7);
      check(!root.parent && box.hidden && !g.boss,'boss kill cancels cast');
      const restart=probe.setup(1).e.warning.root;
      probe.clearWorld();
      check(!restart.parent && box.hidden,'reset clears warning');
      const last=probe.setup(2);
      last.p.hp=1;probe.impact(last.e);
      check(last.p.dead && !last.e.special && box.hidden,'no echo after death');
      g.state='paused';
      return losses;
    });
    assert.deepEqual(errors,[]);
    console.log('PASS campaign boss marks, controls, guard, follow-ups, pause and cleanup. Both flashes taken [class, lost, max]',outcomes);
  }finally{await browser?.close();await srv.stop();}
});
