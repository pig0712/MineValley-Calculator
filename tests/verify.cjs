// Run with: node tests/verify.cjs
const assert=require("node:assert/strict");
global.window=global;
let stored=null;
global.localStorage={getItem:()=>stored,setItem:(_,value)=>{stored=value;}};
require("../src/data/seed.js");require("../src/data/prices.js");require("../src/core/engine.js");require("../src/core/machines.js");require("../src/data/market.js");require("../src/data/trades.js");require("../src/core/market.js");
require("../src/core/processing.js");require("../src/core/store.js");
const E=global.MV,S=global.MVStore,s=S.initial(),map=E.catalog(s.items);
let passed=0;
function test(label,fn){fn();passed++;console.log("✓ "+label);}
function order(item,qty,key="o",amount=null){return {key,item,qty,amount,basis:"total",active:true};}
function product(id,inputs={},out=1,sec=5,station="기술대"){return {id,inputs,out,sec,station:Object.keys(inputs).length?station:"직접 조달"};}
const sample=E.plan(s.orders,map);
test("공식 데이터의 참조와 순환을 검증한다",()=>{S.check(s);assert.equal(s.items.filter(i=>Object.keys(i.inputs).length).length,246);});
test("재료통·연료통은 1~4단계별로 용량과 레시피를 구분한다",()=>{
  for(const [name,field,capacity] of [["재료통","materialBin",512],["연료통","fuelBin",3600]]){
    for(const [index,tier] of E.TIERS.entries()){
      const id=index===0?name:name+" "+tier;
      const item=map.get(id);
      assert.equal(E.parseLine(name+" "+(index+1),s.items).item,id);
      assert.equal(E.resolveName(name+tier,s.items),id);
      assert.equal(item[field],capacity*(index+1));
      assert.equal(item.sec,[180,300,600,1200][index]);
      assert.equal(item.out,1);
    }
    assert.equal(E.parseLine(name+" 4개",s.items).item,name);
  }
  const orders=["재료통 4 2개","연료통Ⅳ 1개"].map((text,i)=>({...E.parseLine(text,s.items),key:"tank"+i}));
  const job=E.plan(orders,map,{"재료통":8,"재료통 IV":1});
  assert.equal(job.finalRuns,2);
  assert.equal(job.finalSec,2400);
  assert.equal(job.nodes.get("고밀도 합금").need,204+208);
  assert.equal(job.nodes.get("분류 필터").need,8);
  assert.equal(job.nodes.get("열교환기").need,8);
});
test("기존 통 재고·주문·수정한 레시피를 유지하고 누락된 단계만 추가한다",()=>{
  const saved=S.initial();
  saved.items=saved.items.filter(i=>!i.materialBin&&!i.fuelBin||["재료통","연료통","연료통 IV"].includes(i.id));
  const first=saved.items.find(i=>i.id==="재료통");
  delete first.materialBin;
  delete first.aliases;
  first.sec=171;
  saved.items.find(i=>i.id==="연료통 IV").sec=1190;
  saved.inv["재료통"]=3;
  saved.orders=[order("재료통",4)];
  saved.fleet.tech[0].fuelBin=8000;
  S.restore(saved);
  S.restore(JSON.parse(stored));
  const restored=E.catalog(S.data.items);
  assert.equal(S.data.items.length,s.items.length);
  assert.equal(E.resolveName("재료통 1",S.data.items),"재료통");
  assert.equal(restored.get("재료통").sec,171);
  assert.equal(restored.get("재료통 IV").materialBin,2048);
  assert.equal(restored.get("연료통 IV").sec,1190);
  assert.equal(E.plan(S.data.orders,restored,S.data.inv).finalRuns,1);
  assert.equal(S.data.fleet.tech[0].fuelBin,8000);
});
test("공식 가공 도감의 다섯 분류와 단위 수량을 검증한다",()=>{
  const counts=Object.fromEntries(S.processingGroups.map(({group,label})=>[label,s.items.filter(i=>i.station==="가공대"&&i.group===group).length]));
  assert.deepEqual(counts,{요리:41,제련:16,바리스타:29,보석:26,세공:46});
  assert.deepEqual(map.get("가든 블렌드").inputs,{"로즈마리 티":1,오이:1,"수박 조각":2,설탕:1});
  assert.deepEqual(map.get("프리즈마").inputs,{홍옥석:6,청옥석:6,녹옥석:6,황옥석:6,"네더라이트 주괴":4});
  const plan=E.plan([order("가든 블렌드",3)],map);
  assert.equal(plan.purchases.로즈마리,6);
  assert.equal(plan.purchases["수박 조각"],6);
  assert.equal(map.get("초심의 반지").water,60);
});
test("기존 백업에 새 가공품을 합치면서 사용자 데이터는 보존한다",()=>{
  const saved=S.initial();
  saved.items=saved.items.filter(item=>MV_SEED.items.some(base=>base.id===item.id));
  saved.items.find(item=>item.id==="정밀 판재").sec=17;
  saved.prices["정밀 판재"]={sell:950};
  saved.inv["정밀 판재"]=11;
  saved.auto.qty=320;
  S.restore(saved);
  assert.equal(S.data.items.length,s.items.length);
  assert.equal(S.data.items.find(item=>item.id==="정밀 판재").sec,17);
  assert.equal(S.data.prices["정밀 판재"].sell,950);
  assert.equal(S.data.inv["정밀 판재"],11);
  assert.equal(S.data.auto.qty,320);
  assert.equal(S.data.items.find(item=>item.id==="햄버거").group,"요리");
  S.restore(JSON.parse(stored));
  assert.equal(S.data.items.length,s.items.length);
});
test("상점 기록의 구매가·판매가·품질별 가격을 각각 반영한다",()=>{
  const count=key=>Object.values(s.prices).filter(p=>E.finite(p[key])).length;
  assert.deepEqual(["buy","sell","sellHigh","sellTop","market"].map(count),[56,189,92,92,1]);
  const {buy,sell}=s.prices["기초 합금"];
  assert.deepEqual([buy,sell],[5250,875]);
  const qualified=s.prices["오색 과일에이드"];
  assert.deepEqual([qualified.sell,qualified.sellHigh,qualified.sellTop],[29500,37000,44500]);
  assert.equal(s.prices["스프링클러 III"].market,4113333);
  assert.equal(s.prices["스프링클러 III"].sell,undefined);
  const job=E.orderPlans([order("스프링클러 III",15)],map,{});
  const alternative=E.partsAlternative(job.roots,map,{},{});
  const quotes=E.createQuotes(map,s.prices);
  assert.equal(E.valueOf(alternative.roots,quotes.sell).value,12580800);
  assert.equal(E.valueOf(job.purchases,quotes.buy).value,null);
});
test("기존 가격과 새 상점 단가를 방향별로 합치고 재설정을 보존한다",()=>{
  const saved=S.initial();
  delete saved.priceCatalogRevision;
  saved.items=saved.items.filter(item=>item.group!=="상점 물품");
  saved.prices={"기초 합금":{buy:5000,buySource:"사용자 기록",sell:null}};
  S.restore(saved);
  assert.equal(S.data.prices["기초 합금"].buy,5000);
  assert.equal(S.data.prices["기초 합금"].buySource,"사용자 기록");
  assert.equal(S.data.prices["기초 합금"].sell,875);
  assert.equal(S.data.prices["자스민 씨앗"].buy,825);
  S.update(state=>{state.prices["기초 합금"].sell=null;});
  S.restore(JSON.parse(stored));
  assert.equal(S.data.prices["기초 합금"].sell,null);
});
test("한글 오타·숫자 등급·유니코드 로마자·개당/총액을 읽는다",()=>{
  const a=E.parseLine("스프링쿨러 3 3개 600만",s.items);assert.deepEqual([a.item,a.qty,E.revenue(a)],["스프링클러 III",3,6000000]);
  const b=E.parseLine("스프링클러Ⅲ 3개 개당 200만C",s.items);assert.equal(E.revenue(b),6000000);
  assert.equal(E.parseLine("기초합금 3세트 + 8개 총 1억 2천만",s.items).qty,200);
  assert.equal(E.parseMoney("1억 2천만"),120000000);assert.throws(()=>E.parseLine("모터 -1개 4만",s.items));assert.throws(()=>E.parseLine("모터 0개 5만",s.items));
  assert.equal(E.parseMoney("1억 2천5백만"),125000000);assert.equal(E.parseMoney("1.5만"),15000);assert.throws(()=>E.parseMoney("1억2억"));
  assert.throws(()=>E.parseLine("모터 2개 개당 총 2만",s.items));assert.equal(E.parseLine("모터 50개",s.items).amount,null);
});
test("스프링클러 III 3개는 2회 제작·4개 완성·1개 잔여다",()=>{
  const n=sample.nodes.get("스프링클러 III");assert.deepEqual([n.runs,n.made,n.surplus],[2,4,1]);assert.equal(sample.finalSec,1200);assert.equal(sample.totalSec,35000);assert.equal(sample.allRuns,3426);
  assert.deepEqual({...sample.purchases},{"청금석":2304,"레드스톤":192,"금 주괴":1332,"조약돌":464,"철 주괴":792,"구리 주괴":4052});
});
test("수량 생략 시 등급을 품목에 남기고 명시한 수량과 금액 기준을 보존한다",()=>{
  const cases=[
    ["광물창고 4 5000만","광물 창고 IV",1,50000000,"total"],
    ["광물창고4","광물 창고 IV",1,null,"total"],
    ["광물 창고 Ⅳ 총 1억 2천만","광물 창고 IV",1,120000000,"total"],
    ["광물창고 4 개당 5000만","광물 창고 IV",1,50000000,"unit"],
    ["광물창고 4 2 5000만","광물 창고 IV",2,50000000,"total"],
    ["모터 50 개당 6만","모터",50,60000,"unit"],
    ["모터 50 235만","모터",50,2350000,"total"],
    ["열교환기 220만","열교환기",1,2200000,"total"],
    ["모터 1억 2천만","모터",1,120000000,"total"],
    ["모터 50개","모터",50,null,"total"]
  ];
  for(const [text,item,qty,amount,basis] of cases){
    const parsed=E.parseLine(text,s.items);
    assert.deepEqual([parsed.item,parsed.qty,parsed.amount,parsed.basis],[item,qty,amount,basis],text);
  }
  assert.throws(()=>E.parseLine("모터 0 300만",s.items));
  assert.throws(()=>E.parseLine("광물창고 4 - 5000만",s.items));
  assert.throws(()=>E.parseLine("광물창고 4 3.5개 5000만",s.items));
  assert.throws(()=>E.parseLine("광물창고 4 개당 총 5000만",s.items));
});
test("모터 두 제안은 같은 재고에서 각각 평가하고 동시 납품만 한 번 배정한다",()=>{
  const high={...E.parseLine("모터 50개 개당 6만",s.items),key:"A"};
  const low=order("모터",50,"B",2350000);
  const stock={모터:50},quotes=E.createQuotes(map,s.prices);
  const gain=o=>{
    const job=E.planOrder(o,map,stock);
    return E.financial(E.revenue(o),job.roots,job.purchases,E.usedSupplies(job),quotes).gain;
  };
  assert.deepEqual([E.unitPrice(high),E.unitPrice(low)],[60000,47000]);
  assert.deepEqual([gain(high),gain(low)],[1307000,657000]);
  assert.deepEqual([gain(low),gain(high)],[657000,1307000]);
  assert.equal(gain(high)-gain(low),650000);
  for(const pair of [[high,low],[low,high]]){
    const together=E.orderPlans(pair,map,stock);
    assert.equal(together.used.모터,50);
    assert.equal(together.jobs.get(pair[0].key).nodes.get("모터").stock,50);
    assert.equal(together.jobs.get(pair[1].key).nodes.get("모터").stock,0);
  }
  assert.equal(stock.모터,50);
});
test("완제품·중간재·원재료를 한 번씩 차감한다",()=>{
  const m=E.catalog([product("집",{부품:3},2),product("부품",{재료:2},4),product("재료")]);
  const inv={집:1,부품:1,재료:1},p=E.plan([order("집",3)],m,inv);
  assert.deepEqual([p.nodes.get("집").runs,p.nodes.get("부품").runs,p.nodes.get("부품").surplus,p.purchases.재료],[1,1,2,1]);
  assert.deepEqual(inv,{집:1,부품:1,재료:1});
  const ready=E.plan([order("집",3)],m,inv,{부품:2});assert.equal(ready.nodes.get("부품").runs,0);assert.equal(Object.keys(ready.purchases).length,0);
});
test("단계별 보유량은 같은 품목의 다른 분기와 주문에 중복 적용되지 않는다",()=>{
  const job=order("재배 알리미 III",5);
  const path=JSON.stringify([job.item,"토양 탐침","전기선"]);
  const otherPath=JSON.stringify([job.item,"회로 기판","전기선"]);
  job.stageStock={[path]:44};
  const result=E.orderPlans([job,{...job,key:"other",stageStock:{}}],map,{});
  const first=result.jobs.get(job.key),last=result.jobs.get("other");
  assert.equal(first.stages.byKey.get(path).missing,100);
  assert.equal(first.stages.byKey.get(otherPath).missing,192);
  assert.equal(first.nodes.get("전기선").need,528);
  assert.equal(first.nodes.get("전기선").missing,484);
  assert.equal(last.nodes.get("전기선").missing,528);
  assert.equal(E.usedSupplies(first)["전기선"],44);
  assert.equal(last.purchases.레드스톤-first.purchases.레드스톤,44);
  const saved=S.initial();
  saved.orders=[job];S.check(saved);
  saved.orders[0].stageStock={"invalid":1};
  assert.throws(()=>S.check(saved),/단계별 재료 경로/);
});
test("다른 깊이의 공통 수요를 모두 모아 한 번만 올림한다",()=>{
  const m=E.catalog([product("A",{C:1}),product("B",{D:1}),product("D",{C:1}),product("C",{철:3},4),product("철")]);
  const p=E.plan([order("A",1,"a"),order("B",1,"b"),order("C",1,"c")],m,{철:1});
  assert.equal(p.nodes.get("C").runs,1);assert.equal(p.purchases.철,2);assert.equal(p.nodes.get("C").surplus,1);
  assert.ok(Math.abs([...p.byOrder.values()].reduce((n,o)=>n+(o.purchases.철||0),0)-2)<1e-9);
  assert.equal(E.plan([{...order("B",99),active:false}],m).allRuns,0);
});
test("직접 NPC 판매가를 우선하고 구매비가 0이면 구매비 수익률은 비어 있다",()=>{
  const m=E.catalog([product("부품",{구리:3},2),product("구리")]);
  let q=E.createQuotes(m,{구리:{sell:10,sellCertainty:"확인",buy:12,buyCertainty:"확인"}});
  assert.deepEqual(q.sell("부품"),{value:15,estimated:true,missing:[]});assert.equal(E.financial(120,{부품:2},{},{부품:2},q).cashRate,null);
  q=E.createQuotes(m,{부품:{sell:20,sellCertainty:"확인"},구리:{sell:10,buy:12,buyCertainty:"확인",sellCertainty:"확인"}});
  const f=E.financial(120,{부품:2},{구리:2},{구리:1},q);
  assert.deepEqual([f.npc.value,f.buy.value,f.held.value,f.net,f.gain,f.rate,f.cashRate],[40,24,10,96,86,200,400]);
  const missing=E.financial(120,{부품:2},{구리:2},{},E.createQuotes(m,{}));assert.equal(missing.gain,null);assert.equal(missing.rate,null);
  const market=E.createQuotes(m,{구리:{market:15}});assert.deepEqual(market.buy("구리"),{value:15,estimated:true,missing:[]});
});
test("대체 부품을 더 만들 때 부족 구매 재료가 늘어난다",()=>{
  const m=E.catalog([product("완제품",{모터:1}),product("모터",{철:4}),product("철")]);
  const a=E.partsAlternative({완제품:2},m,{모터:1,철:1},{},{item:"모터",qty:2});
  assert.equal(a.roots.모터,4);assert.equal(a.purchases.철,11);
});
test("퀘스트는 품목과 수량이 일치하는 실제 사례만 반환한다",()=>{
  assert.equal(E.questCases(s.quests,"모터",50)[0].amount,2539700);
  assert.equal(E.questCases(s.quests,"압력 탱크",30)[0].approx,true);assert.equal(E.questCases(s.quests,"구리 관",1000)[0].amount,817700);
  assert.equal(E.questCases(s.quests,"모터",100).length,0);assert.equal(E.questCases(s.quests,"모터",1).length,0);
});
test("자동 제작대 용량·비율·두 라인·잔여·과투입을 검증한다",()=>{
  const a=E.autoLoad({A:2,B:1},2,7,6,2,null);
  assert.deepEqual([a.max,a.made,a.surplus,a.short],[8,8,1,0]);assert.deepEqual(a.rows.map(r=>r.load),[{A:4,B:2},{A:4,B:2}]);
  const b=E.autoLoad({A:2,B:1},2,3,2304,1,[{A:5,B:3}]);assert.deepEqual([b.max,b.made,b.loadedMax,b.rows[0].left],[1536,4,4,{A:1,B:1}]);
  const c=E.autoLoad({A:4,B:4},1,10,7,2);assert.equal(c.made,0);assert.equal(c.short,10);assert.throws(()=>E.autoLoad({A:1},1,1,2,1,[{A:3}]));
});
test("기술대는 대수·다른 목표의 슬롯·속도·배정을 반영한다",()=>{
  const m=E.catalog([product("A",{철:1},1,60),product("B",{철:1},1,60),product("철")]);
  const p=E.plan([order("A",4,"a"),order("B",4,"b")],m);
  const f=E.defaultFleet();f.tech[0].count=2;f.tech[0].slots=2;f.tech[0].speed=200;
  const r=E.schedule(p,m,f);assert.equal(r.seconds,60);assert.equal(r.jobs.length,4);assert.equal(r.fuel,480);
  f.tech[0].targets=["A"];assert.equal(E.schedule(p,m,f).seconds,null);
  f.tech[0].targets=[];f.tech[0].fuel=20;assert.equal(E.schedule(p,m,f).seconds,null);
  assert.equal(f.tech[0].receiver,512);assert.equal(f.process.capacity,2304);
});
test("선행 제작을 기다리고 자동 라인에만 연속 작업 간격을 적용한다",()=>{
  const m=E.catalog([product("가공",{철:1},1,5,"가공대"),product("목표",{가공:2},1,10),product("철")]);
  const p=E.plan([order("목표",1)],m),f=E.defaultFleet();f.process.gap=1;
  assert.equal(E.schedule(p,m,f).seconds,21);assert.equal(E.schedule(p,m,f,true).seconds,10);
  f.process.automatic=false;assert.equal(E.schedule(p,m,f).seconds,20);
});
test("세트 표시와 백업 유효성 검사를 검증한다",()=>{
  assert.equal(E.sets(200),"3세트 + 8개(200개)");
  const corrupt=structuredClone(s);corrupt.items[0].inputs={[corrupt.items[0].id]:1};assert.throws(()=>S.check(corrupt));
  const backup=JSON.parse(JSON.stringify(s));S.check(backup);assert.deepEqual(E.plan(backup.orders,E.catalog(backup.items)).purchases,sample.purchases);
});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+" != "+b);
const analyze=(state,id="라벤더 티",prefs=state.processing)=>E.processingValue(state,map,map.get(id),prefs);
test("공식 가공 품질 보정과 행동 성공의 정규화를 반영한다",()=>{
  assert.deepEqual(E.qualityRoll(1,"normal"),[.70,.25,.05]);
  assert.deepEqual(E.qualityRoll(1,"normal",1),[.40,.40,.20]);
  assert.deepEqual(E.qualityRoll(10,"success",1),[0,.5,.5]);
  assert.deepEqual(E.qualityRoll(10,"other",1),[1,0,0]);
  for(let lv=1;lv<=10;lv++)for(const mode of ["success","normal","other"])
    for(let i=0;i<=20;i++){
      const p=E.qualityRoll(lv,mode,i/20);
      near(E.sum(p),1);
      assert(p.every(q=>q>=0&&q<=1));
    }
  assert.throws(()=>E.qualityRoll(11,"normal"));
});
test("라벤더 티 등급별 실제 상점가를 그대로 사용하고 혼합 비율로 원가를 계산한다",()=>{
  const state=structuredClone(s),a=analyze(state);
  assert.equal(a.cost,5300);assert.equal(a.revenue,7230);assert.equal(a.gain,1930);
  assert.deepEqual(a.tiers.map(x=>x.gain),[1350,3000,4700]);
  state.processing.grade=2;
  const high=analyze(state);
  assert.equal(high.gain,-2620);assert.equal(high.tiers[2].gain,-600);
  const opt=E.bestQualityMix(state,map,high);
  assert.deepEqual(opt.mixes["라벤더"],[2,0,0]);assert.equal(opt.value.gain,1930);
  state.processing.mixes["라벤더 티"]={"라벤더":[1,1,0]};
  const mix=analyze(state);
  assert.equal(mix.score,.25);assert.equal(mix.cost,6650);
  near(mix.tiers[0].chance,.625);
  state.processing.mode="other";assert.equal(analyze(state).gain,0);
});
test("재료 등급이 없는 코코아 콩, 추가 비용, 추정 환산과 직접 입력을 구분한다",()=>{
  const state=structuredClone(s),p=state.processing;p.grade=2;
  const coffee=analyze(state,"커피");assert.equal(coffee.score,0);assert.equal(coffee.cost,200);near(coffee.gain,-131.4);
  p.extra["커피"]=35;near(analyze(state,"커피").gain,-166.4);
  p.costs["코코아 콩"]=[0,null,null];p.extra["커피"]=0;
  assert.equal(analyze(state,"커피").rate,null);
  assert.equal(E.ingredientQuote(state,"설탕",0,p).price,130);assert.equal(E.ingredientQuote(state,"빵",0,p).price,750);
  p.estimates=false;assert.equal(E.ingredientQuote(state,"설탕",0,p).price,null);
  assert.equal(E.ingredientQuote(state,"1등급 물고기",0,p).price,null);
  p.basis="buy";assert.equal(E.ingredientQuote(state,"라벤더",2,p).price,null);
  p.costs["라벤더"]=[null,null,10];assert.equal(analyze(state).cost,20);
});
test("빠진 판매가를 0원으로 가정하지 않고 확률 0%인 등급을 제외한다",()=>{
  const state=structuredClone(s);
  state.prices["라벤더 티"].sellHigh=null;
  assert.equal(analyze(state).gain,null);
  state.processing.mode="other";assert.equal(analyze(state).gain,1350);
  state.prices["라벤더 티"].sellCertainty="미확인";assert.equal(analyze(state).revenue,null);
  assert.equal(analyze(state,"초심의 반지").gain,null);
  const fixed=analyze(state,"강화 판재");
  assert.equal(fixed.tiers.length,1);assert.equal(fixed.made,2);
  assert.equal(fixed.cost,2360);assert.equal(fixed.revenue,3400);assert.equal(fixed.gain,1040);
});
test("가공 도감 모든 품목의 이득률·숙련값과 추천 배분이 유효하다",()=>{
  const items=s.items.filter(it=>it.station==="가공대");
  assert.equal(items.length,158);let available=0;
  for(const it of items){
    const info=analyze(s,it.id),best=E.bestQualityMix(s,map,info);
    near(E.sum(info.tiers.map(t=>t.chance)),1);
    for(const k of ["cost","revenue","gain","hourly","rate"])assert(info[k]===null||Number.isFinite(info[k]));
    if(info.gain!==null){
      available++;
      if(best)assert(best.value.gain>=info.gain-1e-7);
    }else assert(info.required.length>0);
  }
  assert.equal(available,108);
});
test("가공 숙련 단계는 해당 품목의 시간과 설비 배정에만 적용한다",()=>{
  const state=structuredClone(s),id="강화 판재",p=state.fleet.process;
  p.levels[id]=10;
  const orderPlan=E.plan([order(id,5)],map,{"강화 합금":3,"조약돌":36});
  near(E.schedule(orderPlan,map,state.fleet).seconds,27.2);
  near(E.processSeconds(map.get(id),p,3),27.2);
  near(E.processSeconds(map.get("라벤더 티"),p,1),13);
  p.automatic=false;near(E.processSeconds(map.get(id),p,3),27);
});
test("강화 판재 한도와 보충 횟수, 목표 수량 올림과 잔량을 검증한다",()=>{
  const p=structuredClone(s.fleet.process),r=map.get("강화 판재");
  const a=E.processingPlan(r,p,1151);
  assert.equal(a.first.made,354);assert.equal(a.first.rows[0].occupied,2301);
  assert.equal(a.refills,3);assert.equal(a.fullRefills,2);assert.equal(a.tailRuns,45);
  assert.equal(a.surplus,1);assert.equal(a.materials[1].need,6912);near(a.duration,5817.5);
  p.lines=2;assert.equal(E.processingPlan(r,p,708).refills,0);
  assert.equal(E.processingPlan(r,p,709).refills,1);
  p.capacity=10;
  assert.equal(E.processingPlan(r,p,709).duration,null);
  p.automatic=false;
  const b=E.processingPlan(r,p,709);assert(!b.blocked);assert.equal(b.refills,0);near(b.duration,1780);
});
test("수동 투입 잔량을 다음 보충에서 재사용하고 40라인은 묶어서 표시한다",()=>{
  const recipe={id:"샘플",inputs:{A:3,B:1},sec:10,out:2},process={...s.fleet.process,capacity:10};
  const a=E.processingPlan(recipe,process,6,[{A:7,B:1}]);
  assert.equal(a.first.made,2);assert.equal(a.refills,1);
  assert.equal(a.materials[0].unused,4);assert.equal(a.materials[0].add,2);
  assert.equal(a.materials[1].add,2);
  const b=E.processingPlan(recipe,{...process,lines:40},159);
  assert.equal(E.groupLoads(b.first.rows).length,1);assert.equal(b.surplus,1);
});
test("구버전 JSON과 시세 원본을 보존하고 잘못된 등급 수량을 차단한다",()=>{
  const old=JSON.parse(JSON.stringify(s));
  delete old.processing;delete old.fleet.process.levels;
  old.prices["커피"].market=999;old.inv["라벤더"]=123;S.check(old);
  assert.equal(old.processing.qty,1);assert.deepEqual(old.fleet.process.levels,{});
  assert.equal(old.prices["커피"].market,999);assert.equal(old.inv["라벤더"],123);
  old.processing.mixes["라벤더 티"]={"라벤더":[1,1,1]};assert.throws(()=>S.check(old));
  old.processing.mixes["라벤더 티"]={"라벤더":[0,1,1]};old.fleet.process.levels["라벤더 티"]=11;
  assert.throws(()=>S.check(old));old.fleet.process.levels["라벤더 티"]=10;
  S.restore(JSON.parse(JSON.stringify(old)));assert.equal(S.data.processing.mixes["라벤더 티"]["라벤더"][2],1);
  S.restore(structuredClone(s));
});
test("207종의 시세표 거래 유형과 개당 가격을 NPC·수동 시세와 분리한다",()=>{
  require("../src/data/market.js");
  const records=global.MV_MARKET;
  assert.equal(Object.keys(records).length,207);
  for(const [id,r] of Object.entries(records)){
    assert(map.has(id));assert(Number.isInteger(r.price)&&r.price>=0);
    assert(E.positiveInt(r.count)&&r.count<=30);
    assert(["일반","상급","레어","에픽","유니크","각인"].includes(r.kind));
  }
  assert.equal(records["커피"].price,217);assert.equal(records["커피"].count,13);
  assert.equal(records["라벤더 티"].kind,"각인");assert.equal(s.prices["라벤더 티"].sell,6650);
  assert.equal(records["스프링클러 III"].price,2616904);
  assert.equal(s.prices["스프링클러 III"].market,4113333);
});

