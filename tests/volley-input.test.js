'use strict';
const assert=require('assert/strict');
const {startServer,launch,openGame,pickClass,frames,main}=require('./lib');
const padInit=()=>{
  const pad={id:'Test standard gamepad',index:0,connected:true,mapping:'standard',timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  window.__pad=pad;window.__padOn=false;navigator.getGamepads=()=>__padOn?[pad]:[];
};
main(async()=>{
 const srv=await startServer(3990);let b;
 try{
  b=await launch();
  const {page,errors}=await openGame(b,srv.url,{init:padInit,documentTransform:s=>s.replace('window.__arenaCtl = ctl;','window.__inputTest={touch(){touchMode=true;document.body.classList.add("touch");syncStickVis();},clear(){ctl.aiming=false;player.cast=null;player.cds.u=0;player.res=100;stick.id=null;stick.dx=stick.dz=0;syncStickVis();},hideAttack(){if(!autoAtk)toggleAutoAtk();$("btnHideAttack").click();}};window.__arenaCtl = ctl;')});
  await pickClass(page,'ranger');await page.click('#btnStart'); await page.click('#boon-0');
  await page.evaluate(()=>{__arena.player.maxHp=__arena.player.hp=1e8;});
  await page.keyboard.press('Digit4');await frames(page,3);
  assert(await page.evaluate(()=>getComputedStyle(document.getElementById('c')).cursor.includes('data:image/svg+xml')));
  assert((await page.textContent('#aimHint')).includes('confirm')||(await page.textContent('#aimHint')).includes('确认'));
  await page.keyboard.press('Escape');await frames(page,3);assert(await page.locator('#aimHint').isHidden());
  const touch=await page.evaluate(()=>{
    __inputTest.clear();__inputTest.touch();
    const el=document.querySelector('[data-k="u"]'),joy=document.getElementById('stick');
    const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
    const send=(target,type,px,py,id=77)=>target.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerType:'touch',pointerId:id,clientX:px,clientY:py}));
    send(el,'pointerdown',x,y);const entered=__arenaCtl.aiming;
    const ring=document.getElementById('volleyStick'),movement=joy.firstElementChild.style.transform;
    const stickShown=getComputedStyle(joy).pointerEvents==='auto'&&getComputedStyle(ring).display!=='none';
    send(el,'pointermove',x+35,y-18);const aimed={...__arenaCtl.pt},knobMoved=ring.firstElementChild.style.transform.includes('translate')&&joy.firstElementChild.style.transform===movement;
    send(el,'pointerup',x+35,y-18);const fired=!!__arena.player.cast;
    __inputTest.clear();send(el,'pointerdown',x,y,78);send(el,'pointercancel',x,y,78);
    const canceled=!__arenaCtl.aiming&&!__arena.player.cast;
    __inputTest.hideAttack();
    const hidden=getComputedStyle(document.querySelector('[data-k="atk"]')).display==='none';
    return {entered,stickShown,knobMoved,aimed,fired,canceled,hidden};
  });
  assert(touch.entered&&touch.stickShown&&touch.knobMoved&&touch.fired&&touch.canceled&&touch.hidden,JSON.stringify(touch));
  assert(Math.hypot(touch.aimed.x,touch.aimed.z)>1);
  await page.evaluate(()=>{__inputTest.clear();__padOn=true;});await frames(page,4);
  await page.evaluate(()=>{__pad.buttons[5]={pressed:true,value:1};});await frames(page,4);
  assert(await page.evaluate(()=>__arenaCtl.aiming));
  await page.evaluate(()=>{__pad.axes[2]=1;});await frames(page,4);
  const right=await page.evaluate(()=>({...__arenaCtl.pt}));
  const dist=await page.evaluate(()=>{__pad.buttons[10].pressed=true;__pad.axes[2]=0;__pad.axes[3]=-1;return __arenaCtl.dist;});await frames(page,4);
  assert.equal(await page.evaluate(()=>__arenaCtl.dist),dist,'ultimate aim takes priority over zoom');
  await page.evaluate(()=>{__pad.buttons[10].pressed=false;});
  const up=await page.evaluate(()=>({...__arenaCtl.pt}));assert(Math.hypot(up.x-right.x,up.z-right.z)>10);
  await page.evaluate(()=>{__pad.axes[3]=0;});await frames(page,4);
  const held=await page.evaluate(()=>({...__arenaCtl.pt}));assert(Math.hypot(held.x-up.x,held.z-up.z)<.1);
  await page.evaluate(()=>{__pad.buttons[5]={pressed:false,value:0};});await frames(page,4);
  assert(await page.evaluate(()=>!__arenaCtl.aiming&&!!__arena.player.cast));
  await page.evaluate(()=>{__inputTest.clear();__pad.buttons[5]={pressed:true,value:1};});await frames(page,4);
  await page.evaluate(()=>{__pad.buttons[5]={pressed:false,value:0};__pad.buttons[1]={pressed:true,value:1};});await frames(page,4);
  assert(await page.evaluate(()=>!__arenaCtl.aiming&&!__arena.player.cast&&__arena.player.cds.e===0));
  assert.deepEqual(errors,[]);
  console.log('PASS volley input: custom mouse cursor/hint, Escape, touch hold-to-aim/release/cancel, visible virtual stick and hide attack, gamepad right-stick aim/hold-release/B cancel');
  return 0;
 }finally{if(b)await b.close();await srv.stop();}
});
