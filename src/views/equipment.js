(function(W){
  "use strict";
  const {E,S,v,ic,esc,btn,iconBtn,itemPic,number,time,tag,select,lab,input,fieldNum,optionsList,metric,panelHead,empty,lead,row,submit,actions,forms,changes,views,calc,dialog,change,close,render,navigate,asInt,maybeNum}=W;
  function autoData(){
    const s=S.data,a=s.auto,r=calc().map.get(a.item),p=s.fleet.process;
    const inputs=a.inputs||r.inputs,out=a.out||r.out;
    const plan=E.processingPlan({...r,inputs,out},p,a.qty,a.loads);
    return {a,r,p,inputs,out,plan,result:plan.first};
  }
  function setHint(qty){
    return Number.isSafeInteger(qty)&&qty>=64 ? E.sets(qty,false) : "";
  }
  function quantityInput(name,qty,attrs){
    const hint=setHint(qty);
    return input(name,qty,"number",attrs+" data-set-input")+`<small class="subtle"${hint?"":" hidden"}>${hint}</small>`;
  }
  function updateSetHint(el){
    const hint=setHint(el.valueAsNumber),preview=el.nextElementSibling;
    preview.textContent=hint;
    preview.hidden=!hint;
  }
  document.addEventListener("input",e=>{
    if(e.target.matches("input[data-set-input]"))updateSetHint(e.target);
  });
  function quantityMetric(label,qty,detail,icon,kind){
    const hint=setHint(qty);
    return metric(label,number(qty)+"<small>개</small>",(hint?`<b>${hint}</b><br>`:"")+detail,icon,kind);
  }
  function autoControls(d){
    const {a,r,p,inputs,out}=d;
    const tierName="자동 제작대 "+E.TIERS[p.tier];
    return `<section class="panel auto-settings">${panelHead("sliders","목표와 설비 조건")}
    <div class="panel-body"><form data-form="autoSettings" class="form-stack">
    <div class="field"><span>가공할 품목</span><button class="picked-slot" type="button" data-a="browseProcessing" aria-label="가공품 선택. 현재 ${esc(r.id)}">${itemPic(r.id)}<span>${esc(r.id)}</span>${ic("chev")}</button></div>
    <div class="form-grid">${lab("목표 수량 (개)",quantityInput("qty",a.qty,'min="1" max="1000000000" required'))}
    ${lab("레시피 숙련",select("level",Array.from({length:10},(_,i)=>[i+1,"Lv."+(i+1)]),p.levels?.[r.id]||1))}</div>
    <div class="load-presets">${[64,512,2304].map(n=>btn(n/64+"세트","loadPreset",n,"btn tiny")).join("")}${btn("가득 채우기","loadPreset","full","btn tiny soft","box")}</div>
    <div class="machine-pair"><button type="button" class="item-cell" data-a="iconEditor" data-id="가공대" title="가공대 아이콘 설정">${itemPic("가공대","sm")}가공대</button>
      ${ic("add")}${itemPic(tierName,"sm")}${select("mode",[["auto","자동 제작대 연결"],["manual","수동 가공"]],p.automatic?"auto":"manual",'data-change="autoMode" aria-label="가공 방식"')}</div>
    <div class="form-grid">${fieldNum("lines",p.lines,"가공 라인 수",'min="1" max="128" required')}
    ${fieldNum("speed",p.speed,"가공 속도 (%)",'min="0.01" step="any" required')}</div>
    <div class="form-grid" data-auto-only ${p.automatic?"":"hidden"}>
    ${lab("자동 제작대 등급",select("tier",E.TIERS.map((t,i)=>[i,"자동 제작대 "+t]),p.tier,'data-change="autoTier"'))}
    ${lab("입력 용량 / 라인",quantityInput("capacity",p.capacity,'min="1" required'))}
    ${fieldNum("gap",p.gap,"다음 작업 대기 (초)",'min="0" step="any" required')}</div>
    <details class="recipe-overrides" ${a.inputs||a.out?"open":""}><summary>1회 생산량과 재료 비율 ${a.inputs||a.out?tag("직접 수정","gold"):""}</summary>
      <div class="form-grid">${lab("1회 생산량 (개)",quantityInput("out",out,'min="1" required'))}${Object.entries(inputs).map(([id,n],i)=>lab(id,quantityInput("ratio"+i,n,'min="1" step="1" required'))).join("")}</div>
      ${btn("저장된 레시피로","resetRatios","","link-btn","history")}
      <p class="note">여기서 바꾼 비율은 이 투입량 계산에만 반영돼요. ${W.source(r.source,"레시피 출처")}${r.note?" · "+esc(r.note):""}</p>
    </details>
    <p class="note">라인 수와 속도, 숙련은 제작 예상 시간과 가공 수익에도 적용돼요.</p>
    <div class="pending-auto" hidden><span>조건이 바뀌었어요. 계산을 적용하면 결과가 갱신돼요.</span>${btn("변경 취소","cancelAutoDraft","","link-btn")}</div>
    <button type="submit" class="btn primary wide-btn">${ic("check")}계산 적용</button></form></div></section>`;
  }
  function lineName(g){
    return g.from===g.to?g.from+"호":g.from+"~"+g.to+"호 · "+(g.to-g.from+1)+"라인";
  }
  function lineTable(d){
    const {r,a,p,plan,result}=d;
    const adjust=p.automatic?btn("투입량 조정","editLoads","","btn tiny","edit"):"";
    const groups=E.groupLoads(result.rows);
    return `<section class="panel first-load">
    ${panelHead("factory",p.automatic?"첫 투입 · 라인별 배분":"수동 가공 · 라인별 배분",adjust)}
    ${plan.blocked?`<div class="warn">한 번 가공하려면 ${E.sets(plan.unit)}가 필요해요. 입력 용량을 ${E.sets(plan.unit-p.capacity)} 이상 늘려 주세요.</div>`:""}
    ${groups.map(g=>{
      const l=g.line;
      return `<div class="line-block">
        <div class="line-head"><b>${lineName(g)}${g.from!==g.to?" · 한 라인당":""}</b>
        ${p.automatic?`<span>${number(l.occupied)} / ${number(p.capacity)}개 · 여유 ${E.sets(p.capacity-l.occupied)}</span>`:""}</div>
        ${p.automatic?`<div class="load-meter" aria-hidden="true">${Object.values(l.load).map(n=>`<i style="width:${n*100/p.capacity}%"></i>`).join("")}</div>`:""}
        ${plan.materials.map((m,i)=>`<div class="ingredient-quantity"><i></i>${itemPic(m.id,"sm")}<span>${esc(m.id)}</span><b>${E.sets(l.load[m.id])}</b>${l.left[m.id]?tag("잔량 "+E.sets(l.left[m.id]),"gold"):""}</div>`).join("")}
        <div class="line-output">${itemPic(r.id,"sm")}<b>${esc(r.id)}</b><span>${number(l.runs)}회 → <b>${E.sets(l.made)}</b></span>
        ${l.limit>l.runs?tag("투입 기준 최대 "+E.sets(l.limit*d.out),"gold"):""}</div>
        ${p.automatic&&!l.runs&&l.occupied?`<div class="note">제작할 수 없는 비율이에요. 재료를 확인해 주세요.</div>`:""}
      </div>`;
    }).join("")}
    <div class="tree-footer"><span class="subtle">${number(p.lines)}라인 · 1회 ${E.sets(plan.unit)} 투입 → ${E.sets(d.out)} 생산 · ${time(plan.seconds)}
    ${a.loads?" · 조정한 투입량 적용":""}${result.rows.some(l=>Object.values(l.left).some(Boolean))?"":" · 재료 잔량 0개"}</span></div></section>`;
  }
  function laterFills(d){
    const {plan,p,result,out,inputs}=d;
    if(!plan.refills)return "";
    const wave=(title,n)=>`<div class="refill-row"><b>${title}</b><span>${E.sets(n*out)} 생산</span><small>${Object.entries(inputs).map(([id,qty])=>esc(id)+" "+E.sets(qty*n)).join(" · ")}</small></div>`;
    const tail=plan.tailRuns?E.groupLoads(E.autoLoad(inputs,out,plan.tailRuns*out,p.capacity,p.lines).rows):[];
    return `<section class="panel">${panelHead("history","남은 보충 "+number(plan.refills)+"회")}
      <div class="fill-plan">
        ${plan.fullRefills?wave("가득 채우기 "+number(plan.fullRefills)+"회 · 라인당 매회",result.capRuns):""}
        ${tail.filter(g=>g.line.runs).map(g=>wave("마지막 · "+lineName(g)+(g.to>g.from?" 각각":""),g.line.runs)).join("")}
        <p class="note">각 보충 때 필요한 전체 투입량이에요. 앞에서 남은 재료는 회수해 다시 쓴다고 계산해요.</p>
      </div></section>`;
  }
  function totalInputs(d){
    const {plan,p,r,a}=d;
    return `<section class="panel">${panelHead("layers","목표까지 필요한 재료",btn("목록 복사","copyPlan","","btn tiny","copy"))}
      <div class="tbl-wrap"><table class="load-totals"><thead><tr><th>재료</th><th class="num">총 소모</th>${p.automatic?'<th class="num">첫 투입</th><th class="num">추가 준비</th>':""}<th class="num">재고 부족</th></tr></thead><tbody>
      ${plan.materials.map(m=>`<tr><td><div class="item-cell">${itemPic(m.id,"sm")}${esc(m.id)}</div></td>
        <td data-label="총 소모" class="num"><b>${E.sets(m.need)}</b></td>
        ${p.automatic?`<td class="num" data-label="첫 투입">${E.sets(m.loaded)}</td><td class="num" data-label="추가 준비">${E.sets(m.add)}${m.left?`<small>종료 후 ${E.sets(m.left)} 남음</small>`:""}</td>`:""}
        <td class="num" data-label="재고 부족">${E.sets(Math.max(0,m.need-(S.data.inv[m.id]||0)))}</td></tr>`).join("")}</tbody></table></div>
      <div class="tree-footer"><span class="subtle">재고 부족은 총 소모에서 보유 재고를 뺀 수량이에요. 실제 재고는 변경하지 않아요.</span></div>
      <div class="total-water">${row("목표 "+E.sets(a.qty)+" · "+number(plan.runs)+"회",E.sets(plan.made)+" 생산 · "+E.sets(plan.surplus)+" 남음")}
        ${row("시설 물 소모",E.finite(plan.water)?number(plan.water)+" 단위":"미확인")}</div>
    </section>`;
  }
  function tierCompare(d){
    const {p,r,a,inputs,out}=d;
    return `<details class="panel tier-reference"><summary>자동 제작대 I~IV 효율 비교</summary>
      <div class="tbl-wrap"><table><thead><tr><th>등급</th><th class="num">한 번에 생산</th><th class="num">보충</th><th class="num">완료 시간</th></tr></thead><tbody>
      ${E.TIERS.map((tier,i)=>{
        const plan=E.processingPlan({...r,inputs,out},{...p,automatic:true,capacity:E.CAPS[i],gap:E.GAPS[i]},a.qty);
        return `<tr><td><div class="item-cell">${itemPic("자동 제작대 "+tier,"sm")}<b>${tier}</b></div><small>${number(E.CAPS[i])}개 · ${E.GAPS[i]}초</small></td><td class="num">${E.sets(plan.first.max)}</td><td class="num">${plan.blocked?"불가":number(plan.refills)+"회"}</td><td class="num">${plan.blocked?"용량 부족":time(plan.duration)}</td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="note">${p.lines}라인의 등급별 기본 용량과 대기 시간으로 비교해요. 재료가 균등하게 들어가며 보충·수령 시간은 미포함이에요.</p></details>`;
  }
  views.auto=()=>{
    const d=autoData(),{p,r,result,plan,a}=d;
    return lead("가공대 · 자동 제작대","한 번에 넣을 재료와 목표까지 더 준비할 양을 확인해요.",
      `<button type="button" class="btn" data-a="analyze" data-from="auto" data-id="${esc(r.id)}">${ic("trend")}가공 수익 보기</button>`)+
    `<section class="metrics">${quantityMetric("목표 수량",a.qty,esc(r.id),"order")}
    ${p.automatic?quantityMetric("한 번에 최대 생산",result.max,p.lines+"라인 · 입력 한도 기준","factory","goldish"):quantityMetric("수동 생산량",plan.made,p.lines+"라인 · 용량 제한 없음","factory","goldish")}
    ${p.automatic?quantityMetric("첫 투입 생산량",result.made,plan.blocked?"용량 부족":plan.refills?"추가 보충 "+number(plan.refills)+"회":"추가 보충 없음","box"):quantityMetric("목표 초과분",plan.surplus,"총 "+number(plan.runs)+"회 가공","box")}
    ${metric("목표까지 예상 시간",plan.blocked?"용량 부족":time(plan.duration),"숙련 Lv."+(p.levels?.[r.id]||1)+" · 보충·수령 대기 미포함","clock","blue")}</section>
    <div class="equip-grid auto-grid"><div class="stack">
    ${a.inputs||a.out?'<p class="warn">이 화면은 직접 수정한 비율을 사용해요. 가공 수익은 저장된 도감 레시피로 계산해요.</p>':""}
    ${lineTable(d)}${laterFills(d)}${totalInputs(d)}${tierCompare(d)}</div>${autoControls(d)}</div>`;
  };
  function setMode(f){
    const automatic=f.elements.mode.value==="auto";
    f.querySelector("[data-auto-only]").hidden=!automatic;
    f.querySelector('[data-id="full"]').disabled=!automatic;
    for(const key of ["capacity","gap","tier"])f.elements[key].disabled=!automatic;
    const pair=f.querySelector(".machine-pair");
    pair.querySelector(":scope > .ico")?.toggleAttribute("hidden",!automatic);
    pair.querySelector(":scope > .item-pic")?.toggleAttribute("hidden",!automatic);
  }
  let autoDraft=null;
  function formValues(f){
    return Object.fromEntries([...f.elements].filter(x=>x.name).map(x=>[x.name,x.value]));
  }
  const draftKey=()=>{
    const {auto,fleet}=S.data,r=calc().map.get(auto.item);
    return JSON.stringify([auto,fleet.process,r.inputs,r.out]);
  };
  const showDirty=(f,on)=>{
    f.querySelector(".pending-auto").hidden=!on;
    for(const button of document.querySelectorAll('[data-a="copyPlan"],[data-a="editLoads"],[data-a="resetLoads"]')){
      button.disabled=on;
      button.title=on?"변경한 조건을 먼저 적용해 주세요.":"";
    }
  };
  function saveDraft(f){
    const values=formValues(f);
    autoDraft=JSON.stringify(values)===f.dataset.saved?null:{key:draftKey(),values};
    showDirty(f,Boolean(autoDraft));
  }
  function recordAutoInput(e){
    if(e.target.form?.dataset.form==="autoSettings")saveDraft(e.target.form);
  }
  document.addEventListener("input",recordAutoInput);
  document.addEventListener("change",recordAutoInput);
  actions.cancelAutoDraft=()=>{autoDraft=null;render();};
  W.afterRender.auto=()=>{
    const f=document.querySelector('form[data-form="autoSettings"]');
    f.dataset.saved=JSON.stringify(formValues(f));
    if(autoDraft?.key!==draftKey())autoDraft=null;
    if(autoDraft){
      for(const [key,value] of Object.entries(autoDraft.values)){
        const field=f.elements.namedItem(key);
        if(!field)continue;
        field.value=value;
        if(field.hasAttribute("data-set-input"))updateSetHint(field);
        if((key.startsWith("ratio")||key==="out")&&value!==field.defaultValue)field.closest("details").open=true;
      }
      showDirty(f,true);
    }
    setMode(f);
  };
  changes.autoMode=el=>setMode(el.form);
  actions.resetRatios=(_,el)=>{
    const {r}=autoData(),f=el.form;
    f.elements.out.value=r.out;updateSetHint(f.elements.out);
    Object.values(r.inputs).forEach((n,i)=>{const field=f.elements["ratio"+i];field.value=n;updateSetHint(field);});
    saveDraft(f);
  };
  actions.loadPreset=(id,el)=>{
    const f=el.form;
    let qty=Number(id);
    if(id==="full"){
      const n=E.sum([...f.querySelectorAll('input[name^="ratio"]')].map(x=>asInt(x.value,"재료 비율",1)));
      const perLine=Math.floor(asInt(f.elements.capacity.value,"입력 용량",1)/n);
      if(!perLine)throw Error("입력 용량이 1회분 재료 수량보다 작아요.");
      qty=perLine*asInt(f.elements.lines.value,"라인 수",1)*asInt(f.elements.out.value,"생산량",1);
    }
    f.elements.qty.value=qty;updateSetHint(f.elements.qty);
    saveDraft(f);
    if(f.reportValidity())forms.autoSettings(new FormData(f),f,id==="full");
  };
  actions.copyPlan=async()=>{
    const {plan,r,a,p}=autoData();
    const lines=[r.id+" 목표 "+E.sets(a.qty)+" · "+number(plan.runs)+"회 가공",p.lines+"라인 · "+(plan.blocked?"용량 부족":time(plan.duration)+(plan.refills?" · 추가 보충 "+number(plan.refills)+"회":""))];
    for(const m of plan.materials)lines.push(m.id+"  "+E.sets(m.need)+(p.automatic?" · 첫 투입 "+E.sets(m.loaded)+" · 추가 "+E.sets(m.add):""));
    if(E.finite(plan.water))lines.push("물 "+number(plan.water)+" 단위");
    await W.copyList("가공 준비 목록",lines.join("\n"));
  };
  actions.browseProcessing=(_,el)=>{
    const items=S.data.items.filter(item=>item.station==="가공대");
    const categories=[
      {id:"all",label:"전체",groups:[]},
      ...S.processingGroups.map(({group,label})=>({id:group,label,groups:[group]})),
      {id:"favorites",label:"즐겨찾기",groups:[]}
    ];
    const form=el.form;
    W.openInventory({
      title:"가공품 인벤토리",items,categories,selected:S.data.auto.item,
      onSelect:id=>{
        close();
        if(id===S.data.auto.item)return;
        if(!form.reportValidity())return;
        const qty=asInt(form.elements.qty.value,"목표 수량",1);
        requestAuto(id,qty,"switch",form);
      }
    });
  };
  changes.autoTier=el=>{const f=el.form,i=Number(el.value);f.elements.capacity.value=E.CAPS[i];updateSetHint(f.elements.capacity);f.elements.gap.value=E.GAPS[i];};
  function applyForm(s,d,fill=false){
    const {inputs}=autoData();
    const previous=s.fleet.process;
    s.fleet.process={...previous,tier:Number(d.get("tier")??previous.tier),capacity:asInt(d.get("capacity")??previous.capacity,"입력 용량",1),lines:asInt(d.get("lines"),"라인 수",1),gap:maybeNum(d.get("gap")??previous.gap,"작업 대기"),speed:maybeNum(d.get("speed"),"가공 속도",0.01),automatic:d.get("mode")==="auto"};
    const ratios=Object.fromEntries(Object.keys(inputs).map((id,i)=>[id,asInt(d.get("ratio"+i),"재료 비율",1)]));
    const item=s.items.find(i=>i.id===s.auto.item),out=asInt(d.get("out"),"생산량",1),qty=asInt(d.get("qty"),"목표 수량",1);
    s.fleet.process.levels[item.id]=asInt(d.get("level"),"숙련 단계",1);
    const changed=fill||previous.automatic!==s.fleet.process.automatic||previous.capacity!==s.fleet.process.capacity||previous.lines!==s.fleet.process.lines||qty!==s.auto.qty||out!==(s.auto.out||item.out)||Object.keys(inputs).some(id=>ratios[id]!==inputs[id]);
    s.auto={item:item.id,qty,inputs:Object.keys(ratios).every(id=>item.inputs[id]===ratios[id])?null:ratios,out:out===item.out?null:out,loads:changed?null:s.auto.loads};
  }
  forms.autoSettings=(d,f,fill=false)=>{
    S.update(s=>applyForm(s,d,fill));
    autoDraft=null;
    render();
    W.toast("라인별 투입량을 계산했어요.");
    if(matchMedia("(max-width:960px)").matches)document.querySelector(".first-load")?.scrollIntoView({block:"start"});
  };
  W.applyAutoBeforeAnalysis=()=>{
    const f=document.querySelector('form[data-form="autoSettings"]');
    if(!f?.reportValidity())return false;
    if(autoDraft){
      S.update(s=>applyForm(s,new FormData(f)));
      autoDraft=null;
    }
    return true;
  };
  actions.editLoads=()=>{
    const {result,inputs,p}=autoData();
    dialog("실제 투입량 조정",`<form data-form="loads" class="form-stack"><p class="note">라인 하나의 투입 총량은 ${E.sets(p.capacity)}까지예요. 생산 후 남는 재료는 각 라인에 표시해요.</p>
      <div class="tbl-wrap"><table><thead><tr><th>라인</th>${Object.keys(inputs).map(id=>`<th>${esc(id)}</th>`).join("")}</tr></thead><tbody>${result.rows.map((r,i)=>`<tr><td>${i+1}호</td>${Object.keys(inputs).map((id,j)=>`<td>${quantityInput("l"+i+"r"+j,r.load[id],'min="0" required aria-label="'+esc((i+1)+"호 "+id)+'"')}</td>`).join("")}</tr>`).join("")}</tbody></table></div><div class="form-actions">${btn("목표 비율로 재분배","resetLoads")}${submit("투입량 적용")}</div></form>`,true);
  };
  forms.loads=d=>{const {a,inputs,out,p,result}=autoData();const loads=result.rows.map((_,i)=>Object.fromEntries(Object.keys(inputs).map((id,j)=>[id,asInt(d.get("l"+i+"r"+j),"투입량")])));
    E.autoLoad(inputs,out,a.qty,p.capacity,p.lines,loads);change(s=>{s.auto.loads=loads;},"투입량과 잔량을 갱신했어요.");};
  actions.resetLoads=()=>change(s=>{s.auto.loads=null;},"목표 수량에 맞춰 재분배했어요.");
  let pendingAuto;
  function requestAuto(id,qty,from,form=null){
    const a=S.data.auto,hasDraft=autoDraft?.key===draftKey();
    const data=form?new FormData(form):null;
    const changedRatio=data&&[...data].some(([k,v])=>(k==="out"||k.startsWith("ratio"))&&form.elements[k].defaultValue!==v);
    pendingAuto={id,qty,from,data,old:a};
    if(a.inputs||a.out||a.loads||changedRatio||(hasDraft&&!form)){
      dialog("가공대에 목표 보내기",`<div class="form-stack"><p>${esc(id)} ${E.sets(qty)}의 저장된 레시피를 불러올까요?</p>
        <p class="note">${esc(a.item)}의 직접 수정한 비율과 라인별 투입량${hasDraft&&!form?", 적용 전인 변경 사항":""}은 초기화돼요. ${form?"변경한 설비 조건은 함께 적용해요.":""}</p>
        <div class="form-actions">${btn("취소","close")}${btn("새로 계산","confirmAuto","","btn primary")}</div></div>`);
    }else actions.confirmAuto();
  }
  W.requestAuto=requestAuto;
  W.resetEquipmentDrafts=()=>{autoDraft=null;pendingAuto=null;};
  actions.confirmAuto=()=>{
    if(!pendingAuto||pendingAuto.old!==S.data.auto)throw Error("조건이 바뀌었어요. 목표 수량을 다시 확인해 주세요.");
    const {id,qty,from,data}=pendingAuto;
    S.update(s=>{
      if(data)applyForm(s,data);
      if(from==="analysis")s.processing.qty=qty;
      s.auto={item:id,qty,inputs:null,out:null,loads:null};
    });
    autoDraft=null;pendingAuto=null;
    close();navigate("auto");
    if(from==="switch"){
      const field=document.querySelector('main [data-form="autoSettings"] [name="qty"]');
      field.focus();field.select();
    }else W.toast(id+(from==="craft"?" 부족분 ":" ")+E.sets(qty)+"를 불러왔어요.");
  };
  actions.sendAuto=(id,el)=>{
    const p=calc().p,n=(el.dataset.order?p.jobs.get(el.dataset.order):p).nodes.get(id);
    if(!n?.missing)throw Error("이 품목은 이미 모두 준비됐어요.");
    requestAuto(id,n.missing,"craft");
  };
  function techPlan(){
    const s=S.data,c=calc();
    if(s.techTasks===null)return {p:c.p,scheduled:c.whole,manual:false};
    const target=new Map();
    s.techTasks.forEach(t=>target.set(t.item,(target.get(t.item)||0)+t.qty));
    const nodes=new Map(),sequence=E.topology([...target.keys()],c.map).filter(id=>target.has(id));
    for(const [id,qty] of target){
      const it=c.map.get(id),runs=Math.ceil(qty/it.out);
      nodes.set(id,{id,need:qty,runs,rootRuns:runs,made:runs*it.out});
    }
    const p={nodes,sequence};
    return {p,scheduled:E.schedule(p,c.map,s.fleet),manual:true};
  }
  function groupCards(t){
    const f=S.data.fleet,e=t.scheduled, fuelSecs=E.FUEL[f.fuelItem]*f.fuelFactor/100;
    const receive=new Map();
    for(const id of t.p.sequence){
      const n=t.p.nodes.get(id);let left=n.rootRuns||0;
      for(const j of e.jobs.filter(j=>j.id===id&&j.station==="기술대")){
        const runs=Math.min(left,j.runs);left-=runs;
        receive.set(j.key,(receive.get(j.key)||0)+runs*calc().map.get(id).out);
      }
    }
    return `<section class="panel">${panelHead("network","기술대 라인",btn("라인 추가","stationEdit","","btn tiny","add"))}<div class="panel-body">
      ${f.tech.map(g=>{
        const devices=e.devices.filter(d=>d.station==="기술대"&&d.key===g.key),fuel=E.sum(devices.map(d=>d.fuel)),mats=E.sum(devices.map(d=>d.materials)),received=receive.get(g.key)||0;
        const refill=E.sum(devices.map(d=>Math.max(0,d.fuel-(g.fuelNow||0))));
        const fuelItems=E.sum(devices.map(d=>Math.ceil(Math.max(0,d.fuel-(g.fuelNow||0))/fuelSecs)));
        const storage=(val,unit)=>val==null?"미설정":number(val)+unit;
        return `<div class="line-card"><div class="line-between"><div class="item-cell">${itemPic(g.type)}<div><h3>${esc(g.name)}</h3><div class="subtle">${esc(g.type)} ${number(g.count)}대 · 대당 ${g.slots}슬롯 · 속도 ${number(g.speed,2)}%</div></div></div>${iconBtn("라인 조건 수정","stationEdit",g.key,"sliders")}</div><div class="tagline space-top">${tag(g.rail?"레일 연결":"수동 공급",g.rail?"green":"muted")}${tag(g.targets.length?"지정 품목 "+g.targets.length+"종":"모든 기술 품목")}</div>
        ${row("필요 연료 / 시작 연료 제외 보충",number(fuel)+"초 / "+number(refill)+"초")}
        ${row("보충용 "+f.fuelItem,number(fuelItems)+"개 <small>이상</small>")}
        ${row("수령용 기술대 저장량",g.receiver==null?"미설정":E.sets(g.receiver))}
        <details class="detail-box space-top"><summary>공급과 수령 상세</summary>
        ${row("기술대 자체 연료통 (1대)",storage(g.fuel,"초"))}${row("시작 연료 (1대)",number(g.fuelNow||0)+"초")}
        ${row("외부 재료통 / 연료통",storage(g.materialBin,"개")+" / "+storage(g.fuelBin,"초"))}
        ${row("필요 투입 재료 합계",E.sets(mats))}
        ${g.rail?row("재료 / 연료 이송 최소 횟수",(g.transferItems?number(Math.ceil(mats/g.transferItems))+"회":"미확인")+" / "+(g.transferFuel?number(Math.ceil(refill/g.transferFuel))+"회":"미확인")):row("재료·연료 공급","수동 투입")}
        ${g.rail?row("외부 통을 채울 최소 횟수",(g.materialBin?number(Math.ceil(mats/g.materialBin))+"회":"미확인")+" / "+(g.fuelBin?number(Math.ceil(refill/g.fuelBin))+"회":"미확인")):""}
        ${row("라인의 최종 목표 생산분",E.sets(received))}${row("최종 목표 수령 횟수",g.receiver?number(Math.ceil(received/g.receiver))+"회":"저장량 미설정")}
        <p class="subtle space-top">빈 수령함으로 시작하는 조건이에요. 중간재 이송·연료 초과분 폐기·수리로 인한 대기는 예상 시간에 미포함이에요.</p></details></div>`;
      }).join("")||empty("등록한 기술대가 없어요.","라인을 추가해 작업을 배정하세요.","network")}
      <div class="form-actions">${btn("연료 종류·효율","fuelSettings","","btn tiny","fuel")}</div></div></section>`;
  }
  function assignments(t){
    const scheduled=t.scheduled;
    const jobs=scheduled.jobs.filter(j=>j.station==="기술대").sort((a,b)=>a.start-b.start||a.end-b.end);
    return `<section class="panel">${panelHead("list","작업 배정표",tag(t.manual?"직접 배정":"주문 연동",t.manual?"gold":"green"))}<div class="panel-body">
    <div class="section-bar">${btn("현재 주문 연동","syncTasks","","btn tiny","layers")}${btn("작업 직접 추가","addTask","","btn tiny","add")}</div>
    ${t.manual?`<div class="entry-list section-gap">${S.data.techTasks.map((q,i)=>`<div class="entry">${itemPic(q.item,"sm")}<div class="grow">${esc(q.item)} · ${E.sets(q.qty)}</div>${iconBtn("직접 배정 해제","removeTask",String(i),"close")}</div>`).join("")}</div>`:""}
    <p class="note">${t.manual?"직접 배정량은 이미 재고를 뺀 목표예요. 목록에 없는 하위 부품은 준비된 것으로 계산해요.":"공통 재료를 합산한 주문 제작분을 배정해요. 선행 재료가 준비된 시점부터 각 기술대의 빈 슬롯을 사용해요."} 한 대에서 같은 품목은 한 슬롯에 배정해요.</p></div>
    ${scheduled.blocked.length?`<div class="warn">배정 대기 · ${scheduled.blocked.map(b=>esc(b.id)+" ("+esc(b.reason)+")").join(", ")}</div>`:""}
    ${jobs.length?`<div class="tbl-wrap"><table><thead><tr><th>품목</th><th>라인 / 슬롯</th><th class="num">제작 횟수</th><th class="num">시작 → 완료</th></tr></thead><tbody>${jobs.map(j=>`<tr><td><div class="item-cell">${itemPic(j.id,"sm")}<b>${esc(j.id)}</b></div></td><td>${esc(j.name)} · ${j.slot}번</td><td class="num">${number(j.runs)}회</td><td class="num">${time(j.start)} → ${time(j.end)}</td></tr>`).join("")}</tbody></table></div>`:empty("배정된 기술 작업이 없어요.","작업을 추가하거나 기술대의 허용 품목을 확인하세요.","network")}</section>`;
  }
  views.tech=()=>{
    const f=S.data.fleet,t=techPlan(),js=t.scheduled.jobs.filter(j=>j.station==="기술대");
    return lead("기술대 제작","기술대별 작업 슬롯과 속도에 맞춰 부품·완제품을 배정해요.")+
    `<section class="metrics">${metric("등록 기술대",number(E.sum(f.tech.map(g=>g.count)))+"<small>대</small>",f.tech.length+"개 라인 그룹","factory")}${metric("동시 작업 슬롯",number(E.sum(f.tech.map(g=>g.count*g.slots)))+"<small>개</small>","기술대별 슬롯 합계","network","goldish")}${metric("배정된 기술 제작",number(E.sum(js.map(j=>j.runs)))+"<small>회</small>",E.unique(js.map(j=>j.id)).length+"개 품목","hammer")}${metric("예상 완료 시간",time(t.scheduled.seconds,true),t.manual?"직접 배정 목록 기준":"가공 선행 작업 포함","clock","blue")}</section>
    <div class="equip-grid"><div>${assignments(t)}</div><div>${groupCards(t)}</div></div>`;
  };
  function taskAdd(s,id,qty){if(s.techTasks===null)s.techTasks=[];const task=s.techTasks.find(t=>t.item===id);if(task)task.qty+=qty;else s.techTasks.push({item:id,qty});}
  actions.sendTech=id=>{const n=calc().p.nodes.get(id);change(s=>{s.techTasks=[{item:id,qty:n.missing}];});navigate("tech");W.toast(id+" 부족분 "+number(n.missing)+"개를 배정했어요.");};
  actions.addTask=()=>dialog("기술 작업 직접 추가",`<form data-form="task" class="form-stack">${lab("기술 품목",input("item","","text",'list="task-items" required placeholder="품목 이름과 등급"'))}${optionsList("task-items",S.data.items.filter(i=>i.station==="기술대"))}${fieldNum("qty",1,"준비할 수량 (개)",'min="1" required')}<p class="note">주문 연동 중에 첫 작업을 추가하면 직접 배정 목록으로 전환해요.</p><div class="form-actions">${submit("작업 추가")}</div></form>`);
  forms.task=d=>{const id=E.resolveName(d.get("item"),S.data.items.filter(i=>i.station==="기술대"));change(s=>taskAdd(s,id,asInt(d.get("qty"),"수량",1)),"기술 작업을 추가했어요.");};
  actions.removeTask=id=>change(s=>{s.techTasks.splice(Number(id),1);});
  actions.syncTasks=()=>change(s=>{s.techTasks=null;},"현재 주문에서 배정 목록을 불러왔어요.");
  const initialGroup=()=>({key:S.key(),name:"새 라인",type:E.TYPES[0],count:1,slots:1,speed:100,targets:[],rail:true,fuel:1800,fuelNow:0,materialBin:512,fuelBin:3600,receiver:null,transferItems:32,transferFuel:300});
  function tankField(field,label,unit,capacity){
    const options=S.tanks.filter(t=>t[field]).map(t=>{
      const grade=W.tankName(t.id).split(" ").at(-1);
      const amount=t.materialBin?E.sets(t.materialBin,false):time(t.fuelBin);
      return [t[field],grade+" · "+amount];
    });
    const preset=options.some(([value])=>value===capacity)?capacity:"custom";
    options.push(["custom","직접 입력"]);
    const picker=select(field+"Grade",options,preset,`data-change="tankGrade" data-field="${field}"`);
    const manual=fieldNum(field,capacity??"",label+" 용량 ("+unit+")",'min="1" step="1"');
    return `<div data-unit="${unit}">${lab(label+" 등급",picker)}
      <div class="subtle" ${preset==="custom"?"hidden":""}>${number(capacity)}${unit}</div>
      <div data-manual ${preset==="custom"?"":"hidden"}>${manual}</div></div>`;
  }
  changes.tankGrade=el=>{
    const group=el.closest("[data-unit]");
    const capacity=el.form.elements.namedItem(el.dataset.field);
    const manual=el.value==="custom";
    group.querySelector("[data-manual]").hidden=!manual;
    const preview=group.querySelector(".subtle");
    preview.hidden=manual;
    if(manual){
      capacity.focus();
      capacity.select();
    }else{
      capacity.value=el.value;
      preview.textContent=number(el.value)+group.dataset.unit;
    }
  };
  actions.stationEdit=key=>{
    const g=key?S.data.fleet.tech.find(x=>x.key===key):initialGroup();
    const n=(field,label,min=1,extra="")=>fieldNum(field,g[field]??"",label,'min="'+min+'" step="1" '+extra);
    dialog(key?"기술대 라인 수정":"기술대 라인 추가",`<form class="form-stack" data-form="station" data-key="${esc(key)}"><div class="form-grid">
    ${lab("라인 이름",input("name",g.name,"text","required maxlength=60"))}${lab("기술대 종류",select("type",E.TYPES,g.type,'data-change="stationType"'))}
    ${n("count","기술대 대수",0,'max="128" required')}${n("slots","대당 동시 슬롯",1,'max="64" required')}${fieldNum("speed",g.speed,"속도 (%)",'min="0.01" step="any" required')}${lab("공급 방식",select("rail",[["yes","레일 연결"],["no","수동 공급"]],g.rail?"yes":"no"))}
    ${n("fuel","대당 연료 용량 (초)")}${n("fuelNow","대당 현재 연료 (초)",0)}
    ${tankField("materialBin","외부 재료통","개",g.materialBin)}${tankField("fuelBin","외부 연료통","초",g.fuelBin)}
    ${n("transferItems","1회 레일 재료 이송 한도 (개)")}${n("transferFuel","1회 레일 연료 이송 한도 (초)")}${n("receiver","수령용 기술대 저장량 (개)")}
    </div><p class="note">빈 용량은 미확인으로 저장해요. 수령용 저장량은 이 라인에만 적용해요. 기존 라인의 관찰값은 512개(8세트)예요.</p>
    <details class="detail-box"><summary>배정할 품목 선택 · ${g.targets.length?g.targets.length+"종":"전체 허용"}</summary><p class="note">선택한 품목만 이 라인에 배정해요. 모두 해제하면 전체를 허용해요.</p><div class="target-grid">${S.data.items.filter(i=>i.station==="기술대").map(i=>`<label class="check-label"><input type="checkbox" name="target" value="${esc(i.id)}" ${g.targets.includes(i.id)?"checked":""}>${esc(i.id)}</label>`).join("")}</div></details>
    <div class="form-actions">${key?btn("라인 삭제","deleteStation",key,"btn","trash"):""}${submit("라인 저장")}</div></form>`,true);
  };
  changes.stationType=el=>{el.form.elements.slots.value=E.SLOTS[E.TYPES.indexOf(el.value)];};
  forms.station=(d,form)=>{const optInt=(k,label)=>String(d.get(k)||"").trim()===""?null:asInt(d.get(k),label,1);
    const g={key:form.dataset.key||S.key(),name:String(d.get("name")).trim(),type:d.get("type"),count:asInt(d.get("count"),"대수"),slots:asInt(d.get("slots"),"슬롯",1),speed:maybeNum(d.get("speed"),"속도",0.01),rail:d.get("rail")==="yes",targets:d.getAll("target"),
      fuel:optInt("fuel","연료 용량"),fuelNow:d.get("fuelNow")?asInt(d.get("fuelNow"),"현재 연료"):0,materialBin:optInt("materialBin","재료통"),fuelBin:optInt("fuelBin","연료통"),receiver:optInt("receiver","수령 용량"),transferItems:optInt("transferItems","재료 이송량"),transferFuel:optInt("transferFuel","연료 이송량")};
    if(g.fuel!=null&&g.fuelNow>g.fuel)throw Error("현재 연료가 기술대 연료 용량을 초과했습니다.");
    change(s=>{const i=s.fleet.tech.findIndex(x=>x.key===g.key);if(i<0)s.fleet.tech.push(g);else s.fleet.tech[i]=g;},"라인 설정을 저장했어요.");};
  actions.deleteStation=key=>change(s=>{s.fleet.tech=s.fleet.tech.filter(g=>g.key!==key);},"기술대 라인을 삭제했어요.");
  actions.fuelSettings=()=>dialog("기술대 연료 설정",`<form data-form="fuel" class="form-stack">${lab("사용 연료",select("fuel",Object.entries(E.FUEL).map(([id,sec])=>[id,id+" · "+sec+"초/개"]),S.data.fleet.fuelItem))}${fieldNum("eff",S.data.fleet.fuelFactor,"연료 효율 (%)",'min="0.01" step="any" required')}<p class="note">작업 연료는 레시피의 기본 제작 시간(초)을 기준으로 계산해요. 효율은 연료 한 개로 충전하는 시간에 적용하며, 연료 비용은 이득 계산에 미포함이에요.</p><div class="form-actions">${submit()}</div></form>`);
  forms.fuel=d=>change(s=>{s.fleet.fuelItem=d.get("fuel");s.fleet.fuelFactor=maybeNum(d.get("eff"),"연료 효율",0.01);});
})(window.W);

