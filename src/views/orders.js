(function(W){
  "use strict";
  const {E,S,v,ic,esc,btn,iconBtn,itemPic,number,money,tag,select,lab,input,fieldNum,panelHead,empty,actions,forms,changes,toast,dialog,close,render,change,asInt}=W;
  const tab=(label,action,id,on)=>btn(label,action,id,"tab-btn"+(on?" active":""));
  function pickedSlotContents(id){
    return `${id?itemPic(id):ic("box")}<span>${id?esc(id):"인벤토리 열기"}</span>${ic("chev")}`;
  }
  function orderForm(edit){
    const type=edit?"pick":v.quick;
    const current=edit||draft.pick, pickId=current.item||v.picked||"";
    if(type==="line")return `<form class="order-form" data-form="lines"><div class="seg">${tab("한 줄 입력","quick","line",true)}${tab("인벤토리에서 선택","quick","pick",false)}</div><label class="field"><span>주문 내용</span><textarea name="lines" required rows="2" placeholder="광물창고 4 5000만&#10;모터 50개 개당 6만" aria-describedby="line-help" aria-keyshortcuts="Control+Enter Meta+Enter">${esc(draft.lines)}</textarea></label>
      <p class="help" id="line-help">한 줄에 한 주문씩 입력하세요. 수량은 기본 1개, 금액은 총액이에요. 낱개 가격에는 ‘개당’을 붙여 주세요.</p>
      <div class="order-preview" aria-live="polite" aria-atomic="true">${previewRows(E.parseOrderLines(draft.lines,S.data.items))}</div>
      <button class="btn primary wide-btn" type="submit">${ic("add")}주문 추가<kbd aria-hidden="true">Ctrl ↵</kbd></button></form>`;
    return `<form class="${edit?"form-stack":"order-form"}" data-form="oneOrder" data-key="${esc(edit?.key||"")}">${edit?"":`<div class="seg">${tab("한 줄 입력","quick","line",false)}${tab("인벤토리에서 선택","quick","pick",true)}</div>`}
    <div class="field"><span>품목</span>${input("item",pickId,"hidden")}<button class="picked-slot" type="button" data-a="browse" ${pickId?`aria-label="품목 변경. 현재 ${esc(pickId)}"`:""}>${pickedSlotContents(pickId)}</button></div>
    <div class="form-grid">${fieldNum("qty",current.qty??1,"수량 (개)",'min="1" step="1" required')}${lab("금액 기준",select("basis",[["total","총액"],["unit","개당"]],current.basis||"total"))}</div>
    ${lab("납품액 (C)",input("amount",current.amount??"","text",'placeholder="예: 600만"'))}
    <div class="order-suggestion">${marketHint(pickId)}</div>
    <div class="order-preview" aria-live="polite">${pickPreview({item:pickId,qty:1,...current})}</div>
    <button type="submit" class="btn primary wide-btn">${ic(edit?"check":"add")}${edit?"주문 수정":"주문 추가"}</button></form>`;
  }
  function orderCard(){
    const s=S.data;
    return `<section class="panel input-card">${panelHead("order","주문 입력")}${orderForm()}<div class="order-current"><div class="order-list-title"><b>주문 목록 ${tag(String(s.orders.length))}</b>${s.orders.length?btn("기록 저장","saveHistory","","link-btn","history"):""}</div>
    ${undo?.after===s?`<div class="undo-entry"><span>${esc(undo.order.item)} 삭제됨</span>${btn("되돌리기","undoOrder","","link-btn","history")}</div>`:""}
    ${s.orders.map(o=>`<div class="order-entry ${o.active?"":"off"}"><input type="checkbox" data-change="orderActive" data-id="${esc(o.key)}" aria-label="${esc(o.item)} 주문 포함" ${o.active?"checked":""}>${itemPic(o.item)}<div class="order-body"><div class="order-name">${esc(o.item)} <small>× ${number(o.qty)}</small></div><div class="order-amt">${priceNote(o)} ${o.demo?tag("예시","gold"):""}</div></div><div class="order-controls">${iconBtn("주문 수정","editOrder",o.key,"edit")}${iconBtn("주문 삭제","deleteOrder",o.key,"trash")}</div></div>`).join("")||empty("아직 주문이 없어요.","품목과 수량을 입력해 주세요.","order")}
    ${s.orders.some(o=>o.demo)?'<p class="subtle" style="padding:0 17px 13px">첫 주문을 추가하면 예시 주문을 교체해요.</p>':""}
    ${!s.orders.length?`<div class="panel-body">${btn("예시 주문 열기","sample","","btn tiny")}</div>`:""}</div></section>`;
  }
  function addOrders(orders,source){
    S.update(s=>{
      if(s.orders.length&&s.orders.every(o=>o.demo)){s.orders=[];s.ready={};}
      s.orders.push(...orders.map(o=>({...o,key:S.key()})));S.remember(s);
    });
    if(source==="lines")draft.lines="";
    else draft.pick={};
    close();render();
    toast(orders.length+"건을 주문 목록에 반영했어요.");
  }
  actions.quick=id=>{if(id==="pick")actions.browse();else{v.quick=id;render();document.querySelector("[name=lines]")?.focus();}};
  forms.lines=(data,form)=>{
    const rows=E.parseOrderLines(data.get("lines"),S.data.items),fail=rows.find(r=>r.error);
    if(!rows.length)throw Error("주문을 한 줄 이상 입력해 주세요.");
    if(fail){focusLine(fail.line,form);throw Error(fail.line+"번째 줄 · "+fail.error);}
    addOrders(rows.map(r=>r.order),"lines");
  };
  forms.oneOrder=(data,form)=>{
    if(!data.get("item")){actions.browse();return;}
    const order=readPick(Object.fromEntries(data));
    if(form.dataset.key)change(s=>{const o=s.orders.find(o=>o.key===form.dataset.key);if(o.item!==order.item){delete o.prepared;delete o.stageStock;}Object.assign(o,order,{active:o.active,demo:false});S.remember(s);},"주문을 수정했어요.");
    else addOrders([order]);
  };
  actions.editOrder=id=>dialog("주문 수정",orderForm(S.data.orders.find(o=>o.key===id)));
  actions.deleteOrder=id=>{
    const index=S.data.orders.findIndex(o=>o.key===id);
    if(index<0)return;
    const order=S.data.orders[index],ready=S.data.ready;
    S.update(s=>{s.orders.splice(index,1);if(!s.orders.length)s.ready={};S.remember(s);});
    undo={index,order,ready,after:S.data};
    render();
    document.querySelector('[data-a="undoOrder"]')?.focus({preventScroll:true});
  };
  actions.undoOrder=()=>{
    if(undo?.after!==S.data)return;
    change(s=>{s.orders.splice(undo.index,0,undo.order);s.ready=undo.ready;S.remember(s);},"삭제했던 주문을 다시 넣었어요.");
    undo=null;
  };
  changes.orderActive=el=>change(s=>{s.orders.find(o=>o.key===el.dataset.id).active=el.checked;S.remember(s);});
  actions.sample=()=>change(s=>{s.orders=[S.demo()];s.ready={};});
  // Drafts stay local to this tab. Re-rendering a checklist must not clear a half-written order.
  const draft={lines:"",pick:{}};
  let undo=null;
  function readPick(data){
    const item=E.resolveName(data.item,S.data.items);
    const order={item,qty:asInt(data.qty,"수량",1),amount:E.parseMoney(data.amount??""),basis:data.basis||"total",active:true};
    if (order.amount!=null&&!Number.isSafeInteger(E.revenue(order)))throw Error("총액이 너무 큽니다.");
    return order;
  }
  function priceNote(order){
    return order.amount===null?"납품액 미입력":"총 "+money(E.revenue(order))+(order.qty>1?" · 개당 "+money(E.unitPrice(order)):"");
  }
  function previewRows(rows){
    if(!rows.length)return "";
    const issues=rows.filter(r=>r.error);
    const valid=rows.filter(r=>r.order).map(r=>r.order),sum=E.combineRevenue(valid);
    const header=rows.length>1?`<div class="preview-summary"><b>${valid.length}건 인식</b><span>${issues.length?issues.length+"건 확인 필요":sum===null?"미입력 금액 있음":"합계 "+money(sum)}</span></div>`:"";
    return header+`<div class="preview-list">${rows.map(({line,order,error})=>error?
      `<button class="preview-issue" type="button" data-a="fixLine" data-id="${line}">${ic("edit")}<span>${line}번째 줄 · ${esc(error)}</span></button>`:
      `<div class="preview-item">${itemPic(order.item,"sm")}<div><b>${esc(order.item)} · ${E.sets(order.qty)}</b><span>${priceNote(order)}</span></div></div>`).join("")}</div>`;
  }
  function pickPreview(data){
    if(!data.item)return "";
    try{return previewRows([{order:readPick(data)}]);}
    catch(err){return `<div class="preview-error">${esc(err.message)}</div>`;}
  }
  function marketHint(id){
    const quote=W.normalMarket(id);
    if(!quote)return "";
    const details=quote.label+" "+money(quote.price)+" · "+(quote.date||"날짜 미입력")+(quote.count?" · "+quote.count+"건":"");
    return `<div class="price-suggestion"><span>${esc(details)}</span>${Number.isSafeInteger(quote.price)?btn("개당가로 입력","useQuote",id,"link-btn"):""}</div>`;
  }
  function refreshPick(form){
    const current=Object.fromEntries(new FormData(form));
    if(!form.dataset.key)draft.pick=current;
    form.querySelector(".order-suggestion").innerHTML=marketHint(current.item);
    form.querySelector(".order-preview").innerHTML=pickPreview(current);
  }
  function updateDraft(e){
    const form=e.target.form;
    if(form?.dataset.form==="lines"){
      draft.lines=e.target.value;
      if(!e.isComposing)form.querySelector(".order-preview").innerHTML=previewRows(E.parseOrderLines(draft.lines,S.data.items));
    }
    if(form?.dataset.form==="oneOrder")refreshPick(form);
  }
  document.addEventListener("input",updateDraft);
  document.addEventListener("compositionend",updateDraft);
  document.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.target.form?.dataset.form==="lines"){
      e.preventDefault();
      e.target.form.requestSubmit();
    }
  });
  actions.useQuote=(id,el)=>{
    const form=el.form;
    form.elements.basis.value="unit";
    form.elements.amount.value=W.normalMarket(id).price;
    refreshPick(form);
    form.elements.amount.focus();
    form.elements.amount.select();
  };
  function focusLine(n,form){
    const input=form.elements.lines,rows=input.value.split("\n");
    const start=rows.slice(0,n-1).reduce((pos,row)=>pos+row.length+1,0);
    input.focus();
    input.setSelectionRange(start,start+rows[n-1].length);
  }
  actions.fixLine=(line,el)=>focusLine(Number(line),el.form);
  W.resetOrderDrafts=()=>{draft.lines="";draft.pick={};undo=null;v.quick="line";v.picked="";};
  Object.assign(W,{orderCard,orderForm,pickedSlotContents,refreshPick});
})(window.W);
