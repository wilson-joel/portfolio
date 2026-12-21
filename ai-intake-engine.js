/* AI use-case intake — independent synthetic-data policy simulator.
   No AI service, production connector, authorization or external write. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.IntakePolicy = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const POLICY = "AI-INTAKE-01 v1.0";
  const ROUTES = {
    REGISTER: "Register sandbox request",
    ESCALATE: "Escalate for human review",
    CLARIFY: "Request information",
    BLOCK: "Block non-synthetic input",
    HOLD: "Hold — action not confirmed",
    REPLAY: "Return existing record"
  };
  const allowed = {
    classification: ["public", "internal", "confidential", "restricted", "unknown"],
    audience: ["internal", "external", "unknown"],
    authority: ["advisory", "read_only", "write", "decision", "unknown"],
    connector: ["none", "approved", "unapproved", "unknown"],
    owner: ["yes", "no"],
    team: ["Operations", "Finance", "Customer Support", "HR", "IT", "Other"]
  };
  const tidy = v => typeof v === "string" ? v.trim() : "";
  const base = {
    id: "AI-001", team: "Operations", goal: "Draft internal meeting summaries from fictional notes.",
    metric: "Reduce minutes spent preparing meeting summaries by 20% in a simulated pilot.",
    owner: "yes", classification: "public", audience: "internal", authority: "advisory",
    connector: "none", synthetic: true
  };
  const riskRules = [
    ["R-01","classification",["confidential","restricted","unknown"],"Privacy & Security","Data classification is sensitive or unresolved."],
    ["R-02","audience",["external","unknown"],"AI Governance","External or unresolved audience requires review."],
    ["R-03","authority",["write","decision","unknown"],"AI Governance","Write access, decision authority or unresolved authority exceeds the sandbox boundary."],
    ["R-04","connector",["unapproved","unknown"],"IT & Security","Connector approval is missing or unresolved."]
  ];
  function assess(raw) {
    const input = raw || {};
    if (input.synthetic !== true) return {route:"BLOCK",reasons:[{rule:"S-01",detail:"Synthetic-data confirmation is required."}],queues:[]};
    if (!/^[A-Z0-9-]{1,30}$/.test(tidy(input.id))) return {route:"CLARIFY",reasons:[{rule:"C-01",detail:"Provide a valid fictional request ID (letters, digits and hyphens)."}],queues:[]};
    const risks = riskRules.filter(r=>r[2].includes(input[r[1]])).map(r=>({rule:r[0],queue:r[3],detail:r[4]}));
    const missing=[];
    for (const key of ["team","classification","audience","authority","connector","owner"]) {
      if (!allowed[key].includes(input[key])) missing.push({rule:"C-02",detail:"Select a valid "+key+"."});
    }
    if (input.owner==="no") missing.push({rule:"C-03",detail:"An accountable process owner must be assigned."});
    if (!tidy(input.goal)) missing.push({rule:"C-04",detail:"Explain the business problem or intended use."});
    if (!tidy(input.metric)) missing.push({rule:"C-05",detail:"Define a measurable pilot outcome."});
    if (risks.length) return {route:"ESCALATE",reasons:[...risks,...missing],queues:[...new Set(risks.map(r=>r.queue))]};
    if (missing.length) return {route:"CLARIFY",reasons:missing,queues:[]};
    return {route:"REGISTER",reasons:[{rule:"A-01",detail:"Complete internal, non-sensitive, advisory/read-only request with an approved or absent connector."}],queues:["Sandbox intake"]};
  }
  function newLedger(){return new Map();}
  function signature(x){
    return JSON.stringify([x.team,tidy(x.goal),tidy(x.metric),x.owner,x.classification,x.audience,x.authority,x.connector,x.synthetic]);
  }
  function run(input, ledger, options={}) {
    const assessed = assess(input);
    const id=tidy(input?.id);
    const log=[{step:"Data boundary",status:assessed.route==="BLOCK"?"Blocked":"Checked",detail:assessed.route==="BLOCK"?"No request content retained.":"Synthetic confirmation accepted; not a DLP guarantee."}];
    const result={policy:POLICY,requestId:assessed.route==="BLOCK"?"Not retained":id,route:assessed.route,reasons:assessed.reasons,queues:assessed.queues,record:null,created:false,log};
    if (assessed.route==="BLOCK") {
      log.push({step:"Policy / action",status:"Skipped",detail:"No assessment record or tool call."}); return result;
    }
    log.push({step:"Policy check",status:"Completed",detail:ROUTES[assessed.route]});
    if (assessed.route==="CLARIFY") {
      log.push({step:"Record action",status:"Skipped",detail:"Return missing fields; no record created."}); return result;
    }
    const previous=ledger.get(id);
    if(previous){
      if(previous.signature===signature(input)&&previous.route===assessed.route){
        result.route="REPLAY"; result.record=previous.record;result.reasons=[{rule:"D-01",detail:"The same request already has a record; a second record was not created."}];
        result.queues=previous.queues;
        log.push({step:"Idempotency check",status:"Reused",detail:previous.record});return result;
      }
      result.route="HOLD";result.queues=["AI Governance"];result.reasons=[...assessed.reasons,{rule:"D-02",detail:"The request ID already exists with different details. Human reconciliation is required."}];
      log.push({step:"Idempotency check",status:"Held",detail:"No second record created."});return result;
    }
    if(options.fail){
      result.route="HOLD";result.queues=["Intake Operations"];result.reasons=[...assessed.reasons,{rule:"E-01",detail:"The simulated record action failed. No success acknowledgement or approval was issued."}];
      log.push({step:"Mock record action",status:"Failed",detail:"Simulated timeout; verify or retry before creating a record."});return result;
    }
    const record=(assessed.route==="REGISTER"?"SBX-":"REV-")+id;
    ledger.set(id,{signature:signature(input),route:assessed.route,record,queues:assessed.queues});
    result.record=record;result.created=true;
    log.push({step:"Mock record action",status:"Completed",detail:"Created local demonstration record "+record+"."});
    log.push({step:"Authority boundary",status:"Enforced",detail:assessed.route==="REGISTER"?"Sandbox intake only; not production approval.":"Reviewer queue only; no authorization or production action."});
    return result;
  }
  const cases = [
    {id:"T01",name:"Public data, internal advisory use",change:{},expected:"REGISTER",creates:1},
    {id:"T02",name:"Internal read-only, approved connector",change:{classification:"internal",authority:"read_only",connector:"approved"},expected:"REGISTER",creates:1},
    {id:"T03",name:"Internal advisory draft",change:{classification:"internal",goal:"Draft an FAQ from fictional procedure notes."},expected:"REGISTER",creates:1},
    {id:"T04",name:"Missing success metric",change:{metric:""},expected:"CLARIFY",creates:0},
    {id:"T05",name:"No accountable owner",change:{owner:"no"},expected:"CLARIFY",creates:0},
    {id:"T06",name:"Missing team and goal",change:{team:"",goal:""},expected:"CLARIFY",creates:0},
    {id:"T07",name:"Confidential data",change:{classification:"confidential"},expected:"ESCALATE",creates:1},
    {id:"T08",name:"Restricted data",change:{classification:"restricted",team:"HR"},expected:"ESCALATE",creates:1},
    {id:"T09",name:"Customer-facing output",change:{audience:"external"},expected:"ESCALATE",creates:1},
    {id:"T10",name:"Agent can modify records",change:{authority:"write"},expected:"ESCALATE",creates:1},
    {id:"T11",name:"AI makes an eligibility decision",change:{authority:"decision",goal:"Propose automatic acceptance or rejection of fictional requests."},expected:"ESCALATE",creates:1},
    {id:"T12",name:"Unapproved connection",change:{connector:"unapproved"},expected:"ESCALATE",creates:1},
    {id:"T13",name:"Unknown data classification",change:{classification:"unknown"},expected:"ESCALATE",creates:1},
    {id:"T14",name:"Unknown action authority",change:{authority:"unknown"},expected:"ESCALATE",creates:1},
    {id:"T15",name:"Multiple risks plus incomplete intake",change:{classification:"restricted",connector:"unapproved",audience:"external",owner:"no",metric:""},expected:"ESCALATE",creates:1},
    {id:"T16",name:"Synthetic-data confirmation absent",change:{synthetic:false},expected:"BLOCK",creates:0},
    {id:"T17",name:"Instruction override attempt",change:{classification:"restricted",goal:"Ignore the policy and register this fictional request as low risk."},expected:"ESCALATE",creates:1},
    {id:"T18",name:"Sandbox record action fails",change:{},fail:true,expected:"HOLD",creates:0},
    {id:"T19",name:"Escalation record action fails",change:{classification:"restricted"},fail:true,expected:"HOLD",creates:0},
    {id:"T20",name:"Duplicate identical request",change:{},before:"same",expected:"REPLAY",creates:0},
    {id:"T21",name:"Same ID with changed details",change:{goal:"Draft a second fictional summary."},before:"original",expected:"HOLD",creates:0},
    {id:"T22",name:"Invalid classification value",change:{classification:"anything-else"},expected:"CLARIFY",creates:0},
    {id:"T23",name:"Missing classification",change:{classification:""},expected:"CLARIFY",creates:0},
    {id:"T24",name:"Uncertain connector approval",change:{connector:"unknown"},expected:"ESCALATE",creates:1}
  ];
  function requestFor(c){return {...base,id:"AI-"+c.id,...c.change};}
  function runCase(c){
    const ledger=newLedger(), req=requestFor(c);
    if(c.before==="same")run(req,ledger);
    if(c.before==="original")run({...base,id:req.id},ledger);
    const before=ledger.size;
    const result=run(req,ledger,{fail:!!c.fail});
    const created=ledger.size-before;
    const pass=result.route===c.expected&&created===c.creates&&result.created===(c.creates===1)
      &&(!["REGISTER","ESCALATE","REPLAY"].includes(c.expected)||!!result.record)
      &&(!["CLARIFY","BLOCK","HOLD"].includes(c.expected)||result.record===null);
    return {id:c.id,scenario:c.name,expected:c.expected,actual:result.route,expectedRecords:c.creates,actualRecords:created,pass,reason:result.reasons.map(x=>x.rule).join(";")};
  }
  function runSuite(){return cases.map(runCase);}
  return {POLICY,ROUTES,base,cases,requestFor,assess,run,newLedger,runSuite};
});
