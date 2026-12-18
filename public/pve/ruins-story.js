'use strict';
// Each entry is a Chinese/English pair. Resolve it when shown so language changes
// work without reloading, and old saves always replay the current script.
window.MoonStory={
  lines:{
    intro:['大祭司瑟芮娅截断了报晓钟，守军夜夜战死，又被唤回城门。修复月钟，结束这场守夜。','High Priestess Seraya silenced the Dawn Bell. Each night the fallen rise to defend the gate again. Mend the bell and end their watch.'],
    gate:['泠纱  ·  看那守旗人。报晓钟不响，他就不肯松开旗绳。','Lingsha  ·  See the keeper? Until the Dawn Bell rings, he won’t let go of the rope.'],
    pin:['泠纱  ·  集火紫晶魂钉！它在吸我们的血，唤醒骸骨！','Lingsha  ·  Break the violet soul pin! It drains us to raise the fallen!'],
    broken:['紫晶魂钉已碎！吸魂中断，骸骨不再复生。','Soul pins shattered! Drain and revival stopped.'],
    court:['卫队长  ·  报晓钟未鸣！列阵，谁也不许离岗！','Captain  ·  The Dawn Bell has yet to toll! Hold the line!'],
    rise:['卫队长  ·  列阵！归队！','Captain  ·  Rise! Fall in!'],
    courtClear:['卫队长  ·  点名……已毕。谁来接替我们的守望？','Captain  ·  Roll call… complete. Who will take our watch?'],
    hall:['泠纱  ·  报晓钟的钟舌断了，东西两庭各有一半。','Lingsha  ·  The clapper broke in two. One half lies in each court.'],
    stalker:['红眼索命影锁定了你！嘲讽无效，亲手击杀。','The red-eyed stalker is after you! Taunts fail. Kill it yourself.'],
    half:['已寻回半截钟舌 · 前往另一座庭院','Half the clapper recovered · Search the other court'],
    whole:['泠纱  ·  钟舌归位了。来试钟，亮起的月纹能挡住挽歌。','Lingsha  ·  The clapper is whole. Test the bell. Lit glyphs shield us from the elegy.'],
    song:['泠纱  ·  快进发亮的月纹！三声短音后，长钟就响了！','Lingsha  ·  Enter a lit glyph! Three short chimes, then the long toll!'],
    stones:['循着银枝，依次踏过弯月、半月与满月。','Follow the silver bough. Crescent, half moon, then full moon.'],
    iwen:['泠纱  ·  伊温……城门下的守旗人，原来叫伊温。','Lingsha  ·  Iwen… That was the name of the keeper at the gate.'],
    skip:['南面的无名碑林尚未解开。踏入钟楼后将无法折返。','The Nameless Grove to the south remains unsolved. Once inside the belfry, you cannot return.'],
    tower:['泠纱  ·  咏者早已失声。看，是胸前的钟舌在替他唱挽歌！','Lingsha  ·  The cantor lost his voice. The clapper on his chest sings the elegy!'],
    towerClear:['泠纱  ·  挽歌已止。去月井，敲响最后一声报晓钟。','Lingsha  ·  The elegy has fallen silent. Sound the final toll at the well.'],
    stairs:['泠纱  ·  井水正往天上流……老师还在挽留亡魂。','Lingsha  ·  The well flows skyward… My teacher still won’t let the dead go.'],
    well:['瑟芮娅  ·  止步！只要最后一声钟不响，他们就不会离去！','Seraya  ·  Halt! While the last chime stays silent, they will never leave me!'],
    twins:['瑟芮娅  ·  双钉升起！谁也休想从我手中夺走他们！','Seraya  ·  Twin pins, rise! No one will take them from me!'],
    last:['泠纱  ·  老师，听听他们！他们在等换岗的黎明！','Lingsha  ·  Listen, teacher! They long for the dawn that ends their watch!'],
    bloom:['葬花点名了你！跑出金线，黑水落地后立刻离开。','Bloom on you! Cross the gold ring, then leave the black water.'],
    allyBloom:['葬花点名{name}！避开紫圈，让出外圈通道。','Bloom on {name}! Avoid the violet circle. Give them room.'],
    farewell:['瑟芮娅  ·  我怕黎明带走你们……却忘了，你们一直在等天亮。','Seraya  ·  I feared the dawn would take you. Yet all you wanted was morning.'],
    unnamed:['泠纱  ·  晨钟已尽，守旗人。卸甲吧，天亮了。','Lingsha  ·  The bell has tolled, keeper. Lay down your arms. It’s morning.'],
    named:['泠纱  ·  伊温，降下城旗吧。你的守望结束了。','Lingsha  ·  Iwen, lower the banner. Your watch is over.'],
    ending:['你们敲响最后一声报晓钟，白枝卫队终于安息。无名的守旗人降下城旗，把初晓披风交给了替他换岗的你。','You rang the Dawn Bell and the Whitebough Guard found rest. The nameless keeper lowered the banner and left you his Dawn Cape. You had relieved his watch.'],
    endingNamed:['你们敲响最后一声报晓钟，白枝卫队终于安息。听见泠纱念出碑上的名字，伊温回身行礼，降下城旗，把初晓披风留给了你。','You rang the Dawn Bell and the Whitebough Guard found rest. Hearing Lingsha call the name from the stone, Iwen turned, saluted and lowered the banner. He left you his Dawn Cape.']
  },
  journal:{
    gate:{
      title:['眠月王城','Moonfall'],
      epithet:['银月报晓钟','The Dawn Bell'],
      lore:['眠月王城不用日晷。每天清晨，钟声越过石桥，白枝卫队解甲换岗，战死的英灵归于月井。城破那夜，大祭司瑟芮娅不忍再念出一个告别的名字。她逆转井水，截住了最后一声钟。','Moonfall kept time by its bell. At dawn the Whitebough Guard stood down and the fallen returned to the well. When the city fell, Seraya could not bear to read one more name in farewell. She reversed the well and silenced the last toll.'],
      clues:[
        [['最后一班岗','The last watch'],['泠纱随瑟芮娅学过医。如今她要带你穿过两庭，找回断裂的钟舌，让老师困住的守军安息。','Lingsha studied healing under Seraya. Help her recover both halves of the clapper from the two courts and free the guards.']],
        [['无名碑林','Nameless Grove'],['钟楼以南有一片碑林。进入钟楼前，沿银枝读出守旗人的名字。','Before entering the belfry, follow the silver bough in the southern grove to learn the keeper’s name.']]
      ]
    },
    captain:{
      title:['枯枝卫队长','Withered Captain'],
      epithet:['白枝铁卫指挥官','Commander of the Whitebough Guard'],
      lore:['「死守城门，直至晨钟响起。」卫队长只记得这最后一道军令。每当点名少了一声应答，他就举起断旗。紫晶一亮，倒下的士兵又站回了队列。','“Hold the gate until the morning bell.” It is the last order he remembers. When a voice is missing at roll call, he lifts the torn standard. A violet crystal flares, and the fallen return to the ranks.'],
      clues:[
        [['断旗横扫','Sweeping cleave'],['前排把首领正面转离队伍。横扫锁定后走出扇形。','Face the captain away from the party. Step out of the fan once his swing locks.']],
        [['紫晶魂钉','Crystal soul pin'],['沿紫线击碎悬浮水晶。拖延会让全队失血，连线的骸骨会复生。破钉后趁队长跪地集火。','Trace the violet tether to the floating crystal. It drains the party and raises linked bones. Break it and strike while the captain kneels.']]
      ]
    },
    singer:{
      title:['失声咏者','Voiceless Cantor'],
      epithet:['无声钟楼司礼','Officiant of the Silent Belfry'],
      lore:['城破那夜，咏者想在火海中唱完安魂颂。倒灌的死气夺去了他的声音。他胸前倒悬的钟舌却还在颤动，替他把送别亡魂的歌唱成了夺命的挽歌。','The cantor tried to finish a hymn for the fallen as the city burned. The tide from the well stole his voice. The inverted clapper at his chest still trembles, turning his hymn of rest into a deadly elegy.'],
      clues:[
        [['声浪','Sound wave'],['咏者举手后声浪方向固定，横移离开直线。','When he raises his hands, the wave locks its course. Sidestep the line.']],
        [['挽歌','Elegy'],['三短一长。长钟起音时站在亮月纹内，可以共用。月钟反震会让咏者失衡。','Three short chimes, then a toll. Be in a lit glyph as the toll begins. Allies can share it. The resonance staggers the cantor.']]
      ]
    },
    seraya:{
      title:['大祭司瑟芮娅','High Priestess Seraya'],
      epithet:['月井执夜者','Keeper of the Stilled Night'],
      lore:['清晨，瑟芮娅曾在井边轻声念出亡者的名字，送他们安眠。最后一夜，名册上的每张面孔她都认得。她把黎明挡在了城外，也把他们留在了战死的那一刻。','Every dawn Seraya read the names of the fallen beside the well. On the last night she knew every face on the roll. In keeping dawn outside the gates, she bound them all to the moment of their deaths.'],
      clues:[
        [['双钉护持','Twin pins'],['紫线为祭司分担伤害。逐个击碎水晶，打断吸魂。','Violet tethers shield Seraya. Break both crystals to stop the drain.']],
        [['葬花与黑水','Bloom and black water'],['倒流的井水凝成葬花。被点名者跑到金线外的排水槽，等黑水落地再离开。落在内圈会伤及全队。','The reversed well feeds the bloom. Take the mark beyond the gold ring to the drain. Leave once the pool forms. An inner burst hurts everyone.']],
        [['终钟','Final toll'],['进入发亮的月纹躲过挽歌。破钉后，把握月钟反震的时机。','Shelter in lit glyphs. Break the pins and attack during resonance.']]
      ]
    }
  }
};
