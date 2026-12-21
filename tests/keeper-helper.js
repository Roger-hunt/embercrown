'use strict';
// Settlement-only tests enter during another encounter. Skip combat, then walk
// through the real post-victory portal and hand in the last quest.
module.exports=async function finishAtKeeper(page){
  await page.evaluate(()=>{
    const r=__arena.game.ruins;
    Object.assign(r.done,{gate:true,court:true,west:true,east:true,tower:true,stairs:true});
    Object.assign(r,{room:'well',quest:'priest',victory:true});
  });
  for(const target of ['gate','keeper']){
    await page.waitForFunction(to=>__arena.game.ruins.doors.some(d=>d.to===to),target);
    await page.evaluate(to=>{
      const {x,z}=__arena.game.ruins.doors.find(d=>d.to===to);
      Object.assign(__arena.player,{x,z});
    },target);
  }
  await page.click('#questAction');
  await page.waitForSelector('#ruinsPanel.film');
};