test("붙여넣은 주문은 줄 번호와 단위, 등급, 단가를 보존한다",()=>{
  const rows=E.parseOrderLines("스프링쿨러 3 × 15개에 총 3천만 C\n\n모터 0개\n레드스톤 107만개 개당 20원\n기계부품 2,304개에 18,777,600원",s.items);
  assert.deepEqual(rows.map(x=>x.line),[1,3,4,5]);
  assert.equal(rows[0].order.item,"스프링클러 III");
  assert.equal(E.unitPrice(rows[0].order),2000000);
  assert.ok(rows[1].error);
  assert.equal(E.revenue(rows[2].order),21400000);
  assert.equal(E.unitPrice(rows[3].order),8150);
  assert.equal(E.parseLine("모터 3셋 8개 12만",s.items).qty,200);
  assert.equal(E.parseLine("스프링쿨러3x5개 1,150만",s.items).qty,5);
  assert.equal(E.parseMoney("0.29백"),29);
  assert.equal(E.parseMoney("1.00000001억"),100000001);
  for(const invalid of ["모터 2개 개당", "모터 1,00 3만", "모터 1개 2만 3만","모터 1개 6,00만","모터 1개 3 000","모터 3세트 + 8개(208개)"])
    assert.throws(()=>E.parseLine(invalid,s.items),invalid);
  assert.throws(()=>E.parseMoney("0.1원"));
});
test("모든 품목의 세트 표시를 주문과 재고로 다시 읽는다",()=>{
  for(const qty of [0,1,63,64,65,200,2304,1070000])assert.equal(E.parseQuantity(E.sets(qty)),qty);
  const lines=s.items.map(({id})=>id+" × "+E.sets(2089));
  const stocks=E.parseStockLines(lines.join("\n"),s.items);
  const orders=E.parseOrderLines(lines.map(l=>l+" 개당 250C").join("\n"),s.items);
  assert.equal(stocks.length,s.items.length);
  s.items.forEach(({id},i)=>{
    assert.deepEqual([stocks[i].item,stocks[i].qty],[id,2089],id);
    assert.deepEqual([orders[i].order?.item,orders[i].order?.qty],[id,2089],id);
    assert.equal(E.revenue(orders[i].order),522250);
  });
});
test("재고 일괄 입력에서 더하기와 교체, 중복·음수·수량 누락을 구분한다",()=>{
  const inv={"모터":99,"재료통 IV":5};
  const lines="모터 3셋 + 8개\n재료통4 0개\n구리원석107만개\n모터 3\n레드스톤 -1개\n재료통 4";
  const set=E.parseStockLines(lines,s.items,inv),add=E.parseStockLines(lines,s.items,inv,true);
  assert.deepEqual(set.slice(0,3).map(r=>r.after),[200,0,1070000]);
  assert.deepEqual(add.slice(0,3).map(r=>r.after),[299,5,1070000]);
  assert.ok(set.slice(3).every(r=>r.error));
  assert.deepEqual(inv,{"모터":99,"재료통 IV":5});
  for(const q of ["3세트(193개)","-1","0.5","1,50","1,2세트+3개","9007199254740992"])assert.throws(()=>E.parseQuantity(q));
});
test("재배 알리미 두 주문에서 토양 탐침의 전기선 준비는 해당 경로 144개에만 적용한다",()=>{
  const id="재배 알리미 III",path=JSON.stringify([id,"토양 탐침","전기선"]);
  const first={...order(id,5,"A"),stageStock:{[path]:144}},second=order(id,5,"B");
  const combined=E.orderPlans([first,second],map,{});
  const a=combined.jobs.get("A"),b=combined.jobs.get("B");
  assert.equal(a.nodes.get("토양 탐침").need,36);
  assert.equal(a.stages.byKey.get(path).missing,0);
  assert.equal(a.stages.byKey.get(path).need,144);
  assert.deepEqual([a.nodes.get("전기선").need,a.nodes.get("전기선").missing],[528,384]);
  assert.equal(b.nodes.get("전기선").missing,528);
  assert.equal(combined.nodes.get("전기선").missing,912);
  assert.equal(E.usedSupplies(combined)["전기선"],144);
});
test("직접 수급과 구매 비용을 구분해 보유 재료를 한 번만 차감한다",()=>{
  const q=E.createQuotes(map,{"모터":{sell:90,sellCertainty:"확인"},"레드스톤":{buy:8,sell:5,buyCertainty:"확인",sellCertainty:"확인"}});
  const args=[180,{"모터":1},{"레드스톤":10},{"레드스톤":2},q];
  const buy=E.financial(...args),gather=E.financial(...args,true);
  assert.deepEqual([buy.buy.value,buy.held.value,buy.cost,buy.net,buy.gain,buy.rate,buy.cashRate],[80,10,90,100,90,100,125]);
  assert.deepEqual([gather.buy.value,gather.held.value,gather.cost,gather.net,gather.gain,gather.cashRate],[0,60,60,180,120,null]);
  assert.equal(gather.gathered.value,50);
  assert.equal(gather.stock.value,10);
});
test("미확인 수치와 다른 등급의 시세가 가격 공란을 대신하지 않는다",()=>{
  const prices={"커피":{buy:0,buyCertainty:"미확인",market:99,marketCertainty:"미확인"},"다이아몬드":{sell:0,sellCertainty:"미확인"},"다이아몬드 블록":{sell:1575,sellCertainty:"확인"}};
  const no=E.createQuotes(map,prices);
  assert.equal(no.buy("커피").value,null);
  assert.equal(no.sell("다이아몬드").value,null);
  const withAvg=E.createQuotes(map,prices,{market:global.MV_MARKET,blockEstimate:true});
  assert.deepEqual(withAvg.buy("커피"),{value:217,estimated:true,missing:[]});
  assert.equal(withAvg.buy("라벤더 티").value,null);
  assert.deepEqual(withAvg.sell("다이아몬드"),{value:175,estimated:true,missing:[]});
  assert.equal(prices["커피"].market,99);
});

