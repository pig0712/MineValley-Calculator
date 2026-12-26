// Prices are per item. Ingredient value and rolled output are kept separate.
(function (E) {
  "use strict";
  const grades=E.grades;
  const fields=["sell","sellHigh","sellTop"];
  // https://minevalley.kr/wiki/help-probabilities/ · 가공 품질
  const base=[
    [70,25,5],[65,27,8],[61,28,11],[57,30,13],[52,32,16],
    [48,33,19],[43,35,22],[39,37,24],[35,38,27],[30,40,30]
  ];
  const success=[
    [60,30,10],[56,31,13],[51,32,17],[47,33,20],[43,34,23],
    [37,36,27],[33,37,30],[29,38,33],[24,39,37],[20,40,40]
  ];
  function processingDefaults() {
    return {item:"라벤더 티",qty:1,mode:"normal",basis:"held",channel:"npc",fee:0,minTrades:1,grade:0,estimates:true,mixes:{},costs:{},extra:{}};
  }
  function qualityRoll(level,mode,weight=0) {
    if(!Number.isInteger(level)||level<1||level>10||!E.finite(weight)||weight<0||weight>1)
      throw Error("숙련 단계와 재료 품질을 확인해 주세요.");
    if(mode==="fixed"||mode==="other")return [1,0,0];
    const adjusted=(mode==="success"?success:base)[level-1].map((p,i)=>Math.max(0,p+weight*(i?15:-30)));
    const total=E.sum(adjusted);
    return adjusted.map(p=>p/total);
  }
  const isFood=item=>item?.group==="요리"||item?.group==="바리스타";
  const hasGrade=(item,p)=>isFood(item)||E.finite(p?.sellHigh)||E.finite(p?.sellTop);
  const priced=(p,field)=>E.finite(p?.[field])&&p[field+"Certainty"]!=="미확인";
  const read=(p,key,label)=>({price:p[key],label,approx:p[key+"Certainty"]!=="확인",source:p[key+"Source"],date:p[key+"Checked"]});
  const unknown=()=>({price:null,label:"단가 필요",approx:false});
  const byGrade=(n,g)=>grades.map((_,i)=>i===g?n:0);
  const sumKnown=parts=>parts.every(E.finite)?E.sum(parts):null;

  // Only use these substitutions in the comparison when the estimate switch is on.
  // A value inferred here is never written to the NPC price catalogue.
  const substitutes={"설탕":["사탕수수",1],"빵":["밀",3],"다이아몬드":["다이아몬드 블록",1/9]};
  function ingredientQuote(s,id,grade,prefs) {
    const p=s.prices[id],manual=prefs.costs?.[id]?.[grade];
    if(E.finite(manual))return {price:manual,label:"직접 입력",approx:false,manual:true};
    if(prefs.basis==="market"){
      const quote=E.marketQuote(s,id,grades[grade],prefs.minTrades);
      return quote||unknown();
    }
    const field=fields[grade];
    if(prefs.basis==="held"&&priced(p,field))return read(p,field,"NPC 판매");
    if(grade===0&&priced(p,"buy"))return read(p,"buy",prefs.basis==="held"?"NPC 구매 대체":"NPC 구매");
    if(prefs.estimates&&grade===0&&Object.hasOwn(substitutes,id)) {
      const [name,factor]=substitutes[id],ref=s.prices[name],key=prefs.basis==="held"?"sell":"buy";
      if(priced(ref,key))return {price:ref[key]*factor,label:name+(factor<1?" ÷ 9":" × "+factor)+" 환산",approx:true,source:ref[key+"Source"],date:ref[key+"Checked"]};
    }
    return unknown();
  }

  function processingValue(s,map,recipe,prefs=s.processing,options={}) {
    const id=recipe.id,level=options.level??s.fleet.process.levels?.[id]??1;
    const qty=options.qty??prefs.qty,runs=Math.ceil(qty/recipe.out),made=runs*recipe.out;
    if(!E.positiveInt(qty)||!E.positiveInt(made))throw Error("가공 수량이 너무 큽니다.");
    const graded=isFood(recipe),mode=graded?prefs.mode:"fixed";
    const mixes=options.mixes??prefs.mixes[id]??{};
    let points=0,total=0;
    const materials=Object.entries(recipe.inputs).map(([name,n])=>{
      const quality=hasGrade(map.get(name),s.prices[name]);
      const counts=quality?(mixes[name]||byGrade(n,prefs.grade)):[n,0,0];
      if(quality){total+=n;points+=counts[1]/2+counts[2];}
      const entries=counts.flatMap((count,g)=>{
        if(!count)return [];
        const quote=ingredientQuote(s,name,g,prefs);
        return [{...quote,trades:quote.count,count,g,cost:E.finite(quote.price)?count*quote.price:null}];
      });
      return {id:name,n,quality,counts,entries,cost:sumKnown(entries.map(e=>e.cost)),approx:entries.some(e=>e.approx)};
    });
    const score=total?points/total:0, chances=qualityRoll(level,mode,score);
    const raw=sumKnown(materials.map(m=>m.cost)),extra=prefs.extra?.[id]??0;
    const cost=raw===null?null:raw+extra;
    const result=p=>({
      gain:E.finite(p)&&E.finite(cost)?p-cost:null,
      rate:E.finite(p)&&cost>0?(p-cost)*100/cost:null
    });
    const prices=s.prices[id],channel=prefs.channel||"npc",fee=prefs.fee??0;
    const jewelry=recipe.group==="세공";
    // Compare net unit prices within each grade. A missing grade with nonzero probability
    // must not disappear from the denominator or acquire another grade's price.
    function outcome(name,chance,npc,market,method){
      const net=market?market.price*(1-fee/100):null;
      const user=method==="market"||(method==="best"&&market&&(!E.finite(npc.price)||net>npc.price));
      const price=user?net:npc.price,amount=E.finite(price)?price*recipe.out:null;
      const quote=user?(market||unknown()):npc;
      return {...quote,price,amount,name,chance,npc,market,net,user:!!user,...result(amount)};
    }
    const tiers=grades.slice(0,graded?3:1).map((name,i)=>{
      const key=fields[i],npc=priced(prices,key)?read(prices,key,"NPC 판매"):unknown();
      return outcome(name,chances[i],npc,E.marketQuote(s,id,name,prefs.minTrades),channel);
    });
    // No rarity probabilities were provided. Keep these as conditional outcomes only.
    const rarities=jewelry?E.rarities.map(name=>
      outcome(name,null,unknown(),E.marketQuote(s,id,name,prefs.minTrades),"market")):[];
    const expected=field=>sumKnown(tiers.filter(t=>t.chance>0).map(t=>{
      const unit=field(t);
      return E.finite(unit)?unit*recipe.out*t.chance:null;
    }));
    const revenue=expected(t=>t.price),npcRevenue=expected(t=>t.npc.price);
    const marketRevenue=expected(t=>t.net);
    const missingGrades=tiers.filter(t=>t.chance>0&&!E.finite(t.price)).map(t=>t.name);
    const thinSample=tiers.some(t=>t.chance>0&&t.user&&t.market?.count<5)||
      materials.some(m=>m.entries.some(e=>e.trades<5));
    const {gain,rate}=result(revenue);
    const seconds=E.processSeconds(recipe,s.fleet.process,1,level);
    const cycle=E.finite(seconds)?seconds+(s.fleet.process.automatic?s.fleet.process.gap:0):null;
    const blocked=s.fleet.process.automatic&&E.sum(Object.values(recipe.inputs))>s.fleet.process.capacity;
    const hourly=!blocked&&E.finite(gain)&&cycle>0?gain*3600/cycle:null;
    const approx=recipe.certainty!=="확인"||materials.some(m=>m.approx)||tiers.some(t=>t.chance>0&&t.approx);
    const required=materials.filter(m=>m.cost===null).map(m=>m.id);
    if(revenue===null)required.push(id);
    return {id,recipe,qty,graded,level,runs,made,score,materials,tiers,raw,extra,cost,revenue,gain,rate,hourly,cycle,approx,required,blocked,
      channel,fee,rarities,npcRevenue,marketRevenue,missingGrades,thinSample,
      breakEven:E.finite(cost)?cost/recipe.out:null,
      duration:blocked?null:E.processSeconds(recipe,s.fleet.process,Math.ceil(runs/s.fleet.process.lines),level)};
  }

  // Compare an explicit player offer for the requested quantity. Unsold extras have no proceeds.
  // A trade grade is selected in the UI and never changes the NPC price or the probability table.
  function saleOffer(a,unit,feePercent=0){
    if(!E.finite(unit)||unit<0||!E.finite(feePercent)||feePercent<0||feePercent>=100)
      throw Error("판매가는 0 이상, 수수료율은 0% 이상 100% 미만으로 입력해 주세요.");
    const gross=unit*a.qty,fee=gross*feePercent/100,net=gross-fee;
    const cost=E.finite(a.cost)?a.cost*a.runs:null;
    const expected=Object.hasOwn(a,"npcRevenue")?a.npcRevenue:a.revenue;
    const npc=E.finite(expected)?expected*a.qty/a.recipe.out:null;
    if([gross,cost,npc].some(n=>n!==null&&(!E.finite(n)||n>Number.MAX_SAFE_INTEGER)))
      throw Error("비교할 판매액이나 비용이 너무 커요.");
    const gain=cost===null?null:net-cost;
    const breakEven=cost===null?null:Math.ceil(cost*100/(a.qty*(100-feePercent)));
    if(breakEven!==null&&!Number.isSafeInteger(breakEven))throw Error("손익분기 단가가 너무 커요.");
    return {gross,fee,net,cost,gain,rate:cost>0?100*gain/cost:null,
      breakEven,npcDiff:npc===null?null:net-npc,extra:a.made-a.qty};
  }

  function compareInputGrades(s,map,a){
    const graded=a.materials.filter(m=>m.quality);
    if(!a.graded||!graded.length)return [];
    return grades.map((name,g)=>{
      const mixes=Object.fromEntries(graded.map(m=>[m.id,byGrade(m.n,g)]));
      const value=processingValue(s,map,a.recipe,s.processing,{level:a.level,qty:a.qty,mixes});
      return {name,mixes,value,active:graded.every(m=>m.counts[g]===m.n)};
    });
  }

  // The output distribution depends only on the sum of half-grade points.
  // For each possible sum, retain the cheapest mix instead of enumerating 3^n cases.
  function bestQualityMix(s,map,analysis,prefs=s.processing) {
    const items=analysis.materials.filter(m=>m.quality);
    if(!analysis.graded||!items.length||E.sum(items.map(m=>m.n))>64)return null;
    let options=new Map([[0,{cost:0,choices:[]}]]),partial=false;
    for(const item of items){
      const costs=grades.map((_,g)=>ingredientQuote(s,item.id,g,prefs).price);
      if(costs.some(c=>!E.finite(c)))partial=true;
      for(let i=0;i<item.n;i++){
        const next=new Map();
        for(const [points,candidate] of options)costs.forEach((cost,g)=>{
          if(!E.finite(cost))return;
          const added=candidate.cost+cost;
          if(!next.has(points+g)||next.get(points+g).cost>added)
            next.set(points+g,{cost:added,choices:[...candidate.choices,g]});
        });
        options=next;
      }
    }
    let winner=null;
    for(const {choices} of options.values()){
      let index=0;
      const mixes=Object.fromEntries(items.map(m=>{
        const counts=[0,0,0];
        for(let n=0;n<m.n;n++)counts[choices[index++]]++;
        return [m.id,counts];
      }));
      const value=processingValue(s,map,analysis.recipe,prefs,{mixes,level:analysis.level,qty:analysis.qty});
      if(!E.finite(value.gain)){partial=true;continue;}
      if(!winner||value.gain>winner.value.gain+1e-8)winner={value,mixes};
    }
    return winner?{...winner,partial}:null;
  }
  Object.assign(E,{grades,processingDefaults,qualityRoll,hasGrade,ingredientQuote,processingValue,saleOffer,bestQualityMix,compareInputGrades});
})(typeof window!=="undefined"?window.MV:require("./engine.js"));
