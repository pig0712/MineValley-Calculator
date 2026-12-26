(function(E){
  "use strict";
  // Order follows the two warehouse pages. Do not count ingots again as raw ore.
  const mineralGroups=[
    ["광물",["조약돌","석탄","구리 원석","레드스톤","청금석","철 원석","금 원석","다이아몬드","에메랄드","네더라이트 파편"]],
    ["주괴",["구리 주괴","철 주괴","금 주괴","네더라이트 주괴"]],
    ["블록",["구리 원석 블록","철 원석 블록","금 원석 블록","석탄 블록","구리 블록","철 블록","금 블록","레드스톤 블록","청금석 블록","에메랄드 블록","다이아몬드 블록","네더라이트 블록"]]
  ];
  const mineralItems=mineralGroups.flatMap(([,items])=>items);
  function mineralPrice(prices,id,estimate=false){
    const p=prices[id];
    if(E.finite(p?.sell)&&p.sell>=0&&p.sellCertainty!=="미확인")
      return {price:p.sell,estimated:p.sellCertainty!=="확인",date:p.sellChecked};
    const block=prices["다이아몬드 블록"];
    if(estimate&&id==="다이아몬드"&&E.finite(block?.sell)&&block.sell>=0&&block.sellCertainty!=="미확인")
      return {price:block.sell/9,estimated:true,date:block.sellChecked,block:true};
    return {price:null,estimated:false};
  }
  function mineralSale(quantities,prices,options={}){
    const {slots=36,seconds=3,estimate=false}=options;
    if(!E.positiveInt(slots)||slots>36||!E.finite(seconds)||seconds<=0)throw Error("빈칸은 1~36칸, 판매 시간은 0초보다 크게 입력해 주세요.");
    const capacity=slots*64;
    const items=mineralItems.map(id=>{
      const qty=quantities[id]??0;
      if(!Number.isSafeInteger(qty)||qty<0)throw Error(id+" 수량을 확인해 주세요.");
      const quote=mineralPrice(prices,id,estimate),visits=Math.ceil(qty/capacity);
      const amount=E.finite(quote.price)?qty*quote.price:null;
      if(amount!==null&&(!E.finite(amount)||amount>Number.MAX_SAFE_INTEGER))throw Error(id+" 판매액이 너무 커요.");
      return {id,...quote,qty,amount,stacks:Math.ceil(qty/64),visits,seconds:visits*seconds,
        first:amount===null?null:Math.min(qty,capacity)*quote.price,last:qty?(qty%capacity||capacity):0};
    });
    const selected=items.filter(row=>row.qty>0),missing=selected.filter(row=>row.amount===null).map(row=>row.id);
    const ranked=selected.filter(row=>row.amount!==null).sort((a,b)=>b.amount-a.amount||b.price-a.price);
    const known=E.sum(ranked.map(row=>row.amount)),qty=E.sum(selected.map(row=>row.qty));
    const visits=E.sum(selected.map(row=>row.visits));
    // Different minerals cannot share a slot even when both stacks are partial.
    const mixed=Math.ceil(E.sum(selected.map(row=>row.stacks))/slots);
    if(!Number.isSafeInteger(qty)||known>Number.MAX_SAFE_INTEGER||visits*seconds>Number.MAX_SAFE_INTEGER)throw Error("수량이나 판매 시간이 너무 커요.");
    const highest=ranked.reduce((best,row)=>!best||row.price>best.price?row:best,null);
    const bestTrip=ranked.reduce((best,row)=>!best||row.first>best.first?row:best,null);
    return {items,ranked,missing,capacity,qty,known,total:missing.length?null:known,
      approximate:ranked.some(row=>row.estimated),visits,duration:visits*seconds,mixed,minDuration:mixed*seconds,highest,bestTrip};
  }
  Object.assign(E,{mineralGroups,mineralItems,mineralPrice,mineralSale});
})(typeof window!=="undefined"?window.MV:require("./engine.js"));