test("가공품 재료 등급별 이득과 추천은 설정을 바꾸지 않고 부족한 단가를 구별한다",()=>{
  const state=structuredClone(s),prefs=state.processing;
  const before=structuredClone(prefs),a=analyze(state);
  const choices=E.compareInputGrades(state,map,a);
  assert.deepEqual(choices.map(c=>c.active),[true,false,false]);
  [1930,-395,-2620].forEach((n,i)=>near(choices[i].value.gain,n));
  assert.deepEqual(prefs,before);
  state.prices["라벤더"].sellHighCertainty="미확인";
  const best=E.bestQualityMix(state,map,analyze(state));
  assert.equal(best.partial,true);near(best.value.gain,1930);
  assert.equal(E.compareInputGrades(state,map,analyze(state))[1].value.gain,null);
  prefs.costs["라벤더"]=[null,1000,null];
  assert.deepEqual(E.bestQualityMix(state,map,analyze(state)).mixes["라벤더"],[0,2,0]);
  assert.deepEqual(E.compareInputGrades(state,map,analyze(state,"커피")),[]);
});
test("자동 제작대가 1회 배합조차 담을 수 없으면 시간당 이득을 산출하지 않는다",()=>{
  const state=structuredClone(s),process=state.fleet.process;
  process.capacity=1;
  const a=analyze(state),p=E.processingPlan(map.get(a.id),process,512);
  assert.deepEqual([a.blocked,a.duration,a.hourly,p.blocked,p.duration,p.refills],[true,null,null,true,null,null]);
  process.automatic=false;
  assert.equal(analyze(state).blocked,false);
  assert.equal(E.processingPlan(map.get(a.id),process,512).refills,0);
});
test("가공품 전체에서 라인 수와 목표량 경계가 바뀌어도 재료·잔여·보충 횟수가 일치한다",()=>{
  for(const recipe of s.items.filter(r=>r.station==="가공대")){
    const unit=E.sum(Object.values(recipe.inputs));
    for(const lines of [1,2,40]){
      const process={...s.fleet.process,lines,capacity:3*unit+unit-1};
      const max=3*lines*recipe.out;
      for(const goal of [1,max-1,max,max+1,max*3+1]){
        const p=E.processingPlan(recipe,process,goal);
        assert.equal(p.refills,Math.ceil(goal/max)-1,recipe.id);
        assert.equal(p.made,recipe.out*Math.ceil(goal/recipe.out));
        assert.ok(p.surplus>=0&&p.surplus<recipe.out);
        assert.equal(p.first.made,Math.min(p.made,max));
        assert.ok(p.first.rows.every(r=>r.occupied<=process.capacity));
        for(const r of p.materials){
          assert.equal(r.loaded+r.add-r.left,r.need);
          assert.equal(r.need,r.n*p.runs);
        }
        assert.equal(E.sum(E.groupLoads(p.first.rows).map(g=>g.to-g.from+1)),lines);
        assert.equal(p.duration,E.processSeconds(recipe,process,Math.ceil(p.runs/lines)));
      }
    }
  }
});
require("../src/core/minerals.js");
test("광물 판매는 실제 인벤토리 36칸과 한 번 3초를 기준으로 마지막 짐까지 올림한다",()=>{
  const ore="구리 원석",one=E.mineralSale({[ore]:2304},s.prices);
  assert.deepEqual([one.capacity,one.total,one.visits,one.duration,one.ranked[0].last],[2304,46080,1,3,2304]);
  const a=E.mineralSale({[ore]:1406838},s.prices);
  assert.deepEqual([a.total,a.visits,a.duration,a.mixed],[28136760,611,1833,611]);
  assert.equal(E.mineralSale({"레드스톤":1070000},s.prices).known,21400000);
  assert.equal(E.mineralItems.length,26);
  assert.ok(E.mineralItems.every(id=>map.has(id)));
});
test("단가가 높은 소량의 광물과 한 번에 가장 많이 받을 광물을 구분한다",()=>{
  const a=E.mineralSale({"구리 원석":2304,"에메랄드":1},s.prices);
  assert.deepEqual([a.highest.id,a.bestTrip.id,a.bestTrip.first],["에메랄드","구리 원석",46080]);
  const qty={"구리 원석":1,"레드스톤":1,"철 원석":1};
  const b=E.mineralSale(qty,s.prices,{slots:2,seconds:1.5});
  assert.deepEqual([b.visits,b.duration,b.mixed,b.minDuration],[3,4.5,2,3]);
  const c=E.mineralSale(qty,s.prices,{slots:1});
  assert.equal(c.mixed,3);
});
test("미확인 광물도 인벤토리 칸을 쓰며 명시적으로 선택해야 다이아몬드를 환산한다",()=>{
  const qty={"구리 원석":2304,"다이아몬드":9};
  const a=E.mineralSale(qty,s.prices);
  assert.deepEqual([a.total,a.known,a.missing,a.mixed],[null,46080,["다이아몬드"],2]);
  const b=E.mineralSale(qty,s.prices,{estimate:true});
  assert.equal(b.total,46080+1575);assert.equal(b.approximate,true);
  const c=E.mineralSale(qty,{...s.prices,"다이아몬드":{sell:185,sellCertainty:"확인"}},{estimate:true});
  assert.equal(c.total,46080+9*185);assert.equal(c.approximate,false);
  for(const opts of [{slots:0},{slots:37},{slots:1.1},{seconds:0},{seconds:-1}])assert.throws(()=>E.mineralSale(qty,s.prices,opts));
  for(const n of [-1,0.1,Infinity,Number.MAX_SAFE_INTEGER])assert.throws(()=>E.mineralSale({"레드스톤":n},s.prices));
});

