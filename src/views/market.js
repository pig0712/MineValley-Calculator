(function(W){
  "use strict";
  const {E,S,ic,esc,btn,iconBtn,itemPic,number,money,tag,select,empty,lead,actions,changes,views,calc,dialog,render}=W;
  const dates=E.marketDates.join(" ~ ");
  const normalMarket=id=>E.marketQuote(S.data,id);
  const tone=g=>["상급","에픽"].includes(g)?"gold":g==="일반"?"muted":"";
  const gradeTag=r=>tag(r.kind,tone(r.kind));
  const hint=r=>r.price===0?"0 C · 계산 제외":r.count<5?"거래 5건 미만":"";
  const summary=r=>[r.date,E.tradeLabel(r),r.count+"건",hint(r)].filter(Boolean).join(" · ");
  const marketGrade=(id,r)=>r?.kind==="각인"?null:S.data.prices[id]?.[E.marketFields[r?.kind||"일반"]];
  const npcGrade=(id,r)=>{
    const k=["sell","sellHigh","sellTop"][E.grades.indexOf(r?.kind||"일반")],p=S.data.prices[id];
    return k&&p?.[k+"Certainty"]!=="미확인"?p?.[k]:null;
  };
  function priceRef(id,showDetails=true) {
    const group=E.tradesFor(id),r=group[0],p=S.data.prices[id];
    if(!r&&!E.finite(p?.market))return "";
    return `<div class="quote-source">
      ${E.finite(p?.market)?`<div><b>저장한 기본 시세</b><strong>${money(p.market)}</strong></div><small>${esc(p.marketChecked||"날짜 미입력")} · ${esc(p.marketCertainty||"미확인")}</small>`:""}
      ${r?`<div><b>${r.effect?"각인 거래 예시":"거래 평균"}</b><strong>${money(r.price)}</strong></div>
      <span>${esc(summary(r))}</span><small>마지막 거래 ${esc(r.last)}</small>
      ${showDetails?btn(group.length>1?"전체 기록 "+group.length+"종 보기":"거래 기록 보기","marketInfo",id,"link-btn"):""}`:""}</div>`;
  }
  function marketDiff(id,price) {
    if(!E.finite(price))return "";
    const q=normalMarket(id);
    if(!q)return "";
    const diff=price-q.price;
    return `<small class="market-diff">${q.label} ${money(q.price)}<br><span>${esc(q.date||"날짜 미입력")}${q.count?" · "+q.count+"건":""}</span><br>${diff===0?"동일":money(Math.abs(diff))+(diff>0?" 높음":" 낮음")}</small>`;
  }
  const defaults={q:"",group:"all",kind:"all",coverage:"any",order:"default",fav:false};
  const filters={...defaults};
  const quick=[["all","전체"],["quality","품질 비교"],["rare","세공 등급"],["각인","각인별"]];
  const matrixMode=()=>["quality","rare"].includes(filters.kind);
  const match=(text,q)=>E.normalizeName(text).includes(q);
  const rank=r=>!r?-1:filters.order==="recent"?Number(r.last.replace(/\D/g,"").padEnd(8,"0")):r[filters.order]??-1;
  const compare=(a,b)=>rank(b)-rank(a);
  function filtered(){
    const {map}=calc(),f=filters,q=E.normalizeName(f.q),result=[];
    const extras=E.marketIds.filter(id=>!map.has(id)).map(id=>({id,group:"시세 전용"}));
    for(const item of [...S.data.items,...extras]){
      const {id,group}=item;
      if(f.group!=="all"&&group!==f.group||f.fav&&!S.data.favorites.includes(id))continue;
      const p=S.data.prices[id],saved=Object.keys(E.marketFields).filter(g=>E.finite(p?.[E.marketFields[g]]));
      let history=E.tradesFor(id);
      if(!history.length&&!saved.length)continue;
      if(f.kind==="saved"&&!saved.length)continue;
      if(f.kind==="quality"){
        if(!E.hasGrade(item,p)&&!history.some(r=>["상급","최상급"].includes(r.kind)))continue;
        history=history.filter(r=>E.grades.includes(r.kind));
        if(!history.length&&!saved.some(g=>E.grades.includes(g)))continue;
      }else if(f.kind==="rare"){
        history=history.filter(r=>E.rarities.includes(r.kind));
        if(!history.length&&!saved.some(g=>E.rarities.includes(g)))continue;
      }else if(!["all","saved"].includes(f.kind)){
        history=history.filter(r=>r.kind===f.kind);
        if(!history.length)continue;
      }
      if(matrixMode()&&f.coverage!=="any"){
        const labels=f.kind==="rare"?E.rarities:E.grades;
        const available=labels.filter(g=>history.some(t=>t.kind===g&&t.price>0));
        if(available.length<(f.coverage==="full"?labels.length:2))continue;
      }
      if(q&&![id,...(item.aliases||[])].some(n=>match(n,q))){
        history=history.filter(r=>match(E.tradeLabel(r),q));
        if(!history.length)continue;
      }
      if(f.kind==="saved"){
        for(const grade of saved){
          const r=history.find(t=>t.kind===grade);
          result.push({item,r,history:r?[r]:[],saved:[grade]});
        }
      }else if(f.kind==="각인"){
        for(const r of history)result.push({item,r,history:[r]});
      }else{
        if(f.order!=="default")history=[...history].sort(compare);
        const r=history[0];
        result.push({item,r,history,saved});
      }
    }
    if(f.order!=="default")result.sort((a,b)=>compare(a.r,b.r)||a.item.id.localeCompare(b.item.id,"ko"));
    return result;
  }
  const infoButton=(id,r,html,cls="tree-name")=>`<button type="button" class="${cls}" data-a="marketInfo" data-id="${esc(id)}" data-sample="${esc(r?.at||"")}">${html}</button>`;
  const itemCell=({id,group},r)=>`<div class="item-cell">${itemPic(id,"sm")}${infoButton(id,r,esc(W.tankName(id))+"<small>"+esc(group)+"</small>")}</div>`;
  function tools(item,r){
    const {id,station}=item,fav=S.data.favorites.includes(id);
    return `<div class="market-buttons">${station?iconBtn(fav?"즐겨찾기 해제":"즐겨찾기 추가","favorite",id,"star",fav?"on":""):""}
      ${infoButton(id,r,"상세","btn tiny")}
      ${!station?"":station==="가공대"?btn("가공 수익","analyze",id,"btn tiny"):btn("주문","pickItem",id,"btn tiny")}</div>`;
  }
  function gradeMatrix(results){
    const rare=filters.kind==="rare",labels=rare?E.rarities:E.grades;
    return `<div class="market-matrix ${rare?"matrix-rare":""}" role="table" aria-label="등급별 거래 평균">
      <div class="matrix-row matrix-head" role="row"><b role="columnheader">품목</b>${labels.map(n=>`<b role="columnheader">${n}</b>`).join("")}<b role="columnheader">관리</b></div>
      ${results.map(({item,r,history})=>`<div class="matrix-row" role="row">
        <div role="rowheader">${itemCell(item,r)}</div>
        ${labels.map(name=>{
          const t=history.find(v=>v.kind===name),p=S.data.prices[item.id],key=E.marketFields[name];
          const saved=E.finite(p?.[key])&&p[key+"Certainty"]!=="미확인"?p[key]:null;
          const label=`<span class="matrix-grade">${name}</span>`;
          return `<div role="cell">${t?infoButton(item.id,t,`${label}<b>${money(t.price)}</b><small>${t.count}건${t.price===0?" · 제외":t.count<5?" · 적음":""}</small>${E.finite(saved)&&saved!==t.price?`<small class="saved-price">저장 ${money(saved)}</small>`:""}`,"matrix-value"+(t.count<5?" sparse":"")):
            `<div class="matrix-value muted">${label}${E.finite(saved)?`<b>${money(saved)}</b><small>직접 저장</small>`:"—"}</div>`}</div>`;
        }).join("")}
        <div role="cell">${tools(item,r)}</div></div>`).join("")}</div>`;
  }
  function rows(){
    const results=filtered(),matrix=matrixMode();
    if(!results.length)return empty("일치하는 시세가 없어요.","품목명과 거래 유형을 확인해 주세요.","search")+btn("필터 초기화","resetMarket","","btn tiny");
    const count=new Set(results.map(x=>x.item.id)).size;
    const header=`<div class="market-count" role="status"><b>${count}종 · 기록 ${number(E.sum(results.map(x=>x.history.length)))}개</b>
      <span>${matrix?"단가를 누르면 거래 범위와 시점을 볼 수 있어요. 거래가 5건 미만이면 따로 표시해요.":"품목별 상세에서 각 등급과 각인의 거래 내역을 볼 수 있어요."}</span></div>`;
    if(matrix)return header+gradeMatrix(results);
    return header+`<div class="tbl-wrap"><table class="market-table"><thead><tr><th>품목</th><th class="num">거래 평균</th><th>유형 · 거래 수</th><th>마지막 거래</th><th class="num">저장한 시세</th><th class="num">NPC 판매가</th><th class="num">관리</th></tr></thead>
    <tbody>${results.map(({item,r,history,saved})=>{
      const {id}=item,sale=npcGrade(id,r||{kind:saved?.[0]}),manual=r?marketGrade(id,r):S.data.prices[id]?.[E.marketFields[saved?.[0]]];
      return `<tr><td>${itemCell(item,r)}</td>
      <td class="num" data-label="거래 평균"><b>${r?money(r.price):"—"}</b>${history.length>1?infoButton(id,r,history.length+"종 비교","market-reference show-variants"):""}</td>
      <td data-label="유형 · 거래 수">${r?gradeTag(r)+" "+r.count+"건"+(r.effect?`<small class="effect-name">${esc(r.effect)}</small>`:""):esc(saved?.[0]||"—")}</td>
      <td data-label="마지막 거래">${esc(r?.last||"—")}</td>
      <td class="num" data-label="저장한 시세">${E.finite(manual)?money(manual):"—"}</td>
      <td class="num" data-label="NPC 판매가">${E.finite(sale)?money(sale):"—"}</td>
      <td>${tools(item,r)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }
  function quickTabs(){
    return quick.map(([k,label])=>`<button type="button" data-a="marketMode" data-id="${k}" aria-pressed="${k===filters.kind}">${label}</button>`).join("");
  }
  views.market=()=>lead("유저 시세","게임 내 거래 기록을 품목과 등급별로 비교해요.",`<div class="head-actions">${tag(dates+" 기록","gold")}${btn("광물 판매 계산","nav","minerals","btn primary","coins")}</div>`)+`
    <section class="panel market-page">
    <div class="market-modes" role="group" aria-label="시세 보기">${quickTabs()}</div>
    <div class="market-filters">
      <label class="search-box">${ic("search")}<input id="market-filter" type="search" aria-label="시세 검색" value="${esc(filters.q)}" placeholder="품목명 또는 각인 이름"></label>
      ${select("group",[["all","모든 분류"],...S.groups,"시세 전용"],filters.group,'data-change="marketFilter" aria-label="시세 분류"')}
      ${select("kind",[["all","모든 거래"],...quick.slice(1),...E.grades,...E.rarities,["saved","저장한 시세"]],filters.kind,'data-change="marketFilter" aria-label="거래 유형"')}
      ${select("order",[["default","도감 순"],["price","평균가 높은 순"],["count","거래 많은 순"],["recent","최근 거래 순"]],filters.order,'data-change="marketFilter" aria-label="시세 정렬"')}
      <label class="check-filter"><input type="checkbox" data-change="marketFilter" name="fav" ${filters.fav?"checked":""}>즐겨찾기</label>
    </div>
    <div class="market-coverage" ${matrixMode()?"":"hidden"}>
      <label>시세가 있는 등급 ${select("coverage",[["any","모든 품목"],["multi","2개 등급 이상"],["full","모든 등급"]],filters.coverage,'data-change="marketFilter"')}</label>
      <span class="note">거래 평균이 0 C보다 큰 등급만 세요.</span>
    </div>
    <p class="market-hint">${ic("info")}개당 거래 평균이에요. 지금 팔 수 있는 가격은 달라질 수 있어요. 일반 주문에는 다른 품질이나 각인 단가를 적용하지 않아요.</p>
    <div id="market-rows">${rows()}</div></section>`;
  function refresh(){
    document.querySelector(".market-coverage").hidden=!matrixMode();
    document.getElementById("market-rows").innerHTML=rows();
  }
  document.addEventListener("input",e=>{if(e.target.id==="market-filter"){filters.q=e.target.value;refresh();}});
  changes.marketFilter=el=>{
    filters[el.name]=el.type==="checkbox"?el.checked:el.value;
    if(el.name==="kind")document.querySelector(".market-modes").innerHTML=quickTabs();
    refresh();
  };
  actions.marketMode=kind=>{
    filters.kind=kind;
    document.querySelector('[data-change="marketFilter"][name="kind"]').value=kind;
    document.querySelectorAll('[data-a="marketMode"]').forEach(el=>el.setAttribute("aria-pressed",el.dataset.id===kind));
    refresh();
  };
  actions.resetMarket=()=>{Object.assign(filters,defaults);render();};

  function recordDetails(id,sample){
    const sale=npcGrade(id,sample),saved=marketGrade(id,sample),value=sample.price;
    return `<section class="trade-preview" aria-live="polite">
      <div class="trade-lead"><div><span>${esc(E.tradeLabel(sample))} · 개당 평균</span>
        <strong>${money(value)}</strong></div><div>${tag("최근 "+sample.count+"건")} ${hint(sample)?tag(hint(sample),"gold"):""}</div></div>
      ${E.finite(sample.min)?W.row("거래 범위",money(sample.min)+" ~ "+money(sample.max)):""}
      ${W.row("마지막 거래",esc(sample.last))}
      ${value?W.row("1세트 · 64개",money(64*value))+W.row("36세트 · 2,304개",money(2304*value)):""}
      ${E.finite(sale)?W.row("NPC "+sample.kind+" 판매가",money(sale)):""}
      ${E.finite(saved)?W.row("저장한 "+sample.kind+" 시세",money(saved)):""}
      <p class="note">게임 내 /시세 · ${esc(sample.date)} ${esc(sample.at.slice(0,5).replace(".",":"))} 확인</p>
    </section>`;
  }
  actions.marketInfo=(id,el)=>{
    const group=E.tradesFor(id),item=calc().map.get(id),picked=group.find(r=>r.at===el?.dataset.sample)||group[0];
    const showOffer=W.v.page==="analysis"&&S.data.processing.item===id;
    const cards=group.map(r=>`<button type="button" data-a="selectTrade" data-id="${esc(id)}" data-sample="${esc(r.at)}" aria-pressed="${r===picked}">
      <span>${esc(r.effect||r.kind)}</span><b>${money(r.price)}</b><small>${r.count}건 · ${esc(r.last.slice(0,5))}</small></button>`);
    const p=S.data.prices[id];
    const manual=Object.entries(E.marketFields).filter(([,key])=>E.finite(p?.[key]));
    dialog("시세 상세",`<div class="form-stack">
      <div class="item-cell">${itemPic(id,"lg")}<div><h2>${esc(id)}</h2><p class="note">${item?esc(item.group):"시세 전용 · 레시피 미등록"} · ${group.length}개 거래 기록</p></div></div>
      ${picked?recordDetails(id,picked):""}
      ${group.length>1?`<div class="trade-pick" role="group" aria-label="조회할 거래">${cards.join("")}</div>`:""}
      ${manual.length?`<div class="detail-box">${manual.map(([g,k])=>W.row(g+" 저장 시세",money(p[k])+" · "+esc(p[k+"Certainty"]||"상태 없음"))).join("")}</div>`:""}
      <p class="note">화면에 표시된 최근 거래 수와 평균이에요. 0 C 거래는 자동 계산에서 제외해요. 각인이 붙은 가격은 해당 조합으로 판매할 때만 참고하세요.</p>
      ${item?`<div class="form-actions">
        ${btn("가격 수정","marketEditor",id,"btn","edit")}
        ${showOffer?`<button type="button" class="btn primary" data-a="trySale" data-sample="${esc(picked?.at||"")}" ${picked?.price===0?"disabled":""}>판매가 대입</button>`:
          item.station==="가공대"?btn("가공 수익","analyze",id,"btn primary","chart"):""}
        ${btn("주문 입력","pickItem",id,"btn","order")}</div>`:""}
    </div>`,group.length>4);
  };
  actions.selectTrade=(id,el)=>{
    const sample=E.tradesFor(id).find(r=>r.at===el.dataset.sample);
    const content=el.closest(".dialog-content");
    content.querySelector(".trade-preview").outerHTML=recordDetails(id,sample);
    content.querySelectorAll('[data-a="selectTrade"]').forEach(b=>b.setAttribute("aria-pressed",b===el));
    const offer=content.querySelector('[data-a="trySale"]');
    if(offer){offer.dataset.sample=sample.at;offer.disabled=!sample.price;}
    content.scrollTop=0;
  };
  Object.assign(W,{normalMarket,marketDiff,priceRef});
})(window.W);
