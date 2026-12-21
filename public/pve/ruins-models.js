'use strict';
// Local +Z faces the player. Only the archer owns a bow and its draw constraints.
window.MoonModels=function(host){
  const {T,P,Gp,bake,toon,M}=host;
  const pi=Math.PI, sides=[-1,1], bone=0xffedca, night=0x19162e, steel=0x455077,
    gold=0xffbf59, silver=0xd2edff, plum=0x692b63, jade=0x117878, wine=0xae2849;
  const mint=new T.MeshBasicMaterial({color:0x63ffed}), lilac=new T.MeshBasicMaterial({color:0xf59aff});
  const crimson=new T.MeshBasicMaterial({color:0xff304d});
  // Guards have fixed armor. Batch its toon surfaces into the moving joint
  // once per template. Weapons, cloaks, glow materials and joints stay separate.
  const fixed=new WeakSet();
  const create=HeroGear.factory({P,Gp,bake:group=>bake(group,{fixed}),toon,M,buildVariant});

  // Lingsha keeps the mage's combat role, but never reads or modifies the player's outfit.
  const white=0xffffff, pearl=0xe9eff8, fold=0xd5deed;
  const radiance=new T.MeshBasicMaterial({color:white});
  // Balance the warm sunlight on the cloth without changing the character's face.
  const linen=new T.MeshToonMaterial({vertexColors:true,gradientMap:toon(white).gradientMap,
    color:0xe7f4ff,emissive:0x151f33});
  function priest({humanoid,slot,form,sweep,oval,mantle,robe}){
    const g=humanoid({skin:0xffd3b1,top:white,bottom:pearl,boot:white,cuff:white,glove:white,
      eye:0x364966,brow:0x938180,trim:pearl,bulk:.94});
    g.sockets.belt.clear();robe(g,white,pearl,true);mantle(g,white,pearl,.423);
    const skirt=g.sockets.skirt.children[0],veil=slot(g,'headwear',g.head);
    const train=slot(g,'cape',g.torso,0,.42,-.24);
    form(train,pearl,[[-.827,.46,.09,-.167],[-.4,.406,.083,-.106],[.05,.283,.061]],12);
    form(veil,white,[[.382,.394,.37],[.524,.386,.363],[.677,.302,.278],[.747,.122,.141]],14);
    form(veil,pearl,[[.393,.4,.376],[.462,.401,.376],[.512,.386,.364]],14);
    form(veil,white,[[-.33,.392,.106,-.303],[.23,.423,.153,-.233],[.52,.354,.139,-.188]],12);
    for(const s of sides){
      sweep(veil,fold,[[0,.56,.317,.055],[s*.157,.475,.327,.085],[s*.282,.319,.224,.056],[s*.256,.108,.197,.002]]);
      sweep(veil,white,[[s*.307,.511,.074,.083],[s*.376,.236,.034,.086],[s*.389,.003,-.036,.104],[s*.487,-.295,-.187,.029]]);
      sweep(g.torso,pearl,[[s*.191,.444,.262,.071],[s*.125,.248,.241,.062],[s*.13,.01,.211,.056]]);
      sweep(skirt,pearl,[[s*.13,.037,.21,.057],[s*.176,-.361,.324,.072],[s*.199,-.46,.344,.009]]);
      oval(g.head,0xf19c90,s*.183,.203,.277,.045,.014,.009);
      for(let i=0;i<3;i++)sweep(train,i%2?pearl:white,[[s*(.047+i*.088),0,-.057,.069],[s*(.071+i*.143),-.431,-.19,.119],[s*(.09+i*.179),-.87+i*.073,-.25,.007]]);
    }
    const staff=slot(g,'mainHand',g.handR);staff.rotation.x=pi/2;
    form(staff,white,[[-.602,.012],[-.491,.038],[.708,.034],[.781,.064]],9);
    for(const y of [-.51,-.133,.133,.709])P(staff,'cyl',[.055,.056,.046,8],pearl,0,y);
    function cross(parent,x,y,z,d){
      P(parent,'box',[d*.27,d,d*.23],radiance,x,y,z);
      P(parent,'box',[d*.8,d*.24,d*.24],radiance,x,y+d*.091,z);
    }
    P(staff,'torus',[.189,.026,6,24],pearl,0,.965,0);
    cross(staff,0,.959,0,.46);cross(veil,0,.495,.382,.15);
    for(const s of sides)for(let i=0;i<3;i++)sweep(staff,white,[[s*.045,.753,0,.051],[s*(.188+i*.027),.808+i*.043,0,.049],[s*(.267+i*.058),.843+i*.109,0,.002]]);
    g.nimbus=Gp(g.head,0,.843,-.035);
    P(g.nimbus,'torus',[.309,.018,6,28],radiance,0,0,0,1.33);
    return g;
  }
  function buildVariant(kind,parts){
    if(kind==='priest')return priest(parts);
    const {humanoid,slot,form,sweep,oval,cape,mantle,hood,quiver,robe}=parts;
    const captain=kind==='captain', shield=kind==='shield', hunter=kind==='hunter', archer=kind==='archer';
    const queen=kind==='seraya', singer=kind==='singer', ghost=kind==='ghost', binder=kind==='binder';
    const cloth=captain?wine:shield||singer?jade:hunter?0x405779:archer?0x9a3056:ghost?0x316080:binder||queen?plum:0x71324c;
    const light=kind==='stalker'?crimson:queen||binder?lilac:captain||archer||kind==='guard'?M.fireCore:mint;
    function gem(group,color,x,y,z,size){
      const m=P(group,'oct',[size],color,x,y,z);m.scale.set(.74,1.42,.62);return m;
    }
    // Solid crescent with tapered horns. Readable from the side as well as the front.
    function moon(group,x,y,z,size,color,angle=0){
      const arc=Gp(group,x,y,z);arc.rotation.z=angle;arc.scale.setScalar(size);
      for(const s of sides)sweep(arc,color,[[0,-.82,0,.21,.13],[s*.53,-.61,0,.18,.12],
        [s*.78,-.12,0,.14,.1],[s*.69,.43,0,.089,.07],[s*.39,.87,0,.004,.005]],6);
      return arc;
    }
    if(kind==='pin'){
      const root=Gp(),core=Gp(root,0,1.32),orbit=Gp(core);
      form(root,night,[[0,.72],[.18,.72],[.26,.58],[.38,.52],[.47,.33]],8);
      for(const y of [.17,.36])P(root,'cyl',[.75-y*.53,.79-y*.53,.052,8],gold,0,y);
      for(let i=0;i<4;i++){
        const fin=Gp(root);fixed.add(fin);fin.rotation.y=i*pi/2+pi/4;
        sweep(fin,steel,[[.34,.22,0,.16],[.57,.61,0,.14],[.62,1.13,0,.082],[.51,1.63,0,.004]]);
        gem(fin,lilac,.6,.85,.099,.067);
      }
      gem(core,0x9855f6,0,0,0,.51).scale.y=1.85;
      for(const s of sides)gem(core,lilac,0,.04,s*.265,.24);
      P(orbit,'torus',[.63,.043,5,20],gold,0,0,0,pi/2);
      for(const s of sides)gem(orbit,lilac,s*.64,0,0,.086);
      return {root,core,orbit};
    }
    const mage=ghost||singer||queen||binder;
    const g=humanoid({skin:queen?0xc1a5e9:mage?night:bone,top:mage?cloth:night,bottom:night,
      boot:night,sleeve:mage?cloth:bone,cuff:mage?cloth:steel,socket:night,eye:mage?light:night,trim:gold,
      bulk:captain?1.24:shield?1.14:ghost||archer?.89:1});
    g.inner.scale.setScalar(captain||queen||singer?1.08:1.12);
    const {head,torso}=g;
    function weapon(){
      const axis=slot(g,'mainHand',g.handR);axis.rotation.x=pi/2;
      return axis;
    }
    function blade(axis,size){
      axis.scale.set(size*1.13,size,size);axis.rotateY(1.07);
      form(axis,night,[[-.2,.046],[.19,.046]],7);
      gem(axis,gold,0,-.19,0,.076);
      form(axis,silver,[[.15,.08,.031],[.32,.13,.044],[.42,.091,.038],[.93,.078,.026],[1.18,.001,.002]],6);
      form(axis,steel,[[.19,.069,.043],[.3,.088,.056],[.89,.026,.035],[1.07,.002,.013]],6);
      for(const s of sides){
        sweep(axis,gold,[[0,.163,0,.065],[s*.16,.155,0,.044],[s*.254,.27,0,.013]]);
        gem(axis,light,0,.31,s*.053,.048);
      }
    }
    function antlers(h,size){
      const rack=Gp(h);rack.scale.setScalar(size);
      for(const s of sides){
        sweep(rack,bone,[[s*.23,.47,.01,.081],[s*.47,.57,-.01,.068],[s*.63,.8,-.1,.05],[s*.72,1.07,-.22,.004]]);
        sweep(rack,gold,[[s*.44,.58,0,.058],[s*.45,.81,.05,.038],[s*.37,.96,.14,.003]]);
        sweep(rack,bone,[[s*.56,.73,-.07,.051],[s*.76,.79,-.12,.032],[s*.89,.94,-.18,.002]]);
      }
    }
    function armor(){
      const chest=slot(g,'chest',torso), w=captain?1.22:shield?1.15:1;
      chest.scale.set(w,1,w);
      form(chest,steel,[[.11,.28,.21],[.31,.359,.252],[.43,.31,.24]],10);
      for(const s of sides){
        const pad=slot(g,s>0?'shoulderL':'shoulderR',s>0?g.armL:g.armR);
        pad.scale.setScalar(captain||shield?1.31:1);
        form(pad,night,[[-.119,.188,.18],[.027,.195,.19],[.13,.081,.094]],8);
        form(pad,gold,[[-.098,.196,.19],[-.06,.204,.2]],8);
        form(pad,steel,[[-.054,.204,.21],[.058,.194,.18],[.137,.059,.065]],8);
        if(captain||shield)gem(pad,light,0,.016,.19,.044);
        for(let i=0;i<2;i++)sweep(chest,i?silver:gold,[[0,.112+i*.08,.224,.019],[s*.154,.175+i*.068,.213,.028],[s*.305,.287+i*.053,.139,.007]]);
      }
      mantle(g,cloth,gold,w*.365);cape(g,cloth,gold,w*.37,.263);
    }
    if(!mage){
      // Hollow sockets, cheekbones, nasal notch and a separated row of teeth.
      oval(head,night,0,.077,.284,.159,.048,.034);
      for(let j=-2;j<=2;j++)P(head,'box',[.046,.067,.046],bone,j*.053,.072,.303-j*j*.005);
      P(head,'cone',[.04,.08,3],night,0,.162,.334);
      for(const s of sides){
        oval(head,bone,s*.224,.173,.254,.079,.055,.048);
        oval(head,night,s*.137,.27,.297,.121,.108,.042);
        oval(head,light,s*.133,.268,.345,.067,.038,.024).rotation.z=s*.23;
      }
      if(archer){
        const h=hood(g,cloth,0xe66566);mantle(g,cloth,gold);cape(g,cloth,wine);quiver(g,true);
        g.bowRoot.scale.set(1.19,1.14,1.14);
        for(const s of sides){
          sweep(h,s>0?silver:bone,[[s*.074,.605,.18,.036],[s*.102,.806,.02,.098,.052],[s*.18,.942,-.169,.068,.04],[s*.349,.966,-.41,.004]]);
          sweep(g.bowRoot,silver,[[0,s*.123,.034,.027],[0,s*.274,.072,.064],[0,s*.417,.028,.047],[0,s*.612,-.058,.002]]);
        }
        gem(h,gold,0,.597,.356,.082);
      }else if(kind==='stalker'){
        const h=hood(g,night,wine);mantle(g,wine,night);cape(g,night,wine);
        gem(h,crimson,0,.592,.362,.091);
        for(const s of sides){
          sweep(h,wine,[[s*.27,.482,.119,.097],[s*.414,.666,.027,.089],[s*.34,.959,-.163,.002]]);
          sweep(head,night,[[0,.109,.35,.085],[s*.23,.123,.288,.092],[s*.323,.214,.169,.044]]);
        }
        blade(weapon(),.74);
      }else if(hunter){
        const h=hood(g,cloth,0x9ed9dc);antlers(h,1.04);mantle(g,cloth,silver);cape(g,cloth,silver);
        gem(h,mint,0,.55,.36,.079);
        for(const s of sides){
          const claws=slot(g,s>0?'offHand':'mainHand',s>0?g.handL:g.handR);
          for(let i=-1;i<=1;i++)sweep(claws,silver,[[i*.059,0,0,.036],[i*.081,.034,.204,.048],[i*.093,-.016,.358,.032],[i*.113,-.153,.493-Math.abs(i)*.088,.003]]);
          gem(claws,mint,0,.078,.088,.051);
        }
      }else{
        armor();const h=slot(g,'headwear',head);
        form(h,steel,[[.392,.399,.378],[.49,.395,.371],[.653,.284,.298],[.712,.115,.124]],12);
        form(h,gold,[[.382,.418,.385],[.433,.417,.389]],12);
        for(const s of sides){
          sweep(h,night,[[s*.34,.468,.097,.072],[s*.332,.253,.136,.075],[s*.261,.069,.181,.038]]);
          sweep(h,gold,[[s*.082,.72,.097,.024],[s*.092,.654,.299,.032],[s*.056,.505,.378,.025],[0,.398,.393,.029]]);
        }
        gem(h,light,0,.441,.386,.052);
        if(captain)antlers(h,1.1);
        else if(shield)moon(h,0,.731,.306,.235,gold);
        else{
          sweep(h,wine,[[0,.703,.133,.061],[0,.81,.029,.092],[0,.837,-.193,.09],[0,.735,-.434,.009]]);
          sweep(h,night,[[.175,.389,.356,.039],[.199,.481,.322,.018],[.164,.576,.307,.002]]);
        }
        blade(weapon(),captain?1.24:shield?.78:.94);
        if(shield){
          g.guard=true;
          const face=slot(g,'offHand',g.handL,0,0,.146);
          form(face,gold,[[-.61,.012,.034],[-.369,.318,.091],[.281,.421,.103],[.487,.31,.074],[.584,.016,.045]],8);
          form(face,jade,[[-.531,.01,.023,.06],[-.33,.282,.074,.052],[.263,.378,.084,.051],[.436,.273,.06,.05],[.522,.012,.04,.05]],8);
          moon(face,0,.032,.151,.31,bone);gem(face,mint,0,.099,.163,.102);
          for(const s of sides)gem(face,gold,s*.307,.226,.088,.043);
        }
        if(captain){
          const flag=slot(g,'offHand',g.handL);
          P(flag,'cyl',[.038,.049,1.94,8],night,0,.48);
          for(const y of [-.47,.71,1.36])P(flag,'cyl',[.062,.062,.073,8],gold,0,y);
          g.pinGem=gem(flag,lilac,0,1.494,0,.145);
          for(let i=0;i<4;i++)sweep(flag,i===0?gold:wine,[[0,1.306-i*.144,0,.082,.026],[.47,1.25-i*.144,-.055,.084,.027],[.98-i%2*.24,1.32-i*.18,-.17,.006,.013]]);
          moon(flag,.35,1.06,.001,.142,bone);
        }
      }
      if(kind==='guard'||shield){
        for(const name of ['belt','chest','mantle','headwear','shoulderL','shoulderR','bracerL','bracerR','bootL','bootR'])
          g.sockets[name].traverse(o=>{if(o.isGroup)fixed.add(o);});
      }
      return g;
    }
    // Floating robes taper into separate streamers, with no walking boots below the hem.
    g.legL.visible=g.legR.visible=false;
    robe(g,cloth,gold,true);mantle(g,night,ghost?silver:gold);
    const skirt=g.sockets.skirt.children[0];
    form(skirt,night,[[-.56,.426,.352],[-.32,.39,.3],[0,.24,.174]],12);
    for(let i=0;i<9;i++){
      const panel=Gp(skirt);panel.rotation.y=i*pi*2/9;
      sweep(panel,i%2?cloth:ghost?0x78d2df:steel,[[0,0,.187,.083,.028],[0,-.29,.332,.138,.046],[0,-.48,.396,.113,.042],[.047,-.66-(i%3)*.055,.46,.002]]);
    }
    if(queen){
      const hair=slot(g,'hair',head),crown=slot(g,'headwear',head);
      form(hair,silver,[[.373,.369,.347],[.544,.364,.327],[.703,.167,.194],[.716,.054,.056]],12);
      for(const s of sides){
        sweep(head,0xcca3d6,[[s*.28,.234,.021,.112],[s*.453,.293,.012,.077],[s*.647,.472,-.071,.003]]);
        gem(head,gold,s*.406,.168,.064,.061);
        for(let i=0;i<3;i++){
          const x=s*(.325-.094*i);
          sweep(hair,i%2?0x939dd6:silver,[[x,.451,.097-.163*i,.1],[x*1.12,.186,.088-i*.218,.096],[x*1.29,-.144,-.06-i*.182,.087],[x*1.58,-.48-i*.18,-.326-i*.164,.005]]);
          sweep(crown,gold,[[s*.055,.424,.352,.037],[s*(.115+i*.077),.582,.313-i*.066,.059],[s*(.186+i*.146),.992-i*.107,.067-i*.085,.004]]);
        }
        sweep(hair,silver,[[0,.632,.251,.043],[s*.137,.546,.31,.087],[s*.3,.298,.204,.012]]);
        sweep(head,night,[[s*.044,.294,.345,.009],[s*.147,.354,.319,.019],[s*.241,.373,.276,.004]]);
        sweep(head,gold,[[s*.097,.194,.324,.006],[s*.138,.149,.302,.014],[s*.183,.201,.298,.003]]);
      }
      sweep(head,plum,[[-.062,.095,.305,.005],[0,.112,.318,.013],[.062,.095,.305,.005]]);
      gem(crown,lilac,0,.511,.363,.086);
      g.halo=moon(g.inner,0,1.174,-.612,1.13,gold);
      g.eclipse=Gp(g.halo);
      for(const s of sides)for(let i=0;i<3;i++)gem(g.eclipse,lilac,s*(.926-.103*i),.26+i*.249,0,.073);
    }else{
      const h=hood(g,cloth,ghost?silver:gold);
      if(singer){
        // Bell-shaped mitre and the inverted clapper on the breastplate.
        form(h,night,[[.497,.472,.441],[.651,.39,.38],[.887,.272,.265],[.949,.07,.085]],10);
        form(h,gold,[[.49,.476,.448],[.557,.459,.437]],10);
        moon(h,0,.976,.22,.225,gold);gem(h,mint,0,.604,.422,.091);
        g.clapper=Gp(torso,0,.25,.337);
        P(g.clapper,'cyl',[.019,.022,.254,6],gold,0,-.127);
        gem(g.clapper,gold,0,-.264,0,.101);
        g.halo=Gp(g.inner,0,1.138,-.51);
        P(g.halo,'torus',[.822,.034,6,32],gold);
        for(let i=0;i<3;i++){
          const pair=g['chime'+i]=Gp(g.halo);
          for(const s of sides){
            const bell=Gp(pair,s*(.83-.065*Math.abs(i-1)),.39-i*.38,.016);
            form(bell,gold,[[-.106,.118],[-.042,.082],[.055,.064],[.093,.021]],7);
            g['note'+i+(s>0?'L':'R')]=gem(bell,mint,0,-.115,0,.04);
          }
        }
      }else if(ghost){
        for(const s of sides){
          sweep(h,silver,[[s*.23,.499,.273,.08],[s*.456,.68,.082,.066],[s*.499,.9,-.154,.003]]);
          sweep(torso,cloth,[[s*.28,.359,-.112,.129],[s*.457,.129,-.334,.104],[s*.56,-.28,-.616,.075],[s*.4,-.75,-1.09,.004]]);
        }
        oval(head,night,0,.136,.309,.049,.098,.036);
      }else moon(h,0,.713,.354,.225,bone);
    }
    if(ghost||singer){
      for(const s of sides){
        const hand=slot(g,s>0?'offHand':'mainHand',s>0?g.handL:g.handR);
        if(ghost){
          for(let i=-1;i<=1;i++)sweep(hand,silver,[[i*.061,0,.055,.032],[i*.086,0,.166,.026],[i*.09,-.083,.263,.003]]);
        }else{
          P(hand,'torus',[.183,.022,5,16],gold,0,0,.176);
          gem(hand,mint,0,0,.179,.109);
        }
      }
    }else{
      const staff=weapon();
      form(staff,night,[[-.608,.013],[-.45,.049],[.729,.041],[.801,.063]],8);
      for(const y of [-.466,-.137,.137,.667,.747])P(staff,'cyl',[.061,.064,.049,8],gold,0,y);
      gem(staff,lilac,0,-.584,0,.055);
      if(queen){
        moon(staff,0,1.056,0,.315,gold);gem(staff,lilac,0,1.104,0,.143);
        P(staff,'torus',[.187,.02,5,18],silver,0,1.104,0,.38);
      }else{
        for(const s of sides)sweep(staff,bone,[[0,.745,0,.045],[s*.208,.888,0,.035],[s*.182,1.142,0,.028],[0,1.229,0,.019]]);
        form(staff,gold,[[1.145,.227],[1.241,.101],[1.29,.013]],6);
        g.lantern=Gp(staff,0,.983);gem(g.lantern,lilac,0,0,0,.145);
      }
    }
    return g;
  }

  // Keep the prop upright in chest space as the elbow bends.
  const angles=new T.Euler(),rotation=new T.Quaternion();
  function wrist(arm,fore,hand,pitch,yaw,roll){
    hand.quaternion.copy(arm.quaternion).multiply(fore.quaternion).invert();
    angles.set(pitch,yaw,roll,'YXZ');
    hand.quaternion.multiply(rotation.setFromEuler(angles));
  }
  return function makeModel(kind){
    const g=create(kind,host.quality),pose=g.adjustPose;
    if(kind==='priest'){
      g.root.traverse(o=>{if(o.isMesh&&o.material.isMeshToonMaterial&&o.parent!==g.head)o.material=linen;});
      g.adjustPose=(e,time)=>{
        pose(e,time);
        g.nimbus.position.y=.858+.023*Math.sin(time*2.4);
        const cast=e.atkT>0?Math.sin(pi*e.atkT/e.atkDur):0;
        g.armR.rotation.z-=.28;
        wrist(g.armR,g.foreR,g.handR,-1.42+.51*cast,-.32,0);
      };
      return g;
    }
    const initialSongs=host.game.ruins?.stats.songs??0;
    g.adjustPose=(e,time)=>{
      const beat=Math.sin(time*2.8+e.seed);
      if(kind==='pin'){
        g.core.position.y=1.32+.061*beat;g.core.rotation.y=time*.87;
        g.orbit.rotation.z=.48+.16*beat;return;
      }
      const wind=T.MathUtils.smoothstep(e.windK||0,0,1), song=e.boss&&host.game.ruins?.song;
      const raise=song?T.MathUtils.smoothstep(song.dur-song.left,0,.66):wind;
      const recoil=T.MathUtils.smoothstep(e.atkT,0,e.atkDur);
      // Orient before the bow constraint solves string contact in local space.
      if(kind==='archer')g.sockets.offHand.rotation.y=.69*(1-Math.max(wind,recoil));
      pose(e,time);
      if(kind==='shield'){
        const drop=T.MathUtils.smoothstep(e.open||0,0,.28);
        g.armL.rotation.x+=drop*.61;g.foreL.rotation.x+=drop*.42;
        wrist(g.armL,g.foreL,g.handL,-.06+.52*drop,.25+.65*drop,-.11-.44*drop);
      }else if(kind==='captain'){
        const linked=host.game.ruins?.drain;
        g.pinGem.scale.set(.74,1.42,.62).multiplyScalar(linked?1.6+.25*beat:.7);
        g.pinGem.material=linked?lilac:mint;
        g.armL.rotation.set(-.49-.94*wind,0,.47);g.foreL.rotation.x=-.74;
        wrist(g.armL,g.foreL,g.handL,0,-.21,.12);
      }else if(kind==='hunter'){
        g.body.position.y-=.074+.113*wind;g.torso.rotation.x+=.31+.43*wind;
        g.head.rotation.x-=.178;g.legL.rotation.x-=.51;g.legR.rotation.x-=.51;
        g.kneeL.rotation.x+=.92;g.kneeR.rotation.x+=.92;
        for(const s of sides){
          const arm=s>0?g.armL:g.armR,fore=s>0?g.foreL:g.foreR,hand=s>0?g.handL:g.handR;
          arm.rotation.set(-.71-.61*recoil,0,s*(.42+.57*wind));fore.rotation.x=-.61;
          wrist(arm,fore,hand,-.3-.3*wind,s*.25,0);
        }
      }else if(e.style==='cast'){
        g.body.position.y+=.34+.054*beat+.08*raise;
        g.sockets.skirt.rotation.x=.093+.065*beat+(e.moving?.26:0);
        if(g.lantern)g.lantern.position.y=.978+.043*beat;
        if(g.halo){
          g.halo.rotation.z=.086*beat;
          g.halo.scale.setScalar(song?1.2+.09*beat:1);
        }
        if(g.eclipse){
          const bloom=host.game.ruins?.flower;
          g.eclipse.visible=e.phase>=2;
          g.eclipse.scale.setScalar(bloom?1.22+.13*beat:e.phase===3?1.12:1);
          g.eclipse.rotation.z=bloom?(1-bloom.left/bloom.dur)*pi*2:0;
        }
        if(g.clapper){
          const saved=(host.game.ruins?.stats.songs??0)-initialSongs;
          g.clapper.rotation.z=pi*Math.max(0,1-saved/3)+beat*(song?.63:.11);
          // Each short chime lights one pair. Read the same note counter as the audio.
          for(let i=0;i<3;i++){
            const pair=g['chime'+i],lit=song&&i<song.notes;
            pair.scale.setScalar(lit?1.12:1);
            for(const side of ['L','R']){
              const chime=g['note'+i+side];
              chime.parent.rotation.z=lit?.34*Math.sin(time*10+i):0;
              chime.scale.setScalar(lit?2.6:1);
            }
          }
        }
        for(const s of sides){
          const arm=s>0?g.armL:g.armR,fore=s>0?g.foreL:g.foreR,hand=s>0?g.handL:g.handR;
          const staff=s<0&&(kind==='binder'||kind==='seraya');
          arm.rotation.set(-.53-.83*raise-.72*recoil,0,s*(staff?.65:.47+.55*raise));fore.rotation.x=-.75;
          wrist(arm,fore,hand,staff?-1.38+.29*recoil:0,0,staff?-.133:0);
        }
      }
      if(e.stagger>0){
        const down=T.MathUtils.smoothstep(e.stagger,0,.39);
        g.body.position.y-=.28*down;g.torso.rotation.x+=.44*down;g.head.rotation.x+=.3*down;
        g.legL.rotation.x-=1.16*down;g.kneeL.rotation.x+=1.42*down;g.kneeR.rotation.x+=1.56*down;
      }
    };
    return g;
  };
};