test("판매가 대입은 지정한 수량만 팔고 전체 제작비와 직접 설정한 수수료를 반영한다",()=>{
  const coffee=analyze(s,"커피"),ref=E.saleOffer(coffee,217);
  assert.deepEqual([ref.gain,ref.cost,ref.fee,ref.net,ref.breakEven],[17,200,0,217,200]);
  const a={qty:3,made:4,runs:2,cost:500,revenue:1200,recipe:{out:2}};
  const o=E.saleOffer(a,750,5);
  assert.deepEqual([o.gross,o.fee,o.net,o.gain,o.extra,o.breakEven,o.npcDiff],[2250,112.5,2137.5,1137.5,1,351,337.5]);
  near(o.rate,113.75);
  assert.equal(E.saleOffer({...a,cost:0},90).rate,null);
  assert.equal(E.saleOffer({...a,cost:null},200).gain,null);
  assert.equal(E.saleOffer({...a,revenue:null},200).npcDiff,null);
  for(const f of [-1,100,Infinity])assert.throws(()=>E.saleOffer(a,1000,f));
  for(const n of [-1,NaN,Number.MAX_SAFE_INTEGER])assert.throws(()=>E.saleOffer(a,n));
});
test("세공품의 특정 등급으로 판매를 가정해도 NPC 예상액과 순위 계산은 그대로다",()=>{
  const id="초심의 반지",a=analyze(s,id),q=global.MV_MARKET[id];
  assert.equal(q.kind,"레어");assert.equal(a.revenue,null);
  assert.equal(E.saleOffer(a,q.price).gain,704648);
  assert.equal(analyze(s,id).gain,null);
  assert.equal(E.createQuotes(map,s.prices,{market:global.MV_MARKET}).buy(id).value,null);
});

