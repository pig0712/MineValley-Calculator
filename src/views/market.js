(function(W){
  "use strict";
  const {E,S,v,ic,esc,btn,iconBtn,itemPic,number,money,tag,select,lab,input,empty,lead,actions,changes,views,calc,dialog,change,render}=W;
  const records=window.MV_MARKET,checked=window.MV_MARKET_DATE;
  const typeInfo=r=>esc(r.kind)+" · "+r.count+"건 · 마지막 "+r.last;
  const hint=r=>r.kind!=="일반"?"해당 "+r.kind+" 거래에만 적용":!r.price?"0 C 거래 기록":r.count<5?"거래 수 적음":"";
  function report(id) {
    const r=records[id],p=S.data.prices[id];
    return `<div class="quote-source">
      ${E.finite(p?.market)?`<div><b>저장한 시세</b><strong>${money(p.market)}</strong></div><small>${esc(p.marketChecked||"날짜 미입력")} · ${esc(p.marketCertainty||"미확인")}</small>`:""}
      ${r?`<div><b>거래 평균</b><strong>${money(r.price)}</strong></div><span>${typeInfo(r)}</span>
      <small>${checked} /시세 기록${hint(r)?" · "+hint(r):""}</small>`:""}</div>`;
  }
  function priceRef(id) {
    return records[id]||E.finite(S.data.prices[id]?.market)?report(id):"";
  }
  // A sample with an engraving, rarity or higher quality cannot price a normal item.
  function normalMarket(id) {
    const p=S.data.prices[id],r=records[id];
    const saved=E.finite(p?.market)&&p.marketCertainty!=="미확인"?{price:p.market,label:"저장 시세",date:p.marketChecked}:null;
    const avg=r?.kind==="일반"&&r.price>0?{price:r.price,label:"거래 평균",date:checked,count:r.count,last:r.last}:null;
    // 기본 배포본의 이전 평균만 새 거래 기록으로 대체해 보여준다. 직접 입력한 값은 보존한다.
    const seed=window.MV_PRICES[id];
    const original=saved&&seed&&["market","marketChecked","marketSource","marketCertainty"].every(k=>p[k]===seed[k]);
    return original&&avg&&avg.date>saved.date?avg:saved||avg;
  }
  function marketDiff(id,price) {
    if(!E.finite(price))return "";
    const q=normalMarket(id);
    if(!q)return "";
    const diff=price-q.price;
    return `<small class="market-diff">${q.label} ${money(q.price)}<br><span>${esc(q.date||"날짜 미입력")}${q.count?" · "+q.count+"건":""}</span><br>${diff===0?"동일":money(Math.abs(diff))+(diff>0?" 높음":" 낮음")}</small>`;
  }
  const filters={q:"",group:"all",kind:"all",order:"default",fav:false};
  function rows(){
    const {map}=calc(),f=filters,query=E.normalizeName(f.q);
    const results=S.data.items.filter(i=>{
      const r=records[i.id],p=S.data.prices[i.id];
      if(!r&&!E.finite(p?.market))return false;
      if(f.group!=="all"&&i.group!==f.group)return false;
      if(f.fav&&!S.data.favorites.includes(i.id))return false;
      if(f.kind==="saved"&&!E.finite(p?.market))return false;
      if(f.kind==="normal"&&r?.kind!=="일반")return false;
      if(f.kind==="rare"&&(!r||["일반","각인","상급"].includes(r.kind)))return false;
      if(["각인","상급"].includes(f.kind)&&f.kind!==r?.kind)return false;
      return !query||[i.id,...(i.aliases||[])].some(n=>E.normalizeName(n).includes(query));
    });
    if(f.order!=="default"){
      const score=id=>f.order==="recent"?Number(records[id]?.last.replace("-","")||0):records[id]?.[f.order]??-1;
      results.sort((a,b)=>score(b.id)-score(a.id)||a.id.localeCompare(b.id,"ko"));
    }
    if(!results.length)return empty("일치하는 시세가 없어요.","품목명과 거래 유형을 확인해 주세요.","search")+btn("필터 초기화","resetMarket","","btn tiny");
    return `<div class="market-count"><b>${results.length}종</b><span>평균은 표에 적힌 거래 유형의 개당 가격이에요.</span></div>
    <div class="tbl-wrap"><table class="market-table"><thead><tr><th>품목</th><th class="num">거래 평균</th><th>유형 · 거래 수</th><th>마지막 거래</th><th class="num">저장한 시세</th><th class="num">NPC 판매가</th><th class="num">관리</th></tr></thead>
    <tbody>${results.map(({id,group})=>{
      const r=records[id],p=S.data.prices[id],fav=S.data.favorites.includes(id);
      const sale=r?.kind==="상급"?p?.sellHigh:!r||r.kind==="일반"?p?.sell:null;
      return `<tr><td><div class="item-cell">${itemPic(id,"sm")}<button type="button" class="tree-name" data-a="marketInfo" data-id="${esc(id)}">${esc(W.tankName(id))}<small>${esc(group)}</small></button></div></td>
      <td class="num" data-label="거래 평균"><b>${r?money(r.price):"—"}</b></td>
      <td data-label="유형 · 거래 수">${r?tag(r.kind,r.kind==="일반"?"":"gold")+" "+r.count+"건":"—"}</td>
      <td data-label="마지막 거래">${r?.last||"—"}</td>
      <td class="num" data-label="저장한 시세">${E.finite(p?.market)?money(p.market):"—"}</td>
      <td class="num" data-label="NPC 판매가">${E.finite(sale)?money(sale):"—"}</td>
      <td><div class="market-buttons">${iconBtn(fav?"즐겨찾기 해제":"즐겨찾기 추가","favorite",id,"star",fav?"on":"")}${btn("상세","marketInfo",id,"btn tiny")}${map.get(id).station==="가공대"?btn("가공 수익","analyze",id,"btn tiny"):btn("주문","pickItem",id,"btn tiny")}</div></td></tr>`;
    }).join("")}</tbody></table></div>`;
  }
  views.market=()=>lead("유저 시세","게임에서 확인한 거래 평균과 직접 저장한 단가를 비교해요.",`<div class="head-actions">${tag(checked+" 기록","gold")}${btn("광물 판매 계산","nav","minerals","btn primary","coins")}</div>`)+`
    <section class="panel market-page">
    <div class="market-filters">
      <label class="search-box">${ic("search")}<input id="market-filter" type="search" aria-label="시세 검색" value="${esc(filters.q)}" placeholder="커피, 광물창고 4, 기계 부품"></label>
      ${select("group",[["all","모든 분류"],...S.groups],filters.group,'data-change="marketFilter" aria-label="시세 분류"')}
      ${select("kind",[["all","모든 거래"],["normal","일반"],"상급","각인",["rare","장신구 등급"],["saved","저장한 시세"]],filters.kind,'data-change="marketFilter" aria-label="거래 유형"')}
      ${select("order",[["default","도감 순"],["price","평균가 높은 순"],["count","거래 많은 순"],["recent","최근 거래 순"]],filters.order,'data-change="marketFilter" aria-label="시세 정렬"')}
      <label class="check-filter"><input type="checkbox" data-change="marketFilter" name="fav" ${filters.fav?"checked":""}>즐겨찾기</label>
    </div>
    <p class="market-hint">${ic("info")}실시간 가격은 아니에요. 각인·상급·장신구 등급 거래는 일반 품목의 제안가 비교에서 제외해요.</p>
    <div id="market-rows">${rows()}</div></section>`;
  function refresh(){document.getElementById("market-rows").innerHTML=rows();}
  document.addEventListener("input",e=>{if(e.target.id==="market-filter"){filters.q=e.target.value;refresh();}});
  changes.marketFilter=el=>{filters[el.name]=el.type==="checkbox"?el.checked:el.value;refresh();};
  actions.resetMarket=()=>{Object.assign(filters,{q:"",group:"all",kind:"all",order:"default",fav:false});render();};
  actions.marketInfo=id=>{
    const r=records[id],p=S.data.prices[id],it=calc().map.get(id);
    dialog("시세 상세",`<div class="form-stack">
    <div class="item-cell">${itemPic(id,"lg")}<h2>${esc(id)}</h2></div>${priceRef(id)}
    ${r?`<p class="note">${esc(checked+"_"+r.at+".png")} · 최근 거래 기록으로, 이 가격에 팔린다는 보장은 없어요.</p>`:""}
    ${r?.kind==="일반"&&r.price>0?`<div class="detail-box">${W.row("1세트 · 64개",money(64*r.price))}${W.row("36세트 · 2,304개",money(2304*r.price))}</div>`:""}
    ${E.finite(p?.sell)?W.row("NPC 일반 판매가",money(p.sell)):""}
    <div class="form-actions">${btn("가격 수정","priceEditor",id,"btn","edit")}${it.station==="가공대"?btn("가공 수익","analyze",id,"btn","chart"):""}${btn("주문 입력","pickItem",id,"btn primary","order")}</div></div>`);
  };
  Object.assign(W,{normalMarket,marketDiff,priceRef});
})(window.W);
