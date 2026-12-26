'use strict';
// Play a fresh class through the campaign using its own drops and earned keys.
// Between waves, wear the best score per slot, salvage and upgrade the lowest affordable slot.
const {startServer,launch,openGame,main}=require('../lib');
const {probe}=require('./campaign-probe');
const {curvePage}=require('./arena-curve');
const {options}=require('./campaign-batch');
function equip(){
  const {gear,def}=player;
  toggleBag();
  if(!bagFrom)throw Error('Expected a safe equipment window');
  for(const slot of RunGear.slots(def.id)){
    let best=gear.worn[slot];
    for(const item of gear.bag){
      if(item.curio||item.slot!==slot||item.armorType!==gear.armorType)continue;
      if(!best||RunGear.score(item)>RunGear.score(best))best=item;
    }
    if(best&&best!==gear.worn[slot])changeGear(slot,best);
  }
  $('bagClean').click();
  $('bagForge').click();
  for(;;){
    const buttons=[...$('forgeList').querySelectorAll('button:enabled')];
    if(!buttons.length)break;
    const level=b=>RunGear.level(gear,b.closest('[data-slot]').dataset.slot);
    const first=buttons.sort((a,b)=>level(a)-level(b))[0],before=level(first),slot=first.closest('[data-slot]').dataset.slot;
    first.click();
    if(!$('forgeList').contains(first)&&RunGear.level(gear,slot)>before)continue;
    throw Error('Failed to purchase upgrade');
  }
  toggleBag();
}
async function journey(){
  const {jobs}=options(['--seeds','1','--stages','day,normal,dusk,heroic,blood,epic,endless','--endless','45',...process.argv.slice(2)]);
  const srv=await startServer(3953);
  let browser;
  try{
    browser=await launch();
    const {page,errors}=await openGame(browser,srv.url,{init:()=>{localStorage.ec_quality='low';localStorage.ec_autoatk='1';},documentTransform:html=>curvePage(html).replace('window.__arenaCtl = ctl;',`window.labEquip=${equip.toString()};window.__arenaCtl = ctl;`)});
    if(process.env.EC_BASE_GEAR)await page.addScriptTag({path:process.env.EC_BASE_GEAR});
    for(const cls of new Set(jobs.map(j=>j.cls))){
      for(const seed of new Set(jobs.map(j=>j.seed))){
        await page.evaluate(()=>localStorage.clear());
        for(const j of jobs.filter(job=>job.cls===cls&&job.seed===seed)){
          const result=await page.evaluate(probe,{...j,profile:'natural'});
          if(errors.length)throw Error(errors.join('\n'));
          const stash=await page.evaluate(c=>{
            const gear=GearStash.fresh(c);
            return {materials:GearStash.materials(c),keys:GearStash.journey(c).keys,gear:Object.fromEntries(Object.entries(gear.worn).map(([k,v])=>[k,[v.rank,RunGear.level(gear,k)]]))};
          },cls);
          console.log(JSON.stringify({cls,seed,stage:j.stage,stop:result.stop,end:result.end,...stash,...(j.mode==='arena'?{waves:result.points}:{})}));
          if(result.stop!=='target')break;
        }
      }
    }
  }finally{await browser?.close();await srv.stop();}
}
main(journey);
