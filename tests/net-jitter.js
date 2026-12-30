'use strict';
// Optional browser test link. Preserve ordered WS delivery, including a
// 110 ms burst every 60 packets. 44 ms + an average half server tick ≈ 61 ms.
module.exports=function jitter(){
  let count=0,next=0;
  const Native=window.WebSocket;
  window.WebSocket=class extends Native{
    constructor(...args){
      super(...args);
      this.addEventListener('message',event=>{
        if(!event.isTrusted)return;
        event.stopImmediatePropagation();
        const now=performance.now();
        next=Math.max(next,now+44+(++count%60===0?110:0));
        setTimeout(()=>{
          if(this.readyState===1)this.dispatchEvent(new MessageEvent('message',{data:event.data}));
        },next-now);
      });
    }
  };
};
