'use strict';
// The upgraded skeleton faces +Z. Its right shoulder is at negative X.
window.animateModel = (() => {
  const T=THREE, smooth=T.MathUtils.smoothstep;
  const forward=new T.Vector3(0,0,1);
  const down=new T.Vector3(0,-1,0), dir=new T.Vector3(), bend=new T.Vector3();
  const parentQ=new T.Quaternion(), angles=new T.Euler();
  // Orient the grip in chest space, cancelling the elbow and shoulder rotations.
  function wrist(arm,fore,hand,pitch,yaw,roll) {
    parentQ.copy(arm.quaternion).multiply(fore.quaternion).invert();
    hand.quaternion.setFromEuler(angles.set(pitch,yaw,roll,'YXZ')).premultiply(parentQ);
  }
  // Two-bone IK with a downward, outward elbow pole and a fixed arm length.
  function reach(arm,fore,hand,x,y,z,side) {
    dir.set(x,y,z).sub(arm.position);
    const a=-fore.position.y,b=-hand.position.y,d=T.MathUtils.clamp(dir.length(),Math.abs(a-b)+.001,a+b-.001);
    dir.normalize();
    const along=(a*a-b*b+d*d)/(2*d), height=Math.sqrt(Math.max(0,a*a-along*along));
    bend.set(side*.65,-1,-.3).projectOnPlane(dir).normalize().multiplyScalar(height).addScaledVector(dir,along);
    dir.multiplyScalar(d).sub(bend).normalize();
    arm.quaternion.setFromUnitVectors(down,bend.normalize());
    dir.applyQuaternion(parentQ.copy(arm.quaternion).invert());
    fore.quaternion.setFromUnitVectors(down,dir);
  }
  // Blend from the last rendered stance, even when a cast interrupts a swap.
  // Follow simulation time so pauses freeze the wrists without delaying a hit.
  function ravenSwap(g,blades,time){
    let swap=g.ravenSwap;
    if(!swap){
      const joints=[g.torso,g.armL,g.foreL,g.handL,g.armR,g.foreR,g.handR];
      swap=g.ravenSwap={joints,blades,start:-Infinity,
        from:joints.map(()=>new T.Quaternion()),last:joints.map(()=>new T.Quaternion())};
    }
    const {joints,from,last}=swap;
    if(swap.blades!==blades){
      swap.blades=blades;
      swap.start=time;
      for(let i=0;i<joints.length;i++)from[i].copy(last[i]);
    }
    const age=time-swap.start;
    if(age>=0&&age<.09){
      const k=age/.09,turn=Math.sin(Math.PI*k);
      g.handL.rotateZ((blades?-.85:.72)*turn);
      g.handR.rotateX(-.66*turn);
      for(let i=0;i<joints.length;i++)joints[i].quaternion.slerp(from[i],(1-k)**3);
    }
    for(let i=0;i<joints.length;i++)last[i].copy(joints[i].quaternion);
  }
  function archer(g,aim,draw,sw) {
    const twist=1.42*aim;
    g.torso.rotation.y=-twist;
    reach(g.armL,g.foreL,g.handL,.445+.23*aim,.144+.271*aim,.239+.073*aim+.04*sw,1);
    // Keep the draw hand below the chin and damp stride motion while aiming.
    reach(g.armR,g.foreR,g.handR,-.388+.437*aim-.159*draw,.031+.345*aim,.179+.17*aim+.09*sw*(1-aim),-1);
    wrist(g.armL,g.foreL,g.handL,.08*(1-aim),twist+.47*(1-aim),-.17*(1-aim));
    wrist(g.armR,g.foreR,g.handR,-.8*aim,twist,0);
  }
  return function animateModel(g,key,state,time) {
    const run=state.moving&&!state.air?1:0, sw=run*Math.sin(state.walk||0), breath=Math.sin(time*2.4+(state.seed||0));
    if(key==='chicken') {
      const step=run*Math.sin(time*9.9);
      g.head.rotation.x=.44*(state.peck||0)+.08*step;
      g.wingL.rotation.z=.12+run*(.31+.2*Math.sin(time*19.8));g.wingR.rotation.z=-g.wingL.rotation.z;
      g.legL.rotation.x=.61*step;g.legR.rotation.x=-.61*step;return;
    }
    if(g.blob) {g.sockets.crest.rotation.z=.18*Math.sin(time*(run?9:3));return;}
    // Heroes attack immediately. Fit the preparation into their existing attack
    // duration. Enemies, the model viewer and a charged volley already wind up.
    const progress=state.atkT>0?1-state.atkT/state.atkDur:0;
    // Hold the last weapon between attacks so consecutive shots don't flicker.
    const weapon=g.outfit?.weapon;
    const blades=weapon==='twinfang'&&!state.ravenBow&&!state.casting;
    if(weapon==='twinfang'){
      g.sockets.mainHand.children[0].visible=g.ravenBlade.visible=blades;
      g.bowRoot.visible=!blades;
    }
    const instant=weapon==='sunbow'||(weapon==='twinfang'&&state.ravenBow);
    const prep=state.def && !state.castRelease && !instant ? .23 : 0;
    const active=!state.casting && state.atkT>0 && progress>=prep,t=active?(progress-prep)/(1-prep):0;
    const wind=state.casting?0:state.atkT>0 && !active?smooth(progress,0,prep):smooth(state.windK||0,0,1);
    // A timed cast takes priority over any remaining basic attack recovery.
    // The volley stays drawn until release. Channeling eases back before it ends.
    const c=state.casting && state.cast;
    let cast=state.casting?1:0;
    if(c) {
      cast=smooth(c.t,0,g.drawBow ? Math.min(.38,c.dur*.92) : .2);
      if(c.chan) cast*=smooth(c.dur-c.t,0,.18);
    }
    const heavy=state.style==='smash', end=heavy?.69:.6;
    const stroke=active?smooth(t,0,end):0,returning=active?smooth(t,end,1):0;
    const lift=active?1-stroke:wind, finish=stroke*(1-returning);
    const sway=run*Math.cos(state.walk||0);
    g.torso.rotation.set(.115*run+.012*breath+.08*finish,-.12*sw,.029*sw);
    g.hips.rotation.y=(state.legYaw||0)+.105*sw;
    g.body.position.y=(.8+.014*breath+run*(.055*sway*sway+.013)+.032*lift-.042*finish)*g.body.scale.y;
    if(state.floaty) g.body.position.y+=.048*Math.sin(time*2.6);
    if(g.sockets.cape) g.sockets.cape.rotation.x=.06+run*(.37+.09*sway)+.09*lift+.035*breath;
    if(g.tail) g.tail.rotation.set(.11+.34*run+.11*sway,.16*Math.sin(time*3)+sw*.29,0);
    if(g.sockets.skirt) g.sockets.skirt.rotation.x=-.085*sw;
    if(run) {
      g.kneeL.rotation.x=.1+.94*smooth(-sway,-.45,1);
      g.kneeR.rotation.x=.1+.94*smooth(sway,-.45,1);
    }
    g.armL.rotation.set(-.16-.53*sw,0,.11);g.foreL.rotation.x=-.29-.31*run;
    g.armR.rotation.set(-.23+.46*sw,0,-.115);g.foreR.rotation.x=-.38-.21*run;
    if(state.air) {
      g.armL.rotation.z+=.29;g.armR.rotation.z-=.29;
      g.torso.rotation.x+=.08;
    }
    const spinning=key==='knight'&&state.spinT>0;
    if(spinning)g.torso.rotation.set(0,0,0);
    if(spinning&&weapon==='greatblade'){
      // During a spin the cutting plane is horizontal, including while running.
      const yaw=-.82,x=.143*Math.sin(yaw),z=.143*Math.cos(yaw);
      reach(g.armL,g.foreL,g.handL,-x,.32,.19-z,1);
      reach(g.armR,g.foreR,g.handR,x,.32,.19+z,-1);
      wrist(g.armR,g.foreR,g.handR,0,yaw,-g.bladeAxis.rotation.y);
    }else if(blades){
      // The two cuts cross at different heights.
      const right=active?smooth(t,0,.26)*(1-smooth(t,.33,.79)):0;
      const left=active?smooth(t,.28,.56)*(1-smooth(t,.61,1)):0;
      const windup=active?1-smooth(t,0,.26):wind;
      g.torso.rotation.y+=.51*right-.54*left-.36*windup;
      g.torso.rotation.x+=.13*(right+left);
      for(const side of [-1,1]){
        const lead=side<0,strike=lead?right:left,ready=lead?windup:right;
        const arm=lead?g.armR:g.armL,fore=lead?g.foreR:g.foreL,hand=lead?g.handR:g.handL;
        reach(arm,fore,hand,side*(.46+.074*ready-.217*strike),
          .095+.226*ready+(lead?.178:.26)*strike,
          .15+.23*strike-.098*ready+.05*sw*side*(1-strike),side);
        wrist(arm,fore,hand,-.32-.36*ready+(lead?.57:.09)*strike,
          side*(.47+.45*ready-1.6*strike),side*(.53+.62*strike));
      }
      ravenSwap(g,true,time);
    }else if(weapon==='sunbow'){
      // Snap forward, recoil into the shoulder, dip and re-cock. Both
      // hand targets stay on the stock at a fixed separation of .36.
      const kick=active?smooth(t,0,.105)*(1-smooth(t,.12,.42)):0;
      const reload=active?smooth(t,.29,.57)*(1-smooth(t,.58,.94)):0;
      const aim=active?1-smooth(t,.29,.94):cast||wind;
      const pitch=.29*(1-aim)+.19*reload-.16*kick,yaw=1.06+.19*aim;
      const x=.18*Math.sin(yaw)*Math.cos(pitch),y=-.18*Math.sin(pitch),z=.18*Math.cos(yaw)*Math.cos(pitch);
      const height=.29+.09*aim-.036*reload,depth=.236-.073*kick;
      g.torso.rotation.y-=.72+.53*aim;
      g.torso.rotation.x-=.072*kick;
      reach(g.armL,g.foreL,g.handL,x,height+y,depth+z,1);
      reach(g.armR,g.foreR,g.handR,-x,height-y,depth-z,-1);
      wrist(g.armL,g.foreL,g.handL,pitch,yaw,-.11*(1-aim)-.23*reload);
      wrist(g.armR,g.foreR,g.handR,pitch,yaw,0);
      const released=active?smooth(t,0,.09)*(1-smooth(t,.22,.71)):0;
      g.latch.scale.y=1-.91*released;
      g.bolt.visible=!active||t>.71;
      g.bolt.position.y=active&&t>.71?.075*(1-smooth(t,.71,.91)):0;
    }else if(weapon==='greatblade'){
      // Shoulder-led diagonal sweep. The blade passes through forward
      // before the torso begins to unwind, with a short weighted recovery.
      const cut=active?smooth(t,.025,.49):0;
      const load=active?1-cut:cast||wind,follow=cut*(1-smooth(t,.54,1));
      const x=-.68-.052*load+.066*follow,y=.39+.146*load-.629*follow,z=Math.sqrt(1-x*x-y*y);
      const h=.327+.019*sw+.038*load-.042*follow,depth=.172+.027*load-.02*follow;
      g.torso.rotation.y+=-.38*load+1.39*follow;
      g.torso.rotation.x+=-.073*load+.097*follow;
      g.torso.rotation.z+=.085*load-.118*follow;
      g.body.position.y-=.043*follow;
      reach(g.armL,g.foreL,g.handL,-x*.143,h-y*.143,depth-z*.143,1);
      reach(g.armR,g.foreR,g.handR,x*.143,h+y*.143,depth+z*.143,-1);
      // Cancel the display roll, then lead the diagonal arc with the edge.
      const edge=(g.bladeAxis.rotation.y+.34)*(active?1-smooth(t,.54,1):wind);
      wrist(g.armR,g.foreR,g.handR,-Math.asin(y),Math.atan2(x,z),.43-.41*load-.57*follow-edge);
    }else if(g.drawBow) {
      // Release the string before relaxing the arms and turning back to idle.
      const raised=cast||wind;
      const aim=active?1-smooth(t,.31,.99):smooth(raised,0,.59);
      const draw=active?1-smooth(t,.26,.69):smooth(raised,.53,1);
      const contact=active?1-smooth(t,.13,.24):smooth(raised,.32,.58);
      archer(g,aim,draw,sw);
      if(weapon==='twinfang')ravenSwap(g,false,time);
      g.drawBow(contact);
      // An instant shot is already airborne. Keep the string animated without
      // showing a second arrow on it. A charged volley still nocks while aiming.
      if(weapon==='twinfang'&&active)g.nockedArrow.visible=false;
    } else if(state.style==='cast') {
      const raise=cast||lift;
      // Swing the mage's elbow outward so the staff clears the wide brim.
      const brim=key==='mage'?raise:0;
      g.armR.rotation.set(-.48+.2*sw-1.37*raise+.22*brim-.91*finish,0,-.24-.48*brim);
      g.foreR.rotation.x=-.61+.34*finish;
      g.armL.rotation.x-=raise*.85+finish*1.15;
      g.torso.rotation.y+=.3*(lift-finish);
      const pitch=key==='cultist'?-1.12+.5*finish:-1.21-.265*raise+.145*brim+.67*finish+.094*sw;
      wrist(g.armR,g.foreR,g.handR,pitch,-.48,-.2);
      if(g.orb) {g.orb.position.z=.291+.027*Math.sin(time*4);g.orb.rotation.z=time*1.36;}
    } else {
      g.torso.rotation.y+=(heavy?.22:.6)*lift-(heavy?.19:.7)*finish;
      const sword=g.root.userData.appearance==='starshield';
      const cutting=sword?(active?1-returning:wind):0;
      const stride=sw*(1-cutting);
      g.armR.rotation.set(-.22+.44*stride-2.48*lift+.67*finish-1.89*cast,0,-.092*(1-lift-finish));
      g.foreR.rotation.x=-.34-.26*lift+.29*finish-.25*run*(1-cutting);
      if(g.guard) {
        g.armL.rotation.x=-.46-.12*sw-.35*cast;g.foreL.rotation.x=-1.19;
        if(g.outfit?.shield==='oathbreaker'){
          // Carry the tower shield outside the visor and lift the lower
          // corners through the forward lean of a running slash.
          g.armL.rotation.set(-.57-.19*run-.26*finish-.14*cast,0,.4);
          wrist(g.armL,g.foreL,g.handL,-.065,.425,.101);
        }else wrist(g.armL,g.foreL,g.handL,-.12,.35,-.19);
      } else if(heavy) g.armL.rotation.x-=.69*lift+1.1*finish;
      const rest=heavy?-.79:key==='deepOne'?-.62:-.96;
      const pitch=T.MathUtils.lerp(rest,-2.19,lift)+(.14-rest)*finish+.24*stride-.47*cast;
      const roll=-Math.PI/2-(active?.76*smooth(stroke,0,.68)*(1-returning):0);
      // Preserve the edge direction through the mirrored torso turn.
      g.handR.rotation.set(pitch-g.armR.rotation.x-g.foreR.rotation.x,-.21,roll);
      // Carry the broad crossguard outside the visor during the wind-up.
      if(sword){
        const raise=smooth(-g.armR.rotation.x,.68,2.45);
        // Keep the cast vertical. During a slash, turn the blade edge
        // into the lateral arc as the shoulder closes, then relax.
        if(raise){
          g.armR.rotateOnWorldAxis(forward,.87*raise);
          if(cast){
            parentQ.copy(g.armR.quaternion).multiply(g.foreR.quaternion).invert();
            const axis=dir.copy(forward).applyQuaternion(parentQ);
            g.handR.rotateOnWorldAxis(axis,-.87*raise*cast);
          }
        }
        const turn=smooth(t,.09,.19)*(1-smooth(t,.226,.35));
        const displayRoll=g.bladeAxis?.rotation.y||0;
        if(spinning){
          reach(g.armR,g.foreR,g.handR,-.64,.29,.32,-1);
          wrist(g.armR,g.foreR,g.handR,0,-.97,-displayRoll);
        }else g.handR.rotateZ(1.15*turn+(.055-displayRoll)*cutting);
      }
    }
    g.head.rotation.set(-.025*breath+.04*run,-g.torso.rotation.y*.7,-.024*sw);
  };
})();
