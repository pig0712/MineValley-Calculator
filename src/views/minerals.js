(function(W){
  "use strict";
  const {E,S,ic,esc,btn,itemPic,number,money,time,tag,lab,input,panelHead,lead,metric,actions,views,calc,render,toast}=W;
  const defaults=()=>({slots:"36",seconds:"3",estimate:false,values:{},only:false});
  let state=defaults(),snapshot=null,undo=null;
  const inventoryValue=id=>state.values[id]??"";
  function readSale(){
    const errors={},qty={};
    for(const id of E.mineralItems){
      const value=String(inventoryValue(id)).trim();
      try{qty[id]=value?E.parseQuantity(value):0;}catch(error){errors[id]=error.message;}
    }
    const slots=Number(state.slots),seconds=Number(state.seconds);
    const sale=E.mineralSale(qty,S.data.prices,{slots,seconds,estimate:state.estimate});
    return {...sale,errors,valid:!Object.keys(errors).length};
  }
  function overview(a){
    const count=a.ranked.length+a.missing.length,partial=!a.valid||a.missing.length;
    const income=!a.ranked.length&&partial?(a.missing.length?"판매가 필요":"수량 확인"):(a.approximate?"약 ":"")+money(a.known);
    const most=a.ranked[0];
    return `<section class="metrics sale-stats" aria-label="광물 판매 예상 결과">
      ${metric(partial?"단가 확인분 소계":"NPC 판매 예상액",income,number(count)+"종 · 합계 "+number(a.qty)+"개","coins","goldish")}
      ${metric("같은 품목만 담을 때",number(a.visits)+"<small>회</small>",time(a.duration)+" · 한 번에 "+number(a.capacity)+"개","clock")}
      ${metric("섞어 담을 때 최소",number(a.mixed)+"<small>회</small>",time(a.minDuration)+" · 추가 조작 시간 제외","box","blue")}
      ${metric("판매액이 가장 큰 품목",most?esc(most.id):"—",most?(most.estimated?"약 ":"")+money(most.amount)+(partial?" · 확인분 기준":""):a.missing.length?"NPC 판매가를 입력하세요.":"판매할 광물을 입력하세요.","trend","sand")}
    </section>
    ${!a.valid?`<p class="warn">${Object.keys(a.errors).map(esc).join(", ")} 수량을 확인해 주세요. 잘못 입력한 수량은 소계와 시간에서 제외했어요.</p>`:""}
    ${a.missing.length?`<p class="warn">${a.missing.map(esc).join(", ")}의 NPC 판매가가 비어 있어요. 소계에서 빼고 운반 횟수에만 반영했어요.</p>`:""}`;
  }
  function results(a){
    const rows=a.ranked,top=rows[0],trip=a.bestTrip;
    if(!rows.length&&a.missing.length)return `<div class="sale-empty">${itemPic(a.missing[0],"lg")}<b>판매가를 확인해 주세요</b><p>광물 이름 아래 ‘판매가 입력’을 누르면 단가를 저장할 수 있어요. 단가 없이도 판매 횟수와 시간은 확인할 수 있어요.</p></div>`;
    if(!rows.length)return `<div class="sale-empty">${itemPic("구리 원석","lg")}<b>판매할 수량을 입력하세요</b><p>36칸에 한 종류를 가득 담으면 2,304개예요. 광물별 금액과 소요 시간이 여기에 표시돼요.</p></div>`;
    return `<div class="sale-callout">${itemPic(trip.id)}<div><b>한 종류로 1회 최대 · ${trip.estimated?"약 ":""}${money(trip.first)}</b>
      <p>${esc(trip.id)} ${E.sets(Math.min(a.capacity,trip.qty))}${a.missing.length?" · 단가 확인분 기준":""}</p>
      <p>최고 단가 · ${esc(a.highest.id)} ${money(a.highest.price)}${a.highest.estimated?" 추정":""}</p></div></div>
      <div class="sale-ranking">${rows.map(r=>`<div class="sale-rank">
        <div>${itemPic(r.id,"sm")}<b>${esc(r.id)}</b><strong>${r.estimated?"약 ":""}${money(r.amount)}</strong></div>
        <div class="sale-bar"><i style="width:${top.amount>0?100*r.amount/top.amount:0}%"></i></div>
        <p>${number(r.visits)}회 · ${time(r.seconds)} <span>마지막 ${E.sets(r.last)}</span></p>
      </div>`).join("")}</div>`;
  }
  function row(r){
    return `<div class="sale-row" data-ore="${esc(r.id)}">
      <div class="item-cell">${itemPic(r.id,"sm")}<div><b>${esc(r.id)}</b>
        <button type="button" class="link-btn" data-a="priceEditor" data-id="${esc(r.id)}" aria-label="${esc(r.id)} NPC 판매가 수정">${E.finite(r.price)?money(r.price)+(r.estimated?" 추정":""):"판매가 입력"} ${ic("edit")}</button>
        <span class="sale-date">${esc(r.date||"")}</span></div></div>
      <div>${input("ore",inventoryValue(r.id),"text",`aria-label="${esc(r.id)} 판매 수량" autocomplete="off" placeholder="0"`)}<small class="sale-sets"></small></div>
      <div class="sale-amount"></div>
    </div>`;
  }
  function groupList(){
    const {map}=calc();
    return E.mineralGroups.map(([name,ids])=>`<section class="ore-section"><h3>${name}</h3>${ids.filter(id=>map.has(id)).map(id=>row({id,...E.mineralPrice(S.data.prices,id,state.estimate)})).join("")}</section>`).join("");
  }
  views.minerals=()=>lead("광물 판매 계산","NPC 광물 상점 기준이에요. 여기에 입력한 수량은 재고에서 차감되지 않아요.",
    `<div class="head-actions">${btn("시세표","nav","market","btn","coins")}${btn("결과 복사","copySale","","btn primary","copy")}</div>`)+
    `<div id="sale-total" aria-live="polite"></div>
    <section class="panel sale-toolbar">
      <div class="sale-transport">
        ${lab("인벤토리 빈칸",input("slots",state.slots,"number",'min="1" max="36" step="1" required'))}
        ${lab("판매 1회 (초)",input("seconds",state.seconds,"number",'min="0.01" step="any" required'))}
        <label class="check-filter"><input type="checkbox" name="estimate" ${state.estimate?"checked":""}>다이아몬드 환산</label>
      </div>
      <p class="note">1칸에 64개씩 담아요. 서로 다른 광물은 칸을 나눠 쓰고, 마지막 칸은 일부만 채워도 한 칸으로 계산해요. 다이아몬드 환산은 낱개 가격이 없을 때 블록 가격을 9로 나눈 추정값이에요.</p>
    </section>
    <div class="sale-layout">
      <section class="panel sale-editor">${panelHead("box","광물창고",btn("결과 보기","saleDetails","","btn tiny show-sale","chart"))}
      <div class="sale-tools">${btn("보유 재고 불러오기","fillSale","inventory","btn tiny","box")}${btn("주문분 빼고 불러오기","fillSale","extra","btn tiny")}
        ${btn("비우기","fillSale","clear","link-btn")}${undo?btn("되돌리기","undoSale","","link-btn","history"):""}</div>
      <p class="note">수량은 2,304 · 36셋 · 107만개 모두 가능해요. 이 화면의 입력값은 창을 닫으면 초기화돼요.</p>
      <div class="sale-header"><b>광물 · NPC 단가</b><b>판매 수량</b><b>예상 판매액</b></div>
      ${groupList()}</section>
      <aside class="panel sale-detail" tabindex="-1">${panelHead("chart","품목별 판매액",btn("수량 입력","saleEdit","","btn tiny show-sale","edit"))}
        <div id="sale-breakdown"></div>
        <p class="sale-foot">이동·대기와 품목 전환 시간은 제외해요. 입력한 판매 시간은 창고에서 꺼내 판매를 끝낼 때까지 한 번 걸리는 시간이에요.</p>
      </aside>
    </div>`;
  function recalculate(){
    const total=document.getElementById("sale-total"),detail=document.getElementById("sale-breakdown");
    snapshot=null;
    try{
      const a=readSale();
      snapshot=a;
      total.innerHTML=overview(a);
      detail.innerHTML=results(a);
      const map=new Map(a.items.map(r=>[r.id,r]));
      for(const el of document.querySelectorAll("[data-ore]")){
        const id=el.dataset.ore,r=map.get(id),error=a.errors[id];
        el.querySelector("[name=ore]").setAttribute("aria-invalid",String(Boolean(error)));
        el.querySelector(".sale-sets").textContent=error?"수량 확인":r.qty?E.sets(r.qty):"";
        el.querySelector(".sale-amount").innerHTML=error?"—":r.qty?(r.amount===null?"단가 필요":(r.estimated?"약 ":"")+money(r.amount))+`<small>${number(r.visits)}회 · ${time(r.seconds)}</small>`:"—";
        el.classList.toggle("has-sale",r.qty>0);
      }
    }catch(err){
      total.innerHTML=`<div class="warn">${esc(err.message)}</div>`;
      detail.textContent="판매 조건을 확인해 주세요.";
      for(const el of document.querySelectorAll(".sale-sets,.sale-amount"))el.textContent="";
    }
    document.querySelector('[data-a="copySale"]').disabled=!snapshot?.valid||!snapshot.qty;
  }
  W.afterRender.minerals=recalculate;
  document.addEventListener("input",e=>{
    const el=e.target;
    if(el.name==="ore"&&el.closest(".sale-editor"))state.values[el.closest("[data-ore]").dataset.ore]=el.value;
    else if(el.closest(".sale-toolbar")&&["slots","seconds"].includes(el.name))state[el.name]=el.value;
    else return;
    if(!e.isComposing)recalculate();
  });
  document.addEventListener("change",e=>{
    if(e.target.matches('.sale-toolbar [name="estimate"]')){
      state.estimate=e.target.checked;
      render();
      document.querySelector('.sale-toolbar [name="estimate"]').focus({preventScroll:true});
    }
  });
  actions.fillSale=source=>{
    const next={};
    if(source!=="clear"){
      const used=source==="extra"?calc().p.used:{};
      for(const id of E.mineralItems){
        const qty=(S.data.inv[id]||0)-(used[id]||0);
        if(qty>0)next[id]=String(qty);
      }
      if(!Object.keys(next).length){toast("불러올 광물 재고가 없어요. 재고 탭에서 수량을 저장해 주세요.");return;}
    }
    undo=state.values;state.values=next;render();
    toast(source==="clear"?"판매 수량을 비웠어요.":source==="extra"?"주문에 배정된 재고를 제외했어요.":"광물 재고를 불러왔어요.");
  };
  actions.undoSale=()=>{if(undo){state.values=undo;undo=null;render();}};
  actions.saleDetails=()=>{const el=document.querySelector(".sale-detail");el.focus({preventScroll:true});el.scrollIntoView({block:"start"});};
  actions.saleEdit=()=>document.querySelector(".sale-editor").scrollIntoView({block:"start"});
  actions.copySale=async()=>{
    const a=readSale();
    if(!a.valid||!a.qty)return;
    const lines=["NPC 광물 상점 · "+number(a.qty)+"개",...a.items.filter(r=>r.qty).map(r=>r.id+" "+E.sets(r.qty)+" · "+(r.amount===null?"가격 미확인":money(r.amount)+(r.estimated?" (추정)":""))),
      !a.ranked.length?"판매액 미확인":(a.missing.length?"확인분 소계 ":"합계 ")+money(a.known)+(a.approximate?" (추정 포함)":""),
      state.slots+"칸 · 1회 "+state.seconds+"초 · 품목별 "+number(a.visits)+"회 "+time(a.duration)+" / 혼합 최소 "+number(a.mixed)+"회 "+time(a.minDuration)];
    await W.copyList("광물 판매 계산",lines.join("\n"));
  };
  W.resetSaleDraft=()=>{state=defaults();undo=null;};
})(window.W);
