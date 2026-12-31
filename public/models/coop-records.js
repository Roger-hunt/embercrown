'use strict';
// A local personal best is display-only. It is never submitted to a room.
(typeof window==='undefined'?module.exports:window).CoopRecords=(()=>{
  function key(cls,c){
    const route=c.dungeon?'moon.'+c.tier+(c.world?.done?.grove?'.grove':'.direct'):'arena';
    return ['ec_coop_best_v1',route,cls,c.humans,c.usedSub?'sub':'full'].join('.');
  }
  function read(storage,cls,c){
    const n=Number(storage.getItem(key(cls,c)));
    return Number.isSafeInteger(n)&&n>0?n:null;
  }
  function settle(storage,cls,c){
    if(c.stage!=='end'||c.result!=='win'||![1,2,3].includes(c.humans)||
      !Number.isSafeInteger(c.durationMs)||c.durationMs<=0)return null;
    const old=read(storage,cls,c);
    if(old&&old<=c.durationMs)return {best:old,improved:false};
    storage.setItem(key(cls,c),String(c.durationMs));
    return {best:c.durationMs,improved:true};
  }
  return {read,settle};
})();
