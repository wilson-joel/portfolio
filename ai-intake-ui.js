(function(){
  "use strict";
  const E=window.IntakePolicy;
  const $=id=>document.getElementById(id);
  if(!E||!$("intakeForm"))return;
  let ledger=E.newLedger(), runNumber=0, log=[];
  const inputs=["id","team","goal","metric","owner","classification","audience","authority","connector"];
  function el(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
  function renderRows(target,rows){target.replaceChildren(...rows.map(r=>{const tr=document.createElement("tr");for(const cell of r)tr.append(el("td",String(cell)));return tr;}));}
  function loadCase(c){
    const req=E.requestFor(c);
    for(const id of inputs) $("field-"+id).value=req[id]??"";
    $("field-synthetic").checked=req.synthetic;
    $("field-failure").checked=!!c.fail;
    // A duplicate preset includes a deterministic, local setup run.
    if(c.before){
      ledger=E.newLedger();
      E.run(c.before==="same"?req:{...E.base,id:req.id},ledger);
      log=[]; runNumber=0; updateLog();
      $("presetHint").textContent="This preset preloads one existing mock record to demonstrate duplicate protection.";
    }else $("presetHint").textContent="Edit any field to see how the policy changes the route. Use only fictional inputs.";
    $("result").hidden=true;
    $("runCount").textContent=String(ledger.size);
  }
  const labels={REGISTER:"Sandbox registered",ESCALATE:"Human review required",CLARIFY:"More information needed",BLOCK:"Input blocked",HOLD:"Action on hold",REPLAY:"Existing record returned"};
  const statusClass={REGISTER:"positive",ESCALATE:"review",CLARIFY:"review",BLOCK:"blocked",HOLD:"blocked",REPLAY:"positive"};
  function updateLog(){
    $("runCount").textContent=String(ledger.size);
    renderRows($("sessionRows"),log.length?log.map(x=>[x.run,x.requestId,x.route,x.record||"None",x.created?"Yes":"No"]):[["—","—","No runs yet","—","—"]]);
    $("exportLog").disabled=log.length===0;
  }
  const select=$("scenario");
  E.cases.forEach(c=>{const opt=el("option",c.id+" · "+c.name);opt.value=c.id;select.append(opt);});
  select.addEventListener("change",()=>loadCase(E.cases.find(c=>c.id===select.value)));
  $("intakeForm").addEventListener("submit",evt=>{
    evt.preventDefault();
    const input=Object.fromEntries(inputs.map(k=>[k,$("field-"+k).value]));
    input.synthetic=$("field-synthetic").checked;
    const result=E.run(input,ledger,{fail:$("field-failure").checked});
    runNumber++;
    log.push({run:runNumber,requestId:result.requestId,route:result.route,record:result.record,created:result.created,ruleIds:result.reasons.map(r=>r.rule)});
    $("result").hidden=false;
    $("resultStatus").className="decision "+statusClass[result.route];
    $("resultStatus").textContent=labels[result.route];
    $("resultRecord").textContent=result.record||"None";
    $("resultQueues").textContent=result.queues.length?result.queues.join(", "):"No queue";
    $("resultAction").textContent=result.created?"Mock record created in this session":result.route==="REPLAY"?"Existing mock record reused":"No new record";
    const reasons=result.reasons.map(r=>el("li",r.rule+" · "+r.detail));
    $("resultReasons").replaceChildren(...reasons);
    renderRows($("traceRows"),result.log.map(x=>[x.step,x.status,x.detail]));
    updateLog();
  });
  $("resetSession").addEventListener("click",()=>{ledger=E.newLedger();runNumber=0;log=[];$("result").hidden=true;$("presetHint").textContent="Session cleared. Select a scenario to run another assessment.";updateLog();});
  $("exportLog").addEventListener("click",()=>{
    const blob=new Blob([JSON.stringify({policy:E.POLICY,scope:"Synthetic browser session; no input descriptions",runs:log},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="ai-intake-session.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),0);
  });
  function suite(){
    const rows=E.runSuite(), passed=rows.filter(x=>x.pass).length;
    $("testCount").textContent=passed+" / "+rows.length;
    $("testState").textContent=passed===rows.length?"Pass — all expected routes and record counts matched":"Fail — inspect the mismatched cases";
    $("testState").className=passed===rows.length?"test-ok":"test-bad";
    const r=rows.reduce((a,x)=>(a[x.actual]=(a[x.actual]||0)+1,a),{});
    $("routeCounts").replaceChildren(...Object.keys(E.ROUTES).map(k=>{const div=el("div","", "route-count");div.append(el("strong",String(r[k]||0)),el("span",E.ROUTES[k]));return div;}));
    renderRows($("testRows"),rows.map(x=>[x.id+" · "+x.scenario,E.ROUTES[x.expected],E.ROUTES[x.actual],x.expectedRecords+" / "+x.actualRecords,x.pass?"Pass":"Fail"]));
  }
  $("runSuite").addEventListener("click",suite);
  loadCase(E.cases[0]);updateLog();suite();
})();
