(function(W){
  "use strict";
  const {E,S,v,ic,esc,btn,iconBtn,itemPic,number,money,rate,time,tag,select,lab,input,fieldNum,panelHead,empty,lead,row,submit,actions,forms,changes,views,calc,dialog,close,navigate,render,change,asInt,maybeNum}=W;
  const sorts=[["hourly","시간당 이득"],["gain","1회 이득"],["rate","이득률"],["revenue","기대 판매액"],["cost","재료비 낮은 순"]];
  const browse={q:"",group:"all",sort:"hourly",filter:"all",top:0};
  const category=id=>S.processingGroups.find(x=>x.group===id)?.label||id;
  const percent=n=>number(n*100,2)+"%";
  const signed=n=>E.finite(n)?`<span class="${n>0?"gain-up":n<0?"gain-down":""}">${Math.abs(n-Math.round(n*100)/100)>1e-7?"약 ":""}${n>0?"+":""}${number(n,2)} C</span>`:"단가 필요";
  const mult=(a,b)=>E.finite(a)?a*b:null;
  const choices=Array.from({length:10},(_,i)=>[i+1,"Lv."+(i+1)]);
  const current=()=>E.processingValue(S.data,calc().map,calc().map.get(S.data.processing.item));
  let rankingCache=null, revision=null;
  function rankingValues(){
    if(revision!==S.data){
      const map=calc().map;
      rankingCache=S.data.items.filter(i=>i.station==="가공대").map(item=>E.processingValue(S.data,map,item,S.data.processing,{qty:1}));
      revision=S.data;
    }
    return rankingCache;
  }
  const conditional=a=>a.rarities.some(t=>t.market)&&a.revenue===null&&E.finite(a.cost);
  const needsPrice=a=>a.gain===null&&!conditional(a);
  function rankBody(){
    const key=browse.sort,query=E.normalizeName(browse.q),fav=new Set(S.data.favorites);
    const entries=rankingValues().filter(a=>{
      if(browse.group!=="all"&&a.recipe.group!==browse.group)return false;
      if(browse.filter==="star"&&!fav.has(a.id))return false;
      if(browse.filter==="quotes"&&E.tradesFor(a.id).filter(r=>!r.effect&&r.price>0).length<2)return false;
      if(browse.filter==="profit"&&!(a.gain>0))return false;
      if(browse.filter==="missing"&&!needsPrice(a))return false;
      if(browse.filter==="complete"&&(!a.graded||!a.tiers.every(t=>t.market)))return false;
      if(!query)return true;
      return [a.id,...(a.recipe.aliases||[]),...Object.keys(a.recipe.inputs)].some(id=>E.normalizeName(id).includes(query));
    }).sort((a,b)=>{
      const va=a[key],vb=b[key];
      if(E.finite(va)!==E.finite(vb))return E.finite(va)?-1:1;
      return (key==="cost"?va-vb:vb-va)||a.id.localeCompare(b.id,"ko");
    });
    const suffix=key==="hourly"?"/h":"";
    const position=entries.findIndex(a=>a.id===S.data.processing.item);
    const items=entries.map((a,i)=>{
      const isSelected=a.id===S.data.processing.item;
      const desc=E.finite(a[key])?(key==="rate"?rate(a.rate):key==="cost"||key==="revenue"?money(a[key]):(key==="hourly"?signed(Math.round(a[key])):signed(a[key]))+suffix):conditional(a)?"등급별 확인":a.required.length?"단가 필요":a.blocked?"용량 부족":"계산 대기";
      return `<button type="button" class="rank-item" data-a="analyze" data-id="${esc(a.id)}" aria-pressed="${isSelected}">
        <span class="rank-index">${E.finite(a[key])?i+1:"–"}</span>${itemPic(a.id)}
        <span class="rank-name"><b>${esc(a.id)}${fav.has(a.id)?ic("star"):""}</b><small>${esc(category(a.recipe.group))} · Lv.${a.level}${a.thinSample?" · 거래 적음":""}${a.approx?" · 추정":""}</small></span>
        <strong>${desc}</strong></button>`;
    }).join("");
    return `<div class="rank-count"><b>${entries.length}종</b>${position>=0?btn(E.finite(entries[position][key])?"선택 "+(position+1)+"위":"선택 품목","jumpRank","","link-btn"):""}<span>${entries.filter(a=>a.gain>0).length}종 이득 · ${entries.filter(needsPrice).length}종 단가 필요${entries.some(conditional)?" · "+entries.filter(conditional).length+"종 등급별":""}</span></div>
    <div class="rank-scroll" tabindex="0" role="region" aria-label="가공품 순위">${items||empty("맞는 가공품이 없어요.","품목명이나 재료로 다시 찾아보세요.","search")+btn("필터 초기화","resetRank","","btn tiny")}</div>`;
  }
  function ranking(){
    const groups=[["all","전체"],...S.processingGroups.map(g=>[g.group,g.label])];
    return `<section id="recipe-ranking" class="panel analysis-rank">
      ${panelHead("list","가공품 비교",btn("초기화","resetRank","","link-btn"))}
      <div class="rank-controls">
      <label class="search-box">${ic("search")}<input type="search" id="rank-search" aria-label="가공품 또는 재료 검색" value="${esc(browse.q)}" placeholder="품목이나 재료 검색"></label>
      <div class="rank-tabs" role="group" aria-label="가공 분류">${groups.map(([key,label])=>`<button type="button" data-a="rankGroup" data-id="${esc(key)}" aria-pressed="${browse.group===key}">${esc(label)}</button>`).join("")}</div>
      <div class="rank-filters">${select("sort",sorts,browse.sort,'data-change="rankFilter" aria-label="가공 순위 기준"')}${select("filter",[["all","전부 보기"],["profit","이득만"],["star","즐겨찾기"],["missing","단가 필요"],["quotes","등급 기록 2종 이상"],["complete","세 품질 시세 있음"]],browse.filter,'data-change="rankFilter" aria-label="가공 순위 필터"')}</div></div>
      <div id="rank-body">${rankBody()}</div>
      <p class="rank-note">${channels[S.data.processing.channel]} · 품목별 숙련과 재료 설정 · 1라인</p></section>`;
  }
  function selector(a){
    const p=S.data.processing,fav=S.data.favorites.includes(a.id);
    return `<div class="analysis-title">
      <div class="inspect-title">
      <button type="button" data-a="processPicker" class="inspect-item" aria-label="가공품 변경. 현재 ${esc(a.id)}">
        ${itemPic(a.id,"lg")}<span><small>${esc(category(a.recipe.group))} · 1회 생산 ${E.sets(a.recipe.out)}${a.recipe.certainty==="확인"?"":" · "+esc(a.recipe.certainty)}</small><b>${esc(a.id)} ${ic("down")}</b></span>
      </button>${iconBtn(fav?"즐겨찾기 해제":"즐겨찾기 추가","favorite",a.id,"star",fav?"on":"")}</div>
      <div class="inspect-settings">
        ${lab("레시피 숙련",select("level",choices,a.level,'data-change="processField"'))}
        ${lab("제작 조건",a.graded?select("mode",[["normal","추가 행동 없음"],["success","행동 성공"],["other","가공사 아님"]],p.mode,'data-change="processField"'):'<span class="fixed-quality">단일 단가 기준</span>')}
      </div>
    </div>`;
  }
  const channels={npc:"NPC 판매",market:"유저 시세",best:"높은 쪽"};
  function saleControls(a){
    const p=S.data.processing;
    return `<div class="sale-policy">
      <div class="market-modes" role="group" aria-label="가공품 판매 기준">
      ${Object.entries(channels).map(([key,label])=>`<button type="button" data-a="saleChannel" data-id="${key}" aria-pressed="${a.channel===key}">${label}</button>`).join("")}
      </div>
      ${btn("수수료 "+number(a.fee,2)+"% · "+(p.minTrades===5?"5건 이상":"전체 거래"),"salePolicy","","btn tiny","sliders")}
    </div>`;
  }
  function marketPrice(a,t){
    const record=E.tradeFor(a.id,t.name),quote=t.market;
    if(!quote){
      return `<span class="grade-no-price">${record?.price===0?"0 C · 제외":record?record.count+"건 · 제외":"미확인"}</span>`;
    }
    const label=quote.manual?"저장 시세":quote.count+"건"+(quote.count<5?" · 적음":"");
    return `<button type="button" data-a="trySale" data-grade="${esc(t.name)}" data-sample="${esc(quote.at||"")}" class="trade-value" aria-label="${esc(t.name)} ${money(quote.price)} 판매가 대입">
      <b>${money(quote.price)}</b><small class="${quote.count<5?"few-trades":""}">${label}</small>
      ${a.fee&&t.chance!==null?`<small class="net-price">실수령 ${money(t.net)}</small>`:""}
    </button>`;
  }
  function gradeGain(t){
    return `<b class="grade-return">${E.finite(t.gain)?signed(t.gain):"—"}<small>${E.finite(t.rate)?rate(t.rate):""}</small></b>`;
  }
  function rarityOutcomes(a){
    return `<div class="analysis-outcomes variant-outcomes">
      <div class="result-heading"><h3>세공 등급별 이득 <small>해당 등급으로 판매 시</small></h3>
        ${btn("등급 단가 수정","marketEditor",a.id,"link-btn","edit")}</div>
      <div class="rarity-line tier-label"><span>등급</span><span>개당 시세</span><span>실수령 / 회</span><span>이득 / 회</span></div>
      ${a.rarities.map((t,i)=>`<div class="rarity-line rarity-${i}">
        <b><i class="grade-mark"></i>${t.name}</b>
        <div>${marketPrice(a,t)}</div><span>${t.amount===null?"—":money(t.amount)}</span>${gradeGain(t)}
      </div>`).join("")}
      <p class="note">등급별 등장 확률을 몰라 이 시세는 기대 이득과 순위에서 제외해요. 금액을 누르면 해당 등급으로 전량 판매할 때의 이득을 볼 수 있어요.${a.fee?" 유저 판매 수수료 "+number(a.fee,2)+"%를 뺀 금액이에요.":""}</p>
      ${a.tiers.some(t=>E.finite(t.npc.price)||t.market)?standardOutcomes(a):""}
    </div>`;
  }
  function standardOutcomes(a){
    const useMarket=a.channel!=="npc";
    return `<div class="result-heading"><h3>${a.graded?"품질별 판매 비교":"판매가 비교"} <small>1회 기준</small></h3>
      ${btn("판매가 수정",useMarket?"marketEditor":"priceEditor",a.id,"link-btn","edit")}</div>
      <div class="price-line tier-label"><span>${a.graded?"품질 · 확률":"결과"}</span><span>NPC 단가</span><span>유저 단가</span><span>이득 · 이득률</span></div>
      ${a.tiers.map((t,i)=>`<div class="price-line tier-${i}">
        <div class="grade-title"><b><i class="grade-mark"></i>${a.graded?t.name:"기본"}</b>
          ${a.graded?`<small>${percent(t.chance)}</small><div class="prob-track"><i style="width:${t.chance*100}%"></i></div>`:""}</div>
        <div class="${!t.user&&E.finite(t.npc.price)?"chosen-price":""}">${E.finite(t.npc.price)?money(t.npc.price):"미확인"}</div>
        <div class="${t.user&&t.market?"chosen-price":""}">${marketPrice(a,t)}</div>
        ${gradeGain(t)}
      </div>`).join("")}
      <div class="price-line tier-total">
        <b>${a.graded?"기대값":"합계"}${a.fee?" · 수수료 반영":""}</b>
        <span>${a.npcRevenue==null?"—":money(a.npcRevenue)}</span>
        <span>${a.marketRevenue==null?"—":money(a.marketRevenue)}</span>
        ${gradeGain(a)}
      </div>
      <p class="note">${a.channel==="best"?"품질별로 실수령액이 더 높은 곳을 선택하고, 한쪽만 있으면 그 단가를 써요.":a.channel==="market"?"확률이 있는 등급의 시세가 모두 있어야 기대값을 계산해요.":"NPC 판매 기준이에요. 유저 단가를 눌러 판매액을 미리 계산할 수 있어요."} 강조된 단가로 이득을 계산해요.${a.fee?" 유저 판매액에서 수수료 "+number(a.fee,2)+"%를 빼요.":""}${a.recipe.out>1?" 합계는 "+number(a.recipe.out)+"개 기준이에요.":""}</p>
      ${a.graded&&a.materials.some(m=>m.quality)?`<p class="note">재료 품질 점수 ${number(a.score,3)} · 기대값은 여러 번 가공했을 때의 평균이에요.</p>`:""}`;
  }
  function outcomes(a){
    return a.rarities.length?rarityOutcomes(a):`<div class="analysis-outcomes">${standardOutcomes(a)}</div>`;
  }
  function summary(a){
    const missing=a.materials.filter(m=>!E.finite(m.cost)).map(m=>m.id);
    const grades=a.missingGrades.length&&!a.rarities.length?(a.graded?a.missingGrades.join("·")+" ":"")+channels[a.channel]+" 단가":"";
    const special=a.rarities.length&&a.revenue===null,hasRarityPrice=a.rarities.some(t=>t.market);
    return `<div class="analysis-stats" aria-live="polite">
      <div><span>1회 재료비${a.extra?" + 비용":""}</span><strong>${money(a.cost)}</strong></div>
      <div><span>기대 실수령액 / 회</span><strong>${special?(hasRarityPrice?"등급별 확인":"단가 필요"):money(a.revenue)}</strong></div>
      <div><span>기대 이득 / 회</span><strong>${special&&hasRarityPrice?"확률 미확인":signed(a.gain)}</strong></div>
      <div><span>시간당 이득 · 1라인</span><strong>${E.finite(a.hourly)?signed(a.hourly):a.blocked?"용량 부족":special?"—":"계산 대기"}</strong></div>
    </div>
    ${missing.length?`<div class="analysis-missing">${ic("info")}<span>${missing.map(esc).join(", ")} 재료 단가가 필요해요.</span>${btn("재료비 입력","materialEdit",missing[0],"btn tiny")}</div>`:""}
    ${special&&!hasRarityPrice?`<div class="analysis-missing">${ic("info")}<span>적용할 수 있는 세공 등급 시세가 없어요.</span>${btn("등급 가격 입력","marketEditor",a.id,"btn tiny")}</div>`:""}
    ${grades?`<div class="analysis-missing">${ic("info")}<span>${esc(a.id)} · ${grades} 필요</span>${btn("가격 입력",a.channel==="npc"?"priceEditor":"marketEditor",a.id,"btn tiny")}
      ${a.channel==="market"&&E.finite(a.npcRevenue)?btn("NPC와 함께 비교","saleChannel","best","btn tiny"):""}</div>`:""}
    ${a.thinSample?`<div class="analysis-missing">${ic("info")}<span>거래가 5건 미만인 시세가 포함돼요.</span>${btn("거래 조건","salePolicy","","btn tiny")}</div>`:""}`;
  }
  function gradeChoices(a){
    const choices=E.compareInputGrades(S.data,calc().map,a);
    if(!choices.length)return "";
    const mixed=!choices.some(choice=>choice.active);
    return `<div class="grade-scenarios">
      <div class="result-heading"><h3>투입 등급별 이득 <small>1회 기준</small></h3>${mixed?tag("혼합 중","gold"):btn("재료별 설정","mixSettings","","link-btn","sliders")}</div>
      <div class="grade-choices" role="group" aria-label="이 품목의 재료 등급 적용">${choices.map(({name,value,active},i)=>
        `<button class="grade-choice tier-${i}" type="button" data-a="chooseInputGrade" data-id="${i}" aria-pressed="${active}">
          <span><i class="grade-mark"></i>${name} 투입</span><b>${signed(value.gain)}</b><small>원가 ${money(value.cost)}</small>
        </button>`).join("")}</div>
      <p class="note">등급을 누르면 이 품목의 등급 있는 재료에 모두 적용해요.${mixed?" 지금의 혼합 배분이 바뀌어요.":""}</p>
    </div>`;
  }
  function marketScenario(a){
    const all=E.tradesFor(a.id),records=all.filter(r=>!r.effect);
    const q=E.marketQuote(S.data,a.id,"일반",S.data.processing.minTrades);
    const engravings=all.length-records.length;
    const note=q&&E.finite(a.cost)&&!a.rarities.length?
      `<span>${a.graded?"일반 ":""}${q.label} ${money(q.price)}/개 · 1회 이득 ${signed(q.price*(1-a.fee/100)*a.recipe.out-a.cost)}</span>`:
      `<span>${a.rarities.length?"세공 등급별 판매를 가정해요.":engravings?"각인 단가는 품질별 기대값에서 제외해요.":"직접 받은 가격을 재료비와 비교하세요."}</span>`;
    return `<div class="reference-outcome">${note}<div class="head-actions">
      ${all.length?btn("거래 상세"+(engravings?" · 각인 "+engravings+"종":""),"marketInfo",a.id,"link-btn","coins"):""}
      ${btn("판매가 대입","trySale","","btn tiny","coins")}</div></div>`;
  }
  actions.saleChannel=key=>{
    if(key===S.data.processing.channel)return;
    change(s=>{s.processing.channel=key;});
    document.querySelector('.sale-policy [aria-pressed=true]')?.focus({preventScroll:true});
  };
  actions.salePolicy=()=>{
    const p=S.data.processing;
    dialog("유저 거래 조건",`<form data-form="salePolicy" class="form-stack">
      ${fieldNum("fee",p.fee,"판매 수수료율 (%)",'required min="0" max="99.99" step="0.01"')}
      <p class="note">유저 판매액에만 적용해요. 납품 주문에는 적용하지 않아요. 추가 비용에 이미 포함했다면 0%로 두세요.</p>
      <label class="check-filter"><input type="checkbox" name="minTrades" ${p.minTrades===5?"checked":""}>최근 5건 이상 거래된 시세만 계산</label>
      <p class="note">가공 수익과 시세 기준 재료비에 함께 적용해요. 직접 저장한 단가와 시세표 원본은 유지돼요. 0 C 거래 기록은 계산에서 제외해요.</p>
      <div class="form-actions">${btn("취소","close")}${submit("거래 조건 적용")}</div>
    </form>`);
  };
  forms.salePolicy=d=>change(s=>{
    s.processing.fee=maybeNum(d.get("fee"),"수수료율")??0;
    s.processing.minTrades=d.has("minTrades")?5:1;
  },"가공 수익에 거래 조건을 적용했어요.");
  function renderOffer(form){
    const a=current(),out=form.querySelector(".offer-result");
    try{
      const value=form.elements.unit.value.trim();
      const unit=/^\d+\.\d+$/.test(value)?maybeNum(value,"판매가"):E.parseMoney(value);
      if(unit===null){out.innerHTML='<p class="note">개당 가격을 넣거나 위의 기록을 선택하세요.</p>';return;}
      const fee=maybeNum(form.elements.fee.value,"수수료율")??0;
      const quote=E.saleOffer(a,unit,fee);
      const needed=a.materials.filter(m=>!E.finite(m.cost)).map(m=>m.id);
      const source=form.elements.unit.dataset.source;
      out.innerHTML=`<div class="offer-highlight">
        <span>${esc(source||"직접 입력")} · ${number(a.qty)}개 판매 시 이득</span>
        <b>${signed(quote.gain)}${E.finite(quote.rate)?" · "+rate(quote.rate):""}</b></div>
        ${row("총 판매액",money(quote.gross))}
        ${row("수수료 ("+number(fee,2)+"%)",money(quote.fee))}
        ${row("실수령액",money(quote.net))}
        ${row(number(a.runs)+"회 재료비와 추가 비용",money(quote.cost))}
        ${row("손익분기 개당가",money(quote.breakEven))}
        ${E.finite(quote.npcDiff)?row("같은 수량의 NPC 기대 판매액 대비",signed(quote.npcDiff)):""}
        ${needed.length?`<p class="warn">${esc(needed.join(", "))} 단가가 필요해요. ${btn("재료비 입력","materialEdit",needed[0],"btn tiny")}</p>`:""}
        ${quote.extra?`<p class="note">남는 ${E.sets(quote.extra)}의 판매액은 제외했어요.</p>`:""}`;
    }catch(error){out.innerHTML=`<p class="warn">${esc(error.message)}</p>`;}
  }
  actions.trySale=(_,el)=>{
    const a=current(),samples=E.tradesFor(a.id).filter(r=>r.price>0);
    const p=S.data.prices[a.id]||{},saved=Object.entries(E.marketFields).flatMap(([grade,k])=>
      E.finite(p[k])&&p[k+"Certainty"]!=="미확인"?[{price:p[k],grade,label:grade+" 저장 시세",caption:p[k+"Checked"]||"날짜 미입력"}]:[]);
    const choices=[...saved,...samples.map(r=>({...r,label:E.tradeLabel(r)+" 평균",caption:r.date+" · "+r.count+"건 · 마지막 "+r.last}))];
    const selected=choices.find(c=>el?.dataset.sample?c.at===el.dataset.sample:el?.dataset.grade&&!c.effect&&c.grade===el.dataset.grade);
    const start=selected||choices[0];
    const choice=(c,index)=>`<option value="${index}" data-value="${c.price}" data-label="${esc(c.label)}" data-caption="${esc(c.caption)}" ${c===start?"selected":""}>${esc(c.label)} · ${money(c.price)}</option>`;
    dialog(a.id+" · 유저 판매가 대입",`<form data-form="saleOffer" class="form-stack">
      <div class="item-cell">${itemPic(a.id)}<div><b>목표 ${E.sets(a.qty)}</b><p class="note">가공 ${number(a.runs)}회 · ${E.sets(a.made)} 생산${a.approx?" · 추정 포함":""}</p></div></div>
      ${choices.length?`<div class="pick-trade">
        ${lab("등급·각인별 기록",`<select name="trade" data-change="offerTrade">${choices.map(choice).join("")}</select>`)}
        ${btn("기록 대입","pickSale","","btn tiny")}
        <span class="note trade-caption">${esc(start.caption)}</span>
      </div>`:""}
      ${choices.some(c=>c.effect||c.grade!=="일반")?`<p class="note">선택한 조건으로 전량 판매하는 경우예요. 등급이 나올 확률과 실제 체결 여부는 반영하지 않아요.</p>`:""}
      <div class="form-grid">
        ${lab("개당 유저 판매가 (C)",input("unit",selected?.price??"","text",'placeholder="예) 30만" autocomplete="off"'))}
        ${fieldNum("fee",a.fee,"판매 수수료율 (%)",'min="0" max="99.99" step="0.01"')}
      </div>
      <div aria-live="polite" class="offer-result"></div>
      <p class="note">이 창에서 바꾼 값은 시세와 가공 순위에 저장되지 않아요. 추가 비용에 수수료를 포함했다면 0%로 두세요.</p>
      <div class="form-actions">${btn("계산 마치기","close","","btn primary")}</div></form>`);
    const form=document.querySelector('[data-form="saleOffer"]');
    if(selected)form.elements.unit.dataset.source=selected.label;
    renderOffer(form);
    form.elements.unit.focus({preventScroll:true});
  };
  forms.saleOffer=(_,f)=>renderOffer(f);
  actions.pickSale=(_,el)=>{
    const form=el.form,field=form.elements.unit,option=form.elements.trade.selectedOptions[0];
    field.value=option.dataset.value;
    field.dataset.source=option.dataset.label;
    form.querySelector(".trade-caption").textContent=option.dataset.caption;
    renderOffer(form);
  };
  changes.offerTrade=el=>actions.pickSale("",el);
  document.addEventListener("input",e=>{
    const form=e.target.form;
    if(form?.dataset.form!=="saleOffer"||e.isComposing)return;
    if(e.target.name==="unit")delete e.target.dataset.source;
    renderOffer(form);
  });
  function mixing(a){
    const p=S.data.processing,best=E.bestQualityMix(S.data,calc().map,a);
    const better=best&&(!E.finite(a.gain)||best.value.gain-a.gain>1e-7);
    const mixed=Object.keys(p.mixes[a.id]||{}).length;
    return `<section class="panel mix-panel">
    ${panelHead("layers","재료와 비용",btn("비용 설정","processCosts",a.id,"btn tiny","sliders"))}
    <div class="mix-content">
      <div class="mix-options">
        ${lab("재료비 기준",select("basis",[["held","보유 · NPC 판매가 우선"],["buy","구매 · NPC 구매가"],["market","시세 · 같은 등급 매입가"]],p.basis,'data-change="processField"'))}
        ${lab("전체 기본 등급",select("grade",E.grades.map((g,i)=>[i,g]),p.grade,'data-change="processField"'))}
        <label class="check-filter" ${p.basis==="market"?"hidden":""}><input type="checkbox" name="estimates" data-change="processField" ${p.estimates?"checked":""}>환산가 허용</label>
      </div>
      <p class="note">${p.basis==="market"?"같은 등급의 저장 시세나 거래 평균을 써요. 기록이 없으면 매입가를 입력하세요.":p.basis==="held"?"보유 재료는 NPC에 팔 수 있는 값으로 계산하고, 판매가가 없는 일반 재료에는 구매가를 써요.":"상점 구매가가 없는 등급은 개당 매입가를 직접 입력해 주세요."} 직접 입력한 단가가 우선이에요.${mixed?" 이 품목은 개별 배분을 사용 중이에요.":""}</p>
      ${a.materials.map(m=>`<div class="material-line">
        <div class="item-cell">${itemPic(m.id)}<div><b>${esc(m.id)}</b><small>1회 ${E.sets(m.n)}${a.runs>1?" · 총 "+E.sets(m.n*a.runs):""}</small></div></div>
        <div class="material-prices">${m.entries.map(e=>`<span>${m.quality?tag(E.grades[e.g],e.g===0?"muted":"gold"):""} ${money(e.price)} × ${number(e.count)} <small>${esc(e.label)}${e.trades?" · "+e.trades+"건":""}${e.approx?" · 추정":""}</small></span>`).join("")}</div>
        <b>${money(m.cost)}</b>
        <button type="button" data-a="materialEdit" data-id="${esc(m.id)}" class="btn tiny" aria-label="${esc(m.id)} 등급과 단가 수정">${m.quality?"등급·단가":"단가"} ${ic("edit")}</button></div>`).join("")}
      ${a.extra?row("직접 입력한 추가 비용",money(a.extra)):""}
      <div class="mix-end"><span>${mixed?btn("이 품목의 등급 배분 초기화","resetMix","","link-btn"):""}</span><b>1회 합계　${money(a.cost)}</b></div>
      ${best?`<div class="mix-tip"><div>${ic("leaf")}<b>${better?"추천 배분":"현재 배분이 가장 유리해요"}</b>${best.partial?tag("단가 있는 조합만","muted"):""}</div>
        ${better?`<p>${best.value.materials.filter(m=>m.quality).map(m=>esc(m.id)+" "+m.entries.map(e=>E.grades[e.g]+" "+e.count+"개").join(" + ")).join(" · ")}</p>
        <div><span>기대 이득 ${signed(best.value.gain)}${E.finite(a.gain)?" · 회당 "+money(best.value.gain-a.gain)+" 개선":""}</span>${btn("배분 적용","applyMix","","btn tiny primary")}</div>`:""}
        <small>입력한 단가로 1회 이득을 비교했어요. 보유 수량 제한은 적용하지 않아요.</small>
      </div>`:""}
    </div></section>`;
  }
  function targetSummary(a){
    const p=S.data.fleet.process;
    const count=E.sets(a.made);
    const tooLarge=a.blocked;
    return `<section class="panel batch-panel">
      ${panelHead("factory","목표 수량 계산",btn("투입량 계산으로","toAutoFromAnalysis",a.id,"btn primary","arrow"))}
      <div class="mix-content">
        <form data-form="analysisTarget" class="target-actions">
          ${fieldNum("qty",a.qty,"목표 수량 (개)",'min="1" max="1000000000" step="1" required')}
          ${btn("1개","setAnalysisQty","1","btn")}${btn("1세트","setAnalysisQty","64","btn")}${btn("8세트","setAnalysisQty","512","btn")}${submit("반영")}
        </form>
        <div class="batch-summary">
          <div>${row("가공 "+number(a.runs)+"회",count+" 생산")}${row("총 재료비·추가 비용",money(mult(a.cost,a.runs)))}${a.rarities.length&&a.revenue===null?row("총 이득",a.rarities.some(t=>t.market)?"등급별 판매가 대입으로 확인":"등급 단가 필요"):row("기대 실수령액",money(mult(a.revenue,a.runs)))+row("총 기대 이득",signed(mult(a.gain,a.runs)))}</div>
          <div>${row("목표 초과분",E.sets(a.made-a.qty))}${row("필요한 물",E.finite(a.recipe.water)?number(a.recipe.water*a.runs)+" 단위":"미확인")}${row("예상 시간 · "+p.lines+"라인",tooLarge?"용량 부족":time(a.duration))}${row("손익분기 실수령 단가",money(a.breakEven))}</div>
        </div>
        <p class="note">초과 생산분까지 전부 판매하는 기준이에요. ${p.automatic?"자동":"수동"} 가공 · 속도 ${number(p.speed,2)}%${p.automatic?" · 작업 간격 "+number(p.gap,3)+"초":""} · 보충과 수령 대기 미포함</p>
        ${W.priceRef(a.id)}
      </div></section>`;
  }
  function details(a){
    return `<details class="panel analysis-notes"><summary>계산 기준과 출처</summary>
      <div class="help">
        <p>유저 판매는 같은 품질에 직접 입력한 시세를 우선해요. 거래 기록은 최근 거래의 평균이라 실제 판매가는 달라질 수 있어요. 각인과 세공 등급의 거래는 일반 품질 계산에서 제외해요. 거래가 5건 미만이면 표본이 적다고 표시해요.</p>
        <p>이득은 가공품 실수령액에서 직접 재료의 가치와 입력한 추가 비용을 뺀 금액이에요. 이득률은 이득을 두 비용의 합계로 나눈 값이에요. 비용이 0이면 비율을 표시하지 않아요.</p>
        <p>재료 품질은 일반 0, 상급 0.5, 최상급 1로 보고 등급이 있는 재료만 수량에 따라 평균을 내요. 요리·바리스타 외 가공품과 가공사가 아닌 경우에는 품질 확률을 적용하지 않아요.</p>
        <p>가공대에서 직접 사용하는 재료만 기준으로 해요. 설탕은 사탕수수 1개, 빵은 밀 3개, 다이아몬드는 블록 1/9로 환산하는 추정값을 끌 수 있어요. 생선은 어종과 크기에 맞는 단가를 입력해 주세요.</p>
        <p>1시간 동안 쉬지 않고 작업한 값으로 환산해요. 저장한 숙련도는 가공대와 주문 설비 시간에도 반영돼요. 따로 입력하지 않은 물·연료·수리비·수수료와 별도 스킬 보정은 미포함이에요.</p>
        <p>${W.source("https://minevalley.kr/wiki/help-probabilities/","공식 품질 확률")} · ${W.source("https://minevalley.kr/wiki/world-processing/","숙련과 시간")} · ${W.source(a.recipe.source,"레시피")} · ${esc(a.recipe.checked)} ${esc(a.recipe.certainty)}</p>
      </div></details>`;
  }
  views.analysis=()=>{
    const a=current();
    return lead("가공 수익","품질별로 NPC와 유저 판매가를 보고, 투입 재료에 따라 달라지는 이득을 비교해요.",
      `<div class="head-actions">${btn("가공품 순위","showRanks","","btn show-ranks","list")}${btn("시세표","nav","market","btn","coins")}${btn("투입량 계산","toAutoFromAnalysis",a.id,"btn primary","factory")}</div>`)+
    `<div class="analysis-layout">${ranking()}<div class="stack analysis-detail">
      <section class="panel estimate-panel">
        ${selector(a)}${saleControls(a)}${summary(a)}${a.blocked?`<div class="analysis-missing">${ic("info")}<span>한 번에 필요한 재료가 자동 제작대 용량보다 많아요.</span>${btn("설비 변경","toAutoFromAnalysis",a.id,"btn tiny")}</div>`:""}${outcomes(a)}${marketScenario(a)}${gradeChoices(a)}
        <div class="cost-foot"><span>${a.approx?tag("추정","gold"):""} ${a.recipe.certainty!=="확인"?"레시피 확인 필요 · ":""}${a.extra?"직접 입력 비용 "+money(a.extra)+" 반영":"물·연료·수리비 미포함"}</span>${btn("레시피 확인","editItem",a.id,"link-btn","book")}</div>
      </section>
      ${mixing(a)}${targetSummary(a)}${details(a)}
    </div></div>`;
  };
  function refreshRank(reset=false){
    if(reset)browse.top=0;
    document.getElementById("rank-body").innerHTML=rankBody();
    document.querySelector(".rank-scroll").scrollTop=browse.top;
  }
  function scrollToPanel(name){
    const target=document.querySelector(name);
    target?.scrollIntoView({block:"start",behavior:"instant"});
  }
  document.addEventListener("input",e=>{if(e.target.id==="rank-search"){browse.q=e.target.value;refreshRank(true);}});
  document.addEventListener("scroll",e=>{if(e.target.classList?.contains("rank-scroll"))browse.top=e.target.scrollTop;},true);
  W.afterRender.analysis=()=>{document.querySelector(".rank-scroll").scrollTop=browse.top;};
  actions.jumpRank=()=>{
    const selected=document.querySelector('.rank-item[aria-pressed="true"]');
    if(!selected)return;
    const box=selected.parentElement;
    box.scrollTop+=selected.getBoundingClientRect().top-box.getBoundingClientRect().top-(box.clientHeight-selected.offsetHeight)/2;
    selected.focus({preventScroll:true});
  };
  actions.mixSettings=()=>{scrollToPanel(".mix-panel");document.querySelector(".mix-panel [name=basis]").focus({preventScroll:true});};
  actions.chooseInputGrade=id=>{
    const a=current(),chosen=E.compareInputGrades(S.data,calc().map,a)[Number(id)];
    if(!chosen||chosen.active)return;
    change(s=>{
      const p=s.processing;
      if(p.grade===Number(id))delete p.mixes[a.id];
      else p.mixes[a.id]=chosen.mixes;
    });
    document.querySelector('.grade-choice[aria-pressed=true]')?.focus({preventScroll:true});
  };
  actions.showRanks=()=>{scrollToPanel("#recipe-ranking");document.getElementById("rank-search").focus({preventScroll:true});};
  actions.rankGroup=(group,el)=>{
    browse.group=group;
    el.parentNode.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",b===el));
    refreshRank(true);
  };
  actions.resetRank=()=>{Object.assign(browse,{q:"",group:"all",filter:"all",sort:"hourly",top:0});render();};
  changes.rankFilter=el=>{browse[el.name]=el.value;refreshRank(true);};
  actions.analyze=(id,el)=>{
    const fromAuto=el?.dataset.from==="auto",rank=el?.classList.contains("rank-item");
    const scroller=document.querySelector(".rank-scroll");
    if(scroller)browse.top=scroller.scrollTop;
    if(fromAuto&&!W.applyAutoBeforeAnalysis())return;
    const qty=fromAuto?asInt(document.querySelector('[data-form="autoSettings"] [name="qty"]')?.value||S.data.auto.qty,"목표 수량",1):null;
    S.update(s=>{
      s.processing.item=id;
      if(qty)s.processing.qty=qty;
    });
    if(!rank)Object.assign(browse,{q:"",group:"all",filter:"all",top:0});
    close();
    navigate("analysis");
    if(rank&&matchMedia("(min-width:961px)").matches){
      const currentRow=document.querySelector('.rank-item[aria-pressed="true"]');
      currentRow?.focus({preventScroll:true});
    }
    if(!rank||matchMedia("(max-width:960px)").matches)document.querySelector(".inspect-item").focus({preventScroll:true});
    if(!rank||matchMedia("(max-width:960px)").matches||document.querySelector(".analysis-detail").getBoundingClientRect().top<30)scrollToPanel(".analysis-detail");
  };
  actions.processPicker=()=>W.openInventory({
    title:"수익을 비교할 가공품",items:S.data.items.filter(it=>it.station==="가공대"),
    categories:[{id:"all",label:"전체",groups:[]},...S.processingGroups.map(g=>({id:g.group,label:g.label,groups:[g.group]})),{id:"favorites",label:"즐겨찾기",groups:[]}],
    selected:S.data.processing.item,onSelect:id=>actions.analyze(id)
  });
  actions.setAnalysisQty=qty=>change(s=>{s.processing.qty=asInt(qty,"목표 수량",1);});
  forms.analysisTarget=d=>actions.setAnalysisQty(d.get("qty"));
  actions.toAutoFromAnalysis=id=>{
    const field=document.querySelector('[data-form="analysisTarget"] [name="qty"]');
    const qty=asInt(field.value,"목표 수량",1);
    W.requestAuto(id,qty,"analysis");
  };
  changes.processField=el=>{
    const key=el.name;
    change(s=>{
      const a=s.processing;
      if(key==="level")s.fleet.process.levels[a.item]=Number(el.value);
      if(key==="grade")a.grade=Number(el.value);
      if(key==="estimates")a.estimates=el.checked;
      if(key==="basis"||key==="mode")a[key]=el.value;
    });
    document.querySelector('[data-change="processField"][name="'+key+'"]')?.focus({preventScroll:true});
  };
  actions.resetMix=()=>change(s=>{delete s.processing.mixes[s.processing.item];},"기본 등급을 적용했어요.");
  actions.applyMix=()=>{
    const a=current(),best=E.bestQualityMix(S.data,calc().map,a);
    if(best)change(s=>{s.processing.mixes[a.id]=best.mixes;},"이 레시피에 추천 등급을 적용했어요.");
  };
  actions.processCosts=id=>{
    const a=current();
    dialog("가공 비용 설정",`<form data-form="processCosts" class="form-stack" data-id="${esc(id)}">
      <div class="item-cell">${itemPic(id)}<b>${esc(id)} · 1회 ${E.sets(a.recipe.out)} 생산</b></div>
      ${fieldNum("extra",a.extra||"","1회 추가 비용 (C)",'min="0" step="any" placeholder="0"')}
      <p class="note">물·연료·수리비 등 실제 비용을 합쳐서 입력해 주세요. 이 레시피에만 반영돼요.</p>
      <div class="form-actions">${btn("취소","close")}${submit("비용 적용")}</div></form>`);
  };
  forms.processCosts=(d,f)=>change(s=>{
    const n=maybeNum(d.get("extra"),"추가 비용");
    if(n)s.processing.extra[f.dataset.id]=n;
    else delete s.processing.extra[f.dataset.id];
  },"추가 비용을 반영했어요.");
  actions.materialEdit=id=>{
    const a=current(),m=a.materials.find(x=>x.id===id),p=S.data.processing;
    const presets=m.quality?E.grades:["기본"];
    dialog(id+" · 재료 설정",`<form class="form-stack" data-form="materialRates" data-id="${esc(id)}">
      <div class="item-cell">${itemPic(id)}<div><b>${esc(a.id)} 1회분</b><p class="note">${esc(id)} ${E.sets(m.n)} 필요</p></div></div>
      ${m.quality?`<div class="seg">${E.grades.map((g,i)=>btn(g+"만","mixAll",String(i),"tab-btn")).join("")}</div>`:""}
      ${presets.map((g,i)=>{
        const q=E.ingredientQuote(S.data,id,i,{...p,costs:{}});
        return `<div class="grade-edit"><b>${g}</b>
          ${m.quality?fieldNum("g"+i,m.counts[i],g+" 개수",'min="0" step="1" required'):input("g"+i,m.n,"hidden")}
          ${fieldNum("p"+i,p.costs[id]?.[i]??"",g+" 개당 비용 (C)",'min="0" step="any" placeholder="'+esc(money(q.price))+'"')}</div>`;
      }).join("")}
      <p class="note">${m.quality?"등급별 개수는 이 가공품에만 적용해요. ":""}개당 비용은 이 재료를 쓰는 모든 가공 수익 계산에 반영돼요. 비우면 기존 단가로 돌아가요.</p>
      ${W.priceRef(id,false)}
      <div class="form-actions">${btn("단가 비우기","clearCost")}${btn("취소","close")}${submit("적용")}</div></form>`);
  };
  actions.mixAll=(id,el)=>{
    const f=el.form,n=current().recipe.inputs[f.dataset.id];
    E.grades.forEach((_,i)=>{f.elements["g"+i].value=i===Number(id)?n:0;});
  };
  actions.clearCost=(_,el)=>el.form.querySelectorAll('input[name^="p"]').forEach(i=>{i.value="";});
  forms.materialRates=(d,f)=>{
    const id=f.dataset.id,a=current(),m=a.materials.find(x=>x.id===id);
    const counts=E.grades.map((_,i)=>asInt(d.get("g"+i)??0,"등급별 개수"));
    if(E.sum(counts)!==m.n)throw Error("등급별 수량을 합쳐 "+E.sets(m.n)+"가 되게 입력해 주세요.");
    const prices=E.grades.map((_,i)=>maybeNum(d.get("p"+i),"개당 비용"));
    change(s=>{
      const p=s.processing;
      if(prices.some(E.finite))p.costs[id]=prices;
      else delete p.costs[id];
      if(m.quality){
        if(!p.mixes[a.id])p.mixes[a.id]={};
        if(counts[p.grade]===m.n)delete p.mixes[a.id][id];else p.mixes[a.id][id]=counts;
      }
    },"재료 등급과 단가를 반영했어요.");
  };
})(window.W);
