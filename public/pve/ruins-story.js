'use strict';
// Each entry is a Chinese/English pair. Resolve it when shown so language changes
// work without reloading, and old saves always replay the current script.
(() => {
const story={
  // MP3s are cached as immutable. Bump the version when replacing a recording.
  voice:id=>'assets/voice/en/'+id+'.mp3?v=2',
  // Playback windows in seconds, including time for the reverb to decay.
  voiceSeconds:{gate:6,tower:6,stairs:4.8,towerClear:4.8,song:3.5,farewell:7,named:5.5,unnamed:5.5},
  lines:{
    intro:['眠月城陷落后，大祭司瑟芮娅截断报晓钟，唤醒了已战死的守军。修复月钟、击败大祭司，结束这场永恒的守夜。','After Moonfall fell, High Priestess Seraya silenced the Dawn Bell and raised the fallen garrison. Mend the bell and defeat her to end this endless watch.'],
    gate:['泠纱：看那守旗的亡魂。报晓钟不响，他绝不会松开旗绳，也因此无法进入轮回。','Lingsha: Look at the bannerman’s spirit. Until the Dawn Bell tolls, he will never release the rope or pass on.'],
    pin:['泠纱：紫晶魂钉！它在吸取我们的活力，快击碎它！','Lingsha: A violet soul pin! It’s draining our vitality—break it!'],
    broken:['紫晶魂钉已碎！活力汲取中断，骸骨不再复生。','Soul pins shattered! The vitality drain and revival stopped.'],
    court:['卫队长：报晓钟未鸣！列阵，谁也不许离岗！','Captain: The Dawn Bell has not tolled! Hold the line—none leave their post!'],
    rise:['卫队长：列阵！归队！','Captain: Rise! Fall in!'],
    courtClear:['卫队长：点名……已毕。谁来接替我们的守望？','Captain: Roll call… complete. Who will take our watch?'],
    hall:['泠纱：报晓钟的钟舌断了，我们四处找找。','Lingsha: The Dawn Bell’s clapper is broken. Let’s search the area.'],
    stalker:['红眼索命影锁定了你！','The red-eyed stalker has locked onto you!'],
    whole:['泠纱：钟舌归位了。但是好像哪里不对……','Lingsha: The clapper is whole. Wait—something feels wrong…'],
    lessonSong:['泠纱：快躲！这些月纹能挡住挽歌！','Lingsha: Take cover! These moon glyphs can shield us from the elegy!'],
    song:['泠纱：快进发亮的月纹！','Lingsha: Into a lit glyph!'],
    stones:['循着银枝，依次踏过弯月、半月与满月。','Follow the silver bough. Crescent, half moon, then full moon.'],
    iwen:['泠纱：伊温……城门下的守旗人，原来叫伊温。','Lingsha: Iwen… So that was the bannerman’s name at the gate.'],
    skip:['南面的无名碑林尚未解开。踏入钟楼后将无法折返。','The Nameless Grove to the south remains unsolved. Once inside the belfry, you cannot return.'],
    tower:['泠纱：咏者早已失声。看，是胸前的钟舌碎片在替他唱挽歌！','Lingsha: The cantor lost his voice long ago. Look—the clapper shard on his chest sings the elegy!'],
    towerClear:['泠纱：挽歌已止。去月井，敲响最后一声报晓钟。','Lingsha: The elegy is silent. Go to the moonwell and ring the final Dawn Bell.'],
    stairs:['泠纱：井水依然在倒流……老师还在试图挽留亡魂。','Lingsha: The well still flows skyward… My teacher is still trying to hold back the dead.'],
    well:['瑟芮娅：止步！只要最后一声钟不响，他们就不会离去！','Seraya: Halt! As long as the final bell stays silent, they will never leave!'],
    twins:['瑟芮娅：双钉升起！谁也休想从我手中夺走他们！','Seraya: Twin pins, rise! No one will take them from me!'],
    last:['泠纱：老师，听听他们！他们在等换岗的黎明！','Lingsha: Listen, teacher! They’re waiting for the dawn to relieve them!'],
    bloom:['葬花点名了你！跑出金线，黑水落地后立刻离开。','Bloom on you! Cross the gold ring, then leave the black water.'],
    allyBloom:['葬花点名{name}！避开紫圈，让出外圈通道。','Bloom on {name}! Avoid the violet circle and give them room.'],
    farewell:['瑟芮娅：我以为不敲响晨钟，王城就永远不会陷落……却忘了，你们早就该换岗了。','Seraya: I thought silencing the dawn would keep the city from falling… I forgot you were long past the end of your watch.'],
    unnamed:['泠纱：晨钟已响，守旗人。卸甲吧，天亮了。','Lingsha: The morning bell has tolled, bannerman. Lay down your arms—it’s dawn.'],
    named:['泠纱：晨钟已响。伊温，降下城旗吧。你的守望结束了。','Lingsha: The morning bell has tolled. Iwen, lower the banner—your watch is over.'],
    ending:['你们敲响最后一声报晓钟，白枝卫队终于安息。无名的守旗人降下城旗，把初晓披风交给了替他换岗的你。','You rang the final Dawn Bell, and the Whitebough Guard found rest. The nameless bannerman lowered the standard and left you his Dawn Cape as his relief.'],
    endingNamed:['你们敲响最后一声报晓钟，白枝卫队终于安息。听见泠纱念出碑上的名字，伊温回身行礼，降下城旗，把初晓披风留给了你。','You rang the final Dawn Bell, and the Whitebough Guard found rest. Hearing Lingsha speak the name from the stele, Iwen turned, saluted, and lowered the standard, leaving you his Dawn Cape.']
  },
  journal:{
    gate:{
      title:['眠月王城','Moonfall'],
      epithet:['眠月报晓钟','The Dawn Bell'],
      lore:['每天清晨，眠月王城的钟声都是白枝卫队解甲换岗的信号。王城陷落后，大祭司瑟芮娅截断报晓钟，唤醒了已战死的守军。她拒绝承认王城已陷落，执意让守军继续战斗，试图保住王城昔日的辉煌。','Each morning, Moonfall’s bell signaled the Whitebough Guard to stand down and change watch. When the city fell, High Priestess Seraya silenced the Dawn Bell and raised the fallen garrison. Refusing to accept the city’s fall, she forced them to keep fighting to preserve Moonfall’s former glory.'],
      clues:[
        [['破碎的钟舌','The Broken Clapper'],['清场后向守旗人接取任务。西庭、东庭和无声咏者各有一片钟舌残片。通过钟楼传送门回到城门，交还三片残片。','Talk to the bannerman after clearing the gate. Recover one fragment from each court and one from the Silent Cantor. Take the belfry portal back to him.']],
        [['最后一班岗','The Last Watch'],['接下守旗人的第二个请求，沿树心阶梯击败大祭司。穿过月井的传送门，回城门领取初晓披风。','Accept his second request, climb the Heartwood Steps and defeat the High Priestess. Return through the moonwell portal to claim the Dawn Cape.']],
        [['无名碑林','Nameless Grove'],['钟楼以南有一片碑林。','A grove of steles lies to the south of the belfry.']]
      ]
    },
    captain:{
      title:['枯枝卫队长','Withered Captain'],
      epithet:['白枝铁卫指挥官','Commander of the Whitebough Guard'],
      lore:['「死守城门，直至晨钟响起。」卫队长只记得这最后一道军令。每当有士兵倒下，他便举起残旗、释放魂钉，倒下的士兵又站回了队列。','“Hold the gate until the morning bell.” It is the last order the captain remembers. Whenever a soldier falls, he raises his torn standard and unleashes a soul pin, bringing the fallen back to the ranks.'],
      clues:[
        [['断旗横扫','Sweeping cleave'],['前排把首领正面转离队伍。横扫锁定后走出扇形。','Face the captain away from the party. Step out of the fan once his swing locks.']],
        [['紫晶魂钉','Crystal soul pin'],['沿紫线击碎悬浮水晶。拖延会持续汲取全队活力，连线的骸骨也会复生。破钉后趁队长跪地集火。','Trace the violet tether to the floating crystal. Leaving it up drains the party’s vitality and revives linked bones. Break it and focus fire while the captain kneels.']]
      ]
    },
    singer:{
      title:['无声咏者','Silent Cantor'],
      epithet:['无声钟楼司礼','Officiant of the Silent Belfry'],
      lore:['城破那夜，咏者想在火海中唱完安魂颂，烈焰却夺去了他的声音。如今，报晓钟的钟舌残片替代了他的喉咙，将送别亡魂的安魂颂唱成了夺命的挽歌。','On the night the city fell, the cantor tried to finish his hymn for the fallen amid the flames, but the fire stole his voice. Now a shard of the Dawn Bell’s clapper speaks in his stead, twisting the hymn of rest into a deadly elegy.'],
      clues:[
        [['声浪','Sound wave'],['咏者举手后声浪方向固定，横移离开直线。','When he raises his hands, the wave locks its course. Sidestep the line.']],
        [['挽歌','Elegy'],['三短一长。长钟起音时站在亮月纹内，可以共用。月钟反震会让咏者失衡。','Three short chimes, then a toll. Be in a lit glyph as the toll begins. Allies can share it. The resonance staggers the cantor.']]
      ]
    },
    seraya:{
      title:['大祭司瑟芮娅','High Priestess Seraya'],
      epithet:['月井执夜者','Keeper of the Stilled Night'],
      lore:['清晨，瑟芮娅本应在井边轻声念出亡者的名字，送他们安眠。但王城陷落后，她拒绝承认败局，把黎明挡在了城外，强令守军继续战斗——试图保住王城的辉煌，却也把他们永远留在了战死的那一刻。','Each morning, Seraya was meant to whisper the names of the fallen beside the well and lay them to rest. When Moonfall fell, she refused to accept defeat, shutting dawn outside the gates and forcing the garrison to fight on—trying to preserve the city’s glory, yet trapping them forever in the moment they died.'],
      clues:[
        [['双钉护持','Twin pins'],['紫线为祭司分担伤害。逐个击碎水晶，中断活力汲取。','Violet tethers shield Seraya. Break both crystals to stop the vitality drain.']],
        [['葬花与黑水','Bloom and black water'],['倒流的井水凝成葬花。被点名者跑到金线外的排水槽，等黑水落地再离开。落在内圈会伤及全队。','The reversed well feeds the bloom. Take the mark beyond the gold ring to the drain. Leave once the pool forms. An inner burst hurts everyone.']],
        [['终钟','Final toll'],['进入发亮的月纹躲过挽歌。破钉后，把握月钟反震的时机。','Shelter in lit glyphs. Break the pins and attack during resonance.']]
      ]
    }
  }
};

// Both the solo client and authoritative party simulation use these coordinates and hit shapes.
  const {journal}=story;
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z), angle=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  const offset=(q,a,d)=>({x:q.x+Math.sin(a)*d,z:q.z+Math.cos(a)*d});
  const tiers=[
    {title:['普通','Normal'],hp:1,damage:1},
    {title:['英雄','Heroic'],hp:1.35,damage:1.25},
    {title:['史诗','Epic'],hp:1.75,damage:1.55},
    {title:['传说','Legendary'],hp:2.25,damage:1.85}
  ];
  const rooms={gate:['落叶城门','Fallen Gate'],court:['白枝庭院','Whitebough Court'],hall:['沉星回廊','Starfall Hall'],
    west:['西庭','West Court'],east:['东庭','East Court'],grove:['无名碑林','Nameless Grove'],tower:['无声钟楼','Silent Belfry'],
    stairs:['树心阶梯','Heartwood Steps'],well:['倒悬月井','Inverted Moonwell']};
  const next={gate:'court',court:'hall',east:'hall',west:'hall',tower:'stairs',stairs:'well'};
  // Fixed world positions. Rotate the scenery into each encounter's local
  // coordinates so combat, spawn points and the gold entry line stay aligned.
  const platforms={
    gate:{x:-58,z:58,y:0},court:{x:-29,z:29,y:1,from:'gate',radius:13},
    hall:{x:0,z:0,y:2,from:'court'},west:{x:-41,z:0,y:3,from:'hall'},
    east:{x:41,z:0,y:3,from:'hall'},grove:{x:0,z:41,y:1,from:'hall'},
    tower:{x:0,z:-41,y:4,from:'hall'},stairs:{x:0,z:-82,y:5,from:'tower'},
    well:{x:0,z:-123,y:9,from:'stairs',radius:15}
  };
  function layout(room){
    const center=platforms[room];
    const yaw=room==='hall'?0:room==='gate'?angle(platforms.court,center):angle(center,platforms[center.from]);
    const sites={};
    for(const [id,o] of Object.entries(platforms)){
      const a=angle(center,o)-yaw,d=dist(center,o);
      sites[id]={id,a,d,x:d*Math.sin(a),z:d*Math.cos(a),y:o.y-center.y,radius:o.radius||14,from:o.from,
        linked:o.from===room||center.from===id};
    }
    return {yaw,sites,links:Object.values(sites).filter(o=>o.linked)};
  }
  const roster={
    guard:['骷髅卫兵','Bone guard','skeleton',430,3.25,10],archer:['骷髅弓手','Bone archer','skeleton',345,3,10],
    shield:['骷髅盾卫','Bone bulwark','skeleton',580,2.75,16],binder:['亡灵缚魂师','Soul binder','cultist',710,3,8],
    ghost:['哀鸣幽魂','Wailing shade','cultist',520,3.6,11],hunter:['亡灵逐月者','Moon hunter','skeleton',950,4,17],
    stalker:['索命影','Deathstalker','skeleton',185,4.85,12],
    pin:['紫晶魂钉','Crystal soul pin','skeleton',405,0,0],captain:[...journal.captain.title,'skeleton',8200,3.45,15],
    singer:[...journal.singer.title,'cultist',10500,2.35,19],seraya:[...journal.seraya.title,'cultist',14400,2.65,17]
  };
  // A dodge and a hit use the same locked shape. Only the dodge adds clearance.
  function threatened(e,n,pad=0,w=e.warn){
    if(!w||w.kind==='heal')return false;
    if(w.kind==='echo')return dist(n,w)<=2.6+pad;
    const d=dist(e,n),a=angle(e,n);
    if(w.kind==='slash')return d<=w.len+pad&&Math.cos(a-w.a)>=Math.cos(w.half+pad/Math.max(1,d));
    return w.angles.some(b=>{
      const along=d*Math.cos(a-b);
      return along>=-pad&&along<=w.len+pad&&Math.abs(d*Math.sin(a-b))<=w.width+pad;
    });
  }
  function exits(r){
    const d=r.done,R=r.radius-2;const out=[];
    const door=to=>out.push({to,...offset({x:0,z:0},r.layout.sites[to].a,R)});
    if(r.room==='gate'&&d.gate){
      if(r.quest==='offer'||r.quest==='restored'||d.well||r.quest==='clapper'&&d.tower)
        out.push({to:'keeper',x:3.2,z:-R});
      else if(r.quest==='priest')out.push({to:'stairs',x:0,z:-R});
      else door('court');
    }else if((r.room==='well'&&d.well)||(r.room==='tower'&&d.tower)){
      out.push({to:'gate',x:0,z:-R+2});
    }else if(r.room==='hall'){
      if(!d.west)door('west');
      if(!d.east)door('east');
      if(!d.grove)door('grove');
      if(d.west&&d.east){out.push({to:'lesson',x:0,z:-3});if(d.lesson)door('tower');}
    }else if(r.room==='grove')door('hall');
    else if(d[r.room]&&next[r.room])door(next[r.room]);
    return out;
  }
  function encounters(room,spawn){
    switch(room){
      case 'gate':for(const x of [-3,0,3])spawn('guard',x,-2);break;
      case 'court':spawn('captain',0,-4);for(const x of [-3,3])spawn('guard',x,-2);break;
      case 'west':for(const x of [-2,2])spawn('shield',x,-1);spawn('binder',0,-7);break;
      case 'east':for(const x of [-4,4]){spawn('archer',x,-5);spawn('ghost',x,-1);}break;
      case 'tower':spawn('singer',0,-2);break;
      case 'stairs':spawn('hunter',-4,-5);break;
      case 'well':spawn('seraya',0,-2);break;
    }
  }

  function columns(room,radius){
    return ['gate','west','east','court','stairs'].includes(room)
      ? [-1,1].map(s=>({x:s*radius*.52,z:room==='court'?3:1.5,r:.88})) : [];
  }
  story.world={tiers,rooms,layout,roster,exits,encounters,threatened,columns,dist,angle,offset};
  if(typeof window!=='undefined')window.MoonStory=story;
  else module.exports=story;
})();
