// In-game observations are read-only and never copied into the player's price overrides.
(function(root){
  "use strict";
  const E=root.MV;
  const grades=["일반","상급","최상급"],rarities=["레어","에픽","유니크","레전더리"];
  const marketFields={일반:"market",상급:"marketHigh",최상급:"marketTop",레어:"marketRare",에픽:"marketEpic",유니크:"marketUnique",레전더리:"marketLegend"};
  const byItem=new Map();
  for(const r of root.MV_GRADE_TRADES){
    if(!byItem.has(r.id))byItem.set(r.id,[]);
    byItem.get(r.id).push(r);
  }
  // Keep the previous snapshot for uncovered items and grades (e.g. plain coffee).
  // An older unspecific engraving is redundant when its individual effects are available.
  for(const [id,old] of Object.entries(root.MV_MARKET)){
    const group=byItem.get(id)||[];
    if(!group.some(r=>r.kind===old.kind)){
      group.push({...old,id,grade:old.kind,date:root.MV_MARKET_DATE,effect:"",min:null,max:null});
      byItem.set(id,group);
    }
  }
  const order=[...grades,...rarities,"각인"];
  for(const group of byItem.values()){
    group.sort((a,b)=>order.indexOf(a.kind)-order.indexOf(b.kind)||b.count-a.count||a.effect.localeCompare(b.effect,"ko"));
  }
  const tradesFor=id=>byItem.get(id)||[];
  const tradeFor=(id,grade="일반")=>tradesFor(id).find(r=>!r.effect&&r.kind===grade&&r.kind!=="각인");
  const tradeLabel=r=>r.effect?r.grade+" · "+r.effect:r.kind;
  const ordinaryTrades=Object.fromEntries([...byItem].filter(([id])=>tradeFor(id)?.price>0).map(([id])=>[id,tradeFor(id)]));
  function marketQuote(s,id,grade="일반",minTrades=1){
    if(!Object.hasOwn(marketFields,grade))return null;
    const k=marketFields[grade],p=s.prices[id],seed=root.MV_PRICES[id];
    const saved=E.finite(p?.[k])&&p[k+"Certainty"]!=="미확인";
    const date=p?.[k+"Checked"],r=tradeFor(id,grade);
    const eligible=r?.price>0&&r.count>=minTrades;
    const original=saved&&seed&&["","Checked","Source","Certainty"].every(part=>p[k+part]===seed[k+part]);
    if(saved&&!(original&&eligible&&r.date>date)){
      return {price:p[k],label:"저장 시세",grade,date,manual:true,approx:p[k+"Certainty"]!=="확인",source:p[k+"Source"]};
    }
    return eligible?{...r,label:"거래 평균",approx:true,source:"게임 내 /시세"}:null;
  }
  const marketDates=[root.MV_MARKET_DATE,root.MV_GRADE_DATE];
  Object.assign(E,{grades,rarities,marketFields,tradesFor,tradeFor,tradeLabel,ordinaryTrades,marketQuote,marketDates,
    marketIds:[...byItem.keys()]});
})(typeof window!=="undefined"?window:globalThis);
