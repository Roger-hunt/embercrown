'use strict';
// Local +Z faces the player. Only the archer owns a bow and its draw constraints.
window.MoonModels=function(host){
  const {T,P,Gp,bake,toon,M}=host;
  const refined=host.refined ?? window.emberRefined;
  const pi=Math.PI, sides=[-1,1], bone=0xffedca, night=0x19162e, steel=0x455077,
    gold=0xffbf59, silver=0xd2edff, plum=0x692b63, jade=0x117878, wine=0xae2849;
  const mint=new T.MeshBasicMaterial({color:0x63ffed}), lilac=new T.MeshBasicMaterial({color:0xf59aff});
  const crimson=new T.MeshBasicMaterial({color:0xff304d});
  // Guards have fixed armor. Batch its toon surfaces into the moving joint
  // once per template. Weapons, cloaks, glow materials and joints stay separate.
  const fixed=new WeakSet();
  const create=HeroGear.factory({P,Gp,refined,bake:group=>bake(group,{fixed}),toon,M,buildVariant});

  const elfSkin=0xc1a5e9;
  function buildVariant(kind,parts){
    const {humanoid,slot,form,sweep,oval,cape,mantle,hood,quiver,robe,panel,pleats,pauldron}=parts;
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
    // Seraya and her apprentice share the same ears, earrings and hairline.
    function moonElf(g){
      const hair=slot(g,'hair',g.head);
      form(hair,silver,[[.373,.369,.347],[.544,.364,.327],[.703,.167,.194],[.716,.054,.056]],12);
      for(const s of sides){
        sweep(g.head,0xcca3d6,[[s*.28,.234,.021,.112],[s*.453,.293,.012,.077],[s*.647,.472,-.071,.003]]);
        gem(g.head,gold,s*.406,.168,.064,.061);
      }
      return hair;
    }
    if(kind==='priest'){
      const pearl=0xe9eff8,shadow=0x939dd6;
      const healer=humanoid({skin:elfSkin,top:jade,bottom:pearl,boot:steel,cuff:jade,glove:pearl,
        eye:night,brow:plum,trim:gold,bulk:.94});
      healer.sockets.belt.clear();robe(healer,pearl,gold,true);mantle(healer,jade,gold,.423);
      const hair=moonElf(healer),band=slot(healer,'headwear',healer.head);
      const train=slot(healer,'cape',healer.torso,0,.42,-.24);
      if(refined){
        pleats(train,.447,.669,[0x08494d,0x108880,0x165254,0x19786e],gold);
        const gown=healer.sockets.skirt.children[0];
        form(gown,pearl,[[-.479,.487,.391],[-.342,.441,.355],[.017,.264,.19]],10);
        for(const s of sides){
          const cuff=healer.sockets[s>0?'bracerL':'bracerR'].children[0];
          form(cuff,jade,[[-.19,.168],[-.121,.142],[.009,.105]],8);
          form(cuff,gold,[[-.194,.17],[-.157,.166]],8);
          panel(healer.sockets.mantle.children[0],[[0,.341,.335],[s*.192,.483,.267],[s*.412,.374,.134],[s*.193,.223,.248]],
            [s*.167,.355,.339],[0x4db9a8,jade,0xe8eadc,0x49b299]);
          // Layered silver locks frame the exposed ears on both sides.
          for(let i=0;i<2;i++){
            const x=s*(.086+i*.133),z=-.438+i*.026;
            panel(hair,[[x*.52,.626,-.213],[x+s*.103,.432,-.327],[x+s*.143,-.135,z+.064],
              [x+s*.056,-.277+i*.068,z],[x-s*.097,-.133,z],[x-s*.081,.394,-.332]],
              [x,.138,z-.057],[0x9aaad2,0xb5c8ef,0x8f9bcb,0xabbbe0,silver,0xa3b9e7],true);
          }
        }
        form(band,gold,[[.39,.384,.361],[.434,.383,.364]],12);
        gem(band,gold,0,.41,-.359,.066);gem(band,0x4ae3d4,0,.41,-.391,.043);
      }else form(train,jade,[[-.827,.46,.09,-.167],[-.4,.406,.083,-.106],[.05,.283,.061]],12);
      form(hair,shadow,[[-.29,.321,.098,-.31],[.17,.363,.142,-.24],[.5,.342,.144,-.189]],12);
      for(const s of sides){
        sweep(hair,silver,[[s*.073,.642,.212,.09],[s*.213,.581,.263,.092],[s*.341,.39,.106,.04]]);
        sweep(hair,shadow,[[s*.292,.48,.172,.068],[s*.314,.268,.181,.064],[s*.282,.049,.152,.031]]);
        sweep(hair,silver,[[s*.305,.471,.085,.078],[s*.353,.183,.104,.082],[s*.394,-.112,.012,.093],[s*.457,-.342,-.148,.004]]);
        sweep(hair,silver,[[s*.114,.571,-.182,.137],[s*.177,.18,-.312,.122],[s*.214,-.261,-.38,.104],[s*.124,-.404,-.378,.006]]);
        sweep(band,gold,[[0,.439,.352,.03],[s*.171,.462,.32,.026],[s*.31,.491,.209,.022]]);
        sweep(healer.torso,jade,[[s*.191,.444,.262,.071],[s*.125,.248,.241,.062],[s*.13,.01,.211,.056]]);
        if(!refined)sweep(train,gold,[[s*.233,0,-.057,.03],[s*.376,-.431,-.19,.03],[s*.43,-.806,-.227,.01]]);
      }
      gem(band,gold,0,.461,.367,.09);gem(band,mint,0,.461,.392,.065);
      const staff=slot(healer,'mainHand',healer.handR);staff.rotation.x=pi/2;
      form(staff,jade,[[-.602,.012],[-.491,.038],[.708,.034],[.781,.064]],9);
      for(const y of [-.51,-.133,.133,.709])P(staff,'cyl',[.055,.056,.046,8],gold,0,y);
      moon(staff,0,.968,0,refined?.281:.249,gold);
      if(refined){
        form(staff,gold,[[.644,.05],[.751,.091],[.808,.061]],7);
        for(const s of sides)sweep(staff,0xb57b2d,[[0,.736,0,.038],[s*.113,.815,0,.042],[s*.187,.91,0,.015]]);
      }
      gem(staff,mint,0,.995,0,.104);
      return healer;
    }
    if(kind==='pin'){
      const root=Gp(),core=Gp(root,0,1.32),orbit=Gp(core);
      form(root,night,[[0,.72],[.18,.72],[.26,.58],[.38,.52],[.47,.33]],8);
      for(const y of [.17,.36])P(root,'cyl',[.75-y*.53,.79-y*.53,.052,8],gold,0,y);
      for(let i=0;i<4;i++){
        const fin=Gp(root);fixed.add(fin);fin.rotation.y=i*pi/2+pi/4;
        sweep(fin,steel,[[.34,.22,0,.16],[.57,.61,0,.14],[.62,refined?.734:1.13,0,.082],[.51,refined?.936:1.63,0,.004]]);
        gem(fin,lilac,.6,refined?.642:.85,.099,.067);
      }
      if(refined){
        form(core,0x6937ae,[[-.973,.017],[-.183,.497],[.189,.443],[.967,.009]],6);
        for(const s of sides){
          panel(core,[[0,.968,.003],[s*.365,.139,.234],[s*.417,-.184,.23],[0,-.968,.008]],
            [0,-.017,.504],[0xd485fa,0x9955ed,0x5d2ba8,0xc679f9]);
        }
      }else gem(core,0x9855f6,0,0,0,.51).scale.y=1.85;
      for(const s of sides)gem(core,lilac,0,.04,s*.265,.24);
      P(orbit,'torus',[.63,.043,5,20],gold,0,0,0,pi/2);
      for(const s of sides)gem(orbit,lilac,s*.64,0,0,.086);
      return {root,core,orbit};
    }
    const mage=ghost||singer||queen||binder;
    const g=humanoid({skin:queen?elfSkin:mage?night:bone,top:mage?cloth:night,bottom:night,
      boot:night,sleeve:mage?cloth:bone,cuff:mage?cloth:steel,socket:night,eye:light,brow:night,sentry:!mage,trim:gold,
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
        if(refined){
          pauldron(pad,s,.223,[steel,0x6876a0,night,steel,0x737fa0,steel],gold);
          panel(chest,[[0,.334,.269],[s*.306,.372,.141],[s*.239,.141,.159],[0,.082,.245]],
            [s*.117,.236,.282],[silver,0x6f84a4,steel,0x8794b5]);
        }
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
        if(captain){
          antlers(h,1.1);
          if(refined)for(const s of sides){
            sweep(h,gold,[[0,.421,.399,.037],[s*.192,.488,.347,.039],[s*.33,.595,.202,.004]]);
            sweep(h,wine,[[s*.069,.443,.39,.026],[s*.184,.484,.35,.019],[s*.275,.548,.281,.002]]);
          }
        }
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
      if(refined&&(archer||hunter||kind==='stalker')){
        const edge=archer?gold:hunter?silver:wine;
        for(const s of sides){
          panel(g.sockets.mantle.children[0],[[0,.341,.283],[s*.332,.444,.161],[s*.417,.284,.134],[s*.195,.178,.236]],
            [s*.213,.32,.282],[edge,cloth,night,cloth]);
          panel(g.sockets[s>0?'bracerL':'bracerR'].children[0],
            [[0,.04,.097],[.112,-.051,.074],[0,-.189,.109],[-.112,-.051,.074]],
            [0,-.094,.146],[steel,edge,night,steel]);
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
      if(refined && (queen||singer) && (i===0||i===2||i===7)){
        sweep(panel,gold,[[0,-.1,.257,.018],[0,-.311,.388,.027],[.034,-.606,.46,.004]],4);
        gem(panel,queen?0xc17ef5:0x59dfce,0,-.425,.441,.059);
      }
      sweep(panel,i%2?cloth:ghost?0x78d2df:steel,[[0,0,.187,.083,.028],[0,-.29,.332,.138,.046],[0,-.48,.396,.113,.042],[.047,-.66-(i%3)*.055,.46,.002]]);
    }
    if(refined&&(ghost||binder)){
      for(const s of sides)panel(g.sockets.mantle.children[0],
        [[0,.312,.328],[s*.276,.549,.139],[s*.528,.358,.123],[s*.397,.145,.201],[s*.189,.302,.278]],
        [s*.294,.362,.287],ghost?[silver,steel,0x78d2df,night,cloth]:[gold,plum,0x9971c6,night,cloth]);
    }
    if(queen){
      const hair=moonElf(g),crown=slot(g,'headwear',head);
      for(const s of sides){
        for(let i=0;i<3;i++){
          const x=s*(.325-.094*i);
          sweep(hair,i%2?0x939dd6:silver,[[x,.451,.097-.163*i,.1],[x*1.12,.186,.088-i*.218,.096],[x*1.29,-.144,-.06-i*.182,.087],[x*1.58,-.48-i*.18,-.326-i*.164,.005]]);
          sweep(crown,gold,[[s*.055,.424,.352,.037],[s*(.115+i*.077),.582,.313-i*.066,.059],[s*(.186+i*.146),.992-i*.107,.067-i*.085,.004]]);
        }
        sweep(hair,silver,[[0,.632,.251,.043],[s*.137,.546,.31,.087],[s*.3,.298,.204,.012]]);
        sweep(head,gold,[[s*.097,.194,.324,.006],[s*.138,.149,.302,.014],[s*.183,.201,.298,.003]]);
      }
      sweep(head,plum,[[-.062,.095,.305,.005],[0,.112,.318,.013],[.062,.095,.305,.005]]);
      if(refined){
        gem(crown,gold,0,.548,.35,.135);
        for(const s of sides){
          sweep(crown,gold,[[0,.62,.362,.027],[s*.091,.763,.267,.033],[0,.934,.154,.01]]);
          gem(crown,0x8c3cb7,s*.149,.622,.308,.048);
        }
      }
      if(refined){
        for(const s of sides){
          panel(crown,[[0,.417,.377],[s*.246,.493,.281],[s*.351,.937,.133],[s*.123,.675,.297]],
            [s*.161,.579,.36],[0xc9802f,0xf5be58,0xffed99,0xd99232]);
          panel(hair,[[s*.203,.584,.231],[s*.318,.309,.208],[s*.553,-.416,-.08],[s*.308,-.29,-.14]],
            [s*.365,.076,.113],[0xd6dcff,0x867abb,0xa095de,silver]);
        }
        panel(crown,[[0,.439,.38],[.091,.647,.342],[0,1.086,.084],[-.091,.647,.342]],
          [0,.715,.344],[gold,0xffef9c,0xffbf39,0xcd802a]);
      }
      gem(crown,lilac,0,.511,refined?.393:.363,.086);
      if(refined){
        for(const s of sides){
          sweep(torso,gold,[[0,.171,.257,.018],[s*.203,.307,.268,.031],[s*.356,.426,.159,.007]]);
          sweep(torso,0x9453ad,[[s*.195,.341,.191,.057],[s*.392,.436,.04,.098],[s*.563,.62,-.168,.004]]);
        }
        gem(torso,gold,0,.227,.256,.106);gem(torso,0xbd68ef,0,.232,.304,.078);
      }
      g.halo=moon(g.inner,0,1.174,-.612,1.13,gold);
      if(refined){
        for(const s of sides){
          panel(g.halo,[[s*.352,-.541,.04],[s*.627,-.381,.04],[s*.71,.195,.055],[s*.397,.872,0],
            [s*.887,.363,.019],[s*.978,-.136,.02],[s*.652,-.661,.024]],
            [s*.765,-.093,.154],[0xf7c260,0xffe6a2,0xffdc6f,gold,0xca8033,0xffcd52,0xce8339]);
        }
      }
      g.eclipse=Gp(g.halo);
      for(const s of sides)for(let i=0;i<3;i++)gem(g.eclipse,lilac,s*(.926-.103*i),.26+i*.249,0,.073);
    }else{
      const h=hood(g,cloth,ghost?silver:gold);
      if(singer){
        if(refined)for(const s of sides){
          panel(h,[[0,.486,.436],[s*.31,.554,.33],[s*.161,.87,.255],[0,.961,.101]],
            [s*.083,.676,.381],[jade,0x28716e,0x4bc8ab,0x193f51]);
          panel(torso,[[0,.328,.298],[s*.258,.425,.186],[s*.486,.219,.059],[s*.188,.129,.229]],
            [s*.193,.287,.295],[gold,jade,0x285065,0x3c9587]);
        }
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
        if(refined)form(staff,gold,[[-.491,.041],[.588,.053],[.824,.091]],7);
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
      g.adjustPose=(e,time)=>{
        pose(e,time);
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
