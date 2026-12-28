'use strict';
const assert = require('assert/strict');
const {startServer, launch, openGame, frames, main} = require('./lib');
// Full-page captures can stall Chromium while a touch is held. Only collect them on request.
const screenshots = process.env.EC_JOYSTICK_SCREENSHOTS === '1';

main(async () => {
  const srv = await startServer(3991); let browser;
  try {
    browser = await launch();
    for (const cls of ['ranger','mage']) for (const viewport of [{width:844,height:390}, {width:390,height:844}, {width:2560,height:1440}]) {
      const {ctx,page,errors} = await openGame(browser,srv.url,{
        context:{viewport,hasTouch:true,isMobile:true},
        init:()=>localStorage.setItem('ec_autoatk','0'),
        documentTransform:s => s.replace('window.__arenaCtl = ctl;', `
          window.__joyTest = {
            toggleChar,setup(){setTouch();forceLand=true;resize();},
            shout(){
              characterYell(null,'Captain','Rise! Fall in!');
              characterYell(null,'Lingsha','Break the violet soul pin! It drains us to raise the fallen!',null,true);
            },
            point(x,y){return rot90?{x:rawW-y*uiS,y:x*uiS}:{x:x*uiS,y:y*uiS};},
            state(){return {id:stick.id,dx:stick.dx,dz:stick.dz,ml:ctl.ml,gameState:game.state,yaw:ctl.camYaw,rot90,viewW,viewH,uiS,drag:uDrag?{cx:uDrag.cx,cy:uDrag.cy,rad:uDrag.rad,out:uDrag.out,cancel:uDrag.cancel}:null};}
          }; window.__arenaCtl = ctl;`)
      });
      await page.click('#hero-'+cls);
      await page.click('#btnStart');
      assert.equal(await page.locator('#stick').isVisible(),false);
      await page.tap('#upgradeBag');await page.tap('#bagClose');await page.tap('#boon-0');
      await page.evaluate(()=>{__arena.player.hp=__arena.player.maxHp=1e8;__joyTest.setup();});
      // Fullscreen/orientation handlers settle through delayed resize callbacks.
      await page.waitForTimeout(650);
      await frames(page,3);
      if (screenshots) await page.screenshot({path:'/tmp/joystick-'+cls+'-'+viewport.width+'.png'});
      const cdp=await ctx.newCDPSession(page);
      const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({...p,radiusX:2,radiusY:2,force:1}))});
      const rect=await page.locator('#stick').boundingBox();
      const state=()=>page.evaluate(()=>__joyTest.state());
      const opacity=()=>page.locator('#stick').evaluate(el=>Number(getComputedStyle(el).opacity));
      const checkShout=async()=>{
        const layout=await page.evaluate(()=>{
          const rows=[...document.querySelectorAll('#feed .fd.boss')].filter(el=>el.offsetWidth);
          const r=rows.at(-1)?.getBoundingClientRect();
          if(!r||rows.length!==1||!rows[0].textContent.includes('Lingsha'))return 'missing or stacked lines';
          if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)return 'outside viewport';
          const feed=document.querySelector('#feed'),hud=document.querySelector('#hud');
          if(getComputedStyle(feed).pointerEvents!=='none')return 'blocks input';
          if(feed.offsetLeft!==hud.offsetLeft||Math.abs(feed.offsetTop+feed.offsetHeight+2-hud.offsetTop-hud.offsetHeight)>1)return 'moved away from bottom left';
          for(const sel of ['#skills','#castBar']){
            const d=document.querySelector(sel).getBoundingClientRect();
            if(r.left<d.right&&d.left<r.right&&r.top<d.bottom&&d.top<r.bottom)return 'overlaps '+sel;
          }
          return 'clear';
        });
        assert.equal(layout,'clear',JSON.stringify(viewport)+' '+layout);
      };
      assert(await opacity()>0&&await opacity()<.5,'idle stick remains faintly visible');
      await page.evaluate(()=>__joyTest.shout());
      assert(rect && rect.width>=100 && rect.height>=100,JSON.stringify(rect));
      assert(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=viewport.width && rect.y+rect.height<=viewport.height,JSON.stringify(rect));
      const a={id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2};
      const rotated=(await state()).rot90;
      // The character sheet leaves the touch stick exposed, including forced landscape.
      await page.tap('#btnPause');await page.tap('#pauseChar');
      assert(await page.isVisible('#charPanel')&&await page.isHidden('#stick'));
      await page.tap('#cpClose');await page.tap('#btnResume');
      // The direct character shortcut still opens a live, scrollable sheet.
      await page.evaluate(()=>__joyTest.toggleChar());await frames(page,2);
      assert(await page.isVisible('#charPanel'));
      const down={...a,x:a.x-(rotated?rect.width*.4:0),y:a.y+(rotated?0:rect.height*.4)};
      await touch('touchStart',[a]);await touch('touchMove',[down]);await frames(page,5);
      const sheet=await page.locator('#charPanel').evaluate(el=>({top:el.scrollTop,range:el.scrollHeight-el.clientHeight}));
      assert((await state()).dz>.85,'touch stick remains accessible');
      assert.equal((await state()).ml,0,'character scroll must not move the hero');
      if(viewport.width<1000)assert(sheet.range>0);
      if(sheet.range>0)assert(sheet.top>0,JSON.stringify(sheet));
      await touch('touchEnd',[]);await page.tap('#cpClose');await frames(page,2);
      assert(await page.isHidden('#charPanel'));
      const right={...a,x:a.x+(rotated?0:rect.width*.42),y:a.y+(rotated?rect.height*.42:0)};
      await touch('touchStart',[a]);
      await touch('touchMove',[right]); await frames(page,4);
      const moving=await state();
      assert.equal(await opacity(),1,'held stick is fully visible');
      await checkShout();
      assert(moving.dx>.9 && Math.abs(moving.dz)<.03 && moving.ml>.9,JSON.stringify(moving));
      const before=await page.evaluate(()=>({x:__arena.player.x,z:__arena.player.z}));
      await frames(page,12);
      const after=await page.evaluate(()=>({x:__arena.player.x,z:__arena.player.z}));
      assert(Math.hypot(after.x-before.x,after.z-before.z)>.05,'stick must move the player');
      // A second finger on the battlefield must not prune the captured pointer ID.
      const b=await page.evaluate(()=>({...__joyTest.point(__joyTest.state().viewW*.56,__joyTest.state().viewH*.4),id:2}));
      await touch('touchStart',[right,b]);
      const b2={...b,x:b.x+(rotated?0:30),y:b.y+(rotated?30:0)};
      await touch('touchMove',[right,b2]); await frames(page,3);
      const both=await state();
      assert(both.dx>.9 && both.ml>.9,JSON.stringify(both));
      assert(Math.abs(both.yaw-moving.yaw)>.05,'second finger must rotate camera');
      await touch('touchEnd',[b2]); await frames(page,2);
      assert((await state()).dx>.9,'lifting camera finger must preserve movement: '+JSON.stringify(await state()));
      await touch('touchEnd',[]); await frames(page,3);
      assert.equal((await state()).ml,0);
      await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#stick')).opacity)<.5);
      assert.deepEqual(await page.locator('#stick').boundingBox(),rect,'base stays fixed');
      // Pointer capture continues outside the circle; cancellation stops movement.
      await touch('touchStart',[a]);
      await touch('touchMove',[{...right,x:right.x+(rotated?0:100),y:right.y+(rotated?100:0)}]);
      await frames(page,2); assert((await state()).dx>.9);
      await touch('touchCancel',[]); await frames(page,3);
      assert.equal((await state()).ml,0);
      await touch('touchStart',[a]); await touch('touchMove',[right]);
      await page.keyboard.press('KeyP'); await frames(page,2);
      assert.equal((await state()).id,null,'pause clears captured pointer');
      await touch('touchEnd',[]); await page.keyboard.press('KeyP'); await frames(page,3);
      assert.equal((await state()).ml,0,'resume must not keep walking');
      // Hold a dragged ultimate for multiple frames: aim input must not become movement.
      const ultimate=await page.locator('[data-k="u"]').boundingBox();
      await page.evaluate(()=>{__arena.player.cds.u=0;__arena.player.res=100;__arena.player.cast=null;});
      const u={id:3,x:ultimate.x+ultimate.width/2,y:ultimate.y+ultimate.height/2};
      const hidden=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#skills .slot')).every(el=>getComputedStyle(el).opacity==='0'&&getComputedStyle(el).pointerEvents==='none'));
      const restored=()=>page.evaluate(()=>Array.from(document.querySelectorAll('#skills .slot')).every(el=>getComputedStyle(el).opacity==='1'));
      await page.evaluate(()=>__joyTest.shout());
      await touch('touchStart',[u]);
      assert.equal(await opacity(),1,'aim stick is fully visible');
      await checkShout();
      assert(await hidden(),'aiming immediately hides and disables other action buttons');
      const aimRect=await page.locator(cls==='ranger'?'#volleyStick':'#stick').boundingBox();
      assert(aimRect.x>=0&&aimRect.y>=0&&aimRect.x+aimRect.width<=viewport.width&&aimRect.y+aimRect.height<=viewport.height,'aim stick stays within screen');
      assert(Math.hypot(aimRect.x+aimRect.width/2-u.x,aimRect.y+aimRect.height/2-u.y)<aimRect.width*.3,'aim stick originates at finger');
      await touch('touchMove',[{...u,x:u.x-(rotated?0:aimRect.width*.4),y:u.y-(rotated?aimRect.height*.4:0)}]);
      await frames(page,6);
      assert(await page.evaluate(()=>__arenaCtl.aiming),'dragging ultimate must keep aiming across frames');
      assert.equal((await state()).ml,0,'aiming must not walk');
      if(cls==='ranger'){
        assert.deepEqual(await page.locator('#stick').boundingBox(),rect,'left stick stays put while drawing');
        const drag={...u,x:u.x-(rotated?0:aimRect.width*.4),y:u.y-(rotated?aimRect.height*.4:0)};
        await touch('touchStart',[drag,a]);
        await touch('touchMove',[drag,right]);await frames(page,3);
        assert((await state()).ml>.9&&await page.evaluate(()=>__arenaCtl.aiming),'move under independent thumb aim');
        await touch('touchEnd',[drag]);await frames(page,2);
        assert((await state()).ml>.9&&await page.evaluate(()=>!__arenaCtl.aiming),'releasing volley keeps movement');
      }
      if (screenshots) await page.screenshot({path:'/tmp/ult-stick-'+cls+'-'+viewport.width+'.png'});
      await touch('touchEnd',[]); await frames(page,2);
      assert(await page.evaluate(()=>!__arenaCtl.aiming&&(!!__arena.player.cast||__arena.player.cds.u>0)),'release ultimate must cast: '+JSON.stringify(await page.evaluate(()=>({aiming:__arenaCtl.aiming,cast:!!__arena.player.cast,ultCd:__arena.player.cds.u,air:__arena.player.air,dash:__arena.player.dashT,state:__joyTest.state()}))));
      assert(await restored(),'release restores action buttons');
      await checkShout();
      assert.deepEqual(await page.locator('#stick').boundingBox(),rect,'release restores left movement stick');
      for (const cancel of ['center','ringCenter','touchCancel','pause']) {
        await page.evaluate(()=>{__arena.player.cast=null;__arena.player.cds.u=0;__arena.player.res=100;});
        await touch('touchStart',[u]);
        const drag={...u,x:u.x-(rotated?0:aimRect.width*.4),y:u.y-(rotated?aimRect.height*.4:0)};
        await touch('touchMove',[drag]); await frames(page,2);
        assert(await hidden());
        if (cancel==='center'||cancel==='ringCenter') {
          const center=cancel==='center'?{...u}:{...u,x:aimRect.x+aimRect.width/2,y:aimRect.y+aimRect.height/2};
          await touch('touchMove',[center]); await frames(page,2);
          assert(await page.evaluate(()=>document.body.classList.contains('aim-cancel')),JSON.stringify({state:await state(),aimRect,center,live:await page.locator('#stick').boundingBox()}));
          await touch('touchEnd',[]);
        } else if (cancel==='pause') {
          await page.keyboard.press('KeyP'); await touch('touchEnd',[]);
          await page.keyboard.press('KeyP');
        } else await touch('touchCancel',[]);
        await frames(page,3);
        assert(await page.evaluate(()=>!__arenaCtl.aiming&&!__arena.player.cast),cancel+' cancels without casting');
        assert(await restored(),cancel+' restores buttons');
        assert.deepEqual(await page.locator('#stick').boundingBox(),rect,cancel+' restores movement stick');
      }
      await frames(page,3);
      assert.equal(await page.locator('#stick').isVisible(),true,'choosing boon restores movement stick');
      assert.deepEqual(await page.locator('#stick').boundingBox(),rect,'post-boon stick keeps fixed bounds');
      await touch('touchStart',[a]); await touch('touchMove',[right]); await frames(page,4);
      assert((await state()).ml>.9,'post-boon stick still moves');
      await touch('touchEnd',[]); await frames(page,2);
      assert.equal((await state()).ml,0,'post-boon stick stops on release');
      async function checkStick(label) {
        await frames(page,3);
        const box=await page.locator('#stick').boundingBox(), s=await state();
        assert(box&&s.id===null&&s.ml===0&&s.dx===0&&s.dz===0,label+' centered');
        assert.equal(await page.locator('#stick > :first-child').evaluate(el=>el.style.transform),'');
        const center={id:1,x:box.x+box.width/2,y:box.y+box.height/2};
        await touch('touchStart',[center]);
        await touch('touchMove',[{...center,x:center.x+(s.rot90?0:box.width*.42),y:center.y+(s.rot90?box.height*.42:0)}]);
        await frames(page,3);assert((await state()).ml>.9,label+' moves');
        await touch('touchEnd',[]);await frames(page,3);assert.equal((await state()).ml,0,label+' stops');
      }
      // A tap may have no synthetic click after a flick or while another finger is down.
      async function buttonPoint(selector, id=1) {
        const box=await page.locator(selector).boundingBox();
        assert(box,selector+' must be visible');
        return {id,x:box.x+box.width/2,y:box.y+box.height/2};
      }
      async function tapButton(selector, held=null) {
        const point=await buttonPoint(selector,held?2:1);
        await touch('touchStart',held?[held,point]:[point]);
        await touch('touchEnd',held?[point]:[]);
        await frames(page,3);
        const next={'#pauseBag':'#bagPanel','#upgradeBag':'#bagPanel','#btnPause':'#pause','#btnResume':'#stick'}[selector];
        if(next) assert(await page.isVisible(next),selector+' must show '+next);
        else assert(await page.isHidden(selector),selector+' must close');
      }
      async function holdStick() {
        await touch('touchStart',[a]);await touch('touchMove',[right]);await frames(page,2);
        assert((await state()).ml>.9,'first finger moves before opening menu');
      }
      await page.evaluate(()=>{__arena.game.phaseT=500;});
      await holdStick();
      await tapButton('#btnPause',right);await tapButton('#pauseBag',right);
      assert.equal((await state()).id,null,'opening bag releases stick');
      await tapButton('#bagClose',right);await tapButton('#btnResume',right);
      await touch('touchMove',[a]);await touch('touchMove',[right]);await frames(page,2);
      assert.equal((await state()).ml,0,'old finger cannot resume walking');
      await touch('touchEnd',[]);
      await checkStick('second finger');

      // The stick can be released before the finger on the menu button.
      await holdStick();
      const second=await buttonPoint('#btnPause',2);
      await touch('touchStart',[right,second]);await touch('touchEnd',[right]);
      await touch('touchEnd',[]);await frames(page,3);
      assert(await page.isVisible('#pause'),'releasing stick first still opens menu');
      await tapButton('#btnResume');
      for(const cancel of ['outside','touchCancel']) {
        await holdStick();await touch('touchStart',[right,second]);
        if(cancel==='outside') {
          const outside={...second,x:viewport.width/2,y:viewport.height/2};
          await touch('touchMove',[right,outside]);await touch('touchEnd',[outside]);
          assert((await state()).dx>.9,'missed tap preserves stick');
          await touch('touchEnd',[]);
        } else await touch('touchCancel',[]);
        await frames(page,3);
        assert(await page.isHidden('#pause'),cancel+' must not open the menu');
        assert.equal((await state()).ml,0,cancel+' stops on release');
      }
      await holdStick();
      for(const selector of ['#btnPause','#pauseBag','#bagClose','#btnResume']) await tapButton(selector,right);
      await touch('touchEnd',[]);await checkStick('two-finger pause');
      await tapButton('#btnPause');await tapButton('#pauseBag');await tapButton('#bagClose');
      assert(await page.isVisible('#pause'));await tapButton('#btnResume');await checkStick('pause');
      for(let i=0;i<3;i++){await tapButton('#btnPause');await tapButton('#pauseBag');await tapButton('#bagClose');await tapButton('#btnResume');}
      await checkStick('reopen');
      await page.evaluate(()=>{
        const pad={index:0,mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===8}))};
        navigator.getGamepads=()=>[pad];
      });
      await frames(page,4);assert(await page.isVisible('#bagPanel'));
      await page.evaluate(()=>{navigator.getGamepads()[0].buttons[8].pressed=false;});
      await tapButton('#bagClose');await checkStick('switch from pad');
      await tapButton('#btnPause');await tapButton('#pauseBag');await page.waitForSelector('#bagPanel:not([hidden])');await cdp.send('Emulation.setDeviceMetricsOverride',{width:viewport.height,height:viewport.width,mobile:true,deviceScaleFactor:1});
      await frames(page,5);await tapButton('#bagClose');await tapButton('#btnResume');await checkStick('rotated');
      assert.deepEqual(errors,[]);
      console.log('PASS joystick real touch: '+cls+' '+viewport.width+'x'+viewport.height+' movement, character scroll, fixed bounds, multi-touch camera, capture, cancel, pause');
      await ctx.close();
    }
    return 0;
  } finally {if(browser)await browser.close();await srv.stop();}
});
