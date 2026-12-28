'use strict';
// Alternate Ember set for the player's knight. Keep the same pivot locations and
// socket names so any one piece can be replaced by a collected appearance.
window.buildKnightSample = function({humanoid,slot,form,hairstyle,sweep,P,panel}) {
  const steel=0x879ebd,ice=0xc8d8e5,light=0xe4eff8,blue=0x476386,ink=0x25344b,
    leather=0x6e4033,gold=0xf1aa45,sun=0xffdb81,red=0xcd353e,wine=0x84243b;
  const g=humanoid({skin:0xffbd89,top:ink,bottom:0x344363,boot:0x506481,shin:steel,
    cuff:steel,glove:0x384559,trim:gold,head:1.085,brow:0x482820,smile:.014});
  hairstyle(g,0x492b29,0x6b3629,0x86432a);

  function star(parent,y,z,r,back=false){
    const points=[];
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,d=r*(i%2?.37:1);
      points.push([Math.sin(a)*d*.83,y+Math.cos(a)*d,z]);
    }
    panel(parent,points,[0,y,z+(back?-.038:.068)],[sun,gold,0xcd7832,0xffcf65],back);
  }

  const helm=slot(g,'headwear',g.head);
  form(helm,steel,[[.39,.403,.397],[.51,.386,.385],[.65,.27,.277],[.725,.107,.13]],12);
  form(helm,blue,[[.119,.301,.152,-.222],[.292,.39,.23,-.188],[.398,.386,.233,-.18]],12);
  form(helm,ice,[[.375,.398,.265,-.161],[.417,.399,.268,-.155]],12);
  // A peaked brow with three recessed vents on either side of the ridge.
  for(const side of [-1,1]){
    const point=(a,t,off=0)=>[side*(.422+off)*Math.sin(a),.412-.065*a+t*(.278-.1*a),(.446+off)*Math.cos(a)];
    function strip(a,b,bottom,top,depth,color){
      const p=(x,y)=>point(x,y,depth);
      panel(helm,[p(a,bottom),p(a,top),p(b,top),p(b,bottom)],p((a+b)/2,(top+bottom)/2),color);
    }
    for(let i=0;i<4;i++){
      const a=i*.34,b=a+.34;
      strip(a,b,-.12,0,0,ink);
      strip(a,b,0,.095,.006,light);
      strip(a,b,.095,.91,0,i%2?steel:0xa8bed2);
      strip(a,b,.91,1,.004,ice);
      if(i<3){
        strip(a+.073,b-.073,.19,.84,.01,light);
        strip(a+.08,b-.08,.23,.82,.014,ink);
      }
    }

    const x=side*.344;
    form(helm,blue,[[.065,.052,.115,.104,x],[.24,.074,.228,.063,x],[.408,.058,.19,.048,x]],8);
    sweep(helm,ice,[[side*.365,.374,.218,.045],[side*.34,.22,.267,.047],
      [side*.288,.158,.245,.057],[side*.268,.045,.217,.044]],5);
    strip(1.36,1.53,-.12,.92,-.012,blue);
    P(helm,'cyl',[.084,.084,.068,8],ink,side*.404,.335,.028,0,0,Math.PI/2);
    P(helm,'cyl',[.059,.059,.078,8],ice,side*.411,.335,.028,0,0,Math.PI/2);
  }
  sweep(helm,ice,[[0,.405,.45,.014],[0,.697,.445,.019],[0,.734,.085,.014]],5);
  form(helm,blue,[[.692,.104,.117],[.793,.082,.097]],8);
  form(helm,ice,[[.749,.096,.11],[.795,.09,.098]],8);
  // The plume turns slightly to one side to read from behind as well as in profile.
  sweep(helm,red,[[0,.782,0,.068,.064],[.015,.882,-.032,.128,.109],[.046,.913,-.171,.136,.102],
    [.09,.867,-.29,.105,.095],[.139,.735,-.44,.067,.06],[.18,.753,-.57,.004]],7);
  sweep(helm,0xf05444,[[-.022,.808,.06,.037],[.001,.96,-.018,.066],
    [.03,1.008,-.149,.058],[.075,.93,-.30,.008]],5);
  sweep(helm,wine,[[.024,.822,-.119,.065],[.038,.795,-.264,.087],[.064,.698,-.396,.044],[.084,.661,-.476,.003]],5);

  const chest=slot(g,'chest',g.torso);
  form(chest,blue,[[.102,.286,.215],[.263,.36,.248],[.39,.32,.211]],8);
  panel(chest,[[-.31,.315,.154],[-.16,.416,.19],[.16,.416,.19],[.31,.315,.154],
    [.255,.146,.169],[0,.108,.228],[-.255,.146,.169]],[0,.248,.301],[steel,ice,0xaebfd5,steel,blue,0x58769a,0x768caa]);
  const neck=slot(g,'mantle',g.torso);
  form(neck,wine,[[.353,.29,.246],[.467,.285,.235],[.52,.188,.193]],9);
  for(const s of [-1,1]){
    sweep(neck,red,[[0,.339,.28,.04],[s*.136,.39,.232,.058],[s*.277,.453,.108,.069],[s*.22,.471,-.131,.073]],6);
    const pad=slot(g,s>0?'shoulderL':'shoulderR',s>0?g.armL:g.armR);
    form(pad,blue,[[-.151,.146,.159],[-.027,.18,.193],[.075,.143,.152]],8);
    form(pad,gold,[[-.098,.191,.208],[-.054,.202,.213]],8);
    form(pad,steel,[[-.055,.202,.214],[.062,.175,.197],[.129,.106,.133]],8);
    form(pad,ice,[[.089,.15,.169],[.154,.056,.078]],8);
    P(neck,'oct',[.056],gold,s*.243,.384,.21).scale.set(.91,1.08,.65);
    const leg=g.sockets[s>0?'bootL':'bootR'].children[0];
    P(leg,'oct',[.115],ice,0,-.03,.117).scale.set(.84,.96,.45);
    form(leg,steel,[[-.208,.126,.176,.069],[-.115,.115,.147,.047]],8);
    const lap=g.sockets[s>0?'thighL':'thighR'].children[0];
    form(lap,gold,[[-.122,.148,.157,.028],[-.092,.153,.16,.025]],8);
    form(lap,steel,[[-.094,.152,.159,.027],[.029,.145,.15,.025]],8);
  }
  const belt=g.sockets.belt.children[0];
  form(belt,leather,[[.008,.293,.225],[.119,.3,.233]],10);
  P(belt,'box',[.163,.11,.04],gold,0,.068,.24);
  P(belt,'box',[.107,.062,.02],leather,0,.068,.266);
  P(belt,'box',[.07,.016,.018],sun,-.027,.068,.282);
  for(const [w,y,z,c] of [[.096,-.167,.195,gold],[.074,-.134,.218,blue]]){
    panel(belt,[[-w,.02,z],[w,.02,z],[w,y+.047,z],[0,y,z],[-w,y+.047,z]],[0,-.05,z+.018],c);
  }
  const cape=slot(g,'cape',g.torso,0,.4,-.26);
  form(cape,wine,[[-.71,.381,.05,-.18],[-.53,.41,.068,-.146],[-.06,.354,.081,-.07],[.064,.24,.061]],10);
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=i*.13*s;
      const fold=[[x*.65,.012,-.126],[(x+s*.13)*.65,.012,-.126],
        [(x+s*.13)*1.12,-.755+(i+1)*.01,-.243],[x*1.12,-.755+i*.01,-.243]];
      panel(cape,fold,[(x+s*.065)*.881,-.402,-.199],wine);
      panel(cape,fold,
        [(x+s*.065)*.881,-.402,-.264],[red,0x9e2638,0xb82236,0xe33f43],true);
    }
    sweep(cape,gold,[[s*.327,-.331,-.207,.012],[s*.392,-.667,-.246,.014],[s*.168,-.716,-.254,.014],[0,-.71,-.255,.012]],5);
  }
  star(cape,-.376,-.274,.155,true);

  const shield=slot(g,'offHand',g.handL);
  g.guard=true;
  P(shield,'cyl',[.031,.031,.27,7],leather);
  for(const s of [-1,1])P(shield,'box',[.058,.048,.138],blue,0,s*.114,.063);
  const outline=[[0,.397],[.307,.272],[.295,-.042],[.225,-.226],[0,-.43],[-.225,-.226],[-.295,-.042],[-.307,.272]];
  function layer(k,z,h,c,back=false){
    panel(shield,outline.map(([x,y])=>[x*k,y*k,z]),[0,0,h],c,back);
  }
  layer(1,.125,.086,0x85512d,true);
  layer(1,.125,.229,[sun,gold,0xc27e35,gold]);
  layer(.83,.157,.24,[0x4179b2,0x24457b,0x213c70,0x294f86,0x34639a,0x345e97,0x4d80b1,0x6398c6]);
  star(shield,.004,.241,.246);
  const sword=slot(g,'mainHand',g.handR);
  sword.rotation.set(Math.PI/2,Math.PI/2,0);
  form(sword,leather,[[-.173,.037],[.175,.037]],8);
  P(sword,'oct',[.074],gold,0,-.175);
  form(sword,light,[[.151,.074,.025],[.262,.103,.041],[1.01,.057,.028],[1.208,.002,.002]],4);
  form(sword,steel,[[.218,.054,.044],[.349,.056,.051],[1.011,.014,.037],[1.119,.001,.016]],4);
  for(const s of [-1,1])sweep(sword,gold,[[0,.178,0,.055],[s*.135,.148,0,.048],[s*.21,.214,0,.024]],6);
  P(sword,'oct',[.075],sun,0,.182,0);
  g.root.userData.appearance='starshield';
  return g;
};