test("기본 품목과 가공대 아이콘이 모두 실제 이미지로 연결된다",()=>{
  const fs=require("node:fs"),path=require("node:path");
  require("../src/data/icons.js");
  for(const id of [...map.keys(),"가공대"]){
    const ref=global.MV_ICONS[id]||global.MV_VANILLA_ICONS?.[id];
    assert.match(ref,/^assets\/items\/.+\.png$/,id);
    const file=path.join(__dirname,"..",ref);
    const png=fs.readFileSync(file);
    assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10],ref);
    assert.ok(png.readUInt32BE(16)>0&&png.readUInt32BE(20)>0,id);
  }
});
test("공유용 파일은 외부 스크립트·스타일·이미지 없이 실행하도록 묶고 다른 파일을 덮어쓰지 않는다",()=>{
  const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
  const {build}=require("../scripts/build-offline.cjs");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"minevalley-"));
  const file=path.join(dir,"마인밸리 공방.html");
  try{
    const {target,assets,scripts}=build(dir);
    assert.equal(target,file);
    assert.ok(assets>=358);
    const html=fs.readFileSync(target,"utf8");
    assert.doesNotMatch(html,/<script\b[^>]*\bsrc=|<link\b[^>]*stylesheet|["']assets\/items\//i);
    assert.equal([...html.matchAll(/<script>/g)].length,scripts);
    assert.match(html,/data:image\/webp;base64,/);
    assert.match(html,/data:image\/png;base64,/);
    assert.equal(build(dir).bytes,Buffer.byteLength(html));
    fs.writeFileSync(file,"개인 메모");
    assert.throws(()=>build(dir),/같은 이름/);
    assert.equal(fs.readFileSync(file,"utf8"),"개인 메모");
  }finally{
    if(fs.existsSync(file))fs.unlinkSync(file);
    fs.rmdirSync(dir);
  }
});
test("시세 기록 325개는 품목, 등급, 각인별로 유일하며 실제 거래 범위를 벗어나지 않는다",()=>{
  const records=global.MV_GRADE_TRADES;
  assert.equal(records.length,325);
  assert.equal(new Set(records.map(t=>[t.id,t.grade,t.effect].join("|"))).size,records.length);
  assert.equal(records.filter(t=>t.effect).length,132);
  assert.equal(records.filter(t=>t.count===1).length,100);
  assert.equal(records.filter(t=>!t.price).length,1);
  for(const r of records){
    assert.ok(r.min>=0&&r.min<=r.price&&r.price<=r.max,r.id);
    assert.ok([r.price,r.min,r.max,r.count].every(Number.isSafeInteger),r.id);
    assert.ok(r.count>=1&&r.count<=30&&Object.hasOwn(E.marketFields,r.grade),r.id);
    assert.equal(r.kind,r.effect?"각인":r.grade);
    assert.equal(r.date,"2026-12-27");
    assert.match(r.last,/^\d\d-\d\d \d\d:\d\d$/);
  }
});
test("전날 시세는 빠진 등급만 보완하고, 일반 커피와 각인 가격은 합치지 않는다",()=>{
  assert.equal(E.marketIds.length,209);
  assert.equal(E.marketIds.flatMap(E.tradesFor).length,419);
  assert.deepEqual(E.marketIds.filter(id=>!map.has(id)).sort(),["가공품 세트","오로라꽃"]);
  for(const id of E.marketIds){
    const group=E.tradesFor(id);
    assert.equal(group.length,new Set(group.map(t=>t.at)).size);
    assert.equal(group.length,new Set(group.map(t=>t.kind+"|"+t.effect)).size);
    for(const t of group)if(!t.effect)assert.equal(E.tradeFor(id,t.grade),t);
  }
  assert.equal(E.tradeFor("커피").date,"2026-12-26");
  assert.equal(E.ordinaryTrades["커피"].price,217);
  assert.equal(E.tradeFor("와인").date,"2026-12-27");
  assert.equal(E.tradeFor("와인").count,30);
  assert.equal(E.tradesFor("라벤더 티").length,11);
  for(const id of ["라벤더 티","초심의 반지","믹스드 그릴"]){
    assert.equal(E.ordinaryTrades[id],undefined);
    assert.equal(E.marketQuote(s,id),null);
  }
  assert.ok(Object.values(E.ordinaryTrades).every(t=>t.kind==="일반"&&!t.effect&&t.price>0));
  assert.equal(E.marketQuote(s,"커피","각인"),null);
  assert.equal(E.marketQuote(s,"커피","알 수 없음"),null);
});
test("와인 일반 재료와 Lv.1 기준으로 품질 확률과 실수령액을 계산하고 판매 수수료를 분리한다",()=>{
  const state=S.initial(),p=state.processing;
  const npc=analyze(state,"와인");
  assert.deepEqual([npc.cost,npc.revenue,npc.gain,npc.marketRevenue],[7060,9620,2560,12245]);
  p.channel="market";
  const market=analyze(state,"와인");
  assert.deepEqual(market.tiers.map(t=>t.price),[10686,15729,16651]);
  assert.deepEqual(market.tiers.map(t=>t.gain),[3626,8669,9591]);
  assert.deepEqual(market.tiers.map(t=>t.chance),[.7,.25,.05]);
  assert.equal(market.gain,5185);
  near(market.rate,5185/7060*100);
  p.fee=5;
  const fees=analyze(state,"와인");
  near(fees.marketRevenue,11632.75);
  near(fees.gain,4572.75);
  assert.equal(fees.npcRevenue,9620);
  near(E.saleOffer(fees,12000,5).npcDiff,12000*.95-9620);
  p.channel="npc";
  assert.equal(analyze(state,"와인").gain,2560);
  assert.equal(state.prices["와인"].market,undefined);
});
test("높은 쪽은 품질별로 수수료를 뺀 가격을 비교하고 다른 등급을 대신 쓰지 않는다",()=>{
  const state=S.initial(),p=state.processing;
  p.channel="market";
  const coffee=analyze(state,"커피");
  assert.deepEqual(coffee.missingGrades,["상급","최상급"]);
  assert.deepEqual([coffee.revenue,coffee.gain,coffee.rate,coffee.hourly],[null,null,null,null]);
  assert.equal(coffee.tiers[0].gain,17);
  assert.equal(analyze(state,"커피",{...p,mode:"other"}).gain,17);
  p.channel="best";
  near(analyze(state,"커피").revenue,176.4);
  assert.deepEqual(analyze(state,"커피").tiers.map(t=>t.user),[true,false,false]);
  p.fee=18;
  const a=analyze(state,"와인");
  assert.deepEqual(a.tiers.map(t=>t.user),[false,true,true]);
  near(a.revenue,8850*.7+15729*.82*.25+16651*.82*.05);
  assert.ok(a.revenue>Math.max(a.npcRevenue,a.marketRevenue));
});
test("소수 거래를 끄거나 0 C 기록을 발견하면 평균 단가로 자동 계산하지 않는다",()=>{
  const state=S.initial(),p=state.processing;
  p.channel="market";
  const egg=analyze(state,"계란 후라이");
  assert.equal(egg.tiers[2].market.count,4);
  assert.equal(egg.thinSample,true);
  near(egg.revenue,2983.75);
  p.minTrades=5;
  const filtered=analyze(state,"계란 후라이");
  assert.deepEqual(filtered.missingGrades,["최상급"]);
  assert.equal(filtered.gain,null);
  assert.equal(E.tradeFor("계란 후라이","최상급").price,3257);
  const mix=analyze(state,"믹스드 그릴");
  assert.equal(mix.tiers[0].price,null);
  assert.equal(E.tradeFor("믹스드 그릴").price,0);
  p.channel="best";
  const best=analyze(state,"계란 후라이");
  near(best.revenue,1807*.7+6224*.25+375*.05);
  assert.equal(best.thinSample,false);
});
test("등급별 저장 가격은 거래 평균에 우선하며 미확인과 삭제는 원래 기록으로 되돌린다",()=>{
  const state=S.initial(),wine=state.prices["와인"];
  state.processing.channel="market";
  wine.marketHigh=30000;
  wine.marketHighCertainty="확인";
  wine.marketHighChecked="2026-12-20";
  assert.equal(E.marketQuote(state,"와인","상급",5).manual,true);
  near(analyze(state,"와인").gain,5185+(30000-15729)*.25);
  assert.equal(E.tradeFor("와인","상급").price,15729);
  wine.marketHighCertainty="미확인";
  assert.equal(analyze(state,"와인").gain,5185);
  wine.marketHigh=null;
  assert.equal(E.marketQuote(state,"와인","상급").price,15729);
  assert.equal(E.marketQuote(state,"스프링클러 III").price,2616904);
  state.prices["스프링클러 III"].market=3200000;
  assert.equal(E.marketQuote(state,"스프링클러 III").price,3200000);
});
test("세공 등급은 해당 등급을 얻은 경우에만 이득을 표시하고 기대 이득을 만들지 않는다",()=>{
  const state=S.initial(),p=state.processing;
  p.channel="market";
  const ring=analyze(state,"초심의 반지");
  assert.deepEqual(ring.rarities.map(t=>t.price),[708533,1217777,1774999,6000000]);
  assert.deepEqual(ring.rarities.map(t=>t.name),E.rarities);
  assert.ok(ring.rarities.every(t=>t.chance===null));
  assert.deepEqual([ring.cost,ring.gain,ring.hourly,ring.marketRevenue],[3885,null,null,null]);
  assert.equal(ring.rarities[0].gain,704648);
  p.fee=5;p.minTrades=5;
  const subset=analyze(state,"초심의 반지");
  near(subset.rarities[0].gain,708533*.95-3885);
  assert.equal(subset.rarities[3].gain,null);
  const price=state.prices["초심의 반지"]||={};
  price.marketLegend=4000000;
  near(analyze(state,"초심의 반지").rarities[3].gain,4000000*.95-3885);
  assert.equal(analyze(state,"초심의 반지").gain,null);
});
test("재료 시세는 같은 등급만 쓰고 직접 입력한 매입가는 0 C도 허용한다",()=>{
  const state=S.initial(),p=state.processing;
  p.basis="market";
  assert.equal(analyze(state,"라벤더 티").cost,9698);
  assert.equal(analyze(state,"초심의 반지").cost,66669);
  p.grade=1;
  assert.equal(analyze(state,"라벤더 티").cost,null);
  p.costs["라벤더"]=[null,0,null];
  assert.equal(analyze(state,"라벤더 티").cost,0);
  assert.equal(analyze(state,"라벤더 티").rate,null);
  p.grade=0;
  assert.equal(analyze(state,"와인").cost,null);
  p.costs["설탕"]=[25,null,null];
  assert.equal(analyze(state,"와인").cost,4*3285+2*25);
});
test("투입 재료 비교와 추천 배분에도 판매 기준과 수수료를 적용한다",()=>{
  const state=S.initial(),p=state.processing;
  p.channel="market";
  const a=analyze(state,"와인"),rows=E.compareInputGrades(state,map,a);
  [5185,2610.6,36.2].forEach((n,i)=>near(rows[i].value.gain,n));
  const best=E.bestQualityMix(state,map,a);
  assert.equal(best.value.gain,5185);
  assert.deepEqual(best.mixes,{"포도":[4,0,0]});
  p.fee=5;
  near(E.bestQualityMix(state,map,analyze(state,"와인")).value.gain,4572.75);
  assert.equal(E.bestQualityMix(state,map,analyze(state,"라벤더 티")),null);
});
test("가공 판매 설정은 기존 백업에서 기본값으로 시작하고 잘못된 입력을 거부한다",()=>{
  const state=S.initial(),p=state.processing;
  delete p.fee;delete p.channel;delete p.minTrades;
  state.inv["레드스톤"]=2304;
  S.check(state);
  assert.deepEqual([p.channel,p.fee,p.minTrades,state.inv["레드스톤"]],["npc",0,1,2304]);
  Object.assign(p,{channel:"best",fee:3.25,minTrades:5,basis:"market"});
  state.prices["커피"].marketTop=1000;
  S.check(JSON.parse(JSON.stringify(state)));
  for(const [key,value] of [["channel","x"],["minTrades",2],["fee",-1],["fee",100],["fee",NaN]]){
    assert.throws(()=>S.check({...state,processing:{...p,[key]:value}}));
  }
  state.prices["커피"].marketTop=-2;
  assert.throws(()=>S.check(state));
});
console.log(passed+"개 검증 통과");
