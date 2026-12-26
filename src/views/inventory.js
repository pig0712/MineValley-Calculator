(function(W){
  "use strict";
  const {E,S,v,ic,esc,btn,iconBtn,itemPic,number,tag,select,lab,input,panelHead,lead,submit,actions,forms,changes,views,calc,dialog,close,render,toast}=W;
  const edits=new Map();
  const bulk={lines:"",mode:"set"};
  let neededOnly=false,undo=null;
  function setStock(s,id,qty){
    let delta=Math.max(0,qty-(s.inv[id]||0));
    if(qty)s.inv[id]=qty;else delete s.inv[id];
    for(const order of s.orders){
      const prepared=Math.min(delta,order.prepared?.[id]||0);
      if(prepared){order.prepared[id]-=prepared;delta-=prepared;}
      for(const [key,q] of Object.entries(order.stageStock||{})){
        if(!delta||JSON.parse(key).at(-1)!==id)continue;
        const assigned=Math.min(delta,q);
        if(assigned===q)delete order.stageStock[key];else order.stageStock[key]-=assigned;
        delta-=assigned;
      }
    }
  }
  function editableStock(i,ready){
    const id=i.id,qty=S.data.inv[id]||0,draft=edits.get(id),q=draft??qty;
    const search=[id,...(i.aliases||[])].join(" "),shown=E.normalizeName(search).includes(E.normalizeName(v.inventoryFilter));
    return `<tr class="inv-row${draft!==undefined?" is-editing":""}" data-search="${esc(search)}" ${shown?"":"hidden"}>
      <td><div class="item-cell">${itemPic(id,"sm")}<button class="tree-name" data-a="item" data-id="${esc(id)}">${esc(W.tankName(id))}</button></div></td>
      <td>${esc(i.group)}</td>
      <td><form class="inline-form" data-form="stock" data-id="${esc(id)}">
        ${input("qty",q,"text",'required autocomplete="off" aria-label="'+esc(id)+' 보유 수량"')}
        <button type="submit" class="icon-btn" aria-label="${esc(id)} 재고 저장" title="저장">${ic("check")}</button>
      </form></td>
      <td class="inv-convert">${stockHint(q)}</td>
      <td>${ready?E.sets(ready)+" "+btn("해제","clearPrepared",id,"link-btn"):"—"}</td>
    </tr>`;
  }
  function stockHint(q){
    try{return E.sets(E.parseQuantity(q));}
    catch{return "수량 확인";}
  }
  function saveActions(){
    if(!edits.size&&undo?.after===S.data){
      return `<span>${esc(undo.label)}</span>${btn("재고 되돌리기","undoStocks","","btn tiny","history")}`;
    }
    return edits.size?`<span>수정 중 ${number(edits.size)}종</span><div>${btn("취소","discardStocks","","link-btn")}${btn("변경분 저장","saveStocks","","btn tiny primary","check")}</div>`:"";
  }
  views.inv=()=>{
    const s=S.data,ready={};
    for(const order of s.orders){
      for(const [id,q] of Object.entries(order.prepared||{}))ready[id]=(ready[id]||0)+q;
      for(const [key,q] of Object.entries(order.stageStock||{})){
        const id=JSON.parse(key).at(-1);
        ready[id]=(ready[id]||0)+q;
      }
    }
    const required=calc().p.nodes;
    const rows=s.items.filter(i=>(!neededOnly||required.get(i.id)?.need>0)&&(!v.invHeld||s.inv[i.id]||ready[i.id]||edits.has(i.id)));
    const count=rows.filter(i=>E.normalizeName([i.id,...(i.aliases||[])].join(" ")).includes(E.normalizeName(v.inventoryFilter))).length;
    return lead("재고 관리","보유량을 입력하면 주문별 부족분을 다시 계산해요. 개수와 세트를 함께 입력할 수 있어요.",
      `<div class="head-actions">${btn("광물 판매 계산","nav","minerals","btn","coins")}${btn("여러 품목 입력","bulkStock","","btn primary","add")}</div>`)+
    `<section class="panel">${panelHead("box","내 재고",tag("보유 "+Object.values(s.inv).filter(Boolean).length+"종","green"))}
    <div class="table-toolbar">
      <label class="search-box">${ic("search")}<input type="search" aria-label="재고에서 품목 검색" data-filter=".inv-row" data-keep="inventoryFilter" value="${esc(v.inventoryFilter)}" placeholder="재고에서 품목 검색"></label>
      <span class="data-count" data-count-for=".inv-row">${count}종</span>
      <label class="check-label"><input type="checkbox" class="switch" data-change="invHeld" ${v.invHeld?"checked":""}>보유·준비만</label>
      <label class="check-label"><input type="checkbox" class="switch" data-change="invRequired" ${neededOnly?"checked":""}>주문 재료만</label>
    </div>
    <div class="stock-actions">${saveActions()}</div>
    <div class="tbl-wrap"><table class="inventory-table"><thead><tr><th>품목</th><th>분류</th><th>보유 수량 수정</th><th>세트 환산</th><th>주문 준비분</th></tr></thead>
      <tbody>${rows.map(i=>editableStock(i,ready[i.id])).join("")}</tbody></table></div>
      <div class="empty" data-empty-for=".inv-row" ${count?"hidden":""}>현재 조건에 맞는 재고 품목이 없어요.${btn("필터 초기화","resetStockFilters","","btn tiny")}</div>
      <div class="tree-footer"><span class="subtle">재고는 계산할 때만 차감해요. 보유량을 늘리면 증가분만큼 주문 준비분에서 먼저 옮겨요.</span></div>
    </section>`;
  };
  actions.resetStockFilters=()=>{v.invHeld=false;neededOnly=false;v.inventoryFilter="";render();};
  changes.invHeld=el=>{v.invHeld=el.checked;render();};
  changes.invRequired=el=>{neededOnly=el.checked;render();};
  function commitStocks(update,label){
    const {inv,orders}=S.data;
    S.update(update);
    undo={inv,orders,label,after:S.data};
  }
  actions.undoStocks=()=>{
    if(edits.size||undo?.after!==S.data)return;
    S.update(s=>{
      s.inv=structuredClone(undo.inv);
      s.orders=structuredClone(undo.orders);
    });
    undo=null;
    render();
    toast("재고와 주문 준비분을 변경 전으로 되돌렸어요.");
  };
  function saveStocks(entries){
    const label=(entries.length===1?entries[0][0]:entries.length+"종")+" 재고 저장";
    commitStocks(s=>{
      for(const [id,text] of entries){
        let qty;
        try{qty=E.parseQuantity(text);}catch(err){throw Error(id+" · "+err.message);}
        setStock(s,id,qty);
      }
    },label);
    entries.forEach(([id])=>edits.delete(id));
    close();render();
    toast((entries.length===1?entries[0][0]:entries.length+"종")+" 재고를 저장했어요.");
  }
  actions.saveStocks=()=>saveStocks([...edits]);
  actions.discardStocks=()=>{edits.clear();render();};
  forms.stock=(d,f)=>saveStocks([[f.dataset.id,d.get("qty")]]);
  actions.stockEdit=id=>dialog("보유 재고 수정",`<form data-form="stock" data-id="${esc(id)}" class="form-stack">
    <div class="item-cell">${itemPic(id)}<b>${esc(id)}</b></div>
    ${lab("보유 수량",input("qty",edits.get(id)??S.data.inv[id]??0,"text",'required placeholder="예) 3세트 + 8개"'))}
    <p class="note">개수만 입력하거나 3세트 + 8개처럼 입력하세요.</p>
    <div class="form-actions">${submit("재고 저장")}</div></form>`);
  document.addEventListener("input",e=>{
    const f=e.target.closest("form");
    if(f?.dataset.form==="stock"&&f.closest(".inv-row")){
      const id=f.dataset.id,value=e.target.value;
      if(value===String(S.data.inv[id]||0))edits.delete(id);
      else edits.set(id,value);
      const tr=f.closest("tr");
      tr.classList.toggle("is-editing",edits.has(id));
      tr.querySelector(".inv-convert").textContent=stockHint(value);
      document.querySelector(".stock-actions").innerHTML=saveActions();
    }
    if(f?.dataset.form==="bulkStock"&&!e.isComposing)previewBulk(f);
  });
  function previewBulk(f){
    bulk.lines=f.elements.lines.value;bulk.mode=f.elements.mode.value;
    const rows=E.parseStockLines(bulk.lines,S.data.items,S.data.inv,bulk.mode==="add");
    const changes=rows.filter(r=>!r.error&&r.before!==r.after),errors=rows.filter(r=>r.error);
    f.querySelector(".bulk-result").innerHTML=rows.length?`<div class="preview-summary"><b>변경 ${changes.length}종</b>
      <span>${errors.length?errors.length+"건 확인 필요":"입력하지 않은 재고는 유지돼요."}</span></div>
      <div class="preview-list">${rows.map(r=>r.error?`<button class="preview-issue" type="button" data-a="fixLine" data-id="${r.line}">${ic("edit")}${r.line}번째 줄 · ${esc(r.error)}</button>`:
        `<div class="preview-item">${itemPic(r.item,"sm")}<div><b>${esc(r.item)}</b><span>${E.sets(r.before)} → ${E.sets(r.after)}${r.before===r.after?" · 그대로":""}</span></div></div>`).join("")}</div>`:"";
    f.querySelector("button[type=submit]").disabled=errors.length>0||!changes.length;
    return {changes,errors};
  }
  actions.bulkStock=()=>{
    dialog("여러 품목 재고 입력",`<form class="form-stack" data-form="bulkStock">
      ${lab("수량 반영 방식",select("mode",[["set","입력한 수량으로 변경"],["add","기존 재고에 더하기"]],bulk.mode))}
      <label class="field"><span>한 줄에 한 품목씩 입력하세요</span><textarea name="lines" rows="4" required placeholder="모터 20개&#10;철 주괴 3셋 + 8개&#10;레드스톤 107만개">${esc(bulk.lines)}</textarea></label>
      <div class="bulk-result order-preview" aria-live="polite"></div>
      <p class="note">보유량을 늘리면 주문 준비분을 먼저 재고로 옮겨요.${edits.size?" 같은 품목의 저장 전 변경은 여기에 입력한 값으로 바뀌어요.":""}</p>
      <div class="form-actions">${btn("취소","close")}${submit("재고 반영")}</div></form>`);
    const form=document.querySelector('[data-form="bulkStock"]');
    previewBulk(form);
    form.elements.lines.focus();
  };
  forms.bulkStock=(d,f)=>{
    const {changes,errors}=previewBulk(f);
    if(errors.length||!changes.length)return;
    saveStocks(changes.map(r=>[r.item,r.after]));
    bulk.lines="";
  };
  actions.clearPrepared=id=>{
    commitStocks(s=>{
      for(const order of s.orders){
        if(order.prepared)delete order.prepared[id];
        for(const key of Object.keys(order.stageStock||{}))if(JSON.parse(key).at(-1)===id)delete order.stageStock[key];
      }
    },id+" 주문 준비분 해제");
    render();toast("주문 준비분을 해제했어요.");
  };
  W.resetStockDrafts=()=>{edits.clear();bulk.lines="";bulk.mode="set";undo=null;neededOnly=false;};
})(window.W);
