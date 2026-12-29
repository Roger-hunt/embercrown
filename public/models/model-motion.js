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
  // Two-bone IK with an outward elbow pole and a fixed arm length.
  function reach(arm,fore,hand,x,y,z,side,elbowLift=0) {
    dir.set(x,y,z).sub(arm.position);
    const a=-fore.position.y,b=-hand.position.y,d=T.MathUtils.clamp(dir.length(),Math.abs(a-b)+.001,a+b-.001);
    dir.normalize();
    const along=(a*a-b*b+d*d)/(2*d), height=Math.sqrt(Math.max(0,a*a-along*along));
    bend.set(side*(.65+.35*elbowLift),-1+1.34*elbowLift,-.3).projectOnPlane(dir).normalize().multiplyScalar(height).addScaledVector(dir,along);
    dir.multiplyScalar(d).sub(bend).normalize();
    arm.quaternion.setFromUnitVectors(down,bend.normalize());
    dir.applyQuaternion(parentQ.copy(arm.quaternion).invert());
    fore.quaternion.setFromUnitVectors(down,dir);
  }
  // Plant the shield foot forward and spread the knees without moving the
  // actor's root. Locomotion and airborne poses already supply their own legs.
  function stance(g,side,load){
    g.hips.rotation.y-=side;
    g.legL.rotation.set(-.43-.07*load,.15,.32);
    g.legR.rotation.set(.12-.08*load,-.28,-.35);
    g.kneeL.rotation.set(.38+.07*load,0,-.29);
    g.kneeR.rotation.set(.01+.08*load,0,.32);
  }
  const chestInv=new T.Quaternion(),cutGrip=new T.Quaternion();
  function swordAndShield(g,wind,t,run,sw,air,breath,cut){
    // Low guard -> open the sword side -> drive the shoulder through the
    // target -> finish across the body, then settle behind the shield.
    const turn=smooth(t,0,.48),swing=smooth(t,.045,.57),back=smooth(t,.61,1);
    const ready=1-back,load=wind*(1-turn),through=turn*ready;
    const start=wind*(1-swing),end=swing*ready,guard=1-start-end;
    const impact=4*swing*(1-swing);
    const chop=cut===1,level=cut===2;
    const weight=start+end;
    const tower=g.outfit?.shield==='oathbreaker';
    const stride=sw*guard;
    if(!run&&!air){
      stance(g,.28-.2*through,load);
      g.body.position.y=(.783+.005*breath-.017*load+.012*through)*g.body.scale.y;
    }
    const yaw=-.27+(chop?.17*load+.53*through:-.31*load+1.18*through)-.075*stride;
    g.torso.rotation.set(.09+.08*run+.008*breath+(chop?.12:-.15)*through,yaw,.045*load-.055*through);
    // The shield leads the windup. Draw it outside and back before the
    // sword crosses the centre line, including the deep spiked variant.
    reach(g.armL,g.foreL,g.handL,(tower?.57:.475)+.069*through,
      (tower?.302:.284)+.045*load-.012*through+.052*run,
      .315+.044*load-.255*through-.032*stride,1);
    wrist(g.armL,g.foreL,g.handL,-.14+.09*through,.49+.34*load+.13*through,-.12+.24*through);
    // The mesh's +Y follows the blade and +X is the cutting edge.
    const rest=-.89+.18*stride;
    if(chop){
      // Lift beside the helmet, then bring the edge straight down.
      reach(g.armR,g.foreR,g.handR,-.556-.047*start+.236*end,
        .145+.515*start+.055*end+.028*stride,
        .265-.055*start+.1*end+.135*impact+.059*stride,-1);
      cutGrip.setFromEuler(angles.set(-.155,rest,0,'XZY'));
      cutGrip.slerp(parentQ.setFromEuler(angles.set(-1.54+1.89*swing,.04,-Math.PI/2,'YXZ')),weight);
    }else{
      reach(g.armR,g.foreR,g.handR,-.556-.14*start+.35*end+.102*impact,
        .145+.127*start+(level?.128*end:.357*end+.04*impact)+.028*stride,
        .265-.16*start+.113*end+.15*impact+.059*stride,-1);
      const theta=rest*guard-1.49*start+1.32*end;
      const pitch=level?-.155*guard:-.108-.047*guard-.24*Math.sin(Math.PI*back);
      cutGrip.setFromEuler(angles.set(pitch,theta,level?0:.335*weight,'XZY'));
    }
    chestInv.copy(g.torso.quaternion).invert();
    cutGrip.premultiply(chestInv).multiply(parentQ.setFromAxisAngle(forward,-(g.bladeAxis?.rotation.y||0)));
    parentQ.copy(g.armR.quaternion).multiply(g.foreR.quaternion).invert();
    g.handR.quaternion.copy(cutGrip).premultiply(parentQ);
  }
  function rangerShot(g,state,raised,active,t,sw,run,time){
    // In a volley or the slow preview the archer fetches the first
    // arrow. In live rapid fire, retrieve the NEXT arrow after release.
    const cycle=state.quiverT??(state.casting&&state.cast?.dur>=.7?state.cast.t/Math.min(.86,state.cast.dur*.92):null);
    const reload=active&&state.bowInterval>0&&!state.castRelease;
    const fetch=reload?T.MathUtils.clamp((t-.11)/.85,0,1):cycle===null?0:T.MathUtils.clamp(cycle/.71,0,1);
    if(cycle!==null)raised=T.MathUtils.clamp((cycle-.49)/.5,0,1);
    if(reload)g.bowEnd=time+state.atkT+Math.min(0,state.bowInterval-state.atkDur);
    const rest=time-g.bowEnd;
    const between=state.bowInterval>0&&!state.castRelease&&cycle===null&&rest>=-1e-6;
    const ready=reload?1:between?1-smooth(rest,.11,.28):0;
    const lift=Math.max(ready,active?1-smooth(t,.51,1):smooth(raised,0,.44));
    const pull=reload?1-smooth(fetch,.51,1):active?1-smooth(t,.53,.94):smooth(raised,.44,.96);
    const loose=active?smooth(t,0,.16)*(1-smooth(t,.31,.69)):0;
    const relax=1-lift,twist=1.13*lift+(Math.PI/2-1.13)*pull;
    if(!state.moving&&!state.air){
      stance(g,.78*lift+.28*pull,0);
      g.body.position.y=(.785+.004*lift)*g.body.scale.y;
    }else if(run){
      g.hips.rotation.y=T.MathUtils.lerp(g.hips.rotation.y,-.8+.06*sw,lift);
      g.body.position.y=T.MathUtils.lerp(g.body.position.y,(.843+.008*Math.cos((state.walk||0)*2))*g.body.scale.y,lift);
    }
    g.torso.rotation.set(g.torso.rotation.x*relax,-twist,g.torso.rotation.z*relax);
    // Roll the bow shoulder forward. At full draw the shoulder line
    // points downrange (+Z), with the grip beyond the elbow, not across
    // the chest. Turn the extended arm in an arc while nocking.
    const arc=.1+1.19*pull;
    g.armL.position.z=.045*lift+.09*pull;
    reach(g.armL,g.foreL,g.handL,.445*relax+lift*(g.armL.position.x+.433*Math.sin(arc)),
      .144+.188*lift+.006*pull,
      g.armL.position.z+(.239+.04*sw)*relax+.433*lift*Math.cos(arc)-.16*lift*Math.sin(Math.PI*lift),1);
    let x=-.388+.38*lift-.102*pull-.118*loose;
    let y=.031+.345*lift+.006*pull+.09*sw*relax;
    let z=.179+.113*lift+.005*pull+.01*loose;
    if(reload){
      // In torso space the central fletching is at (-.49,.66,-.31).
      // Take the elbow out around the hood on both legs of the arc.
      const up=smooth(fetch,0,.36),out=smooth(fetch,.36,.6),lower=smooth(fetch,.6,1);
      const loop=.29*Math.sin(Math.PI*up)+.30*Math.sin(Math.PI*lower);
      x=T.MathUtils.lerp(x,-.49-.15*out,up*(1-lower))-loop;
      y=T.MathUtils.lerp(y,.65+.085*out,up*(1-lower));
      z=T.MathUtils.lerp(z,-.31+.26*out,up*(1-lower))+.19*Math.sin(Math.PI*lower);
    }else if(fetch>0&&fetch<1){
      // Reach around the hood, draw the shaft out, then bring the nock
      // to the string. The bow does not follow the hand to the quiver.
      const up=smooth(fetch,0,.36),out=smooth(fetch,.36,.6),lower=smooth(fetch,.6,1);
      x+=(-.08*up-.16*out-.23*Math.sin(Math.PI*up)-.21*Math.sin(Math.PI*lower))*(1-lower);
      y+=(.563*up+.086*out)*(1-lower);
      z+=(-.505*up+.273*out+.41*Math.sin(Math.PI*lower))*(1-lower);
    }
    reach(g.armR,g.foreR,g.handR,x,y,z,-1,pull*.84);
    wrist(g.armL,g.foreL,g.handL,.08*relax+.045*loose,twist+.47*relax,-.17*relax);
    wrist(g.armR,g.foreR,g.handR,-.8*lift,twist,0);
    if(g.outfit?.weapon==='twinfang')ravenSwap(g,false,time);
    const string=active?1-smooth(t,0,.105):smooth(raised,.39,.44);
    g.drawBow(Math.max(string,reload?smooth(fetch,.87,1):ready),fetch);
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
    // Compress only the pose when haste shortens the gap between shots.
    let progress=state.atkT>0?1-state.atkT/state.atkDur:0;
    if(key==='ranger'&&state.bowInterval>0&&state.bowInterval<state.atkDur&&!state.castRelease)
      progress=Math.min(1,progress*state.atkDur/state.bowInterval);
    // Hold the last weapon between attacks so consecutive shots don't flicker.
    const weapon=g.outfit?.weapon;
    if(key==='ranger')g.armL.position.z=0;
    const blades=weapon==='twinfang'&&!state.ravenBow&&!state.casting;
    if(weapon==='twinfang'){
      g.sockets.mainHand.children[0].visible=g.ravenBlade.visible=blades;
      g.bowRoot.visible=!blades;
    }
    const instant=weapon==='sunbow'||(weapon==='twinfang'&&state.ravenBow);
    const prep=state.def && !state.castRelease && !instant ? (key==='ranger'?.33:.23) : 0;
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
      if(key==='ranger'){
        rangerShot(g,state,raised,active,t,sw,run,time);
      }else{
        const aim=active?1-smooth(t,.31,.99):smooth(raised,0,.59);
        const draw=active?1-smooth(t,0,.26):smooth(raised,.53,1);
        archer(g,aim,draw,sw);
        g.drawBow(active?1-smooth(t,.13,.24):smooth(raised,.32,.58));
      }
      // An instant shot is already airborne. Keep the string animated without
      // showing a second arrow on it. A charged volley still nocks while aiming.
      if(weapon==='twinfang'&&active&&(!state.bowInterval||t<.11))g.nockedArrow.visible=false;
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
    }else if(g.root.userData.appearance==='starshield'&&!spinning&&!state.casting){
      swordAndShield(g,active?1:wind,t,run,sw,state.air,breath,state.swordCut);
    } else {
      const sword=g.root.userData.appearance==='starshield';
      const up=sword?0:lift,downstroke=sword?0:finish;
      g.torso.rotation.y+=(heavy?.22:.6)*up-(heavy?.19:.7)*downstroke;
      g.armR.rotation.set(-.22+.44*sw-2.48*up+.67*downstroke-1.89*cast,0,-.092*(1-up-downstroke));
      g.foreR.rotation.x=-.34-.26*up+.29*downstroke-.25*run;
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
      const pitch=T.MathUtils.lerp(rest,-2.19,up)+(.14-rest)*downstroke+.24*sw-.47*cast;
      const roll=-Math.PI/2-(!sword&&active?.76*smooth(stroke,0,.68)*(1-returning):0);
      // Preserve the edge direction through the mirrored torso turn.
      g.handR.rotation.set(pitch-g.armR.rotation.x-g.foreR.rotation.x,-.21,roll);
      // Carry the broad crossguard outside the visor during the wind-up.
      if(sword){
        const raise=smooth(-g.armR.rotation.x,.68,2.45);
        // Keep the cast vertical and clear of the visor.
        if(raise){
          g.armR.rotateOnWorldAxis(forward,.87*raise);
          if(cast){
            parentQ.copy(g.armR.quaternion).multiply(g.foreR.quaternion).invert();
            const axis=dir.copy(forward).applyQuaternion(parentQ);
            g.handR.rotateOnWorldAxis(axis,-.87*raise*cast);
          }
        }
        const displayRoll=g.bladeAxis?.rotation.y||0;
        if(spinning){
          reach(g.armR,g.foreR,g.handR,-.64,.29,.32,-1);
          wrist(g.armR,g.foreR,g.handR,0,-.97,-displayRoll);
        }
      }
    }
    const look=key==='ranger'&&g.drawBow&&!blades?.91:.7;
    g.head.rotation.set(-.025*breath+.04*run,-g.torso.rotation.y*look,-.024*sw);
  };
})();
